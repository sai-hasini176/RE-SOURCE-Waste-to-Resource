// Password reset and email verification
import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import User, { newPassword } from './User.js';
import { audit } from './audit.js';
import { newToken, hashToken } from './mailer.js';

const RESET_MS = 3600e3, VERIFY_MS = 24 * 3600e3, COOLDOWN_MS = 60e3;
const token = z.string().regex(/^[\w-]{43}$/, 'That link is not valid');
const forgotSchema = z.strictObject({ email: z.string().trim().toLowerCase().email().max(200) });
const resetSchema = z.strictObject({ token, password: newPassword });
const verifySchema = z.strictObject({ token });

export function accountRoutes({ requireAuth, limiter, mailer, clientOrigin }) {
  const router = express.Router();

  // The token goes after # so it is never sent to a server or written to an access log.
  // Returns false if one was sent within the last minute, so nobody's inbox can be flooded.
  async function sendLink(filter, kind, lifetime, subject, intro) {
    const { token, hash } = newToken(), now = Date.now();
    const user = await User.findOneAndUpdate(
      { ...filter, [`${kind}Expires`]: { $not: { $gt: new Date(now + lifetime - COOLDOWN_MS) } } },
      { [`${kind}Hash`]: hash, [`${kind}Expires`]: new Date(now + lifetime) });
    if (!user) return false;
    // Not awaited: response time must not show whether an account exists
    mailer.send({ to: user.email, subject, text: `${intro}\n\n${clientOrigin}/${kind}#token=${token}\n\nIf you did not ask for this, ignore this email.` })
      .catch(err => console.error('Email failed:', err.message));
    return true;
  }
  const sendVerification = id => sendLink({ _id: id, emailVerified: { $ne: true } }, 'verify', VERIFY_MS,
    'Confirm your email', 'Open this link within 24 hours to confirm your email address:');
  const needMail = (req, res, next) => mailer.enabled ? next() : res.status(503).json({ error: 'Email is not set up on this server' });

  router.post('/auth/forgot', limiter, needMail, async (req, res) => {
    const { email } = forgotSchema.parse(req.body);
    await sendLink({ email }, 'reset', RESET_MS, 'Reset your password', 'Open this link within one hour to choose a new password:');
    res.json({ ok: true }); // the same answer whether or not the account exists
  });

  router.post('/auth/reset', limiter, async (req, res) => {
    const data = resetSchema.parse(req.body);
    // One update, so a link works only once even if used twice at the same moment
    const user = await User.findOneAndUpdate(
      { resetHash: hashToken(data.token), resetExpires: { $gt: new Date() } },
      { passwordHash: await bcrypt.hash(data.password, 12), emailVerified: true, $inc: { tokenVersion: 1 },
        $unset: { loginAttempts: 1, loginWindow: 1, resetHash: 1, resetExpires: 1, verifyHash: 1, verifyExpires: 1 } });
    if (!user) return res.status(400).json({ error: 'That link has expired or was already used' });
    await audit('password.reset', user._id);
    res.json({ ok: true });
  });

  router.post('/auth/verify/request', requireAuth, limiter, needMail, async (req, res) => {
    if (!await sendVerification(req.user.id)) return res.status(429).json({ error: 'Already confirmed, or a link was just sent' });
    res.json({ ok: true });
  });

  router.post('/auth/verify', limiter, async (req, res) => {
    const data = verifySchema.parse(req.body);
    const user = await User.findOneAndUpdate({ verifyHash: hashToken(data.token), verifyExpires: { $gt: new Date() } },
      { emailVerified: true, $unset: { verifyHash: 1, verifyExpires: 1 } });
    if (!user) return res.status(400).json({ error: 'That link has expired or was already used' });
    res.json({ ok: true });
  });

  return { router, sendVerification };
}
