'use strict';
const express = require('express');
const jwt = require('jsonwebtoken');
const { AppError } = require('../lib/validators');
const { StoreError } = require('../lib/store');

/** loadUser: Bearer টোকেন থেকে MongoDB ইউজার আনে। অ্যাডমিন হলো ADMIN_EMAILS তালিকার ভেরিফাইড ইউজার। */
module.exports = function shopRoutes({ shop, User, jwtSecret, adminEmails }) {
  const router = express.Router();
  const admins = new Set(adminEmails);

  async function loadUser(req) {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!m) return null;
    let payload;
    try { payload = jwt.verify(m[1], jwtSecret, { algorithms: ['HS256'] }); } catch { return null; }
    const u = await User.findOne({ _id: payload.sub });
    if (!u || !u.verified) return null;
    return { id: String(u._id), name: u.name, email: u.email, role: admins.has(u.email) ? 'admin' : 'user' };
  }
  const need = async (req) => { const u = await loadUser(req); if (!u) throw new AppError(401, 'আগে লগইন করুন।'); return u; };
  async function lookupUsers(ids) {
    if (!ids.length) return {};
    const rows = await User.find({ _id: { $in: ids } });
    return Object.fromEntries(rows.map((u) => [String(u._id), { name: u.name, email: u.email }]));
  }

  const run = (fn) => async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (e) {
      if (e instanceof AppError) return res.status(e.status).json({ error: e.message, ...e.extra });
      if (e instanceof StoreError) {
        console.error('[store]', e.code, e.message);
        return res.status(503).json({ error: 'পেমেন্ট ডেটাবেজে সমস্যা। অ্যাডমিনকে জানান।' });
      }
      next(e);
    }
  };

  router.get('/config', run(async () => shop.config()));
  router.get('/courses', run(async () => shop.courses()));
  router.get('/me', run(async (req) => shop.me(await loadUser(req))));
  router.post('/payments', run(async (req) => shop.submitPayment(await need(req), req.body)));
  router.post('/free/:id', run(async (req) => shop.enrollFree(await need(req), String(req.params.id))));
  router.get('/courses/:id/content', run(async (req) => shop.content(await need(req), String(req.params.id))));
  router.get('/admin/payments', run(async (req) => shop.adminList(await need(req), req.query.status, lookupUsers)));
  router.post('/admin/payments/:id/:action(approve|reject)', run(async (req) =>
    shop.adminReview(await need(req), req.params.id, req.params.action, req.body && req.body.note)));
  router.post('/logout', run(async () => ({ ok: true }))); // টোকেন ব্রাউজার থেকে মুছে ফেলা হয়
  return router;
};
