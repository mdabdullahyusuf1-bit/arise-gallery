'use strict';
require('dotenv').config();
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const User = require('./models/User');
const { createMailer } = require('./lib/mailer');
const { createAuthService } = require('./lib/authService');
const authRoutes = require('./routes/auth');
const shopRoutes = require('./routes/shop');
const { createStore } = require('./lib/store');
const { createShopService } = require('./lib/shopService');
const { AppError } = require('./lib/validators');
const COURSES = require('./data/courses.json');

/* ---------- .env যাচাই: কিছু বাদ থাকলে সার্ভার চালুই হবে না ---------- */
const env = process.env;
const required = ['MONGO_USER', 'MONGO_PASS', 'MONGO_HOST', 'MONGO_DB', 'JWT_SECRET', 'OTP_SECRET',
  'EMAILJS_SERVICE_ID', 'EMAILJS_TEMPLATE_ID', 'EMAILJS_PUBLIC_KEY', 'EMAILJS_PRIVATE_KEY',
  'SUPABASE_URL', 'SUPABASE_SECRET_KEY'];
const missing = required.filter((k) => !env[k]);
if (missing.length) { console.error('.env এ এই মানগুলো নেই:', missing.join(', ')); process.exit(1); }
if (env.JWT_SECRET.length < 32 || env.OTP_SECRET.length < 32) {
  console.error('JWT_SECRET ও OTP_SECRET কমপক্ষে ৩২ অক্ষরের হতে হবে। README এর কমান্ড দিয়ে বানান।'); process.exit(1);
}

const service = createAuthService({
  User,
  mailer: createMailer({
    serviceId: env.EMAILJS_SERVICE_ID, templateId: env.EMAILJS_TEMPLATE_ID,
    publicKey: env.EMAILJS_PUBLIC_KEY, privateKey: env.EMAILJS_PRIVATE_KEY,
  }),
  hashPassword: (pw) => bcrypt.hash(pw, 12),
  comparePassword: (pw, hash) => bcrypt.compare(pw, hash),
  signToken: (u) => jwt.sign({ sub: String(u._id), email: u.email }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '7d' }),
  otpSecret: env.OTP_SECRET,
});

// পেমেন্ট জমার সীমা: প্রতি ইউজারে ঘণ্টায় ১৫ বার
const payHits = new Map();
const payLimit = (key) => {
  const n = Date.now(), h = (payHits.get(key) || []).filter((t) => n - t < 3600e3);
  if (h.length >= 15) throw new AppError(429, 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
  h.push(n); payHits.set(key, h);
};
const store = createStore({ url: env.SUPABASE_URL, secretKey: env.SUPABASE_SECRET_KEY });
const shop = createShopService({
  store, courses: COURSES, rateLimit: payLimit,
  config: { siteName: env.SITE_NAME || 'Arise Gallery', bkashNumber: env.BKASH_NUMBER || '01306539224' },
});
const adminEmails = (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
if (!adminEmails.length) console.warn('সতর্কতা: ADMIN_EMAILS ঠিক করা নেই, তাই কেউ অ্যাডমিন প্যানেলে ঢুকতে পারবে না।');

const app = express();
app.set('trust proxy', 1); // Render/Nginx এর পেছনে সঠিক IP পেতে
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ['https://fonts.gstatic.com'],
      'img-src': ["'self'", 'data:'],
      'connect-src': ["'self'"],
    },
  },
}));
app.use(express.json({ limit: '10kb' }));

// ফ্রন্টএন্ড অন্য ঠিকানায় (যেমন GitHub Pages) থাকলে CORS_ORIGIN এ সেই ঠিকানা দিন (কমা দিয়ে একাধিক)
if (env.CORS_ORIGIN) {
  const origins = env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
  app.use('/api', cors({ origin: origins, methods: ['GET', 'POST'], allowedHeaders: ['Content-Type', 'Authorization'] }));
}

app.use('/api/auth', authRoutes(service));
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api', shopRoutes({ shop, User, jwtSecret: env.JWT_SECRET, adminEmails }));
app.use('/api', (_req, res) => res.status(404).json({ error: 'পাওয়া যায়নি।' }));
app.use(express.static(path.join(__dirname, 'public')));

// অপ্রত্যাশিত ত্রুটি: ভেতরের তথ্য ফাঁস না করে সাধারণ বার্তা
app.use((err, _req, res, _next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'অনুরোধের তথ্য ঠিক নেই।' });
  console.error(err);
  res.status(500).json({ error: 'সার্ভারে সমস্যা হয়েছে। একটু পরে চেষ্টা করুন।' });
});

/* ---------- ডেটাবেজ ও সার্ভার চালু ---------- */
// পাসওয়ার্ডে বিশেষ চিহ্ন (@ : / ইত্যাদি) থাকলেও ঠিকভাবে কাজ করার জন্য encodeURIComponent
const uri = `mongodb+srv://${encodeURIComponent(env.MONGO_USER)}:${encodeURIComponent(env.MONGO_PASS)}@${env.MONGO_HOST}/${env.MONGO_DB}?retryWrites=true&w=majority`;
mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 })
  .then(async () => {
    await User.init(); // ইনডেক্স (unique email, ২৪ ঘণ্টার ক্লিনআপ) তৈরি নিশ্চিত করে
    store.ping().then(() => console.log('Supabase সংযোগ ঠিক আছে।'))
      .catch((e) => console.error('⚠ Supabase সমস্যা:', e.message, '\n  → পেমেন্ট কাজ করবে না। README এর Supabase ধাপ দেখুন।'));
    const port = Number(env.PORT || 3000);
    app.listen(port, () => console.log(`চালু: http://localhost:${port}`));
  })
  .catch((e) => { console.error('MongoDB সংযোগ হয়নি:', e.message); process.exit(1); });
