'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const requireAuth = require('../middleware/requireAuth');
const { AppError, normalizeEmail } = require('../lib/validators');

module.exports = function authRoutes(service) {
  const router = express.Router();

  const limiter = (windowMs, limit, perEmail = false) => rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (req) => (perEmail ? `${req.ip}|${normalizeEmail(req.body && req.body.email)}` : req.ip),
    message: { error: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' },
  });

  // মেইল পাঠানো এন্ডপয়েন্টে কড়া সীমা (EmailJS এর ফ্রি কোটা অপব্যবহার ঠেকাতে)
  const mailLimit = limiter(60 * 60 * 1000, 10);
  const verifyLimit = limiter(15 * 60 * 1000, 30, true);
  const loginLimit = limiter(15 * 60 * 1000, 10, true);

  const run = (fn) => async (req, res, next) => {
    try {
      const out = await fn(req);
      res.status(out.status).json(out.body);
    } catch (e) {
      if (e instanceof AppError) {
        if (e.extra.retryAfter) res.set('Retry-After', String(e.extra.retryAfter));
        return res.status(e.status).json({ error: e.message, ...e.extra });
      }
      next(e);
    }
  };

  router.post('/signup',     mailLimit,   run((req) => service.signup(req.body)));
  router.post('/resend-otp', mailLimit,   run((req) => service.resendOtp(req.body)));
  router.post('/verify-otp', verifyLimit, run((req) => service.verifyOtp(req.body)));
  router.post('/login',      loginLimit,  run((req) => service.login(req.body)));
  router.get('/me',          requireAuth, run((req) => service.me(req.userId)));

  return router;
};
