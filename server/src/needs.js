import express from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import { Listing } from './Listing.js';
import User from './User.js';
import { matchSchema, scoreListing } from './matching.js';
import { SELLER_ROLES } from './rules.js';

const MAX_NEEDS = 10, MIN_SCORE = 60;
const FIELDS = ['category', 'keyword', 'quantity', 'unit', 'budget', 'condition', 'city', 'state', 'handover'];
const schema = new mongoose.Schema({ owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  category: { type: String, required: true, index: true }, keyword: String, quantity: Number, unit: String, budget: Number,
  condition: String, city: String, state: String, handover: String }, { timestamps: true });
export const Need = mongoose.model('Need', schema);
const pick = n => Object.fromEntries(FIELDS.filter(f => n[f] != null && n[f] !== '').map(f => [f, n[f]]));
const fail = (status, message) => { throw Object.assign(new Error(message), { status, expose: true }); };

export function needRoutes({ requireAuth, requireRole, writeLimit = 100 }) {
  const router = express.Router();
  const write = [requireAuth, rateLimit({ windowMs: 15 * 60e3, limit: writeLimit, keyGenerator: req => req.user.id, message: { error: 'Too many changes. Try again later.' } })];
  router.get('/needs', requireAuth, async (req, res) =>
    res.json({ needs: (await Need.find({ owner: req.user.id }).sort({ createdAt: -1 })).map(n => ({ id: n.id, ...pick(n) })) }));
  router.post('/needs', ...write, async (req, res) => {
    const data = matchSchema.parse(req.body);
    if (await Need.countDocuments({ owner: req.user.id }) >= MAX_NEEDS) fail(409, `You can save up to ${MAX_NEEDS} needs. Delete one first.`);
    const n = await Need.create({ ...data, owner: req.user.id });
    if (await Need.countDocuments({ owner: req.user.id }) > MAX_NEEDS) { // parallel requests can all pass the first check
      await n.deleteOne();
      fail(409, `You can save up to ${MAX_NEEDS} needs. Delete one first.`);
    }
    res.status(201).json({ need: { id: n.id, ...pick(n) } });
  });
  router.delete('/needs/:id', ...write, async (req, res) => {
    const gone = mongoose.isValidObjectId(req.params.id) && await Need.findOneAndDelete({ _id: req.params.id, owner: req.user.id });
    if (!gone) fail(404, 'Saved need not found');
    res.status(204).end();
  });
  // Supplier side. Buyers stay anonymous: no name, budget or free text leaves here.
  router.get('/demand', requireAuth, requireRole(...SELLER_ROLES), async (req, res) => {
    const listings = await Listing.find({ owner: req.user.id, status: 'available', hiddenReason: null }).limit(100);
    const suspended = await User.find({ suspendedReason: { $ne: null } }).distinct('_id');
    const needs = await Need.find({ owner: { $nin: [req.user.id, ...suspended] }, category: { $in: listings.map(l => l.category) } }).sort({ createdAt: -1 }).limit(500);
    res.json({ demand: listings.map(l => ({ listingId: l.id, title: l.title,
      matches: needs.filter(n => n.category === l.category).map(n => ({ score: scoreListing(pick(n), l).score, quantity: n.quantity, unit: n.unit, city: n.city, state: n.state }))
        .filter(m => m.score >= MIN_SCORE).sort((a, b) => b.score - a.score).slice(0, 10) })).filter(d => d.matches.length) });
  });
  return router;
}
