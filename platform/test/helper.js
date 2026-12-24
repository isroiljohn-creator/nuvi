import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import pg from 'pg';
const ROOT = process.env.TEST_DATABASE_URL || 'postgres://nuvi:nuvi@localhost/nuvi_dev';
/** Har test fayliga alohida baza, soxta tashqi xizmatlar bilan. */
export async function start(name) {
  const db = 'nuvi_test_' + name, root = new pg.Client(ROOT);
  await root.connect(); await root.query(`drop database if exists ${db} with (force)`); await root.query(`create database ${db}`); await root.end();
  const sent = [], reply = {}; let mid = 1000;
  const mock = http.createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c;
    let j = b; if (b.startsWith('{')) try { j = JSON.parse(b); } catch {} sent.push({ url: req.url, body: j, headers: req.headers });
    const k = Object.keys(reply).find(k => req.url.includes(k));
    const r = k ? (typeof reply[k] === 'function' ? reply[k](j) : reply[k]) : { ok: true, result: { username: 'nuvi_bot', message_id: ++mid } };
    if (Buffer.isBuffer(r)) return res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(r);
    res.writeHead(r.$status || 200, { 'content-type': 'application/json' }).end(JSON.stringify(r));
  });
  await new Promise(r => mock.listen(0, r));
  const m = 'http://localhost:' + mock.address().port, u = new URL(ROOT); u.pathname = '/' + db;
  const probe = http.createServer(); await new Promise(r => probe.listen(0, r)); const port = probe.address().port; await new Promise(r => probe.close(r));
  Object.assign(process.env, { DATABASE_URL: u.href, APP_SECRET: 'x'.repeat(40), DEV_LOGIN: '1', NO_LIMIT: '1', FOUNDER_PHONE: '900000001', FOUNDER_NAME: 'Asoschi Bir', TELEGRAM_API: m, INSTAGRAM_API: m, VDO_API: m, AI_BASE_URL: m, PUSH_API: m + '/push', S3_TEST: '1', UPLOAD_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'nuvi-test-')), PUBLIC_URL: 'http://localhost:' + port, PORT: String(port) });
  delete process.env.ANTHROPIC_API_KEY;
  const { boot } = await import('../server/index.js'), dbm = await import('../server/db.js');
  const srv = (await boot()).listen(port), base = 'http://localhost:' + port;
  const as = async phone => {
    let cookie = '';
    const call = async (method, path, body, headers = {}) => {
      const r = await fetch(base + path, { method, redirect: 'manual', headers: { ...(body instanceof FormData ? {} : { 'content-type': 'application/json' }), 'x-nuvi': '1', cookie, ...headers }, body: body === undefined ? undefined : body instanceof FormData ? body : typeof body === 'string' ? body : JSON.stringify(body) });
      const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
      const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; } return { s: r.status, d, h: r.headers };
    };
    if (phone) { const c = await call('POST', '/api/login/start', { phone }); const v = await call('POST', '/api/login/verify', { phone, code: c.d.code }); if (v.s !== 200) throw new Error('login ' + JSON.stringify([c, v])); }
    const file = (name, data, type = '') => { const d = new FormData(); d.append('file', new Blob([data], { type }), name); return call('POST', '/api/files', d); };
    return { file, raw: (p, h = {}) => fetch(base + p, { headers: { cookie, ...h } }), get: (p, h) => call('GET', p, undefined, h), post: (p, b = {}, h) => call('POST', p, b, h), patch: (p, b) => call('PATCH', p, b), put: (p, b = {}) => call('PUT', p, b), del: p => call('DELETE', p) };
  };
  /** Kurs: 3 modul x 2 dars, 3 000 000 soʻm. */
  const course = async f => {
    const c = (await f.post('/api/courses', { title: 'Content Factory', price: 3000000 })).d.id, lessons = [];
    for (let i = 0; i < 3; i++) { const mo = (await f.post('/api/modules', { course_id: c, title: 'M' + i })).d.id; for (let j = 0; j < 2; j++) lessons.push((await f.post('/api/lessons', { module_id: mo, title: `D${i}${j}`, minutes: 5, published: true, notes: 'Konspekt', task: j ? 'Yozing' : '', quiz: j ? null : { q: 'Qaysi?', options: ['a', 'b'], answer: 1 } })).d.id); }
    return { c, lessons };
  };
  const ready = async id => { const { prepare } = await import('../server/video.js'); for (let i = 0; i < 40; i++) { await prepare(); const v = await dbm.one('select state from videos where id=$1', [id]); if (v?.state === 'ready') return; if (v?.state === 'bad') throw new Error('video ochilmadi'); await new Promise(r => setTimeout(r, 200)); } throw new Error('video tayyor boʻlmadi'); };
  return { ready, base, mock: m, as, sent, reply, course, q: dbm.q, one: dbm.one, stop: async () => { srv.closeAllConnections(); srv.close(); mock.closeAllConnections(); mock.close(); await dbm.pool.end(); fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } };
}
