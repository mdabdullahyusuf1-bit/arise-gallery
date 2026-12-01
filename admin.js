'use strict';
(() => {
  const root = document.getElementById('root');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const tk = (n) => '৳' + Number(n).toLocaleString('en-US');
  const ST = { pending: 'অপেক্ষমান', approved: 'অনুমোদিত', rejected: 'বাতিল' };
  let me = null, filter = 'pending', list = [], timer = null, armed = null, rejecting = null, msg = '';

  function loginView(err) {
    root.innerHTML = `<div class="modal" style="margin:40px auto"><h3>অ্যাডমিন লগইন</h3><p class="meta" style="margin:0">অ্যাডমিন ইমেইল দিয়ে মূল সাইটে একবার Sign Up ও OTP ভেরিফাই করা থাকতে হবে।</p>
      <form class="form" id="lf"><label>Email<input id="le" type="email" required autocomplete="email"></label>
      <label>Password<input id="lp" type="password" required autocomplete="current-password"></label>
      <div class="err">${esc(err || '')}</div><button class="btn block" type="submit">Login</button></form></div>`;
  }

  async function load() {
    try {
      list = await api('/api/admin/payments' + (filter === 'all' ? '' : '?status=' + filter));
      pendingCount = (filter === 'pending' ? list : await api('/api/admin/payments?status=pending')).length;
    } catch (e) { msg = e.message; }
    draw();
  }
  let pendingCount = 0;

  function draw() {
    const tabs = [['pending', 'অপেক্ষমান'], ['approved', 'অনুমোদিত'], ['rejected', 'বাতিল'], ['all', 'সব']];
    root.innerHTML = `<div class="adm-top"><div><h2 style="margin:0">পেমেন্ট যাচাই</h2><span class="meta">${esc(me.name)} · ${esc(me.email)}</span></div>
      <div style="display:flex;gap:8px"><button class="btn ghost sm" data-act="refresh">রিফ্রেশ</button><a class="btn ghost sm" href="index.html">সাইট</a><button class="btn ghost sm" data-act="logout">লগআউট</button></div></div>
      <div class="tip"><b>কীভাবে যাচাই করবেন:</b> আপনার বিকাশ অ্যাপে গিয়ে দেখুন নিচের <b>TrxID</b> সহ <b>ঠিক ওই টাকা</b> আপনার নম্বরে এসেছে কি না। এলে "অনুমোদন", না এলে বা টাকা কম হলে "বাতিল" করুন।</div>
      ${msg ? `<div class="bk-err" style="margin-bottom:12px">${esc(msg)}</div>` : ''}
      <div class="filters">${tabs.map((t) => `<button data-filter="${t[0]}" class="${filter === t[0] ? 'on' : ''}">${t[1]}${t[0] === 'pending' && pendingCount ? ` (${pendingCount})` : ''}</button>`).join('')}</div>
      ${list.length ? list.map(card).join('') : '<div class="empty">এই তালিকায় কিছু নেই।</div>'}`;
  }

  function card(p) {
    const acts = p.status !== 'pending' ? '' : rejecting === p.id
      ? `<div class="acts"><input id="note-${p.id}" maxlength="300" placeholder="বাতিলের কারণ (গ্রাহক দেখবে)"><button class="btn no sm" data-reject="${p.id}">বাতিল নিশ্চিত করুন</button><button class="btn ghost sm" data-act="cancel">না</button></div>`
      : `<div class="acts">${armed === p.id
        ? `<button class="btn ok sm" data-approve="${p.id}">✓ হ্যাঁ, অনুমোদন করুন</button><button class="btn ghost sm" data-act="cancel">না</button>`
        : `<button class="btn ok sm" data-arm="${p.id}">✓ Approve</button><button class="btn no sm" data-rejecting="${p.id}">✕ Reject</button>`}</div>`;
    return `<article class="pcard"><div class="top"><div><div class="amt">${tk(p.amount)}</div><span class="meta">অর্ডার #${p.id}</span></div><span class="st ${esc(p.status)}">${ST[p.status]}</span></div>
      <dl class="kv"><dt>গ্রাহক</dt><dd>${esc(p.userName)} (${esc(p.userEmail)})</dd><dt>বিকাশ নম্বর</dt><dd>${esc(p.senderNumber)}</dd>
      <dt>TrxID</dt><dd><code>${esc(p.trxId)}</code></dd><dt>কোর্স</dt><dd>${p.items.map((i) => `${esc(i.title)} (${tk(i.price)})`).join('<br>')}</dd>
      <dt>সময়</dt><dd>${esc(p.createdAt)} UTC</dd>${p.note ? `<dt>নোট</dt><dd>${esc(p.note)}</dd>` : ''}</dl>${acts}</article>`;
  }

  async function decide(id, action, note) {
    msg = '';
    try { await api(`/api/admin/payments/${id}/${action}`, 'POST', { note }); armed = rejecting = null; } catch (e) { msg = e.message; }
    await load();
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-filter],[data-act],[data-arm],[data-approve],[data-rejecting],[data-reject]');
    if (!t) return;
    if (t.dataset.filter) { filter = t.dataset.filter; armed = rejecting = null; load(); }
    else if (t.dataset.arm) { armed = Number(t.dataset.arm); draw(); }
    else if (t.dataset.approve) decide(Number(t.dataset.approve), 'approve');
    else if (t.dataset.rejecting) { rejecting = Number(t.dataset.rejecting); armed = null; draw(); }
    else if (t.dataset.reject) decide(Number(t.dataset.reject), 'reject', document.getElementById('note-' + t.dataset.reject).value);
    else if (t.dataset.act === 'cancel') { armed = rejecting = null; draw(); }
    else if (t.dataset.act === 'refresh') load();
    else if (t.dataset.act === 'logout') api('/api/logout', 'POST', {}).then(() => location.reload());
  });
  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/api/login', 'POST', { email: document.getElementById('le').value, password: document.getElementById('lp').value }); start(); }
    catch (er) { loginView(er.code === 'NOT_VERIFIED' ? 'ইমেইল ভেরিফাই করা নেই। আগে মূল সাইটে Login দিয়ে OTP ভেরিফাই করুন।' : er.message); }
  });

  async function start() {
    const r = await api('/api/me');
    if (!r.user) return loginView();
    if (r.user.role !== 'admin') { root.innerHTML = '<div class="empty"><h3>অনুমতি নেই</h3>এই অ্যাকাউন্টটি অ্যাডমিন নয়।<br><br><button class="btn" data-act="logout">লগআউট</button></div>'; return; }
    me = r.user; await load();
    clearInterval(timer); timer = setInterval(() => { if (!armed && !rejecting) load(); }, 30000);
  }
  start().catch((e) => { root.innerHTML = `<div class="empty">${esc(e.message)}</div>`; });
})();
