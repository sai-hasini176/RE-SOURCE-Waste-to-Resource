// Needs MongoDB; uses its own database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import User from '../src/User.js';
import { SAMPLES } from '../src/samples.js';

let server, base;
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test_reports' });
  await mongoose.connection.dropDatabase();
  server = createApp({ jwtSecret: 'x'.repeat(40), clientOrigin: 'http://localhost:5173' }).listen(0);
  await Promise.all(Object.values(mongoose.models).map(m => m.init())); // unique indexes
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); });
const call = async (method, path, cookie = '', body) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], json: await r.json().catch(() => null) };
};
const register = (email, role) => call('POST', '/auth/register', '', { name: 'Test', email, password: 'long-password-1', role });
const login = email => call('POST', '/auth/login', '', { email, password: 'long-password-1' });
const setup = async () => {
  const seller = await register('s@example.com', 'supplier'), buyer = (await register('b@example.com', 'buyer')).cookie;
  const admin = (await register('a@example.com', 'buyer')).cookie;
  await User.updateOne({ email: 'a@example.com' }, { role: 'admin' });
  const id = (await call('POST', '/listings', seller.cookie, SAMPLES[0])).json.listing.id;
  return { seller: seller.cookie, sellerId: seller.json.user.id, buyer, admin, id };
};

test('reports and suspension', async () => {
  const { seller, sellerId, buyer, admin, id } = await setup();
  const report = who => call('POST', `/listings/${id}/reports`, who, { reason: 'scam' });
  assert.equal((await report('')).status, 401);
  assert.equal((await report(seller)).status, 403);
  assert.equal((await report(buyer)).status, 201);
  assert.equal((await report(buyer)).status, 409);
  assert.equal((await call('GET', '/admin/reports', buyer)).status, 403);
  const open = (await call('GET', '/admin/reports', admin)).json.reports;
  assert.equal(open.length, 1);
  assert.equal(open[0].ownerId, sellerId);
  assert.equal((await call('PATCH', `/admin/reports/${open[0].id}`, admin, { status: 'dismissed' })).status, 204);
  assert.equal((await report(buyer)).status, 201); // may report again once resolved

  assert.equal((await call('POST', `/listings/${id}/enquiries`, buyer, { message: 'Is this still available?' })).status, 201);
  const path = `/admin/users/${sellerId}`;
  assert.equal((await call('PATCH', path, buyer, { reason: 'Repeated scams' })).status, 403);
  assert.equal((await call('PATCH', path, admin, { reason: 'Repeated scams' })).status, 200);
  assert.equal((await call('GET', '/auth/me', seller)).status, 401);
  assert.equal((await login('s@example.com')).status, 403);
  assert.equal((await call('GET', '/listings')).json.total, 0);
  assert.equal((await call('GET', `/listings/${id}`, buyer)).status, 404);
  assert.equal((await call('GET', '/enquiries', buyer)).json.enquiries[0].status, 'closed');
  assert.equal((await call('GET', '/admin/reports', admin)).json.reports.length, 0);

  assert.equal((await call('PATCH', path, admin, { reason: '' })).status, 200);
  assert.equal((await call('GET', '/auth/me', seller)).status, 401); // old session stays dead
  assert.equal((await login('s@example.com')).status, 200);
  assert.equal((await call('GET', '/listings')).json.total, 1);
  const adminId = (await call('GET', '/auth/me', admin)).json.user.id;
  assert.equal((await call('PATCH', `/admin/users/${adminId}`, admin, { reason: 'Not possible' })).status, 403);
});
