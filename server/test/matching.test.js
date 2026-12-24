// No database needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchSchema, scoreListing } from '../src/matching.js';

const listing = { title: 'Dry coconut husks', description: 'Stored under cover.', quantity: 2, unit: 'tonne', price: 1500, condition: 'sorted', status: 'available', city: 'Coimbatore', state: 'Tamil Nadu', pickup: true, delivery: false };
const score = need => scoreListing(matchSchema.parse({ category: 'agricultural', ...need }), listing);
const factor = (r, name) => r.factors.find(f => f.name === name);

test('only stated needs are scored', () => {
  assert.deepEqual(score({}).factors.map(f => f.name), ['availability']);
  assert.equal(score({}).score, 100);
});
test('all criteria met', () => {
  assert.equal(score({ keyword: 'coconut', quantity: '500', unit: 'kg', budget: '2000', condition: 'sorted', city: 'coimbatore', handover: 'pickup' }).score, 100);
});
test('shortfalls are explained and lower the score', () => {
  const r = score({ quantity: 4, unit: 'tonne', budget: 750, city: 'Chennai', state: 'Tamil Nadu', handover: 'delivery' });
  assert.equal(factor(r, 'quantity').fit, 0.5);
  assert.equal(factor(r, 'price').fit, 0.5);
  assert.match(factor(r, 'price').reason, /₹750 over/);
  assert.equal(factor(r, 'location').fit, 0.5);
  assert.equal(factor(r, 'handover').fit, 0);
  assert.equal(r.score, 47); // (10 + 10 + 10 + 0 + 5) / 75
});
test('a state on its own is a full location match', () => {
  assert.equal(factor(score({ state: 'tamil nadu' }), 'location').fit, 1);
});
test('units that cannot be compared do not count', () => {
  const r = score({ quantity: 10, unit: 'bag' });
  assert.equal(factor(r, 'quantity').fit, null);
  assert.equal(r.score, 100);
});
test('input is validated', () => {
  for (const bad of [{}, { category: 'x' }, { category: 'wood', quantity: 5 }, { category: 'wood', keyword: ['a'] }]) assert.throws(() => matchSchema.parse(bad));
});
