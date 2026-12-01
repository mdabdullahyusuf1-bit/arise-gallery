'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createShopService } = require('../lib/shopService');
const { createStore, StoreError } = require('../lib/store');

const courses = [
  { id: 'a', title: 'Paid A', price: 99, oldPrice: 399, count: 1, colors: ['#000', '#fff'], modules: [{ title: 'M', lessons: [{ title: 'L', url: 'https://secret/1' }] }] },
  { id: 'b', title: 'Paid B', price: 200, colors: ['#000', '#fff'], modules: [{ title: 'M', lessons: [{ title: 'L', url: 'https://secret/2' }] }] },
  { id: 'free', title: 'Free', price: 0, colors: ['#000', '#fff'], modules: [{ title: 'M', lessons: [{ title: 'L', url: 'https://free/1' }] }] },
  { id: 'vip', title: 'VIP', price: 999, grantsAll: true, colors: ['#000', '#fff'], modules: [{ title: 'M', lessons: [] }] },
];
function fakeStore() {
  const pays = []; const enr = [];
  return {
    pays, enr,
    enrolledCourseIds: async (u) => enr.filter((e) => e.u === u).map((e) => e.c),
    userPayments: async (u) => pays.filter((p) => p.user_id === u),
    submitPayment: async ({ userId, trx, sender, amount, items }) => {
      if (items.some((i) => enr.some((e) => e.u === userId && e.c === i.course_id))) throw new StoreError('ALREADY_OWNED');
      if (pays.some((p) => p.user_id === userId && p.status === 'pending' && p.payment_items.some((x) => items.some((i) => i.course_id === x.course_id)))) throw new StoreError('DUP_PENDING');
      if (pays.some((p) => p.trx_id === trx && p.status !== 'rejected')) throw new StoreError('DUP_TRX');
      const p = { id: pays.length + 1, user_id: userId, trx_id: trx, sender_number: sender, amount, status: 'pending', payment_items: items.map((i) => ({ course_id: i.course_id, price: i.price })) };
      pays.push(p); return p.id;
    },
    enrollFree: async (u, c) => { if (!enr.some((e) => e.u === u && e.c === c)) enr.push({ u, c }); },
    listPayments: async (s) => pays.filter((p) => !s || p.status === s),
    review: async ({ id, action }) => {
      const p = pays.find((x) => x.id === id); if (!p) throw new StoreError('NOT_FOUND'); if (p.status !== 'pending') throw new StoreError('NOT_PENDING');
      p.status = action === 'approve' ? 'approved' : 'rejected';
      if (action === 'approve') p.payment_items.forEach((i) => enr.push({ u: p.user_id, c: i.course_id }));
    },
  };
}
const mk = () => { const store = fakeStore(); return { store, shop: createShopService({ store, courses, config: { siteName: 'X', bkashNumber: '01306539224' } }) }; };
const U = { id: 'u1', name: 'K', email: 'k@x.com', role: 'user' }, ADMIN = { id: 'ad', name: 'A', email: 'a@x.com', role: 'admin' };
const rej = async (p, status) => { try { await p; } catch (e) { assert.equal(e.status, status, e.message); return e; } assert.fail('should throw'); };
const pay = (o = {}) => ({ courseIds: ['a'], senderNumber: '01711111111', trxId: 'ab12cd34ef', ...o });

