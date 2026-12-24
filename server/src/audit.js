// Append-only record of security-relevant actions. The app has no route that changes or deletes entries.
import mongoose from 'mongoose';
const { ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema({
  action: { type: String, required: true },
  actor: { type: ObjectId, ref: 'User' }, // empty when nobody was signed in
  target: { type: ObjectId, required: true },
  reason: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ createdAt: -1 });
export const Audit = mongoose.model('Audit', schema);

// A failed log write must not undo or hide an action that already happened
export const audit = (action, target, actor, reason) =>
  Audit.create({ action, target, actor, reason: reason || undefined }).catch(err => console.error('Audit write failed:', action, err.message));
