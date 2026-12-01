'use strict';
/**
 * সব সংযোগ একসাথে পরীক্ষা: node scripts/check.js [আপনার-ইমেইল]
 * ইমেইল দিলে সেই ঠিকানায় একটি টেস্ট OTP পাঠানো হয়।
 */
require('dotenv').config();
const mongoose = require('mongoose');
const { createStore } = require('../lib/store');
const { createMailer } = require('../lib/mailer');
const env = process.env;
const ok = (m) => console.log('✅', m), no = (m) => { console.log('❌', m); process.exitCode = 1; };

(async () => {
  const need = ['MONGO_USER', 'MONGO_PASS', 'MONGO_HOST', 'MONGO_DB', 'JWT_SECRET', 'OTP_SECRET', 'EMAILJS_SERVICE_ID', 'EMAILJS_TEMPLATE_ID', 'EMAILJS_PUBLIC_KEY', 'EMAILJS_PRIVATE_KEY', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY'];
  const miss = need.filter((k) => !env[k]);
  miss.length ? no('.env এ নেই: ' + miss.join(', ')) : ok('.env এর সব মান আছে');
  if (miss.length) return;
  (env.ADMIN_EMAILS || '').trim() ? ok('ADMIN_EMAILS দেওয়া আছে') : no('ADMIN_EMAILS ফাঁকা: অ্যাডমিন প্যানেলে কেউ ঢুকতে পারবে না');

  try {
    await mongoose.connect(`mongodb+srv://${encodeURIComponent(env.MONGO_USER)}:${encodeURIComponent(env.MONGO_PASS)}@${env.MONGO_HOST}/${env.MONGO_DB}`, { serverSelectionTimeoutMS: 10000 });
    ok('MongoDB সংযোগ ঠিক'); await mongoose.disconnect();
  } catch (e) { no('MongoDB: ' + e.message + ' (পাসওয়ার্ড ঠিক আছে? Atlas এ Network Access এ 0.0.0.0/0 আছে?)'); }

  try { await createStore({ url: env.SUPABASE_URL, secretKey: env.SUPABASE_SECRET_KEY }).ping(); ok('Supabase সংযোগ ও টেবিল ঠিক'); }
  catch (e) { no('Supabase: ' + e.message); }

  const to = process.argv[2];
  if (to) {
    try {
      await createMailer({ serviceId: env.EMAILJS_SERVICE_ID, templateId: env.EMAILJS_TEMPLATE_ID, publicKey: env.EMAILJS_PUBLIC_KEY, privateKey: env.EMAILJS_PRIVATE_KEY }).sendOtp(to, '123456');
      ok(`EmailJS ঠিক: ${to} এ টেস্ট মেইল (কোড 123456) পাঠানো হয়েছে, ইনবক্স/স্প্যাম দেখুন`);
    } catch (e) { no('EmailJS: ' + e.message + '\n   → Private Key ঠিক? Template এর To Email = {{to_email}}? "non-browser applications" অন?'); }
  } else console.log('ℹ️  EmailJS পরীক্ষা করতে: node scripts/check.js আপনার@ইমেইল');
})();