test('কোর্স তালিকায় ভিডিও লিংক যায় না', () => {
  const { shop } = mk();
  assert.equal(JSON.stringify(shop.courses()).includes('secret'), false);
});
test('দাম সার্ভার ঠিক করে; ব্রাউজারের amount উপেক্ষিত', async () => {
  const { shop, store } = mk();
  const r = await shop.submitPayment(U, pay({ courseIds: ['a', 'b'], amount: 1 }));
  assert.equal(r.amount, 299); assert.equal(store.pays[0].trx_id, 'AB12CD34EF');
});
test('ভুল নম্বর, ভুল TrxID, ফ্রি/অজানা কোর্স আটকায়', async () => {
  const { shop } = mk();
  await rej(shop.submitPayment(U, pay({ senderNumber: '123' })), 400);
  await rej(shop.submitPayment(U, pay({ trxId: 'ab' })), 400);
  await rej(shop.submitPayment(U, pay({ courseIds: ['free'] })), 400);
  await rej(shop.submitPayment(U, pay({ courseIds: ['zzz'] })), 400);
  await rej(shop.submitPayment(U, pay({ courseIds: [] })), 400);
});
test('একই TrxID দ্বিতীয়বার চলে না; একই কোর্সে অপেক্ষমান থাকলে আবার জমা চলে না', async () => {
  const { shop } = mk();
  await shop.submitPayment(U, pay());
  await rej(shop.submitPayment({ ...U, id: 'u2' }, pay()), 409);
  await rej(shop.submitPayment(U, pay({ trxId: 'ZZ99ZZ99ZZ' })), 409);
});
test('অ্যাপ্রুভের আগে অ্যাক্সেস নেই, পরে আছে; আবার কেনা যায় না', async () => {
  const { shop } = mk();
  await shop.submitPayment(U, pay());
  await rej(shop.content(U, 'a'), 403);
  await shop.adminReview(ADMIN, 1, 'approve');
  assert.equal((await shop.content(U, 'a')).modules[0].lessons[0].url, 'https://secret/1');
  await rej(shop.content(U, 'b'), 403);
  await rej(shop.submitPayment(U, pay({ trxId: 'NEW1NEW1NEW' })), 409);
  assert.deepEqual((await shop.me(U)).owned, ['a']);
});
test('রিজেক্ট করলে অ্যাক্সেস নেই, আর সিদ্ধান্ত দ্বিতীয়বার বদলানো যায় না', async () => {
  const { shop } = mk();
  await shop.submitPayment(U, pay());
  await shop.adminReview(ADMIN, 1, 'reject', 'টাকা আসেনি');
  await rej(shop.content(U, 'a'), 403);
  await rej(shop.adminReview(ADMIN, 1, 'approve'), 409);
  await rej(shop.adminReview(ADMIN, 99, 'approve'), 404);
});
test('সাধারণ ইউজার অ্যাডমিন কাজ করতে পারে না', async () => {
  const { shop } = mk();
  await rej(shop.adminReview(U, 1, 'approve'), 403);
  await rej(shop.adminList(U, '', async () => ({})), 403);
});
test('Lifetime Pass সব কোর্স খুলে দেয়; ফ্রি কোর্সে এনরোল চলে', async () => {
  const { shop, store } = mk();
  await shop.enrollFree(U, 'free'); await rej(shop.enrollFree(U, 'a'), 403);
  store.enr.push({ u: 'u1', c: 'vip' });
  assert.ok((await shop.me(U)).owned.includes('b'));
  assert.ok((await shop.content(U, 'b')));
});
test('অ্যাডমিন তালিকায় MongoDB থেকে নাম-ইমেইল জোড়া লাগে', async () => {
  const { shop } = mk();
  await shop.submitPayment(U, pay());
  const l = await shop.adminList(ADMIN, 'pending', async () => ({ u1: { name: 'Karim', email: 'k@x.com' } }));
  assert.equal(l[0].userName, 'Karim'); assert.equal(l[0].items[0].title, 'Paid A');
});

test('store: secret key হেডারে যায়, RPC ত্রুটি কোড ঠিকমতো মেলে', async () => {
  const calls = [];
  const fetchImpl = async (url, o) => { calls.push({ url, o }); return { ok: false, status: 400, text: async () => JSON.stringify({ code: 'P0001', message: 'DUP_TRX' }) }; };
  const st = createStore({ url: 'https://x.supabase.co/', secretKey: 'sb_secret_abc', fetchImpl });
  await assert.rejects(st.submitPayment({ userId: 'u', trx: 'T', sender: 's', amount: 1, items: [] }), (e) => e.code === 'DUP_TRX');
  assert.equal(calls[0].url, 'https://x.supabase.co/rest/v1/rpc/submit_payment');
  assert.equal(calls[0].o.headers.apikey, 'sb_secret_abc');
  assert.equal(calls[0].o.headers.Authorization, undefined);
  const st2 = createStore({ url: 'https://x.supabase.co', secretKey: 'eyJhbGciOi', fetchImpl: async () => ({ ok: false, status: 404, text: async () => JSON.stringify({ code: 'PGRST205', message: 'no table' }) }) });
  await assert.rejects(st2.ping(), (e) => e.code === 'NO_SCHEMA');
  const st3 = createStore({ url: 'https://x.supabase.co', secretKey: 'bad', fetchImpl: async () => ({ ok: false, status: 401, text: async () => '{"message":"Invalid API key"}' }) });
  await assert.rejects(st3.ping(), (e) => e.code === 'AUTH');
});
