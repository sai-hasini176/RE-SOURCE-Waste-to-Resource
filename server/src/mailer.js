// Outgoing email and the one-time link tokens sent in it.
// A mailer is { enabled, send({ to, subject, text }) }. Add a real provider here.
import { createHash, randomBytes } from 'node:crypto';

export const hashToken = token => createHash('sha256').update(token).digest('hex');
// Only the hash is stored, so a copy of the database cannot be used to take over accounts
export const newToken = () => { const token = randomBytes(32).toString('base64url'); return { token, hash: hashToken(token) }; };

export const noMailer = { enabled: false, send: async () => {} };
export const consoleMailer = { enabled: true, send: async ({ to, subject, text }) => console.log(`\n--- email (not sent) to ${to}: ${subject}\n${text}\n---`) };

// Reset links in a server log would let anyone who reads it take over accounts, so never print them in production
export function mailerFromEnv({ MAIL_PROVIDER = 'console', NODE_ENV } = {}) {
  if (MAIL_PROVIDER === 'none') return noMailer;
  if (MAIL_PROVIDER !== 'console') throw new Error(`Unknown MAIL_PROVIDER: ${MAIL_PROVIDER}`);
  return NODE_ENV === 'production' ? noMailer : consoleMailer;
}
