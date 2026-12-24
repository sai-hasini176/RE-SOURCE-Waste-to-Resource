// User reports on listings, and account suspension
import express from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import User from './User.js';
import { audit } from './audit.js';
import { Listing } from './Listing.js';
import { Enquiry, LIVE } from './enquiries.js';

export const REPORT_REASONS = ['hazardous', 'misleading', 'scam', 'personal_info', 'other'];
const { ObjectId } = mongoose.Schema.Types;
const person = { type: ObjectId, ref: 'User', required: true };
const schema = new mongoose.Schema({
  listing: { type: ObjectId, ref: 'Listing', required: true },
  title: { type: String, required: true }, // title and owner are kept so a deleted listing can still be acted on
  owner: person,
  reporter: person,
  reason: { type: String, enum: REPORT_REASONS, required: true },
  details: { type: String, default: '' },
  status: { type: String, enum: ['open', 'dismissed', 'actioned'], default: 'open' },
  resolvedBy: { type: ObjectId, ref: 'User' },
  resolvedAt: Date,
}, { timestamps: true });
// One open report per person per listing, enforced by the database
schema.index({ listing: 1, reporter: 1 }, { unique: true, partialFilterExpression: { status: 'open' } });
schema.index({ status: 1, createdAt: -1 });
export const Report = mongoose.model('Report', schema);

const reportSchema = z.strictObject({ reason: z.enum(REPORT_REASONS), details: z.string().trim().max(500).default('') });
const dismissSchema = z.strictObject({ status: z.literal('dismissed') });
// an empty reason lifts the suspension
const suspendSchema = z.strictObject({ reason: z.string().trim().max(300).refine(r => !r || r.length >= 5, 'Give a reason of at least 5 characters') });
const fail = (status, message) => { throw Object.assign(new Error(message), { status, expose: true }); };
const isId = v => /^[a-f\d]{24}$/i.test(v);
const userView = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, ...(u.suspendedReason && { suspendedReason: u.suspendedReason }) });

export function reportRoutes({ requireAuth, requireRole, writeLimit = 100 }) {
  const router = express.Router();
  const admin = [requireAuth, requireRole('admin')];
  const limit = rateLimit({ windowMs: 15 * 60e3, limit: writeLimit, keyGenerator: req => req.user.id, message: { error: 'Too many reports. Try again later.' } });

  router.post('/listings/:id/reports', requireAuth, limit, async (req, res) => {
    const data = reportSchema.parse(req.body);
    const l = (isId(req.params.id) && await Listing.findById(req.params.id)) || fail(404, 'Listing not found');
    if (l.hiddenReason || l.ownerSuspended) fail(404, 'Listing not found');
    if (String(l.owner) === req.user.id) fail(403, 'This is your own listing');
    await Report.create({ ...data, listing: l._id, title: l.title, owner: l.owner, reporter: req.user.id })
      .catch(err => err.code === 11000 ? fail(409, 'You have already reported this listing') : Promise.reject(err));
    res.status(201).json({ ok: true });
  });

  router.get('/admin/reports', admin, async (req, res) => {
    const items = await Report.find({ status: 'open' }).sort({ createdAt: -1 }).limit(100).populate('owner reporter', 'name suspendedReason');
    res.json({ reports: items.map(r => ({ id: r.id, listingId: String(r.listing), title: r.title, reason: r.reason, details: r.details,
      reporter: r.reporter?.name ?? 'Former member', ownerId: r.owner ? r.owner.id : null, owner: r.owner?.name ?? 'Former member',
      ownerSuspended: !!r.owner?.suspendedReason, createdAt: r.createdAt })) });
  });

  router.patch('/admin/reports/:id', admin, async (req, res) => {
    const { status } = dismissSchema.parse(req.body);
    const r = isId(req.params.id) && await Report.findOneAndUpdate({ _id: req.params.id, status: 'open' },
      { status, resolvedBy: req.user.id, resolvedAt: new Date() });
    if (!r) fail(404, 'Open report not found');
    await audit('report.dismissed', r._id, req.user.id);
    res.status(204).end();
  });

  router.get('/admin/users', admin, async (req, res) =>
    res.json({ users: (await User.find().sort('-createdAt').limit(100)).map(userView) }));

  router.patch('/admin/users/:id', admin, async (req, res) => {
    const { reason } = suspendSchema.parse(req.body);
    const user = (isId(req.params.id) && await User.findById(req.params.id)) || fail(404, 'User not found');
    if (user.role === 'admin') fail(403, 'Administrator accounts cannot be suspended');
    if (reason) {
      // The account is blocked first, so a failure in a later step never leaves it able to sign in
      user.set({ suspendedReason: reason, suspendedBy: req.user.id, suspendedAt: new Date() });
      user.tokenVersion += 1; // ends every session
      await user.save();
      await Listing.updateMany({ owner: user._id }, { ownerSuspended: true });
      await Enquiry.updateMany({ $or: [{ buyer: user._id }, { supplier: user._id }], status: { $in: LIVE } },
        { status: 'closed', $push: { history: { by: req.user.id, status: 'closed' } } });
      await Report.updateMany({ owner: user._id, status: 'open' }, { status: 'actioned', resolvedBy: req.user.id, resolvedAt: new Date() });
    } else {
      // Listings come back first; if this fails the account stays suspended and Restore can be repeated
      await Listing.updateMany({ owner: user._id }, { $unset: { ownerSuspended: 1 } });
      user.set({ suspendedReason: undefined, suspendedBy: undefined, suspendedAt: undefined });
      await user.save();
    }
    await audit(reason ? 'user.suspended' : 'user.restored', user._id, req.user.id, reason);
    res.json({ user: userView(user) });
  });
  return router;
}
