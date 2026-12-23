// Haqiqiy brauzerda toʻliq yoʻllar. Chrome yoʻli: CHROME=/path/to/chrome
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { t, f, b, c, errs, skip, up, down, open } from './browser.js';
before(() => up('ui')); after(down);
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
  const k = await open(m ? '900000014' : '900000004', m); await k.locator('.ln', { hasText: name }).click(); await k.calm('tekshiruv/'); await k.locator('.quote', { hasText: tel }).waitFor(); await k.click('button[value=fix]'); await k.locator('label.f>.err', { hasText: 'tuzatish' }).waitFor(); await k.fill('#g-fb', 'Zoʻr'); await k.click('button[value=ok]'); await k.toast('Qabul qilindi');
  await k.nav('savollar'); await k.locator('.ln', { hasText: tel }).click(); await k.calm('savollar/'); await k.fill('#ans', 'Ha'); await k.click('main form .btn.p'); await k.toast('yuborildi');
  await u.nav('vazifalar'); await u.locator('.ln', { hasText: 'Qabul qilindi' }).waitFor(); await u.evaluate(() => { location.hash = 'sozlama'; }); await u.locator('main h1', { hasText: 'sizga ochiq emas' }).waitFor(); await u.evaluate(() => { location.hash = 'yoqsahifa'; }); await u.locator('main h1', { hasText: 'Sahifa topilmadi' }).waitFor(); assert.equal(await u.locator('[data-a=apps]').count(), 0);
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
  await f.post(`/api/leads/${(await f.post('/api/leads', { name: 'Yopiladigan', phone: '905557077', course_id: c.c })).d.id}/payment`, { amount: 1000000 }); await p.nav('oquvchilar'); await p.locator('.tr', { hasText: 'Yopiladigan' }).click(); await p.click('#ov-close'); await p.locator('#modal h2', { hasText: '0 / ' }).waitFor(); await p.context().close();
})]); });
test('sahifada JavaScript xatosi yoʻq', { skip }, () => assert.deepEqual(errs, []));
