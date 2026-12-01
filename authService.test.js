'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAuthService } = require('../lib/authService');
const { RULES } = require('../lib/otp');

/* ---------- মেমরির নকল User মডেল (Mongoose এর যেটুকু ব্যবহার হয়েছে, সেটুকু) ---------- */
function makeFakeUser() {
  const docs = []; let seq = 1;
  const cmp = (a, b) => (a instanceof Date ? a.getTime() : a) - (b instanceof Date ? b.getTime() : b);
  const eq = (a, b) => (a == null && b == null) || (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);
  function matches(d, q) {
    return Object.entries(q).every(([k, c]) => {
      if (k === '$or') return c.some((s) => matches(d, s));
      const v = d[k];
      if (c && typeof c === 'object' && !(c instanceof Date)) {
        return Object.entries(c).every(([op, x]) => {
          if (op === '$ne') return !eq(v, x);
          if (op === '$gt') return v != null && cmp(v, x) > 0;
          if (op === '$gte') return v != null && cmp(v, x) >= 0;
          if (op === '$lt') return v != null && cmp(v, x) < 0;
          if (op === '$lte') return v != null && cmp(v, x) <= 0;
          throw new Error('unsupported op ' + op);
        });
      }
      return eq(v, c);
    });
  }
  const apply = (d, u) => {
    for (const [k, v] of Object.entries(u.$set || {})) d[k] = v;
    for (const [k, v] of Object.entries(u.$inc || {})) d[k] = (d[k] || 0) + v;
  };
  const q = (fn) => ({ select() { return this; }, then: (a, b) => Promise.resolve().then(fn).then(a, b) });
  const clone = (d) => (d ? { ...d } : null);
  return {
    docs,
    findOne: (f) => q(() => clone(docs.find((d) => matches(d, f)))),
    findOneAndUpdate: (f, u, o = {}) => q(() => {
      const d = docs.find((x) => matches(x, f)); if (!d) return null;
      const before = clone(d); apply(d, u); return o.new ? clone(d) : before;
    }),
    updateOne: async (f, u) => { const d = docs.find((x) => matches(x, f)); if (d) apply(d, u); },
    create: async (data) => {
      if (docs.some((d) => d.email === data.email)) { const e = new Error('dup'); e.code = 11000; throw e; }
      const d = { _id: 'id' + seq++, verified: false, otp: null, otpExpires: null, otpTries: 0, lastOtpSentAt: null, blockedUntil: null, createdAt: new Date(), ...data };
      docs.push(d); return clone(d);
    },
  };
}

function setup() {
  const User = makeFakeUser();
  const clock = { t: Date.UTC(2026, 0, 1, 12, 0, 0) };
  const sent = []; let mailFails = false;
  const service = createAuthService({
    User,
    mailer: { sendOtp: async (to, otp) => { if (mailFails) throw new Error('boom'); sent.push({ to, otp }); } },
    hashPassword: async (p) => 'hash:' + p,
    comparePassword: async (p, h) => h === 'hash:' + p,
    signToken: (u) => 'jwt-for-' + u._id,
    otpSecret: 'x'.repeat(40),
    now: () => clock.t,
  });
  return { User, clock, sent, service, failMail: (v) => { mailFails = v; } };
}
const good = { name: 'Karim', email: 'Karim@Example.com', password: 'password123' };
const rejects = async (p, status, code) => {
  try { await p; } catch (e) { assert.equal(e.status, status, `status ${e.status} ${e.message}`); if (code) assert.equal(e.extra.code, code); return e; }
  assert.fail('should have thrown');
};
const wrong = (otp) => (otp === '000000' ? '111111' : '000000');

