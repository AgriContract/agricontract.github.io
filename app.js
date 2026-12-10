'use strict';
// Bank-style single page app. All user data goes through textContent (h()), never innerHTML.
const USD_RATE = 4100;
const VARS = ['M23', 'H09', 'M10', 'IM4', 'Other'];
const S = { lang: 'km', me: null, geo: null, varieties: null, home: null, returnTo: null };
let telegramTimer = null;
let closeChat = null;
try { S.lang = localStorage.getItem('lang') || 'km'; } catch (e) {}
const t = k => (T[S.lang][k] !== undefined ? T[S.lang][k] : T.km[k] !== undefined ? T.km[k] : k);
const $app = document.getElementById('app');

// ---------- helpers ----------
function h(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (tag === 'img' && k === 'src' && String(v).startsWith('/api/')) {
      fetch(v).then(r => { if (!r.ok) throw new Error('photo'); return r.blob(); }).then(blob => {
        const url = URL.createObjectURL(blob); n.onload = () => URL.revokeObjectURL(url); n.src = url;
      }).catch(() => { n.alt = 'Photo unavailable'; });
    }
    else if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'html') continue;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) n.append(c instanceof Node ? c : String(c));
  return n;
}
const ICONS = {
  info: 'M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20zM12 16v-5M12 8h.01',
  help: 'M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  doc: 'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 0v5h5M9 13h6M9 17h6',
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a5 5 0 0 0-4-5',
  user: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm-8 10a8 8 0 0 1 16 0',
  plus: 'M12 5v14M5 12h14',
  bank: 'M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
  pen: 'M4 20l4-1L19 8l-3-3L5 16zM14 6l3 3',
  check: 'M5 12l5 5 9-10',
  leaf: 'M5 19c0-9 6-14 15-14 0 9-5 15-14 15zM5 19l7-7',
  chat: 'M4 5h16v11H9l-5 4z',
  pin: 'M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
};
const icon = name => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name]); s.append(p); return s;
};
const num = (n, d = 1) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: d });
const riel = n => `៛${num(n, 0)}`;
const usd = n => `≈ $${(Number(n || 0) / USD_RATE).toFixed(2)}`;
const orgName = o => (S.lang === 'en' && o && o.name_en) ? o.name_en : (o ? o.name_kh : '');
const reviewScore = (average, count) => '★ ' + num(average) + '/5 · ' + t('reviewCount')(count);
const varName = v => (v === 'Other' ? t('other') : v);
// Months: 'YYYY-MM' delivery windows on contracts, 1-12 harvest months on co-ops.
const MONTHS = { km: ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
const monthName = m => MONTHS[S.lang === 'en' ? 'en' : 'km'][Number(m) - 1];
const window2 = (a, b) => { if (!a || !b) return ''; const [ya, ma] = a.split('-'), [yb, mb] = b.split('-');
  return ya === yb ? `${monthName(ma)}–${monthName(mb)} ${yb}` : `${monthName(ma)} ${ya} – ${monthName(mb)} ${yb}`; };
const harvestRange = o => (o && o.harvest_from && o.harvest_to ? `${monthName(o.harvest_from)}–${monthName(o.harvest_to)}` : '');
const selectOptions = (cur, opts, label) => h('select', { class: 'in', 'aria-label': label }, opts.map(([v, txt]) => h('option', { value: v, selected: String(v) === String(cur) }, txt)));
const statusChip = s => h('span', { class: `status ${s}` }, t('st_' + s));
const STEP_OF = { draft: 0, offered: 1, declined: 1, signed: 2 };
const when = iso => iso ? new Date(iso).toLocaleString(S.lang === 'en' ? 'en-GB' : 'km-KH', { dateStyle: 'medium', timeStyle: 'short' }) : '';

async function api(method, path, body) {
  const r = await fetch('/api' + path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => null);
  if (r.status === 401 && path !== '/login') {
    if (/^#\/(?:contract\/\d+(?:\/(?:service-fee|plan|reviews))?|reviews\/\d+|chat\/\d+|planting-reminder)$/.test(location.hash)) S.returnTo = location.hash;
    S.me = null; go('#/login'); throw new Error('login');
  }
  if (!r.ok) { const e = new Error((data && data.error) || r.status); e.status = r.status; e.data = data; throw e; }
  return data;
}
const go = hash => { if (location.hash === hash) render(); else location.hash = hash; };

// ---------- layout ----------
function shell({ title, back, tab, top, body, layout = '' }) {
  const header = h('div', { class: 'top' },
    title ? h('div', { class: 'page-title' }, back ? h('button', { class: 'back-btn', 'aria-label': t('back'), onclick: () => (typeof back === 'string' ? go(back) : history.back()) }, '‹') : null, h('h1', {}, title)) :
      h('div', { class: 'top-row' }, h('img', { src: '/logo.svg', alt: '' }),
        h('div', { class: 'who' }, h('b', {}, orgName(S.home && S.home.org)), h('small', {}, t(S.me.role))),
        h('button', { class: 'chip-btn', onclick: toggleLang, 'aria-label': t('language') }, S.lang === 'km' ? 'EN' : 'ខ្មែរ')),
    top || null);
  // Three tabs for each side; contracts open from the Home shortcut.
  const tabs = S.me.role === 'coop' ? [['home', 'home', '#/home'], ['buyers', 'people', '#/buyers'], ['me', 'user', '#/me']]
    : [['home', 'home', '#/home'], ['coops', 'people', '#/coops'], ['me', 'user', '#/me']];
  if (tab === 'contracts') tab = 'home';
  const bar = h('nav', { class: 'tabbar' }, tabs.map(([k, ic, href]) => h('button', { class: 'tab' + (tab === k ? ' on' : ''), onclick: () => go(href), 'aria-current': tab === k ? 'page' : null }, icon(ic), t(k))));
  $app.replaceChildren(h('div', { class: layout ? 'app ' + layout : 'app' }, header, h('main', { class: 'content', 'aria-label': title }, body), bar));
  window.scrollTo(0, 0);
  if (featureGuide) showFeatureTip();
}
function toggleLang() { S.lang = S.lang === 'km' ? 'en' : 'km'; try { localStorage.setItem('lang', S.lang); } catch (e) {} document.documentElement.lang = S.lang; render(); }

// General co-op screens show only the two-step check.
function mafBadge(reg, claimed) { return claimed ? h('span', { class: 'badge no' }, t('mafClaim')) : reg ? h('span', { class: 'badge ok' }, icon('check'), t('mafOk')) : h('span', { class: 'badge no' }, t('mafNo')); }
// The 2-step check: 1) in the MAFF list? 2) does the MAFF cashew land fit what CDB records for the whole commune?
function verifyCard(v, showTitle = true) {
  if (!v) return null;
  const L = v.land, mark = { ok: '✓', warn: '!', skip: '?' };
  const step = (st, title, line) => h('div', { class: 'vstep ' + st }, h('span', { class: 'vmark', 'aria-hidden': 'true' }, mark[st]), h('div', {}, h('b', {}, title), h('small', {}, line)));
  const landLine = L.status === 'ok' ? t('v2ok')(num(L.maff_ha), num(L.cdb_ha)) : L.status === 'over' ? t('v2over')(num(L.maff_ha), num(L.cdb_ha)) : t('v2_' + L.status);
  return h('div', { class: 'card' }, showTitle ? h('b', {}, t('verifyTitle')) : null,
    step(v.maff && !v.claimed ? 'ok' : 'skip', t('v1'), v.claimed ? t('v1claim') : v.maff ? t('v1yes') : t('v1no')),
    step(L.status === 'ok' ? 'ok' : L.status === 'over' ? 'warn' : 'skip', t('v2'), landLine),
    v.source ? h('small', { class: 'hint' }, `${t('source')}: ${v.source}`) : null);
}
function byVariety(rows) {
  const max = Math.max(1, ...rows.map(r => r.expected_kg));
  return rows.map(r => h('div', { class: 'vrow' }, h('div', { class: 'top-line' }, h('span', {}, varName(r.variety), h('span', { class: 'pill' }, `${r.members} · ${num(r.ha)} ha`)), h('b', {}, `${num(r.expected_kg / 1000)} ${t('tonnes')}`)),
    h('div', { class: 'bar' }, h('span', { style: `width:${Math.round(100 * r.expected_kg / max)}%` }))));
}

// ---------- step flow (enter → review → confirm → receipt) ----------
function flow({ title, back, steps, initial, reviewView, submit, receipt, pause, resume }) {
  const val = Object.assign({}, initial);
  const visibleSteps = () => steps.filter(s => !s.when || s.when(val));
  let i = resume?.step === 'review' ? visibleSteps().length : Math.max(0, visibleSteps().findIndex(s => s.key === resume?.step));
  const pauseButton = (step, capture, error) => pause && h('button', {class:'btn ghost', onclick:async e => {
    const button = e.currentTarget;
    const main = button.closest('main');
    button.disabled = main.inert = true;
    try { await pause({step, values:{...val, ...capture()}}); }
    catch (ex) {
      error.textContent = t(ex.status === 409 ? 'draftChanged' : 'saveDraftError');
      button.disabled = main.inert = false;
    }
  }}, t('pauseDraft'));
  const draw = () => {
    const visible = steps.filter(s => !s.when || s.when(val));
    if (i >= visible.length) return review();
    const s = visible[i];
    const err = h('div', { class: 'err', role: 'alert' });
    let input;
    const body = h('div', { class: 'card' }, h('div', { class: 'question' }, s.label()), s.hint ? h('div', { class: 'hint' }, s.hint(val)) : null);
    if (s.type === 'choice' || s.type === 'multi') {
      const sel = new Set(s.type === 'multi' ? (val[s.key] || []) : [val[s.key]]);
      const box = h('div', { class: 'choices', role: s.type === 'multi' ? 'group' : 'radiogroup' });
      const paint = () => box.replaceChildren(...s.options(val).map(([v, label]) => h('button', { class: 'choice' + (sel.has(v) ? ' on' : ''), 'aria-pressed': sel.has(v) ? 'true' : 'false', onclick: () => {
        if (s.type === 'multi') { sel.has(v) ? sel.delete(v) : sel.add(v); val[s.key] = [...sel]; paint(); }
        else { val[s.key] = v; if (s.choose) s.choose(val, v); i++; draw(); }
      } }, label)));
      paint(); body.append(box);
    } else if (s.type === 'custom') {
      input = s.render(val); body.append(input);
    } else {
      input = h('input', { class: 'in', type: s.type === 'number' ? 'text' : (s.type || 'text'), inputmode: s.type === 'number' ? 'decimal' : null, value: val[s.key] ?? '', placeholder: s.placeholder || '', 'aria-label': s.label() });
      body.append(input);
      if (s.suggest) { const sg = s.suggest(val); if (sg) body.append(h('div', { class: 'hint suggest' }, `${t('suggested')}: ${sg.label} `, h('button', { class: 'chip-btn use-btn', onclick: () => { input.value = sg.value; input.dispatchEvent(new Event('input')); } }, t('useThis')))); }
      if (s.live) { const out = h('div', { class: 'hint live', 'aria-live': 'polite' }); const upd = () => { const n = Number(input.value.replace(/[០-៩]/g, d => '០១២៣៤៥៦៧៨៩'.indexOf(d)).replace(/,/g, '')); out.textContent = input.value.trim() && isFinite(n) ? s.live(n) : ''; }; input.addEventListener('input', upd); upd(); body.append(out); }
      input.addEventListener('keydown', e => { if (e.key === 'Enter') nextBtn.click(); });
      setTimeout(() => input.focus(), 30);
    }
    body.append(err);
    const nextBtn = h('button', { class: 'btn primary', onclick: () => {
      if (s.type === 'choice') { if (val[s.key] === undefined) { err.textContent = t('required'); return; } i++; return draw(); }
      if (s.type === 'multi') { if (!(val[s.key] || []).length) { err.textContent = t('required'); return; } i++; return draw(); }
      if (s.type === 'custom') { const r = s.read(input, val); if (r !== true) { err.textContent = r; return; } i++; return draw(); }
      let v = input.value.trim().replace(/[០-៩]/g, d => '០១២៣៤៥៦៧៨៩'.indexOf(d)).replace(/,/g, '');
      if (!v && !s.optional) { err.textContent = t('required'); return; }
      if (s.type === 'number' && v) { const n = Number(v), max = typeof s.max === 'function' ? s.max(val) : s.max; if (!isFinite(n) || n < (s.min ?? 0) || (max !== undefined && n > max)) { err.textContent = t('invalid'); return; } v = n; }
      val[s.key] = v === '' ? null : v; i++; draw();
    } }, t('next'));
    shell({ title: title(), back: false, tab: null, top: h('div', { class: 'stepper' }, `${i + 1} / ${visible.length + 1}`), body: [
      body,
      // Back on the first question leaves the form.
      h('div', { class: 'btn-row flow-nav' }, h('button', { class: 'btn ghost', onclick: () => { if (i > 0) { i--; draw(); } else go(back); } }, t('back')), nextBtn),
      pauseButton(s.key, () => {
        if (s.key === 'deliver') {
          const [from, to] = input.querySelectorAll('select');
          return {deliver_from:from.value, deliver_to:to.value};
        }
        return input && s.type !== 'custom' ? {[s.key]:input.value} : {};
      }, err),
    ] });
  };
  const review = () => {
    const err = h('div', { class: 'err', role: 'alert' });
    const buttons = submit.map(([label, fn, cls]) => h('button', { class: `btn ${cls || 'primary'}`, onclick: async e => {
      const main = e.currentTarget.closest('main');
      main.inert = true;
      buttons.forEach(b => (b.disabled = true));
      try { const res = await fn(val); if (res) receiptView(res, label); } catch (x) {
        err.textContent = x.data?.status === 'draft_changed' ? t('draftChanged') : x.message;
        buttons.forEach(b => (b.disabled = false));
        main.inert = false;
      }
    } }, label));
    shell({ title: t('review'), tab: null, body: [reviewView(val), err,
      h('div', { class: 'btn-row flow-nav' }, h('button', { class: 'btn ghost', onclick: () => { i = Math.max(0, steps.filter(s => !s.when || s.when(val)).length - 1); draw(); } }, t('back')), ...buttons), pauseButton('review', () => ({}), err)] });
  };
  const receiptView = (res, label) => {
    const r = receipt(res, val);
    shell({ title: t('success'), tab: null, body: [h('div', { class: 'card receipt' }, h('div', { class: 'tick', 'aria-hidden': 'true' }, '✓'), h('h2', {}, t('success')), h('p', {}, label), r.text ? h('p', {}, r.text) : null,
      r.ref ? h('div', { class: 'refno' }, `${t('reference')}: ${r.ref}`) : null), h('button', { class: 'btn primary', onclick: () => go(r.next) }, t('done'))] });
  };
  draw();
}

// ---------- commune picker ----------
function communePicker(val) {
  const g = S.geo, nm = x => (S.lang === 'en' ? x.name_en : x.name_kh);
  const pv = h('select', { class: 'in', 'aria-label': t('province') }), ds = h('select', { class: 'in', 'aria-label': t('district') }), cm = h('select', { class: 'in', 'aria-label': t('commune') });
  const fill = (sel, items, cur) => { sel.replaceChildren(h('option', { value: '' }, '—'), ...items.map(x => h('option', { value: x.code, selected: x.code === cur }, nm(x)))); };
  const sortBy = a => [...a].sort((x, y) => nm(x).localeCompare(nm(y)));
  fill(pv, sortBy(g.provinces), val.pv_code);
  const refreshD = () => { fill(ds, sortBy(g.districts.filter(d => d.parent === pv.value)), val.ds_code); refreshC(); };
  const refreshC = () => fill(cm, sortBy(g.communes.filter(c => c.parent === ds.value)), val.cm_code);
  pv.addEventListener('change', () => { val.ds_code = val.cm_code = ''; refreshD(); });
  ds.addEventListener('change', () => { val.cm_code = ''; refreshC(); });
  refreshD();
  return h('div', {}, h('label', { class: 'f' }, t('province')), pv, h('label', { class: 'f' }, t('district')), ds, h('label', { class: 'f' }, t('commune')), cm);
}
function readCommune(node, val) {
  const [pv, ds, cm] = node.querySelectorAll('select');
  if (!pv.value || !ds.value || !cm.value) return t('required');
  Object.assign(val, { pv_code: pv.value, ds_code: ds.value, cm_code: cm.value }); return true;
}
const communeName = code => { const c = S.geo && S.geo.communes.find(x => x.code === code); return c ? (S.lang === 'en' ? c.name_en : c.name_kh) : '—'; };

// ---------- screens ----------
// Bank-style login: username + password. The page lists no accounts, so nobody can see who uses the app.
function loginScreen() {
  const user = h('input', { class: 'in', id: 'login-user', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', 'aria-label': t('username') });
  const pw = h('input', { class: 'in', id: 'login-pw', type: 'password', autocomplete: 'current-password', 'aria-label': t('password') });
  const show = h('button', { class: 'chip-btn pw-show', type: 'button', onclick: () => { pw.type = pw.type === 'password' ? 'text' : 'password'; show.textContent = pw.type === 'password' ? t('show') : t('hide'); } }, t('show'));
  const err = h('div', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'btn primary su-go', type: 'submit' }, t('login'));
  const form = h('form', { class: 'login-form', onsubmit: async e => {
    e.preventDefault();
    if (!user.value.trim() || !pw.value) return (err.textContent = t('required'));
    btn.disabled = true; err.textContent = '';
    try { S.me = await api('POST', '/login', { username: user.value.trim(), password: pw.value }); S.home = null;
      showTourAfterLogin = true;
      const next = S.returnTo || '#/home'; S.returnTo = null; go(next); }
    catch (x) { err.textContent = x.status === 429 ? t('locked')(x.data && x.data.minutes) : t('wrongLogin'); pw.value = ''; pw.focus(); }
    finally { btn.disabled = false; }
  } },
    h('label', { class: 'f', for: 'login-user' }, t('username')), user,
    h('label', { class: 'f', for: 'login-pw' }, t('password')), h('div', { class: 'pw-row' }, pw, show),
    err, btn);
  $app.replaceChildren(h('main', { class: 'signin' },
    h('div', { class: 'signin-panel' },
      h('header', { class: 'signin-header' },
        h('div', { class: 'signin-brand' }, h('img', { src: '/logo.svg', alt: '', width: 38, height: 38 }), h('strong', {}, t('app'))),
        h('button', { class: 'signin-language', onclick: toggleLang }, S.lang === 'km' ? 'English' : 'ខ្មែរ')),
      h('h1', {}, t('loginTitle')), form,
      h('footer', {}, h('button', { class: 'signin-create', onclick: signupRoleScreen }, t('createAccount'))))));
}

function signupPage(back, title, line, ...body) {
  $app.replaceChildren(h('main', {class: 'signin signup'},
    h('div', {class: 'signin-panel'},
      h('header', {class: 'signin-header'},
        h('div', {class: 'signin-brand'}, h('img', {src: '/logo.svg', alt: '', width: 38, height: 38}), h('strong', {}, t('app'))),
        h('button', {class: 'back-btn', 'aria-label': t('back'), onclick: back}, '‹')),
      h('div', {class: 'signup-fields'}, title instanceof Node ? title : h('h2', {}, title),
        line ? h('p', {class: 'su-line'}, line) : null, ...body))));
}

function signupRoleScreen() {
  signupPage(loginScreen, t('chooseRole'), null,
    ['coop', 'processor'].map(role => h('button', {class: 'acct new', onclick: () => signupScreen(role)}, t(role))));
}

// ---------- sign-up. Co-op: find yourself in the MAFF list (or type your name) → who uses it → PIN.
// Processor: company name + province → who uses it → PIN. ----------
async function signupScreen(kind) {
  if (!S.geo) S.geo = await api('GET', '/geo');
  const val = {};
  const page = (title, line, ...body) => signupPage(back, title, line, ...body);
  let stepNo = 0;
  const steps = kind === 'processor' ? [company, who, account, pinStep] : [find, manual, who, account, pinStep];
  function back() { if (stepNo === 0) return signupRoleScreen(); stepNo = steps[stepNo] === who && val.ac_id ? 0 : stepNo - 1; steps[stepNo](); }
  function next(fn) { stepNo = steps.indexOf(fn); fn(); }

  function company() {
    const name = h('input', { class: 'in', value: val.name_kh || '', placeholder: t('sp_namePh'), 'aria-label': t('sp_name') });
    const nm = x => (S.lang === 'en' ? x.name_en : x.name_kh);
    const pv = h('select', { class: 'in', 'aria-label': t('province') }, h('option', { value: '' }, '—'),
      [...S.geo.provinces].sort((a, b) => nm(a).localeCompare(nm(b))).map(x => h('option', { value: x.code, selected: x.code === val.pv_code }, nm(x))));
    const err = h('div', { class: 'err', role: 'alert' });
    page(t('sp_title'), t('sp_line'), h('label', { class: 'f' }, t('sp_name')), name, h('label', { class: 'f' }, t('sp_where')), pv, err,
      h('button', { class: 'btn primary su-go', onclick: () => {
        if (!name.value.trim() || !pv.value) return (err.textContent = t('required'));
        val.name_kh = name.value.trim(); val.pv_code = pv.value; val.place = pv.selectedOptions[0].textContent; next(who);
      } }, t('next')));
    setTimeout(() => name.focus(), 30);
  }

  function find() {
    val.ac_id = null;
    const q = h('input', { class: 'in', placeholder: t('mafHint'), 'aria-label': t('mafHint'), value: val.q || '' });
    const list = h('div', { class: 'su-list', 'aria-live': 'polite' });
    let timer;
    const search = async () => {
      val.q = q.value.trim();
      const rows = val.q ? await api('GET', `/signup/registry?q=${encodeURIComponent(val.q)}`) : [];
      list.replaceChildren(...(rows.length ? rows.map(r => h('button', { class: 'acct', disabled: r.taken, onclick: () => { Object.assign(val, { ac_id: r.ac_id, name_kh: r.name_kh, place: `${r.commune_kh}, ${r.district_kh}, ${r.province_kh}` }); next(who); } },
        h('span', { class: 'av' }, icon('leaf')), h('span', {}, r.name_kh, h('small', {}, `${r.commune_kh}, ${r.district_kh}, ${r.province_kh}`),
          h('small', {}, r.taken ? t('su_taken') : `${t('members')} ${r.members_total ?? '—'}${r.has_cashew ? ` · ${num(r.cashew_ha)} ha` : ''}`)))) :
        val.q ? [h('p', { class: 'su-line' }, t('su_none'))] : []), rows.length >= 15 ? h('p', { class: 'su-line' }, t('typeMore')) : '');
    };
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 300); });
    page(t('su_findTitle'), t('su_findLine'), q, list, h('button', { class: 'btn ghost su-alt', onclick: () => next(manual) }, t('su_notListed')));
    if (val.q) search();
    setTimeout(() => q.focus(), 30);
  }
  function manual() {
    val.ac_id = null;
    const name = h('input', { class: 'in', value: val.name_kh || '', placeholder: t('su_namePh'), 'aria-label': t('su_name') });
    const where = communePicker(val), err = h('div', { class: 'err', role: 'alert' });
    page(t('su_manualTitle'), t('su_manualLine'), h('label', { class: 'f' }, t('su_name')), name, where, err,
      h('button', { class: 'btn primary su-go', onclick: () => {
        const r = readCommune(where, val);
        if (!name.value.trim()) return (err.textContent = t('required'));
        if (r !== true) return (err.textContent = r);
        val.name_kh = name.value.trim(); val.place = communeName(val.cm_code); next(who);
      } }, t('next')));
  }
  function who() {
    const {name, position, fields} = representativeFields(val.user_name, val.position, kind);
    const err = h('div', {class:'err', role:'alert'});
    const go2 = () => {
      if (!name.value.trim() || !position.value.trim()) { err.textContent = t('required'); return; }
      val.user_name = name.value.trim(); val.position = position.value.trim(); next(account);
    };
    position.addEventListener('keydown', e => { if (e.key === 'Enter') go2(); });
    page(t('representative'), null,
      h('div', { class: 'su-pick' }, h('b', {}, val.name_kh), h('small', {}, val.place || ''), kind === 'processor' ? h('small', {}, t('processor')) : h('small', {}, val.ac_id ? `✓ ${t('mafOk')}` : t('mafNo'))),
      fields, err, h('button', { class: 'btn primary su-go', onclick: go2 }, t('next')));
    setTimeout(() => name.focus(), 30);
  }
  function account(msg) {
    const user = h('input', { class: 'in', id: 'su-user', value: val.username || '', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', 'aria-label': t('username') });
    const pw = h('input', { class: 'in', id: 'su-pw', type: 'password', autocomplete: 'new-password', 'aria-label': t('password') });
    const pw2 = h('input', { class: 'in', id: 'su-pw2', type: 'password', autocomplete: 'new-password', 'aria-label': t('su_pw2') });
    const err = h('div', { class: 'err', role: 'alert' }, typeof msg === 'string' ? msg : '');
    const go2 = () => {
      const u = user.value.trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(u)) return (err.textContent = t('su_userHint'));
      if (pw.value.length < 6 || pw.value.length > 64) return (err.textContent = t('su_pwHint'));
      if (pw.value !== pw2.value) return (err.textContent = t('su_pwDiff'));
      Object.assign(val, { username: u, password: pw.value }); next(pinStep);
    };
    [user, pw, pw2].forEach(x => x.addEventListener('keydown', e => { if (e.key === 'Enter') go2(); }));
    page(t('su_acct'), t('su_acctLine'),
      h('label', { class: 'f', for: 'su-user' }, t('username')), user, h('small', { class: 'su-hint' }, t('su_userHint')),
      h('label', { class: 'f', for: 'su-pw' }, t('password')), pw, h('small', { class: 'su-hint' }, t('su_pwHint')),
      h('label', { class: 'f', for: 'su-pw2' }, t('su_pw2')), pw2, err,
      h('button', { class: 'btn primary su-go', onclick: go2 }, t('next')));
    setTimeout(() => user.focus(), 30);
  }
  function pinStep() {
    let first = null, pin = '';
    const dots = h('div', { class: 'pin-dots', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => h('span')));
    const err = h('div', { class: 'err', role: 'alert' }), title = h('h2', {}, t('su_pin'));
    const paint = () => [...dots.children].forEach((d, k) => d.classList.toggle('on', k < pin.length));
    const shake = msg => { err.textContent = msg; pin = ''; paint(); dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); };
    const press = async k => {
      if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
      paint();
      if (pin.length < 4) return;
      if (first === null) { first = pin; pin = ''; paint(); title.textContent = t('su_pin2'); err.textContent = ''; return; }
      if (pin !== first) { first = null; title.textContent = t('su_pin'); return shake(t('su_pinDiff')); }
      try {
        S.me = await api('POST', '/signup', { type: kind, ac_id: val.ac_id, name_kh: val.name_kh, cm_code: val.cm_code, pv_code: val.pv_code, user_name: val.user_name, position: val.position, username: val.username, password: val.password, pin });
        document.removeEventListener('keydown', onKey); S.home = null; go('#/telegram?onboarding=1');
      } catch (e) {
        document.removeEventListener('keydown', onKey);
        if (e.data && e.data.field === 'username_taken') { stepNo = steps.indexOf(account); return account(t('su_userTaken')); }
        first = null; title.textContent = t('su_pin'); shake(e.status === 409 ? t('su_taken') : e.message);
        document.addEventListener('keydown', onKey);
      }
    };
    const onKey = e => { if (!document.body.contains(dots)) return document.removeEventListener('keydown', onKey); if (/^[0-9]$/.test(e.key)) press(e.key); if (e.key === 'Backspace') press('⌫'); };
    document.addEventListener('keydown', onKey);
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
    page(title, t('su_pinLine'), dots, err,
      h('div', { class: 'keypad' }, keys.map(k => k === '' ? h('span', { class: 'key blank' }) : h('button', { class: 'key', onclick: () => press(k), 'aria-label': k === '⌫' ? t('remove') : k }, k))));
  }
  steps[0]();
}

