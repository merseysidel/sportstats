// ===================== ნუმეროლოგია: Life Path + პირადი წელი =====================
// Life Path — კლასიკური წესი: დღე, თვე, წელი ცალ-ცალკე იკვეცება (11/22 ჩერდება), მერე იკრიბება.
// პირადი წელი — დაბადების დღე + თვე + მატჩის წელი. 11/22 რჩება, 33 → 6.
// მნიშვნელობები: მირიანის ახსნა + კლასიკური. „ქულა“ — სპორტული შეფასება (−2…+2).
import { DB } from './engine.js?v=202612011202';
import { findClub, findPlayer } from './numerology.js?v=202612011202';

const dsum = n => String(n).replace(/\D/g, '').split('').reduce((s, c) => s + +c, 0);
const red = (n, keep = [11, 22]) => { const ch = [n]; while (n > 9 && !keep.includes(n)) { n = dsum(n); ch.push(n); } return { n, ch }; };

function parse(dt) {
  if (!dt) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dt); if (m) return [+m[3], +m[2], m[1]];
  m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(dt); if (m) return [+m[1], +m[2], m[3]];
  return null;
}
// შედეგი: { v: საბოლოო (1-9, 11, 22, 33), b: საბაზისო 1-9, c: შედგენილი (ორნიშნა) რიცხვი, k16, t: ჩვენება }
function finish(comp, keep) {
  const { n, ch } = red(comp, keep);
  const b = n > 9 ? red(n, []).n : n;
  const two = ch.filter(x => x > 9 && x !== n);
  const c = two.length ? two[two.length - 1] : null;
  const k16 = ch.includes(16);
  const t = n > 9 ? `${n}/${b}` : k16 ? `16/${n}` : c ? `${c}/${n}` : String(n);
  return { v: n, b, c, k16, t };
}
export function lifePath(dt) {
  const p = parse(dt); if (!p) return null;
  const d = red(p[0]).n, m = red(p[1]).n, y = red(dsum(p[2])).n;
  return finish(d + m + y, [11, 22, 33]);
}
export function personalYear(dt, year) {
  const p = parse(dt); if (!p) return null;
  const d = red(p[0]).n, m = red(p[1]).n, y = red(dsum(year)).n;
  return finish(d + m + y, [11, 22]);
}

