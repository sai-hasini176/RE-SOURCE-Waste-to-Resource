// Explainable matching. Only what the searcher states is scored; nothing about their needs is assumed.
import { z } from 'zod';
import { CATEGORIES, CONDITIONS, UNITS } from './rules.js';

const words = max => z.string().trim().max(max).optional();
export const matchSchema = z.strictObject({
  category: z.enum(CATEGORIES.map(c => c.slug)),
  keyword: words(60),
  quantity: z.coerce.number().positive().max(1e7).optional(),
  unit: z.enum(UNITS).optional(),
  budget: z.coerce.number().min(0).max(1e9).optional(),
  condition: z.enum(CONDITIONS).optional(),
  city: words(60),
  state: words(60),
  handover: z.enum(['pickup', 'delivery']).optional(),
}).refine(n => !n.quantity || n.unit, { path: ['unit'], message: 'Choose a unit for the quantity' });

export const WEIGHTS = { keyword: 25, quantity: 20, price: 20, location: 20, condition: 10, handover: 10, availability: 5 };
const KG = { kg: 1, tonne: 1000 };
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const fmt = n => n.toLocaleString('en-IN');

export function scoreListing(need, l) {
  const factors = [];
  // fit is 0..1, or null when the two cannot be compared (then it does not count either way)
  const add = (name, fit, reason) => factors.push({ name, fit, reason });
  if (need.keyword) {
    const k = need.keyword.toLowerCase();
    const fit = l.title.toLowerCase().includes(k) ? 1 : l.description.toLowerCase().includes(k) ? 0.7 : 0;
    add('keyword', fit, fit ? `Mentions “${need.keyword}”` : `Does not mention “${need.keyword}”`);
  }
  if (need.quantity) {
    const convertible = KG[need.unit] && KG[l.unit];
    if (!convertible && need.unit !== l.unit) add('quantity', null, `Offered in ${l.unit}, which can’t be compared with ${need.unit}`);
    else {
      const ratio = convertible ? (l.quantity * KG[l.unit]) / (need.quantity * KG[need.unit]) : l.quantity / need.quantity;
      add('quantity', Math.min(1, ratio), ratio >= 1 ? `Has ${l.quantity} ${l.unit}, enough for your ${need.quantity} ${need.unit}`
        : `Has ${l.quantity} ${l.unit}, less than your ${need.quantity} ${need.unit}`);
    }
  }
  if (need.budget !== undefined) {
    const within = l.price <= need.budget;
    add('price', within ? 1 : need.budget / l.price, l.price === 0 ? 'Free' : within ? `₹${fmt(l.price)} for the lot, within your budget`
      : `₹${fmt(l.price)} for the lot, ₹${fmt(l.price - need.budget)} over your budget`);
  }
  if (need.city || need.state) {
    const city = need.city && same(need.city, l.city) && (!need.state || same(need.state, l.state));
    const state = need.state && same(need.state, l.state);
    const whole = city || (state && !need.city); // only a state asked for: anywhere in it fully matches
    add('location', whole ? 1 : state ? 0.5 : 0, whole ? `In ${l.city}, ${l.state}` : state ? `In ${l.state}, but in ${l.city}, not ${need.city}`
      : `In ${l.city}, ${l.state}, outside the area you gave`);
  }
  if (need.condition) add('condition', l.condition === need.condition ? 1 : 0,
    l.condition === need.condition ? 'Condition is what you asked for' : `Condition is “${l.condition.replace('_', ' ')}”`);
  if (need.handover) add('handover', l[need.handover] ? 1 : 0, l[need.handover] ? `Offers ${need.handover}` : `Does not offer ${need.handover}`);
  add('availability', l.status === 'available' ? 1 : 0.4, l.status === 'available' ? 'Available now' : 'Currently reserved');

  const counted = factors.filter(f => f.fit !== null);
  const score = Math.round(100 * counted.reduce((s, f) => s + f.fit * WEIGHTS[f.name], 0) / counted.reduce((s, f) => s + WEIGHTS[f.name], 0));
  return { score, factors };
}
