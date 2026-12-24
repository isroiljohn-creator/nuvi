import { execFileSync } from 'node:child_process';
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import path from 'node:path'; import crypto from 'node:crypto'; import fs from 'node:fs';
const box = new Map(), gets = []; let down = 0;
const s3 = http.createServer(async (q, r) => { const b = []; for await (const c of q) b.push(c); const u = new URL(q.url, 'http://x'); if (down) { down--; return r.writeHead(500).end(); } if (!u.searchParams.get('X-Amz-Signature')) return r.writeHead(403).end(); if (q.method === 'GET') gets.push(q.headers); if (q.method === 'PUT') box.set(u.pathname, Buffer.concat(b)); if (q.method === 'DELETE') box.delete(u.pathname); const d = box.get(u.pathname); r.writeHead(q.method === 'GET' && !d ? 404 : 200, q.headers.origin === process.env.PUBLIC_URL ? { 'access-control-allow-origin': q.headers.origin } : {}).end(q.method === 'GET' ? d : ''); });
await new Promise(r => s3.listen(0, r));
Object.assign(process.env, { VIDEO_S3_ENDPOINT: 'http://localhost:' + s3.address().port, VIDEO_S3_BUCKET: 'sinov', VIDEO_S3_KEY: 'K', VIDEO_S3_SECRET: 'S', VIDEO_S3_REGION: 'auto' });
const { chromium } = await import('playwright-core'), CHROME = process.env.CHROME || '/opt/pw-browsers/chromium', skip = !fs.existsSync(CHROME);
const { start } = await import('./helper.js'); let t, f, u, c;
before(async () => { t = await start('ombor'); f = await t.as('900000001'); c = await t.course(f); const l = (await f.post('/api/leads', { name: 'Ali', phone: '905551234', course_id: c.c })).d.id; await f.post(`/api/leads/${l}/payment`, { amount: 1000000 }); u = await t.as('905551234'); });
after(async () => { await t.stop(); s3.closeAllConnections(); s3.close(); });
test('imzo AWS hujjatidagi namunaga mos', async () => {
  const { link } = await import('../server/ombor.js'), old = { ...process.env };
  Object.assign(process.env, { VIDEO_S3_ENDPOINT: 'https://s3.amazonaws.com', VIDEO_S3_BUCKET: 'examplebucket', VIDEO_S3_KEY: 'AKIAIOSFODNN7EXAMPLE', VIDEO_S3_SECRET: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', VIDEO_S3_REGION: 'us-east-1' });
  assert.match(link('GET', 'test.txt', 86400, {}, new Date('2013-05-24T00:00:00Z')), /Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/); Object.assign(process.env, old);
});
test('video omborga koʻchadi, diskda qolmaydi, oʻquvchi imzolangan havola oladi', async () => {
  const id = c.lessons[0], file = crypto.randomUUID() + '.mp4', P = path.join(process.env.UPLOAD_DIR, file), vid = await import('../server/video.js');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=d=14:s=320x180:r=10', '-c:v', 'libx264', '-g', '20', '-pix_fmt', 'yuv420p', P]); await (await import('../server/learn.js')).setVideo(id, file);
  down = 1000; await vid.prepare(); down = 0; assert.ok(fs.existsSync(P), 'ombor ishlamasa, asl fayl yoʻqolmaydi'); for (let i = 0; i < 4; i++) try { await t.ready(file); break; } catch (e) { if (i === 3) throw e; } // fon navbati hali eski urinishda boʻlishi mumkin
  assert.ok(!fs.existsSync(P)); assert.ok(!fs.existsSync(path.join(process.env.UPLOAD_DIR, 'hls', file.slice(0, -4)))); assert.ok(box.has('/sinov/asl/' + file));
  const p = (await u.post(`/api/lessons/${id}/play`)).d, m = await (await u.raw(p.src + 'i.m3u8')).text(); assert.match(m, /AES-128,URI="k"/); assert.doesNotMatch(m, /X-Amz|localhost/);
  const g = await u.get(p.src + '0000.ts'); assert.equal(g.s, 302); assert.match(g.h.get('location'), /X-Amz-Expires=300/); const seg = Buffer.from(await (await fetch(g.h.get('location'))).arrayBuffer()); assert.ok(seg.length > 1000); assert.notEqual(seg[0], 0x47, 'omborda shifrlangan');
  assert.equal((await u.get(p.src + '0099.ts')).s, 404); assert.equal((await f.get(p.src + '0000.ts')).s, 403);
  let stop = false; for (let i = 0; i < 60 && !stop; i++) stop = (await u.get(p.src + '0001.ts')).s === 429; assert.ok(stop, 'tezlik cheklovi ishlaydi');
  await vid.resume(); assert.equal((await t.one('select state from videos where id=$1', [file])).state, 'ready', 'qayta ishga tushganda qayta tayyorlanmaydi');
  if (!skip) { // haqiqiy Chrome: boshqa manzildagi bucketdan oʻynaydi (CSP, CORS, yoʻnaltirish)
    gets.length = 0; const b = await chromium.launch({ executablePath: CHROME }), p = await (await b.newContext()).newPage(); await p.goto(t.base); await p.fill('#lg-phone', '905551234'); await p.click('form .btn.p'); await p.waitForSelector('#lg-code'); await p.fill('#lg-code', (await p.locator('main p').first().textContent()).match(/\d{6}/)[0]); await p.waitForSelector('#nav');
    await p.evaluate(id => { location.hash = 'darslar/' + id; }, id); await p.click('#vid .big'); await p.waitForFunction(() => { const m = document.querySelector('.vid video'); return m && m.currentTime > .3 && m.videoWidth === 320; }, null, { timeout: 20000 }); await b.close();
    assert.ok(gets.length, 'boʻlaklar ombordan keldi');
  }
  await vid.drop(file); assert.equal([...box.keys()].filter(k => k.includes(file.slice(0, -4))).length, 0, 'oʻchirilganda ombordan ham ketadi');
});
