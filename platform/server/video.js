// Dars videosi: ffmpeg uni shifrlangan boʻlaklarga boʻladi (HLS, AES-128). Asl MP4 hech kimga berilmaydi.
// Ombor ulangan boʻlsa, boʻlaklar va asl fayl oʻsha yerga koʻchadi (videos.playlist toʻladi), diskda hech narsa qolmaydi.
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import path from 'node:path'; import fsp from 'node:fs/promises'; import crypto from 'node:crypto';
import { q, one } from './db.js';
import { hash } from './util.js';
import { UPLOADS } from './files.js';
import * as ombor from './ombor.js';
import { notify, staff } from './bus.js';

const run = promisify(execFile), HLS = path.join(UPLOADS, 'hls'), SEG = 6;
const name = id => id.replace(/\.mp4$/, ''), dir = id => path.join(HLS, name(id)), parts = list => list.match(/^\d+\.ts$/gm) || [];
/** Kalit bazada saqlanmaydi: APP_SECRET va video raqamidan chiqadi. */
const keyOf = id => crypto.createHmac('sha256', process.env.APP_SECRET).update('hls:' + id).digest().subarray(0, 16);

export const add = (id, lesson_id) => q('insert into videos(id,lesson_id) values($1,$2) on conflict(id) do nothing', [id, lesson_id]);
export const drop = async id => {
  const v = await one('select playlist from videos where id=$1', [id]);
  if (v?.playlist && ombor.on()) await ombor.each([...parts(v.playlist).map(x => `hls/${name(id)}/${x}`), 'asl/' + id], 8, ombor.del);
  await q('delete from videos where id=$1', [id]); await fsp.rm(path.join(UPLOADS, id), { force: true }); await fsp.rm(dir(id), { recursive: true, force: true });
};
/** Tayyor boʻlaklarni omborga koʻchiradi. Roʻyxat bazaga hammasi yetib borgandan keyin yoziladi: yarim qolsa, qaytadan boshlanadi. */
async function move(id) {
  const list = await fsp.readFile(path.join(dir(id), 'i.m3u8'), 'utf8');
  await ombor.each(parts(list), 4, x => ombor.put(path.join(dir(id), x), `hls/${name(id)}/${x}`, 'video/mp2t'));
  await ombor.put(path.join(UPLOADS, id), 'asl/' + id, 'video/mp4');
  return list;
}
const tidy = async id => { await fsp.rm(dir(id), { recursive: true, force: true }); await fsp.rm(path.join(UPLOADS, id), { force: true }); };

