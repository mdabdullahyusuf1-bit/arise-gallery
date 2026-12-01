'use strict';
/** কোর্স স্টোর + বিকাশ পেমেন্টের নিয়ম। store ও কোর্স তালিকা বাইরে থেকে আসে, তাই আলাদাভাবে পরীক্ষা করা যায়। */
const { AppError } = require('./validators');
const { StoreError } = require('./store');

function createShopService({ store, courses, config, rateLimit = () => {} }) {
  const MAP = new Map(courses.map((c) => [c.id, c]));
  const publicCourse = (c) => ({
    id: c.id, title: c.title, cov: c.cov, art: c.art, price: c.price, oldPrice: c.oldPrice || 0,
    pkg: !!c.pkg, count: c.count, tag: c.tag, category: c.category, by: c.by, colors: c.colors,
    // পাবলিক তালিকায় ভিডিও লিংক যায় না, শুধু লেসনের নাম
    modules: c.modules.map((m) => ({ title: m.title, lessons: m.lessons.map((l) => ({ title: l.title })) })),
  });
  const fmt = (t) => (t ? new Date(t).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }) : '');
  const view = (p) => ({
    id: p.id, trxId: p.trx_id, senderNumber: p.sender_number, amount: p.amount, status: p.status, note: p.note || '',
    createdAt: fmt(p.created_at), reviewedAt: fmt(p.reviewed_at),
    items: (p.payment_items || []).map((i) => ({ courseId: i.course_id, title: (MAP.get(i.course_id) || {}).title || i.course_id, price: i.price })),
  });
  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

  async function owned(userId) {
    const ids = await store.enrolledCourseIds(userId);
    if (ids.some((id) => (MAP.get(id) || {}).grantsAll)) return courses.map((c) => c.id); // Lifetime Pass
    return ids;
  }
  const normalizeBd = (v) => { const n = String(v || '').replace(/[\s-]/g, '').replace(/^\+?88/, ''); return /^01[3-9]\d{8}$/.test(n) ? n : null; };
  const needAdmin = (u) => { if (!u || u.role !== 'admin') throw new AppError(403, 'অনুমতি নেই।'); };

  return {
    config: () => ({ siteName: config.siteName, bkashNumber: config.bkashNumber }),
    courses: () => courses.map(publicCourse),

    async me(user) {
      if (!user) return { user: null };
      const [o, pays] = await Promise.all([owned(user.id), store.userPayments(user.id)]);
      return { user, owned: o, payments: pays.map(view) };
    },

    async submitPayment(user, b = {}) {
      rateLimit(`pay:${user.id}`);
      const ids = Array.isArray(b.courseIds) ? [...new Set(b.courseIds.map(String))] : [];
      if (!ids.length || ids.length > 10) throw new AppError(400, 'কোনো কোর্স নির্বাচন করা হয়নি।');
      const cs = ids.map((id) => MAP.get(id));
      if (cs.some((c) => !c)) throw new AppError(400, 'একটি কোর্স খুঁজে পাওয়া যায়নি।');
      if (cs.some((c) => c.price <= 0)) throw new AppError(400, 'ফ্রি কোর্সের জন্য পেমেন্ট লাগে না।');
      const sender = normalizeBd(b.senderNumber);
      if (!sender) throw new AppError(400, 'যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি সঠিক (01XXXXXXXXX) লিখুন।');
      const trx = str(b.trxId, 40).toUpperCase().replace(/\s+/g, '');
      if (!/^[A-Z0-9]{8,12}$/.test(trx)) throw new AppError(400, 'ট্রানজেকশন আইডি ঠিক নেই। বিকাশের মেসেজ থেকে হুবহু কপি করুন।');
      const have = new Set(await owned(user.id));
      const dup = cs.find((c) => have.has(c.id));
      if (dup) throw new AppError(409, `"${dup.title}" কোর্সটি আপনার আগে থেকেই আছে। আবার টাকা দিতে হবে না।`);
      const amount = cs.reduce((a, c) => a + c.price, 0); // দাম সবসময় সার্ভার ঠিক করে
      try {
        const id = await store.submitPayment({ userId: user.id, trx, sender, amount, items: cs.map((c) => ({ course_id: c.id, price: c.price })) });
        return { ok: true, paymentId: id, amount };
      } catch (e) {
        if (!(e instanceof StoreError)) throw e;
        if (e.code === 'DUP_TRX') throw new AppError(409, 'এই ট্রানজেকশন আইডি আগেই ব্যবহার করা হয়েছে।');
        if (e.code === 'DUP_PENDING') throw new AppError(409, 'এই কোর্সের একটি পেমেন্ট যাচাই চলছে। অনুমোদনের জন্য অপেক্ষা করুন।');
        if (e.code === 'ALREADY_OWNED') throw new AppError(409, 'কোর্সটি আপনার আগে থেকেই আছে।');
        throw e;
      }
    },

    async enrollFree(user, id) {
      const c = MAP.get(id);
      if (!c) throw new AppError(404, 'কোর্স পাওয়া যায়নি।');
      if (c.price !== 0) throw new AppError(403, 'এটি ফ্রি কোর্স নয়।');
      await store.enrollFree(user.id, c.id);
      return { ok: true };
    },

    async content(user, id) {
      const c = MAP.get(id);
      if (!c) throw new AppError(404, 'কোর্স পাওয়া যায়নি।');
      const ok = user.role === 'admin' || c.price === 0 || (await owned(user.id)).includes(c.id);
      if (!ok) throw new AppError(403, 'এই কোর্স কেনা হয়নি, তাই অ্যাক্সেস নেই।');
      return { id: c.id, title: c.title, modules: c.modules };
    },

    async adminList(user, status, lookupUsers) {
      needAdmin(user);
      const rows = await store.listPayments(status);
      const users = await lookupUsers([...new Set(rows.map((r) => r.user_id))]);
      return rows.map((r) => ({ ...view(r), userName: (users[r.user_id] || {}).name || '(মুছে গেছে)', userEmail: (users[r.user_id] || {}).email || '' }))
        .sort((a, b) => (b.status === 'pending') - (a.status === 'pending'));
    },

    async adminReview(user, id, action, note) {
      needAdmin(user);
      try { await store.review({ id: Number(id), action, adminId: user.id, note: str(note, 300) }); }
      catch (e) {
        if (!(e instanceof StoreError)) throw e;
        if (e.code === 'NOT_FOUND') throw new AppError(404, 'পেমেন্ট পাওয়া যায়নি।');
        if (e.code === 'NOT_PENDING') throw new AppError(409, 'এই পেমেন্টের সিদ্ধান্ত আগেই নেওয়া হয়েছে।');
        throw e;
      }
      return { ok: true };
    },
  };
}

module.exports = { createShopService };
