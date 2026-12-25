import express from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { Listing, Category, ListingImage } from './Listing.js';
import { listingSchema, searchSchema, buildSearch, findHazards, SELLER_ROLES, MAX_IMAGES } from './rules.js';
import { cleanImage } from './images.js';
import { Enquiry, LIVE } from './enquiries.js';
import { matchSchema, scoreListing } from './matching.js';
import { Report } from './reports.js';
import { audit } from './audit.js';

// an empty reason restores the listing
const moderationSchema = z.strictObject({ reason: z.string().trim().max(300).refine(r => !r || r.length >= 5, 'Give a reason of at least 5 characters') });
const MAX_LISTINGS = 100;
const MATCH_POOL = 500;
const fail = (status, message) => { throw Object.assign(new Error(message), { status, expose: true }); };
const isId = v => /^[a-f\d]{24}$/i.test(v);
// Never include the owner's email or other account details
const view = (l, user) => ({
  id: String(l._id), title: l.title, description: l.description, category: l.category, quantity: l.quantity, unit: l.unit,
  price: l.price, condition: l.condition, status: l.status, city: l.city, state: l.state, pickup: l.pickup, delivery: l.delivery,
  supply: l.supply ?? 'once', bulk: !!l.bulk, specs: l.specs ?? '',
  images: l.images.map(String), supplier: l.owner?.name ?? 'Former member', mine: !!user && String(l.owner?._id) === user.id,
  createdAt: l.createdAt,
  ...((user?.role === 'admin' || (user && String(l.owner?._id) === user.id)) && l.hiddenReason && { hiddenReason: l.hiddenReason }),
  ...(user?.role === 'admin' && l.ownerSuspended && { ownerSuspended: true }),
});
const canSee = (l, user) => (!l.hiddenReason && !l.ownerSuspended) || user?.role === 'admin' || (!!user && String(l.owner?._id ?? l.owner) === user.id);