test('signup: পাসওয়ার্ড হ্যাশ হয়, OTP ইমেইলে যায়, অ্যাকাউন্ট যাচাইহীন থাকে', async () => {
  const { service, User, sent } = setup();
  const r = await service.signup(good);
  assert.equal(r.status, 201);
  assert.equal(JSON.stringify(r.body).includes('otp'), false);
  assert.equal(sent.length, 1);
  assert.match(sent[0].otp, /^\d{6}$/);
  assert.equal(sent[0].to, 'karim@example.com');
  const u = User.docs[0];
  assert.equal(u.verified, false);
  assert.equal(u.password, 'hash:password123');
  assert.notEqual(u.otp, sent[0].otp, 'OTP হ্যাশ করে রাখা হয়');
});

test('signup: ভুল তথ্য আটকায়', async () => {
  const { service } = setup();
  await rejects(service.signup({ ...good, email: 'nope' }), 400);
  await rejects(service.signup({ ...good, password: '123' }), 400);
  await rejects(service.signup({ ...good, name: '  ' }), 400);
  await rejects(service.signup({ ...good, password: 'a'.repeat(73) }), 400);
});

test('সঠিক OTP: ভেরিফাইড হয়, টোকেন পায়, OTP মুছে যায়', async () => {
  const { service, User, sent } = setup();
  await service.signup(good);
  const r = await service.verifyOtp({ email: good.email, otp: sent[0].otp });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  assert.equal(r.body.user.verified, true);
  assert.equal(User.docs[0].otp, null);
  const again = await service.verifyOtp({ email: good.email, otp: sent[0].otp });
  assert.equal(again.body.alreadyVerified, true);
  assert.equal(again.body.token, undefined, 'দ্বিতীয়বার টোকেন দেওয়া হয় না');
});

test('ভেরিফাইড ইমেইলে আবার signup করা যায় না', async () => {
  const { service, sent } = setup();
  await service.signup(good);
  await service.verifyOtp({ email: good.email, otp: sent[0].otp });
  await rejects(service.signup(good), 409);
});

test('ভুল OTP: বাকি চেষ্টা কমে, ৫ম ভুলে ব্লক, ব্লকে সঠিক OTP ও কাজ করে না', async () => {
  const { service, sent, clock } = setup();
  await service.signup(good);
  const realOtp = sent[0].otp;
  for (let i = 1; i <= 4; i++) {
    const e = await rejects(service.verifyOtp({ email: good.email, otp: wrong(realOtp) }), 400, 'WRONG_OTP');
    assert.equal(e.extra.attemptsLeft, RULES.MAX_TRIES - i);
  }
  await rejects(service.verifyOtp({ email: good.email, otp: wrong(realOtp) }), 429, 'BLOCKED');
  await rejects(service.verifyOtp({ email: good.email, otp: realOtp }), 429, 'BLOCKED');
  // ব্লক থাকা অবস্থায় Resend দিয়েও পার পাওয়া যায় না
  clock.t += 61_000;
  await rejects(service.resendOtp({ email: good.email }), 429, 'BLOCKED');
  // ৩০ মিনিট পর নতুন OTP নিয়ে আবার চেষ্টা করা যায়
  clock.t += RULES.BLOCK_MS;
  await service.resendOtp({ email: good.email });
  const r = await service.verifyOtp({ email: good.email, otp: sent.at(-1).otp });
  assert.equal(r.body.user.verified, true);
});

test('মেয়াদ: ১০ মিনিটের পর OTP চলে না', async () => {
  const { service, sent, clock } = setup();
  await service.signup(good);
  clock.t += RULES.OTP_TTL_MS + 1000;
  await rejects(service.verifyOtp({ email: good.email, otp: sent[0].otp }), 400, 'EXPIRED');
  // ৯ মিনিট ৫৯ সেকেন্ডে চলে
  const t2 = setup(); await t2.service.signup(good); t2.clock.t += RULES.OTP_TTL_MS - 1000;
  assert.equal((await t2.service.verifyOtp({ email: good.email, otp: t2.sent[0].otp })).status, 200);
});

