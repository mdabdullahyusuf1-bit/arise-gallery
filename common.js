'use strict';
/* সব পেজের সাধারণ API স্তর: টোকেন (localStorage) + Bearer হেডার + ব্যাকএন্ডের ঠিকানা */
(() => {
  const KEY = 'arise_token', BASE = (window.ARISE_API_BASE || '').replace(/\/+$/, '');
  const tok = {
    get() { try { return localStorage.getItem(KEY); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } },
    del() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } },
  };
  const ALIAS = { '/api/login': '/api/auth/login', '/api/register': '/api/auth/signup' };

  window.api = async function api(path, method = 'GET', body) {
    path = ALIAS[path] || path;
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    const t = tok.get(); if (t) headers.Authorization = 'Bearer ' + t;
    let r;
    try { r = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
    catch { const e = new Error('সার্ভারের সাথে যোগাযোগ করা যাচ্ছে না। ইন্টারনেট দেখুন, অথবা সার্ভার চালু আছে কি না দেখুন।'); e.status = 0; throw e; }
    let d = {}; try { d = await r.json(); } catch { /* ignore */ }
    if (!r.ok) { const e = new Error(d.error || 'কিছু একটা ভুল হয়েছে।'); Object.assign(e, d, { status: r.status }); throw e; }
    if (d && d.token) tok.set(d.token);      // লগইন/ভেরিফাই সফল হলে টোকেন সংরক্ষণ
    if (path === '/api/logout') tok.del();
    return d;
  };
})();