export function listingRoutes({ requireAuth, optionalAuth, requireRole, writeLimit = 100 }) {
  const router = express.Router();
  const seller = [requireAuth, requireRole(...SELLER_ROLES),
    rateLimit({ windowMs: 15 * 60e3, limit: writeLimit, keyGenerator: req => req.user.id, message: { error: 'Too many changes. Try again later.' } })];

  const find = async id => (isId(id) && await Listing.findById(id).populate('owner', 'name')) || fail(404, 'Listing not found');
  // Someone else's listing answers 403; ownership is always checked against the database
  const own = async req => {
    const l = await find(req.params.id);
    if (String(l.owner?._id) !== req.user.id) fail(403, 'You can only change your own listings');
    return l;
  };
  const parse = body => {
    const data = listingSchema.parse(body);
    const hazards = findHazards(`${data.title}\n${data.description}\n${data.specs}`);
    if (hazards.length) fail(422, `This platform does not allow hazardous or regulated material (${hazards.join(', ')}). Use an authorised disposal or recycling service.`);
    return data;
  };

  router.get('/categories', async (req, res) =>
    res.json({ categories: (await Category.find().sort('name')).map(c => ({ slug: c.slug, name: c.name })) }));

  router.get('/listings', async (req, res) => {
    const s = searchSchema.parse(req.query);
    const { filter: search, sort, skip, limit } = buildSearch(s);
    const filter = { ...search, hiddenReason: null, ownerSuspended: { $ne: true } };
    const [items, total] = await Promise.all([
      Listing.find(filter).sort(sort).skip(skip).limit(limit).populate('owner', 'name'), Listing.countDocuments(filter)]);
    res.json({ listings: items.map(l => view(l)), total, page: s.page, pages: Math.max(1, Math.ceil(total / limit)) });
  });

  router.get('/matches', async (req, res) => {
    const need = matchSchema.parse(req.query);
    const items = await Listing.find({ status: { $in: ['available', 'reserved'] }, category: need.category, hiddenReason: null, ownerSuspended: { $ne: true } })
      .sort({ createdAt: -1 }).limit(MATCH_POOL + 1).populate('owner', 'name');
    const matches = items.slice(0, MATCH_POOL).map(l => ({ listing: view(l), ...scoreListing(need, l) }))
      .sort((a, b) => b.score - a.score).slice(0, 20); // stable sort: newest first among equal scores
    res.json({ matches, truncated: items.length > MATCH_POOL });
  });

  router.get('/my/listings', requireAuth, async (req, res) =>
    res.json({ listings: (await Listing.find({ owner: req.user.id }).sort({ createdAt: -1 }).limit(MAX_LISTINGS).populate('owner', 'name')).map(l => view(l, req.user)) }));

  router.get('/listings/:id', optionalAuth, async (req, res) => {
    const l = await find(req.params.id);
    if (!canSee(l, req.user)) fail(404, 'Listing not found');
    res.json({ listing: view(l, req.user) });
  });

  router.post('/listings', seller, async (req, res) => {
    const data = parse(req.body);
    if (await Listing.countDocuments({ owner: req.user.id }) >= MAX_LISTINGS) fail(409, `You can have at most ${MAX_LISTINGS} listings`);
    const l = await Listing.create({ ...data, owner: req.user.id });
    // Counted again after saving: parallel requests can all pass the first check
    if (await Listing.countDocuments({ owner: req.user.id }) > MAX_LISTINGS) {
      await l.deleteOne();
      fail(409, `You can have at most ${MAX_LISTINGS} listings`);
    }
    res.status(201).json({ listing: view(await find(String(l._id)), req.user) });
  });

  router.put('/listings/:id', seller, async (req, res) => {
    const l = await own(req);
    l.set(parse(req.body));
    await l.save();
    res.json({ listing: view(l, req.user) });
  });

  router.delete('/listings/:id', seller, async (req, res) => {
    const l = await own(req);
    await l.deleteOne();
    await ListingImage.deleteMany({ listing: l._id });
    await Enquiry.updateMany({ listing: l._id, status: { $in: LIVE } }, { status: 'closed', $push: { history: { by: req.user.id, status: 'closed' } } });
    res.status(204).end();
  });

  // One image per request, sent as the raw body. Ownership is checked before the body is read.
  router.post('/listings/:id/images', seller, async (req, res, next) => { req.listing = await own(req); next(); },
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '2mb' }), async (req, res) => {
      const image = await ListingImage.create({ listing: req.listing._id, ...cleanImage(req.body) });
      // The filter makes the limit hold even when uploads arrive together
      const added = await Listing.updateOne({ _id: req.listing._id, [`images.${MAX_IMAGES - 1}`]: { $exists: false } }, { $push: { images: image._id } });
      if (!added.modifiedCount) { await image.deleteOne(); fail(409, `A listing can have at most ${MAX_IMAGES} photos`); }
      res.status(201).json({ id: String(image._id) });
    });

  router.delete('/listings/:id/images/:imageId', seller, async (req, res) => {
    const l = await own(req), { imageId } = req.params;
    if (!l.images.map(String).includes(imageId)) fail(404, 'Photo not found');
    await Listing.updateOne({ _id: l._id }, { $pull: { images: imageId } });
    await ListingImage.deleteOne({ _id: imageId, listing: l._id });
    res.status(204).end();
  });

  router.get('/images/:id', optionalAuth, async (req, res) => {
    const image = (isId(req.params.id) && await ListingImage.findById(req.params.id)) || fail(404, 'Photo not found');
    const l = await Listing.findById(image.listing);
    if (!l || !canSee(l, req.user)) fail(404, 'Photo not found');
    // helmet's default (same-origin) makes browsers block photos shown by the website on another domain
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.type(image.type).set('Cache-Control', l.hiddenReason || l.ownerSuspended ? 'no-store' : 'public, max-age=300').send(image.data);
  });

  const admin = [requireAuth, requireRole('admin')];
  router.get('/admin/listings', admin, async (req, res) =>
    res.json({ listings: (await Listing.find().sort({ createdAt: -1 }).limit(100).populate('owner', 'name')).map(x => view(x, req.user)) }));
  router.patch('/admin/listings/:id', admin, async (req, res) => {
    const { reason } = moderationSchema.parse(req.body);
    const l = await find(req.params.id);
    l.set(reason ? { hiddenReason: reason, hiddenBy: req.user.id, hiddenAt: new Date() } : { hiddenReason: undefined, hiddenBy: undefined, hiddenAt: undefined });
    await l.save();
    if (reason) {
      await Enquiry.updateMany({ listing: l._id, status: { $in: LIVE } }, { status: 'closed', $push: { history: { by: req.user.id, status: 'closed' } } });
      await Report.updateMany({ listing: l._id, status: 'open' }, { status: 'actioned', resolvedBy: req.user.id, resolvedAt: new Date() });
    }
    await audit(reason ? 'listing.hidden' : 'listing.restored', l._id, req.user.id, reason);
    res.json({ listing: view(l, req.user) });
  });

  return router;
}
