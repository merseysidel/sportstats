// ===================== SportStats — 🥊 MMA (UFC) =====================
// მონაცემები: ESPN (scripts/fetch_mma.py) · მოდელი: scripts/mma_model.py → data/mma/model.json
import { lifePath, personalYear, MEAN, K16, score } from './numsport.js?v=202612011202';
import { base, dayBase, combine } from './numerology.js?v=202612011202';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const P = x => x == null || isNaN(x) ? '—' : Math.round(x * 100) + '%';
const MIN = 0.70, MIN_ODD = 1.10;
const pcls = p => p >= 0.8 ? 'p80' : p >= MIN ? 'p70' : p >= 0.5 ? 'p50' : '';
const TZ = 'Asia/Tbilisi';
const MONTHS = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ'];
const MONTHS_F = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
const WD = ['კვ', 'ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ'];
const tbDate = t => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(t)); // YYYY-MM-DD
const hhmm = t => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t));
const dlabel = t => { const [y, m, d] = tbDate(t).split('-'); return `${+d} ${MONTHS[+m - 1]}`; };
const dfull = t => { const [y, m, d] = tbDate(t).split('-'); const wd = new Date(`${y}-${m}-${d}T12:00:00Z`).getUTCDay(); return `${WD[wd]}, ${+d} ${MONTHS_F[+m - 1]} · ${hhmm(t)}`; };
const cm = inch => inch ? Math.round(inch * 2.54) + ' სმ' : '—';
const WC = { 'Flyweight': 'მსუბუქი წონის 1 (Flyweight)', 'Bantamweight': 'Bantamweight', 'Featherweight': 'Featherweight', 'Lightweight': 'Lightweight', 'Welterweight': 'Welterweight', 'Middleweight': 'Middleweight', 'Light Heavyweight': 'Light Heavyweight', 'Heavyweight': 'Heavyweight' };
const wcName = w => (w || '').replace(/^W /, 'ქალები · ').replace("Women's ", 'ქალები · ');
const MSHORT = m => { m = (m || '').toLowerCase(); return m.includes('sub') ? 'Sub' : m.includes('decision') ? (m.includes('split') ? 'Dec (S)' : m.includes('majority') ? 'Dec (M)' : 'Dec') : m.includes('draw') ? 'ფრე' : m.includes('no contest') ? 'NC' : m.includes('dq') ? 'DQ' : m ? 'KO/TKO' : ''; };
const clock = s => s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const D = { fights: [], byId: {}, events: {}, fr: {}, M: {}, prof: {}, rep: {}, byFighter: {} };
const ST = { tab: {}, home: 'cards' };

// -------------------------------------------------- კოეფიციენტები (Crystalbet-ის შეფასება)
const BOOK = { mode: 'cb' };
try { BOOK.mode = localStorage.getItem('ss_book') || 'cb'; } catch (e) { }
const cbOdd = (o, special) => { if (!o) return null; const r = Math.exp(0.0082 - 0.0834 * Math.log(o)) * (special ? 0.95 : 1); return Math.max(1.01, +(o * r).toFixed(2)); };
const shown = (o, special) => o ? (BOOK.mode === 'cb' ? cbOdd(o, special) : o) : null;
const estOdd = (p, special) => { const raw = (1 / p) / 1.06; return BOOK.mode === 'cb' ? cbOdd(raw, special) : +raw.toFixed(2); };

// -------------------------------------------------- ბაზრები
function markets(f) {
  const r = D.M[f.i]; if (!r) return null;
  const [A, B] = f.n, od = f.od || {}, o2 = (k, s) => (od[k] || [])[s] || null;
  const it = (key, group, label, p, odd, fam, extra = {}) => ({ key, group, label, p, odd: shown(odd, fam !== 'win'), raw: odd, fam, ...extra });
  const G = [];
  G.push({ t: 'გამარჯვებული', items: [it('w0', 'გამარჯვებული', A, r.p, o2('ml', 0), 'win', { side: 0 }), it('w1', 'გამარჯვებული', B, 1 - r.p, o2('ml', 1), 'win', { side: 1 })] });
  const M = ['KO/TKO', 'Submission', 'Decision'], MK = ['ko', 'sub', 'dec'];
  G.push({ t: 'მეთოდი', items: [0, 1].flatMap(s => M.map((m, k) => it(`m${s}${k}`, 'მეთოდი', `${s ? B : A} — ${m}`, r.m[s * 3 + k], o2(MK[k], s), 'meth', { side: s, mk: MK[k] }))) });
  G.push({ t: 'ფინიში თუ დისტანცია', items: [it('fin', 'ფინიში თუ დისტანცია', 'ფინიში (KO ან Submission)', r.fin, null, 'fin'), it('dist', 'ფინიში თუ დისტანცია', 'დისტანცია — მსაჯების გადაწყვეტილება', 1 - r.fin, null, 'dist')] });
  G.push({ t: 'გამარჯვება ფინიშით', items: [0, 1].map(s => it(`fw${s}`, 'გამარჯვება ფინიშით', `${s ? B : A} — ფინიშით`, r.m[s * 3] + r.m[s * 3 + 1], null, 'finw', { side: s })) });
  const ou = od.ou || [];
  G.push({ t: 'რაუნდების ტოტალი', items: Object.entries(r.ou).flatMap(([L, pu]) => {
    const has = ou[0] != null && String(ou[0]) === L;
    return [it(`o${L}`, 'რაუნდების ტოტალი', `მეტი ${L} რაუნდი`, 1 - pu, has ? ou[1] : null, 'over', { line: +L }), it(`u${L}`, 'რაუნდების ტოტალი', `ნაკლები ${L} რაუნდი`, pu, has ? ou[2] : null, 'under', { line: +L })]; }) });
  G.push({ t: 'რომელ რაუნდში დასრულდება', items: [...r.rnd.map((p, i) => it(`r${i + 1}`, 'რომელ რაუნდში დასრულდება', `${i + 1}-ე რაუნდში (ფინიში)`, p, null, 'rnd', { rd: i + 1 })), it('rdist', 'რომელ რაუნდში დასრულდება', 'დისტანციას გაივლის', 1 - r.fin, null, 'dist')] });
  for (const g of G) for (const x of g.items) if (!x.odd) x.est = estOdd(Math.max(0.01, x.p), x.fam !== 'win');
  return G;
}
// AI ფსონები: 70%+ · მხოლოდ ბაზრები, რომლებიც ისტორიაზე კალიბრირებულია (2023+ შემოწმება)
function aiPicks(f) {
  const G = markets(f); if (!G) return [];
  const all = G.flatMap(g => g.items);
  const out = [];
  for (const x of all) {
    if (x.p < MIN) continue;
    if (!['win', 'over', 'fin', 'dist'].includes(x.fam)) continue;   // „ნაკლები რაუნდი“ 2023+ ზედმეტად ოპტიმისტური აღმოჩნდა
    if (x.key === 'rdist') continue;
    const odd = x.odd || x.est; if (odd < MIN_ODD) continue;
    out.push(x);
  }
  // ტოტალებიდან ვტოვებთ ყველაზე მაღალ ხაზს
  const ov = out.filter(x => x.fam === 'over'); if (ov.length > 1) { const best = ov.reduce((a, b) => b.line > a.line ? b : a); for (const x of ov) if (x !== best) out.splice(out.indexOf(x), 1); }
  return out.sort((a, b) => b.p - a.p);
}
// შედეგის შემოწმება
const done = f => f.w != null;
const dur = f => ((f.mr || 1) - 1) * 300 + (f.mc || 0);
function check(f, x) {
  if (!done(f) || !f.m) return null;
  const m = (f.m || '').toLowerCase(), nc = m.includes('no contest');
  if (nc) return null;
  const fin = !m.startsWith('decision') && !m.includes('draw'), meth = m.includes('sub') ? 'sub' : m.startsWith('decision') ? 'dec' : m.includes('draw') ? 'draw' : 'ko';
  switch (x.fam) {
    case 'win': return f.w === x.side;
    case 'meth': return f.w === x.side && meth === x.mk;
    case 'fin': return fin;
    case 'dist': return !fin;
    case 'finw': return fin && f.w === x.side;
    case 'over': return dur(f) >= x.line * 300;
    case 'under': return dur(f) < x.line * 300;
    case 'rnd': return fin && f.mr === x.rd;
  }
  return null;
}

