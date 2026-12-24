// Lockout, parallel requests, audit log and headers. Needs MongoDB; uses its own database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { syncCategories } from '../src/categories.js';
import { Listing } from '../src/Listing.js';
import { Need } from '../src/needs.js';
import User from '../src/User.js';

let server, base;
const mails = [];
const start = async options => {
  const s = createApp({ jwtSecret: 'x'.repeat(40), clientOrigin: 'http://localhost:5173', authLimit: 1000, mailer: { enabled: true, send: async m => { mails.push(m); } }, ...options }).listen(0);
  return [s, `http://localhost:${s.address().port}/api`];
};
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test_security' });
  await mongoose.connection.dropDatabase();
  [server, base] = await start();
  await Promise.all(Object.values(mongoose.models).map(m => m.init()));
  await syncCategories();
});
after(async () => { server.close(); await mongoose.disconnect(); });

const call = async (method, path, body, cookie = '', from = base) => {
  const r = await fetch(from + path, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  return { status: r.status, headers: r.headers, json: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] };
};
const register = (name, role = 'supplier', password = 'long-password-1') => call('POST', '/auth/register', { name, email: `${name}@example.com`, password, role });
const login = (name, password = 'long-password-1') => call('POST', '/auth/login', { email: `${name}@example.com`, password });

test('failed sign-ins lock the account, even in parallel, and a reset unlocks it', async () => {
  await register('lock');
  const guesses = await Promise.all(Array.from({ length: 25 }, () => login('lock', 'wrong-password')));
  assert.ok(guesses.every(g => g.status === 401));
  assert.equal((await User.findOne({ email: 'lock@example.com' }).select('+loginAttempts')).loginAttempts, 10);
  const locked = await login('lock');
  assert.equal(locked.status, 401);
  assert.equal(locked.json.error, (await login('nobody')).json.error);
  await call('POST', '/auth/forgot', { email: 'lock@example.com' });
  for (let i = 0; i < 100 && !mails.some(m => m.text.includes('/reset#')); i++) await new Promise(r => setTimeout(r, 20));
  const token = mails.find(m => m.text.includes('/reset#')).text.match(/#token=([\w-]+)/)[1];
  assert.equal((await call('POST', '/auth/reset', { token, password: 'long-password-2' })).status, 200);
  assert.equal((await login('lock', 'long-password-2')).status, 200);
});

test('the lock ends after the window', async () => {
  await register('wait');
  await User.updateOne({ email: 'wait@example.com' }, { loginAttempts: 10, loginWindow: new Date(Date.now() - 16 * 60e3) });
  assert.equal((await login('wait')).status, 200);
});

test('passwords longer than bcrypt reads are refused', async () => {
  assert.equal((await register('long', 'buyer', 'é'.repeat(40))).status, 400);
});

test('parallel requests cannot pass the caps', async () => {
  const { cookie, json } = await register('cap');
  const category = (await call('GET', '/categories')).json.categories[0].slug;
  const listing = { title: 'Cardboard offcuts', description: 'Clean dry cardboard offcuts from packing.', category, quantity: 1, unit: 'kg', price: 1, condition: 'clean', status: 'available', city: 'Pune', state: 'Maharashtra', pickup: true, delivery: false };
  await Listing.insertMany(Array.from({ length: 99 }, () => ({ ...listing, owner: json.user.id })));
  await Need.insertMany(Array.from({ length: 9 }, () => ({ category, owner: json.user.id })));
  await Promise.all(Array.from({ length: 15 }, () => [call('POST', '/listings', listing, cookie), call('POST', '/needs', { category }, cookie)]).flat());
  assert.ok(await Listing.countDocuments({ owner: json.user.id }) <= 100);
  assert.ok(await Need.countDocuments({ owner: json.user.id }) <= 10);
});

test('admin actions are recorded and only admins read them', async () => {
  const target = (await register('target')).json.user.id;
  const { cookie } = await register('boss', 'buyer');
  assert.equal((await call('GET', '/admin/audit', undefined, cookie)).status, 403);
  await User.updateOne({ email: 'boss@example.com' }, { role: 'admin' });
  await call('PATCH', `/admin/users/${target}`, { reason: 'Testing audit' }, cookie);
  const { entries } = (await call('GET', '/admin/audit', undefined, cookie)).json;
  assert.ok(entries.some(e => e.action === 'user.suspended' && e.target === target && e.reason === 'Testing audit'));
});

test('rate limits and cache headers', async () => {
  const [s, url] = await start({ apiLimit: 2, writeLimit: 1 });
  const first = await call('GET', '/categories', undefined, '', url);
  assert.equal(first.headers.get('cache-control'), 'no-store');
  await call('GET', '/categories', undefined, '', url);
  assert.equal((await call('GET', '/categories', undefined, '', url)).status, 429);
  s.close();
  const [s2, url2] = await start({ writeLimit: 1 });
  const { cookie } = await register('busy');
  await call('DELETE', `/needs/${'a'.repeat(24)}`, undefined, cookie, url2);
  assert.equal((await call('DELETE', `/needs/${'a'.repeat(24)}`, undefined, cookie, url2)).status, 429);
  s2.close();
});
