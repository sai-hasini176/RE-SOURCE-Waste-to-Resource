// Pure rules for listings: no database here, so they can be tested on their own.
import { z } from 'zod';

export const CATEGORIES = [
  ['agricultural', 'Agricultural residue'], ['paper', 'Paper and cardboard'], ['plastic', 'Plastics'],
  ['textile', 'Textiles'], ['wood', 'Wood'], ['metal', 'Scrap metal'], ['glass', 'Glass'],
  ['organic', 'Food and organic'], ['construction', 'Construction material'], ['other', 'Other'],
].map(([slug, name]) => ({ slug, name }));
export const UNITS = ['kg', 'tonne', 'litre', 'piece', 'bag', 'bundle'];
export const CONDITIONS = ['clean', 'sorted', 'mixed', 'needs_processing'];
export const STATUSES = ['available', 'reserved', 'sold'];
export const SELLER_ROLES = ['supplier', 'industrial'];
export const MAX_IMAGES = 5;
export const SUPPLY = ['once', 'weekly', 'monthly']; // recurring: quantity and price are per delivery

// A keyword screen, not a safety guarantee. It errs towards refusing.
const HAZARDS = [
  ['asbestos', /asbestos/], ['batteries', /\bbatter(y|ies)\b/], ['medical waste', /\b(bio-?medical|medical|clinical|hospital) waste\b|syringe|\bsharps\b/],
  ['pesticides', /pesticide|insecticide|herbicide/], ['radioactive material', /radioactive/], ['explosives or ammunition', /explosive|ammunition|firecracker|fireworks/],
  ['oils, fuels or solvents', /\b(used|waste|engine|motor) oil\b|\bsolvents?\b|\bpetrol\b|\bdiesel\b/], ['mercury', /\bmercury\b|fluorescent (tube|lamp)/],
  ['electronic waste', /\be-?waste\b|electronic waste|circuit board/], ['gas cylinders', /gas cylinder|\blpg\b/],
  ['toxic or corrosive chemicals', /\bacids?\b(?![- ]free)|cyanide|\btoxic chemical|hazardous/],
];
export const findHazards = text => {
  const t = String(text).normalize('NFKC').toLowerCase();
  return HAZARDS.filter(([, re]) => re.test(t)).map(([label]) => label);
};

const text = (min, max) => z.string().trim().min(min).max(max);
export const listingSchema = z.strictObject({
  title: text(5, 100),
  description: text(20, 2000),
  category: z.enum(CATEGORIES.map(c => c.slug)),
  quantity: z.number().positive().max(1e7),
  unit: z.enum(UNITS),
  price: z.number().min(0).max(1e9), // rupees for the whole lot; 0 means free
  condition: z.enum(CONDITIONS),
  status: z.enum(STATUSES).default('available'),
  city: text(2, 60), // approximate location only: never a street address
  state: text(2, 60),
  pickup: z.boolean(),
  delivery: z.boolean(),
  supply: z.enum(SUPPLY).default('once'),
  bulk: z.boolean().default(false),
  specs: z.string().trim().max(500).default(''),
}).refine(l => l.pickup || l.delivery, { path: ['pickup'], message: 'Choose pickup, delivery or both' });

export const searchSchema = z.strictObject({
  q: z.string().trim().max(80).optional(),
  category: z.enum(CATEGORIES.map(c => c.slug)).optional(),
  condition: z.enum(CONDITIONS).optional(),
  city: z.string().trim().max(60).optional(),
  free: z.enum(['1']).optional(),
  industrial: z.enum(['1']).optional(), // bulk or recurring
  supply: z.enum(SUPPLY).optional(),
  maxPrice: z.coerce.number().min(0).max(1e9).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc']).default('newest'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SORTS = { newest: { createdAt: -1, _id: -1 }, price_asc: { price: 1, _id: -1 }, price_desc: { price: -1, _id: -1 } };
export function buildSearch(s) {
  const filter = { status: { $in: ['available', 'reserved'] } };
  if (s.q) { const re = new RegExp(escapeRegex(s.q), 'i'); filter.$or = [{ title: re }, { description: re }, { specs: re }]; }
  if (s.industrial) filter.$and = [{ $or: [{ bulk: true }, { supply: { $in: ['weekly', 'monthly'] } }] }];
  // listings saved before this field existed count as one-off
  if (s.supply) filter.supply = s.supply === 'once' ? { $in: ['once', null] } : s.supply;
  if (s.category) filter.category = s.category;
  if (s.condition) filter.condition = s.condition;
  if (s.city) filter.city = new RegExp(`^${escapeRegex(s.city)}$`, 'i');
  if (s.free) filter.price = 0;
  else if (s.maxPrice !== undefined) filter.price = { $lte: s.maxPrice };
  return { filter, sort: SORTS[s.sort], skip: (s.page - 1) * s.limit, limit: s.limit };
}
