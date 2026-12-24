// Every API route: sign-in, role and ownership checks, malformed ids and bodies. Needs MongoDB; uses its own database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { syncCategories } from '../src/categories.js';
import User from '../src/User.js';

let server, base;
const mails = [];
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test_routes' });
  await mongoose.connection.dropDatabase();
  const mailer = { enabled: true, send: async m => { mails.push(m); } };
  server = createApp({ jwtSecret: 'x'.repeat(40), clientOrigin: 'http://localhost:5173', mailer, authLimit: 1000 }).listen(0);
  await Promise.all(Object.values(mongoose.models).map(m => m.init()));
  await syncCategories();
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); });

const call = async (method, path, { body, raw, type = 'application/json', cookie = '', headers = {} } = {}) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': type, cookie, ...headers }, body: raw ?? (body && JSON.stringify(body)) });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, json, cookie: r.headers.get('set-cookie')?.split(';')[0] };
};
const is = async (status, method, path, opts) => {
  const r = await call(method, path, opts);
  assert.equal(r.status, status, `${method} ${path}: got ${r.status} ${JSON.stringify(r.json)}`);
  return r;
};
const join = async (name, role) => (await is(201, 'POST', '/auth/register',
  { body: { name, email: `${name}@example.com`, password: 'long-password-1', role: role === 'admin' ? 'buyer' : role } })).cookie;