async function split(id) {
  const src = path.join(UPLOADS, id), to = dir(id), key = path.join(to, 'k'), info = path.join(to, 'info');
  await fsp.rm(to, { recursive: true, force: true }); await fsp.mkdir(to, { recursive: true });
  const p = JSON.parse((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,pix_fmt', '-of', 'json', src])).stdout);
  const v = p.streams.find(s => s.codec_type === 'video'), a = p.streams.find(s => s.codec_type === 'audio'); if (!v) throw new Error('faylda video yoʻq');
  await fsp.writeFile(key, keyOf(id), { mode: 0o600 }); await fsp.writeFile(info, `k\n${key}\n`);
  try {
    await run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
      ...(v.codec_name === 'h264' && v.pix_fmt === 'yuv420p' ? ['-c:v', 'copy'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-threads', '2', '-force_key_frames', `expr:gte(t,n_forced*${SEG})`]),
      ...(!a || a.codec_name === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '128k']),
      '-f', 'hls', '-hls_time', String(SEG), '-hls_playlist_type', 'vod', '-hls_key_info_file', info, '-hls_segment_filename', path.join(to, '%04d.ts'), path.join(to, 'i.m3u8')], { maxBuffer: 1e7 });
  } finally { await fsp.rm(key, { force: true }); await fsp.rm(info, { force: true }); }
  return Math.round(Number(p.format.duration) || 0);
}
/** Navbatdagi bitta videoni tayyorlaydi. ponytail: bitta server, bitta navbat; koʻp server boʻlsa, qatorni qulflash kerak. */
export async function prepare() {
  const v = await one(`update videos set state='work' where id=(select id from videos where state='new' order by created_at limit 1) returning id,lesson_id`); if (!v) return false;
  try {
    const sec = await split(v.id); let list = null;
    if (ombor.on()) try { list = await move(v.id); } catch (e) { console.error('ombor', v.id, e.message); await q(`update videos set state='new' where id=$1`, [v.id]); return false; } // fayl joyida, keyingi aylanishda qayta uriniladi
    await q(`update videos set state='ready',seconds=$2,playlist=$3,error=null where id=$1`, [v.id, sec, list]); if (list) await tidy(v.id);
  } catch (e) {
    console.error('video', v.id, e.stderr || e.message); await fsp.rm(dir(v.id), { recursive: true, force: true });
    await q(`update videos set state='bad',error=$2 where id=$1`, [v.id, String(e.stderr || e.message).slice(0, 500)]);
    const l = await one('select title from lessons where id=$1', [v.lesson_id]);
    await notify(await staff('founder'), { kind: 'course', title: 'Video ochilmadi', body: `«${l?.title || ''}»: faylni qaytadan MP4 qilib yuklang`, link: 'kurslar/' + v.lesson_id });
  }
  return true;
}
/** Ishga tushganda: yarim qolgani va boʻlaklari yoʻqolgani (zaxiradan tiklash) qaytadan tayyorlanadi. */
export async function resume() {
  if (ombor.on()) await ombor.allow().catch(e => console.error(e.message));
  for (const v of await q('select id from videos where playlist is not null')) await tidy(v.id); // koʻchgan, lekin diskdan oʻchmay qolgani
  await q(`update videos set state='new' where state='work'`);
  for (const v of await q(`select id from videos where state='ready' and playlist is null`)) await fsp.access(path.join(dir(v.id), 'i.m3u8')).catch(() => q(`update videos set state='new' where id=$1`, [v.id]));
}

/* Yuklab olishni sekinlatish: boshida 40 boʻlak, keyin tomosha tezligidan 4 barobar. */
const seen = new Map();
const tooFast = k => { const now = Date.now(), b = seen.get(k) || { n: 40, at: now }; b.n = Math.min(40, b.n + (now - b.at) / 1000 / SEG * 4); b.at = now; const no = b.n < 1; if (!no) b.n--; seen.set(k, b); if (seen.size > 5000) for (const [x, y] of seen) if (now - y.at > 36e5) seen.delete(x); return no; };
const apple = ua => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Firefox/.test(ua));

/** /video/:token/:file. i: pleyer uchun roʻyxat, n: eski iPhone uchun, k: kalit, 0001.ts: boʻlak. */
export async function serve(req, res) {
  const { token, file } = req.params, no = c => res.sendStatus(c);
  if (/^(document|iframe|embed|object)$/.test(req.get('sec-fetch-dest') || '')) return no(403);
  const s = await one('select s.video,v.playlist from play_sessions s join videos v on v.id=s.video where token_hash=$1 and user_id=$2 and session_hash=$3 and active and expires_at>now() and s.video is not null', [hash(token), req.user.id, req.user.session_hash]);
  if (!s) return no(403);
  res.set('cache-control', 'private, no-store');
  if (file === 'i.m3u8' || file === 'n.m3u8') {
    const t = s.playlist || await fsp.readFile(path.join(dir(s.video), 'i.m3u8'), 'utf8').catch(() => null); if (!t) return no(404);
    return res.type('application/vnd.apple.mpegurl').send(file[0] === 'n' ? t.replace('URI="k"', 'URI="k?n"') : t);
  }
  if (file === 'k') {
    const k = Buffer.from(keyOf(s.video));
    // Pleyerga kalit niqoblangan holda boradi: roʻyxatni yuklab oladigan dasturlar uni ocholmaydi
    if ('n' in req.query) { if (!apple(req.get('user-agent') || '')) return no(403); } else { const m = crypto.createHash('sha256').update('nuvi:' + token).digest(); for (let i = 0; i < 16; i++) k[i] ^= m[i]; }
    return res.type('application/octet-stream').send(k);
  }
  if (!/^\d{4,6}\.ts$/.test(file)) return no(404);
  if (tooFast(req.user.id + s.video)) return res.set('retry-after', '3').sendStatus(429);
  if (s.playlist) return parts(s.playlist).includes(file) ? res.redirect(302, ombor.link('GET', `hls/${name(s.video)}/${file}`)) : no(404); // trafik ombordan, tezlik cheklovi bizda
  res.type('video/mp2t').sendFile(file, { root: dir(s.video) }, e => { if (e && !res.headersSent) no(e.status || 500); });
}