// ---------- მნიშვნელობები
export const MEAN = {
  1: { name: 'მაგი / ლიდერი', mine: 'ტაროს „მაგი“: აქტიური, ლიდერული, ბევრ საქმეს იწყებს.', cl: 'დამოუკიდებლობა, ინიციატივა, გამბედაობა; სუსტი მხარე — სიჯიუტე, მოუთმენლობა.', py: 'ახალი ციკლის დასაწყისი, ინიციატივის წელი.' },
  2: { name: 'ჩაკეტილი', mine: 'ჩაკეტილი, უფრო სუსტი, შეიძლება მხდალიც იყოს.', cl: 'პარტნიორობა, მოთმინება, ფონზე თამაში; სუსტი მხარე — გაუბედაობა, გადაწყვეტილების გაჭირვება.', py: 'ნელი, მოთმინების წელი — ძალით წინსვლა არ გამოდის.' },
  3: { name: 'ემოციური', mine: 'ემოციური, აქტიური, ბევრი ლაპარაკი და ემოცია.', cl: 'შემოქმედება, ექსპრესია, ოპტიმიზმი; სუსტი მხარე — გაფანტულობა.', py: 'სოციალური, ემოციური წელი; ენერგია შეიძლება გაიფანტოს.' },
  4: { name: 'ძლიერი ხასიათი', mine: 'ლიდერი, ძლიერი ხასიათი, კარგი ფორმა; შრომისმოყვარეობას იყენებს.', cl: 'სისტემა, დისციპლინა, სტაბილურობა; სუსტი მხარე — სიხისტე.', py: 'შრომის წელი — შედეგი მყარია.' },
  5: { name: 'მცოდნე / მასწავლებელი', mine: 'ბუნებრივი მასწავლებელი, სხვებს მოძღვრავს, გამოცდილებით ჯობნის.', cl: 'ცვლილება, მოქნილობა, თავისუფლება; სუსტი მხარე — იმპულსურობა.', py: 'ცვლილებების და მოულოდნელობების წელი.' },
  6: { name: 'გზაგასაყარი', mine: 'არეული — სულ გზაგასაყარზეა, ან კარგ გადაწყვეტილებას მიიღებს, ან ცუდს.', cl: 'პასუხისმგებლობა, ზრუნვა, ჰარმონია; სუსტი მხარე — პერფექციონიზმი, კონტროლი.', py: 'ვალდებულებების და გადაწყვეტილებების წელი.' },
  7: { name: 'იღბლიანი', mine: 'იღბლიანი, დიდი ენერგია — შეიძლება გოლი გაიტანოს, კარგად ითამაშოს.', cl: 'ანალიზი, სიღრმე, ინტუიცია; სუსტი მხარე — ჩაკეტილობა.', py: 'შინაგანი წელი, მაგრამ შენი სისტემით — იღბლის ნიშანი.' },
  8: { name: 'ძალა / ავტორიტეტი', mine: 'ძლიერი, ავტორიტეტული, კარგი ფორმა — ძლიერად თამაშობს, როცა თავის ძალას სწორად იყენებს.', cl: 'ძალაუფლება, ამბიცია, შედეგი; სუსტი მხარე — კონტროლი.', py: '„მოსავლის“ წელი — ციკლის პიკი.' },
  9: { name: 'გამოცდილი / ფართო ხედვა', mine: 'გამოცდილი, ფართო ხედვის, ინტუიციური, სხვებს ასწავლის.', cl: 'სიბრძნე, თანაგრძნობა, დასრულება; სუსტი მხარე — წარსულში ჩარჩენა.', py: 'ციკლის დასასრული — დასრულების, დაღლის წელი.',
    note: 'კლუბისთვის ნორმალური ნიშანია. მოთამაშისთვის: Life Path-ში ნეიტრალური (ხედვა და ინტუიცია კარგია, მაგრამ „ბრძოლის“ ენერგია ნაკლებია), პირად წელში კი 9 ციკლის ბოლოა — ფორმის ვარდნის/დაღლის ნიშანი.' },
  11: { name: 'მასტერი 11/2', mine: '2-ის „მასტერი“: ინტუიცია, შთაგონება, მაგრამ ნერვული, არასტაბილური ენერგია.', cl: 'შთაგონება, ინტუიცია; სუსტი მხარე — შფოთვა, თვითეჭვი.', py: 'შთაგონების, მაგრამ დაძაბული წელი.' },
  22: { name: 'მასტერი 22/4', mine: '4-ის გაძლიერებული ვერსია: დიდი ხედვა + შრომა.', cl: 'მასშტაბური მშენებელი; სუსტი მხარე — მოლოდინების ტვირთი.', py: 'დიდი მიღწევის შანსის წელი.' },
  33: { name: 'მასტერი 33/6', mine: '6-ის გაძლიერებული ვერსია: ზრუნვა, მსახურება, მაგრამ იგივე გზაგასაყარი.', cl: 'მასწავლებელი, უპირობო ზრუნვა; სუსტი მხარე — თვითდავიწყება.', py: '' },
};
export const K16 = '16 → 7: „ნგრევის“ ვარიანტი — 7-ის იღბალი აქ არ მუშაობს.';

// სპორტული ქულა: kind = 'club' | 'coach' | 'player', slot = 'lp' | 'py'
const SC = { 1: 1, 2: -1, 3: 0, 4: 2, 5: 1, 6: 0, 7: 2, 8: 2, 9: 0, 11: 0, 22: 2, 33: 0 };
export function score(r, kind, slot) {
  if (!r) return null;
  if (r.v === 7 && r.k16) return -2;
  if (r.v === 9) return kind === 'club' ? 1 : slot === 'py' ? -1 : 0;
  return SC[r.v] ?? 0;
}
export const VOLATILE = new Set([6, 11, 33]);