test('every route answers correctly', async () => {
  const seller = await join('seller', 'supplier'), buyer = await join('buyer', 'buyer'), other = await join('other', 'supplier');
  const admin = await join('admin', 'admin');
  await User.updateOne({ email: 'admin@example.com' }, { role: 'admin' });
  const nobody = 'a'.repeat(24);

  // signed out
  for (const [m, p] of [['POST', '/auth/logout'], ['GET', '/auth/me'], ['POST', '/auth/verify/request'], ['GET', '/admin/users'], ['PATCH', `/admin/users/${nobody}`],
    ['POST', `/listings/${nobody}/reports`], ['GET', '/admin/reports'], ['PATCH', `/admin/reports/${nobody}`], ['GET', '/admin/listings'], ['PATCH', `/admin/listings/${nobody}`],
    ['POST', '/identify'], ['POST', `/listings/${nobody}/enquiries`], ['GET', '/enquiries'], ['POST', `/enquiries/${nobody}/messages`], ['PATCH', `/enquiries/${nobody}`],
    ['GET', '/needs'], ['POST', '/needs'], ['DELETE', `/needs/${nobody}`], ['GET', '/demand'], ['GET', '/my/listings'], ['POST', '/listings'],
    ['PUT', `/listings/${nobody}`], ['DELETE', `/listings/${nobody}`], ['POST', `/listings/${nobody}/images`], ['DELETE', `/listings/${nobody}/images/${nobody}`]])
    await is(401, m, p);

  // admin routes refuse everyone else
  for (const cookie of [seller, buyer])
    for (const [m, p] of [['GET', '/admin/users'], ['PATCH', `/admin/users/${nobody}`], ['GET', '/admin/reports'], ['PATCH', `/admin/reports/${nobody}`], ['GET', '/admin/listings'], ['PATCH', `/admin/listings/${nobody}`]])
      await is(403, m, p, { cookie, body: m === 'GET' ? undefined : {} });
  for (const [m, p] of [['POST', '/identify'], ['GET', '/demand'], ['POST', '/listings']]) await is(403, m, p, { cookie: buyer });

  // public reads, malformed ids and queries
  assert.ok((await is(200, 'GET', '/categories')).json.categories.length);
  await is(200, 'GET', '/listings');
  for (const q of ['page=0', 'limit=100000', 'sort=x', 'category[$ne]=1', 'unknown=1']) assert.ok((await call('GET', `/listings?${q}`)).status < 500, q);
  await is(400, 'GET', '/matches');
  for (const id of ['x', nobody, 'aaaaaaaaaaaa']) { await is(404, 'GET', `/listings/${id}`); await is(404, 'GET', `/images/${id}`); }
  await is(404, 'GET', '/nothing');

  // bad bodies are 4xx, never 500
  await is(400, 'POST', '/auth/register', { raw: '{bad' });
  await is(400, 'POST', '/auth/register', { body: { name: 'x', email: 'x', password: 'short', role: 'admin' } });
  await is(409, 'POST', '/auth/register', { body: { name: 'dup', email: 'SELLER@example.com', password: 'long-password-1', role: 'buyer' } });
  await is(400, 'POST', '/auth/login', { body: { email: { $ne: null }, password: 'x' } });
  await is(401, 'POST', '/auth/login', { body: { email: 'none@example.com', password: 'x' } });
  await is(200, 'POST', '/auth/login', { body: { email: 'seller@example.com', password: 'long-password-1' } });
  await is(400, 'POST', '/auth/forgot');
  await is(400, 'POST', '/auth/reset', { body: { token: 'x', password: 'long-password-2' } });
  await is(400, 'POST', '/auth/verify', { body: { token: 'a'.repeat(43) } });
  await is(429, 'POST', '/auth/verify/request', { cookie: seller }); // one was sent at registration
  await is(403, 'POST', '/listings', { cookie: seller, headers: { origin: 'https://evil.example' } });
  await is(413, 'POST', '/needs', { cookie: buyer, body: { keyword: 'x'.repeat(30000) } });

  // listings and photos
  const listing = { title: 'Cardboard offcuts', description: 'Clean dry cardboard offcuts from packing.', category: (await call('GET', '/categories')).json.categories[0].slug,
    quantity: 50, unit: 'kg', price: 100, condition: 'clean', status: 'available', city: 'Hyderabad', state: 'Telangana', pickup: true, delivery: false };
  await is(400, 'POST', '/listings', { cookie: seller, body: { ...listing, owner: nobody } });
  const made = await is(201, 'POST', '/listings', { cookie: seller, body: listing });
  const id = made.json.listing.id;
  await is(200, 'GET', `/listings/${id}`);
  await is(200, 'PUT', `/listings/${id}`, { cookie: seller, body: { ...listing, price: 90 } });
  await is(403, 'PUT', `/listings/${id}`, { cookie: other, body: listing });
  await is(403, 'DELETE', `/listings/${id}`, { cookie: other });
  await is(200, 'GET', '/my/listings', { cookie: seller });
  await is(200, 'GET', `/matches?category=${listing.category}`);
  await is(200, 'POST', '/identify', { cookie: seller, body: { title: 'Cardboard boxes' } });
  await is(400, 'POST', '/identify', { cookie: seller, body: {} });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  for (const [type, raw] of [['image/png', 'not an image'], ['text/plain', 'x'], ['application/json', '{}'], ['image/png', '']])
    assert.ok([400, 415, 422].includes((await call('POST', `/listings/${id}/images`, { cookie: seller, type, raw })).status), type);
  await is(403, 'POST', `/listings/${id}/images`, { cookie: other, type: 'image/png', raw: png });
  const image = (await is(201, 'POST', `/listings/${id}/images`, { cookie: seller, type: 'image/png', raw: png })).json.id;
  await is(200, 'GET', `/images/${image}`);
  await is(404, 'DELETE', `/listings/${id}/images/${nobody}`, { cookie: seller });
  await is(204, 'DELETE', `/listings/${id}/images/${image}`, { cookie: seller });

  // enquiries
  await is(403, 'POST', `/listings/${id}/enquiries`, { cookie: seller, body: { message: 'my own' } });
  const enquiry = (await is(201, 'POST', `/listings/${id}/enquiries`, { cookie: buyer, body: { message: 'Still available?' } })).json.enquiry.id;
  await is(409, 'POST', `/listings/${id}/enquiries`, { cookie: buyer, body: { message: 'Again' } });
  await is(200, 'GET', '/enquiries', { cookie: buyer });
  await is(404, 'POST', `/enquiries/${enquiry}/messages`, { cookie: other, body: { message: 'intruder' } });
  await is(404, 'PATCH', `/enquiries/${enquiry}`, { cookie: other, body: { status: 'closed' } });
  await is(200, 'POST', `/enquiries/${enquiry}/messages`, { cookie: seller, body: { message: 'Yes' } });
  await is(403, 'PATCH', `/enquiries/${enquiry}`, { cookie: buyer, body: { status: 'accepted' } });
  await is(200, 'PATCH', `/enquiries/${enquiry}`, { cookie: seller, body: { status: 'accepted' } });

  // needs and demand
  const need = (await is(201, 'POST', '/needs', { cookie: buyer, body: { category: listing.category } })).json.need.id;
  await is(200, 'GET', '/needs', { cookie: buyer });
  await is(200, 'GET', '/demand', { cookie: seller });
  for (const bad of ['x', 'aaaaaaaaaaaa', nobody]) await is(404, 'DELETE', `/needs/${bad}`, { cookie: buyer });
  await is(404, 'DELETE', `/needs/${need}`, { cookie: seller });
  await is(204, 'DELETE', `/needs/${need}`, { cookie: buyer });

  // reports and admin
  await is(201, 'POST', `/listings/${id}/reports`, { cookie: buyer, body: { reason: 'scam' } });
  const [report] = (await is(200, 'GET', '/admin/reports', { cookie: admin })).json.reports;
  await is(204, 'PATCH', `/admin/reports/${report.id}`, { cookie: admin, body: { status: 'dismissed' } });
  await is(200, 'GET', '/admin/listings', { cookie: admin });
  await is(200, 'PATCH', `/admin/listings/${id}`, { cookie: admin, body: { reason: 'Testing hide' } });
  await is(404, 'GET', `/listings/${id}`);
  await is(200, 'PATCH', `/admin/listings/${id}`, { cookie: admin, body: { reason: '' } });
  const users = (await is(200, 'GET', '/admin/users', { cookie: admin })).json.users;
  const target = users.find(u => u.email === 'other@example.com').id;
  await is(200, 'PATCH', `/admin/users/${target}`, { cookie: admin, body: { reason: 'Testing suspension' } });
  await is(401, 'GET', '/auth/me', { cookie: other });
  await is(200, 'PATCH', `/admin/users/${target}`, { cookie: admin, body: { reason: '' } });

  await is(204, 'DELETE', `/listings/${id}`, { cookie: seller });
  await is(204, 'POST', '/auth/logout', { cookie: buyer, body: {} });
  await is(401, 'GET', '/auth/me', { cookie: buyer });
});
