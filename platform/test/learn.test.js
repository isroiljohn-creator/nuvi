import { execFileSync } from 'node:child_process';
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js'; import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nuvi'));
const { start } = await import('./helper.js');
let t, f, k, u, c, lead, enr;
before(async () => { t = await start('learn'); f = await t.as('900000001'); await f.post('/api/team', { name: 'Umida', phone: '900000004', role: 'curator' }); k = await t.as('900000004'); c = await t.course(f);
  lead = (await f.post('/api/leads', { name: 'Malika', phone: '905551234', course_id: c.c })).d.id; await f.post(`/api/leads/${lead}/payment`, { amount: 1000000 }); u = await t.as('905551234'); enr = (await u.get('/api/learn')).d.id; });
after(() => t.stop());
test('yopiq dars har qanday yoʻldan yopiq', async () => {
  const x = c.lessons[2]; assert.equal((await u.get('/api/lessons/' + x)).s, 402);
  for (const p of ['play', 'finish', 'quiz', 'tutor', 'curator']) assert.equal((await u.post(`/api/lessons/${x}/${p}`, { choice: 1, text: 'a' })).s, 402, p);
  assert.equal((await u.post('/api/homework/' + c.lessons[3], { answer: 'a' })).s, 402); assert.equal((await u.get('/api/leads')).s, 403);
});
test('dars, savol, ball faqat bir marta', async () => {
  const v = (await u.get('/api/lessons/' + c.lessons[0])).d; assert.equal(v.quiz.answer, undefined, 'javob oldindan oshkor boʻlmaydi'); assert.match(v.wm, /Malika, \+998905551234/);
  assert.equal((await u.post(`/api/lessons/${c.lessons[0]}/finish`)).d.points, 20); assert.equal((await u.post(`/api/lessons/${c.lessons[0]}/finish`)).d.points, 0);
  assert.equal((await u.post(`/api/lessons/${c.lessons[0]}/quiz`, { choice: 0 })).d.ok, false); assert.equal((await u.post(`/api/lessons/${c.lessons[0]}/quiz`, { choice: 1 })).d.points, 0);
  assert.equal((await u.get('/api/ranking')).d.top[0].xp, 20);
});
test('video: shifrlangan, faqat oʻz sessiyasida, ikkinchi qurilma birinchisini toʻxtatadi', async () => {
  const id = c.lessons[0], file = crypto.randomUUID() + '.mp4', vid = await import('../server/video.js'), P = path.join(process.env.UPLOAD_DIR, file);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=d=14:s=320x180:r=10', '-f', 'lavfi', '-i', 'sine=d=14', '-c:v', 'libx264', '-g', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', P]); await (await import('../server/learn.js')).setVideo(id, file);
  assert.equal((await u.post(`/api/lessons/${id}/play`)).s, 503, 'tayyor boʻlmagan video'); await vid.prepare(); await t.ready(file);
  const p = (await u.post(`/api/lessons/${id}/play`)).d, raw = async (n, h = {}) => { const r = await u.raw(p.src + n, h); return { s: r.status, h: r.headers, b: Buffer.from(await r.arrayBuffer()) }; }, r = await raw('i.m3u8'); assert.equal(r.s, 200); assert.equal(r.h.get('cache-control'), 'private, no-store'); assert.match(r.b.toString(), /AES-128,URI="k"/);
  // Boʻlak shifrlangan: MPEG-TS belgisi (0x47) faqat niqobi yechilgan kalit bilan chiqadi
  const seg = (await raw('0000.ts')).b, k = (await raw('k')).b, mask = crypto.createHash('sha256').update('nuvi:' + p.token).digest();
  const dec = key => { const d = crypto.createDecipheriv('aes-128-cbc', key, Buffer.alloc(16)); d.setAutoPadding(false); return d.update(seg); }; assert.notEqual(dec(k)[0], 0x47, 'kalit ochiq bormaydi'); const o = dec(Buffer.from(k.map((b, i) => b ^ mask[i]))); assert.equal(o[0], 0x47); assert.equal(o[188], 0x47);
  assert.equal((await raw('k?n')).s, 403); assert.equal((await raw(file)).s, 404, 'asl MP4 berilmaydi'); assert.equal((await raw('i.m3u8', { 'sec-fetch-dest': 'document' })).s, 403);
  let stop = false; for (let i = 0; i < 60 && !stop; i++) stop = (await raw('0001.ts')).s === 429; assert.ok(stop, 'ketma-ket yuklab olish toʻxtaydi'); p.src += 'i.m3u8';
  assert.equal((await (await t.as()).get(p.src)).s, 401); assert.equal((await f.get(p.src)).s, 403);
  const u2 = await t.as('905551234'); assert.equal((await u2.get(p.src)).s, 403, 'havola boshqa qurilmada ishlamaydi');
  assert.equal((await u.post('/api/play/ping', { token: p.token })).d.ok, true); await u2.post(`/api/lessons/${id}/play`); assert.equal((await u.post('/api/play/ping', { token: p.token })).d.ok, false); assert.equal((await u.get(p.src)).s, 403);
  await f.post('/api/lessons', { id, module_id: 1, title: 'D00', minutes: 5, published: true, drm_id: 'abcdef123456' }); await f.put('/api/integrations/drm', { secret: 'V' }); t.reply['/otp'] = { otp: 'O', playbackInfo: 'P' };
  assert.match((await u.post(`/api/lessons/${id}/play`)).d.frame, /otp=O/); assert.match(t.sent.at(-1).body.annotate, /Malika \+998905551234/);
});
test('vazifa: topshirish, AI bahosi, qaytarish, qabul', async () => {
  t.reply['/v1/messages'] = b => ({ id: 'm', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify(b.output_config.format.schema.properties.score ? { score: 78, feedback: 'Raqam qoʻshing' } : { answer: 'Misol: ...', needs_curator: false }) }] });
  await f.put('/api/integrations/ai', { key: 'sk' }); const id = c.lessons[1]; await u.post(`/api/lessons/${id}/finish`);
  assert.equal((await u.get('/api/homework')).d.length, 1); assert.equal((await u.post('/api/homework/' + id, { answer: ' ' })).s, 400); assert.equal((await u.post('/api/homework/' + id, { answer: 'Javobim' })).d.points, 50); assert.equal((await u.post('/api/homework/' + id, { answer: 'Yana' })).s, 400);
  const r = (await k.get('/api/reviews')).d[0]; let one; for (let i = 0; i < 40 && !one?.ai_score; i++) { one = (await k.get('/api/reviews/' + r.id)).d; await new Promise(z => setTimeout(z, 25)); } assert.equal(one.ai_score, 78);
  assert.equal((await k.post('/api/reviews/' + r.id, { status: 'fix', feedback: '' })).s, 400); await k.post('/api/reviews/' + r.id, { status: 'fix', feedback: 'Qayta' }); assert.equal((await u.get('/api/homework/' + id)).d.feedback, 'Qayta');
  assert.equal((await u.post('/api/homework/' + id, { answer: 'Yangi' })).d.points, 0); await k.post('/api/reviews/' + r.id, { status: 'ok', feedback: 'Zoʻr' }); assert.equal((await u.get('/api/homework/' + id)).d.status, 'ok');
});
test('AI ustoz va kurator', async () => {
  const id = c.lessons[1]; assert.equal((await u.post(`/api/lessons/${id}/tutor`, { text: 'Misol' })).d.answer, 'Misol: ...'); const s = t.sent.filter(x => x.url.includes('/v1/messages')).at(-1); assert.match(s.body.system[0].text, /Konspekt/);
  await u.post(`/api/lessons/${id}/curator`, { text: 'Savolim bor' }); const x = (await k.get('/api/questions')).d[0]; await k.post('/api/questions/' + x.id, { text: 'Javob' }); assert.ok((await u.get(`/api/lessons/${id}/tutor`)).d.some(m => m.body === 'Kurator: Javob'));
});
test('ruxsat: asoschi qoʻlda ochadi, kurator qila olmaydi', async () => { assert.equal((await k.put(`/api/enrollments/${enr}/override`, { value: 'open' })).s, 403); assert.equal((await f.put(`/api/enrollments/${enr}/override`, { value: 'open' })).d.open, 6); assert.equal((await u.get('/api/lessons/' + c.lessons[5])).s, 200); await f.put(`/api/enrollments/${enr}/override`, { value: '' }); });
test('MCP: OAuth, oʻqish, ruxsat soʻrash', async () => {
  const a = await t.as(), cb = 'https://claude.ai/api/mcp/auth_callback';
  const cl = (await a.post('/register', { client_name: 'Claude', redirect_uris: [cb], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] })).d;
  const ver = crypto.randomBytes(32).toString('base64url'), q = '/authorize?' + new URLSearchParams({ client_id: cl.client_id, redirect_uri: cb, response_type: 'code', state: 'S', code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(ver).digest('base64url') });
  assert.match((await a.get(q)).h.get('location'), /^\/\?next=/); assert.equal((await k.get(q)).s, 403);
  const html = (await f.get(q)).d, tk = html.match(/name="t" value="([^"]+)"/)[1], form = b => [new URLSearchParams(b).toString(), { 'content-type': 'application/x-www-form-urlencoded' }];
  assert.equal((await k.post('/oauth/consent', ...form({ t: tk, c: cl.client_id, ok: 1 }))).s, 400);
  const tk2 = (await f.get(q)).d.match(/name="t" value="([^"]+)"/)[1], to = new URL((await f.post('/oauth/consent', ...form({ t: tk2, c: cl.client_id, ok: 1 }))).h.get('location')); assert.equal(to.searchParams.get('state'), 'S');
  const ex = () => a.post('/token', ...form({ grant_type: 'authorization_code', code: to.searchParams.get('code'), code_verifier: ver, client_id: cl.client_id, redirect_uri: cb }));
  const tok = (await ex()).d; assert.ok(tok.access_token); assert.equal((await ex()).s, 400, 'kod bir martalik');
  const m = new Client({ name: 'x', version: '1' }); await m.connect(new StreamableHTTPClientTransport(new URL(t.base + '/mcp'), { requestInit: { headers: { authorization: 'Bearer ' + tok.access_token } } }));
  const call = async (name, args = {}) => { const r = await m.callTool({ name, arguments: args }); return r.content[0].text; };
  assert.ok((await m.listTools()).tools.length > 15); assert.match(await call('lidlar_royxati'), /Malika/);
  assert.match(await call('ruxsat_ozgartirish', { yozilish_id: enr, holat: 'ochiq' }), /Ruxsat kutilmoqda/); assert.equal((await u.get('/api/learn')).d.access.open, 2, 'tasdiqsiz oʻzgarmaydi');
  const ap = (await f.get('/api/overview')).d.approvals[0]; assert.match(ap.summary, /Malika/); assert.equal(ap.via, 'Claude'); assert.equal((await k.post('/api/approvals/' + ap.id, { ok: true })).s, 403);
  assert.equal((await f.post('/api/approvals/' + ap.id, { ok: true })).s, 200); assert.equal((await u.get('/api/learn')).d.access.open, 6); assert.equal((await f.post('/api/approvals/' + ap.id, { ok: true })).s, 404);
  assert.match(await call('lid_ochirish', { lid_id: lead }), /yopilgan/); await f.patch('/api/settings/tools', { write: 'auto' }); assert.match(await call('lid_yangilash', { lid_id: lead, teglar: ['VIP'] }), /Yangilandi/); await m.close();
  assert.equal((await f.get('/api/mcp-info')).d.apps[0].name, 'Claude'); await f.del('/api/mcp-info/' + cl.client_id); assert.equal((await a.post('/mcp', {}, { authorization: 'Bearer ' + tok.access_token })).s, 401);
});
