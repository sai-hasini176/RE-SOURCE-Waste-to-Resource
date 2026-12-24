import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import User, { PUBLIC_ROLES, newPassword } from './User.js';
import { audit, Audit } from './audit.js';
import { listingRoutes } from './listings.js';
import { enquiryRoutes } from './enquiries.js';
import { needRoutes } from './needs.js';
import { reportRoutes } from './reports.js';
import { accountRoutes } from './account.js';
import { noMailer } from './mailer.js';
import { demoProvider, identifySchema, suggest } from './identify.js';
import { cleanImage } from './images.js';
import { SELLER_ROLES } from './rules.js';

const email = z.string().trim().toLowerCase().email().max(200);
const MAX_ATTEMPTS = 10, ATTEMPT_MS = 15 * 60e3;
// One message for a wrong password, an unknown email and a locked account, so none can be told apart
const BAD_LOGIN = 'Email or password is incorrect. After several failed attempts, wait 15 minutes or reset your password.';
const registerSchema = z.strictObject({ name: z.string().trim().min(2).max(80), email, password: newPassword, role: z.enum(PUBLIC_ROLES) });
const loginSchema = z.strictObject({ email, password: z.string().min(1).max(72) });
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, verified: u.verified, emailVerified: !!u.emailVerified });

export function createApp({ jwtSecret, clientOrigin, production = false, authLimit = 20, writeLimit = 100, identifyLimit = 20, apiLimit = 1000, trustProxy = 0, identifier = demoProvider, mailer = noMailer }) {
  if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const app = express();
  // Number of reverse proxies in front of the app. Wrong values let clients fake their IP or share one limit.
  app.set('trust proxy', trustProxy);

  // Allow the Netlify frontend to communicate with Render
  app.use((req, res, next) => {
    const origin = req.get('origin');

    if (origin === clientOrigin) {
      res.setHeader('Access-Control-Allow-Origin', clientOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS'
      );
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Vary', 'Origin');
    }

    if (req.method === 'OPTIONS') {
      if (origin !== clientOrigin) {
        return res.sendStatus(403);
      }
      return res.sendStatus(204);
    }

    next();
  });

  app.use(helmet(), cookieParser());

  app.use(helmet(), cookieParser());
  app.use(rateLimit({ windowMs: 15 * 60e3, limit: apiLimit, message: { error: 'Too many requests. Try again later.' } }));
  // Answers can hold personal data; public photos set their own header
  app.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // CSRF defence: SameSite=Strict cookie plus an Origin check on state-changing requests
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (!['GET', 'HEAD'].includes(req.method) && origin && origin !== clientOrigin)
      return res.status(403).json({ error: 'Origin not allowed' });
    next();
  });
  const cookie = {
  httpOnly: true,
  sameSite: production ? 'none' : 'strict',
  secure: production,
  path: '/'
  };
  const startSession = (res, u) => res.cookie('session',
    jwt.sign({ sub: u.id, v: u.tokenVersion }, jwtSecret, { expiresIn: '8h' }), { ...cookie, maxAge: 8 * 3600e3 });
  const limiter = rateLimit({ windowMs: 15 * 60e3, limit: authLimit, message: { error: 'Too many attempts. Try again later.' } });

  // Role is read from the database on every request, never trusted from the token
  const sessionUser = async req => {
    try {
      const { sub, v } = jwt.verify(req.cookies.session, jwtSecret, { algorithms: ['HS256'] });
      const user = await User.findById(sub);
      return user && user.tokenVersion === v && !user.suspendedReason ? user : null;
    } catch { return null; }
  };
  const optionalAuth = async (req, res, next) => { req.user = await sessionUser(req); next(); };
  const requireAuth = async (req, res, next) => {
    req.user = await sessionUser(req);
    if (!req.user) return res.status(401).json({ error: 'Please sign in' });
    next();
  };
  const requireRole = (...roles) => (req, res, next) =>
    roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Not allowed for your role' });

  // Registered before the small JSON limit below because it can carry a photo. The body is read only after sign-in.
  app.post('/api/identify', requireAuth, requireRole(...SELLER_ROLES),
    rateLimit({ windowMs: 15 * 60e3, limit: identifyLimit, keyGenerator: req => req.user.id, message: { error: 'Too many suggestions requested. Try again later.' } }),
    express.json({ limit: '3mb' }), async (req, res) => {
      const { image, ...text } = identifySchema.parse(req.body);
      // Same content check and metadata removal as uploads, before anything reaches a provider
      res.json({ suggestion: await suggest(identifier, { ...text, image: image && cleanImage(Buffer.from(image, 'base64')) }) });
    });
  app.use(express.json({ limit: '20kb' }));

  const account = accountRoutes({ requireAuth, limiter, mailer, clientOrigin });
  app.use('/api', account.router);

  app.post('/api/auth/register', limiter, async (req, res) => {
    const { password, ...data } = registerSchema.parse(req.body);
    const user = await User.create({ ...data, passwordHash: await bcrypt.hash(password, 12) });
    // A mail problem must not fail a registration that has already happened
    if (mailer.enabled) await account.sendVerification(user.id).catch(err => console.error('Email failed:', err.message));
    startSession(res, user).status(201).json({ user: publicUser(user) });
  });
  const dummy = bcrypt.hashSync('timing-equaliser', 12);
  app.post('/api/auth/login', limiter, async (req, res) => {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email }).select('+passwordHash');
    // The attempt is counted before the password is checked, so parallel guesses cannot slip past the limit
    let allowed = null;
    if (user) {
      await User.updateOne({ _id: user._id, loginWindow: { $not: { $gt: new Date(Date.now() - ATTEMPT_MS) } } },
        { loginWindow: new Date(), loginAttempts: 0 });
      allowed = await User.findOneAndUpdate({ _id: user._id, loginAttempts: { $lt: MAX_ATTEMPTS } },
        { $inc: { loginAttempts: 1 } }, { returnDocument: 'after' }).select('+loginAttempts');
    }
    const ok = await bcrypt.compare(data.password, user?.passwordHash ?? dummy);
    if (!allowed || !ok) {
      if (allowed?.loginAttempts === MAX_ATTEMPTS) await audit('login.locked', user._id);
      return res.status(401).json({ error: BAD_LOGIN });
    }
    await User.updateOne({ _id: user._id }, { $unset: { loginAttempts: 1, loginWindow: 1 } });
    // Said only to someone who knows the password
    if (user.suspendedReason) return res.status(403).json({ error: `This account is suspended: ${user.suspendedReason}` });
    startSession(res, user).json({ user: publicUser(user) });
  });
  app.post('/api/auth/logout', requireAuth, async (req, res) => {
    await User.updateOne({ _id: req.user.id }, { $inc: { tokenVersion: 1 } });
    res.clearCookie('session', cookie).status(204).end();
  });
  app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

  app.use('/api', listingRoutes({ requireAuth, optionalAuth, requireRole, writeLimit }));
  app.use('/api', enquiryRoutes({ requireAuth, writeLimit }));
  app.use('/api', needRoutes({ requireAuth, requireRole, writeLimit }));
  app.use('/api', reportRoutes({ requireAuth, requireRole, writeLimit }));
  app.get('/api/admin/audit', requireAuth, requireRole('admin'), async (req, res) =>
    res.json({ entries: (await Audit.find().sort({ createdAt: -1 }).limit(200)).map(e => ({ id: e.id, action: e.action,
      actor: e.actor ? String(e.actor) : null, target: String(e.target), reason: e.reason, at: e.createdAt })) }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues.map(i => (i.path.length ? `${i.path.join('.')}: ` : '') + i.message).join('; ') });
    if (err.code === 11000) return res.status(409).json({ error: 'That email is already registered' });
    if (err.expose && err.status < 500) return res.status(err.status).json({ error: err.type === 'entity.too.large' ? 'That file or request is too large' : err.type ? 'Invalid request' : err.message });
    if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Invalid request' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });
  return app;
}
