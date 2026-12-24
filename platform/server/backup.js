// Zaxira nusxa: bazaning hamma jadvali bitta .gz faylda. Ulangan boʻlsa, S3 xotiraga ham boradi (videolar bilan).
import fs from 'node:fs'; import fsp from 'node:fs/promises'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import https from 'node:https'; import http from 'node:http'; import readline from 'node:readline'; import { once } from 'node:events'; import { finished } from 'node:stream/promises';
import * as db from './db.js';
import { Err, need } from './util.js';
import { config, markOk, markBad } from './integrations.js';
import { UPLOADS, DIR as FILES } from './files.js';
const { q, one, tx } = db;

export const DIR = path.join(UPLOADS, 'backups');
const KEEP = 14, SKIP = new Set(['migrations', 'sessions', 'login_codes', 'play_sessions', 'push_subs', 'oauth_grants']); // kirish kalitlari nusxaga tushmaydi
/** Jadvallar bogʻliqlik tartibida: avval ota, keyin bola. */
async function tables() {
  const all = (await q(`select tablename t from pg_tables where schemaname='public' and not exists(select 1 from pg_depend d where d.objid=format('%I.%I',schemaname,tablename)::regclass and d.deptype='e')`)).map(r => r.t).filter(t => !SKIP.has(t)), deps = await q(`select distinct conrelid::regclass::text c, confrelid::regclass::text p from pg_constraint where contype='f' and conrelid<>confrelid and connamespace='public'::regnamespace`);
  const out = [], left = new Set(all);
  while (left.size) { const free = [...left].filter(t => !deps.some(d => d.c === t && left.has(d.p))).sort(); if (!free.length) throw new Error('Jadvallar aylanma bogʻlangan'); for (const t of free) { out.push(t); left.delete(t); } }
  return out;
}
const version = async () => (await one('select count(*)::int n from migrations')).n;
export async function dump() {
  await fsp.mkdir(DIR, { recursive: true });
  const name = `nuvi-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.gz`, file = path.join(DIR, name), z = zlib.createGzip(), f = fs.createWriteStream(file + '.tmp'); z.pipe(f);
  const put = async s => { if (!z.write(s + '\n')) await once(z, 'drain'); };
  try {
    await tx(async () => {
      await q('set transaction isolation level repeatable read'); const list = await tables();
      await put(JSON.stringify({ nuvi: 1, version: await version(), at: new Date(), tables: list }));
      let rows = 0;
      for (const t of list) {
        await put('#' + t); await q(`declare c no scroll cursor for select row_to_json(x)::text j from "${t}" x`);
        for (;;) { const r = await q('fetch 1000 from c'); if (!r.length) break; rows += r.length; for (const x of r) await put(x.j); }
        await q('close c');
      }
      await put('=' + rows); // oxirgi qator: fayl uzilib qolmaganini bildiradi
    });
    z.end(); await finished(f); await fsp.rename(file + '.tmp', file);
  } catch (e) { z.destroy(); f.destroy(); await fsp.rm(file + '.tmp', { force: true }); throw e; }
  for (const x of (await list()).slice(KEEP)) await fsp.rm(path.join(DIR, x.name));
  return name;
}
export async function list() {
  const n = (await fsp.readdir(DIR).catch(() => [])).filter(x => NAME.test(x)).sort().reverse();
  return Promise.all(n.map(async name => { const s = await fsp.stat(path.join(DIR, name)); return { name, size: s.size, at: s.mtime }; }));
}
const NAME = /^nuvi-[\d-]{19}\.gz$/;
export const filePath = name => need(NAME.test(name) && fs.existsSync(path.join(DIR, name)) && path.join(DIR, name), 'Nusxa topilmadi', 404);
/** Tekshirib, keyin tiklaydi: xato boʻlsa baza avvalgidek qoladi. */
export async function restore(file) {
  await tx(async () => {
    const lines = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
    let head, t, buf = [], n = 0, end = null; const flush = async () => { if (buf.length) await q(`insert into "${t}" select * from json_populate_recordset(null::"${t}",$1::json)`, ['[' + buf.join(',') + ']']); buf = []; };
    for await (const l of lines) {
      if (!head) { head = JSON.parse(l); if (head.nuvi !== 1) throw new Err('Bu nuvi nusxasi emas'); if (head.version !== await version()) throw new Err(`Nusxa boshqa versiyadan (${head.version}). Avval oʻsha versiyani oʻrnating.`); const now = await tables(); if (now.join() !== head.tables.join()) throw new Err('Jadvallar mos kelmadi'); await q(`truncate ${now.concat('sessions', 'login_codes', 'play_sessions', 'push_subs', 'oauth_grants').map(x => `"${x}"`).join(',')} cascade`); continue; }
      if (l[0] === '#') { await flush(); t = need(head.tables.includes(l.slice(1)) && l.slice(1), 'Nusxa buzilgan'); } else if (l[0] === '=') { await flush(); end = Number(l.slice(1)); } else { buf.push(l); n++; if (buf.length >= 500) await flush(); }
    }
    if (end !== n) throw new Err('Nusxa toʻliq emas');
    for (const s of await q(`select c.relname t, a.attname c, pg_get_serial_sequence(quote_ident(c.relname),a.attname) s from pg_class c join pg_attribute a on a.attrelid=c.oid and a.attnum>0 where c.relkind='r' and c.relnamespace='public'::regnamespace and pg_get_serial_sequence(quote_ident(c.relname),a.attname) is not null`)) await q(`select setval($1, (select coalesce(max("${s.c}"),0)+1 from "${s.t}"), false)`, [s.s]);
  });
}