function contractStatus(status) {
  if (status === 'offered') return t(S.me.role === 'coop' ? 'yourSignature' : 'waitingCoop');
  if (status === 'draft') return t('draftOnly');
  if (status === 'signed') return t('bothSigned');
  return t('st_' + status);
}

let showTourAfterLogin = false;
const dismissedTours = new Set();
// The local launcher may still be serving an earlier Python process alongside this UI.
const bundledRelease = '2026-11-contract-discovery';
function pendingTour() {
  if (!S.me?.id || !S.home) return null;
  const release = S.home.new_release === undefined ? bundledRelease : S.home.new_release;
  if (!release) return null;
  const key = 'agricontract.tour.' + JSON.stringify([S.me.id, release]);
  if (dismissedTours.has(key)) return null;
  try { if (localStorage.getItem(key) === 'seen') return null; } catch (_) {}
  return {release, key};
}

let featureGuide = null;
function startFeatureGuide() {
  const pending = pendingTour();
  if (pending) {
    dismissedTours.add(pending.key);
    try { localStorage.setItem(pending.key, 'seen'); } catch (_) {}
    if (S.home.new_release === pending.release) {
      api('PUT', '/release/' + encodeURIComponent(pending.release) + '/seen', {}).catch(() => {});
    }
  }
  const processor = S.me.role === 'processor';
  const steps = [
    processor ? ['#/coops','search','findCoops','guideSearch'] : ['#/members','member','addMember','guideMember'],
    processor ? ['#/me','buyRequest','buyRequest','guideRequest'] : ['#/buyers','buyers','buyers','guideBuyers'],
    processor ? ['#/contracts','create','makeContract','guideCreate'] : ['#/contracts','status','contracts','guideOffers'],
    ['#/home','msg_title','msg_title','guideChat'],
  ];
  featureGuide = {steps, index:0, returnTo:location.hash || '#/home'};
  go(steps[0][0]);
}
function showFeatureTip() {
  const {steps,index,returnTo} = featureGuide;
  const [route,control,title,description] = steps[index];
  if (location.hash !== route) return;
  const target = $app.querySelector(`[data-guide="${control}"]`);
  if (!target) return;
  function move(next) {
    if (next >= steps.length) {
      featureGuide = null;
      go(returnTo);
    } else {
      featureGuide.index = next;
      go(steps[next][0]);
    }
  }
  const heading = h('h2', {tabindex:'-1'}, t(title));
  const tip = h('aside', {class:'feature-tip', 'aria-label':t('howToUse')},
    h('small', {}, (index+1) + ' / ' + steps.length), heading, h('p', {}, t(description)),
    h('div', {class:'feature-nav'},
      index ? h('button', {class:'tour-link', onclick:()=>move(index-1)}, t('back')) : null,
      h('button', {class:'tour-link', onclick:()=>move(steps.length)}, t('tourSkip')),
      h('button', {class:'btn primary', onclick:()=>move(index+1)}, t(index+1 === steps.length ? 'tourDone' : 'next'))));
  target.classList.add('guided-control');
  (target.closest('.actions') || target).before(tip);
  heading.focus({preventScroll:true});
  tip.scrollIntoView({block:'start'});
}

async function homeScreen() {
  const d = S.home = await api('GET', '/home');
  const a = d.active;
  let card;
  if (a) {
    const step = STEP_OF[a.status];
    const action = a.status === 'offered' && S.me.role === 'coop' ? 'reviewOffer' : a.status === 'draft' ? 'continueDraft' : 'openContract';
    card = h('a', { class: 'card balance home-contract', href: `#/contract/${a.id}` },
      h('div', { class: 'ref' }, `${a.ref} · ${orgName(a.other)}`),
      h('h2', {}, a.revised && S.me.role === 'coop' ? t('revisedReview') : contractStatus(a.status)),
      h('div', { class: 'lbl', style: 'margin-top:10px' }, t('committed')),
      h('div', { class: 'big' }, `${num(a.estimate_t)} ${t('tonnes')}`),
      h('div', { class: 'row' }, h('span', {}, `${t('floor')} ${riel(a.floor_riel)}${t('perKg')}`), h('span', {}, `${t('payIn')} ${t('days')(a.pay_days)}`)),
      a.deliver_from ? h('div', { class: 'row' }, h('span', {}, t('c_deliver')(window2(a.deliver_from, a.deliver_to)))) : null,
      h('div', { class: 'progress', 'aria-hidden': 'true' }, [0, 1, 2].map(k => h('span', { class: k <= step ? 'on' : '' }))),
      h('div', { class: 'progress-lbl' }, t('steps').map(s => h('span', {}, s))),
      h('span', { class: 'home-contract-action' }, t(action), ' ›'));
  } else {
    card = h('div', { class: 'card balance' }, h('div', { class: 'lbl' }, t('noContract')), h('p', {}, t(S.me.role === 'coop' ? 'emptyCoop' : 'emptyProcessor')),
      h('a', {class: 'home-contract-action', href: S.me.role === 'coop' ? '#/member/new' : '#/coops'}, t(S.me.role === 'coop' ? 'addMember' : 'findCoops'), ' ›'));
  }
  const more = d.counts.waiting - (a && a.status === 'offered' ? 1 : 0);
  const waiting = S.me.role === 'coop' && more > 0
    ? h('button', { class: 'item waiting', onclick: () => go('#/contracts?status=offered') }, h('span', { class: 'ic' }, icon('doc')), h('span', { class: 'mid' }, h('b', {}, t('moreWaiting')(more))), h('span', { class: 'end' }, '›'))
    : null;
  const acts = S.me.role === 'coop'
    ? [['plus', 'addMember', '#/member/new'], ['chat', 'msg_title', '#/messages'], ['doc', 'contracts', '#/contracts'], ['bank', 'bankPack', '#/bankpack']]
    : [['pen', 'makeContract', '#/contract/new'], ['chat', 'msg_title', '#/messages'], ['doc', 'contracts', '#/contracts'], ['print', 'print', '#/print']];
  const unread = d.counts.unread || 0;
  const newMsgs = unread ? h('button', { class: 'item waiting', onclick: () => go('#/messages') }, h('span', { class: 'ic' }, icon('chat')), h('span', { class: 'mid' }, h('b', {}, t('msg_new')(unread))), h('span', { class: 'end' }, '›')) : null;
  const actLabel = { request: 'askChange', create: 'ev_create', edit: 'ev_edit', offer: 'ev_offer', sign: 'ev_sign', signup: 'ev_signup', decline: 'ev_decline', add: 'ev_add', delete: 'ev_delete',
    maff_link: 'ev_maffLink', password: 'ev_password', password_reset: 'ev_passwordReset', pin: 'ev_pin', pin_locked: 'ev_pinLocked',
    team_request: 'ev_teamNote', change_request: 'ev_teamNote', team_request_cancelled: 'ev_teamNoteCancelled', change_request_cancelled: 'ev_teamNoteCancelled' };
  // An "update" says what changed; anything unknown reads as a plain "Updated", never a raw code.
  const updateLabel = (e, detail) => e.entity === 'member' ? 'ev_memberUpdate'
    : 'harvest_from' in detail ? 'ev_harvest' : 'cm_code' in detail ? 'ev_place' : 'pv_code' in detail ? (S.me.role === 'processor' ? 'ev_factory' : 'ev_place')
    : 'name_kh' in detail ? 'ev_name' : 'ev_update';
  // Back-to-back "member added" rows become one line ("12 members added"); show the latest 8 lines.
  const rows = [];
  for (const e of d.activity) {
    const last = rows[rows.length - 1];
    if (e.action === 'add' && e.entity === 'member' && last && last.action === 'add' && last.entity === 'member') last.many = (last.many || 1) + 1;
    else rows.push({...e});
  }
  const act = rows.length ? rows.slice(0, 8).map(e => {
    const detail = e.many ? {} : JSON.parse(e.detail || '{}');
    const label = e.many ? null : e.action === 'update' ? updateLabel(e, detail) : actLabel[e.action] || 'ev_update';
    return h('div', { class: 'item' }, h('span', { class: 'ic' }, icon(e.entity === 'contract' ? 'doc' : e.entity === 'member' ? 'people' : 'user')),
      h('span', { class: 'mid' }, h('b', {}, e.many ? t('ev_addMany')(e.many) : t(label)),
        h('small', {}, [e.ref, e.other_kh && orgName({ name_kh: e.other_kh, name_en: e.other_en }), detail.name, e.user_name].filter(Boolean).join(' · '))),
      h('span', { class: 'end' }, h('small', {}, new Date(e.ts).toLocaleDateString(S.lang === 'km' ? 'km-KH' : 'en-GB', { day: 'numeric', month: 'short' }))));
  }) : h('div', { class: 'empty' }, t('noActivity'));
  shell({ tab: 'home', body: [
    S.me.role === 'processor' && d.next_draft && d.next_draft.id !== a?.id ? h('a', {class: 'item waiting', href: `#/contract/${d.next_draft.id}`}, h('b', {}, t('draftNext')), ' · ', d.next_draft.ref, ' ›') : null,
    card, waiting, newMsgs,
    d.overdue_milestones?.length ? h('section', {class:'list plan-overdue'},
      h('h2', {}, t('planMissed')), d.overdue_milestones.map(m =>
        h('button', {class:'item', onclick:() => go(`#/contract/${m.contract_id}/plan`)},
          h('span', {class:'mid'}, h('b', {}, m.title), h('small', {}, m.ref, ' · ', t('planDue')(plantDate(m.due_date)))),
          h('span', {'aria-hidden':'true'}, '›')))) : null,
    d.planting_reminder ? h('button', {class:'item waiting', onclick:() => go('#/planting-reminder')},
      h('span', {class:'ic'}, icon('leaf')), h('span', {class:'mid'}, h('b', {}, t('plantReminder')),
        h('small', {}, t('plantScheduled')(plantDate(d.planting_reminder.planting_date)))), '›') : null,
    d.harvest ? harvestCard(d.harvest, d.season) : null,
    h('div', { class: 'actions' }, acts.map(([ic, k, href]) => h('button', { class: 'action', 'data-guide':k, onclick: () => go(href) }, h('span', { class: 'ic' }, icon(ic), k === 'msg_title' && unread ? h('span', { class: 'dot-count' }, unread) : null), t(k)))),
    h('div', { class: 'section-h' }, h('span', {}, t('recent'))), h('div', { class: 'list' }, act)] });
}