// -------------------------------------------------- 🧾 ბილეთი (საერთოა ფეხბურთთან)
const TK = { legs: [] };
const loadTK = () => { try { TK.legs = JSON.parse(localStorage.getItem('ss_ticket') || '[]'); } catch (e) { TK.legs = []; } };
loadTK();
const saveTK = () => { try { localStorage.setItem('ss_ticket', JSON.stringify(TK.legs)); } catch (e) { } renderTicket(); };
const legKey = l => l.fid + '|' + l.group + '|' + l.label;
const addBtn = (f, x) => { const k = f.i + '|' + x.group + '|' + x.label, on = TK.legs.some(l => legKey(l) === k);
  return `<button class="addb ${on ? 'on' : ''}" data-act="tk" data-fid="${f.i}" data-key="${esc(x.key)}" title="${on ? 'ბილეთიდან ამოღება' : 'ბილეთში დამატება'}">${on ? '✓' : '+'}</button>`; };
function toggleLeg(fid, key) {
  const f = D.byId[fid]; const x = (markets(f) || []).flatMap(g => g.items).find(i => i.key === key); if (!x) return;
  const k = fid + '|' + x.group + '|' + x.label, i = TK.legs.findIndex(l => legKey(l) === k);
  if (i >= 0) TK.legs.splice(i, 1);
  else TK.legs.push({ sport: 'mma', fid, key, group: x.group, label: x.label, pick: x.label, title: `${f.n[0]} – ${f.n[1]}`, t: f.t, comp: '🥊 ' + (D.events[f.e]?.[0] || 'UFC'), url: `mma.html#/f/${fid}`, fam: 'mma_' + x.fam, p: x.p, odd: x.odd || null });
  saveTK();
}
function syncResults() {
  let ch = false;
  for (const l of TK.legs) if (l.sport === 'mma') { const f = D.byId[l.fid]; if (!f) continue; const x = (markets(f) || []).flatMap(g => g.items).find(i => i.key === l.key); if (!x) continue; const r = check(f, x); if (r != null && l.res !== r) { l.res = r; ch = true; } }
  if (ch) try { localStorage.setItem('ss_ticket', JSON.stringify(TK.legs)); } catch (e) { }
}
function renderTicket() {
  let el = $('#ticket'); if (!el) { el = document.createElement('div'); el.id = 'ticket'; document.body.appendChild(el); }
  const L = TK.legs; if (!L.length) { el.innerHTML = ''; el.className = ''; return; }
  const open = el.classList.contains('open');
  const P0 = L.reduce((s, l) => s * l.p, 1), O = L.reduce((s, l) => s * (l.odd || 1 / l.p), 1), est = L.some(l => !l.odd);
  el.className = open ? 'open' : '';
  el.innerHTML = `<button class="tkbtn" data-act="tkopen">🧾 ბილეთი <b>${L.length}</b> · ${P(P0)} · ${est ? '~' : ''}${O.toFixed(2)}</button>
    <div class="tkbody"><div class="tkhead"><h3>🧾 ჩემი ბილეთი</h3><button class="btn sm" data-act="tkclear">გასუფთავება</button><button class="btn sm" data-act="tkopen">✕</button></div>
    ${L.map(l => { const isM = l.sport === 'mma', t = l.t ? Date.parse(l.t) : null, url = isM ? '#/f/' + l.fid : './#/m/' + l.fid;
      return `<div class="tleg"><a href="${url}"><small>${t ? dlabel(t) + ' ' + hhmm(t) + ' · ' : ''}${esc(l.comp || (isM ? '🥊 MMA' : '⚽ ფეხბურთი'))}</small><b>${esc(l.title || '⚽ ფეხბურთი')}</b><span>${esc(l.pick)}</span></a>
      <span class="pct ${pcls(l.p)}">${P(l.p)}</span><span class="odd">${l.odd ? l.odd.toFixed(2) : '~' + (1 / l.p).toFixed(2)}</span><span>${l.res == null ? '' : l.res ? '✅' : '❌'}</span>
      <button class="addb on" data-act="tkdel" data-k="${esc(legKey(l))}" title="ამოღება">✕</button></div>`; }).join('')}
    <div class="tsum"><span>ერთიანი ალბათობა <b>${P(P0)}</b></span><span>ჯამური კოეფ. <b>${est ? '~' : ''}${O.toFixed(2)}</b></span><span>სამართლიანი კოეფ. <b>${(1 / P0).toFixed(2)}</b></span></div>
    ${P0 < 0.3 ? `<div class="tw bad">⚠️ ბილეთი მხოლოდ ${P(P0)}-ით დაჯდება — ზედმეტად გრძელია.</div>` : P0 < 0.5 ? `<div class="tw mid">ბილეთი ${P(P0)}-ით დაჯდება — საშუალო რისკი.</div>` : ''}
    <div class="mut small">ფეხბურთის და MMA-ს ფსონები ერთ ბილეთშია. გაყოფის ვარიანტებს ფეხბურთის გვერდზე ნახავ.</div></div>`;
}

