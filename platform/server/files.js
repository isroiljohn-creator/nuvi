// Suhbat va vazifa fayllari. Fayl egasiz ochilmaydi: har soʻrovda kimga tegishli ekani tekshiriladi.
import path from 'node:path'; import fs from 'node:fs'; import fsp from 'node:fs/promises'; import crypto from 'node:crypto';
import { q, one } from './db.js';
import { Err, need, str, same } from './util.js';
import { base } from './integrations.js';

export const UPLOADS = path.resolve(process.env.UPLOAD_DIR || 'uploads');
export const DIR = path.join(UPLOADS, 'files');
export const MAX = 20 * 1024 * 1024;
const T = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain', csv: 'text/csv', zip: 'application/zip', mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4', wav: 'audio/wav', mp4: 'video/mp4', mov: 'video/quicktime' };
const EXT = { ...Object.fromEntries(Object.entries(T).map(([k, v]) => [v, k])), 'image/jpeg': 'jpg', 'audio/ogg': 'ogg', 'audio/opus': 'ogg' };
const ext = n => (/\.(\w{1,5})$/.exec(n)?.[1] || '').toLowerCase();
export const allowed = name => Object.hasOwn(T, ext(name));
const clean = n => str(n, 160).replace(/[\x00-\x1f"\\/<>|:*?]/g, '_') || 'fayl';
const kind = mime => mime.startsWith('image/') ? '[Rasm]' : mime.startsWith('audio/') ? '[Ovozli xabar]' : mime.startsWith('video/') ? '[Video]' : '[Fayl]';
export const label = f => kind(f.mime);

/** Yuklangan yoki kanaldan kelgan fayl. from: Buffer yoki vaqtinchalik fayl yoʻli. */
export async function save({ name, mime, from, user_id = null, message_id = null }) {
  name = clean(name); if (!allowed(name)) { const e = EXT[String(mime || '').split(';')[0]]; if (!e) throw new Err('Bu turdagi faylni yuborib boʻlmaydi'); name += '.' + e; }
  const id = crypto.randomUUID(), to = path.join(DIR, id); await fsp.mkdir(DIR, { recursive: true });
  if (Buffer.isBuffer(from)) { if (from.length > MAX) throw new Err('Fayl 20 MB dan katta', 413); await fsp.writeFile(to, from); } else await fsp.rename(from, to);
  const size = (await fsp.stat(to)).size; if (!size) { await fsp.rm(to); throw new Err('Fayl boʻsh'); }
  return one('insert into files(id,name,mime,size,user_id,message_id) values($1,$2,$3,$4,$5,$6) returning id,name,mime,size', [id, name, T[ext(name)], size, user_id, message_id]);
}
/** Foydalanuvchining oʻzi yuklagan, hali hech narsaga biriktirilmagan fayli. */
export const mine = async (user, id) => need(/^[0-9a-f-]{36}$/.test(id) && await one('select * from files where id=$1 and user_id=$2 and message_id is null and submission_id is null and lesson_id is null and exam_id is null', [id, user.id]), 'Fayl topilmadi, qaytadan yuklang');
export const ofMessages = async ids => Object.groupBy(ids.length ? await q('select id,name,mime,size,message_id from files where message_id=any($1) order by created_at', [ids]) : [], f => f.message_id);
export const ofSubmission = id => q('select id,name,mime,size from files where submission_id=$1 order by created_at', [id]);
export const ofLesson = id => q('select id,name,mime,size from files where lesson_id=$1 order by created_at', [id]);
export const disk = f => path.join(DIR, f.id);

const send = (res, f) => {
  const show = /^(image|audio|video)\//.test(f.mime);
  res.set({ 'content-type': f.mime, 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, max-age=86400', 'content-disposition': `${show ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}` });
  res.sendFile(f.id, { root: DIR }, e => { if (e && !res.headersSent) res.status(404).json({ error: 'Fayl topilmadi' }); });
};
export async function view(req, res) {
  const f = /^[0-9a-f-]{36}$/.test(req.params.id) && await one('select f.*, l.owner_id from files f left join messages m on m.id=f.message_id left join leads l on l.id=m.lead_id where f.id=$1', [req.params.id]), u = req.user;
  const ok = f && (u.role === 'founder' || f.user_id === u.id || (f.message_id && (u.role === 'head' || u.role === 'seller' && f.owner_id === u.id)) || ((f.submission_id || f.lesson_id) && u.role === 'curator') || (f.lesson_id && u.role === 'student' && await (await import('./learn.js')).lessonFor(u, f.lesson_id)) || (f.exam_id && u.role === 'student' && await one('select 1 from exams x join modules m on m.id=x.module_id join enrollments e on e.course_id=m.course_id where x.id=$1 and e.user_id=$2 and x.published', [f.exam_id, u.id])));
  if (!ok) throw new Err('Fayl topilmadi', 404);
  send(res, f);
}
/** Instagram faylni havoladan oladi: 10 daqiqalik imzolangan manzil. */
const sign = (id, e) => crypto.createHmac('sha256', process.env.APP_SECRET).update(`file:${id}:${e}`).digest('hex');
export const publicUrl = f => { const e = Date.now() + 6e5; return `${base()}/f/${f.id}?e=${e}&s=${sign(f.id, e)}`; };
export async function publicView(req, res) {
  const { id } = req.params, { e, s } = req.query;
  if (!(Number(e) > Date.now()) || !same(s || '', sign(id, e))) return res.sendStatus(403);
  const f = await one('select * from files where id=$1', [id]); f ? send(res, f) : res.sendStatus(404);
}
export async function download(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Err('Fayl olinmadi', 502);
  if (Number(r.headers.get('content-length')) > MAX) throw new Err('Fayl juda katta');
  const parts = []; let n = 0; for await (const c of r.body) { n += c.length; if (n > MAX) throw new Err('Fayl juda katta'); parts.push(c); }
  return { from: Buffer.concat(parts), mime: r.headers.get('content-type') };
}
/** Diskda egasi qolmagan fayllar: 1 kundan eskisi oʻchadi. */
export async function sweep() {
  await q(`delete from files where message_id is null and submission_id is null and lesson_id is null and exam_id is null and created_at<now()-interval '1 day'`);
  const old = async p => (await fsp.stat(p)).mtimeMs < Date.now() - 864e5, clear = async (dir, keep) => {
    if (!fs.existsSync(dir)) return;
    for (const d of await fsp.readdir(dir, { withFileTypes: true })) if (d.isFile() && /^[0-9a-f-]{36}(\.mp4)?$/.test(d.name) && !keep.has(d.name) && await old(path.join(dir, d.name))) await fsp.rm(path.join(dir, d.name), { force: true });
  };
  await clear(DIR, new Set((await q('select id from files')).map(f => f.id)));
  const live = `select video->>'id' id from lessons where video->>'provider'='file' union select b->>'id' from lessons,jsonb_array_elements(blocks) b where b->>'t'='video'`;
  for (const v of await q(`select id from videos where created_at<now()-interval '1 day' and state<>'work' and id not in (${live})`)) await (await import('./video.js')).drop(v.id);
  await clear(UPLOADS, new Set((await q('select id from videos')).map(f => f.id)));
}