function harvestCard(harvest, season) {
  const row = (label, value) => [h('dt', {}, t(label)), h('dd', {}, num(value, 3) + ' ' + t('tonnes'))];
  return h('section', {class:'card'}, h('h2', {}, t('harvestBalance') + ' · ' + season),
    h('dl', {class:'buying-details'}, row('expectedHarvest', harvest.expected), row('signedVolume', harvest.signed),
      row(harvest.remaining < 0 ? 'beyondHarvest' : 'remainingVolume', Math.abs(harvest.remaining)),
      row('pendingVolume', harvest.pending)));
}

function contractItem(c) {
  const other = S.me.role === 'coop' ? c.processor : c.coop;
  return h('button', { class: 'item', onclick: () => go(`#/contract/${c.id}`) }, h('span', { class: 'ic' }, icon('doc')),
    h('span', { class: 'mid' }, h('b', {}, orgName(other)), h('small', {}, `${c.ref} · ${c.varieties.map(varName).join(', ')}`)),
    h('span', { class: 'end' }, `${num(c.estimate_t)} ${t('tonnes')}`, h('small', {}, c.revised && S.me.role === 'coop' ? t('revisedReview') : statusChip(c.status))));
}
const requestsRoute = '#/contract-requests';
const fromRequests = () => S.me.role === 'coop' && new URLSearchParams(location.hash.split('?')[1]).get('from') === 'requests';

async function myRequestsScreen() {
  const here = location.hash;
  const requests = await api('GET', '/contract-requests');
  if (location.hash !== here) return;
  const labels = {waiting:'waitingBuyer', offered:'offerReady', changes_requested:'waitingBuyer', signed:'st_signed', declined:'st_declined'};
  const rows = requests.map(r => {
    const openContract = r.contract_id && r.status !== 'changes_requested';
    const href = openContract ? '#/contract/' + r.contract_id : '#/chat/' + r.processor_id;
    return h('button', {class:'item', onclick:() => go(href + '?from=requests')},
      h('span', {class:'ic'}, icon(openContract ? 'doc' : 'chat')),
      h('span', {class:'mid'}, h('b', {}, orgName(r)), h('small', {},
        [r.proposed_tonnes != null ? t('proposedVolume') + ' · ' + num(r.proposed_tonnes,3) + ' ' + t('tonnes') : null,
         when(r.created_at)].filter(Boolean).join(' · ')), h('span', {class:'status ' + r.status}, t(labels[r.status]))),
      h('span', {'aria-hidden':'true'}, '›'));
  });
  shell({title:t('myRequests'), back:'#/contracts', tab:'contracts', body:[rows.length ? h('div', {class:'list'}, rows)
    : h('div', {class:'card'}, h('p', {}, t('noMyRequests')), h('button', {class:'btn primary', onclick:() => go('#/buyers')}, t('buyers')))]});
}

async function contractsScreen() {
  const preparations = async () => {
    if (S.me.role !== 'processor') return [];
    try { return await api('GET', '/preparations'); }
    catch (error) { if (error.status === 404) return []; throw error; }
  };
  const [all, paused] = await Promise.all([api('GET', '/contracts'), preparations()]);
  const tabs = ['all', ...(S.me.role === 'processor' ? ['draft'] : []), 'offered', 'signed', 'declined'];
  const param = new URLSearchParams(location.hash.split('?')[1]).get('status');
  const selected = tabs.includes(param) ? param : 'all';
  const cs = selected === 'all' ? all : all.filter(c => c.status === selected);
  const filters = h('div', {class: 'card fchips', 'data-guide':'status'}, tabs.map(key => {
    const count = (key === 'all' ? all.length : all.filter(c => c.status === key).length) + (['all','draft'].includes(key) ? paused.length : 0);
    return h('button', {class: 'fchip' + (key === selected ? ' on' : ''), 'aria-pressed': String(key === selected),
      onclick: () => go(key === 'all' ? '#/contracts' : '#/contracts?status=' + key)}, t(key === 'all' ? key : 'st_' + key), ' · ', count);
  }));
  const rows = [...(['all','draft'].includes(selected) ? paused.map(p =>
    h('button', {class:'item', onclick:() => go('#/preparation/' + p.draft_key)}, h('span', {class:'ic'}, icon('pen')),
      h('span', {class:'mid'}, h('b', {}, orgName(p)), h('small', {}, t('resumeDraft'))), '›')) : []), ...cs.map(contractItem)];
  shell({ title: t('contracts'), back: '#/home', tab: 'contracts', body: [
    S.me.role === 'processor' ? h('button', { 'data-guide':'create', class: 'btn primary', style: 'margin:0 0 14px', onclick: () => go('#/contract/new') }, '+ ', t('makeContract')) : null,
    S.me.role === 'coop' ? h('button', {class:'btn ghost', onclick:() => go(requestsRoute)}, t('myRequests') + ' ›') : null,
    filters, h('div', { class: 'list' }, rows.length ? rows : h('div', { class: 'empty' }, t('noContract')))] });
}

// Quality preset: the numbers most cashew buyers use. Anything else shows as "agreed quality".
const STD_Q = { moisture_max: 10, outturn_min: 28, foreign_max: 1, fail_discount_riel: 300 };
const isStdQ = c => Object.entries(STD_Q).every(([k, v]) => Number(c[k]) === v);
// The contract as 7 picture cards: one picture, one big line, one short sentence (comic-contract idea).
function sevenBoxes(c, coop, proc) {
  const v = (c.varieties || []).map(varName).join(' / ');
  const floor = Number(c.floor_riel);
  const deadline = new Intl.DateTimeFormat(S.lang === 'km' ? 'km-KH' : 'en-GB', {
    timeZone: 'UTC', day: 'numeric', month: 'long'
  }).format(Date.UTC(2027, 2, 1 + Number(c.pay_days)));
  const help = {
    box1: t('whoHelp'), box2: t('whatHelp'), box3: t('qtyHelp'),
    box4: t('qualityHelp')(num(c.moisture_max), num(c.outturn_min), num(c.foreign_max)),
    box5: t('priceHelp')(riel(floor), riel(floor - 100), riel(floor + 100)),
    box6: t('payHelp')(Number(c.pay_days), deadline), box7: t('talkHelp')
  };
  const box = (pic, k, big, line, fine) => h('div', { class: 'box pic' }, h('span', { class: 'bx-ic', 'aria-hidden': 'true' }, pic),
    h('div', {}, h('h3', {}, t(k)), h('div', { class: 'bx-big' }, big), line ? h('p', {}, line) : null, fine ? h('small', { class: 'bx-fine' }, fine) : null,
      h('details', {class: 'term-help'}, h('summary', {}, t('explain')), h('p', {}, help[k]))));
  return h('div', { class: 'boxes' },
    box('🤝', 'box1', `${orgName(proc)} ⇄ ${orgName(coop)}`),
    box('🌰', 'box2', `${t('c_what')} · ${v}`, [t('c_season')(c.season), c.deliver_from ? t('c_deliver')(window2(c.deliver_from, c.deliver_to)) : ''].filter(Boolean).join(' · ')),
    box('⚖️', 'box3', t('c_about')(num(c.estimate_t)), t('c_estimate')),
    box('✅', 'box4', isStdQ(c) ? t('c_std') : t('c_custom'), t('c_qline'), t('c_qfine')(num(c.moisture_max), num(c.outturn_min), num(c.foreign_max))),
    box('💰', 'box5', `${t('c_atleast')(riel(c.floor_riel))}${t('perKg')}`, t('c_priceLine')(riel(c.fail_discount_riel)), usd(c.floor_riel)),
    box('📅', 'box6', t('c_within')(c.pay_days), t('c_payLine')),
    box('🗣️', 'box7', t('c_talk'), t('c_talkLine')(c.mediator)));
}
function feePreview(c) {
  const amount = Number(c.estimate_t).toLocaleString(S.lang === 'km' ? 'km-KH' : 'en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  return h('div', {class: 'note'}, h('b', {}, t('feePreview')(amount)), h('p', {}, t('feeRule')), t('feeNotice'));
}
function signingSummary(c) {
  const rows = [
    [t('processor'), orgName(c.processor)], [t('coop'), orgName(c.coop)],
    [t('committed'), t('c_about')(num(c.estimate_t))],
    [t('floor'), `${riel(c.floor_riel)}${t('perKg')}`],
    [t('deliveryMonths'), window2(c.deliver_from, c.deliver_to) || t('monthsUnset')],
    [t('paymentDue'), t('afterDelivery')(c.pay_days)],
  ];
  return h('dl', { class: 'signing-summary' }, rows.map(([label, value]) => [h('dt', {}, label), h('dd', {}, value)]));
}

// First approval and Account settings share this one-time enrollment sheet.
function signatureSheet() {
  return new Promise(resolve => {
    const strokes = [];
    let active = null, busy = false, saved = null, pointCount = 0;
    const pad = signatureGraphic([], t('signatureDraw'));
    pad.setAttribute('class', 'signature-pad');
    const status = h('div', {class:'err', role:'alert'});
    const consent = h('input', {type:'checkbox'});
    const clear = h('button', {class:'btn ghost', onclick:() => {
      strokes.length = 0; pointCount = 0; active = null;
      pad.replaceChildren(); status.textContent = '';
    }}, t('signatureClear'));
    const save = h('button', {class:'btn primary', onclick:async () => {
      if (busy || active) return;
      if (!strokes.length) { status.textContent = t('signatureDraw'); return; }
      if (!consent.checked) { status.textContent = t('signatureConsentNeeded'); consent.focus(); return; }
      busy = true; save.disabled = clear.disabled = cancel.disabled = consent.disabled = true;
      try {
        const data = await api('PUT', '/me/signature', {strokes, consent:true});
        saved = data.strokes;
        if (S.me) S.me.has_signature = true;
        dialog.close();
      } catch (e) {
        if (e.data?.status === 'signature_saved') {
          // Another window enrolled this account. Review the mark the server actually has.
          try {
            saved = (await api('GET', '/me/signature')).strokes;
            if (saved) { if (S.me) S.me.has_signature = true; dialog.close(); return; }
          } catch (_) {}
        }
        status.textContent = t(e.data?.field === 'signature' ? 'signatureDraw' : 'requestSaveError');
      } finally { busy = false; save.disabled = clear.disabled = cancel.disabled = consent.disabled = false; }
    }}, t('signatureSave'));
    function addPoint(event) {
      const rect = pad.getBoundingClientRect();
      if (!rect.width || !rect.height || pointCount >= 4096) return;
      const coord = (v, max) => Math.round(Math.max(0, Math.min(v, 1)) * max);
      const point = [coord((event.clientX - rect.left) / rect.width, 600), coord((event.clientY - rect.top) / rect.height, 200)];
      const last = active.points.at(-1);
      if (last && last[0] === point[0] && last[1] === point[1]) return;
      active.points.push(point); pointCount++;
      active.line.setAttribute('points', active.points.map(p => p.join(',')).join(' '));
    }
    pad.addEventListener('pointerdown', event => {
      if (busy || active || event.button !== 0) return;
      if (strokes.length >= 64 || pointCount >= 4096) { status.textContent = t('signatureLimit'); return; }
      event.preventDefault();
      pad.setPointerCapture(event.pointerId);
      active = {id:event.pointerId, points:[], line:signatureLine([])};
      pad.append(active.line); addPoint(event);
      status.textContent = '';
    });
    pad.addEventListener('pointermove', event => {
      if (active && active.id === event.pointerId) addPoint(event);
    });
    function finish(event) {
      if (!active || active.id !== event.pointerId) return;
      if (event.type === 'pointerup') addPoint(event);
      if (event.type === 'pointerup' && active.points.length >= 2) strokes.push(active.points);
      else { pointCount -= active.points.length; active.line.remove(); }
      active = null;
    }
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(name, finish);
    const cancel = h('button', {class:'back-btn', 'aria-label':t('cancel'), onclick:() => dialog.close()}, '×');
    const onNavigate = () => dialog.close();
    const dialog = h('dialog', {class:'sheet signing-dialog signature-dialog', 'aria-label':t('signatureSetup'),
      oncancel:e => { if (busy) e.preventDefault(); },
      onclose:() => { window.removeEventListener('hashchange', onNavigate); dialog.remove(); resolve(saved); }
    }, cancel, h('h2', {}, t('signatureSetup')), h('p', {}, t('signatureDraw')), pad, clear,
    h('p', {}, h('label', {}, consent, ' ', t('signatureConsent'))), status, save);
    document.body.append(dialog); dialog.showModal();
    window.addEventListener('hashchange', onNavigate);
  });
}

function accountSignatureCard() {
  const card = h('section', {class:'card'});
  const title = h('h2', {}, t('signatureTitle'));
  const hint = h('p', {class:'hint'}, t('signatureAbout'));
  function show(strokes) {
    const setup = h('button', {class:'btn ghost', onclick:async () => {
      const saved = await signatureSheet();
      if (saved) show(saved);
    }}, t('signatureSetup'));
    card.replaceChildren(title, hint, strokes ? signatureGraphic(strokes, t('signatureTitle')) : setup);
  }
  async function load() {
    card.replaceChildren(title, hint);
    try { show((await api('GET', '/me/signature')).strokes); }
    catch (e) {
      card.append(h('p', {role:'alert'}, t('signatureLoadError')),
        h('button', {class:'btn ghost', onclick:load}, t('msg_retry')));
    }
  }
  load();
  return card;
}

// Native dialog keeps focus inside the PIN sheet and makes the underlying page inert.
function pinSheet(c, action, strokes) {
  return new Promise(resolve => {
    let pin = '', busy = false, stale = false, result = null;
    const dots = h('div', { class: 'pin-dots', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => h('span')));
    const err = h('div', { class: 'err', role: 'alert' });
    const paint = () => [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i < pin.length));
    const cancel = h('button', { class: 'back-btn', 'aria-label': t('cancel'), onclick: () => dialog.close() }, '×');
    const reload = h('button', { class: 'btn ghost', hidden: true, onclick: () => { result = 'refresh'; dialog.close(); } }, t('reviewLatest'));
    const press = async key => {
      if (busy || stale) return;
      pin = key === '⌫' ? pin.slice(0, -1) : pin + key;
      paint();
      if (pin.length < 4) return;
      busy = true; cancel.disabled = true;
      try {
        result = await api('POST', `/contracts/${c.id}/${action}`, { pin, review_version: c.review_version });
        dialog.close();
      } catch (e) {
        if (e.status === 409 || e.status === 403) {
          stale = true; keypad.hidden = true; dots.hidden = true; reload.hidden = false;
          err.textContent = t('statusChanged'); reload.focus();
        } else {
          const field = e.data && e.data.field;
          err.textContent = field === 'pin' ? t('wrongPin') : field === 'pin_locked' ? t('pinLocked')(e.data.minutes || 10) : e.message;
        }
      } finally {
        pin = ''; paint(); busy = false; cancel.disabled = false;
      }
    };
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
    const keypad = h('div', { class: 'keypad' }, keys.map(k => k ? h('button', {
      class: 'key', onclick: () => press(k), 'aria-label': k === '⌫' ? t('remove') : k
    }, k) : h('span', { class: 'key blank' })));
    const onKey = e => {
      if (/^[0-9]$/.test(e.key) || e.key === 'Backspace') {
        e.preventDefault(); if (!e.repeat) press(e.key === 'Backspace' ? '⌫' : e.key);
      }
    };
    const title = t(action === 'offer' ? 'signSend' : 'signAgree');
    const onNavigate = () => dialog.close();
    const dialog = h('dialog', { class: 'sheet signing-dialog', 'aria-label': title,
      onkeydown: onKey, oncancel: e => { if (busy) e.preventDefault(); },
      onclose: () => { window.removeEventListener('hashchange', onNavigate); dialog.remove(); resolve(result); }
    }, cancel, h('h2', {}, title), h('div', { class: 'signing-ref' }, c.ref),
    signingSummary(c), action === 'offer' ? feePreview(c) : null,
    h('div', {class:'signature-preview'}, signatureGraphic(strokes, t('signatureTitle'))), h('p', {}, t('signLine')), dots, err, keypad, reload);
    document.body.append(dialog);
    dialog.showModal();
    window.addEventListener('hashchange', onNavigate);
  });
}
function signCard(c) {
  const s = c.signatures;
  if (!s || !s.processor.at) return null;
  const row = (org, sig) => h('div', { class: 'vstep ' + (sig.at ? 'ok' : 'skip') }, h('span', { class: 'vmark', 'aria-hidden': 'true' }, sig.at ? '✓' : '…'),
    h('div', {}, h('b', {}, orgName(org)), sig.at && sig.strokes ? signatureGraphic(sig.strokes, t('signTitle')) : null, h('small', {}, sig.at ? t('signedBy')(sig.by, when(sig.at)) : t('notSigned'))));
  return h('div', { class: 'card' }, h('b', {}, t('signTitle')), row(c.processor, s.processor), row(c.coop, s.coop),
    h('small', { class: 'hint' }, `${t('signCode')}: ${s.code}`));
}
async function contractScreen(id) {
  try {
    const c = await api('GET', `/contracts/${id}`);
    if (location.hash.split('?')[0] === `#/contract/${id}`) showContract(c);
  } catch (e) {
    if (location.hash.split('?')[0] !== `#/contract/${id}`) return;
    if (e.status === 403 || e.status === 404) return go(fromRequests() ? requestsRoute : '#/contracts');
    throw e;
  }
}
function changeRequest(c) {
  const note = h('textarea', {class: 'in', rows: 3, maxlength: 900, 'aria-label': t('changeHint')});
  const status = h('p', {role: 'status'});
  const send = h('button', {class: 'btn primary', onclick: async () => {
    if (!note.value.trim()) { status.textContent = t('changeHint'); note.focus(); return; }
    send.disabled = true;
    try {
      await api('POST', `/contracts/${c.id}/request-change`, {body: note.value.trim(), lang: S.lang, review_version: c.review_version});
      editor.hidden = true;
      status.replaceChildren(t('sentChange'), h('a', {class: 'btn ghost', href: `#/chat/${c.processor.id}`}, t('msg_title')));
    } catch (err) {
      if (err.status === 409) {
        status.replaceChildren(t('statusChanged'), h('button', {class: 'btn ghost', onclick: render}, t('reviewLatest')));
      } else { status.textContent = err.message; send.disabled = false; }
    }
  }}, t('sendChange'));
  const editor = h('div', {}, h('label', {}, t('changeHint'), note), send);
  return h('details', {class: 'card change-request'}, h('summary', {}, t('askChange')), editor, status);
}

function historyCard(c) {
  const entries = c.history || [];
  const who = actor => actor && [actor.role && t(actor.role), orgName(actor), actor.name, actor.position].filter(Boolean).join(' · ');
  const origin = entries.find(entry => entry.initiated);
  let offered = false;
  return h('details', {class:'card change-request'}, h('summary', {}, t('historyTitle'),
    h('small', {class:'history-origin'}, t('startedBy') + ' · ' + (who(origin?.actor) || t('notRecorded')))),
    entries.map(entry => {
      const revised = entry.action === 'offer' && offered;
      if (entry.action === 'offer') offered = true;
      const action = revised ? 'revisedOffer' : entry.action === 'request' ? 'askChange' : 'ev_' + entry.action;
      return h('section', {}, h('b', {}, t(action)), h('small', {class:'hint'}, ' · ', when(entry.ts)),
        who(entry.actor) ? h('p', {}, who(entry.actor)) : null, entry.note ? h('p', {}, entry.note) : null,
        entry.terms ? h('details', {}, h('summary', {}, t('viewTerms')), sevenBoxes({...entry.terms, varieties:entry.terms.varieties.split(',')}, c.coop, c.processor)) : null);
    }));
}