// -------------------------------------------------- ჩატვირთვა
async function j(url) { const r = await fetch(url + '?v=' + Math.floor(Date.now() / 6e5)); if (!r.ok) throw new Error(url); return r.json(); }
async function boot() {
  $('#view').innerHTML = '<div class="loading">იტვირთება…</div>';
  const y = new Date().getFullYear();
  const files = await Promise.all([y - 1, y, y + 1].map(Y => j(`data/mma/fights_${Y}.json`).catch(() => [])));
  D.fights = files.flat().filter(f => !['STATUS_CANCELED', 'STATUS_POSTPONED'].includes(f.st));
  for (const f of D.fights) { f.tt = Date.parse(f.t); D.byId[f.i] = f; for (const a of f.o) (D.byFighter[a] ||= []).push(f); }
  const [ev, fr, md] = await Promise.all([j('data/mma/events.json'), j('data/mma/fighters.json'), j('data/mma/model.json')]);
  D.events = ev; D.fr = fr; D.M = md.fights; D.prof = md.fighters; D.rep = md.report; D.cdf = md.fin_cdf;
  syncResults(); renderTicket(); sidebar();
  window.addEventListener('hashchange', render);
  window.addEventListener('storage', e => { if (e.key === 'ss_ticket') { loadTK(); renderTicket(); } });
  render();
}

// -------------------------------------------------- დამხმარე
const evName = id => D.events[id]?.[0] || 'UFC';
const fAge = (id, t) => { const d = D.fr[id]?.[2]; if (!d) return null; return Math.floor((t - Date.parse(d)) / 31557600000); };
const flagOf = (f, s) => f.fl?.[s] ? `<i class="flag" title="${esc(f.fl[s])}">${esc(f.fl[s].slice(0, 3).toUpperCase())}</i>` : '';
const nameLink = (f, s) => `<a href="#/a/${f.o[s]}">${esc(f.n[s])}</a>`;
function eventsList(future) {
  const by = {};
  for (const f of D.fights) { if (future ? done(f) : !done(f)) continue; (by[f.e] ||= []).push(f); }
  return Object.entries(by).map(([e, fs]) => ({ e, fs: sortCard(e, fs), t: Math.min(...fs.map(f => f.tt)) }))
    .sort((a, b) => future ? a.t - b.t : b.t - a.t);
}
// ძირითადი ბრძოლა (ღონისძიების სახელში მოხსენიებული) — პირველი, დანარჩენი დაწყების დროით (ბოლოდან)
function sortCard(e, fs) {
  const nm = (evName(e).split(':').pop() || '').toLowerCase();
  const main = f => f.n.filter(n => nm.includes((n.split(' ').pop() || '').toLowerCase())).length;
  return fs.sort((a, b) => main(b) - main(a) || b.tt - a.tt || +b.i - +a.i);
}
function sidebar() {
  const up = eventsList(true).slice(0, 8), past = eventsList(false).slice(0, 12);
  $('#side').innerHTML = `<div class="sgroup">მომავალი</div>${up.map(x => `<a href="#/e/${x.e}" data-e="${x.e}">🥊 <span>${esc(evName(x.e))}<br><small class="mut">${dlabel(x.t)}</small></span></a>`).join('')}
    <div class="sgroup">ბოლო ღონისძიებები</div>${past.map(x => `<a href="#/e/${x.e}" data-e="${x.e}">✅ <span>${esc(evName(x.e))}<br><small class="mut">${dlabel(x.t)}</small></span></a>`).join('')}`;
}

