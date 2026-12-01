'use strict';
const jwt = require('jsonwebtoken');

/** যেসব API শুধু লগইন করা ইউজারের জন্য, সেখানে এটি বসান: app.get('/api/x', requireAuth, handler) */
module.exports = function requireAuth(req, res, next) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return res.status(401).json({ error: 'আগে Sign In করুন।' });
  try {
    const payload = jwt.verify(m[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'সেশনের মেয়াদ শেষ। আবার Sign In করুন।' });
  }
};
