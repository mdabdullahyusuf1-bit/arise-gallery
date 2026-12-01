'use strict';
/**
 * Supabase (PostgREST) এর সঙ্গে সার্ভারের কথা বলার স্তর। secret key শুধু এখানে, শুধু সার্ভারে ব্যবহার হয়।
 * কোনো বাইরের প্যাকেজ লাগে না (Node এর নিজের fetch)।
 */
class StoreError extends Error { constructor(code, message) { super(message || code); this.code = code; } }

function createStore({ url, secretKey, fetchImpl = fetch }) {
  const base = url.replace(/\/+$/, '') + '/rest/v1';
  const headers = { apikey: secretKey, 'Content-Type': 'application/json' };
  if (secretKey.startsWith('eyJ')) headers.Authorization = 'Bearer ' + secretKey; // পুরনো JWT ধরনের key

  async function call(path, { method = 'GET', body, extra } = {}) {
    let res;
    try {
      res = await fetchImpl(base + path, { method, headers: { ...headers, ...extra }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
    } catch (e) { throw new StoreError('NETWORK', 'Supabase এ পৌঁছানো যায়নি: ' + e.message); }
    const text = await res.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* ignore */ }
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) || text.slice(0, 200);
      if (data && data.code === 'P0001') throw new StoreError(String(msg).trim()); // আমাদের নিজস্ব ত্রুটি কোড (DUP_TRX ইত্যাদি)
      if (res.status === 401 || res.status === 403) throw new StoreError('AUTH', 'Supabase key ঠিক নয় বা অনুমতি নেই: ' + msg);
      if (data && (data.code === 'PGRST205' || data.code === '42P01' || data.code === 'PGRST202')) throw new StoreError('NO_SCHEMA', 'Supabase এ setup.sql চালানো হয়নি: ' + msg);
      throw new StoreError('DB', `Supabase ${res.status}: ${msg}`);
    }
    return data;
  }
  const q = (v) => encodeURIComponent(v);

  return {
    async ping() { await call('/payments?select=id&limit=1'); return true; },
    async enrolledCourseIds(userId) {
      return (await call(`/enrollments?user_id=eq.${q(userId)}&select=course_id`)).map((r) => r.course_id);
    },
    async userPayments(userId) {
      return call(`/payments?user_id=eq.${q(userId)}&select=*,payment_items(course_id,price)&order=id.desc`);
    },
    async submitPayment({ userId, trx, sender, amount, items }) {
      return call('/rpc/submit_payment', { method: 'POST', body: { p_user: userId, p_trx: trx, p_sender: sender, p_amount: amount, p_items: items } });
    },
    async enrollFree(userId, courseId) {
      await call('/enrollments?on_conflict=user_id,course_id', { method: 'POST', body: { user_id: userId, course_id: courseId }, extra: { Prefer: 'resolution=ignore-duplicates,return=minimal' } });
    },
    async listPayments(status) {
      const f = ['pending', 'approved', 'rejected'].includes(status) ? `&status=eq.${status}` : '';
      return call(`/payments?select=*,payment_items(course_id,price)${f}&order=id.desc&limit=500`);
    },
    async review({ id, action, adminId, note }) {
      await call('/rpc/review_payment', { method: 'POST', body: { p_id: id, p_action: action, p_admin: adminId, p_note: note || null } });
    },
  };
}

module.exports = { createStore, StoreError };
