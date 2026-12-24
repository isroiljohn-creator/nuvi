const DAY = 864e5;
export const RULES = { mode: 'ulush', late: true, grace: 3, demo: 2 };
/**
 * Qaysi darslar ochiq. lessons: kurs tartibida, har birida module (0,1,2...).
 * Natija: open — boshidan nechta dars ochiq.
 */
export function access({ price, paid, override = '', due_at }, lessons, rules = RULES, now = Date.now()) {
  const n = lessons.length, demo = Math.min(rules.demo, n);
  const lateDays = paid < price && due_at ? Math.max(0, Math.floor((now - new Date(due_at)) / DAY)) : 0;
  const r = (open, why, k = '') => ({ open, n, why, k, lateDays });
  if (override === 'open') return r(n, 'Qoʻlda ochilgan', 'ok');
  if (override === 'close') return r(0, 'Qoʻlda yopilgan', 'bad');
  if (paid >= price) return r(n, price ? 'Toʻliq toʻlagan' : 'Pulsiz', 'ok');
  if (rules.late && lateDays > rules.grace) return r(demo, `${lateDays} kun kechikkan`, 'bad');
  if (rules.mode === 'toliq') return r(demo, 'Toʻliq toʻlamagan', 'bad');
  const modules = new Set(lessons.map(l => l.module)).size, k = Math.floor(paid * modules / price);
  return r(Math.max(demo, lessons.filter(l => l.module < k).length), `${Math.floor(paid * 100 / price)}% toʻlagan`);
}
/**
 * Har dars nega yopiq: '' ochiq, 'pay' toʻlov yetmagan, 'date' vaqti kelmagan, 'prev' oldingisi tugamagan.
 * Koʻrilgan dars yopilmaydi. Bonus modul keyingilarni ushlab turmaydi. debt: imtihoni topshirilmagan modullar.
 */
export function gates(a, override, lessons, { seq = false, done = new Set(), debt = new Set(), now = Date.now() } = {}) {
  let ok = true, last = -1;
  return lessons.map((l, i) => {
    if (l.module !== last) { if (last >= 0 && debt.has(last)) ok = false; last = l.module; }
    const seen = done.has(l.id), why = i >= a.open ? 'pay' : override === 'open' || seen ? '' : l.opens_at && +new Date(l.opens_at) > now ? 'date' : seq && !ok && !l.bonus ? 'prev' : '';
    if (!seen && !l.bonus) ok = false;
    return why;
  });
}