function revisionSummary(c) {
  if (!c.revised) return null;
  const offers = (c.history || []).filter(e => e.action === 'offer');
  const before = offers.at(-2)?.terms, after = offers.at(-1)?.terms;
  const heading = h('h2', {}, t('compareOffer'));
  if (!before || !after) return h('section', {class:'card'}, heading, t('previousOfferMissing'));
  const percent = n => num(n, 2) + '%';
  const price = n => riel(n) + t('perKg');
  const fields = [
    ['floor_riel','floor',price], ['estimate_t','committed',n => num(n) + ' ' + t('tonnes')],
    ['pay_days','paymentDue',n => t('afterDelivery')(n)], ['share_pct','share',percent],
    ['varieties','variety',v => String(v).split(',').map(varName).join(', ')], ['season','season',String],
    ['deliver_from','dl_from',v => monthName(v.slice(5)) + ' ' + v.slice(0,4)],
    ['deliver_to','dl_to',v => monthName(v.slice(5)) + ' ' + v.slice(0,4)],
    ['moisture_max','moisture',percent], ['outturn_min','outturn',percent], ['foreign_max','foreign',percent],
    ['fail_discount_riel','discount',price], ['mediator','mediator',String]
  ];
  const changes = fields.filter(([key]) => (before[key] ?? '') !== (after[key] ?? '')).map(([key,label,format]) => {
    const show = v => v == null || v === '' ? '—' : format(v);
    return [h('dt', {}, t(label)), h('dd', {}, show(before[key]) + ' → ' + show(after[key]))];
  });
  return h('section', {class:'card revision-summary'}, heading, changes.length
    ? h('dl', {class:'buying-details'}, changes) : t('unchangedOffer'));
}

function showContract(c, openPin = false) {
  const id = c.id;
  const me = S.me.role, err = h('div', { class: 'err', role: 'alert' });
  const doit = (action, body) => async e => { e.target.disabled = true; try { await api('POST', `/contracts/${id}/${action}`, body || {}); render(); } catch (x) { err.textContent = x.status === 409 ? t('st_' + ((x.data && x.data.status) || c.status)) : x.message; e.target.disabled = false; } };
  let reviewing = false;
  const sign = async action => {
    if (reviewing) return;
    reviewing = true;
    const from = location.hash;
    err.textContent = '';
    try {
      let {strokes} = await api('GET', '/me/signature');
      if (location.hash !== from) return;
      if (!strokes) strokes = await signatureSheet();
      if (!strokes || location.hash !== from) return;
      const result = await pinSheet(c, action, strokes);
      if (!result || location.hash !== from) return;
      if (result === 'refresh') return render();
      showContract(result);
    } catch (e) { err.textContent = t('signatureLoadError'); }
    finally { reviewing = false; }
  };
  const acts = [];
  if (me === 'processor' && c.status === 'draft') acts.push(h('button', { class: 'btn primary', onclick: () => sign('offer') }, t('signSend')));
  if (me === 'processor' && ['draft', 'offered'].includes(c.status)) acts.push(h('button', { class: 'btn ghost', onclick: () => contractFlow(c) }, t('edit')), c.status === 'offered' ? h('div', { class: 'hint' }, t('editVoids')) : null);
  if (me === 'coop' && c.status === 'offered') {
    // Signing asks for the PIN; declining is final too, so it sits apart and asks once more.
    const box = h('div', { class: 'decline-box' });
    const closed = () => box.replaceChildren(h('button', { class: 'btn ghost decline-open', onclick: ask }, t('decline')));
    const ask = () => {
      const why = h('input', { class: 'in', placeholder: t('declineWhy'), 'aria-label': t('declineWhy') });
      box.replaceChildren(h('div', { class: 'card decline-card' }, h('b', {}, t('declineAsk')), h('p', { class: 'hint' }, t('declineFinal')), why,
        h('div', { class: 'btn-row' }, h('button', { class: 'btn ghost', onclick: closed }, t('cancel')), h('button', { class: 'btn danger', onclick: e => doit('decline', { reason: why.value })(e) }, t('declineYes')))));
      why.focus();
    };
    closed();
    acts.push(h('button', { class: 'btn primary', onclick: () => sign('sign') }, t('signAgree')), changeRequest(c), box);
  }
  acts.push(h('button', { class: 'btn ghost msg-btn', onclick: () => go(`#/chat/${me === 'coop' ? c.processor.id : c.coop.id}`) }, icon('chat'), t('msg_other')));
  // the printed contract comes in two separate versions, one Khmer and one English
  const printCopies = c.status === 'signed' ? h('div', { class: 'btn-row' }, ['km', 'en'].map(l => h('a', { class: 'btn ghost', href: `/print/contract.html?id=${c.id}&lang=${l}`, target: '_blank', rel: 'noopener', style: 'text-align:center;text-decoration:none' }, t(l === 'km' ? 'printKm' : 'printEn')))) : null;
  if (c.status === 'signed' && me === 'coop') acts.push(h('a', { class: 'btn ghost', href: `/print/bankpack.html?id=${c.id}&lang=${S.lang}`, target: '_blank', rel: 'noopener', style: 'text-align:center;text-decoration:none' }, t('printBank')));
  shell({ title: c.ref, back: fromRequests() ? requestsRoute : '#/contracts', tab: 'contracts', body: [
    h('div', { class: 'card contract-heading' }, h('h2', {}, contractStatus(c.status)),
      h('p', {}, orgName(me === 'coop' ? c.processor : c.coop)),
      c.status === 'signed' ? h('a', {class:'btn primary plan-link', href:`#/contract/${id}/plan`}, t('planTitle')) : null,
      c.status === 'signed' ? h('a', {class:'btn ghost plan-link', href:`#/contract/${id}/reviews`}, t('partnerReviews')) : null,
      printCopies,
      c.status === 'signed' && me === 'processor' ? h('a', {
        class: 'btn ghost fee-link', href: `#/contract/${c.id}/service-fee` }, t('feeTitle')) : null),
    h('div', { class: 'card' }, sevenBoxes(c, c.coop, c.processor), h('div', { class: 'note' }, t('digitalNote'))),
    signCard(c), revisionSummary(c), acts, err,
    c.status === 'signed' ? h('a', {class:'btn ghost plan-link', href:`/print/farms.html?id=${id}&lang=${S.lang}`,
      target:'_blank', rel:'noopener'}, t('memberFarms')) : null,
    historyCard(c)] });
  if (openPin && me === 'processor' && c.status === 'draft') sign('offer');
}

async function serviceFeeScreen(id) {
  const back = `#/contract/${id}`, here = back + '/service-fee';
  const path = `/contracts/${id}/demo-service-fee`;
  let fee;
  const backButton = () => h('button', { class: 'btn ghost', onclick: () => go(back) }, t('feeReturn'));
  try {
    fee = await api('GET', path);
  } catch (e) {
    if (location.hash !== here) return;
    const restricted = [403, 404, 409].includes(e.status);
    return shell({title: t('feeTitle'), back, tab: 'contracts', body: [
      h('p', {class: 'card', role: 'alert'}, t(restricted ? 'feeUnavailable' : 'feeReload')), backButton()]});
  }
  if (location.hash !== here) return;
  const money = cents => new Intl.NumberFormat(S.lang === 'en' ? 'en-US' : 'km-KH', {
    style: 'currency', currency: fee.currency, currencyDisplay: 'code'
  }).format(cents / 100);
  const details = (title, rows) => h('section', { class: 'card fee-card' },
    h('h2', {}, title), h('p', {class: 'fee-demo-note'}, t('feeNotice')),
    h('p', {}, t('feeRule')),
    h('div', {class: 'fee-total'}, h('span', {}, t('feeTotal')), h('strong', {}, money(fee.amount_cents)),
      h('small', {}, t('feeBasis')(num(fee.tonnes, 3), money(fee.rate_cents)))),
    h('dl', {}, [[t('feePayer'), orgName(fee.payer)], [t('feePayee'), fee.payee], [t('feeContract'), fee.contract_ref], ...rows]
      .map(([label, value]) => [h('dt', {}, label), h('dd', {}, value)])));
  function receipt() {
    shell({title: t('feeReceipt'), back, tab: 'contracts', body: [
      details(t('feeReceipt'), [[t('feeReceiptRef'), fee.receipt_ref], [t('feeWhen'), when(fee.simulated_at)]]), backButton()]});
  }
  function invoice(message) {
    shell({title: t('feeTitle'), back, tab: 'contracts', body: [
      details(t('feeInvoice'), []),
      message ? h('p', {class: 'note', role: 'status'}, message) : null,
      fee.amount_cents > 0 ? h('button', {class: 'btn primary', onclick: checkout}, t('feeContinue')) : null,
      backButton()]});
  }
  function checkout() {
    const error = h('div', {class: 'err', role: 'alert'});
    const cancel = h('button', {class: 'btn ghost', onclick: () => invoice(t('feeCancelled'))}, t('cancel'));
    const decline = h('button', {class: 'btn ghost', onclick: () => invoice(t('feeFailed'))}, t('feeFail'));
    const approve = h('button', {class: 'btn primary', onclick: async () => {
      if (approve.disabled) return;
      for (const btn of [approve, cancel, decline]) btn.disabled = true;
      try {
        fee = await api('POST', path + '/simulate', {});
        if (location.hash === here) receipt();
      } catch (e) {
        if (location.hash !== here) return;
        error.textContent = t('feeReload');
        for (const btn of [approve, cancel, decline]) btn.disabled = false;
      }
    }}, t('feeApprove'));
    shell({title: t('feeTitle'), back: here, tab: 'contracts', body: [
      details(t('feeCheckout'), []), approve, decline, cancel, error]});
  }
  if (fee.receipt_ref) receipt();
  else invoice();
}

async function contractFlow(existing, preparation = null) {
  const here = location.hash;
  // Like a bank transfer: who → what → how much → price → when paid → quality (standard unless changed).
  const edit = !!existing;
  const init = existing
    ? { ...existing, tonnes: existing.estimate_t, quality: isStdQ(existing) ? 'std' : 'custom' }
    : { varieties: ['M23'], ...STD_Q, pay_days: 3, mediator: '', floor_riel: 6000, quality: 'std', season: S.home.season };   // the next harvest, from the server
  let coops = [];
  const preset = preparation?.coop_id || (!edit && Number(new URLSearchParams(here.split('?')[1] || '').get('coop'))) || null;
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const source = params.get('list');
  const requestId = preparation?.request_id || (!edit && Number(params.get('request'))) || null;
  let draftKey = preparation?.draft_key;
  let draftVersion = preparation?.version || 0;
  const back = edit ? `#/contract/${existing.id}` : source ? '#/contract/new?list=' + encodeURIComponent(source) : preset ? `#/coop/${preset}` : '#/contracts';
  const coopOf = v => coops.find(x => x.org.id === (v.coop_id || (existing && existing.coop_id)));
  const supplyT = v => { const k = coopOf(v); return k ? k.totals.expected_kg / 1000 : 0; };
  const custom = v => v.quality === 'custom';
  const go2 = () => flow({
    title: () => t('makeContract'), back,
    initial: init, resume:preparation?.progress,
    pause:edit ? null : async progress => {
      if (!draftKey) draftKey = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
      const saved = await api('PUT', '/preparations/' + draftKey, {version:draftVersion, coop_id:progress.values.coop_id, request_id:requestId, progress});
      draftVersion = saved.version;
      if (location.hash === here) go('#/contracts?status=draft');
    },
    steps: [
      { key: 'template', type: 'choice', when: () => !edit, label: () => t('pickTemplate'),
        hint: () => t('templateHint'), options: () => [[3, t('tplStandard')], [0, t('tplDelivery')], [7, t('tplWeekly')]],
        choose: (v, days) => { v.pay_days = days; } },
      { key: 'coop_id', type: 'choice', label: () => t('pickCoop'), when: () => !edit && !preset,
        options: () => coops.filter(k => k.totals.expected_kg > 0).map(k => [k.org.id, `${orgName(k.org)} · ${num(k.totals.expected_kg / 1000)} ${t('tonnes')}`]) },
      { key: 'varieties', type: 'multi', label: () => t('pickVarieties'), options: () => VARS.map(v => [v, varName(v)]) },
      { key: 'tonnes', type: 'number', min: 0.1, max: v => Math.round(supplyT(v) * 10) / 10, label: () => t('askTonnes'), hint: v => t('tonnesHint')(num(supplyT(v))),
        suggest: v => (supplyT(v) ? { value: Math.round(supplyT(v) * 7) / 10, label: `${num(supplyT(v) * 0.7)} ${t('tonnes')} (70%)` } : null) },
      { key: 'floor_riel', type: 'number', min: 1000, max: 50000, label: () => t('askFloor'), live: n => usd(n) },
      { key: 'pay_days', type: 'choice', label: () => t('payDays'), options: () => [0, 1, 3, 7, 14].map(d => [d, d ? t('days')(d) : t('afterDelivery')(0)]) },
      { key: 'deliver', type: 'custom', label: () => t('askDeliver'),
        hint: v => { const k = coopOf(v), r = k && harvestRange(k.org); return r ? t('dl_hint')(r) : t('dl_hintNone'); },
        render: v => {
          const y = Number(String(v.season).slice(0, 4));
          if (!v.deliver_from) { const k = coopOf(v), a = k && k.org.harvest_from, b = k && k.org.harvest_to;
            Object.assign(v, a && b ? { deliver_from: `${a > b ? y - 1 : y}-${String(a).padStart(2, '0')}`, deliver_to: `${y}-${String(b).padStart(2, '0')}` } : { deliver_from: `${y}-03`, deliver_to: `${y}-05` }); }
          const opts = [y-1,y].flatMap(year => MONTHS.en.map((_, i) => [`${year}-${String(i+1).padStart(2,'0')}`, `${monthName(i+1)} ${year}`]));
          return h('div', { class: 'dl-pick' }, h('label', { class: 'f' }, t('dl_from')), selectOptions(v.deliver_from, opts, t('dl_from')), h('label', { class: 'f' }, t('dl_to')), selectOptions(v.deliver_to, opts, t('dl_to')));
        },
        read: (node, v) => { const [a, b] = [...node.querySelectorAll('select')].map(s => s.value); if (a > b) return t('dl_bad');
          const span = (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5)); if (span > 5) return t('dl_long');
          Object.assign(v, { deliver_from: a, deliver_to: b }); return true; } },
      { key: 'quality', type: 'choice', label: () => t('askQuality'), hint: () => t('c_qfine')(STD_Q.moisture_max, STD_Q.outturn_min, STD_Q.foreign_max),
        options: () => [['std', t('qStd')], ['custom', t('qCustom')]] },
      { key: 'moisture_max', type: 'number', min: 5, max: 20, label: () => t('moisture'), when: custom },
      { key: 'outturn_min', type: 'number', min: 15, max: 40, label: () => t('outturn'), when: custom, hint: () => 'M23 28–33% · H09 28–32% · M10 29–34% · IM4 27–32%' },
      { key: 'foreign_max', type: 'number', min: 0, max: 10, label: () => t('foreign'), when: custom },
      { key: 'fail_discount_riel', type: 'number', min: 0, max: 10000, label: () => t('discount'), when: custom },
      { key: 'mediator', type: 'text', optional: true, label: () => t('mediator'), when: custom },
    ],
    reviewView: v => {
      const k = coopOf(v);
      const preview = { ...pick(v), varieties: v.varieties, estimate_t: Number(v.tonnes) };
      return h('div', { class: 'card' }, sevenBoxes(preview, k ? k.org : existing.coop, S.home.org), feePreview(preview), h('div', { class: 'note' }, t('digitalNote')));
    },
    submit: edit
      ? [[t('save'), v => api('PUT', `/contracts/${existing.id}`, pick(v))]]
      : [[t('signSend'), async v => {
        const from = location.hash;
        const c = await api('POST', '/contracts', {...pick(v), ...(requestId ? {request_id:requestId} : {}),
          ...(draftVersion ? {draft_key:draftKey, draft_version:draftVersion} : {})});
        if (location.hash !== from) return null;
        // The draft exists even if the user cancels the PIN. Keep them on that draft.
        history.pushState(null, '', `#/contract/${c.id}`);
        showContract(c, true);
        return null;
      }]],
    receipt: c => ({ ref: c.ref, text: `${orgName(c.coop)} · ${num(c.estimate_t)} ${t('tonnes')} · ${t('st_' + c.status)}`, next: `#/contract/${c.id}` }),
  });
  const pick = v => ({ coop_id: v.coop_id, varieties: v.varieties, tonnes: v.tonnes, floor_riel: v.floor_riel, pay_days: v.pay_days, season: v.season, deliver_from: v.deliver_from, deliver_to: v.deliver_to,
    ...(custom(v) ? { moisture_max: v.moisture_max, outturn_min: v.outturn_min, foreign_max: v.foreign_max, fail_discount_riel: v.fail_discount_riel, mediator: v.mediator } : { ...STD_Q, mediator: '' }) });
  const [list, request] = await Promise.all([api('GET', '/coops'), requestId ? api('GET', '/contract-requests/' + requestId) : null]);
  if (location.hash !== here) return;
  coops = list;
  if (request && request.coop_id !== preset) throw new Error(t('contractRequestError'));
  if (request?.contract_id) return go('#/contract/' + request.contract_id);
  if (!preparation && request?.draft_key) return go('#/preparation/' + request.draft_key);
  if (preset && !coops.some(k => k.org.id === preset && k.totals.expected_kg > 0)) return go('#/coop/' + preset);
  if (request?.proposal) {
    const p = request.proposal;
    Object.assign(init, {varieties:p.variety ? [p.variety] : [], tonnes:p.proposed_tonnes, floor_riel:p.price_riel});
    if (p.buy_month) Object.assign(init, {season:p.buy_month.slice(0,4), deliver_from:p.buy_from || p.buy_month, deliver_to:p.buy_month});
  }
  if (preparation) Object.assign(init, preparation.progress.values);
  if (preset) init.coop_id = preset;
  go2();
}

const supplyNote = tot => tot.source === 'maff' ? h('div', { class: 'note' }, t('maffSource'))
  : tot.source === 'mixed' ? h('div', { class: 'note' }, t('mixedSource')(tot.entered, num(tot.rest_kg / 1000))) : h('div', {class: 'note'}, t('memberSource'));
