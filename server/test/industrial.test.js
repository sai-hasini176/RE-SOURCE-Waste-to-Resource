// No database needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listingSchema, searchSchema, buildSearch } from '../src/rules.js';
import { SAMPLES } from '../src/samples.js';

test('industrial fields and search', () => {
  assert.equal(listingSchema.parse(SAMPLES[0]).supply, 'once');
  assert.throws(() => listingSchema.parse({ ...SAMPLES[0], supply: 'daily' }));
  const { filter } = buildSearch(searchSchema.parse({ q: 'bale', industrial: '1' }));
  assert.ok(filter.$or && filter.$and); // text search must not overwrite the industrial filter
});
