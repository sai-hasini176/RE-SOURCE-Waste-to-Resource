// Needs MongoDB; uses its own database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import User from '../src/User.js';
import { SAMPLES } from '../src/samples.js';

let server, base;
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test_admin' });
  await mongoose.connection.dropDatabase();
  server = createApp({ jwtSecret: 'x'.repeat(40), clientOrigin: 'http://localhost:5173' }).listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); });
const call = async (method, path, cookie = '', body) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], json: await r.json().catch(() => null) };
};
const account = async (email, role) => (await call('POST', '/auth/register', '', { name: 'Test', email, password: 'long-password-1', role })).cookie;

test('admin can hide and restore a listing', async () => {
  const seller = await account('s@example.com', 'supplier'), buyer = await account('b@example.com', 'buyer'), admin = await account('a@example.com', 'buyer');
  await User.updateOne({ email: 'a@example.com' }, { role: 'admin' });
  const id = (await call('POST', '/listings', seller, SAMPLES[0])).json.listing.id;
  const path = `/admin/listings/${id}`;
  assert.equal((await call('PATCH', path, seller, { reason: 'Not allowed' })).status, 403);
  assert.equal((await call('POST', `/listings/${id}/enquiries`, buyer, { message: 'Is this still available?' })).status, 201);
  assert.equal((await call('PATCH', path, admin, { reason: 'Misleading' })).status, 200);
  assert.equal((await call('GET', '/listings')).json.total, 0);
  assert.equal((await call('GET', `/listings/${id}`, buyer)).status, 404);
  assert.equal((await call('GET', `/listings/${id}`, seller)).json.listing.hiddenReason, 'Misleading');
  assert.equal((await call('GET', '/enquiries', buyer)).json.enquiries[0].status, 'closed');
  assert.equal((await call('PATCH', path, admin, { reason: '' })).status, 200);
  assert.equal((await call('GET', '/listings')).json.total, 1);
});