function coopCardView(k, forProcessor) {
  return [
    h('div', { class: 'card' },
      h('div', { style: 'display:flex;justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap' }, h('b', { style: 'font-size:18px' }, orgName(k.org)), mafBadge(k.registry, k.verify && k.verify.claimed)),
      h('div', { class: 'hint' }, ['commune', 'district', 'province'].map(key => (S.lang === 'en' && k.place[key + '_en']) || k.place[key]).filter(Boolean).join(', ') || t('locationUnknown')),
      h('a', {class:'review-link', href:`#/reviews/${k.org.id}`}, t('partnerReviews')),
      harvestRange(k.org) ? h('div', { class: 'harvest-line' }, '🌱 ', t('hv_usual')(harvestRange(k.org))) : h('div', {class: 'hint'}, t('harvestUnknown')),
      k.registry && k.totals.source !== 'maff' ? h('div', { class: 'hint' }, `${t('mafMembers')}: ${k.registry.members_total ?? '—'} · ${t('mafCashew')}: ${k.registry.cashew_ha ?? 0} ha / ${k.registry.cashew_t ?? 0} t`) : null,
      h('h3', {}, t('supplyTitle')),
      h('div', { class: 'stats' }, h('div', {}, h('b', {}, k.totals.members), h('small', {}, t('members'))), h('div', {}, h('b', {}, num(k.totals.ha)), h('small', {}, 'ha')),
        h('div', {}, h('b', {}, num(k.totals.expected_kg / 1000)), h('small', {}, t('tonnes')))),
      supplyNote(k.totals)),
    h('div', { class: 'card' }, h('b', {}, t('varietySource')), k.by_variety.length ? byVariety(k.by_variety) : h('p', {class: 'hint'}, t('noVarieties'))),
    forProcessor ? photoGallery(k.photos || []) : null,
    verifyCard(k.verify),
    forProcessor ? h('div', { class: 'card' }, h('b', {}, t('processorRecord')), h('div', { class: 'hint' }, t('noDeliveries'))) : null,
  ];
}
// Find co-ops: the processor's search. Filters stay while you open a co-op and come back.
const FIND_DEFAULTS = { pv: '', variety: '', min_t: 0, month: 0, saved: false, checked: false, new: false };
// The 2-step check and the warning count, as badges on each row of the processor's co-op list.
const browseFilters = {...FIND_DEFAULTS};
const partnerFilters = {...FIND_DEFAULTS};
const searchText = {browse:'', partner:''};
let findRequest = 0;
const STEP1 = { yes: ['b-ok', 'st1_yes'], claimed: ['b-skip', 'st1_claimed'], no: ['b-skip', 'st1_no'] };
const STEP2 = { ok: ['b-ok', 'st2_ok'], over: ['b-warn', 'st2_over'], na: ['b-skip', 'st2_na'] };
function checkBadges(r) {
  const s = r.steps || { step1: 'no', step2: 'na' };
  const badge = ([cls, key]) => h('span', { class: 'badge ' + cls }, { 'b-ok': '✓ ', 'b-warn': '! ', 'b-skip': '' }[cls], t(key));
  return h('span', { class: 'badges' }, badge(STEP1[s.step1]), badge(STEP2[s.step2]),
    r.photos ? h('span', { class: 'badge b-photo' }, t('ph_count')(r.photos)) : null);
}
function discoverySelect(draft, key, label, options) {
  const select = selectOptions(draft[key], options, label);
  select.addEventListener('change', () => {
    draft[key] = typeof draft[key] === 'number' ? Number(select.value) : select.value;
  });
  return h('label', {class:'find-field'}, label, select);
}
function provinceOptions() {
  return [['', t('allProvinces')], ...S.geo.provinces.map(p => [p.code, orgName(p)])
    .sort((a,b) => a[1].localeCompare(b[1]))];
}
async function coopsScreen(picking = false) {
  const here = location.hash;
  const scope = new URLSearchParams(here.split('?')[1]).get('list') || 'all';
  const FIND = picking ? partnerFilters : browseFilters;
  const mode = picking ? 'partner' : 'browse';
  const request = ++findRequest;
  const qs = new URLSearchParams();
  if (FIND.saved || (picking && scope === 'saved')) qs.set('saved', '1');
  if (FIND.month) qs.set('month', FIND.month);
  if (FIND.pv) qs.set('pv', FIND.pv);
  if (FIND.variety) qs.set('variety', FIND.variety);
  if (FIND.min_t) qs.set('min_t', FIND.min_t);
  if (FIND.checked) qs.set('checked', '1');
  if (FIND.new) qs.set('new', '1');
  const d = await api('GET', '/find?' + qs);
  if (request !== findRequest || location.hash !== here) return;
  const nm = x => S.lang === 'en' ? x.name_en : x.name_kh;
  const draft = {...FIND};
  const select = (key, label, options) => discoverySelect(draft, key, label, options);
  const check = (key, label) => h('label', {class: 'find-check'},
    h('input', {type: 'checkbox', checked: FIND[key], onchange: e => { draft[key] = e.target.checked; }}), t(label));
  const active = Object.values(FIND).filter(Boolean).length;
  const filters = h('details', {class: 'find-options'}, h('summary', {}, t('findFilters'), active ? ` (${active})` : ''),
    h('div', {class: 'find-fields'},
      select('pv', t('province'), provinceOptions()),
      select('month', t('harvestMonth'), [[0,t('any')], ...Array.from({length:12}, (_,i) => [i+1,monthName(i+1)])]),
      select('variety', t('variety'), [['',t('all')], ...VARS.map(v => [v,varName(v)])]),
      select('min_t', t('atLeast'), [[0,t('any')], ...[10,50,100].map(n => [n,`${n}+ ${t('tonnes')}`])])),
    check('checked','onlyChecked'), picking ? null : check('new','onlyNew'), picking ? null : check('saved','savedCoops'),
    h('button', {class:'btn primary', onclick: () => { Object.assign(FIND,draft); go(here); }}, t('showCoops')));
  const row = r => {
    const where = (S.lang === 'en' ? [r.place.district_en, r.place.province_en] : [r.place.district, r.place.province]).filter(Boolean).join(', ');
    return h('button', { class: 'item', onclick: () => go(picking && r.tonnes > 0 ? `#/contract/new?coop=${r.org.id}&list=${scope}` : `#/coop/${r.org.id}`) },
      h('span', { class: 'ic' }, icon('leaf')),
      h('span', { class: 'mid' }, h('b', {}, orgName(r.org)),
        h('small', {}, where || '—', r.varieties.length ? ` · ${r.varieties.map(varName).join(', ')}` : ` · ${t('noVarieties')}`),
        harvestRange(r.org) ? h('small', {}, '🌱 ', t('hv_usual')(harvestRange(r.org))) : null,
        r.review_count ? h('small', {}, reviewScore(r.review_average, r.review_count)) : null,
        checkBadges(r)),
      h('span', { class: 'end' }, h('b', {}, `${num(r.tonnes)} ${t('tonnes')}`),
        r.new ? h('span', { class: 'new-pill' }, t('newToYou')) : h('small', {}, t('workedWith'))));
  };
  const pvName = FIND.pv && S.geo.provinces.find(x => x.code === FIND.pv);
  const list = h('div', {class:'list find-list'});
  const count = h('span', {'aria-live':'polite'});
  const search = h('input', {class:'in', type:'search', value:searchText[mode], placeholder:t('findByName'), 'aria-label':t('findByName'),
    oninput: e => { searchText[mode] = e.target.value; paint(); }});
  const clear = h('button', {class:'find-clear', onclick: () => {
    Object.assign(FIND,FIND_DEFAULTS); searchText[mode] = ''; go(here);
  }}, t('clearSearch'));
  function paint() {
    const query = searchText[mode].trim().toLocaleLowerCase();
    const matches = d.results.filter(r => (!picking || scope !== 'known' || !r.new) && [r.org.name_kh,r.org.name_en,...Object.values(r.place)]
      .some(value => String(value || '').toLocaleLowerCase().includes(query)));
    clear.hidden = !active && !searchText[mode];
    count.textContent = t('found')(matches.length);
    list.replaceChildren(...(matches.length ? matches.map(row) : [h('div', {class:'empty'}, t(picking && !query && !active && scope !== 'all' ? 'partnerEmpty' : 'findEmpty'))]));
  }
  paint();
  const sources = [['all','findCoops'], ['known','contractPartners'], ['saved','savedCoops']];
  shell({ title: t(picking ? 'pickCoop' : 'findCoops'), back: picking ? '#/contracts' : null, tab: picking ? 'contracts' : 'coops', body: [
    picking ? h('div', {class:'card fchips'}, sources.map(([value,label]) => h('button', {
      class:'fchip' + (scope === value ? ' on' : ''), 'aria-pressed':String(scope === value),
      onclick: () => go(value === 'all' ? '#/contract/new' : '#/contract/new?list=' + value)
    }, t(label)))) : null,
    h('div', {class:'card find-tools', 'data-guide':'search'},search,filters),
    h('div', {class:'section-h'}, count, clear),
    FIND.variety ? h('small', {}, t('tonnesOf')(FIND.variety)) : null, list,
    h('details', {class:'check-legend'}, h('summary', {}, t('legendTitle')), h('p', {}, t('legendLine'))),
    d.unlisted ? h('div', { class: 'note' }, t('unlistedNote')(d.unlisted)) : null,
    d.not_on_app ? h('div', { class: 'note' }, t('notOnApp')(d.not_on_app, pvName ? nm(pvName) : '')) : null] });
}
async function coopScreen(id) {
  const fromMe = new URLSearchParams(location.hash.split('?')[1]).get('from') === 'me';
  const k = await api('GET', `/coops/${id}`);
  const err = h('p', {class: 'err', role: 'alert'});
  const save = h('button', {class: 'btn ghost', onclick: async () => {
    save.disabled = true;
    try {
      const result = await api(k.saved ? 'DELETE' : 'PUT', `/coops/${id}/saved`);
      k.saved = result.saved;
      save.textContent = t(k.saved ? 'unsaveCoop' : 'saveCoop'); err.textContent = '';
    } catch (e) { err.textContent = e.message; }
    finally { save.disabled = false; }
  }}, t(k.saved ? 'unsaveCoop' : 'saveCoop'));
  const message = h('button', {class:'btn primary msg-btn', onclick:() => go(`#/chat/${k.org.id}`)}, icon('chat'), t('msg_coop'));
  shell({ title: orgName(k.org), back: fromMe ? '#/me' : '#/coops', tab: fromMe ? 'me' : 'coops', body: [
    h('div', {class:'btn-row coop-actions'}, save, message), err, ...coopCardView(k, true),
    k.contracts.length ? h('div', { class: 'list' }, k.contracts.map(c => contractItem({ ...c, varieties: c.varieties.split(','), coop: k.org }))) : null,
    k.totals.expected_kg > 0 ? h('button', { class: 'btn primary', onclick: () => go(`#/contract/new?coop=${k.org.id}`) }, t('makeContract')) : h('div', { class: 'note' }, t('noMembers'))] });
}

function buyingTerms(request) {
  let period = t('monthsUnset');
  if (request?.buy_month) {
    const end = request.buy_month;
    period = request.buy_from && request.buy_from !== end
      ? window2(request.buy_from, end)
      : monthName(end.slice(5)) + ' ' + end.slice(0, 4);
  }
  const stat = (label, value) => h('div', {}, h('b', {}, value), h('small', {}, label));
  return [
    h('div', {class:'stats buying-stats'},
      stat(t('buyQuantity'), request ? num(request.tonnes, 3) + ' ' + t('tonnes') : '—'),
      stat(t('buyPrice'), request?.price_riel ? riel(request.price_riel) + t('perKg') : request ? t('priceToDiscuss') : '—')),
    h('dl', {class:'buying-details'},
      h('dt', {}, t('variety')), h('dd', {}, request ? (request.variety ? varName(request.variety) : t('anyVariety')) : '—'),
      h('dt', {}, t('buyPeriod')), h('dd', {}, period)),
    request?.notes ? h('p', {class:'buy-notes'}, request.notes) : null];
}

// Me page row for a processor's buying request; the request itself is edited on #/buying-request.
function buyingRow(request) {
  const state = request?.visible ? 'live' : request?.published ? 'expired' : 'off';
  return h('button', {class:'item big-item', 'data-guide':'buyRequest', onclick:() => go('#/buying-request')},
    h('span', {class:'ic'}, icon('leaf')), h('span', {class:'mid'}, h('b', {}, t('buyRequest'))),
    h('span', {class:'end'}, h('span', {class:'row-state ' + state}, t({live:'reqLiveShort', expired:'reqExpiredShort', off:'reqOffShort'}[state]))),
    h('span', {'aria-hidden':'true'}, '›'));
}

async function buyingRequestScreen() {
  const here = location.hash;
  let current = await api('GET', '/buying-request');
  if (location.hash !== here) return;
  const variety = selectOptions(current?.variety || '', [['', t('anyVariety')], ...VARS.map(v => [v, varName(v)])], t('variety'));
  const tonnes = h('input', {class:'in', type:'number', min:'0.001', max:'1000000', step:'0.001', inputmode:'decimal', required:true, value:current?.tonnes ?? ''});
  const price = h('input', {class:'in', type:'number', min:'1', max:'999999999999999', step:'1', inputmode:'numeric', value:current?.price_riel ?? ''});
  const start = h('input', {class:'in', type:'month', value:current?.buy_from || current?.buy_month || ''});
  const end = h('input', {class:'in', type:'month', value:current?.buy_from && current.buy_from !== current.buy_month ? current.buy_month : ''});
  const notes = h('textarea', {class:'in', rows:2, maxlength:500}, current?.notes || '');
  const status = h('p', {class:'hint', role:'status'});
  const error = h('p', {class:'err', role:'alert'});
  const publish = h('button', {class:'btn primary', type:'submit'});
  const withdraw = h('button', {class:'btn ghost', type:'button', onclick:() => save(false)}, t('withdrawRequest'));
  function paint() {
    status.textContent = t(current?.visible ? 'requestLive' : current?.published ? 'requestExpired' : 'requestPrivate');
    publish.textContent = t(current?.visible ? 'updateRequest' : 'publishRequest');
    withdraw.hidden = !current?.visible;
  }
  async function save(publishing) {
    if (publish.disabled) return;
    error.textContent = '';
    if (publishing && end.value && (!start.value || start.value > end.value)) {
      error.textContent = t('buyPeriodError');
      return;
    }
    publish.disabled = withdraw.disabled = true;
    try {
      current = publishing
        ? await api('PUT', '/buying-request/terms', {variety:variety.value, tonnes:tonnes.value, price_riel:price.value || null,
          buy_from:start.value, buy_month:end.value || start.value, notes:notes.value})
        : await api('DELETE', '/buying-request');
      paint();
      if (publishing) status.textContent = t('requestSaved');
    } catch (e) {
      const messages = {buy_month:'buyMonthError', buy_from:'buyPeriodError', price_riel:'buyPriceError'};
      error.textContent = t(e.status === 404 ? 'profileServerOld' : messages[e.data?.field] || 'requestSaveError');
    } finally { publish.disabled = withdraw.disabled = false; }
  }
  paint();
  shell({title:t('buyRequest'), back:'#/me', tab:'me', body:[
    h('form', {class:'card buy-form', onsubmit:e => { e.preventDefault(); save(true); }}, status,
      h('label', {class:'f'}, t('variety'), variety), h('label', {class:'f'}, t('wantedTonnes'), tonnes),
      h('label', {class:'f'}, t('buyPriceField'), price),
      h('fieldset', {class:'buying-period'}, h('legend', {}, t('buyPeriodOptional')),
        h('label', {class:'f'}, t('buyStart'), start), h('label', {class:'f'}, t('buyEnd'), end)),
      h('label', {class:'f'}, t('buyNotes'), notes),
      error, publish, withdraw)]});
}

const BUYER_DEFAULTS = {pv:'', variety:'', month:'', min_t:0, min_price:0};
let buyerSearch = {};
async function buyersScreen() {
  const here = location.hash;
  const requests = await api('GET', '/buyers');
  if (location.hash !== here) return;
  if (buyerSearch.user !== S.me.id || !buyerSearch.filters) {
    buyerSearch = {user:S.me.id, query:'', filters:{...BUYER_DEFAULTS}};
  }
  const current = buyerSearch.filters;
  const draft = {...current};
  const field = (label, input) => h('label', {class:'find-field'}, t(label), input);
  const minimumPrice = h('input', {class:'in', type:'number', inputmode:'numeric', min:0, step:1,
    value:current.min_price || '', placeholder:t('any')});
  const month = h('input', {class:'in', type:'month', value:current.month});
  const active = Object.values(current).filter(Boolean).length;
  const filters = h('details', {class:'find-options'},
    h('summary', {}, t('findFilters'), active ? ` (${active})` : ''),
    h('form', {onsubmit:e => {
      e.preventDefault();
      buyerSearch.filters = {...draft, min_price:Number(minimumPrice.value), month:month.value};
      go(here);
    }}, h('div', {class:'find-fields'},
      discoverySelect(draft,'pv',t('sp_where'),provinceOptions()),
      field('wantedIn',month),
      discoverySelect(draft,'variety',t('variety'),[['',t('all')], ...VARS.map(v => [v,varName(v)])]),
      discoverySelect(draft,'min_t',t('buyerMinTonnes'),[[0,t('any')], ...[10,20,50,100].map(n => [n,`${n}+ ${t('tonnes')}`])]),
      field('buyerMinPrice',minimumPrice)), h('button', {class:'btn primary', type:'submit'}, t('showBuyers'))));
  const search = h('input', {class:'in', type:'search', value:buyerSearch.query, placeholder:t('buyerSearch'), 'aria-label':t('buyerSearch'),
    oninput:e => { buyerSearch.query = e.target.value; paint(); }});
  const clear = h('button', {class:'find-clear', onclick:() => {
    buyerSearch.query = ''; buyerSearch.filters = {...BUYER_DEFAULTS}; go(here);
  }}, t('clearSearch'));
  const count = h('span', {'aria-live':'polite'});
  const list = h('div', {'data-guide':'buyers'});
  const provinces = new Map(S.geo.provinces.map(p => [p.code, p]));
  function paint() {
    const query = buyerSearch.query.trim().toLocaleLowerCase();
    const matches = requests.filter(r => {
      const p = provinces.get(r.pv_code);
      const start = r.buy_from || r.buy_month;
      return (!current.pv || current.pv === r.pv_code)
        && (!current.variety || !r.variety || r.variety === current.variety)
        && (!current.min_price || (r.price_riel != null && r.price_riel >= current.min_price))
        && r.tonnes >= current.min_t
        && (!current.month || (start && start <= current.month && current.month <= r.buy_month))
        && [r.name_kh,r.name_en,p?.name_kh,p?.name_en].some(s => (s || '').toLocaleLowerCase().includes(query));
    });
    count.textContent = t('buyerCount')(matches.length);
    clear.hidden = !active && !buyerSearch.query;
    list.replaceChildren(...matches.map(r => {
      const province = orgName(provinces.get(r.pv_code));
      const error = h('small', {role:'alert', class:'hint'});
      const quantity = h('input', {class:'in', type:'text', inputmode:'decimal', autocomplete:'off'});
      const editor = h('form', {class:'proposal-editor', hidden:true, onsubmit:async event => {
        event.preventDefault();
        if (send.disabled) return;
        const amount = Number(quantity.value.trim().replace(/[០-៩]/g, d => '០១២៣៤៥៦៧៨៩'.indexOf(d)));
        if (!(amount > 0 && amount <= r.tonnes)) {
          error.textContent = t('proposalLimit')(num(r.tonnes,3)); quantity.focus(); return;
        }
        send.disabled = true;
        try {
          const listing = Object.fromEntries(['variety','tonnes','price_riel','buy_from','buy_month','notes'].map(k => [k,r[k]]));
          await api('POST', '/buyers/' + r.processor_id + '/propose', {lang:S.lang, proposed_tonnes:amount, listing});
          if (location.hash !== here) return;
          go('#/chat/' + r.processor_id + '?from=buyers');
        } catch (e) {
          if (e.status === 409) error.replaceChildren(t(e.data?.status === 'closed' ? 'requestClosed' : 'listingChanged'),
            h('button', {type:'button', class:'btn ghost', onclick:() => go(here)}, t('refreshListing')));
          else error.textContent = t('contractRequestError');
        } finally { send.disabled = false; }
      }}, h('label', {class:'find-field'}, t('supplyAmount'), quantity));
      const send = h('button', {class:'btn primary', type:'submit'}, t('sendProposal'));
      const request = h('button', {class:'btn primary', onclick:() => { editor.hidden = false; request.hidden = true; quantity.focus(); }}, t('requestContract'));
      editor.append(h('div', {class:'btn-row'}, h('button', {class:'btn ghost', type:'button', onclick:() => {
        editor.hidden = true; request.hidden = false; error.textContent = ''; request.focus();
      }}, t('cancel')), send));
      return h('article', {class:'card buyer-card'}, h('h2', {}, orgName(r)),
        province ? h('small', {class:'hint'}, t('sp_where') + ' · ' + province) : null,
        h('a', {class:'review-link', href:`#/reviews/${r.processor_id}`},
          r.review_count ? reviewScore(r.review_average, r.review_count) : t('partnerReviews')),
        buyingTerms(r),
        h('div', {class:'btn-row'}, h('button', {class:'btn ghost', onclick:() => go('#/chat/' + r.processor_id + '?from=buyers')}, t('contactBuyer')), request), editor, error);
    }));
    if (!matches.length) list.append(h('p', {class:'card', role:'status'}, t(requests.length ? 'noBuyerMatches' : 'noBuyers')));
  }
  paint();
  shell({title:t('buyers'), tab:'buyers', body:[
    requests.length ? h('div', {class:'card find-tools'}, search, filters) : null,
    requests.length ? h('div', {class:'section-h'}, count, clear) : null, list]});
}

