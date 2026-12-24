// Needs MongoDB; uses its own database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import User from '../src/User.js';

let server, base;
const mails = [];
before(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { dbName: 'w2r_test_account' });
  await mongoose.connection.dropDatabase();
  const mailer = { enabled: true, send: async m => { mails.push(m); } };
  server = createApp({ jwtSecret: 'x'.repeat(40), clientOrigin: 'http://localhost:5173', mailer }).listen(0);
  await Promise.all(Object.values(mongoose.models).map(m => m.init()));
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); });
const call = async (method, path, body, cookie = '') => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], json: await r.json().catch(() => null) };
};
const tokenFrom = mail => mail.text.match(/#token=([\w-]+)/)[1];
// sending is deliberately not awaited by the server
const mailCount = async n => { for (let i = 0; i < 100 && mails.length < n; i++) await new Promise(r => setTimeout(r, 20)); assert.equal(mails.length, n); };

test('verify email, then reset the password', async () => {
  const email = 'u@example.com';
  const { cookie } = await call('POST', '/auth/register', { name: 'Test', email, password: 'long-password-1', role: 'buyer' });
  await mailCount(1);
  const verify = tokenFrom(mails[0]);
  assert.equal((await call('POST', '/auth/verify', { token: verify })).status, 200);
  assert.equal((await call('POST', '/auth/verify', { token: verify })).status, 400);
  assert.equal((await call('GET', '/auth/me', undefined, cookie)).json.user.emailVerified, true);

  assert.equal((await call('POST', '/auth/forgot', { email: 'nobody@example.com' })).status, 200);
  assert.equal((await call('POST', '/auth/forgot', { email })).status, 200);
  assert.equal((await call('POST', '/auth/forgot', { email })).status, 200); // inside the cooldown: no second mail
  await mailCount(2);
  const token = tokenFrom(mails[1]);
  assert.notEqual((await User.findOne({ email }).select('+resetHash')).resetHash, token);
  assert.equal((await call('POST', '/auth/reset', { token, password: 'another-password-2' })).status, 200);
  assert.equal((await call('POST', '/auth/reset', { token, password: 'third-password-33' })).status, 400);
  assert.equal((await call('GET', '/auth/me', undefined, cookie)).status, 401); // old sessions end
  assert.equal((await call('POST', '/auth/login', { email, password: 'long-password-1' })).status, 401);
  assert.equal((await call('POST', '/auth/login', { email, password: 'another-password-2' })).status, 200);
});

test('an expired link is refused', async () => {
  await call('POST', '/auth/register', { name: 'Test', email: 'e@example.com', password: 'long-password-1', role: 'buyer' });
  await mailCount(3);
  await User.updateOne({ email: 'e@example.com' }, { verifyExpires: new Date(Date.now() - 1000) });
  assert.equal((await call('POST', '/auth/verify', { token: tokenFrom(mails[2]) })).status, 400);
});
