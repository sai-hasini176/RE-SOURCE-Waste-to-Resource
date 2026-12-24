import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newToken, hashToken, mailerFromEnv, consoleMailer, noMailer } from '../src/mailer.js';

test('tokens are unique and only the hash needs storing', () => {
  const a = newToken(), b = newToken();
  assert.match(a.token, /^[\w-]{43}$/);
  assert.notEqual(a.token, b.token);
  assert.equal(a.hash, hashToken(a.token));
  assert.notEqual(a.hash, a.token);
});

test('links are never printed in production', () => {
  assert.equal(mailerFromEnv({}), consoleMailer);
  assert.equal(mailerFromEnv({ NODE_ENV: 'production' }), noMailer);
  assert.equal(mailerFromEnv({ MAIL_PROVIDER: 'none' }), noMailer);
  assert.throws(() => mailerFromEnv({ MAIL_PROVIDER: 'typo' }));
});