async function membersScreen() {
  const d = await api('GET', '/members');
  shell({ title: t('members'), back: '#/me', tab: 'me', body: [
    h('button', { 'data-guide':'member', class: 'btn primary', style: 'margin:0 0 14px', onclick: () => go('#/member/new') }, '+ ', t('addMember')),
    h('div', { class: 'card' }, h('div', { class: 'stats', style: 'margin-top:0' }, h('div', {}, h('b', {}, d.totals.members), h('small', {}, t('members'))), h('div', {}, h('b', {}, num(d.totals.ha)), h('small', {}, 'ha')),
      h('div', {}, h('b', {}, num(d.totals.expected_kg / 1000)), h('small', {}, t('tonnes')))), d.by_variety.length ? byVariety(d.by_variety) : null,
      supplyNote(d.totals)),
    h('div', { class: 'list' }, d.members.length ? d.members.map(m => h('button', { class: 'item', onclick: () => go(`#/member/${m.id}`) },
      h('span', { class: 'ic' }, m.name.slice(0, 1)), h('span', { class: 'mid' }, h('b', {}, m.name), h('small', {}, `${varName(m.variety)} · ${communeName(m.cm_code)}${m.owes_at_harvest ? ' · ⚠' : ''}`)),
      h('span', { class: 'end' }, `${num(m.expected_kg || 0, 0)} kg`, h('small', {}, `${num(m.ha)} ha`)))) : h('div', { class: 'empty' }, t('noMembers')))] });
}

async function memberFlow(id) {
  const d = await api('GET', '/members');
  const existing = id ? d.members.find(m => String(m.id) === String(id)) : null;
  if (id && !existing) return go('#/members');
  const org = d.org;
  const init = existing ? { ...existing, owes_at_harvest: existing.owes_at_harvest ? 1 : 0 } : { pv_code: org.pv_code, ds_code: org.ds_code, cm_code: org.cm_code, owes_at_harvest: undefined };
  const bench = v => S.varieties[v.variety] ? S.varieties[v.variety].yield_t_ha : null;
  flow({
    title: () => (existing ? t('edit') : t('addMember')), back: '#/members', initial: init,
    steps: [
      { key: 'name', type: 'text', label: () => t('name') },
      { key: 'village', type: 'text', label: () => t('village'), optional: true },
      { key: 'loc', type: 'custom', label: () => t('location'), render: communePicker, read: readCommune },
      { key: 'variety', type: 'choice', label: () => t('variety'), options: () => VARS.map(v => [v, varName(v)]) },
      { key: 'ha', type: 'number', min: 0, max: 1000, label: () => t('ha') },
      { key: 'tree_age', type: 'number', min: 0, max: 80, label: () => t('treeAge'), optional: true },
      { key: 'expected_kg', type: 'number', min: 0, max: 10000000, label: () => t('expectedKg'), optional: true,
        suggest: v => (bench(v) && v.ha ? { value: Math.round(v.ha * bench(v) * 1000), label: `${num(v.ha * bench(v) * 1000, 0)} kg (${v.variety} ${bench(v)} t/ha)` } : null) },
      { key: 'owes_at_harvest', type: 'choice', label: () => t('owes'), options: () => [[1, t('yes')], [0, t('no')]] },
    ],
    reviewView: v => h('div', { class: 'card review' }, h('dl', {},
      [[t('name'), v.name], [t('village'), v.village || '—'], [t('commune'), communeName(v.cm_code)], [t('variety'), varName(v.variety)], [t('ha'), num(v.ha)],
       [t('treeAge'), v.tree_age ?? '—'], [t('expectedKg'), v.expected_kg != null ? `${num(v.expected_kg, 0)} kg` : '—'], [t('owes'), v.owes_at_harvest ? t('yes') : t('no')]]
        .map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]))),
    submit: [[t('confirm'), v => {
      const body = { name: v.name, village: v.village, pv_code: v.pv_code, ds_code: v.ds_code, cm_code: v.cm_code, variety: v.variety, ha: v.ha, tree_age: v.tree_age, expected_kg: v.expected_kg, owes_at_harvest: v.owes_at_harvest };
      return existing ? api('PUT', `/members/${existing.id}`, body) : api('POST', '/members', body);
    }]],
    receipt: m => ({ ref: `M-${String(m.id).padStart(4, '0')}`, text: `${m.name} · ${varName(m.variety)} · ${num(m.ha)} ha`, next: '#/members' }),
  });
  if (existing) {
    // offer removal from the first step
    const del = h('button', { class: 'btn danger', onclick: async () => { if (del.dataset.sure) { await api('DELETE', `/members/${existing.id}`); go('#/members'); } else { del.dataset.sure = '1'; del.textContent = t('removeConfirm'); } } }, t('remove'));
    document.querySelector('.content').append(del);
  }
}

async function bankScreen() {
  const cs = await api('GET', '/contracts');
  const signed = cs.filter(c => c.status === 'signed');
  shell({ title: t('bankPack'), back: '#/home', tab: 'home', body: [
    h('div', { class: 'card' }, h('p', { style: 'margin-top:0' }, t('bankNote')),
      h('a', { class: 'btn ghost', href: '/print/pledge.html', target: '_blank', rel: 'noopener', style: 'text-align:center;text-decoration:none' }, t('printPledge'))),
    signed.length ? h('div', { class: 'list' }, signed.map(c => h('a', { class: 'item', href: `/print/bankpack.html?id=${c.id}&lang=${S.lang}`, target: '_blank', rel: 'noopener', style: 'text-decoration:none;color:inherit' },
      h('span', { class: 'ic' }, icon('bank')), h('span', { class: 'mid' }, h('b', {}, orgName(c.processor)), h('small', {}, c.ref)), h('span', { class: 'end' }, t('print')))))
      : h('div', { class: 'card' }, h('div', { class: 'hint' }, t('bankNeedsSigned')))] });
}

async function printScreen() {
  const signed = (await api('GET', '/contracts')).filter(c => c.status === 'signed');
  shell({ title: t('print'), back: '#/home', tab: 'home', body: [
    signed.length ? h('div', { class: 'list' }, signed.map(c => h('a', { class: 'item', href: `/print/contract.html?id=${c.id}&lang=${S.lang}`, target: '_blank', rel: 'noopener', style: 'text-decoration:none;color:inherit' },
      h('span', { class: 'ic' }, icon('print')), h('span', { class: 'mid' }, h('b', {}, orgName(c.coop)), h('small', {}, `${c.ref} · ${num(c.estimate_t)} ${t('tonnes')}`)), h('span', { class: 'end' }, t('printContract')))))
      : h('div', { class: 'card' }, h('div', { class: 'hint' }, t('printNeedsSigned')))] });
}

function representativeFields(currentName, currentPosition, role) {
  const name = h('input', {class:'in', value:currentName || '', maxlength:60, autocomplete:'name'});
  const position = h('input', {class:'in', value:currentPosition || '', maxlength:80, autocomplete:'organization-title',
    placeholder:t(role === 'coop' ? 'chairExample' : 'managerExample')});
  const fields = [h('label', {class:'f'}, t('repName'), name), h('label', {class:'f'}, t('repPosition'), position)];
  return {name, position, fields};
}

function representativeCard() {
  const card = h('section', {class:'card rep-summary'});
  const heading = h('h2', {}, t('representative'));
  function summary(focusEdit = false) {
    const edit = h('button', {class:'find-clear', onclick:editor}, t('edit'));
    const value = v => v ? h('dd', {}, v) : h('dd', {class:'empty-value'}, t('notAdded'));
    card.replaceChildren(h('div', {class:'section-h'}, heading, edit), h('p', {class:'hint rep-hint'}, t('repHint')),
      h('dl', {}, h('dt', {}, t('repName')), value(S.me.name),
        h('dt', {}, t('repPosition')), value(S.me.position)));
    if (focusEdit) edit.focus();
  }
  function editor() {
    const {name, position, fields} = representativeFields(S.me.name, S.me.position, S.me.role);
    const status = h('p', {class:'hint', role:'status'});
    const cancel = h('button', {class:'btn ghost', type:'button', onclick:() => summary(true)}, t('cancel'));
    const save = h('button', {class:'btn primary', type:'submit'}, t('save'));
    const form = h('form', {onsubmit:async event => {
      event.preventDefault();
      if (save.disabled) return;
      const values = {name:name.value.trim(), position:position.value.trim()};
      if (!values.name || !values.position) {
        status.textContent = t('required');
        (values.name ? position : name).focus();
        return;
      }
      save.disabled = cancel.disabled = name.disabled = position.disabled = true;
      try {
        const account = await api('PUT', '/me/representative', values);
        if (S.me?.id !== account.id) return;
        S.me = account;
        summary(true);
      } catch (e) {
        status.textContent = t(e.status === 404 ? 'profileServerOld' : 'requestSaveError');
      } finally { save.disabled = cancel.disabled = name.disabled = position.disabled = false; }
    }}, fields, status, h('div', {class:'btn-row'}, cancel, save));
    card.replaceChildren(heading, h('p', {class:'hint rep-hint'}, t('repHint')), form);
    name.focus();
  }
  summary();
  return card;
}

async function savedCoopsCard() {
  const card = h('section', {class:'card saved-partners'}, h('h2', {}, t('savedCoops')));
  const browse = saved => {
    Object.assign(browseFilters, FIND_DEFAULTS, {saved});
    searchText.browse = '';
    go('#/coops');
  };
  try {
    const {results} = await api('GET', '/find?saved=1');
    for (const {org, place} of results.slice(0, 3)) {
      const province = S.lang === 'en' && place.province_en || place.province;
      card.append(h('button', {class:'item', onclick:() => go('#/coop/' + org.id + '?from=me')},
        h('span', {class:'ic'}, icon('leaf')),
        h('span', {class:'mid'}, h('b', {}, orgName(org)), province ? h('small', {}, province) : null),
        h('span', {'aria-hidden':'true'}, '›')));
    }
    if (!results.length) {
      card.append(h('p', {class:'hint'}, t('savedPartnersHint')),
        h('button', {class:'btn ghost', onclick:() => browse(false)}, t('findCoops')));
    } else if (results.length > 3) {
      card.append(h('button', {class:'btn ghost', onclick:() => browse(true)}, t('seeAll') + ' (' + results.length + ')'));
    }
  } catch (e) {
    if (e.message === 'login') throw e;
    card.append(h('p', {class:'hint'}, t('savedLoadError')),
      h('button', {class:'btn ghost', onclick:() => browse(true)}, t('savedCoops')));
  }
  return card;
}

async function meScreen() {
  const here = location.hash;
  const processor = S.me.role === 'processor';
  const province = processor && S.geo.provinces.find(p => p.code === S.home.org.pv_code);
  const err = h('div', { class: 'err', role: 'alert' });
  const coopProfile = processor ? null : meRow('doc', t('myProfile'), '#/my-profile');
  const [saved, telegram, request] = await Promise.all([
    processor ? savedCoopsCard() : null, api('GET', '/telegram').catch(() => ({})), processor ? api('GET', '/buying-request') : null]);
  if (location.hash !== here) return;
  shell({ title: orgName(S.home.org) || t(S.me.role), tab: 'me',
    top: province ? h('div', {class:'factory-province'}, t('sp_where') + ' · ' + orgName(province)) : null,
    body: [h('div', {class:'me-top'}, telegramButton(telegram), h('button', {class:'btn ghost', onclick:startFeatureGuide}, t('howToUse'))), h('div', {class:'list'}, h('button', {class:'item big-item', onclick:() => go('#/account')},
      h('span', {class:'ic'}, icon('user')), h('span', {class:'mid'}, h('b', {}, t('account'))),
      h('span', {'aria-hidden':'true'}, '›')),
      processor ? buyingRow(request) : meRow('people', t('members'), '#/members'),
      processor ? meRow('pin', t('sp_where'), '#/factory', [province ? orgName(province) : t('notSetShort'), '']) : null, coopProfile,
      meRow('chat', t('reviewsReceived'), `#/reviews/${S.me.org_id}`),
      meRow('doc', t('planList'), '#/plans'),
      meRow('help', t('faq_title'), '#/faq'), meRow('info', t('about_title'), '#/about'), meRow('doc', t('terms_title'), '#/terms')), saved, err,
    h('button', { class: 'btn danger', onclick: async () => { await api('POST', '/logout', {}); S.me = null; go('#/login'); } }, t('logout'))] });
}

// Me page: Telegram is one button that opens its own page (the linking steps don't crowd the Me page).
function telegramButton(data) {
  return data.connected
    ? h('button', {class:'btn ghost', onclick:() => go('#/telegram?from=me')}, 'Telegram · ' + t('tg_connected') + ' ✓')
    : h('button', {class:'btn primary', onclick:() => go('#/telegram?from=me&start=1')}, t('tg_connect'));
}

// A large Me-page row that opens its own page, with an optional status tag [text, style] on the right.
function meRow(ic, label, route, tag) {
  return h('button', {class:'item big-item', onclick:() => go(route)},
    h('span', {class:'ic'}, icon(ic)), h('span', {class:'mid'}, h('b', {}, label)),
    tag ? h('span', {class:'end'}, h('span', {class:'row-state ' + tag[1]}, tag[0])) : null,
    h('span', {'aria-hidden':'true'}, '›'));
}

const plantDate = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(
  S.lang === 'km' ? 'km-KH' : 'en-GB', {dateStyle:'long', timeZone:'UTC'});

let plantingDraft = null;

async function plantingReminderScreen() {
  const here = location.hash;
  const [data, telegram] = await Promise.all([api('GET', '/planting-reminder'), api('GET', '/telegram')]);
  if (location.hash !== here) return;
  let plan = data.plan;
  const draft = plantingDraft?.userId === S.me.id ? plantingDraft : null;
  plantingDraft = null;
  const date = h('input', {class:'in', type:'date', min:data.today, required:true});
  date.value = draft?.date ?? plan?.planting_date ?? '';
  const lead = selectOptions(draft?.lead ?? plan?.lead_days ?? 1, [[0, t('plantSameDay')], [1, t('plantDayBefore')],
    [7, t('plantWeekBefore')]], t('plantWhen'));
  const send = h('input', {type:'checkbox'});
  send.checked = Boolean(plan?.telegram);
  const status = h('p', {class:'hint', role:'status'});
  const error = h('p', {class:'err', role:'alert'});
  const save = h('button', {type:'submit', class:'btn primary'}, t('save'));
  const remove = h('button', {type:'button', class:'btn ghost', onclick:() => persist(true)}, t('plantRemove'));
  const summary = h('p', {class:'note'});
  function refresh() {
    remove.hidden = !plan;
    summary.hidden = !plan;
    summary.textContent = plan ? t('plantSummary')(plantDate(plan.remind_on), plantDate(plan.planting_date)) : '';
  }
  async function persist(clear) {
    if (save.disabled) return;
    save.disabled = remove.disabled = true;
    status.textContent = error.textContent = '';
    try {
      const result = clear ? await api('DELETE', '/planting-reminder') : await api('PUT', '/planting-reminder', {
        planting_date:date.value, lead_days:Number(lead.value), telegram:send.checked
      });
      plan = clear ? null : result.plan;
      if (clear) { date.value = ''; lead.value = '1'; send.checked = false; }
      refresh();
      status.textContent = t(clear ? 'plantRemoved' : 'saved');
    } catch (e) {
      const key = {planting_date:'plantDateError', planting_lead:'plantWhenError', telegram_expired:'plantLinkFirst',
        telegram_unavailable:'tg_offline'}[e.data?.field];
      error.textContent = t(key || 'requestSaveError');
    } finally { save.disabled = remove.disabled = false; }
  }
  refresh();
  shell({title:t('plantReminder'), back:'#/me', tab:'me', body:[
    h('form', {class:'card planting-form', onsubmit:e => { e.preventDefault(); return persist(false); }},
      h('p', {class:'hint'}, t('plantHelp')), summary, h('label', {class:'f'}, t('plantDate'), date),
      h('label', {class:'f'}, t('plantWhen'), lead),
      telegram.connected ? h('label', {class:'f'}, send, ' ', t('plantSendTelegram')) : null,
      telegram.connected && (telegram.available || send.checked) ? h('p', {class:'hint'}, t('plantHour')) : null,
      !telegram.available ? h('p', {class:'hint'}, t(telegram.configured ? 'tg_offline' : 'tg_unavailable')) : null,
      save, remove, status, error),
    !telegram.connected && telegram.available ? h('button', {class:'btn ghost', onclick:() => {
      if (save.disabled) return;
      plantingDraft = {userId:S.me.id, date:date.value, lead:lead.value};
      go('#/telegram?from=planting&start=1');
    }}, t('tg_connect')) : null]});
}

// Co-op pages opened from Me: what buyers see, usual harvest months, nut photos.
async function myProfileScreen() {
  const here = location.hash;
  const [k, req] = await Promise.all([api('GET', '/coop/profile'), api('GET', '/coop/requests')]);
  if (location.hash !== here) return;
  const regTag = req.state === 'pending' ? [t('reg_waitShort'), 'expired'] : !k.registry ? [t('reg_noMaffShort'), '']
    : k.verify && k.verify.claimed ? [t('reg_claimShort'), ''] : [t('reg_okShort'), 'live'];
  const months = k.org.harvest_from && k.org.harvest_to ? `${monthName(k.org.harvest_from)} – ${monthName(k.org.harvest_to)}` : null;
  shell({ title: t('myProfile'), back: '#/me', tab: 'me', body: [
    h('div', {class:'list'},
      meRow('pin', t('reg_title'), '#/registration', regTag),
      meRow('leaf', t('hv_title'), '#/harvest', months ? [months, ''] : [t('notSetShort'), '']),
      meRow('camera', t('ph_title'), '#/nut-photos', [String((k.photos || []).length), ''])),
    h('h2', {class:'section-title'}, t('buyersSee')), h('p', {class:'hint', style:'margin:-4px 4px 10px'}, t('myProfileLine')),
    coopCardView(k, false)[0],
    k.verify && k.verify.maff ? h('div', {}, verifyCard(k.verify), h('div', { class: 'hint', style: 'margin:-6px 4px 14px' }, t('verifyMine'))) : null] });
}

