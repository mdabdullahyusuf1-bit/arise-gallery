'use strict';

class AppError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra; // যেমন { retryAfter: 42, code: 'NOT_VERIFIED' }
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

function validateEmail(v) {
  const email = normalizeEmail(v);
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) throw new AppError(400, 'সঠিক ইমেইল দিন।');
  return email;
}

function validatePassword(v) {
  // bcrypt শুধু প্রথম ৭২ বাইট ব্যবহার করে, তাই এর বেশি নেওয়া হয় না
  if (typeof v !== 'string' || v.length < 8) throw new AppError(400, 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
  if (Buffer.byteLength(v, 'utf8') > 72) throw new AppError(400, 'পাসওয়ার্ড অনেক বড় (সর্বোচ্চ ৭২ অক্ষর)।');
  return v;
}

function validateSignup(input = {}) {
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
  if (!name) throw new AppError(400, 'আপনার নাম লিখুন।');
  return { name, email: validateEmail(input.email), password: validatePassword(input.password) };
}

function validateOtpFormat(v) {
  const otp = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
  if (!/^\d{6}$/.test(otp)) throw new AppError(400, 'OTP অবশ্যই ৬ অঙ্কের হতে হবে।');
  return otp;
}

module.exports = { AppError, normalizeEmail, validateEmail, validatePassword, validateSignup, validateOtpFormat };