test('Resend: ৬০ সেকেন্ডের আগে হয় না, পরে হয়, নতুন OTP এলে পুরনোটি অচল', async () => {
  const { service, sent, clock } = setup();
  await service.signup(good);
  clock.t += 30_000;
  const e = await rejects(service.resendOtp({ email: good.email }), 429, 'COOLDOWN');
  assert.equal(e.extra.retryAfter, 30);
  assert.equal(sent.length, 1);
  clock.t += 30_000;
  await service.resendOtp({ email: good.email });
  assert.equal(sent.length, 2);
  await rejects(service.verifyOtp({ email: good.email, otp: sent[0].otp }), 400); // পুরনো OTP
  assert.equal((await service.verifyOtp({ email: good.email, otp: sent[1].otp })).status, 200);
});

test('Resend: অজানা বা ভেরিফাইড ইমেইলে মেইল যায় না, উত্তর একই থাকে', async () => {
  const { service, sent } = setup();
  const r = await service.resendOtp({ email: 'ghost@example.com' });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 0);
});

test('একসঙ্গে অনেক ভুল অনুরোধ পাঠালেও ৫টির বেশি চেষ্টা মেলে না', async () => {
  const { service, sent, User } = setup();
  await service.signup(good);
  const realOtp = sent[0].otp;
  const results = await Promise.allSettled(Array.from({ length: 30 }, () => service.verifyOtp({ email: good.email, otp: wrong(realOtp) })));
  const counted = results.filter((r) => r.status === 'rejected' && r.reason.extra.code === 'WRONG_OTP' || (r.reason && r.reason.extra && r.reason.extra.code === 'BLOCKED')).length;
  assert.ok(User.docs[0].otpTries <= RULES.MAX_TRIES, 'tries=' + User.docs[0].otpTries);
  assert.ok(counted >= 1);
});

test('মেইল না গেলে 502, আর সঙ্গে সঙ্গে আবার চেষ্টা করা যায়', async () => {
  const { service, failMail, sent } = setup();
  failMail(true);
  await rejects(service.signup(good), 502);
  failMail(false);
  const r = await service.signup(good); // একই ইমেইলে আবার, বিরতি ছাড়াই
  assert.equal(r.status, 201);
  assert.equal(sent.length, 1);
});

test('যাচাইহীন অ্যাকাউন্টে আবার signup: নাম ও পাসওয়ার্ড নতুন হয়, ৬০ সেকেন্ডের বিরতি মানে', async () => {
  const { service, User, clock, sent } = setup();
  await service.signup(good);
  await rejects(service.signup({ ...good, name: 'New', password: 'newpassword1' }), 429, 'COOLDOWN');
  clock.t += 61_000;
  await service.signup({ ...good, name: 'New', password: 'newpassword1' });
  assert.equal(User.docs.length, 1);
  assert.equal(User.docs[0].name, 'New');
  assert.equal(User.docs[0].password, 'hash:newpassword1');
  assert.equal(sent.length, 2);
});

test('login: ভুল পাসওয়ার্ডে 401, ঠিক পাসওয়ার্ডে যাচাইহীন হলে 403 NOT_VERIFIED, যাচাই হলে টোকেন', async () => {
  const { service, sent } = setup();
  await service.signup(good);
  await rejects(service.login({ email: good.email, password: 'wrong-password' }), 401);
  await rejects(service.login({ email: 'ghost@example.com', password: 'whatever12' }), 401);
  await rejects(service.login({ email: good.email, password: good.password }), 403, 'NOT_VERIFIED');
  await service.verifyOtp({ email: good.email, otp: sent[0].otp });
  const r = await service.login({ email: good.email, password: good.password });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  assert.equal(JSON.stringify(r.body).includes('password'), false);
});

test('me: যাচাইহীন বা অজানা ইউজারকে দেয় না', async () => {
  const { service, sent, User } = setup();
  await service.signup(good);
  await rejects(service.me(User.docs[0]._id), 401);
  await service.verifyOtp({ email: good.email, otp: sent[0].otp });
  assert.equal((await service.me(User.docs[0]._id)).body.user.email, 'karim@example.com');
  await rejects(service.me('nope'), 401);
});
