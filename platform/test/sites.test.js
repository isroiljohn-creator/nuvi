// Saytlar boʻlimi: ruxsat, tekshiruv, ommaviy manzil va brauzerdagi tahrir.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http';
import { start } from './helper.js'; import * as br from './browser.js'; import { clean } from '../server/sites.js';
const X = (id, type, value, label = 'Matn') => ({ id, type, value, label, group: 'Birinchi ekran' });
const FIELDS = [X('title', 'text', 'Eski sarlavha', 'Bosh sarlavha'), X('date', 'text', '8-dekabr', 'Sana'), X('go', 'link', 'https://t.me/nuvi', 'Havola'), X('pic', 'image', '/img/a.webp', 'Rasm'), X('deadline', 'date', '2026-12-08T11:00', 'Sanoq')];
let t, f, s, cu, site, reply = { pages: [{ id: 'a', path: '/a/', title: 'A sahifa', fields: FIELDS }, { id: 'b', path: '/b/', title: 'B sahifa', fields: FIELDS }] };
before(async () => {
  site = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(typeof reply === 'string' ? reply : JSON.stringify(reply)); }); await new Promise(r => site.listen(0, r));
  process.env.MARKETING_URL = process.env.SEMINAR_URL = 'http://localhost:' + site.address().port;
  if (br.skip) { t = await start('sites'); f = await t.as('900000001'); for (const [n, p, r] of [['Nigora', '900000002', 'seller'], ['Umida', '900000004', 'curator']]) await f.post('/api/team', { name: n, phone: p, role: r }); } else { await br.up('sites'); t = br.t; f = br.f; }
  s = await t.as('900000002'); cu = await t.as('900000004');
});
after(async () => { site.closeAllConnections(); site.close(); br.skip ? await t.stop() : await br.down(); });
const P = '/api/sites/marketing/a', pub = async (k = 'marketing') => (await (await fetch(t.base + '/api/site-content/' + k)).json()).pages, save = values => f.put(P, { values });

