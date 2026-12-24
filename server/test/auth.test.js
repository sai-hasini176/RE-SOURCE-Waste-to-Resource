import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import User from '../src/User.js';
let server, base;
const origin = 'http://localhost:5173';
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test' });
  await mongoose.connection.dropDatabase(); await User.init();
  server = createApp({ jwtSecret: 'x'.repeat(40), clientOrigin: origin, authLimit: 100 }).listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); });
const call = async (path, body, cookie = '', from = origin) => {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie, origin: from }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], raw: await r.text() };
};
const user = { name: 'Asha', email: 'asha@example.com', password: 'long-password-1', role: 'supplier' };

test('registration, login, roles and logout', async () => {
  assert.equal((await call('/auth/register', { ...user, role: 'admin' })).status, 400);
  const reg = await call('/auth/register', user);
  assert.equal(reg.status, 201);
  assert.ok(!reg.raw.includes('passwordHash'));
  assert.equal((await call('/auth/register', user)).status, 409);
  assert.equal((await call('/auth/login', { email: user.email })).status, 400);
  assert.equal((await call('/auth/login', { email: user.email, password: 'wrong' })).status, 401);
  assert.equal((await call('/auth/login', { email: { $ne: null }, password: 'x' })).status, 400);
  assert.equal((await call('/auth/register', user, '', 'https://evil.example')).status, 403);
  const { cookie } = await call('/auth/login', { email: user.email, password: user.password });
  assert.equal((await call('/auth/me', null, cookie)).status, 200);
  assert.equal((await call('/admin/users', null, cookie)).status, 403);
  await User.updateOne({ email: user.email }, { role: 'admin' });
  assert.equal((await call('/admin/users', null, cookie)).status, 200);
  assert.equal((await call('/auth/logout', {}, cookie)).status, 204);
  assert.equal((await call('/auth/me', null, cookie)).status, 401);
});
