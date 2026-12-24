// Sample data for local use only. Safe to run again: it replaces the sample account's listings.
import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from './User.js';
import { Listing } from './Listing.js';
import { syncCategories } from './categories.js';
import { listingSchema, findHazards } from './rules.js';
import { SAMPLES } from './samples.js';

if (process.env.NODE_ENV === 'production') throw new Error('Refusing to add sample data in production');
await mongoose.connect(process.env.MONGODB_URI);
await syncCategories();
const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12); // nobody can sign in as this user
const user = await User.findOneAndUpdate({ email: 'sample@seed.invalid' },
  { $setOnInsert: { name: 'Sample supplier (demo data)', passwordHash, role: 'supplier' } }, { upsert: true, returnDocument: 'after' });
await Listing.deleteMany({ owner: user._id });
await Listing.insertMany(SAMPLES.map(s => {
  const data = listingSchema.parse(s);
  if (findHazards(`${data.title}\n${data.description}`).length) throw new Error(`Restricted sample: ${data.title}`);
  return { ...data, owner: user._id };
}));
console.log(`Added ${SAMPLES.length} sample listings`);
await mongoose.disconnect();
