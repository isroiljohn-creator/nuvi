// Video ombori (S3, Railway bucket). VIDEO_S3_* berilmasa, videolar avvalgidek diskda qoladi.
import crypto from 'node:crypto'; import fs from 'node:fs'; import fsp from 'node:fs/promises';
import http from 'node:http'; import https from 'node:https';

const E = process.env, hm = (k, d) => crypto.createHmac('sha256', k).update(d).digest(), enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
export const on = () => !!(E.VIDEO_S3_ENDPOINT && E.VIDEO_S3_BUCKET && E.VIDEO_S3_KEY && E.VIDEO_S3_SECRET);
/** Bucket nomi domen oldida turadi; mahalliy sinovda (localhost) yoʻlda. */
const root = () => { const u = new URL(E.VIDEO_S3_ENDPOINT); return u.hostname === 'localhost' ? `${u.origin}/${E.VIDEO_S3_BUCKET}` : `${u.protocol}//${E.VIDEO_S3_BUCKET}.${u.host}`; };
/** CSP uchun: pleyer boʻlaklarni shu manzildan oladi. */
export const origin = () => on() ? [new URL(root()).origin] : [];
/** Qisqa muddatli imzolangan havola (AWS Signature V4, soʻrov qatorida). */
export function link(method, key, sec = 300, query = {}, date = new Date()) {
  const u = new URL(root() + '/' + key), t = date.toISOString().replace(/[-:]|\.\d{3}/g, ''), scope = `${t.slice(0, 8)}/${E.VIDEO_S3_REGION || 'auto'}/s3/aws4_request`;
  const p = { ...query, 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${E.VIDEO_S3_KEY}/${scope}`, 'X-Amz-Date': t, 'X-Amz-Expires': sec, 'X-Amz-SignedHeaders': 'host' };
  const qs = Object.keys(p).sort().map(k => `${enc(k)}=${enc(p[k])}`).join('&'), canon = [method, u.pathname, qs, `host:${u.host}`, '', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const sig = scope.split('/').reduce(hm, 'AWS4' + E.VIDEO_S3_SECRET);
  return `${u.origin}${u.pathname}?${qs}&X-Amz-Signature=${hm(sig, ['AWS4-HMAC-SHA256', t, scope, crypto.createHash('sha256').update(canon).digest('hex')].join('\n')).toString('hex')}`;
}
const send = async (file, key, type) => {
  const size = (await fsp.stat(file)).size, url = link('PUT', key, 3600);
  await new Promise((ok, no) => {
    const r = (url.startsWith('https') ? https : http).request(url, { method: 'PUT', headers: { 'content-length': size, 'content-type': type }, timeout: 60000 }, x => { let b = ''; x.on('data', d => b += d); x.on('end', () => x.statusCode < 300 ? ok() : no(new Error(`ombor HTTP ${x.statusCode} ${/<Code>(\w+)/.exec(b)?.[1] || ''}`.trim()))); });
    r.on('timeout', () => r.destroy(new Error('ombor javob bermadi'))); r.on('error', no); const s = fs.createReadStream(file); s.on('error', e => r.destroy(e)); s.pipe(r);
  });
};
export async function put(file, key, type) { for (let i = 1; ; i++) try { return await send(file, key, type); } catch (e) { if (i === 3) throw e; await new Promise(r => setTimeout(r, 1000 * i)); } }
export async function del(key) { const r = await fetch(link('DELETE', key), { method: 'DELETE', signal: AbortSignal.timeout(20000) }); if (!r.ok && r.status !== 404) throw new Error('ombor HTTP ' + r.status); }
/** n tadan parallel. */
export async function each(list, n, fn) { const it = list.values(); await Promise.all(Array.from({ length: n }, async () => { for (const x of it) await fn(x); })); }
/** Brauzerga boʻlaklarni bizning saytlardan oʻqishga ruxsat. */
export async function allow() {
  const sites = [...new Set([E.ACADEMY_URL, E.PUBLIC_URL, E.CRM_URL, E.ADMIN_URL].filter(Boolean).map(u => new URL(u).origin))];
  const body = `<CORSConfiguration><CORSRule>${sites.map(s => `<AllowedOrigin>${s}</AllowedOrigin>`).join('')}<AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedHeader>*</AllowedHeader><MaxAgeSeconds>3600</MaxAgeSeconds></CORSRule></CORSConfiguration>`;
  const r = await fetch(link('PUT', '', 300, { cors: '' }), { method: 'PUT', body, headers: { 'content-type': 'application/xml', 'content-md5': crypto.createHash('md5').update(body).digest('base64') }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('ombor CORS HTTP ' + r.status);
}
