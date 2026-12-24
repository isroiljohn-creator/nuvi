// Shartnoma va hisob: shablondagi belgilar oʻrniga karta maʼlumoti qoʻyiladi. Chiqarilgan hujjat keyin oʻzgarmaydi.
import { q, one, tx } from './db.js';
import { Err, need, som, str, token } from './util.js';
import { audit, getLead, setting } from './core.js';
import { home } from './products.js';

export const ORG = { firma: 'Firma nomi', inn: 'STIR (INN)', manzil: 'Manzil', bank: 'Bank', hisob: 'Hisob raqami', mfo: 'MFO', rahbar: 'Rahbar', firma_tel: 'Telefon' };
const LEAD = { ism: 'mijoz ismi', telefon: 'telefon', email: 'email', kompaniya: 'kompaniya', kurs: 'kurs', narx: 'narx', narx_soz: 'narx, soʻz bilan', tolangan: 'toʻlangan', qoldiq: 'qoldiq', raqam: 'hujjat raqami', sana: 'bugungi sana' }, BLOCK = { jadval: 'xizmatlar jadvali', rekvizit: 'ikki tomon rekvizitlari' };
const norm = s => String(s).trim().toLowerCase().replace(/[ʻʼ'‘’`]/g, '');
const MON = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

const ONE = ['', 'bir', 'ikki', 'uch', 'toʻrt', 'besh', 'olti', 'yetti', 'sakkiz', 'toʻqqiz'], TEN = ['', 'oʻn', 'yigirma', 'oʻttiz', 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', 'toʻqson'], BIG = ['', 'ming', 'million', 'milliard', 'trillion'];
export function inWords(n) {
  if (!n) return 'nol'; const out = [];
  for (let i = 0; n > 0; i++, n = Math.floor(n / 1000)) { const x = n % 1000; if (x) out.unshift([x >= 100 && ONE[Math.floor(x / 100)] + ' yuz', TEN[Math.floor(x / 10) % 10], ONE[x % 10], BIG[i]].filter(Boolean).join(' ')); }
  return out.join(' ');
}
const used = body => [...new Set([...body.matchAll(/\{([^{}\n]{1,60})\}/g)].map(m => norm(m[1])))];
export async function marks() { return { ...LEAD, ...Object.fromEntries(Object.entries(ORG).map(([k, v]) => [k, 'bizning ' + v.toLowerCase().replace('stir (inn)', 'STIR').replace('mfo', 'MFO')])), ...BLOCK, ...Object.fromEntries((await q('select name from fields order by position,id')).map(f => [f.name, 'qoʻshimcha maydon'])) }; }
export const templates = () => q('select id,title,body from doc_templates order by id');
export async function saveTemplate(actor, { id, title, body }) {
  title = need(str(title, 120), 'Nomini yozing'); body = need(str(body, 30000), 'Matnini yozing');
  const know = new Set(Object.keys(await marks()).map(norm)), bad = used(body).filter(k => !know.has(k));
  if (bad.length) throw new Err(`Bunday belgi yoʻq: ${bad.map(b => `{${b}}`).join(', ')}`);
  const r = id ? need(await one('update doc_templates set title=$2,body=$3 where id=$1 returning id', [id, title, body]), 'Topilmadi', 404) : await one('insert into doc_templates(title,body) values($1,$2) returning id', [title, body]);
  await audit(actor, 'hujjat_shablon', title); return r;
}
export const deleteTemplate = id => q('delete from doc_templates where id=$1', [id]);

export async function createDoc(actor, lead_id, template_id) {
  const l = await getLead(actor, lead_id), t = need(await one('select * from doc_templates where id=$1', [template_id]), 'Shablonni tanlang');
  return tx(async () => {
    await q('select pg_advisory_xact_lock(7422)');
    const now = new Date(Date.now() + 18e6), year = now.getUTCFullYear(), n = (await one('select coalesce(max(n),0)+1 n from docs where year=$1', [year])).n, number = `${year}-${String(n).padStart(3, '0')}`;
    const org = await setting('org'), price = Number(l.price) || 0, paid = Number(l.paid) || 0;
    const v = { ism: l.name, telefon: l.phone && '+' + l.phone, email: l.email, kompaniya: l.company, kurs: l.course, narx: price && som(price), narx_soz: price && inWords(price) + ' soʻm', tolangan: som(paid), qoldiq: price && som(Math.max(0, price - paid)), raqam: number, sana: `${now.getUTCDate()}-${MON[now.getUTCMonth()]} ${year}-yil`, ...org };
    for (const f of await q('select id,name from fields')) if (!(norm(f.name) in v)) v[norm(f.name)] = l.fields[f.id];
    const keys = used(t.body), blocks = keys.filter(k => k in BLOCK);
    if (blocks.includes('jadval')) keys.push('kurs', 'narx'); if (blocks.includes('rekvizit')) keys.push('firma', 'ism', 'telefon');
    const miss = [...new Set(keys)].filter(k => !(k in BLOCK) && (v[k] === undefined || v[k] === null || v[k] === '' || v[k] === 0));
    const mineMiss = miss.filter(k => k in ORG), theirs = miss.filter(k => !(k in ORG) && !(['narx_soz', 'qoldiq'].includes(k) && (miss.includes('narx') || miss.includes('kurs'))));
    if (theirs.length) throw new Err(`Kartada toʻldirilmagan: ${theirs.map(k => LEAD[k] || k).join(', ')}`);
    if (mineMiss.length) throw new Err(`Rekvizitlarda toʻldirilmagan: ${mineMiss.map(k => ORG[k]).join(', ')}`);
    const body = t.body.replace(/\{([^{}\n]{1,60})\}/g, (_, k) => norm(k) in BLOCK ? `{${norm(k)}}` : String(v[norm(k)]));
    const data = { items: [{ name: l.course, price }], us: Object.entries(ORG).filter(([k]) => org[k]).map(([k, x]) => [k === 'firma' ? '' : x, org[k]]), them: [['', l.company || l.name], ...(l.company ? [['Vakil', l.name]] : []), ['Telefon', v.telefon || ''], ...(l.email ? [['Email', l.email]] : [])] };
    const d = await one('insert into docs(lead_id,template_id,year,n,title,body,data,token,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id', [lead_id, t.id, year, n, t.title, body, data, token(), actor.id]);
    await audit(actor, 'hujjat', `${l.name}: ${t.title} ${number}`); return d;
  });
}
const shape = d => ({ id: d.id, title: d.title, number: `${d.year}-${String(d.n).padStart(3, '0')}`, created_at: d.created_at, url: `${home('CRM')}/hujjat/${d.token}` });
export const ofLead = async lead_id => (await q('select * from docs where lead_id=$1 order by id desc', [lead_id])).map(shape);
async function mineDoc(actor, id) { const d = need(await one('select * from docs where id=$1', [id]), 'Hujjat topilmadi', 404); return { d, l: await getLead(actor, d.lead_id) }; }
export async function sendDoc(actor, id) { const { d, l } = await mineDoc(actor, id), s = shape(d); await (await import('./hooks.js')).sendToLead(actor, l, `${s.title}: ${s.url}`); }
export async function deleteDoc(actor, id) { const { d, l } = await mineDoc(actor, id); await q('delete from docs where id=$1', [id]); await audit(actor, 'hujjat_ochirish', `${l.name}: ${d.title} ${shape(d).number}`); }
export async function publicDoc(t) { const d = /^[\w-]{20,100}$/.test(t) && await one('select * from docs where token=$1', [t]); return d ? { ...shape(d), url: undefined, id: undefined, body: d.body, data: d.data } : null; }