/* ---------- S3 (Cloudflare R2, AWS, Backblaze...) ---------- */
const hm = (k, d) => crypto.createHmac('sha256', k).update(d).digest(), hx = d => crypto.createHash('sha256').update(d).digest('hex');
export function signS3(c, method, url, date = new Date()) {
  const u = new URL(url), t = date.toISOString().replace(/[-:]|\.\d{3}/g, ''), day = t.slice(0, 8), h = { host: u.host, 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD', 'x-amz-date': t }, names = Object.keys(h).join(';'), scope = `${day}/${c.region}/s3/aws4_request`;
  const canon = [method, u.pathname, '', ...Object.entries(h).map(([k, v]) => `${k}:${v}`), '', names, 'UNSIGNED-PAYLOAD'].join('\n');
  const sig = crypto.createHmac('sha256', hm(hm(hm(hm('AWS4' + c.secret, day), c.region), 's3'), 'aws4_request')).update(['AWS4-HMAC-SHA256', t, scope, hx(canon)].join('\n')).digest('hex');
  return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${c.key}/${scope}, SignedHeaders=${names}, Signature=${sig}` };
}
async function putS3(c, name, file) {
  const url = `${c.endpoint.replace(/\/+$/, '')}/${c.bucket}/${name}`, size = (await fsp.stat(file)).size, lib = url.startsWith('https') ? https : http;
  await new Promise((ok, no) => {
    const r = lib.request(url, { method: 'PUT', headers: { ...signS3(c, 'PUT', url), 'content-length': size }, timeout: 60000 }, x => { let b = ''; x.on('data', d => b += d); x.on('end', () => x.statusCode < 300 ? ok() : no(new Error(`S3 HTTP ${x.statusCode} ${/<Code>(\w+)/.exec(b)?.[1] || ''}`.trim()))); });
    r.on('timeout', () => r.destroy(new Error('S3 javob bermadi'))); r.on('error', no); const s = fs.createReadStream(file); s.on('error', e => r.destroy(e)); s.pipe(r);
  });
}
export async function checkS3(c) {
  if (!/^https:\/\/[\w.-]+(:\d+)?\/?$/.test(c.endpoint) && !process.env.S3_TEST) throw new Err('Endpoint https:// bilan boshlansin');
  if (!/^[a-z0-9.-]{3,63}$/.test(c.bucket)) throw new Err('Bucket nomi notoʻgʻri');
  const f = path.join(DIR, 'tekshiruv.txt'); await fsp.mkdir(DIR, { recursive: true }); await fsp.writeFile(f, 'nuvi');
  try { await putS3(c, 'nuvi/tekshiruv.txt', f); } catch (e) { throw new Err('Xotira qabul qilmadi: ' + e.message); } finally { await fsp.rm(f, { force: true }); }
}
async function upload(name) {
  const c = await config('s3'); if (!c) return;
  try {
    await putS3(c, 'nuvi/baza/' + name, path.join(DIR, name));
    const done = new Set((await q('select name from backed')).map(r => r.name)), send = async (key, file) => { if (done.has(key) || !fs.existsSync(file)) return; await putS3(c, 'nuvi/' + key, file); await q('insert into backed values($1) on conflict do nothing', [key]); };
    for (const v of await q(`select video->>'id' id from lessons where video->>'provider'='file'`)) await send('video/' + v.id, path.join(UPLOADS, v.id));
    for (const f of await q('select id from files where message_id is not null or submission_id is not null or lesson_id is not null')) await send('fayl/' + f.id, path.join(FILES, f.id));
    await markOk('s3');
  } catch (e) { await markBad('s3', e); throw e; }
}
let busy = false;
export async function run() {
  if (busy) throw new Err('Nusxa olinyapti, biroz kuting'); busy = true;
  try { const n = await dump(); await upload(n).catch(e => console.error('s3', e.message)); return n; } finally { busy = false; }
}
/** Kuniga bir marta. */
export async function daily() { const l = (await list())[0]; if (!busy && (!l || Date.now() - l.at > 23.5 * 36e5)) await run(); }
