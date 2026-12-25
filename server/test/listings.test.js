// Needs MongoDB. Uses its own database so it can run alongside auth.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { syncCategories } from '../src/categories.js';
import { SAMPLES } from '../src/samples.js';

let server, base;
const origin = 'http://localhost:5173';
// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64');
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test_listings' });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map(m => m.init()));
  await syncCategories();
  server = createApp({ jwtSecret: 'x'.repeat(40), clientOrigin: origin, authLimit: 100 }).listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); });

const call = async (method, path, { body, cookie = '', type = 'application/json', from = origin } = {}) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': type, cookie, origin: from }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  const raw = await r.text();
  let json; try { json = JSON.parse(raw); } catch { /* not JSON */ }
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], type: r.headers.get('content-type'), raw, json };
};
const account = async (email, role) =>
  (await call('POST', '/auth/register', { body: { name: role, email, password: 'long-password-1', role } })).cookie;

test('listings: ownership, hazards, photos and search', async () => {
  const a = await account('a@example.com', 'supplier'), b = await account('b@example.com', 'supplier'), buyer = await account('c@example.com', 'buyer');
  const body = SAMPLES[0];
  assert.equal((await call('POST', '/listings', { body })).status, 401);
  assert.equal((await call('POST', '/listings', { body, cookie: buyer })).status, 403);
  assert.equal((await call('POST', '/listings', { body, cookie: a, from: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', '/listings', { body: { ...body, title: 'Old car batteries' }, cookie: a })).status, 422);
  assert.equal((await call('POST', '/listings', { body: { ...body, specs: 'soaked in diesel' }, cookie: a })).status, 422);
  const made = await call('POST', '/listings', { body, cookie: a });
  assert.equal(made.status, 201);
  const path = `/listings/${made.json.listing.id}`;

  assert.equal((await call('PUT', path, { body, cookie: b })).status, 403);
  assert.equal((await call('DELETE', path, { cookie: b })).status, 403);
  assert.equal((await call('POST', `${path}/images`, { body: PNG, type: 'image/png', cookie: b })).status, 403);
  assert.equal((await call('POST', `${path}/images`, { body: Buffer.from('<svg></svg>'.repeat(5)), type: 'image/png', cookie: a })).status, 400);
  assert.equal((await call('POST', `${path}/images`, { body: Buffer.alloc(3 * 1024 * 1024), type: 'image/png', cookie: a })).status, 413);
  const uploads = await Promise.all(Array.from({ length: 7 }, () => call('POST', `${path}/images`, { body: PNG, type: 'image/png', cookie: a })));
  assert.equal(uploads.filter(u => u.status === 201).length, 5);
  const imageId = uploads.find(u => u.status === 201).json.id;
  assert.equal((await call('GET', `/images/${imageId}`)).type, 'image/png');
  // The website is on another domain, so only photos may opt out of the same-origin resource policy
  const photo = await fetch(`${base}/images/${imageId}`);
  assert.equal(photo.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.equal((await fetch(`${base}/listings`)).headers.get('cross-origin-resource-policy'), 'same-origin');
  await photo.arrayBuffer();

  const found = await call('GET', '/listings?q=coconut&category=agricultural&maxPrice=2000&city=coimbatore');
  assert.equal(found.json.total, 1);
  assert.ok(!found.raw.includes('a@example.com'));
  assert.equal((await call('GET', '/listings?free=1')).json.total, 0);
  assert.equal((await call('GET', '/listings?q[$ne]=1')).status, 400);
  assert.equal((await call('GET', '/listings/nonsense')).status, 404);
  assert.equal((await call('GET', '/categories')).json.categories.length, 10);

  assert.equal((await call('PUT', path, { body: { ...body, status: 'sold' }, cookie: a })).status, 200);
  assert.equal((await call('GET', '/listings')).json.total, 0);
  assert.equal((await call('GET', '/my/listings', { cookie: a })).json.listings.length, 1);
  assert.equal((await call('DELETE', path, { cookie: a })).status, 204);
  assert.equal((await call('GET', `/images/${imageId}`)).status, 404);
});

test('matching and identification over HTTP', async () => {
  const seller = await account('m@example.com', 'supplier'), buyer = await account('n@example.com', 'buyer');
  await call('POST', '/listings', { body: SAMPLES[0], cookie: seller });
  const m = await call('GET', '/matches?category=agricultural&keyword=coconut&city=Coimbatore');
  assert.equal(m.status, 200);
  assert.equal(m.json.matches[0].score, 100);
  assert.ok(!m.raw.includes('example.com'));
  assert.equal((await call('GET', '/matches')).status, 400);
  assert.equal((await call('GET', '/matches?category[$ne]=x')).status, 400);

  const body = { title: 'Sawdust', image: PNG.toString('base64') };
  assert.equal((await call('POST', '/identify', { body })).status, 401);
  assert.equal((await call('POST', '/identify', { body, cookie: buyer })).status, 403);
  assert.equal((await call('POST', '/identify', { body, cookie: seller, from: 'https://evil.example' })).status, 403);
  const ok = await call('POST', '/identify', { body, cookie: seller });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.suggestion.ai, false);
  assert.equal((await call('POST', '/identify', { body: { image: Buffer.from('<svg onload=alert(1)>').toString('base64') }, cookie: seller })).status, 400);
  assert.equal((await call('POST', '/identify', { body: { title: 'a', description: 'x'.repeat(4e6) }, cookie: seller })).status, 413);
});

test('industrial exchange lists bulk and recurring supply only', async () => {
  const c = await account('d@example.com', 'industrial');
  for (const extra of [{ title: 'Weekly offcuts', supply: 'weekly', specs: 'Grade A' }, { title: 'Large bulk lot', bulk: true }])
    assert.equal((await call('POST', '/listings', { body: { ...SAMPLES[0], ...extra }, cookie: c })).status, 201);
  const titles = async q => (await call('GET', '/listings?' + q)).json.listings.map(l => l.title).sort();
  assert.deepEqual(await titles('industrial=1'), ['Large bulk lot', 'Weekly offcuts']);
  assert.deepEqual(await titles('industrial=1&q=grade'), ['Weekly offcuts']);
  assert.deepEqual(await titles('supply=weekly'), ['Weekly offcuts']);
});
