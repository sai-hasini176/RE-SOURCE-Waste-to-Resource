// No database needed: node --test test/rules.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listingSchema, searchSchema, buildSearch, findHazards } from '../src/rules.js';
import { cleanImage } from '../src/images.js';
import { SAMPLES } from '../src/samples.js';

test('hazardous material is refused, ordinary material is not', () => {
  for (const t of ['Old car batteries', 'asbestos sheets', 'Used engine oil drums', 'hospital waste', 'E-waste lot', 'LPG cylinders', 'battery'])
    assert.ok(findHazards(t).length, t);
  for (const t of ['Coconut husks', 'Acid-free paper offcuts', 'Cotton batting scraps', 'Clean glass jars'])
    assert.deepEqual(findHazards(t), [], t);
});

test('listing validation', () => {
  for (const s of SAMPLES) { listingSchema.parse(s); assert.deepEqual(findHazards(`${s.title} ${s.description}`), []); }
  const ok = SAMPLES[0];
  for (const bad of [{ price: -1 }, { quantity: 0 }, { quantity: '5' }, { owner: 'x' }, { images: [] }, { pickup: false }, { address: '12 Home Street' }, { title: { $ne: null } }])
    assert.equal(listingSchema.safeParse({ ...ok, ...bad }).success, false, JSON.stringify(bad));
});

test('search input cannot inject operators or patterns', () => {
  assert.equal(searchSchema.safeParse({ q: { $ne: 1 } }).success, false);
  assert.equal(searchSchema.safeParse({ city: ['a', 'b'] }).success, false);
  assert.equal(searchSchema.safeParse({ limit: '1000' }).success, false);
  const { filter, skip } = buildSearch(searchSchema.parse({ q: '.*(a+)+', city: 'Pune', page: '3', free: '1', maxPrice: '50' }));
  assert.ok(filter.$or[0].title.test('x .*(a+)+ y'));
  assert.ok(!filter.$or[0].title.test('aaaa'));
  assert.ok(filter.city.test('pune') && !filter.city.test('Pune East'));
  assert.equal(filter.price, 0);
  assert.equal(skip, 24);
});

test('uploads are checked by content', () => {
  for (const b of [Buffer.from('<svg onload=alert(1)></svg>'), Buffer.from('GIF89a' + 'x'.repeat(30)), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.alloc(40)])
    assert.throws(() => cleanImage(b), /valid JPEG/);
});
