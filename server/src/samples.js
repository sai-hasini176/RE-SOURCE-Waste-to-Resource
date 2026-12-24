const s = (title, category, quantity, unit, price, condition, city, state, description) =>
  ({ title, category, quantity, unit, price, condition, city, state, description, pickup: true, delivery: false });
export const SAMPLES = [
  s('[Sample] Dry coconut husks', 'agricultural', 500, 'kg', 1500, 'sorted', 'Coimbatore', 'Tamil Nadu', 'Demo listing. Dry husks stored under cover, suitable for coir or growing media.'),
  s('[Sample] Old newspapers in bundles', 'paper', 80, 'bundle', 1600, 'clean', 'Pune', 'Maharashtra', 'Demo listing. Flat, dry newspapers tied in bundles of about five kilograms.'),
  s('[Sample] Cotton cutting scraps', 'textile', 120, 'kg', 2400, 'mixed', 'Tiruppur', 'Tamil Nadu', 'Demo listing. Mixed colour cotton offcuts from garment cutting tables.'),
  s('[Sample] Untreated wooden pallets', 'wood', 25, 'piece', 2500, 'needs_processing', 'Ahmedabad', 'Gujarat', 'Demo listing. Some boards are broken; good for repair or furniture projects.'),
  s('[Sample] Glass jars, assorted sizes', 'glass', 200, 'piece', 0, 'clean', 'Bengaluru', 'Karnataka', 'Demo listing. Washed jars with lids, free to anyone who can collect them.'),
  s('[Sample] Rice husk', 'agricultural', 3, 'tonne', 9000, 'sorted', 'Raipur', 'Chhattisgarh', 'Demo listing. Bagged rice husk from milling, kept dry in a covered shed.'),
];
