// nuvi.uz saytlarining matnlari. Asl matnlar roʻyxatini saytning oʻzi beradi (/editor.json), bu yerda faqat oʻzgartirilganlari turadi.
import { q, one } from './db.js';
import { Err, need } from './util.js';
import { audit } from './core.js';

const SITES = { seminar: ['AI Biznes Seminar', 'SEMINAR_URL', 'https://seminar.nuvi.uz'], marketing: ['Marketing seminari sahifalari', 'MARKETING_URL', 'https://marketing.nuvi.uz'] };
const TYPES = ['text', 'link', 'image', 'date'];
const known = key => need(Object.hasOwn(SITES, key) && SITES[key], 'Bunday sayt yoʻq', 404);
const url = key => (process.env[SITES[key][1]] || SITES[key][2]).replace(/\/$/, '');
const row = (key, page) => `site:${key}:${page}`;
const saved = async (key, page) => (await one('select value from settings where key=$1', [row(key, page)]))?.value || {};

async function manifest(key) {
  let pages;
  try {
    const r = await fetch(url(key) + '/editor.json', { signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (r.ok) ({ pages } = await r.json());
  } catch { /* pastda aytiladi */ }
  if (!Array.isArray(pages) || !pages.length || !pages.every(p => /^[a-z0-9-]{1,40}$/.test(p?.id) && Array.isArray(p.fields) && p.fields.every(f => typeof f?.id === 'string' && typeof f.value === 'string' && TYPES.includes(f.type)))) throw new Err(`${new URL(url(key)).host} matnlari ochilmadi. Birozdan keyin qayta urining.`, 502);
  return pages;
}
const pageOf = async (key, id) => need((await manifest(key)).find(p => p.id === id), 'Bunday sahifa yoʻq', 404);

/** Matn matnligicha saqlanadi, HTML sifatida emas: ekranlash saytda. Notoʻgʻri boʻlsa, sababi aytiladi. */
export function clean(type, v) {
  if (typeof v !== 'string') throw new Err('Qiymat notoʻgʻri');
  const s = v.toWellFormed().replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();
  if (!s) throw new Err('boʻsh qoldirib boʻlmaydi. Kerak boʻlmasa, asliga qaytaring.');
  if (s.length > (type === 'text' ? 2000 : 500)) throw new Err('juda uzun');
  if (type === 'date' && !(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s) && !Number.isNaN(Date.parse(s + ':00+05:00')))) throw new Err('sana va vaqt notoʻgʻri');
  if (type === 'link' || type === 'image') {
    const web = /^https?:\/\/[^/]/i.test(s) && URL.canParse(s);
    if (/[\s"'<>\\`]/.test(s) || !(web || /^\/(?!\/)/.test(s) || type === 'link' && /^(tel:\+?\d|mailto:[^@]+@|#)/i.test(s))) throw new Err(type === 'image' ? 'https:// yoki / bilan boshlansin' : 'https://, /, tel: yoki mailto: bilan boshlansin');
  }
  return s;
}

export const listSites = () => Promise.all(Object.keys(SITES).map(async key => {
  const site = { key, name: SITES[key][0], url: url(key) };
  try {
    const rows = Object.fromEntries((await q('select key,value from settings where starts_with(key,$1)', [row(key, '')])).map(r => [r.key, r.value]));
    return { ...site, pages: (await manifest(key)).map(p => ({ id: p.id, path: p.path, title: p.title, changed: p.fields.filter(f => Object.hasOwn(rows[row(key, p.id)] || {}, f.id)).length })) };
  } catch (e) { if (!(e instanceof Err)) throw e; return { ...site, pages: [], error: e.message }; }
}));

export async function sitePage(key, id) {
  known(key); const p = await pageOf(key, id), now = await saved(key, id);
  return { site: key, name: SITES[key][0], id, title: p.title, url: url(key) + p.path, fields: p.fields.map(f => ({ ...f, now: Object.hasOwn(now, f.id) ? now[f.id] : f.value })) };
}

/** values: { maydon: yangi matn yoki null (asliga qaytarish) }. Faqat yuborilganlari oʻzgaradi. */
export async function saveSite(actor, key, id, values) {
  known(key); if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Err('Maʼlumot notoʻgʻri');
  const p = await pageOf(key, id), was = await saved(key, id), set = {}, drop = [], log = [];
  for (const [k, v] of Object.entries(values)) {
    const f = need(p.fields.find(f => f.id === k), 'Sayt matni yangilangan. Sahifani qayta oching.', 409);
    let to = null; if (v !== null) try { to = clean(f.type, v); } catch (e) { throw Object.assign(new Err(`${f.label}: ${e.message}`), { extra: { field: k } }); }
    if (to === f.value) to = null;
    const old = Object.hasOwn(was, k) ? was[k] : f.value; if (old === (to ?? f.value)) continue;
    if (to === null) drop.push(k); else set[k] = to;
    log.push(`${f.label}: ${old.slice(0, 80)} → ${(to ?? f.value).slice(0, 80)}`);
  }
  if (!log.length) return { saved: 0 };
  const next = { ...was, ...set }; for (const k of drop) delete next[k];
  if (JSON.stringify(next).length > 2e5) throw new Err('Bu sahifada matn juda koʻp');
  await q(`insert into settings values($1,$2) on conflict(key) do update set value=(settings.value||$2)-$3::text[]`, [row(key, id), set, drop]);
  await audit(actor, 'sayt', `${key}${p.path}: ${log.slice(0, 10).join('; ')}${log.length > 10 ? ` va yana ${log.length - 10} ta` : ''}`);
  return { saved: log.length };
}

/** Ommaviy: faqat saytda baribir koʻrinib turadigan oʻzgartirilgan matnlar. */
export async function published(key) {
  known(key); const pre = row(key, '');
  return { pages: Object.fromEntries((await q('select key,value from settings where starts_with(key,$1)', [pre])).map(r => [r.key.slice(pre.length), r.value])) };
}