async function harvestScreen() {
  const here = location.hash;
  const k = await api('GET', '/coop/profile');
  if (location.hash !== here) return;
  const hvOpts = [['', '—'], ...Array.from({ length: 12 }, (_, i) => [i + 1, monthName(i + 1)])];
  const hvA = selectOptions(k.org.harvest_from || '', hvOpts, t('dl_from')), hvB = selectOptions(k.org.harvest_to || '', hvOpts, t('dl_to'));
  const hvMsg = h('div', { class: 'hint', 'aria-live': 'polite' });
  shell({ title: t('hv_title'), back: '#/my-profile', tab: 'me', body: [h('div', { class: 'card' }, h('div', { class: 'hint', style: 'margin-top:0' }, t('hv_line')),
    h('div', { class: 'hv-row' }, h('div', {}, h('label', { class: 'f' }, t('dl_from')), hvA), h('div', {}, h('label', { class: 'f' }, t('dl_to')), hvB)),
    h('button', { class: 'btn primary', onclick: async () => {
      if (!hvA.value !== !hvB.value) return (hvMsg.textContent = t('required'));
      try { await api('PUT', '/coop/profile', { harvest_from: hvA.value, harvest_to: hvB.value }); hvMsg.textContent = t('saved'); } catch (x) { hvMsg.textContent = t('invalid'); }
    } }, t('save')), hvMsg)] });
}

// The processor's factory province: co-ops see it on the buying request; it also heads the Me page.
async function factoryScreen() {
  if (!S.geo) S.geo = await api('GET', '/geo');
  const nm = x => (S.lang === 'en' ? x.name_en : x.name_kh);
  const pv = h('select', { class: 'in', 'aria-label': t('sp_where') }, h('option', { value: '' }, '—'),
    [...S.geo.provinces].sort((a, b) => nm(a).localeCompare(nm(b))).map(x => h('option', { value: x.code, selected: x.code === S.home.org.pv_code }, nm(x))));
  const msg = h('div', { class: 'hint', 'aria-live': 'polite' });
  shell({ title: t('sp_where'), back: '#/me', tab: 'me', body: [h('div', { class: 'card' },
    h('div', { class: 'hint', style: 'margin-top:0' }, t('fp_line')), h('label', { class: 'f' }, t('sp_where')), pv,
    h('button', { class: 'btn primary', onclick: async () => {
      if (!pv.value) return (msg.textContent = t('required'));
      try { await api('PUT', '/processor/profile', { pv_code: pv.value }); S.home.org.pv_code = pv.value; msg.textContent = t('saved'); }
      catch (x) { msg.textContent = t('requestSaveError'); }
    } }, t('save')), msg)] });
}

// FAQs: questions for the user's role first, then the ones for everyone. Tap a question to open its answer.
function faqScreen() {
  const group = (title, items) => [h('section', {class:'card faq'}, h('h2', {}, title),
    items.map(([q, a]) => h('details', {}, h('summary', {}, q), h('p', {}, a))))];
  shell({ title: t('faq_title'), back: '#/me', tab: 'me', body: [h('p', {class:'hint', style:'margin:0 4px 12px'}, t('faq_line')),
    ...group(t('faq_yours'), t(S.me.role === 'coop' ? 'faq_coop' : 'faq_proc')), ...group(t('faq_all'), t('faq_both'))] });
}

// About AgriContract and the pilot Terms & Conditions: plain text pages, one card per section.
function readingScreen(title, intro, sections) {
  shell({ title, back: '#/me', tab: 'me', body: [h('p', {class:'hint', style:'margin:0 4px 12px'}, intro),
    h('div', {class:'card reading'}, sections.map(([head, text]) => h('section', {}, h('h2', {}, head), h('p', {}, text))))] });
}

async function nutPhotosScreen() {
  const here = location.hash;
  const k = await api('GET', '/coop/profile');
  if (location.hash !== here) return;
  shell({ title: t('ph_title'), back: '#/my-profile', tab: 'me', body: [photoManager(k.photos || [])] });
}

// Registration & location. The co-op picks or changes its MAFF record and its province/district/commune itself.
// The CDB figures behind step 2 of the check are the team's data: the co-op can only send the team a note.
async function registrationScreen() {
  const here = location.hash;
  if (!S.geo) S.geo = await api('GET', '/geo');
  let [k, req] = await Promise.all([api('GET', '/coop/profile'), api('GET', '/coop/requests')]);
  if (location.hash !== here) return;
  const en = S.lang === 'en';
  const err = h('div', {class:'err', role:'alert'});
  const maffBox = h('section', {class:'card rep-summary'}), placeBox = h('section', {class:'card rep-summary'});
  const checkBox = h('div', {}), noteBox = h('div', {});
  const dl = rows => h('dl', {}, ...rows.flatMap(([a, b]) => [h('dt', {}, a), h('dd', b ? {} : {class:'empty-value'}, b || t('notAdded'))]));
  const failText = x => t({taken:'reg_taken', name_hidden:'invalid', cm_code:'required', name_kh:'required', note:'reg_noteReq',
    request_open:'reg_open'}[x.data && (x.data.field || x.data.status)] || 'requestSaveError');
  async function save(body) {
    err.textContent = '';
    try { k = await api('PUT', '/coop/profile', body); paintAll(); return true; }
    catch (x) { err.textContent = failText(x); return false; }
  }
  let maffEdit = false, placeEdit = false, noteOpen = false;
  function paintMaff() {
    const reg = k.registry, claimed = k.verify && k.verify.claimed;
    const q = h('input', {class:'in', placeholder:t('mafHint'), 'aria-label':t('mafPick')});
    const list = h('div', {class:'list', style:'margin-top:8px'});
    let timer;
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(async () => {
      const rows = q.value.trim() ? await api('GET', `/registry?q=${encodeURIComponent(q.value)}`) : [];
      list.replaceChildren(...rows.slice(0, 8).map(r => h('button', {class:'item', onclick:async () => { if (await save({ac_id: r.ac_id})) maffEdit = false, paintAll(); }},
        h('span', {class:'ic'}, r.has_cashew ? icon('leaf') : '·'), h('span', {class:'mid'}, h('b', {}, r.name_kh), h('small', {}, `${r.commune_kh}, ${r.district_kh}, ${r.province_kh}`)),
        h('span', {class:'end'}, r.has_cashew ? `${r.cashew_ha ?? 0} ha` : ''))));
    }, 250); });
    const searching = maffEdit || !reg;
    maffBox.replaceChildren(...[h('h2', {}, t('reg_maff')),
      h('div', {style:'margin-top:8px'}, mafBadge(reg, claimed)),
      reg ? dl([[t('name'), reg.name_kh || orgName(k.org)], [t('mafMembers'), reg.members_total ? num(reg.members_total, 0) : ''],
        [t('reg_cashew'), reg.has_cashew ? `${num(reg.cashew_ha)} ha · ${num(reg.cashew_t)} ${t('tonnes')}` : '']]) : h('p', {class:'hint'}, t('reg_noRecord')),
      claimed ? h('p', {class:'hint rep-hint'}, t('reg_claimLine')) : null,
      reg ? h('small', {class:'hint'}, `${t('source')}: acmaps.maff.gov.kh`) : null,
      k.org.anon ? null : searching ? h('div', {}, h('label', {class:'f'}, t('mafPick')), q, list, h('p', {class:'hint'}, t('reg_pickLine')),
        reg ? h('button', {class:'btn ghost', onclick:() => { maffEdit = false; paintMaff(); }}, t('cancel')) : null)
        : h('div', {class:'btn-row'}, h('button', {class:'btn ghost', onclick:() => { maffEdit = true; paintMaff(); q.focus(); }}, t('reg_changeMaff')),
            h('button', {class:'btn ghost', onclick:() => save({ac_id: ''})}, t('mafUnlink')))].filter(Boolean));
  }
  function paintPlace() {
    const pl = k.place || {};
    const val = {pv_code: k.org.pv_code, ds_code: k.org.ds_code, cm_code: k.org.cm_code};
    const picker = placeEdit ? communePicker(val) : null;
    const name = h('input', {class:'in', maxlength:80, value:k.org.name_kh || '', 'aria-label':t('reg_coopName')});
    placeBox.replaceChildren(...[h('h2', {}, t('location')),
      placeEdit ? h('div', {}, k.registry || k.org.anon ? null : [h('label', {class:'f'}, t('reg_coopName')), name], picker,
        h('div', {class:'btn-row'}, h('button', {class:'btn ghost', onclick:() => { placeEdit = false; paintPlace(); }}, t('cancel')),
          h('button', {class:'btn primary', onclick:async () => {
            const ok = readCommune(picker, val);
            if (ok !== true) return (err.textContent = ok);
            const body = {cm_code: val.cm_code};
            if (!k.registry && !k.org.anon) body.name_kh = name.value.trim();
            if (await save(body)) { placeEdit = false; paintPlace(); }
          }}, t('save'))))
      : [dl([[t('province'), en ? pl.province_en : pl.province], [t('district'), en ? pl.district_en : pl.district], [t('commune'), en ? pl.commune_en : pl.commune]]),
        h('p', {class:'hint rep-hint'}, t(k.registry ? 'reg_placeMaff' : 'reg_placeOwn')),
        h('button', {class:'btn ghost', onclick:() => { placeEdit = true; paintPlace(); }}, t('reg_changePlace'))]].flat().filter(Boolean));
  }
  function paintNotes() {
    const cur = req && req.state ? req : null;
    const kind = selectOptions('cdb', [['cdb', t('reg_kCdb')], ['other', t('reg_kOther')]], t('reg_what'));
    const note = h('textarea', {class:'in', rows:3, maxlength:500, placeholder:t('reg_notePh'), 'aria-label':t('reg_note')});
    const nerr = h('div', {class:'err', role:'alert'});
    const send = h('button', {class:'btn primary', type:'submit'}, t('reg_send'));
    const kindLabel = r => t(r.kind === 'cdb' ? 'reg_kCdb' : 'reg_kOther');
    noteBox.replaceChildren(...[
      h('div', {class:'lock-note'}, h('span', {class:'ic', 'aria-hidden':'true'}, icon('lock')), h('span', {}, t('reg_lock'))),
      cur && cur.state === 'pending' ? h('section', {class:'card req-card pending'}, h('b', {}, t('reg_sent')),
        h('p', {}, kindLabel(cur)), h('p', {class:'hint'}, `“${cur.note}”`), h('p', {class:'hint'}, t('reg_sentLine')(when(cur.created))),
        h('button', {class:'btn ghost', onclick:async () => { await api('DELETE', '/coop/requests'); req = {}; paintNotes(); }}, t('reg_cancel'))) : null,
      cur && cur.state !== 'pending' ? h('section', {class:'card req-card ' + cur.state}, h('b', {}, t(cur.state === 'approved' ? 'reg_approved' : 'reg_rejected')),
        h('p', {class:'hint'}, `“${cur.note}”`), cur.team_note ? h('p', {}, `${t('reg_teamSays')}: ${cur.team_note}`) : null) : null,
      cur && cur.state === 'pending' ? null : noteOpen ? h('form', {class:'card account-form', onsubmit:async e => {
        e.preventDefault();
        if (send.disabled) return;
        if (!note.value.trim()) return (nerr.textContent = t('reg_noteReq'));
        send.disabled = true;
        try { req = await api('POST', '/coop/requests', {kind: kind.value, note: note.value.trim()}); noteOpen = false; paintNotes(); }
        catch (x) { nerr.textContent = failText(x); send.disabled = false; }
      }}, h('b', {}, t('reg_ask')), h('p', {class:'hint'}, t('reg_askLine')), h('label', {class:'f'}, t('reg_what')), kind,
        h('label', {class:'f'}, t('reg_note')), note, nerr,
        h('div', {class:'btn-row'}, h('button', {class:'btn ghost', type:'button', onclick:() => { noteOpen = false; paintNotes(); }}, t('cancel')), send))
      : h('button', {class:'btn ghost', onclick:() => { noteOpen = true; paintNotes(); }}, t('reg_ask'))].filter(Boolean));
  }
  function paintAll() { paintMaff(); paintPlace(); checkBox.replaceChildren(...[k.verify ? verifyCard(k.verify) : null].filter(Boolean)); paintNotes(); }
  paintAll();
  shell({ title: t('reg_title'), back: '#/my-profile', tab: 'me', body: [maffBox, placeBox, err, checkBox, noteBox] });
}

// Account settings: who signs, sign-in security and Telegram.
async function accountScreen() {
  const here = location.hash;
  const info = await api('GET', '/account');
  if (location.hash !== here) return;
  shell({ title: t('account'), back: '#/me', tab: 'me', body: [representativeCard(), accountSignatureCard(), securityCard(info),
    h('div', {class:'list'}, h('button', {class:'item', onclick:() => go('#/telegram')},
      h('span', {class:'ic'}, icon('chat')), h('span', {class:'mid'}, h('b', {}, t('tg_title')), h('small', {}, t('acc_tgLine'))),
      h('span', {'aria-hidden':'true'}, '›')))] });
}

// Username, password and signing PIN. Both changes ask for the current password.
function securityCard(info) {
  const card = h('section', {class:'card account-security'});
  let open = null, others = info.other_sessions || 0, note = '';
  const field = (label, attrs) => { const input = h('input', {class:'in', ...attrs}); return [input, h('label', {class:'f'}, label, input)]; };
  const errorText = e => e.status === 429 ? t('acc_locked') : t({wrong_password:'acc_wrongPw', password:'acc_pwRule', pin:'acc_pinRule'}[e.data?.field] || 'requestSaveError');
  function form(kind) {
    const [current, currentField] = field(t('acc_current'), {type:'password', autocomplete:'current-password', maxlength:64});
    const pin = kind === 'pin';
    const attrs = pin ? {type:'password', inputmode:'numeric', pattern:'[0-9]*', maxlength:4, autocomplete:'off'}
                      : {type:'password', autocomplete:'new-password', maxlength:64};
    const [next, nextField] = field(t(pin ? 'acc_newPin' : 'acc_newPw'), attrs);
    const [again, againField] = field(t('acc_again'), attrs);
    const status = h('p', {class:'err', role:'alert'});
    const save = h('button', {class:'btn primary', type:'submit'}, t('save'));
    const cancel = h('button', {class:'btn ghost', type:'button', onclick:() => { open = null; paint(); }}, t('cancel'));
    return h('form', {class:'account-form', onsubmit:async e => {
      e.preventDefault();
      if (save.disabled) return;
      if (pin ? !/^\d{4}$/.test(next.value) : next.value.length < 6) return (status.textContent = t(pin ? 'acc_pinRule' : 'acc_pwRule'));
      if (next.value !== again.value) return (status.textContent = t('acc_mismatch'));
      save.disabled = cancel.disabled = true;
      try {
        const res = await api('PUT', '/account/' + kind, pin ? {current:current.value, pin:next.value} : {current:current.value, new:next.value});
        if (!pin) others = 0;
        note = pin ? t('acc_pinDone') : t('acc_pwDone')(res.signed_out || 0);
        open = null; paint();
      } catch (x) { status.textContent = errorText(x); save.disabled = cancel.disabled = false; }
    }}, pin ? h('p', {class:'hint'}, t('acc_pinHint')) : null, currentField, nextField, againField, status, h('div', {class:'btn-row'}, cancel, save));
  }
  const row = (kind, label) => h('button', {class:'btn ghost', 'aria-expanded':String(open === kind), onclick:() => { open = open === kind ? null : kind; note = ''; paint(); }}, label);
  function paint() {
    card.replaceChildren(...[h('h2', {}, t('acc_security')),
      h('dl', {}, h('dt', {}, t('username')), h('dd', {}, info.username || '—')),
      note ? h('p', {class:'ok-note', role:'status'}, note) : null,
      row('password', t('acc_changePw')), open === 'password' ? form('password') : null,
      row('pin', t('acc_changePin')), open === 'pin' ? form('pin') : null,
      h('button', {class:'btn ghost', disabled:!others, onclick:async () => {
        const res = await api('POST', '/account/logout-others', {});
        others = 0; note = t('acc_othersDone')(res.signed_out); paint();
      }}, t('acc_others')), h('p', {class:'hint'}, t('acc_othersLine')(others))].filter(Boolean));
    const first = card.querySelector('.account-form input');
    if (first) first.focus();
  }
  paint();
  return card;
}

// Telegram is optional. Only the signed-in browser can confirm the nominated chat.
async function telegramCard(start = false) {
  let data = await api('GET', '/telegram'), linkUrl = null, busy = false, error = '';
  const card = h('div', { class: 'card telegram-card' });
  const act = async (method, path, body) => {
    if (busy) return;
    busy = true; error = ''; paint();
    try {
      const res = await api(method, path, body);
      if (method === 'POST' && path === '/telegram') linkUrl = res.url;
      if (method === 'DELETE' || path.endsWith('/confirm')) linkUrl = null;
      data = await api('GET', '/telegram');
    } catch (e) {
      const field = e.data && e.data.field;
      if (field === 'telegram_unavailable') {
        data = { ...data, available: false };
      } else {
        error = field === 'telegram_taken' ? t('tg_taken') : field === 'telegram_expired' ? t('tg_expired') : t('tg_error');
      }
    } finally { busy = false; paint(); }
  };
  const button = (label, method, path, body, cls = 'ghost') => h('button', {
    class: 'btn ' + cls, disabled: busy, onclick: () => act(method, path, body)
  }, label);
  function paint() {
    // Not connected: only the Connect button (or the unavailable note), with no card around it.
    const bare = !data.connected && !data.pending;
    card.className = bare ? 'telegram-card bare' : 'card telegram-card';
    card.replaceChildren(...[   // the page title already says "Telegram notifications"

      data.connected ? h('div', { class: 'hint', 'aria-live': 'polite' }, `${t('tg_connected')} · ${data.display_name}`) : null,
      data.connected ? h('div', { class: 'hint' }, t('tg_language') + ': ' + (data.lang === 'en' ? 'English' : 'ខ្មែរ')) : null,
      !data.available ? h('p', { class: 'note' }, t(data.configured ? 'tg_offline' : 'tg_unavailable')) : null,
      data.pending ? h('div', {},
        h('p', { class: 'hint' }, t('tg_steps')),
        linkUrl ? h('a', { class: 'btn primary', href: linkUrl, target: '_blank', rel: 'noopener noreferrer', style: 'display:block;text-align:center;text-decoration:none' }, t('tg_open')) : null,
        data.confirm_name ? [h('p', {}, t('tg_check')(data.confirm_name)), button(t('tg_confirm'), 'POST', '/telegram/confirm', {}, 'primary')] : h('p', { class: 'hint', 'aria-live': 'polite' }, t('tg_wait')),
        button(t('cancel'), 'DELETE', '/telegram')) : null,
      !data.pending && data.available && !data.connected ? button(t('tg_connect'), 'POST', '/telegram', { lang: S.lang }, 'primary') : null,
      data.connected && S.me?.role === 'coop' ? h('div', {}, h('p', {class: 'hint'}, t('reminderHelp')),
        button(t(data.reminders ? 'reminderOff' : 'reminderOn'), 'PUT', '/telegram/reminders', {enabled: !data.reminders})) : null,
      data.connected ? button(t('tg_disconnect'), 'DELETE', '/telegram') : null,
      h('div', { class: 'err', role: 'alert' }, error)].filter(Boolean));
  }
  paint();
  // Arrived from the Me page's Connect button: that tap starts linking, so the page opens on "Open Telegram".
  if (start && data.available && !data.connected && !data.pending) act('POST', '/telegram', { lang: S.lang });
  telegramTimer = setInterval(async () => {
    if (!document.body.contains(card)) { clearInterval(telegramTimer); return; }
    if (busy || (!data.pending && data.available)) return;
    busy = true;
    try { data = await api('GET', '/telegram'); if (!data.pending) linkUrl = null; }
    catch (e) { /* The next check can recover; API handles expired sessions. */ }
    finally { busy = false; paint(); }
  }, 3000);
  return card;
}

