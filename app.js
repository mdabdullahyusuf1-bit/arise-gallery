'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  const S = { cfg: { bkashNumber: '', siteName: 'Arise Gallery' }, courses: [], me: { user: null, owned: [], payments: [] }, cart: [] };

  /* ---------- সহায়ক ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const tk = (n) => '৳' + Number(n).toLocaleString('en-US');
  const byId = (id) => S.courses.find((c) => c.id === id);
  const grad = (c) => `background:linear-gradient(135deg,${esc(c.colors[0])},${esc(c.colors[1])})`;
  const toast = (m) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2400); };
  const loadCart = () => { try { S.cart = JSON.parse(localStorage.getItem('arise_cart') || '[]'); } catch { S.cart = []; } };
  const saveCart = () => { try { localStorage.setItem('arise_cart', JSON.stringify(S.cart)); } catch { /* ignore */ } };

  const refreshMe = async () => { S.me = await api('/api/me'); S.me.owned = S.me.owned || []; S.me.payments = S.me.payments || []; };
  const owns = (id) => S.me.owned.includes(id);
  const isPending = (id) => S.me.payments.some((p) => p.status === 'pending' && p.items.some((i) => i.courseId === id));

  /* ---------- কভার ও কার্ড ---------- */
  const art = (c) => c.art === 'shop'
    ? `<svg viewBox="0 0 200 130" aria-hidden="true" style="position:absolute;right:8px;top:10px;width:48%;max-width:230px;height:auto"><rect x="6" y="8" width="188" height="114" rx="10" fill="#fff" fill-opacity=".92"/><rect x="6" y="8" width="188" height="20" rx="10" fill="#2a1070"/><circle cx="20" cy="18" r="3" fill="#ff8a8a"/><circle cx="30" cy="18" r="3" fill="#ffd166"/><circle cx="40" cy="18" r="3" fill="#6be3a3"/><rect x="16" y="38" width="52" height="40" rx="6" fill="#ede7f8"/><rect x="74" y="38" width="52" height="40" rx="6" fill="#ede7f8"/><rect x="132" y="38" width="52" height="40" rx="6" fill="#ede7f8"/><rect x="16" y="84" width="40" height="5" rx="2" fill="#7f54b3"/><rect x="74" y="84" width="40" height="5" rx="2" fill="#7f54b3"/><rect x="132" y="84" width="40" height="5" rx="2" fill="#7f54b3"/><rect x="16" y="96" width="28" height="14" rx="7" fill="#ffc21a"/><rect x="74" y="96" width="28" height="14" rx="7" fill="#ffc21a"/><rect x="132" y="96" width="28" height="14" rx="7" fill="#ffc21a"/><circle cx="170" cy="22" r="14" fill="#ffc21a"/><path d="M163 17h3l2 9h8l2-7h-12" stroke="#1d1500" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>` : '';
  const coverInner = (c, big) => `${c.tag ? `<b class="tag">${esc(c.tag)}</b>` : ''}${art(c)}<span${big ? ' style="font-size:clamp(22px,4.5vw,36px);max-width:' + (c.art ? '58%' : '100%') + '"' : ''}>${esc(c.cov || c.title)}</span>`;
  const priceHtml = (c) => c.price === 0 ? '<span class="price" style="color:var(--ok)">Free</span>'
    : `<span class="price">${c.oldPrice ? `<s>${tk(c.oldPrice)}</s>` : ''}${tk(c.price)}</span>`;
  function actionBtn(c) {
    if (owns(c.id)) return `<a class="btn sm" href="#study-${esc(c.id)}">কোর্স দেখুন</a>`;
    if (isPending(c.id)) return '<span class="st pending">যাচাই চলছে</span>';
    if (c.price === 0) return `<button class="btn sm" data-free="${esc(c.id)}">Enroll free</button>`;
    return `<button class="btn sm" data-add="${esc(c.id)}">Add to cart</button>`;
  }
  const card = (c) => `<article class="card"><a href="#course-${esc(c.id)}" class="cover" style="${grad(c)}">${coverInner(c)}</a>
    <div class="body"><h3>${esc(c.title)}</h3><div class="meta">${c.pkg ? esc(c.count) + ' Courses' : esc(c.by)}</div>
    <div class="foot">${priceHtml(c)}${actionBtn(c)}</div></div></article>`;

  /* ---------- পেজ ---------- */
  function home() {
    const bundles = S.courses.filter((c) => c.category === 'bundle' && c.id !== 'lifetime');
    const list = S.courses.filter((c) => c.category !== 'bundle');
    app.innerHTML = `<div class="wrap">
    <section class="hero"><span class="pill">Your learning space</span><h1>Continue Learning.<br>Discover More.</h1>
     <p>আপনার প্রিয় কোর্সগুলো এক জায়গায়। একবার কিনুন, নিজের গতিতে শিখুন।</p>
     <a class="btn" href="#store">কোর্স দেখুন</a>
     <div class="enrolled-card"><span class="pill">Your courses</span><h2>Already enrolled?<br>Continue learning.</h2>
     <a class="btn cta" href="#my-learning">আমার কোর্সে যান →</a></div></section>
    <section class="block"><div class="sec-head"><h2>Bundle Pack</h2><a href="#store-bundle">View All</a></div><div class="grid">${bundles.map(card).join('')}</div></section>
    <section class="block"><div class="sec-head"><h2>Courses</h2><a href="#store">View All</a></div><div class="grid">${list.slice(0, 6).map(card).join('')}</div></section>
    <section class="block">${vip()}</section></div>${foot()}`;
  }
  function vip() {
    const l = byId('lifetime'); if (!l) return '';
    return `<div class="vip"><div><span class="pill" style="background:rgba(255,255,255,.12);color:#cfe0ff">VIP upgrade bundle</span><h2 style="margin-top:14px">All Course Lifetime Upgrade</h2>
    <p>একবারের পেমেন্টে সব কোর্স, কোনো আলাদা এনরোলমেন্ট ফি ছাড়া।</p>
    <ul><li>All Present &amp; Future Courses</li><li>Lifetime Unlimited Access</li><li>200+ Course &amp; Resource</li><li>VIP Community &amp; Mentorship</li></ul></div>
    <div class="box"><small style="letter-spacing:.15em;color:#9fb4ff">VIP UPGRADE BUNDLE</small><div class="big">${tk(l.price)}<s>${tk(l.oldPrice)}</s></div>
    <div class="save">SAVE ${tk(l.oldPrice - l.price)} TODAY</div><br>${owns(l.id) ? '<a class="btn block" href="#my-learning">আপনার কাছে আছে ✓</a>' : `<button class="btn block" data-buy="${esc(l.id)}">Get All-Access Pass →</button>`}
    <p style="font-size:13px;color:#9aa6d6;margin:12px 0 0">One-time payment. No hidden renewal fees.</p></div></div>`;
  }
  const foot = () => `<footer><div class="wrap"><a href="#legal-terms">Terms of use</a><a href="#legal-privacy">Privacy policy</a><a href="#legal-about">About us</a><a href="#legal-faq">FAQs</a><a href="#legal-contact">Contact us</a><a href="#legal-refund">Refund policy</a><p style="opacity:.6;margin-top:18px">© ${new Date().getFullYear()} ${esc(S.cfg.siteName)}</p></div></footer>`;

  function store(filter, q) {
    let l = S.courses.slice(), title = 'Courses';
    if (filter === 'bundle') { l = l.filter((c) => c.category === 'bundle'); title = 'Premium Bundle Pack'; }
    if (filter === 'free') { l = l.filter((c) => c.price === 0); title = 'Free Course & Resource'; }
    if (q) { l = l.filter((c) => c.title.toLowerCase().includes(q.toLowerCase())); title = `"${esc(q)}" এর ফলাফল`; }
    app.innerHTML = `<div class="wrap"><section class="block"><div class="sec-head"><h2>${title}</h2><span class="meta">${l.length} items</span></div>
    ${l.length ? `<div class="grid">${l.map(card).join('')}</div>` : '<div class="empty"><h3>কিছু পাওয়া যায়নি</h3>অন্য শব্দ দিয়ে খুঁজুন।</div>'}</section></div>${foot()}`;
  }

  function course(id) {
    const c = byId(id); if (!c) return store();
    let buy;
    if (owns(c.id)) buy = `<a class="btn cta block" href="#study-${esc(c.id)}">কোর্স দেখুন →</a>`;
    else if (isPending(c.id)) buy = '<div class="st pending" style="display:block;text-align:center;padding:12px">আপনার পেমেন্ট যাচাই চলছে</div>';
    else if (c.price === 0) buy = `<button class="btn block" data-free="${esc(c.id)}">Enroll free</button>`;
    else buy = `<button class="btn block" data-buy="${esc(c.id)}">Buy now for ${tk(c.price)}</button><button class="btn ghost block" style="margin-top:10px" data-add="${esc(c.id)}">Add to cart</button>`;
    app.innerHTML = `<div class="wrap"><div class="crumb"><a href="#store">Courses</a> / ${esc(c.title)}</div>
    <div class="cp"><div><div class="cover" style="${grad(c)}">${coverInner(c, true)}</div>
     <h1>${esc(c.title)}</h1><p class="meta">${c.pkg ? esc(c.count) + ' courses ভেতরে' : 'Instructor: ' + esc(c.by)} · Language: Bangla</p>
     <h3 style="margin:22px 0 10px">Curriculum</h3><div class="acc">${c.modules.map((m, i) => `<details ${i === 0 ? 'open' : ''}><summary>${esc(m.title)}<span class="meta">${m.lessons.length} items</span></summary><ul>${m.lessons.map((x) => `<li>${esc(x.title)}<span>🔒</span></li>`).join('')}</ul></details>`).join('')}</div></div>
     <aside class="panel"><div style="font-size:28px">${priceHtml(c)}</div><p class="meta">One-time payment. Lifetime access.</p>${buy}</aside></div></div>
     ${owns(c.id) || isPending(c.id) ? '' : `<div class="buybar"><div class="p">${c.oldPrice ? `<s>${tk(c.oldPrice)}</s>` : ''}${c.price === 0 ? 'Free' : tk(c.price)}</div><button class="btn cta" data-${c.price === 0 ? 'free' : 'buy'}="${esc(c.id)}">এখনই এনরোল করুন →</button></div>`}`;
  }

  /* ---------- বিকাশ পেমেন্ট পেজ ---------- */
  const IC = {
    send: '<svg viewBox="0 0 40 40"><circle cx="24" cy="20" r="11" fill="#f9d3e1" stroke="#e2136e" stroke-width="2"/><text x="24" y="25" text-anchor="middle" font-size="14" font-weight="700" fill="#e2136e">৳</text><path d="M3 12h10M1 19h9M4 26h9" stroke="#e2136e" stroke-width="2" stroke-linecap="round"/></svg>',
    phone: '<svg viewBox="0 0 40 40"><rect x="11" y="3" width="18" height="34" rx="3" fill="#8cc8a8" stroke="#3b8a62" stroke-width="2"/><circle cx="20" cy="18" r="6" fill="#3b8a62"/><text x="20" y="22" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">৳</text></svg>',
    cash: '<svg viewBox="0 0 40 40"><rect x="9" y="8" width="26" height="15" rx="2" fill="#7cc3cf" stroke="#2f8794" stroke-width="2"/><circle cx="22" cy="15.5" r="3.5" fill="#2f8794"/><path d="M3 30c4-6 9-7 15-5l9 3c2 1 1 3-1 3H13" fill="#9fd4db" stroke="#2f8794" stroke-width="2" stroke-linejoin="round"/></svg>',
    bag: '<svg viewBox="0 0 40 40"><path d="M7 14h26l-2 22H9z" fill="#f6c9a8" stroke="#e08f55" stroke-width="2" stroke-linejoin="round"/><path d="M14 14c0-8 12-8 12 0" fill="none" stroke="#e08f55" stroke-width="2.4" stroke-linecap="round"/></svg>',
  };
  function checkout() {
    if (!S.me.user) { app.innerHTML = `<div class="wrap"><div class="empty"><h3>পেমেন্ট করতে আগে লগইন করুন</h3>লগইন করলে আপনার কেনা কোর্স অ্যাকাউন্টে যুক্ত হবে।<br><br><button class="btn" data-login>Login / Sign up</button></div></div>`; return; }
    S.cart = S.cart.filter((id) => byId(id) && !owns(id) && !isPending(id) && byId(id).price > 0); saveCart(); updateCart();
    if (!S.cart.length) { app.innerHTML = `<div class="wrap"><div class="empty"><h3>কার্ট খালি</h3>পেমেন্ট করার জন্য একটি কোর্স বেছে নিন।<br><br><a class="btn" href="#store">কোর্স দেখুন</a></div></div>`; return; }
    const items = S.cart.map(byId), total = items.reduce((a, c) => a + c.price, 0), num = S.cfg.bkashNumber;
    app.innerHTML = `<div class="wrap"><form class="bk" id="payForm" novalidate>
      <div class="bk-sum"><h3>আপনার অর্ডার</h3>${items.map((c) => `<div class="r"><span>${esc(c.title)}</span><b>${tk(c.price)}</b></div>`).join('')}
        <div class="r t"><span>মোট পেমেন্ট করতে হবে</span><span>${tk(total)}</span></div></div>
      <div class="bk-card">
        <div class="bk-services">
          <div><span class="bk-ic ok">${IC.send}</span>সেন্ড মানি</div><div><span class="bk-ic">${IC.phone}</span>মোবাইল রিচার্জ</div>
          <div><span class="bk-ic">${IC.cash}</span>ক্যাশ আউট</div><div><span class="bk-ic">${IC.bag}</span>পেমেন্ট</div></div>
        <div class="bk-call"><i>↩</i><b>সেন্ড মানি করতে হবে</b></div>
        <h3>ট্রানজেকশন আইডি দিন</h3>
        <input id="trx" name="trx" autocomplete="off" autocapitalize="characters" maxlength="14" placeholder="ট্রানজেকশন আইডি দিন" aria-label="ট্রানজেকশন আইডি">
        <label for="sender">যে নম্বর থেকে টাকা পাঠিয়েছেন</label>
        <input id="sender" name="sender" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="01XXXXXXXXX">
        <ul class="bk-steps">
          <li><span>*247# ডায়াল করে আপনার bKash মোবাইল মেনুতে যান অথবা bKash অ্যাপ খুলুন।</span></li>
          <li><span>সেন্ড মানি -এ ক্লিক করুন।</span></li>
          <li><span>এই নম্বরে টাকা পাঠান। <strong id="bkNum">${esc(num)}</strong></span><button type="button" class="bk-copy" data-copy="${esc(num)}">⧉ কপি</button></li>
          <li><span>টাকার পরিমাণঃ <strong>${total}</strong></span><button type="button" class="bk-copy" data-copy="${total}">⧉ কপি</button></li>
          <li><span>নিশ্চিত করে এখন আপনার bKash PIN লিখুন।</span></li>
          <li><span>টাকা পাঠান এবং ট্রানজ্যাকশন আইডি কপি করুন।</span></li>
          <li><span>ট্রানজ্যাকশন আইডি লিখে ভেরিফাই চাপুন।</span></li>
        </ul></div>
      <div id="payErr" class="bk-err" hidden role="alert"></div>
      <button class="bk-verify" id="payBtn" type="submit">ভেরিফাই (Submit Payment)</button>
      <p class="meta" style="text-align:center;margin:0">আমরা বিকাশে টাকা পাওয়া নিশ্চিত করার পর আপনার কোর্স চালু করা হবে। সাধারণত অল্প সময় লাগে।</p>
    </form></div>`;
  }
  async function submitPayment(form) {
    const err = $('#payErr'), btn = $('#payBtn'); err.hidden = true;
    btn.disabled = true; btn.textContent = 'জমা হচ্ছে…';
    try {
      const r = await api('/api/payments', 'POST', { courseIds: S.cart, senderNumber: $('#sender').value, trxId: $('#trx').value });
      S.cart = []; saveCart(); await refreshMe(); updateCart();
      app.innerHTML = `<div class="wrap" style="max-width:480px"><div class="bk-ok" style="margin:24px 0"><div class="big">✅</div><h2 style="margin:10px 0">পেমেন্টের তথ্য জমা হয়েছে</h2>
      <p class="meta">${tk(r.amount)} এর পেমেন্ট যাচাই চলছে। অনুমোদন হলেই কোর্সটি আপনার "My Courses" এ যুক্ত হয়ে যাবে।</p>
      <a class="btn block" href="#my-history">পেমেন্টের অবস্থা দেখুন</a></div></div>`;
    } catch (e) {
      err.textContent = e.message; err.hidden = false; btn.disabled = false; btn.textContent = 'ভেরিফাই (Submit Payment)';
      if (e.status === 401) openLogin();
    }
  }
  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch { /* ignore */ } t.remove(); }
    const old = btn.textContent; btn.textContent = '✓ কপি হয়েছে'; setTimeout(() => { btn.textContent = old; }, 1600);
  }

  /* ---------- লার্নার এরিয়া ---------- */
  const tabsBar = (on) => { $('#tabs').innerHTML = `<nav class="tabs">${[['my-learning', '📚', 'Courses'], ['my-webinars', '🎥', 'Webinars'], ['my-ai', '✨', 'AI Avatar'], ['my-more', '⌃', 'More']].map((t) => `<a href="#${t[0]}" class="${on === t[0] ? 'on' : ''}"><span>${t[1]}</span>${t[2]}</a>`).join('')}</nav>`; };
  const STATUS = { pending: 'অপেক্ষমান', approved: 'অনুমোদিত', rejected: 'বাতিল' };
  async function learn(tab) {
    if (!S.me.user) { app.innerHTML = '<div class="wrap learn"><div class="empty"><h3>আগে লগইন করুন</h3>আপনার কোর্স দেখতে লগইন দরকার।<br><br><button class="btn" data-login>Login</button></div></div>'; return; }
    tabsBar(tab); await refreshMe(); let h = '';
    if (tab === 'my-learning') {
      const mine = S.courses.filter((c) => owns(c.id) && !(c.price === 0 && false));
      const pend = S.me.payments.filter((p) => p.status === 'pending').length;
      const rej = S.me.payments.filter((p) => p.status === 'rejected').slice(0, 1)[0];
      h = `<h2 style="margin-bottom:14px">আমার কোর্স</h2>${pend ? `<div class="bk-err" style="background:#fff4d6;color:#8a5a00;margin-bottom:14px">${pend}টি পেমেন্ট যাচাই চলছে। অনুমোদন হলে কোর্স এখানে দেখা যাবে।</div>` : ''}${rej ? `<div class="bk-err" style="margin-bottom:14px">একটি পেমেন্ট বাতিল হয়েছে${rej.note ? ': ' + esc(rej.note) : ''}। <a href="#my-history" style="text-decoration:underline">বিস্তারিত</a></div>` : ''}`
        + (mine.length ? `<div class="grid">${mine.map((c) => `<article class="card"><a href="#study-${esc(c.id)}" class="cover" style="${grad(c)}">${coverInner(c)}</a><div class="body"><h3>${esc(c.title)}</h3><div class="foot"><a class="btn sm" href="#study-${esc(c.id)}">কোর্স দেখুন</a></div></div></article>`).join('')}</div>`
          : '<div class="empty"><h3>এখনো কোনো কোর্স নেই</h3>স্টোর থেকে কোর্স কিনুন।<br><br><a class="btn" href="#store">Visit Store</a></div>');
    }
    if (tab === 'my-webinars') h = '<h2>Upcoming webinars</h2><div class="empty"><h3>এখনো কোনো ওয়েবিনার নেই</h3>নতুন ওয়েবিনার যোগ হলে এখানে দেখা যাবে।</div>';
    if (tab === 'my-ai') h = '<div class="chat"><span class="warn">⚠ Currently unavailable</span><h2 style="margin:18px 0 6px">Hi, I am Arise AI!</h2><p class="meta">Your learning partner</p><p class="meta">AI সহায়ক চালু করতে ব্যাকএন্ডে AI API যুক্ত করতে হবে।</p></div>';
    if (tab === 'my-more') h = `<h2 style="margin-bottom:6px">${esc(S.me.user.name)}</h2><p class="meta">${esc(S.me.user.email)}</p><div class="list" style="margin-top:14px">
      <a href="#my-history">🧾 Purchase History</a>${S.me.user.role === 'admin' ? '<a href="admin.html">🛠 Admin Panel</a>' : ''}<a href="#store">🛍 Visit Store</a><button id="logout">↩ Logout</button></div>`;
    if (tab === 'my-history') h = '<h2 style="margin-bottom:14px">Purchase History</h2>' + (S.me.payments.length ? S.me.payments.map((p) => `<div class="panel" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><b>${tk(p.amount)}</b><span class="st ${esc(p.status)}">${STATUS[p.status]}</span></div>
      <div class="meta">${p.items.map((i) => esc(i.title)).join(', ')}</div><div class="meta">TrxID: ${esc(p.trxId)} · ${esc(p.createdAt)}</div>${p.status === 'rejected' && p.note ? `<div class="meta" style="color:var(--danger)">কারণ: ${esc(p.note)}</div>` : ''}</div>`).join('') : '<div class="empty">কোনো পেমেন্ট নেই।</div>');
    app.innerHTML = `<div class="wrap learn">${h}</div>`;
  }
  async function study(id) {
    if (!S.me.user) { learn('my-learning'); return; }
    app.innerHTML = '<div class="wrap learn"><div class="empty">লোড হচ্ছে…</div></div>';
    try {
      const c = await api(`/api/courses/${encodeURIComponent(id)}/content`);
      app.innerHTML = `<div class="wrap learn"><div class="crumb"><a href="#my-learning">আমার কোর্স</a> / ${esc(c.title)}</div><h2>${esc(c.title)}</h2>
      ${c.modules.map((m) => `<h3 class="mod-h">${esc(m.title)}</h3>${m.lessons.map((l) => `<div class="lesson"><span>${esc(l.title)}</span>${l.url ? `<a class="btn sm" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">▶ দেখুন</a>` : '<span class="meta">শিগগিরই আসছে</span>'}</div>`).join('')}`).join('')}</div>`;
      tabsBar('my-learning');
    } catch (e) {
      app.innerHTML = `<div class="wrap learn"><div class="empty"><h3>অ্যাক্সেস নেই</h3>${esc(e.message)}<br><br><a class="btn" href="#course-${esc(id)}">কোর্সের পেজে যান</a></div></div>`;
    }
  }
  const legal = (k) => { const t = { terms: 'Terms of use', privacy: 'Privacy policy', about: 'About us', faq: 'FAQs', contact: 'Contact us', refund: 'Refund policy' }[k] || 'Page';
    app.innerHTML = `<div class="wrap" style="padding:30px 16px 60px;max-width:760px"><h1>${t}</h1><p class="meta">এখানে আপনার ${t} এর লেখা বসান।</p></div>${foot()}`; };

  /* ---------- রাউটার ---------- */
  async function route() {
    const h = (location.hash || '#home').slice(1);
    window.scrollTo(0, 0); $('#tabs').innerHTML = ''; $('#drawer').classList.remove('open');
    if (h === 'home') home();
    else if (h === 'store') store();
    else if (h === 'store-bundle') store('bundle');
    else if (h === 'store-free') store('free');
    else if (h.startsWith('search-')) store(null, decodeURIComponent(h.slice(7)));
    else if (h.startsWith('course-')) course(h.slice(7));
    else if (h === 'vip') location.hash = 'course-lifetime';
    else if (h === 'checkout' || h === 'pay') checkout();
    else if (h.startsWith('study-')) await study(h.slice(6));
    else if (h.startsWith('my-')) await learn(h);
    else if (h.startsWith('legal-')) legal(h.slice(6));
    else home();
    updateAuth();
  }
  window.addEventListener('hashchange', route);

  /* ---------- কার্ট ও লগইন ---------- */
  function updateCart() {
    const n = S.cart.length; $('#cartN').hidden = !n; $('#cartN').textContent = n; $('#cartCount').textContent = n;
    const items = S.cart.map(byId).filter(Boolean);
    $('#cartBody').innerHTML = items.length ? `${items.map((c) => `<div class="line-item"><div class="cover" style="${grad(c)}"><span>${esc(c.cov || c.title)}</span></div><div><b>${esc(c.title)}</b></div><div style="text-align:right">${tk(c.price)}<br><button class="x" data-rm="${esc(c.id)}" aria-label="Remove">🗑</button></div></div>`).join('')}
    <div class="total"><span>Total Amount</span><span>${tk(items.reduce((a, c) => a + c.price, 0))}</span></div>
    <div style="display:flex;gap:10px"><a class="btn ghost" href="#store" data-close>Add More</a><a class="btn cta" style="flex:1" href="#pay" data-close>Checkout</a></div>`
      : '<div class="empty">There are no items in your cart<br><br><a class="btn" href="#store" data-close>Add More</a></div>';
  }
  function updateAuth() { const t = S.me.user ? 'My Courses' : 'Login'; $('#loginTop').textContent = t; $('#loginMob').textContent = t; }
  function openLogin(view) { if (S.me.user) { location.hash = 'my-learning'; return; } $('#loginScrim').classList.add('open'); loginView(view || 'login'); }
  function loginView(v) {
    $('#lt').textContent = v === 'signup' ? 'Create your account' : 'Log in to Arise Gallery';
    $('#loginBody').innerHTML = `<form class="form" id="lf" novalidate>${v === 'signup' ? '<label>নাম<input id="ln" required maxlength="80" autocomplete="name"></label>' : ''}
      <label>Email<input id="le" type="email" required autocomplete="email"></label>
      <label>Password<input id="lp" type="password" required minlength="8" autocomplete="${v === 'signup' ? 'new-password' : 'current-password'}"></label>
      <div class="err" id="lerr" role="alert"></div><button class="btn block" type="submit">${v === 'signup' ? 'Create account' : 'Login'}</button>
      <p class="meta" style="text-align:center;margin:0">${v === 'signup' ? 'আগে থেকেই অ্যাকাউন্ট আছে? <a href="#" data-view="login" style="color:var(--brand);font-weight:700">Login</a>' : 'অ্যাকাউন্ট নেই? <a href="#" data-view="signup" style="color:var(--brand);font-weight:700">Sign up</a>'}</p></form>`;
    $('#lf').dataset.mode = v;
  }
  let otpTimer = null;
  const cleanEmail = (x) => String(x).replace(/[<>&"']/g, '');
  function otpView(email, note, secs) {
    clearInterval(otpTimer);
    $('#lt').textContent = 'ইমেইল ভেরিফাই করুন';
    $('#loginBody').innerHTML = `<form class="form" id="of" novalidate data-email="${cleanEmail(email)}">
      <p class="meta" style="margin:0">আমরা <b>${cleanEmail(email)}</b> ঠিকানায় ৬ অঙ্কের OTP পাঠিয়েছি (মেয়াদ ১০ মিনিট)। না পেলে স্প্যাম ফোল্ডার দেখুন।</p>
      <input id="oc" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="OTP" style="text-align:center;font-size:26px;letter-spacing:.45em;font-weight:700">
      <div class="err" id="lerr" role="alert">${esc(note || '')}</div>
      <button class="btn block" type="submit">ভেরিফাই করুন</button>
      <p style="display:flex;justify-content:space-between;margin:0"><a href="#" id="rs" style="color:var(--brand);font-weight:700">OTP আবার পাঠান</a><a href="#" data-view="login" style="color:var(--brand)">← ফিরে যান</a></p></form>`;
    $('#oc').addEventListener('input', (ev) => { ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 6); });
    $('#oc').focus();
    let left = Math.max(0, Math.ceil(secs || 0)); const rs = $('#rs');
    const paint = () => { rs.style.pointerEvents = left > 0 ? 'none' : ''; rs.style.opacity = left > 0 ? .5 : 1; rs.textContent = left > 0 ? `OTP আবার পাঠান (${left}s)` : 'OTP আবার পাঠান'; };
    const run = () => { clearInterval(otpTimer); paint(); if (left > 0) otpTimer = setInterval(() => { left--; paint(); if (left <= 0) clearInterval(otpTimer); }, 1000); };
    run();
    rs.onclick = async (ev) => {
      ev.preventDefault(); if (left > 0) return;
      try { const r = await api('/api/auth/resend-otp', 'POST', { email }); $('#lerr').textContent = 'নতুন OTP পাঠানো হয়েছে।'; left = r.resendIn || 60; }
      catch (er) { $('#lerr').textContent = er.message; left = er.retryAfter || 60; }
      run();
    };
  }
  async function afterLogin(msg) {
    clearInterval(otpTimer); await refreshMe(); closeModals(); updateAuth(); toast(msg);
    if (location.hash === '#pay' || location.hash === '#checkout') route(); else location.hash = 'my-learning';
    if (location.hash === '#my-learning') route();
  }
  async function submitOtp(form) {
    const err = $('#lerr'); err.textContent = '';
    if ($('#oc').value.length !== 6) { err.textContent = '৬ অঙ্কের OTP দিন।'; return; }
    try {
      const r = await api('/api/auth/verify-otp', 'POST', { email: form.dataset.email, otp: $('#oc').value });
      if (r.token) await afterLogin('ইমেইল ভেরিফাই সফল, লগইন সম্পন্ন');
      else { loginView('login'); $('#lerr').textContent = r.message; }
    } catch (e) { err.textContent = e.message; }
  }
  async function submitAuth(form) {
    const mode = form.dataset.mode, err = $('#lerr'); err.textContent = '';
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    const email = $('#le').value.trim().toLowerCase();
    try {
      if (mode === 'signup') {
        const r = await api('/api/auth/signup', 'POST', { name: $('#ln').value, email, password: $('#lp').value });
        return otpView(r.email, '', r.resendIn);
      }
      await api('/api/auth/login', 'POST', { email, password: $('#lp').value });
      await refreshMe(); closeModals(); updateAuth(); toast('লগইন সম্পন্ন');
      const back = location.hash === '#pay' || location.hash === '#checkout';
      if (back) route(); else location.hash = 'my-learning';
      if (location.hash === '#my-learning') route();
    } catch (e) {
      if (e.code === 'NOT_VERIFIED') {      // ভেরিফাই বাকি: নতুন OTP পাঠিয়ে OTP পর্দায় নেওয়া
        let secs = 0, note = 'ইমেইল ভেরিফাই বাকি আছে। নতুন OTP পাঠানো হয়েছে।';
        try { secs = (await api('/api/auth/resend-otp', 'POST', { email })).resendIn; }
        catch (e2) { secs = e2.retryAfter || 0; note = e2.code === 'BLOCKED' ? e2.error : 'আগে পাঠানো OTP টি ব্যবহার করুন।'; }
        return otpView(email, note, secs);
      }
      if (e.code === 'COOLDOWN' && mode === 'signup') return otpView(email, 'আগে পাঠানো OTP টি ব্যবহার করুন।', e.retryAfter);
      err.textContent = e.message;
    } finally { if (btn.isConnected) btn.disabled = false; }
  }
  const closeModals = () => document.querySelectorAll('.scrim').forEach((s) => s.classList.remove('open'));

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-add],[data-buy],[data-free],[data-rm],[data-close],[data-copy],[data-login],[data-view],#cartBtn,#loginTop,#loginMob,#menuBtn,#logout');
    if (!t) { if (e.target.classList?.contains('scrim')) closeModals(); return; }
    if (t.dataset.view) { e.preventDefault(); clearInterval(otpTimer); loginView(t.dataset.view); return; }
    if (t.dataset.add) { const id = t.dataset.add; if (!S.cart.includes(id)) { S.cart.push(id); saveCart(); updateCart(); toast('কার্টে যোগ হয়েছে'); } else toast('আগেই কার্টে আছে'); }
    else if (t.dataset.buy) { S.cart = [t.dataset.buy]; saveCart(); updateCart(); location.hash = 'pay'; if (location.hash === '#pay') route(); }
    else if (t.dataset.free) {
      if (!S.me.user) { openLogin(); return; }
      try { await api('/api/free/' + encodeURIComponent(t.dataset.free), 'POST', {}); await refreshMe(); toast('ফ্রি কোর্সে এনরোল হয়েছে'); location.hash = 'study-' + t.dataset.free; } catch (er) { toast(er.message); }
    }
    else if (t.dataset.rm) { S.cart = S.cart.filter((x) => x !== t.dataset.rm); saveCart(); updateCart(); if (location.hash === '#pay') route(); }
    else if (t.dataset.copy) copyText(t.dataset.copy, t);
    else if (t.hasAttribute('data-login')) openLogin();
    else if (t.hasAttribute('data-close')) closeModals();
    else if (t.id === 'cartBtn') { updateCart(); $('#cartScrim').classList.add('open'); }
    else if (t.id === 'loginTop' || t.id === 'loginMob') openLogin();
    else if (t.id === 'menuBtn') $('#drawer').classList.toggle('open');
    else if (t.id === 'logout') { await api('/api/logout', 'POST', {}); S.me = { user: null, owned: [], payments: [] }; updateAuth(); location.hash = 'home'; toast('লগআউট হয়েছে'); }
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'lf') submitAuth(f);
    else if (f.id === 'of') submitOtp(f);
    else if (f.id === 'payForm') submitPayment(f);
    else if (f.id === 'sf' || f.id === 'sf2') { const v = f.querySelector('input').value.trim(); if (v) location.hash = 'search-' + encodeURIComponent(v); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModals(); });

  /* ---------- শুরু ---------- */
  (async () => {
    loadCart();
    try {
      [S.cfg, S.courses] = await Promise.all([api('/api/config'), api('/api/courses')]);
      await refreshMe();
    } catch (e) { app.innerHTML = `<div class="wrap"><div class="empty"><h3>সার্ভারে সংযোগ হয়নি</h3>${esc(e.message)}</div></div>`; return; }
    updateCart(); route();
  })();
})();
