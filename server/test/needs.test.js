// Needs MongoDB; uses its own database
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { syncCategories } from '../src/categories.js';
import { SAMPLES } from '../src/samples.js';

let server, base;
const origin = 'http://localhost:5173';
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test_needs' });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map(m => m.init()));
  await syncCategories();
  server = createApp({ jwtSecret: 'x'.repeat(40), clientOrigin: origin }).listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); });
const call = async (method, path, body, cookie = '') => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie, origin }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], json: await r.json().catch(() => null) };
};
const account = async (name, role) => (await call('POST', '/auth/register', { name, email: `${name}@t.in`, password: 'long-password-1', role })).cookie;

test('saved needs are private and reach suppliers anonymously', async () => {
  const [seller, buyer, other] = [await account('seller', 'supplier'), await account('buyer', 'buyer'), await account('other', 'buyer')];
  await call('POST', '/listings', SAMPLES[0], seller);
  const saved = await call('POST', '/needs', { category: SAMPLES[0].category, budget: 98765, keyword: 'coconut', city: SAMPLES[0].city }, buyer);
  assert.equal(saved.status, 201);
  assert.equal((await call('GET', '/needs', null, other)).json.needs.length, 0);
  assert.equal((await call('DELETE', '/needs/' + saved.json.need.id, null, other)).status, 404);
  assert.equal((await call('GET', '/demand', null, buyer)).status, 403);
  const { json } = await call('GET', '/demand', null, seller);
  assert.equal(json.demand[0].matches.length, 1);
  assert.doesNotMatch(JSON.stringify(json), /98765|keyword|budget|buyer/);
  assert.equal((await call('DELETE', '/needs/' + saved.json.need.id, null, buyer)).status, 204);
});