// -------------------------------------------------- ბრძოლის სტრიქონი
function fightRow(f) {
  const r = D.M[f.i], picks = aiPicks(f), top = picks[0], c1 = top ? check(f, top) : null;
  const od = f.od || {}, ml = od.ml || [];
  const res = done(f) ? `<span class="sc mma">${f.w === 0 ? '<b class="okc">W</b>' : f.w === 1 ? '<b class="noc">L</b>' : '<b>—</b>'}<b>${esc(MSHORT(f.m))}${f.mr ? ' R' + f.mr : ''}</b></span>` : `<span class="sc mma"><small>${f.r === 5 ? '5 რაუნდი' : '3 რაუნდი'}</small></span>`;
  return `<a class="mrow mma" href="#/f/${f.i}">
    <span class="tm">${done(f) ? dlabel(f.tt) : hhmm(f.tt)}<small>${esc(wcName(f.wc))}</small></span>
    <span class="teams"><span class="${f.w === 0 ? 'win' : ''}">${flagOf(f, 0)}${esc(f.n[0])} <small class="mut">${esc(f.rec?.[0] || '')}</small></span><span class="${f.w === 1 ? 'win' : ''}">${flagOf(f, 1)}${esc(f.n[1])} <small class="mut">${esc(f.rec?.[1] || '')}</small></span></span>
    ${res}
    <span class="odds">${r ? `<i class="${pcls(r.p)}">1 <b>${P(r.p)}</b>${ml[0] ? `<small>${shown(ml[0]).toFixed(2)}</small>` : ''}</i><i class="${pcls(1 - r.p)}">2 <b>${P(1 - r.p)}</b>${ml[1] ? `<small>${shown(ml[1]).toFixed(2)}</small>` : ''}</i>` : ''}</span>
    <span class="best">${top ? `<span class="chip ${pcls(top.p)}">${esc(top.label)} · ${P(top.p)} · ${top.odd ? `<b>${top.odd.toFixed(2)}</b>` : '~' + top.est.toFixed(2)}</span>${c1 == null ? '' : c1 ? ' ✅' : ' ❌'}<small>${picks.length > 1 ? `+${picks.length - 1} ფსონი` : ''}</small>` : `<small class="mut">${Math.round(MIN * 100)}%+ ფსონი არ არის</small>`}</span>
  </a>`;
}
function pickRow(f, x) {
  const c = check(f, x);
  return `<a class="pickrow" href="#/f/${f.i}"><span class="tm">${addBtn(f, x)}${hhmm(f.tt)}</span><span class="pm">${esc(f.n[0])} – ${esc(f.n[1])}<small>${esc(evName(f.e))} · ${esc(wcName(f.wc))}</small></span>
    <span class="pk">${esc(x.label)}<small>${esc(x.group)}</small></span><span class="pct ${pcls(x.p)}">${P(x.p)}</span><span class="odd">${x.odd ? x.odd.toFixed(2) : '~' + x.est.toFixed(2)}</span>${c == null ? '<span class="ck"></span>' : `<span class="ck ${c ? 'ok' : 'no'}">${c ? '✅' : '❌'}</span>`}</a>`;
}
const bookSel = () => `<label class="booksel">კოეფიციენტები: <select id="bookSel"><option value="cb"${BOOK.mode === 'cb' ? ' selected' : ''}>Crystalbet (შეფასება)</option><option value="raw"${BOOK.mode !== 'cb' ? ' selected' : ''}>DraftKings (ორიგინალი)</option></select></label>`;

// -------------------------------------------------- მთავარი
function home() {
  const up = eventsList(true), past = eventsList(false);
  let h = `<div class="head"><h1>🥊 UFC</h1><div class="seg">${[['cards', 'ბრძოლები'], ['picks', '🤖 AI ფსონები'], ['res', 'შედეგები']].map(([k, t]) => `<button data-act="home" data-v="${k}" class="${ST.home === k ? 'on' : ''}">${t}</button>`).join('')}</div>${bookSel()}</div>`;
  if (ST.home === 'picks') {
    const list = [];
    for (const x of up.slice(0, 3)) for (const f of x.fs) for (const p of aiPicks(f)) list.push([f, p]);
    list.sort((a, b) => b[1].p - a[1].p);
    h += `<div class="note">🤖 AI ფსონები — ${Math.round(MIN * 100)}%+ ალბათობით, კოეფ. ${MIN_ODD}+. 2023–2026 წლების ${D.rep.picks_2023?.all?.n || ''} ასეთი ფსონიდან გამართლდა <b>${P(D.rep.picks_2023?.all?.hit)}</b>. „ნაკლები რაუნდი“ და მეთოდი აქ არ შედის — ისტორიაზე ნაკლებად ზუსტი აღმოჩნდა.</div>`;
    return h + (list.length ? `<div class="card">${list.map(([f, p]) => pickRow(f, p)).join('')}</div>` : '<div class="empty">მომავალ ღონისძიებებზე 70%+ ფსონი ჯერ არ არის</div>');
  }
  const evs = ST.home === 'res' ? past.slice(0, 6) : up.slice(0, 4);
  if (!evs.length) return h + '<div class="empty">ღონისძიებები ვერ მოიძებნა</div>';
  for (const x of evs) h += eventCard(x);
  return h;
}
function eventCard(x) {
  const fs = x.fs;
  let hits = [];
  for (const f of fs) for (const p of aiPicks(f)) { const c = check(f, p); if (c != null) hits.push(c); }
  return `<div class="card"><div class="chead"><a href="#/e/${x.e}"><b>${esc(evName(x.e))}</b></a><span class="mut">${dfull(x.t)}</span>${hits.length ? `<span class="mut">AI ფსონები: <b>${hits.filter(Boolean).length}/${hits.length}</b></span>` : ''}</div>${fs.map(fightRow).join('')}</div>`;
}
function eventView(e) {
  const fs = D.fights.filter(f => f.e === e); if (!fs.length) return '<div class="empty">ღონისძიება ვერ მოიძებნა</div>';
  sortCard(e, fs);
  return `<div class="head"><h1>🥊 ${esc(evName(e))}</h1>${bookSel()}</div>` + eventCard({ e, fs, t: Math.min(...fs.map(f => f.tt)) });
}

