// Har mahsulot oʻz domenida: CRM_URL, ACADEMY_URL, ADMIN_URL. Berilmasa, hammasi bitta manzilda ishlaydi.
import { Err } from './util.js';
import { base } from './integrations.js';
const P = { CRM: { env: 'CRM_URL', name: 'nuvi CRM', roles: ['seller', 'head', 'founder'], views: /^(lead-|nazorat|natija|bugun|lidlar|suhbatlar|qongiroqlar|kompaniyalar|tolovlar|hisobot|ishlar)/ }, Academy: { env: 'ACADEMY_URL', name: 'nuvi Academy', roles: ['student', 'curator', 'founder'], views: /^(darslar|vazifalar|reyting|tekshiruv|savollar|oquvchilar|kurslar|guruhlar)/ }, Boshqaruv: { env: 'ADMIN_URL', name: 'nuvi boshqaruv', roles: ['founder'], views: /^(umumiy|jamoa|saytlar|sozlama)/ } };
const url = k => ((P[k] && process.env[P[k].env]) || '').replace(/\/$/, '');
export const urls = () => Object.fromEntries(Object.keys(P).filter(url).map(k => [k, url(k)]));
export const productOf = req => Object.keys(P).find(k => url(k) && new URL(url(k)).hostname === req.hostname) || null;
export const title = p => P[p]?.name || 'nuvi';
/** Xabardagi yoki toʻlovdan qaytish havolasi oʻz mahsulotining domeniga olib boradi. */
export const home = product => url(product) || base();
export function linkTo(link) { const k = Object.keys(P).find(k => P[k].views.test(link)); return `${home(k)}/#${link.startsWith('lead-') ? 'lidlar/' + link.slice(5) : link}`; }
/** Sotuvchi Academy manziliga kirsa, toʻgʻri manzil aytiladi. */
export function allow(product, role) {
  if (!product || P[product].roles.includes(role)) return;
  const k = Object.keys(P).find(k => url(k) && P[k].roles.includes(role));
  throw new Err(k ? `Siz bu yerdan kirasiz: ${new URL(url(k)).host}` : 'Bu sahifa sizga ochiq emas', 403);
}
