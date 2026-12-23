// Haqiqiy brauzerda toʻliq yoʻllar. Chrome yoʻli: CHROME=/path/to/chrome
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { chromium } from 'playwright-core'; import { start } from './helper.js';
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium', skip = !fs.existsSync(CHROME) && 'Chrome topilmadi';
let t, f, b, c; const errs = [];
before(async () => { if (skip) return; t = await start('ui'); f = await t.as('900000001'); await f.post('/api/team', { name: 'Nigora', phone: '900000002', role: 'seller' }); await f.post('/api/team', { name: 'Umida', phone: '900000004', role: 'curator' }); await f.post('/api/team', { name: 'Sardor', phone: '900000012', role: 'seller' }); await f.post('/api/team', { name: 'Aziz', phone: '900000014', role: 'curator' }); c = await t.course(f); b = await chromium.launch({ executablePath: CHROME, args: ['--disable-component-update', '--disable-background-networking'] }); });
after(async () => { if (skip) return; await b.close(); await t.stop(); });
const open = async (phone, mobile) => {
  const x = await b.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } }), p = await x.newPage(); p.setDefaultTimeout(5000);
  p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\.g/, r => r.abort());
  await p.goto(t.base); await p.fill('#lg-phone', phone); await p.click('form .btn.p'); await p.waitForSelector('#lg-code'); await p.fill('#lg-code', (await p.locator('main p').textContent()).match(/\d{6}/)[0]); await p.click('form .btn.p'); await p.waitForSelector('#nav');
  p.nav = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForFunction(h => location.hash === '#' + h && S.view + (S.arg ? '/' + S.arg : '') === h && !document.querySelector('#main[data-busy]'), h); };
  p.calm = re => p.waitForFunction(re => new RegExp(re).test(location.hash) && '#' + S.view + '/' + S.arg === location.hash && !document.querySelector('#main[data-busy]'), re);
  p.pick = async (id, text) => { await p.click(`#${id}-b`); await p.locator(`#${id}-l [role=option]`, { hasText: text }).first().click(); };
  p.toast = s => p.locator('#toast', { hasText: s }).waitFor();
  return p;
};
test('yoʻllar', { skip, concurrency: 3 }, async g => { await Promise.all([
...[false, true].map(m => g.test(`sotuvchi → oʻquvchi → kurator ${m ? '(telefon)' : '(kompyuter)'}`, async () => {
  const tel = m ? '905557002' : '905557001', name = m ? 'Mobil Mijoz' : 'Desk Mijoz', s = await open(m ? '900000012' : '900000002', m);
  await s.nav('lidlar'); await s.click('[data-a=newlead]'); await s.click('#modal .btn.p'); await s.locator('#n-name-e').waitFor();
  await s.fill('#n-name', name); await s.fill('#n-phone', tel); await s.pick('n-course', 'Content Factory'); await s.click('#modal .btn.p');
  await s.locator('#drawer h1', { hasText: name }).waitFor();
  await s.pick('stage', 'Taklif'); await s.toast('Saqlandi');
  await s.click('.more summary'); await s.fill('#e-tags', 'VIP, issiq'); await s.press('#e-tags', 'Tab'); await s.waitForFunction(() => document.querySelector('#e-tags')?.value === 'VIP, issiq' && !document.activeElement?.matches('#e-tags'));
  await s.click('#drawer [data-a=pay]'); await s.fill('#pay-sum', '9000000'); await s.click('#modal .btn.p'); await s.locator('#pay-sum-e', { hasText: 'gacha' }).waitFor();
  await s.fill('#pay-sum', '3000000'); assert.equal(await s.inputValue('#pay-sum'), '3 000 000'); await s.pick('pay-how', 'Karta'); await s.click('#modal .btn.p'); await s.locator('#drawer', { hasText: '6 / 6 dars ochiq' }).waitFor();
  const u = await open(tel, m); await u.locator('.cont a').click(); await u.locator('h1', { hasText: 'D00' }).waitFor(); await u.click('[data-a=fin]'); await u.click('#modal [data-a=quiz][data-v="1"]'); await u.locator('#modal h1', { hasText: '+10 ball' }).waitFor();
  await u.click('[data-a=nextl]'); await u.locator('main h1', { hasText: 'D01' }).waitFor(); await u.click('[data-a=aiopen]'); await u.fill('#ask', 'Savol ' + tel); await u.click('#drawer .btn.p'); await u.toast('kuratorga'); await u.click('#drawer [data-a=close]');
  await u.click('[data-a=fin]'); await u.locator('.fin h1', { hasText: 'Modul tugadi' }).waitFor(); await u.click('.fin .btn'); await u.locator('main h1', { hasText: 'D10' }).waitFor(); await u.nav('vazifalar'); await u.locator('.ln').first().click(); await u.calm('vazifalar/'); await u.fill('#hw-text', 'Javobim ' + tel); await u.click('main .btn.p'); await u.toast('+50 ball');
  const k = await open(m ? '900000014' : '900000004', m); await k.locator('.ln', { hasText: name }).click(); await k.calm('tekshiruv/'); await k.locator('.quote', { hasText: tel }).waitFor(); await k.click('button[value=fix]'); await k.toast('tuzatish'); await k.fill('#g-fb', 'Zoʻr'); await k.click('button[value=ok]'); await k.toast('Qabul qilindi');
  await k.nav('savollar'); await k.locator('.ln', { hasText: tel }).click(); await k.calm('savollar/'); await k.fill('#ans', 'Ha'); await k.click('main form .btn.p'); await k.toast('yuborildi');
  await u.nav('vazifalar'); await u.locator('.ln', { hasText: 'Qabul qilindi' }).waitFor(); await u.evaluate(() => { location.hash = 'sozlama'; }); await u.locator('.cont').waitFor(); assert.equal(await u.locator('[data-a=apps]').count(), 0);
  for (const x of [s, u, k]) await x.context().close();
})),
g.test('asoschi: voronka, maydon, avtomatik xabar, dars, ruxsat', async () => {
  const p = await open('900000001'); await p.click('[data-a=apps]'); await p.locator('#menu a', { hasText: 'CRM' }).click(); await p.locator('h1', { hasText: 'Lidlar' }).waitFor();
  await p.nav('sozlama/voronka-0'); await p.fill('#pp-name', 'Korporativ'); await p.click('[data-a=sadd]'); await p.fill('#ps-2', 'Shartnoma'); await p.click('[data-a=sup][data-v="2"]'); await p.click('main .btn.p[class="btn p"]'); await p.locator('.ln', { hasText: 'Yangi, Shartnoma, Suhbatda' }).waitFor();
  await p.nav('sozlama/maydon'); await p.click('[data-a=field]'); await p.fill('#fd-name', 'Shahar'); await p.pick('fd-type', 'Roʻyxatdan'); await p.fill('#fd-opts', 'Toshkent\nBuxoro'); await p.click('#modal .btn.p'); await p.locator('.ln', { hasText: 'Shahar' }).waitFor();
  await p.nav('sozlama/avto-t0'); await p.click('[data-a=stepadd]'); await p.pick('st-1', 'Teg'); await p.fill('#sv-1', 'yangi'); await p.click('form .btn.p'); await p.locator('.ln', { hasText: '2 qadam' }).waitFor();
  await p.nav('lidlar'); await p.pick('pipe', 'Korporativ'); await p.click('[data-a=newlead]'); await p.fill('#n-name', 'Zavod'); await p.fill('#n-phone', '905557009'); await p.click('#modal .btn.p'); await p.click('.more summary'); await p.locator('[id^=fl-][id$=-b]').click(); await p.locator('[role=option]', { hasText: 'Buxoro' }).click(); await p.toast('Saqlandi');
  await p.locator('#nx-d').locator('..').locator('button').first().click(); await p.locator('.cal .btn.t', { hasText: 'Bugun' }).click(); await p.waitForFunction(() => /Bugun/.test(document.querySelector('#drawer .sel button[aria-haspopup=dialog]')?.textContent)); await p.click('#drawer [data-a=close]');
  await p.nav('kurslar'); await p.locator('.btn', { hasText: 'Dars qoʻshish' }).first().click(); await p.fill('#ls-title', '<img src=x onerror=alert(1)>'); await p.click('form .btn.p'); await p.waitForSelector('#ls-file', { state: 'attached' }); await p.nav('kurslar'); assert.equal(await p.locator('main img').count(), 0); await p.locator('.ln', { hasText: 'Qoralama' }).waitFor();
  await p.nav('oquvchilar'); await p.locator('.tr').first().click(); await p.click('#ov-close'); await p.locator('#modal h2', { hasText: '0 / ' }).waitFor(); await p.context().close();
})]); });
test('harakat: kamaytirish yoqilsa hech narsa qimirlamaydi, oyna baribir ochilib-yopiladi', { skip }, async () => {
  const x = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } }), p = await x.newPage(); p.setDefaultTimeout(5000); await p.route(/fonts\.g/, r => r.abort());
  await p.goto(t.base); await p.waitForSelector('#lg-phone'); assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  await p.fill('#lg-phone', '900000001'); await p.click('form .btn.p'); await p.waitForSelector('#lg-code'); await p.fill('#lg-code', (await p.locator('main p').textContent()).match(/\d{6}/)[0]); await p.click('form .btn.p'); await p.waitForSelector('#nav');
  await p.click('.prof'); assert.equal(await p.evaluate(() => document.getAnimations().length), 0); assert.ok(await p.locator('#modal h1').isVisible()); await p.click('.mx'); assert.equal(await p.locator('#modal').isVisible(), false); await x.close();
});
test('sahifada JavaScript xatosi yoʻq', { skip }, () => assert.deepEqual(errs, []));