// -------------------------------------------------- ბრძოლის გვერდი
function fightView(id) {
  const f = D.byId[id]; if (!f) return '<div class="empty">ბრძოლა ვერ მოიძებნა</div>';
  const r = D.M[f.i]; const tab = ST.tab.f || 'ov';
  const res = done(f) ? `<div class="mscore">${f.w === -1 ? 'ფრე / NC' : `🏆 ${esc(f.n[f.w])}`} · ${esc(f.m || '')}${f.md ? ` (${esc(f.md)})` : ''}${f.mr ? ` · ${f.mr} რაუნდი, ${clock(f.mc)}` : ''}</div>` : '';
  let h = `<div class="mhead"><small class="mut"><a href="#/e/${f.e}">${esc(evName(f.e))}</a> · ${dfull(f.tt)} · ${esc(wcName(f.wc))} · ${f.r} რაუნდი</small>
    <div class="mteams mma"><a href="#/a/${f.o[0]}" class="${f.w === 0 ? 'win' : ''}">${flagOf(f, 0)}<b>${esc(f.n[0])}</b><small>${esc(f.rec?.[0] || '')}</small></a><span class="vs">VS</span><a href="#/a/${f.o[1]}" class="${f.w === 1 ? 'win' : ''}">${flagOf(f, 1)}<b>${esc(f.n[1])}</b><small>${esc(f.rec?.[1] || '')}</small></a></div>${res}
    ${r ? `<div class="bar3 two"><i style="width:${r.p * 100}%">${P(r.p)}</i><i style="width:${(1 - r.p) * 100}%">${P(1 - r.p)}</i></div>` : ''}</div>`;
  h += `<div class="tabs">${[['ov', 'მიმოხილვა'], ['mk', 'ყველა ბაზარი'], ['cmp', 'შედარება'], ['form', 'ფორმა'], ['num', '🔢 ნუმეროლოგია']].map(([k, t]) => `<button data-act="tab" data-k="f" data-v="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  if (!r) return h + '<div class="empty">ამ ბრძოლისთვის პროგნოზი ჯერ არ არის</div>';
  if (tab === 'ov') h += overview(f, r);
  if (tab === 'mk') h += allMarkets(f);
  if (tab === 'cmp') h += compare(f);
  if (tab === 'form') h += `<div class="grid2">${[0, 1].map(s => `<div class="card"><h3><a href="#/a/${f.o[s]}">${esc(f.n[s])}</a></h3>${historyTable(f.o[s], f.tt)}</div>`).join('')}</div>`;
  if (tab === 'num') h += numerology(f);
  return h;
}
function overview(f, r) {
  const picks = aiPicks(f), [A, B] = f.n;
  const fav = r.p >= 0.5 ? 0 : 1, pf = Math.max(r.p, 1 - r.p);
  let h = `<div class="grid2"><div class="card"><h3>🤖 AI ფსონები (${Math.round(MIN * 100)}%+)</h3>${picks.length ? picks.map(p => { const c = check(f, p);
    return `<div class="pick"><span>${addBtn(f, p)}</span><span><b>${esc(p.label)}</b><small>${esc(p.group)}</small></span><span class="pct ${pcls(p.p)}">${P(p.p)}</span><span class="odd">${p.odd ? p.odd.toFixed(2) : '~' + p.est.toFixed(2)}</span><span>${c == null ? '' : c ? '✅' : '❌'}</span></div>`; }).join('') : '<div class="mut">70%+ ფსონი არ არის — ბრძოლა თანაბარია ან ბაზრები ნაკლებად პროგნოზირებადი.</div>'}</div>
    <div class="card"><h3>📊 შედეგის ალბათობები</h3><table class="tbl"><thead><tr><th></th><th>KO/TKO</th><th>Sub</th><th>Decision</th><th>სულ</th></tr></thead><tbody>
    ${[0, 1].map(s => `<tr><td><b>${esc(f.n[s])}</b></td>${[0, 1, 2].map(k => `<td class="${pcls(r.m[s * 3 + k])}">${P(r.m[s * 3 + k])}</td>`).join('')}<td><b>${P(s ? 1 - r.p : r.p)}</b></td></tr>`).join('')}
    </tbody></table><p class="small">ფინიში (KO ან Sub): <b>${P(r.fin)}</b> · დისტანცია: <b>${P(1 - r.fin)}</b>${r.mk ? ` · ბუკმეკერი: ${esc(A)} <b>${P(r.mk)}</b>, მოდელი მარტო: <b>${P(r.pm)}</b>` : ''}</p></div></div>`;
  h += `<div class="card"><h3>📝 ანალიზი</h3>${explain(f, r).map(t => `<p>${t}</p>`).join('')}</div>`;
  return h;
}
function explain(f, r) {
  const [A, B] = f.n, a = D.prof[f.o[0]] || {}, b = D.prof[f.o[1]] || {}, out = [];
  const fav = r.p >= 0.5 ? 0 : 1, N = f.n[fav], pf = Math.max(r.p, 1 - r.p);
  out.push(pf >= 0.7 ? `<b>${esc(N)}</b> აშკარა ფავორიტია (${P(pf)}).` : pf >= 0.58 ? `<b>${esc(N)}</b> მცირედ ფავორიტია (${P(pf)}).` : `ბრძოლა თითქმის თანაბარია (${P(r.p)} – ${P(1 - r.p)}).`);
  const bits = [];
  if (r.ra) bits.push(`რეიტინგი ${r.ra[0]} – ${r.ra[1]}`);
  const ageA = fAge(f.o[0], f.tt), ageB = fAge(f.o[1], f.tt);
  if (ageA && ageB && Math.abs(ageA - ageB) >= 4) bits.push(`ასაკი ${ageA} – ${ageB} (${ageA < ageB ? esc(A) : esc(B)} ${Math.abs(ageA - ageB)} წლით ახალგაზრდაა)`);
  const ra = D.fr[f.o[0]]?.[4], rb = D.fr[f.o[1]]?.[4];
  if (ra && rb && Math.abs(ra - rb) >= 3) bits.push(`მკლავი ${cm(ra)} – ${cm(rb)}`);
  if (a.slpm != null && b.slpm != null) bits.push(`ზუსტი დარტყმები წუთში ${a.slpm} – ${b.slpm}, იღებს ${a.sapm} – ${b.sapm}`);
  if ((a.td15 || 0) + (b.td15 || 0) >= 1.5) bits.push(`ჩამოგდებები 15 წუთში ${a.td15} – ${b.td15}`);
  if (bits.length) out.push(bits.join(' · ') + '.');
  const fr = (x, n) => x.n ? `${esc(n)}: მოგებები KO ${x.wk}, Sub ${x.ws}, Dec ${x.wd}; წაგებები KO ${x.lk}, Sub ${x.ls}, Dec ${x.ld} (UFC, 2014+)` : `${esc(n)}: UFC-ში დებიუტია`;
  out.push(fr(a, A) + '. ' + fr(b, B) + '.');
  out.push(r.fin >= 0.6 ? `ფინიშის შანსი მაღალია (${P(r.fin)}) — ${r.ko >= r.sub ? 'უფრო KO/TKO' : 'უფრო მტკივნეული ილეთი (Submission)'}.` : r.fin <= 0.42 ? `დიდი ალბათობით მსაჯებამდე მივა (${P(1 - r.fin)}).` : `ფინიში და დისტანცია თითქმის თანაბარია (ფინიში ${P(r.fin)}).`);
  const lay = (id) => { const p = D.prof[id]; return p?.last ? Math.round((f.tt - Date.parse(p.last)) / 864e5) : null; };
  const la = lay(f.o[0]), lb = lay(f.o[1]);
  if (!done(f) && ((la && la > 400) || (lb && lb > 400))) out.push(`ხანგრძლივი პაუზა: ${la > 400 ? `${esc(A)} — ${Math.round(la / 30)} თვე` : ''}${la > 400 && lb > 400 ? ', ' : ''}${lb > 400 ? `${esc(B)} — ${Math.round(lb / 30)} თვე` : ''}.`);
  if (r.mk) out.push(`ბუკმეკერი ${esc(A)}-ს ${P(r.mk)}-ს აძლევს, ჩვენი მოდელი მარტო — ${P(r.pm)}. საბოლოო ალბათობაში ბაზარს დიდი წონა აქვს: UFC-ში ბუკმეკერის კოეფიციენტი ისტორიულად ყველაზე ზუსტი მაჩვენებელია.`);
  return out;
}
function allMarkets(f) {
  const G = markets(f);
  return `<div class="mgrid">${G.map(g => `<div class="card"><h3>${esc(g.t)}</h3>${g.items.map(x => { const c = check(f, x);
    return `<div class="mi"><span>${addBtn(f, x)}</span><span>${esc(x.label)}</span><span class="pct ${pcls(x.p)}">${P(x.p)}</span><span class="odd">${x.odd ? x.odd.toFixed(2) : '<small class="mut">~' + x.est.toFixed(2) + '</small>'}</span><span>${c == null ? '' : c ? '✅' : '❌'}</span></div>`; }).join('')}</div>`).join('')}</div>
    <div class="mut small">„~“ — ბუკმეკერის კოეფიციენტი API-ში არ არის, ნაჩვენებია შეფასება. „ნაკლები რაუნდი“: ისტორიაზე 70%+ ასეთი ფსონები ~65%-ით გამართლდა, ამიტომ AI ფსონებში არ შედის.</div>`;
}
function statRows(a, b, fa, fb, f) {
  const row = (t, x, y, better) => { const bx = better && x != null && y != null ? (better > 0 ? x > y : x < y) : false, by = better && x != null && y != null ? (better > 0 ? y > x : y < x) : false;
    return `<tr><td class="${bx ? 'okc' : ''}">${x ?? '—'}</td><th>${t}</th><td class="${by ? 'okc' : ''}">${y ?? '—'}</td></tr>`; };
  const pc = v => v == null ? null : Math.round(v * 100) + '%';
  const ag = s => fAge(f.o[s], f.tt);
  return [row('ასაკი', ag(0), ag(1), -1), row('სიმაღლე', cm(fa[3]), cm(fb[3])), row('მკლავი', cm(fa[4]), cm(fb[4])),
    row('რეიტინგი', a.r, b.r, 1), row('UFC ბრძოლები (2014+)', a.n ?? 0, b.n ?? 0, 1), row('UFC რეკორდი', a.n ? `${a.w}-${a.l}` : '—', b.n ? `${b.w}-${b.l}` : '—'),
    row('მოგება KO / Sub / Dec', a.n ? `${a.wk} / ${a.ws} / ${a.wd}` : '—', b.n ? `${b.wk} / ${b.ws} / ${b.wd}` : '—'), row('წაგება KO / Sub / Dec', a.n ? `${a.lk} / ${a.ls} / ${a.ld}` : '—', b.n ? `${b.lk} / ${b.ls} / ${b.ld}` : '—'),
    row('ზუსტი დარტყმა წუთში', a.slpm, b.slpm, 1), row('იღებს წუთში', a.sapm, b.sapm, -1), row('დარტყმის სიზუსტე', pc(a.sacc), pc(b.sacc)), row('დარტყმისგან დაცვა', pc(a.sdef), pc(b.sdef)),
    row('ჩამოგდება 15 წთ-ში', a.td15, b.td15, 1), row('ჩამოგდების სიზუსტე', pc(a.tdacc), pc(b.tdacc)), row('ჩამოგდებისგან დაცვა', pc(a.tddef), pc(b.tddef)),
    row('Sub ცდა 15 წთ-ში', a.sub15, b.sub15, 1), row('ნოკდაუნი 15 წთ-ში', a.kd15, b.kd15, 1), row('კონტროლი ბრძოლაში', a.ctrl != null ? clock(a.ctrl) : null, b.ctrl != null ? clock(b.ctrl) : null),
    row('საშ. ბრძოლის ხანგრძლივობა', a.avgt != null ? clock(a.avgt) : null, b.avgt != null ? clock(b.avgt) : null), row('დარბაზი', esc(fa[7] || '—'), esc(fb[7] || '—'))].join('');
}
function compare(f) {
  const a = D.prof[f.o[0]] || {}, b = D.prof[f.o[1]] || {}, fa = D.fr[f.o[0]] || [], fb = D.fr[f.o[1]] || [];
  return `<div class="card"><table class="tbl cmp"><thead><tr><th>${esc(f.n[0])}</th><th></th><th>${esc(f.n[1])}</th></tr></thead><tbody>${statRows(a, b, fa, fb, f)}</tbody></table>
    <div class="mut small">სტატისტიკა — UFC ბრძოლები 2014 წლიდან (ESPN). მწვანე — უკეთესი მაჩვენებელი.</div></div>`;
}
function historyTable(id, before) {
  const fs = (D.byFighter[id] || []).filter(f => done(f) && f.tt < before).sort((a, b) => b.tt - a.tt);
  const prof = D.prof[id];
  const rows = fs.length ? fs.slice(0, 10).map(f => { const s = f.o.indexOf(id), o = 1 - s, res = f.w === -1 ? 'D' : f.w === s ? 'W' : 'L';
    return [dlabel(f.tt) + ' ' + new Date(f.tt).getFullYear(), f.o[o], f.n[o], res, MSHORT(f.m), f.mr, f.mc, f.i]; })
    : (prof?.h || []).map(x => [x[0], x[1], x[2], x[3], x[4] === 'ko' ? 'KO/TKO' : x[4] === 'sub' ? 'Sub' : x[4] === 'dec' ? 'Dec' : x[4], x[5], x[6], x[7]]);
  if (!rows.length) return '<div class="mut">UFC-ში წინა ბრძოლა არ აქვს (დებიუტი).</div>';
  return `<table class="tbl"><thead><tr><th>თარიღი</th><th>მეტოქე</th><th></th><th>მეთოდი</th><th>რაუნდი</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x[0])}</td><td><a href="#/a/${x[1]}">${esc(x[2])}</a></td><td><b class="${x[3] === 'W' ? 'okc' : x[3] === 'L' ? 'noc' : ''}">${x[3]}</b></td><td>${D.byId[x[7]] ? `<a href="#/f/${x[7]}">${esc(x[4])}</a>` : esc(x[4])}</td><td>${x[5] ? `R${x[5]} ${clock(x[6])}` : ''}</td></tr>`).join('')}</tbody></table>`;
}

// -------------------------------------------------- 🔢 ნუმეროლოგია
const nTag = (r, s) => r ? `<span class="nn${s > 0 ? ' p' : s < 0 ? ' n' : ''}${r.v > 9 ? ' m' : ''}${r.k16 ? ' k' : ''}" title="${esc(MEAN[r.v]?.name || '')}">${esc(r.t)}</span>` : '—';
const sTag = s => s == null ? '—' : `<b class="${s > 0 ? 'okc' : s < 0 ? 'noc' : 'mut'}">${s > 0 ? '+' : ''}${s}</b>`;
function numOf(id, t) {
  const dob = D.fr[id]?.[2]; if (!dob) return null;
  const yr = +tbDate(t).slice(0, 4), lp = lifePath(dob), py = personalYear(dob, yr);
  const b = base(dob.split('-').reverse().join('.')), d = dayBase(tbDate(t));
  return { dob, lp, py, b, day: combine(b, d), year: combine(b, base(String(yr))), s: score(lp, 'player', 'lp') + score(py, 'player', 'py') };
}
function numerology(f) {
  const N = [0, 1].map(s => numOf(f.o[s], f.tt)), d = dayBase(tbDate(f.tt));
  let h = `<div class="card"><p>ბრძოლის დღე: <b>${tbDate(f.tt).split('-').reverse().join('.')}</b> → დღის რიცხვი <b>${esc(d.t)}</b></p>`;
  if (N[0] && N[1]) { const diff = N[0].s - N[1].s; h += `<p>ნუმეროლოგიური ბალანსი: ${esc(f.n[0])} ${sTag(N[0].s)} · ${esc(f.n[1])} ${sTag(N[1].s)} → ${diff === 0 ? 'თანაბარი' : `უპირატესობა: <b>${esc(f.n[diff > 0 ? 0 : 1])}</b>`}.</p>`; }
  h += `<div class="mut small">პროცენტებზე გავლენა არ აქვს (ფეხბურთზე შემოწმებით ნუმეროლოგიურმა ბალანსმა შედეგი ვერ იწინასწარმეტყველა).</div></div><div class="grid2">`;
  for (const s of [0, 1]) { const n = N[s]; h += `<div class="card"><h3><a href="#/a/${f.o[s]}">${esc(f.n[s])}</a></h3>${n ? numCard(n) : '<div class="mut">დაბადების თარიღი უცნობია</div>'}</div>`; }
  return h + '</div>';
}
function numCard(n) {
  const M1 = MEAN[n.lp.v], M2 = MEAN[n.py.v === 33 ? 6 : n.py.v];
  return `<p>დაბადება: <b>${n.dob.split('-').reverse().join('.')}</b> → <b>${esc(n.b?.t || '')}</b> · დღე: <b class="dg">${esc(n.day)}</b> · წელი: <b class="yr">${esc(n.year)}</b></p>
    <div class="kgrid"><div><span>Life Path</span><b>${nTag(n.lp, score(n.lp, 'player', 'lp'))}</b></div><div><span>პირადი წელი</span><b>${nTag(n.py, score(n.py, 'player', 'py'))}</b></div><div><span>ქულა</span><b>${sTag(n.s)}</b></div></div>
    <p><b>Life Path ${esc(n.lp.t)} — ${esc(M1.name)}:</b> ${esc(M1.mine)} <span class="mut">${esc(M1.cl)}</span></p>
    <p><b>პირადი წელი ${esc(n.py.t)} — ${esc(M2.name)}:</b> ${esc(M2.mine)} <span class="mut">${esc(M2.py)}</span>${n.py.k16 ? ` <span class="noc">${esc(K16)}</span>` : ''}</p>`;
}

// -------------------------------------------------- მებრძოლი
function fighterView(id) {
  const fr = D.fr[id], p = D.prof[id] || {}; if (!fr) return '<div class="empty">მებრძოლი ვერ მოიძებნა</div>';
  const now = Date.now(), next = (D.byFighter[id] || []).filter(f => !done(f)).sort((a, b) => a.tt - b.tt)[0];
  const n = numOf(id, next ? next.tt : now);
  let h = `<div class="head"><h1>🥊 ${esc(fr[0])}${fr[1] ? ` <small class="mut">„${esc(fr[1])}“</small>` : ''}</h1></div>
    <div class="card"><div class="kgrid"><div><span>ასაკი</span><b>${fAge(id, now) ?? '—'}</b></div><div><span>სიმაღლე</span><b>${cm(fr[3])}</b></div><div><span>მკლავი</span><b>${cm(fr[4])}</b></div><div><span>წონა</span><b>${esc(wcName(fr[5]) || '—')}</b></div>
    <div><span>ქვეყანა</span><b>${esc(fr[6] || '—')}</b></div><div><span>დარბაზი</span><b>${esc(fr[7] || '—')}</b></div><div><span>რეიტინგი</span><b>${p.r ?? '—'}</b></div><div><span>UFC (2014+)</span><b>${p.n ? `${p.w}-${p.l}` : '—'}</b></div></div>
    ${next ? `<p>შემდეგი ბრძოლა: <a href="#/f/${next.i}"><b>${esc(next.n[next.o.indexOf(id) ? 0 : 1])}</b> — ${dfull(next.tt)}</a></p>` : ''}</div>`;
  if (p.n) h += `<div class="card"><h3>📊 სტატისტიკა</h3><div class="kgrid">${[['ზუსტი დარტყმა/წთ', p.slpm], ['იღებს/წთ', p.sapm], ['სიზუსტე', p.sacc != null ? P(p.sacc) : '—'], ['დაცვა', p.sdef != null ? P(p.sdef) : '—'], ['ჩამოგდება/15წთ', p.td15], ['ჩამოგდ. დაცვა', p.tddef != null ? P(p.tddef) : '—'], ['Sub ცდა/15წთ', p.sub15], ['მოგება KO/Sub/Dec', `${p.wk}/${p.ws}/${p.wd}`]].map(([a, b]) => `<div><span>${a}</span><b>${b ?? '—'}</b></div>`).join('')}</div></div>`;
  h += `<div class="card"><h3>ბოლო ბრძოლები</h3>${historyTable(id, now + 864e5)}</div>`;
  if (n) h += `<div class="card"><h3>🔢 ნუმეროლოგია${next ? ' (შემდეგი ბრძოლის წლისთვის)' : ''}</h3>${numCard(n)}</div>`;
  return h;
}

// -------------------------------------------------- სიზუსტე
function accView() {
  const R = D.rep.picks_2023 || {};
  const nm = { all: 'ყველა AI ფსონი', winner: 'გამარჯვებული', over: 'მეტი რაუნდი', finish: 'ფინიში', decision: 'დისტანცია' };
  let h = `<div class="head"><h1>📈 სიზუსტე — UFC</h1></div><div class="card"><h3>ისტორიული შემოწმება (2023–2026, ბრძოლამდე არსებული მონაცემებით)</h3><table class="tbl"><thead><tr><th>ბაზარი</th><th>ფსონები</th><th>გამართლდა</th><th>ROI (სადაც კოეფ. ცნობილია)</th></tr></thead><tbody>
    ${Object.entries(nm).filter(([k]) => R[k]).map(([k, t]) => `<tr><td>${t}</td><td>${R[k].n}</td><td><b>${P(R[k].hit)}</b></td><td>${R[k].roi == null ? '—' : `<span class="${R[k].roi >= 0 ? 'okc' : 'noc'}">${(R[k].roi * 100).toFixed(1)}%</span> (${R[k].n_odds})`}</td></tr>`).join('')}</tbody></table>
    <div class="mut small">მოდელი: ${D.rep.test_market_ll ? `ბუკმეკერის log-loss ${D.rep.test_market_ll.toFixed(3)}, მოდელი+ბაზარი ${D.rep.test_blend_ll.toFixed(3)}, მოდელი მარტო ${D.rep.test_model_ll.toFixed(3)} (ნაკლები უკეთესია). ` : ''}ROI ითვლება DraftKings-ის კოეფიციენტით.</div></div>`;
  const evs = eventsList(false).slice(0, 10);
  h += `<div class="card"><h3>ბოლო ღონისძიებები</h3><table class="tbl"><thead><tr><th>ღონისძიება</th><th>AI ფსონები</th><th>გამართლდა</th></tr></thead><tbody>${evs.map(x => { let n = 0, k = 0; for (const f of x.fs) for (const p of aiPicks(f)) { const c = check(f, p); if (c != null) { n++; k += c; } }
    return `<tr><td><a href="#/e/${x.e}">${esc(evName(x.e))}</a> <small class="mut">${dlabel(x.t)}</small></td><td>${n}</td><td><b>${n ? P(k / n) : '—'}</b> ${n ? `(${k}/${n})` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  return h;
}

// -------------------------------------------------- როუტერი
function render() {
  const h = location.hash.replace(/^#\/?/, '').split('/');
  const v = $('#view');
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === (h[0] || 'home')));
  document.querySelectorAll('#side a').forEach(a => a.classList.toggle('on', h[0] === 'e' && a.dataset.e === h[1]));
  if (h[0] === 'f') v.innerHTML = fightView(h[1]);
  else if (h[0] === 'e') v.innerHTML = eventView(h[1]);
  else if (h[0] === 'a') v.innerHTML = fighterView(h[1]);
  else if (h[0] === 'acc') v.innerHTML = accView();
  else v.innerHTML = home();
  if (!render.keep) window.scrollTo(0, 0);
  render.keep = false;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'tk') { e.preventDefault(); e.stopPropagation(); toggleLeg(b.dataset.fid, b.dataset.key); const on = TK.legs.some(l => l.fid === b.dataset.fid && l.key === b.dataset.key); b.classList.toggle('on', on); b.textContent = on ? '✓' : '+'; return; }
  if (a === 'tkdel') { e.preventDefault(); TK.legs = TK.legs.filter(l => legKey(l) !== b.dataset.k); saveTK(); render.keep = true; render(); return; }
  if (a === 'tkopen') { e.preventDefault(); $('#ticket').classList.toggle('open'); return; }
  if (a === 'tkclear') { e.preventDefault(); TK.legs = []; saveTK(); render.keep = true; render(); return; }
  if (a === 'home') { ST.home = b.dataset.v; render.keep = true; render(); return; }
  if (a === 'tab') { ST.tab[b.dataset.k] = b.dataset.v; render.keep = true; render(); return; }
});
document.addEventListener('change', e => {
  if (e.target.id === 'bookSel') { BOOK.mode = e.target.value; try { localStorage.setItem('ss_book', BOOK.mode); } catch (er) { } render.keep = true; render(); }
});
boot().catch(err => { $('#view').innerHTML = `<div class="empty">ჩატვირთვა ვერ მოხერხდა: ${esc(err.message)}</div>`; console.error(err); });