// ---------- თარიღების წყაროები
export function teamDate(tid) {
  const c = findClub(DB.teams[tid]?.name || '');
  if (c?.date) return { dt: c.date, src: 'sheet' };
  const t = DB.births?.t?.[tid]; return t ? { dt: t, src: 'wikidata' } : null;
}
export function coachAt(tid, t) {
  const C = DB.coachesAll?.[tid];
  if (C) {
    const iso = new Date(t).toISOString().slice(0, 10);
    const h = (C.hist || []).find(x => (!x[1] || x[1] <= iso) && (!x[2] || x[2] > iso)) || C.cur;
    if (h && h[3]) return { name: h[0], dt: h[3] };
    if (h) { const c = findClub(DB.teams[tid]?.name || ''); if (c?.coach && c.coach[0] && h[0].split(' ').pop().toLowerCase() === c.coach[0].split(' ').pop().toLowerCase()) return { name: h[0], dt: c.coach[1] }; return { name: h[0], dt: null }; }
  }
  const c = findClub(DB.teams[tid]?.name || '');
  return c?.coach ? { name: c.coach[0], dt: c.coach[1] } : null;
}
export function playerDate(pid, tid) {
  const b = DB.births?.p?.[pid]; if (b) return b;
  const nm = DB.players.names[pid]?.[0]; const c = tid ? findClub(DB.teams[tid]?.name || '') : null;
  const p = c && nm ? findPlayer(c, nm) : null; return p ? p[1] : null;
}

// მოსალოდნელი შემადგენლობა: დასრულებულ მატჩზე — ვინც ≥45 წთ ითამაშა, მომავალზე — წინა მატჩის ასეთივე მოთამაშეები (დაზიანებულების გარეშე)
export function lineup(f, tid) {
  const side = tid === f.h ? 0 : 1;
  const own = (DB.players.m[f.i] || []).filter(l => l[1] === side && l[2] >= 45);
  if (own.length >= 7) return { from: 'match', ids: own.map(l => String(l[0])) };
  const prev = (DB.byTeam[tid] || []).filter(x => x.t < f.t && DB.players.m[x.i]).slice(-1)[0];
  if (!prev) return { from: 'none', ids: [] };
  const ps = tid === prev.h ? 0 : 1;
  const out = new Set(DB.injuries.filter(r => r[3] === f.i && r[2] === tid).map(r => String(r[0])));
  return { from: 'prev', f: prev, ids: (DB.players.m[prev.i] || []).filter(l => l[1] === ps && l[2] >= 45 && !out.has(String(l[0]))).map(l => String(l[0])) };
}

function entity(kind, name, dt, year, pid) {
  const lp = lifePath(dt), py = personalYear(dt, year);
  const s1 = score(lp, kind, 'lp'), s2 = score(py, kind, 'py');
  return { kind, name, dt, pid, lp, py, s: s1 == null ? null : s1 + s2 };
}
// გუნდის ნუმეროლოგიური ბალანსი მატჩზე: 25% კლუბი, 25% მწვრთნელი, 50% შემადგენლობის საშუალო
export function teamNum(f, tid) {
  const year = new Date(f.t).getUTCFullYear();
  const td = teamDate(tid), co = coachAt(tid, f.t), lu = lineup(f, tid);
  const club = entity('club', DB.teams[tid]?.name, td?.dt, year);
  const coach = co ? entity('coach', co.name, co.dt, year) : entity('coach', '—', null, year);
  const players = lu.ids.map(pid => entity('player', DB.players.names[pid]?.[0] || pid, playerDate(pid, tid), year, pid));
  const ps = players.filter(p => p.s != null);
  const parts = [[club.s, 0.25], [coach.s, 0.25], [ps.length >= 5 ? ps.reduce((a, p) => a + p.s, 0) / ps.length : null, 0.5]].filter(x => x[0] != null);
  const w = parts.reduce((a, x) => a + x[1], 0);
  const bal = w >= 0.5 ? parts.reduce((a, x) => a + x[0] * x[1], 0) / w : null;
  const lucky = players.filter(p => p.py && p.py.v === 7 && !p.py.k16);
  const vol = [club, coach, ...players].filter(e => e.py && VOLATILE.has(e.py.v)).length;
  return { club, coach, players, lu, bal, lucky, vol, srcClub: td?.src };
}
export function matchNum(f) {
  if (!f._num) {
    const h = teamNum(f, f.h), a = teamNum(f, f.a);
    const diff = h.bal != null && a.bal != null ? h.bal - a.bal : null;
    const lean = diff == null ? null : diff >= 0.75 ? '1' : diff <= -0.75 ? '2' : Math.abs(diff) < 0.25 ? 'X' : diff > 0 ? '1X' : 'X2';
    f._num = { h, a, diff, lean };
  }
  return f._num;
}
