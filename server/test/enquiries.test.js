// Needs MongoDB; uses its own database
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';

let server, base;
const origin = 'http://localhost:5173';
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test_enquiries' });
  await mongoose.connection.dropDatabase();
  const { syncCategories } = await import('../src/categories.js');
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

test('enquiry permissions, replies, status and history', async () => {
  const [seller, buyer, other] = [await account('seller', 'supplier'), await account('buyer', 'buyer'), await account('other', 'buyer')];
  const { SAMPLES } = await import('../src/samples.js');
  const made = await call('POST', '/listings', SAMPLES[0], seller);
  assert.equal(made.status, 201, JSON.stringify(made.json));
  const id = made.json.listing.id, send = who => call('POST', `/listings/${id}/enquiries`, { message: 'Is this available?' }, who);
  assert.equal((await send('')).status, 401);
  assert.equal((await send(seller)).status, 403);
  const first = await send(buyer);
  assert.equal(first.status, 201);
  assert.equal((await send(buyer)).status, 409);
  assert.ok(!JSON.stringify(first.json).includes('@t.in'));
  const path = '/enquiries/' + first.json.enquiry.id;
  assert.equal((await call('GET', '/enquiries', null, other)).json.enquiries.length, 0);
  assert.equal((await call('POST', path + '/messages', { message: 'hello' }, other)).status, 404);
  assert.equal((await call('PATCH', path, { status: 'accepted' }, buyer)).status, 403);
  assert.equal((await call('POST', path + '/messages', { message: 'Yes it is' }, seller)).json.enquiry.messages.length, 2);
  assert.equal((await call('PATCH', path, { status: 'accepted' }, seller)).status, 200);
  assert.equal((await call('PATCH', path, { status: 'declined' }, seller)).status, 409);
  assert.equal((await call('DELETE', '/listings/' + id, null, seller)).status, 204);
  const [kept] = (await call('GET', '/enquiries', null, buyer)).json.enquiries;
  assert.equal(kept.status, 'closed');
  assert.deepEqual(kept.history.map(h => h.status), ['open', 'accepted', 'closed']);
  assert.equal((await call('POST', path + '/messages', { message: 'still there?' }, buyer)).status, 409);
});