test('faqat asoschi koʻradi va oʻzgartiradi', async () => {
  for (const u of [s, cu]) { for (const p of ['/api/sites', P]) assert.equal((await u.get(p)).s, 403); assert.equal((await u.put(P, { values: { title: 'X' } })).s, 403); }
  const no = await t.as(); assert.equal((await no.get('/api/sites')).s, 401); assert.equal((await no.put(P, { values: { title: 'X' } })).s, 401);
  assert.equal((await fetch(t.base + P, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 403); assert.deepEqual(await pub(), {});
});
test('saqlash, ommaviy manzil, asliga qaytarish, tarix', async () => {
  assert.equal((await save({ title: '<b>Yangi</b>\n$& sarlavha', date: '15-yanvar' })).d.saved, 2); assert.deepEqual(await pub(), { a: { title: '<b>Yangi</b> $& sarlavha', date: '15-yanvar' } });
  assert.deepEqual((await f.get(P)).d.fields.slice(0, 2).map(x => [x.value, x.now]), [['Eski sarlavha', '<b>Yangi</b> $& sarlavha'], ['8-dekabr', '15-yanvar']]);
  assert.equal((await f.get('/api/sites')).d.find(x => x.key === 'marketing').pages[0].changed, 2); assert.deepEqual(await pub('seminar'), {});
  assert.equal((await save({ date: '15-yanvar' })).d.saved, 0); await save({ title: null }); assert.deepEqual(await pub(), { a: { date: '15-yanvar' } }); await save({ date: '8-dekabr' }); assert.deepEqual(await pub(), { a: {} });
  const log = (await f.get('/api/audit')).d.filter(x => x.action === 'sayt'); assert.equal(log.length, 3); assert.match(log[2].detail, /marketing\/a\/: Bosh sarlavha: Eski sarlavha → <b>Yangi/);
});
test('bir vaqtda ikki maydon saqlansa, ikkalasi ham qoladi', async () => { await Promise.all([save({ title: 'Bir' }), save({ date: 'Ikki' })]); assert.deepEqual(await pub(), { a: { title: 'Bir', date: 'Ikki' } }); await save({ title: null, date: null }); });
test('notoʻgʻri qiymat saqlanmaydi', async () => {
  for (const [k, v] of [['title', ' '], ['title', 5], ['title', 'x'.repeat(2001)], ['go', 'javascript:alert(1)'], ['go', ' JaVaScRiPt:alert(1)'], ['go', '//yomon.uz'], ['go', '/\\yomon.uz'], ['go', 'data:text/html,x'], ['go', 'https://a.uz/"onload=x'], ['pic', 'tel:+998901234567'], ['pic', 'data:image/svg+xml,x'], ['deadline', '2026-13-40T99:99'], ['deadline', '");alert(1)//']]) { const r = await save({ [k]: v }); assert.equal(r.s, 400, k + ' ' + v); assert.equal(r.d.field, k); }
  assert.equal((await save({ yoq: 'x' })).s, 409); assert.equal((await save({ title: 'Yaxshi', go: 'javascript:1' })).s, 400); assert.equal((await save([])).s, 400); assert.equal((await f.put(P, {})).s, 400);
  assert.equal((await f.get('/api/sites/marketing/zz')).s, 404); assert.equal((await f.get('/api/sites/__proto__/a')).s, 404); assert.equal((await fetch(t.base + '/api/site-content/constructor')).status, 404); assert.deepEqual((await pub()).a, {});
  for (const v of ['https://t.me/x?a=1', '/form/', '#joy', 'tel:+998901234567', 'mailto:a@b.uz']) assert.equal(clean('link', v), v); assert.equal(clean('text', 'a\u0000b\ud800'), 'a b\ufffd');
});
test('ommaviy manzilda boshqa sozlama chiqmaydi', async () => { await f.patch('/api/settings/plan', { month: 77 }); const r = await fetch(t.base + '/api/site-content/marketing'); assert.doesNotMatch(await r.text(), /77|plan|Asoschi/); assert.equal(r.headers.get('set-cookie'), null); });
test('sayt ishlamasa, sababi aytiladi, saqlangani turadi', async () => {
  await save({ title: 'Turadi' }); const ok = reply;
  try { for (reply of ['<html>', { pages: [] }, { pages: [{ id: '../x', fields: [] }] }, { pages: [{ id: 'a', fields: [{ id: 'x', value: 1, type: 'text' }] }] }]) { assert.equal((await f.get(P)).s, 502); assert.match((await f.get('/api/sites')).d[0].error, /ochilmadi/); } } finally { reply = ok; }
  assert.equal((await pub()).a.title, 'Turadi'); await save({ title: null });
});
test('brauzerda: tahrir, xato, qidiruv, asliga qaytarish', { skip: br.skip }, async () => {
  const p = await br.open('900000001'); await p.click('#nav a[href="#umumiy"]').catch(() => {}); await p.nav('saytlar'); await p.click('a[href="#saytlar/marketing/a"]'); await p.fill('#sx-0', '<img src=x onerror=alert(1)>'); await p.fill('#sx-2', 'javascript:1'); await p.click('.sbar .btn.p'); await p.locator('.sfx .err, #toast', { hasText: 'bilan boshlansin' }).first().waitFor(); assert.equal(await p.evaluate(() => document.activeElement.id), 'sx-2'); assert.deepEqual((await pub()).a, {});
  await p.evaluate(() => { location.hash = 'umumiy'; }); await p.locator('#modal h1', { hasText: 'saqlanmadi' }).waitFor(); await p.click('[data-a=stay]');
  await p.click('[data-a=sitereset][data-v="2"]'); assert.equal(await p.inputValue('#sx-2'), 'https://t.me/nuvi'); await p.click('.sbar .btn.p'); await p.toast('1 ta matn saqlandi'); assert.deepEqual((await pub()).a, { title: '<img src=x onerror=alert(1)>' }); assert.equal(await p.locator('main img').count(), 0);
  await p.fill('#sq', 'dekabr'); assert.equal(await p.locator('.sfx:visible').count(), 1); await p.fill('#sq', 'zzz'); await p.locator('#sq-0').waitFor(); await p.fill('#sq', ''); await p.click('[data-a=sitereset][data-v="0"]'); await p.click('.sbar .btn.p'); await p.toast('saqlandi'); await p.waitForFunction(() => D.fields[0].now === 'Eski sarlavha'); assert.deepEqual((await pub()).a, {});
  await p.nav('saytlar'); await p.context().close();
  const x = await br.open('900000002'); assert.equal(await x.locator('#nav a[href="#saytlar"]').count(), 0); await x.evaluate(() => { location.hash = 'saytlar'; }); await x.locator('main h1', { hasText: 'sizga ochiq emas' }).waitFor(); await x.context().close(); assert.deepEqual(br.errs, []);
});
test('mahsulotlar alohida domenda: Saytlar faqat boshqaruvda, ommaviy manzil kirishsiz ishlaydi', { skip: br.skip }, async () => {
  const P0 = new URL(t.base).port, u = h => `http://${h}.localhost:${P0}`; Object.assign(process.env, { CRM_URL: u('crm'), ACADEMY_URL: u('academy'), ADMIN_URL: u('admin') });
  try {
    const { linkTo } = await import('../server/products.js'); assert.equal(linkTo('saytlar/marketing/a'), u('admin') + '/#saytlar/marketing/a');
    await save({ title: 'Domenda' });
    const w = await (await br.open('900000001')).context().newPage(), nav = async h => { await w.goto(u(h)); await w.fill('#lg-phone', '900000001'); await w.click('form .btn.p'); await w.waitForSelector('#lg-code'); const r = await w.evaluate(() => fetch('/api/site-content/marketing').then(async r => [r.status, await r.json()])); assert.deepEqual(r, [200, { pages: { a: { title: 'Domenda' } } }]); await w.fill('#lg-code', (await w.locator('main p').first().textContent()).match(/\d{6}/)[0]); await w.waitForSelector('#nav'); return w.locator('#nav a[href="#saytlar"]').count(); };
    assert.equal(await nav('crm'), 0); assert.equal(await nav('admin'), 1); await w.click('#nav a[href="#saytlar"]'); await w.click('a[href="#saytlar/marketing/a"]'); await w.waitForSelector('#sx-0'); assert.equal(await w.inputValue('#sx-0'), 'Domenda'); await w.context().close();
  } finally { for (const k of ['CRM_URL', 'ACADEMY_URL', 'ADMIN_URL']) delete process.env[k]; await save({ title: null }); }
});
