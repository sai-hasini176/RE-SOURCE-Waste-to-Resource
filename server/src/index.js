
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { syncCategories } from './categories.js';
import { providerFromEnv } from './identify.js';
import { mailerFromEnv } from './mailer.js';
const { MONGODB_URI, JWT_SECRET, CLIENT_ORIGIN, PORT = 4000, NODE_ENV, TRUST_PROXY = '0' } = process.env;
if (!/^\d$/.test(TRUST_PROXY)) throw new Error('TRUST_PROXY must be the number of reverse proxies (0 to 9)');
const app = createApp({ jwtSecret: JWT_SECRET, clientOrigin: CLIENT_ORIGIN, production: NODE_ENV === 'production', trustProxy: Number(TRUST_PROXY), identifier: providerFromEnv(process.env), mailer: mailerFromEnv(process.env) });
await mongoose.connect(MONGODB_URI);
await Promise.all(Object.values(mongoose.models).map(m => m.init()));
await syncCategories();
app.listen(PORT, '0.0.0.0', () => {
  console.log(`API running on port ${PORT}`);
});
