import mongoose from 'mongoose';
import { UNITS, CONDITIONS, STATUSES, SUPPLY } from './rules.js';

const { ObjectId } = mongoose.Schema.Types;
const listing = new mongoose.Schema({
  owner: { type: ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  category: { type: String, required: true },
  quantity: { type: Number, required: true },
  unit: { type: String, enum: UNITS, required: true },
  price: { type: Number, required: true, min: 0 },
  condition: { type: String, enum: CONDITIONS, required: true },
  status: { type: String, enum: STATUSES, default: 'available' },
  city: { type: String, required: true },
  state: { type: String, required: true },
  pickup: Boolean,
  delivery: Boolean,
  supply: { type: String, enum: SUPPLY, default: 'once' },
  bulk: { type: Boolean, default: false },
  specs: { type: String, default: '' },
  // set only by an admin; a value here takes the listing out of public view
  hiddenReason: String,
  hiddenBy: { type: ObjectId, ref: 'User' },
  hiddenAt: Date,
  // follows the owner's account, separate from hiddenReason so restoring one never undoes the other
  ownerSuspended: Boolean,
  images: [{ type: ObjectId, ref: 'ListingImage' }],
}, { timestamps: true });
listing.index({ status: 1, createdAt: -1 });
listing.index({ status: 1, category: 1, price: 1 });

const category = new mongoose.Schema({ slug: { type: String, required: true, unique: true }, name: { type: String, required: true } });
const image = new mongoose.Schema({
  listing: { type: ObjectId, ref: 'Listing', required: true, index: true },
  type: { type: String, required: true },
  data: { type: Buffer, required: true },
});

export const Listing = mongoose.model('Listing', listing);
export const Category = mongoose.model('Category', category);
export const ListingImage = mongoose.model('ListingImage', image);
