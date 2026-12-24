import { Category } from './Listing.js';
import { CATEGORIES } from './rules.js';
export const syncCategories = () => Category.bulkWrite(CATEGORIES.map(c => (
  { updateOne: { filter: { slug: c.slug }, update: { $set: c }, upsert: true } })));
