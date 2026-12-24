import express from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { Listing } from './Listing.js';

const { ObjectId } = mongoose.Schema.Types;
export const LIVE = ['open', 'accepted'];
const MAX_MESSAGES = 100;
const person = { type: ObjectId, ref: 'User', required: true };
const schema = new mongoose.Schema({
  listing: { type: ObjectId, ref: 'Listing', required: true },
  title: { type: String, required: true }, // kept so history survives a deleted listing
  buyer: { ...person, index: true },
  supplier: { ...person, index: true },
  status: { type: String, enum: [...LIVE, 'declined', 'closed'], default: 'open' },
  messages: [{ _id: false, from: person, text: String, at: { type: Date, default: Date.now } }],
  history: [{ _id: false, by: person, status: String, at: { type: Date, default: Date.now } }],
}, { timestamps: true });
// One live enquiry per buyer per listing, enforced by the database
schema.index({ listing: 1, buyer: 1 }, { unique: true, partialFilterExpression: { status: { $in: LIVE } } });
export const Enquiry = mongoose.model('Enquiry', schema);

const messageSchema = z.strictObject({ message: z.string().trim().min(2).max(1000) });
const statusSchema = z.strictObject({ status: z.enum(['accepted', 'declined', 'closed']) });
const fail = (status, message) => { throw Object.assign(new Error(message), { status, expose: true }); };
const isId = v => /^[a-f\d]{24}$/i.test(v);
// Names only: never the other person's email
const view = (e, me) => ({
  id: e.id, listingId: String(e.listing), title: e.title, status: e.status,
  role: e.supplier?.id === me ? 'supplier' : 'buyer',
  with: (e.supplier?.id === me ? e.buyer : e.supplier)?.name ?? 'Former member',
  messages: e.messages.map(m => ({ mine: String(m.from) === me, text: m.text, at: m.at })),
  history: e.history.map(h => ({ mine: String(h.by) === me, status: h.status, at: h.at })),
});

export function enquiryRoutes({ requireAuth, writeLimit = 100 }) {
  const router = express.Router();
  const write = [requireAuth, rateLimit({ windowMs: 15 * 60e3, limit: writeLimit, keyGenerator: req => req.user.id, message: { error: 'Too many messages. Try again later.' } })];
  const send = async (res, e, me, code = 200) => res.status(code).json({ enquiry: view(await e.populate('buyer supplier', 'name'), me) });
  // Outsiders get the same 404 as a missing enquiry, so ids reveal nothing
  const mine = async req => (isId(req.params.id) && await Enquiry.findOne({ _id: req.params.id, $or: [{ buyer: req.user.id }, { supplier: req.user.id }] })) || fail(404, 'Enquiry not found');

  router.post('/listings/:id/enquiries', ...write, async (req, res) => {
    const { message } = messageSchema.parse(req.body);
    const l = (isId(req.params.id) && await Listing.findById(req.params.id)) || fail(404, 'Listing not found');
    if (l.hiddenReason || l.ownerSuspended) fail(404, 'Listing not found');
    if (String(l.owner) === req.user.id) fail(403, 'This is your own listing');
    if (l.status === 'sold') fail(409, 'This listing has been sold');
    const e = await Enquiry.create({ listing: l._id, title: l.title, buyer: req.user.id, supplier: l.owner,
      messages: [{ from: req.user.id, text: message }], history: [{ by: req.user.id, status: 'open' }] })
      .catch(err => err.code === 11000 ? fail(409, 'You already have an enquiry open for this listing. See your enquiries.') : Promise.reject(err));
    await send(res, e, req.user.id, 201);
  });

  router.get('/enquiries', requireAuth, async (req, res) => {
    const items = await Enquiry.find({ $or: [{ buyer: req.user.id }, { supplier: req.user.id }] }).sort({ updatedAt: -1 }).limit(100).populate('buyer supplier', 'name');
    res.json({ enquiries: items.map(e => view(e, req.user.id)) });
  });

  // Conditions live inside the update so two requests at once cannot break them
  router.post('/enquiries/:id/messages', ...write, async (req, res) => {
    const { message } = messageSchema.parse(req.body);
    const { _id } = await mine(req);
    const e = await Enquiry.findOneAndUpdate({ _id, status: { $in: LIVE }, [`messages.${MAX_MESSAGES - 1}`]: { $exists: false } },
      { $push: { messages: { from: req.user.id, text: message } } }, { returnDocument: 'after' }) || fail(409, 'This enquiry cannot take more replies');
    await send(res, e, req.user.id);
  });

  router.patch('/enquiries/:id', ...write, async (req, res) => {
    const { status } = statusSchema.parse(req.body);
    const found = await mine(req);
    if (status !== 'closed' && String(found.supplier) !== req.user.id) fail(403, 'Only the supplier can accept or decline');
    const e = await Enquiry.findOneAndUpdate({ _id: found._id, status: { $in: status === 'closed' ? LIVE : ['open'] } },
      { status, $push: { history: { by: req.user.id, status } } }, { returnDocument: 'after' }) || fail(409, 'This enquiry has already moved on. Reload to see it.');
    await send(res, e, req.user.id);
  });
  return router;
}
