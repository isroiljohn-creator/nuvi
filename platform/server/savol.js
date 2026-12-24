// Savollar: imtihon va dars mashqi uchun bitta qoida.
import { q } from './db.js';
import { Err, need, str } from './util.js';

const norm = s => String(s ?? '').toLowerCase().replace(/[ʻʼ’‘`´]/g, "'").replace(/\s+/g, ' ').trim();
const SEL = /\[\[([^\[\]]+)\]\]/g, UUID = /^[0-9a-f-]{36}$/;
const parts = s => s.split('|').map(x => x.trim());
const uniq = (a, n) => [...new Set((a || []).map(x => str(x, 200)).filter(Boolean))].slice(0, n);
/** k: one (bitta javob), many (bir nechta), text (yozib javob), gap (matndagi ___ ni toʻldirish), select (matn ichida [[xato|*toʻgʻri]]) */
export function clean(x, i) {
  const n = `${i + 1}-savol: `, text = need(str(x?.q, 2000), n + 'matnini yozing'), imgs = [...new Set((x.imgs || []).map(String))].filter(s => UUID.test(s)).slice(0, 5), out = o => ({ k: x.k, q: text, ...o, ...(imgs.length ? { imgs } : {}) });
  if (x.k === 'text') { const answer = uniq(x.answer, 20); need(answer.length, n + 'toʻgʻri javobni yozing'); return out({ answer }); }
  if (x.k === 'gap') {
    const g = text.match(/_{3,}/g)?.length || 0; if (!g || g > 20) throw new Err(n + 'boʻsh joyni ___ bilan belgilang');
    const answer = Array.from({ length: g }, (_, j) => uniq([x.answer?.[j]].flat(), 10)); if (answer.some(a => !a.length)) throw new Err(n + `${g} ta boʻsh joyning har biriga javob yozing`);
    return out({ answer });
  }
  if (x.k === 'select') {
    const g = [...text.matchAll(SEL)].map(m => parts(m[1])); if (!g.length || g.length > 20) throw new Err(n + 'tanlovni [[xato|*toʻgʻri]] koʻrinishida yozing');
    if (g.some(o => o.length < 2 || o.length > 10 || o.some(s => !s.replace(/^\*/, '')) || o.filter(s => s[0] === '*').length !== 1)) throw new Err(n + 'har tanlovda 2 dan 10 gacha variant va bitta * boʻlsin');
    return out({ answer: g.map(o => o.findIndex(s => s[0] === '*')) });
  }
  if (!['one', 'many'].includes(x.k)) throw new Err(n + 'turini tanlang');
  const options = (x.options || []).map(o => str(o, 300)); if (options.length < 2 || options.length > 10 || options.some(o => !o)) throw new Err(n + '2 dan 10 gacha variant yozing');
  const answer = [...new Set(x.answer || [])].filter(a => Number.isInteger(a) && options[a]).sort((a, b) => a - b);
  if (!answer.length || (x.k === 'one' && answer.length !== 1)) throw new Err(n + 'toʻgʻri javobni belgilang');
  return out({ options, answer });
}
export const right = (x, a) => x.k === 'text' ? x.answer.some(t => norm(t) === norm(a)) : x.k === 'gap' ? Array.isArray(a) && x.answer.every((l, i) => l.some(t => norm(t) === norm(a[i]))) : x.k === 'select' ? Array.isArray(a) && x.answer.every((t, i) => t === a[i])
  : JSON.stringify([...new Set([a].flat())].filter(Number.isInteger).sort((p, r) => p - r)) === JSON.stringify(x.answer);
/** Oʻquvchiga boradigan koʻrinishi: javoblarsiz. */
export const open = ({ k, q: text, options, imgs }) => ({ k, q: k === 'select' ? text.replace(SEL, (_, s) => `[[${parts(s).map(o => o.replace(/^\*/, '')).join('|')}]]`) : text, ...(options ? { options } : {}), ...(imgs ? { imgs } : {}) });
/** Toʻgʻri javob matni. */
export const solve = x => x.k === 'text' ? x.answer[0] : x.k === 'gap' ? x.answer.map(a => a[0]).join(', ') : x.k === 'select' ? [...x.q.matchAll(SEL)].map((m, i) => parts(m[1])[x.answer[i]].slice(1)).join(', ') : x.answer.map(i => x.options[i]).join(', ');
export const mix = a => a.map(x => [Math.random(), x]).sort((p, r) => p[0] - r[0]).map(x => x[1]);
export const shuffled = x => { if (!x.options) return x; const o = mix(x.options.map((_, i) => i)); return { ...x, options: o.map(i => x.options[i]), answer: x.answer.map(a => o.indexOf(a)).sort((p, r) => p - r) }; };
/** Savol rasmlarini egasiga (dars yoki imtihon) biriktiradi. col: lesson_id | exam_id */
export async function pin(actor, col, id, ids) {
  ids = [...new Set(ids)]; if (!ids.length) return;
  const r = await q(`update files set ${col}=$2 where id=any($1::uuid[]) and (${col}=$2 or (user_id=$3 and message_id is null and submission_id is null and lesson_id is null and exam_id is null)) returning mime`, [ids, id, actor.id]);
  if (r.length !== ids.length) throw new Err('Fayl topilmadi, qaytadan yuklang');
}
