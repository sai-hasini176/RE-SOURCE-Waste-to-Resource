import mongoose from 'mongoose';
import { z } from 'zod';
export const PUBLIC_ROLES = ['supplier', 'buyer', 'industrial', 'entrepreneur'];
const schema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: [...PUBLIC_ROLES, 'admin'], required: true },
  tokenVersion: { type: Number, default: 0 },
  verified: { type: Boolean, default: false },
  emailVerified: { type: Boolean, default: false },
  resetHash: { type: String, select: false, index: true, sparse: true },
  resetExpires: { type: Date, select: false },
  verifyHash: { type: String, select: false, index: true, sparse: true },
  verifyExpires: { type: Date, select: false },
  // failed sign-in counter for the current window
  loginAttempts: { type: Number, select: false },
  loginWindow: { type: Date, select: false },
  // set only by an admin; a value here blocks sign-in
  suspendedReason: String,
  suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  suspendedAt: Date,
}, { timestamps: true });
// bcrypt ignores everything after 72 bytes, which is fewer than 72 characters for many scripts
export const newPassword = z.string().min(10).max(72).refine(p => Buffer.byteLength(p) <= 72, 'Password is too long');
export default mongoose.model('User', schema);
