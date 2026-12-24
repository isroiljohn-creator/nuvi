// Har bir oyna, xabar va xato holati ochiladi.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { t, f, b, c, errs, skip, up, down, open } from './browser.js';
before(() => up('win')); after(down);
test('oynalar va xatolar', { skip }, async () => {
  await f.post(`/api/leads/${(await f.post('/api/leads', { name: 'Tolovchi', phone: '905558090', course_id: c.c })).d.id}/payment`, { amount: 1000000 });
  const p = await open('900000001'), box = h => p.locator('#modal h1', { hasText: h }).waitFor(), x = () => p.click('.mx');
  // kirish xatolari
  const g = await (await b.newContext()).newPage(); g.setDefaultTimeout(5000); await g.route(/fonts\.g/, r => r.abort()); await g.goto(t.base); await g.click('form .btn.p'); await g.locator('.err', { hasText: 'Toʻldiring' }).waitFor(); await g.fill('#lg-phone', '991112233'); await g.click('form .btn.p'); await g.locator('label.f>.err', { hasText: 'roʻyxatda yoʻq' }).waitFor(); await g.fill('#lg-phone', '900000001'); await g.click('form .btn.p'); await g.waitForSelector('#lg-code'); await g.locator('#again', { hasText: 'soniya' }).waitFor(); await g.fill('#lg-code', '12'); await g.click('form .btn.p'); await g.locator('label.f>.err', { hasText: 'notoʻgʻri' }).waitFor(); await g.context().close();
  // takror raqam → karta
  await p.nav('lidlar'); await p.keyboard.press('n'); await p.fill('#n-name', 'Bir'); await p.fill('#n-phone', '905558001'); await p.click('#modal .btn.p'); await p.locator('#drawer h1', { hasText: 'Bir' }).waitFor(); await p.click('#drawer [data-a=close]');
  await p.click('[data-a=newlead]'); await p.fill('#n-name', 'Ikki'); await p.fill('#n-phone', '905558001'); await p.click('#modal .btn.p'); await box('bazada bor'); await p.click('[data-a=dup]'); await p.locator('#drawer h1', { hasText: 'Bir' }).waitFor();
  // rad sababi
  await p.pick('stage', 'Rad etdi'); await box('Nega rad etdi'); await p.pick('lost', 'Vaqti yoʻq'); await p.click('[data-a=lostok]'); await p.toast('Saqlandi'); await p.waitForFunction(() => /Rad etdi/.test(document.querySelector('#stage-b')?.textContent)); await p.click('#drawer [data-a=close]');
  // import, tanlash
  await p.click('[data-a=leadmenu]'); await p.click('[data-a=import]'); await p.setInputFiles('#im-file', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('Ism;Yosh\nA;1') }); await p.locator('#im-prev .err', { hasText: '«Telefon» ustuni' }).waitFor(); await p.setInputFiles('#im-file', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('\ufeffIsm;Telefon\r\n"Vali; aka";90 555 80 11\r\nGʻani;905558012\r\nX;12\r\n') }); await p.fill('#im-tag', 'baza'); await p.click('#modal .btn.p'); await box('2 ta lid qoʻshildi'); await p.locator('#modal .bad', { hasText: '1 qatorda' }).waitFor(); await p.click('#modal .btn.p');
  await p.click('[data-a=pick]'); await p.locator('.card', { hasText: 'Vali; aka' }).click(); await p.locator('.card', { hasText: 'Gʻani' }).click(); await p.locator('.pickbar b', { hasText: '2 ta' }).waitFor(); await p.click('[data-a=bulk][data-v=stage]'); await p.pick('bk', 'Taklif'); await p.click('#modal .btn.p'); await p.toast('2 ta lid oʻzgardi');
  // qidiruv, xabarlar, profil, qurilma, yordam, koʻrinish
  await p.keyboard.press('/'); await p.keyboard.type('gʻan'); await p.locator('#palr .ln', { hasText: 'Gʻani' }).waitFor(); await p.keyboard.press('Enter'); await p.locator('#drawer h1', { hasText: 'Gʻani' }).waitFor(); await p.click('#drawer [data-a=close]'); await p.click('[data-a=bell]'); await p.locator('#drawer h1', { hasText: 'Xabarlar' }).waitFor(); await p.click('#drawer [data-a=close]');
  await p.click('.prof'); await p.click('[data-a=theme][data-v=dark]'); assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark'); await p.click('[data-a=theme][data-v=auto]'); await p.click('[data-a=devices]'); await box('Qurilmalarim'); await p.locator('#modal small', { hasText: 'Shu qurilma' }).waitFor(); await x(); await p.keyboard.press('?'); await box('Yordam'); await x();
  // saqlanmagan oʻzgarish
  await p.nav('kurslar/' + c.lessons[0]); await p.fill('#ls-title', 'Oʻzgardi'); await p.evaluate(() => { location.hash = 'jamoa'; }); await box('saqlanmadi'); await p.click('[data-a=stay]'); assert.equal(await p.inputValue('#ls-title'), 'Oʻzgardi'); await p.evaluate(() => { location.hash = 'jamoa'; }); await p.click('[data-a=leave]'); await p.locator('main h1', { hasText: 'Jamoa' }).waitFor();
  // server xatosi formaning ichida
  await p.click('[data-a=member][data-v="0"]'); await p.fill('#i-name', 'Z'); await p.fill('#i-phone', '900000002'); await p.click('#modal .btn.p'); await p.locator('#modal label.f>.err', { hasText: 'band' }).waitFor(); await x();
  // toʻlovni qaytarish, tarix
  await p.nav('tolovlar'); await p.click('[data-a=paytab][data-v=in]'); await p.locator('.tr').first().click(); await p.click('[data-a=refund]'); await box('qaytarilsinmi'); await p.click('[data-a=refund2]'); await p.toast('qaytarildi'); await p.nav('sozlama/tarix'); await p.locator('.ln', { hasText: 'toʻlovni qaytardi' }).first().waitFor();
  // internet va seans
  await p.context().setOffline(true); await p.locator('#net').waitFor(); await p.context().setOffline(false); await p.toast('Internet qaytdi');
  await t.q('delete from sessions'); await p.evaluate(() => { location.hash = 'jamoa'; }); await p.locator('main p', { hasText: 'Seans tugadi' }).waitFor(); await p.fill('#lg-phone', '900000001'); await p.click('form .btn.p'); await p.waitForSelector('#lg-code'); await p.fill('#lg-code', (await p.locator('main p').textContent()).match(/\d{6}/)[0]); await p.locator('main h1', { hasText: 'Jamoa' }).waitFor(); await p.context().close();
});
test('xato chiqqanda oyna qimirlamaydi', { skip }, async () => {
  for (const o of [{ viewport: { width: 1440, height: 810 } }, { viewport: { width: 390, height: 844 } }]) {
    const p = await (await b.newContext(o)).newPage(); p.setDefaultTimeout(5000); await p.route(/fonts\.g/, r => r.abort()); await p.goto(t.base); await p.waitForSelector('#lg-phone');
    const rects = () => p.evaluate(async () => { await Promise.all(document.getAnimations().map(a => a.finished.catch(() => 0))); return [...document.querySelectorAll('.gate h1,.gate form,.gate form *:not(.err),#modal[open],#modal[open] form,#modal[open] form *:not(.err,#toast,#toast *)')].filter(e => e.offsetParent || e.id === 'modal').map(e => { const r = e.getBoundingClientRect(); return [e.tagName + e.id, r.x, r.y, r.width, r.height].join(); }); });
    const still = async (name, act) => { const was = await rects(); await act(); await p.locator('.err,#toast div').first().waitFor(); assert.deepEqual(await rects(), was, name); };
    const go = () => p.click('form .btn.p'); await still('boʻsh raqam', go); await p.fill('#lg-phone', '12'); await still('qisqa raqam', go); await p.fill('#lg-phone', '991112233'); await still('begona raqam', async () => { await go(); await p.locator('.err', { hasText: 'roʻyxatda' }).waitFor(); });
    const top = (await p.locator('.gate h1').boundingBox()).y; await p.fill('#lg-phone', '900000001'); await go(); await p.waitForSelector('#lg-code'); assert.equal((await p.locator('.gate h1').boundingBox()).y, top, 'kod bosqichida sarlavha joyida'); await p.fill('#lg-code', '12'); await still('xato kod', async () => { await go(); await p.locator('.err', { hasText: 'notoʻgʻri' }).waitFor(); });
    await p.fill('#lg-code', (await p.locator('main p').first().textContent()).match(/\d{6}/)[0]); await p.waitForSelector('#nav');
    const nav = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForFunction(h => S.view + (S.arg ? '/' + S.arg : '') === h && !document.querySelector('#main[data-busy]'), h); };
    for (const [h, a, v] of [['lidlar', 'newlead'], ['jamoa', 'member', '0'], ['kurslar', 'course', '0'], ['kurslar', 'module', '0'], ['sozlama/maydon', 'field', '0'], ['sozlama/api', 'newkey'], ['sozlama/api', 'newhook'], ['sozlama/ulanish', 'conn', 'payme']]) { await nav(h); await p.evaluate(([a, v]) => document.querySelector(`main [data-a=${a}]${v ? `[data-v="${v}"]` : ''}`).click(), [a, v]); await p.locator('#modal[open] form').waitFor(); await still(a, () => p.click('#modal form .btn.p')); await p.click('.mx'); await p.waitForFunction(() => !document.querySelector('#modal[open]')); await p.evaluate(() => { document.querySelector('#toast').innerHTML = ''; }); }
    await p.context().close();
  }
});
test('kod kiritilganda sakrash yoʻq', { skip }, async () => {
  Object.assign(process.env, { ADMIN_URL: t.base }); // mahsulotli kirish sahifasi
  try { for (const viewport of [{ width: 1440, height: 810 }, { width: 390, height: 844 }]) {
    const p = await (await b.newContext({ viewport })).newPage(); p.setDefaultTimeout(6000); await p.route(/fonts\.g/, r => r.abort()); await p.route('**/api/overview', async r => { await new Promise(k => setTimeout(k, 500)); await r.continue(); });
    await p.goto(t.base); await p.fill('#lg-phone', '900000001'); const y = async id => (await p.locator(id).boundingBox()).y, was = [await y('.gate h1'), await y('#lg-phone')]; await p.click('form .btn.p'); await p.waitForSelector('#lg-code'); assert.deepEqual([await y('.gate h1'), await y('#lg-code')], was, 'ikki bosqich bir joyda');
    await p.evaluate(() => { window.LOG = []; const f = () => { const b = s => { const e = document.querySelector(s); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(); }; LOG.push({ gate: b('.gate h1'), side: b('#side'), page: b('#main .page h1') }); requestAnimationFrame(f); }; f(); });
    await p.fill('#lg-code', (await p.locator('main p').first().textContent()).match(/\d{6}/)[0]); await p.locator('main h1', { hasText: 'Umumiy' }).waitFor(); await p.waitForTimeout(700); const L = await p.evaluate(() => LOG), uniq = k => [...new Set(L.map(x => x[k]).filter(Boolean))];
    assert.equal(uniq('gate').length, 1, 'kirish oynasi qimirlamaydi: ' + uniq('gate').join(' | ')); assert.equal(uniq('page').length, 1, 'sahifa bir joyda chiqadi: ' + uniq('page').join(' | ')); assert.equal(uniq('side').length, 1); assert.ok(L.findIndex(x => x.side) >= L.findIndex(x => x.page), 'menyu sahifa bilan birga chiqadi'); assert.equal(await p.locator('.gate').count(), 0); await p.context().close();
  } } finally { delete process.env.ADMIN_URL; }
});
test('harakat: kamaytirish yoqilsa hech narsa qimirlamaydi, oyna baribir ochilib-yopiladi', { skip }, async () => {
  const x = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } }), p = await x.newPage(); p.setDefaultTimeout(5000); await p.route(/fonts\.g/, r => r.abort());
  await p.goto(t.base); await p.waitForSelector('#lg-phone'); assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  await p.fill('#lg-phone', '900000001'); await p.click('form .btn.p'); await p.waitForSelector('#lg-code'); await p.fill('#lg-code', (await p.locator('main p').first().textContent()).match(/\d{6}/)[0]); await p.waitForSelector('#nav');
  await p.click('.prof'); assert.equal(await p.evaluate(() => document.getAnimations().length), 0); assert.ok(await p.locator('#modal h1').isVisible()); await p.click('.mx'); assert.equal(await p.locator('#modal').isVisible(), false); await x.close();
});
test('sahifada JavaScript xatosi yoʻq', { skip }, () => assert.deepEqual(errs, []));