async function telegramScreen() {
  const here = location.hash;
  const q = new URLSearchParams(here.split('?')[1] || '');
  const onboarding = q.get('onboarding'), fromMe = q.get('from') === 'me';
  const fromPlanting = q.get('from') === 'planting';
  const card = await telegramCard(q.get('start') === '1');
  if (location.hash !== here) return;
  if (q.has('start')) {
    q.delete('start');
    history.replaceState(null, '', '#/telegram?' + q);
  }
  shell({ title: t('tg_title'), back: fromPlanting ? '#/planting-reminder' : onboarding || fromMe ? '#/me' : '#/account', tab: 'me', body: [
    h('p', { class: 'hint', style: 'margin:0 4px 12px' }, t('tg_pageLine')), card,
    meRow('doc', t('planList'), '#/plans'),
    h('button', { class: 'btn ghost', onclick: () => go('#/home') }, t(onboarding ? 'tg_later' : 'home'))] });
}

// ---------- cashew nut photos ----------
const photoDate = iso => new Date(iso).toLocaleDateString(S.lang === 'km' ? 'km-KH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function lightbox(p) {
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  const box = h('div', { class: 'lightbox', role: 'dialog', 'aria-label': p.caption || t('ph_title'), onclick: close },
    h('img', { src: `/api/photos/${p.id}`, alt: p.caption || t('ph_title') }),
    h('div', { class: 'lb-cap' }, [p.caption, t('ph_added')(photoDate(p.created_at))].filter(Boolean).join(' · ')),
    h('button', { class: 'lb-close', 'aria-label': t('close') }, '✕'));
  document.addEventListener('keydown', onKey);
  document.body.append(box);
}
const thumb = (p, extra) => h('div', { class: 'ph' }, h('button', { class: 'ph-img', onclick: () => lightbox(p), 'aria-label': p.caption || t('ph_title') }, h('img', { src: `/api/photos/${p.id}`, alt: p.caption || t('ph_title'), loading: 'lazy' })),
  h('small', {}, p.caption || '', p.caption ? h('br') : null, t('ph_added')(photoDate(p.created_at))), extra || null);
// What a processor sees on a co-op's page.
function photoGallery(list) {
  return h('div', { class: 'card' }, h('b', {}, t('ph_title')), h('div', { class: 'hint' }, t('ph_by')),
    list.length ? h('div', { class: 'ph-grid' }, list.map(p => thumb(p))) : h('div', { class: 'hint' }, t('ph_none')));
}
// Make a phone photo smaller before upload (max 1600 px, JPEG); re-drawing it also drops the camera's hidden data.
const shrink = file => new Promise((ok, bad) => {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    c.toBlob(b => (b ? ok(b) : bad(new Error('photo'))), 'image/jpeg', 0.85);
  };
  img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('photo')); };
  img.src = url;
});
// The co-op's own photos, on Me: add (camera or gallery) and remove.
function photoManager(list) {
  const err = h('div', { class: 'err', role: 'alert' }), status = h('div', { class: 'hint', 'aria-live': 'polite' });
  const cap = h('input', { class: 'in', id: 'ph-cap', maxlength: '80', placeholder: t('ph_capPh'), 'aria-label': t('ph_cap') });
  const file = h('input', { type: 'file', accept: 'image/*', class: 'ph-file', 'aria-label': t('ph_add') });
  file.addEventListener('change', async () => {
    const f = file.files[0]; if (!f) return;
    err.textContent = ''; status.textContent = t('ph_uploading');
    try {
      const blob = await shrink(f);
      const r = await fetch(`/api/coop/photos?caption=${encodeURIComponent(cap.value.trim())}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.field === 'too_many' ? t('ph_tooMany') : t('ph_bad')); }
      render();
    } catch (x) { status.textContent = ''; err.textContent = x.message === 'photo' ? t('ph_bad') : x.message; file.value = ''; }
  });
  const remove = p => h('button', { class: 'ph-del', 'aria-label': t('ph_remove'), onclick: async () => { await api('DELETE', `/coop/photos/${p.id}`); render(); } }, '✕');
  const full = list.length >= 12;
  return h('div', { class: 'card' }, h('div', { class: 'hint', style: 'margin-top:0' }, t('ph_line')),
    list.length ? h('div', { class: 'ph-grid' }, list.map(p => thumb(p, remove(p)))) : null,
    full ? h('div', { class: 'hint' }, t('ph_tooMany')) : [h('label', { class: 'f', for: 'ph-cap' }, t('ph_cap')), cap,
      h('label', { class: 'btn primary ph-pick' }, icon('camera'), t('ph_add'), file)],
    status, err);
}

// ---------- messages: talk and negotiate in the app, no phone numbers needed ----------
async function inboxScreen() {
  const rows = await api('GET', '/messages');
  shell({ title: t('msg_title'), back: '#/home', tab: 'home', body: [
    h('div', { class: 'hint', style: 'margin:0 4px 12px' }, S.me.role === 'coop' ? t('msg_coopLine') : t('msg_procLine')),
    h('div', { class: 'list' }, rows.length ? rows.map(r => h('button', { class: 'item' + (r.unread ? ' unread' : ''), onclick: () => go(`#/chat/${r.other_id}`) },
      h('span', { class: 'ic' }, icon('chat')),
      h('span', { class: 'mid' }, h('b', {}, orgName(r.other)), h('small', { class: 'msg-last' }, (r.mine ? t('msg_you') + ': ' : '') + (r.last || (r.attachment_kind === 'file' ? r.attachment_name : t('msg_' + r.attachment_kind))))),
      h('span', { class: 'end' }, h('small', {}, photoDate(r.at)), r.unread ? h('span', { class: 'dot-count' }, r.unread) : null))) : h('div', { class: 'empty' }, t('msg_none')))] });
}
async function loadChatChecks(panel, otherId) {
  try {
    const {verify} = await api('GET', `/coops/${otherId}`);
    if (!verify?.land) throw new Error('missing verification');
    const land = verify.land.status;
    const steps = {
      step1: verify.maff ? (verify.claimed ? 'claimed' : 'yes') : 'no',
      step2: verify.maff && (land === 'ok' || land === 'over') ? land : 'na'
    };
    panel.replaceChildren(h('details', {}, h('summary', {}, t('verifyTitle'), checkBadges({steps})), verifyCard(verify, false)));
  } catch (e) {
    panel.replaceChildren(h('span', {class:'hint'}, t('msg_checksUnavailable')),
      h('button', {class:'find-clear', onclick:() => {
        panel.textContent = t('msg_checking');
        loadChatChecks(panel, otherId);
      }}, t('msg_retry')));
  }
}

// First message in a new conversation: the user taps "Suggest a message" to fill the box with a suggestion in the
// language they picked (after a language switch the next tap gives the other language). Text they typed is kept.
function chatWelcome(other, processor, box) {
  const prompts = t(processor ? 'msg_processorStarters' : 'msg_coopStarters');
  const greeting = t('msg_greeting')(orgName(S.home?.org));
  let index = 0, lastSuggestion = '';
  const fill = () => {
    lastSuggestion = box.suggestion = greeting + ' ' + prompts[index];
    index = (index + 1) % prompts.length;
    box.value = lastSuggestion;
    box.rows = 3;
    suggest.textContent = t('msg_tryAnother');
  };
  const suggest = h('button', {class:'btn ghost', type:'button', onclick:() => {
    if (box.disabled || (box.value && box.value !== lastSuggestion)) return;
    fill();
    box.focus();
  }}, t('msg_suggest'));
  if (box.value) suggest.disabled = true;
  box.onEdit = () => {   // called by the chat box's input listener
    suggest.disabled = Boolean(box.value && box.value !== lastSuggestion);
    if (!box.value) box.rows = 1;
  };
  return h('div', {class:'empty chat-empty'},
    h('span', {class:'chat-wave', 'aria-hidden':'true'}, '👋'),
    h('b', {}, t('msg_sayHello')(orgName(other))),
    h('small', {}, t('msg_starterHint')), suggest);
}

async function chatScreen(otherId) {
  const here = location.hash;
  let d;
  try { d = await api('GET', `/messages/${otherId}`); }
  catch (e) {
    if (location.hash !== here || e.message === 'login') return;
    if (e.status && e.status < 500) throw e;
    const notice = h('p', {class:'card', role:'status'}, t('reconnecting'));
    shell({title:t('msg_title'), back:'#/messages', tab:'home', body:[notice]});
    const retry = setTimeout(() => { if (location.hash === here && document.body.contains(notice)) render(); }, 5000);
    closeChat = () => { clearTimeout(retry); closeChat = null; };
    return;
  }
  if (location.hash !== here) return;
  const processor = S.me.role === 'processor';
  const checks = processor ? h('section', {class:'chat-checks', 'aria-label':t('verifyTitle')}, t('msg_checking')) : null;
  const list = h('div', {class:'chat', role:'log', 'aria-label':t('msg_title')});
  const err = h('div', { class: 'err', role: 'alert' });
  const media = chatMedia(otherId, message => { err.textContent = message; });
  let lastId = 0;
  const requests = new Map();
  const connection = h('div', {class:'chat-connection', role:'status'});
  const paint = (msgs, follow) => {
    if (!msgs.length && !lastId) {
      list.replaceChildren(d.can_write ? chatWelcome(d.other, processor, box)
        : h('div', {class:'empty'}, t('msg_none')));
      return;
    }
    if (!lastId) list.replaceChildren();
    for (const m of msgs) {
      let contractAction;
      if (m.contract_request) {
        let item = requests.get(m.id);
        if (!item) {
          item = {node:h('span', {})};
          requests.set(m.id, item);
        }
        if (item.link !== m.linked_contract) {
          item.link = m.linked_contract;
          const target = item.link ? '#/contract/' + item.link : processor ? `#/contract/new?coop=${otherId}&request=${m.contract_request}` : null;
          item.node.replaceChildren();
          if (target) item.node.append(h('button', {class:'media-open', onclick:() => go(target)}, t(item.link ? 'openContract' : 'prepareDraft')));
        }
        contractAction = item.node;
      }
      if (m.id <= lastId) continue;
      list.append(h('div', {class:'bubble' + (m.mine ? ' mine' : '')}, media.attachment(m), m.body ? h('div', {}, m.body) : null,
        m.proposal ? h('section', {class:'chat-proposal'}, buyingTerms(m.proposal),
          h('b', {}, t('proposedVolume') + ' · ' + num(m.proposal.proposed_tonnes,3) + ' ' + t('tonnes'))) : null, contractAction,
        h('small', {}, `${m.mine ? t('msg_you') : m.user_name || ''} · ${when(m.created_at)}`)));
      lastId = m.id;
    }
    if (follow) list.scrollTop = list.scrollHeight;
  };
  const box = h('textarea', { class: 'in chat-in', rows: '1', maxlength: '1000', placeholder: t('msg_ph'), 'aria-label': t('msg_ph') });
  // Keep what the user typed (not a suggestion) when the screen re-renders, e.g. on a language switch.
  if (S.chatDraft?.id === otherId) { box.value = S.chatDraft.text; box.rows = 3; }
  box.addEventListener('input', () => {
    S.chatDraft = box.value && box.value !== box.suggestion ? {id: otherId, text: box.value} : null;
    box.onEdit?.();
  });
  const sendIt = async () => {
    const body = box.value.trim();
    if ((!body && !media.draft) || media.busy || btn.disabled) return;
    btn.disabled = box.disabled = media.node.inert = true;
    err.textContent = '';
    try {
      if (media.draft) await media.send(body);
      else await api('POST', `/messages/${otherId}`, {body});
      box.value = '';
      box.rows = 1;
      S.chatDraft = null;
      media.reset();
      await refresh(true);
    } catch (e) {
      const errors = {attachment_size:'msg_size', audio:'msg_audioFormat'};
      err.textContent = t(media.draft && e.status === 404 ? 'msg_updateServer' : errors[e.data?.field] || 'msg_sendError');
    } finally { btn.disabled = box.disabled = media.node.inert = false; if (document.body.contains(box)) box.focus(); }
  };
  const btn = h('button', { class: 'btn primary chat-send', onclick: sendIt }, t('msg_send'));
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendIt(); } });
  const fromBuyers = !processor && new URLSearchParams(here.split('?')[1]).get('from') === 'buyers';
  shell({title:orgName(d.other), back:fromRequests() ? requestsRoute : fromBuyers ? '#/buyers' : '#/messages', tab:fromBuyers ? 'buyers' : 'home', layout:'chat-screen', body:[
    checks, list, connection, err, d.can_write ? media.node : null, d.can_write ? h('div', {class:'chat-bar'}, box, btn) : h('div', {class:'note'}, t('msg_coopWait'))]});
  paint(d.messages, true);
  if (checks) loadChatChecks(checks, otherId);
  let closed = false, polling = false;
  async function refresh(follow = false) {
    if (closed || location.hash !== here) return;
    try {
      const n = await api('GET', `/messages/${otherId}`);
      if (closed || location.hash !== here) return;
      connection.textContent = '';
      const hasNew = n.messages.length && n.messages[n.messages.length - 1].id > lastId;
      if (hasNew || requests.size) paint(n.messages, follow || (hasNew && list.scrollHeight - list.scrollTop - list.clientHeight < 60));
    } catch (e) {
      if (!closed && e.message !== 'login') connection.textContent = t('reconnecting');
    }
  }
  const poll = async () => {
    if (polling || closed) return;
    polling = true;
    try { await refresh(); } finally { polling = false; }
  };
  const timer = setInterval(poll, 5000);
  window.addEventListener('online', poll);
  closeChat = () => { closed = true; clearInterval(timer); window.removeEventListener('online', poll); media.close(); closeChat = null; };
}

// ---------- router ----------
async function render() {
  if (closeChat) closeChat();
  if (featureGuide && location.hash !== featureGuide.steps[featureGuide.index][0]) featureGuide = null;
  clearInterval(telegramTimer);
  document.documentElement.lang = S.lang;
  const [path] = (location.hash.slice(1) || '/home').split('?');
  const p = path.split('/').filter(Boolean);
  if (p[0] !== 'planting-reminder' && p[0] !== 'telegram') plantingDraft = null;
  try {
    if (p[0] === 'login') return loginScreen();
    if (!S.me) { try { S.me = await api('GET', '/me'); } catch (e) { return; } }
    if (!S.geo) [S.geo, S.varieties] = await Promise.all([api('GET', '/geo'), api('GET', '/varieties')]);
    if (!S.home || p[0] === 'home') S.home = await api('GET', '/home');
    if (showTourAfterLogin || pendingTour()) {
      showTourAfterLogin = false;
      startFeatureGuide();
      return;
    }
    const coop = S.me.role === 'coop';
    if (p[0] === 'contract-requests' && coop) return await myRequestsScreen();
    if (p[0] === 'contracts') return await contractsScreen();
    if (p[0] === 'plans') return await contractPlansScreen();
    if (p[0] === 'preparation' && p[1] && !coop) {
      const here = location.hash;
      const saved = await api('GET', '/preparations/' + p[1]);
      if (location.hash !== here) return;
      if (saved.contract_id) return go('#/contract/' + saved.contract_id);
      return await contractFlow(null, saved);
    }
    if (p[0] === 'messages') return inboxScreen();
    if (p[0] === 'chat' && p[1]) return await chatScreen(p[1]);
    if (p[0] === 'contract' && p[1] === 'new' && !coop) {
      return new URLSearchParams(location.hash.split('?')[1]).has('coop') ? await contractFlow(null) : await coopsScreen(true);
    }
    if (p[0] === 'contract' && p[2] === 'reviews' && /^\d+$/.test(p[1])) return await contractReviewsScreen(p[1]);
    if (p[0] === 'reviews' && /^\d+$/.test(p[1])) return await orgReviewsScreen(p[1]);
    if (p[0] === 'contract' && p[2] === 'plan' && /^\d+$/.test(p[1])) return await contractPlanScreen(p[1]);
    if (p[0] === 'contract' && p[2] === 'service-fee' && /^\d+$/.test(p[1])) return serviceFeeScreen(p[1]);
    if (p[0] === 'contract' && p[1]) return contractScreen(p[1]);
    if (p[0] === 'coops' && !coop) return coopsScreen();
    if (p[0] === 'coop' && p[1] && !coop) return coopScreen(p[1]);
    if (p[0] === 'members' && coop) return membersScreen();
    if (p[0] === 'member' && coop) return memberFlow(p[1] === 'new' ? null : p[1]);
    if (p[0] === 'bankpack' && coop) return bankScreen();
    if (p[0] === 'print' && !coop) return printScreen();
    if (p[0] === 'buyers' && coop) return await buyersScreen();
    if (p[0] === 'buying-request' && !coop) return await buyingRequestScreen();
    if (p[0] === 'me') return meScreen();
    if (p[0] === 'telegram') return telegramScreen();
    if (p[0] === 'account') return accountScreen();
    if (p[0] === 'my-profile' && coop) return myProfileScreen();
    if (p[0] === 'harvest' && coop) return harvestScreen();
    if (p[0] === 'planting-reminder' && coop) return await plantingReminderScreen();
    if (p[0] === 'nut-photos' && coop) return nutPhotosScreen();
    if (p[0] === 'registration' && coop) return registrationScreen();
    if (p[0] === 'factory' && !coop) return factoryScreen();
    if (p[0] === 'faq') return faqScreen();
    if (p[0] === 'about') return readingScreen(t('about_title'), t('about_tag'), t('about'));
    if (p[0] === 'terms') return readingScreen(t('terms_title'), t('terms_note'), t('terms'));
    return homeScreen();
  } catch (e) {
    if (e.message === 'login') return;
    $app.replaceChildren(h('div', { class: 'app' }, h('div', { class: 'card', style: 'margin:16px' }, h('b', {}, 'Error'), h('p', {}, String(e.message)), h('button', { class: 'btn primary', onclick: () => go('#/home') }, t('home')))));
  }
}
window.addEventListener('pagehide', () => { if (closeChat) closeChat(); });
window.addEventListener('pageshow', e => { if (e.persisted && location.hash.startsWith('#/chat/')) render(); });
window.addEventListener('hashchange', render);
render();
