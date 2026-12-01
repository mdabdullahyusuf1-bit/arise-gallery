'use strict';
const crypto = require('node:crypto');

/** OTP নিয়মকানুন (এক জায়গায়, যাতে বদলানো সহজ হয়) */
const RULES = Object.freeze({
  OTP_TTL_MS: 10 * 60 * 1000,        // OTP এর মেয়াদ: ১০ মিনিট
  RESEND_COOLDOWN_MS: 60 * 1000,     // Resend এর মাঝে বিরতি: ৬০ সেকেন্ড
  MAX_TRIES: 5,                      // ৫ বার ভুল হলে ব্লক
  BLOCK_MS: 30 * 60 * 1000,          // ব্লকের সময়: ৩০ মিনিট
});

/** ৬ অঙ্কের OTP, ক্রিপ্টোগ্রাফিক র‍্যান্ডম (Math.random নয়) */
function generateOtp() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

/** OTP কখনো সরাসরি ডেটাবেজে রাখা হয় না, শুধু HMAC হ্যাশ রাখা হয় */
function hashOtp(email, otp, secret) {
  return crypto.createHmac('sha256', secret).update(`${email}:${otp}`).digest('hex');
}

function otpMatches(storedHash, email, otp, secret) {
  if (!storedHash) return false;
  const a = Buffer.from(storedHash, 'hex');
  const b = Buffer.from(hashOtp(email, otp, secret), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { RULES, generateOtp, hashOtp, otpMatches };
