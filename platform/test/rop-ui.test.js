// Nazorat, sotuvchi natijasi, qoidalar va sotuv rahbari roli brauzerda.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { t, f, errs, skip, up, down, open } from './browser.js';
const fits = async (p, n) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ': ekrandan chiqib ketgan');
let nig, lead;
before(async () => {
  await up('ropui'); if (skip) return;
  await f.post('/api/team', { name: 'Rustam', phone: '900000005', role: 'rop' });
  nig = (await t.one(`select id from users where name='Nigora'`)).id;
  lead = (await t.one(`insert into leads(name,phone,source,owner_id,stage_id,waiting_since) values('Vali Aliyev','998905550001','tg',$1,(select id from stages where kind='open' order by position,id limit 1),now()-interval '50 minutes') returning id`, [nig])).id;
  await t.q(`insert into calls(lead_id,dir,seconds,user_id,summary,transcript,score,checks) values($1,'out',90,$2,'Narx soʻradi','A: Salom <b>',50,$3)`, [lead, nig, JSON.stringify([{ name: 'Tanishtirdi', ok: true, note: '', quote: 'Men Nigora' }, { name: 'Ehtiyojini soʻradi', ok: false, note: 'Soʻramadi', quote: '' }])]);
  await t.q(`insert into coach(user_id,week,data) values($1,'2026-12-14',$2)`, [nig, { good: 'Tez javob beradi', practice: 'Savol bering', n: 3, mistakes: [{ title: 'Narx erta aytildi', client: 'Vali', example: 'Uch million', better: 'Avval soʻrang' }] }]);
});
after(async () => { await down(); assert.deepEqual(errs, []); });
test('rahbar: nazorat, sotuvchi sahifasi, qoʻngʻiroq matni, qoidalar', { skip }, async () => {
  const p = await open('900000001'); await p.nav('nazorat'); await p.locator('main', { hasText: '1 javobsiz' }).waitFor();
  await p.locator('main .tr', { hasText: 'Nigora' }).click(); await p.calm('^#nazorat/\\d+$'); await p.locator('main', { hasText: 'Narx erta aytildi' }).waitFor();
  await p.locator('main summary', { hasText: 'Vali Aliyev' }).click(); await p.locator('main .chk .bad', { hasText: 'Ehtiyojini' }).waitFor();
  await p.click('main [data-a=calltext]'); await p.locator('#modal', { hasText: 'A: Salom <b>' }).waitFor(); await p.click('#modal [data-a=mclose]');
  await p.nav('sozlama/nazorat'); await p.fill('#rp-warn', '15'); await p.click('main form .btn.p'); await p.toast('Saqlandi'); await p.reload(); await p.waitForSelector('#rp-warn'); assert.equal(await p.inputValue('#rp-warn'), '15');
  await p.fill('#rp-boss', '5'); await p.click('main form .btn.p'); await p.waitForTimeout(400); await p.reload(); await p.waitForSelector('#rp-boss'); assert.equal(await p.inputValue('#rp-boss'), '30'); await p.context().close();
});
test('sotuv rahbari: hamma lidni koʻradi, pul va sozlama yoʻq', { skip }, async () => {
  const p = await open('900000005'); const nav = await p.locator('#nav a').evaluateAll(a => a.map(x => x.getAttribute('href')));
  assert.ok(nav.includes('#nazorat') && nav.includes('#hisobot')); assert.ok(!nav.some(x => ['#tolovlar', '#sozlamalar', '#jamoa', '#umumiy'].includes(x)));
  await p.nav('hisobot'); assert.equal(await p.locator('main', { hasText: 'Tushum' }).count(), 0);
  await p.nav('nazorat'); assert.equal(await p.locator('main', { hasText: 'Qoidalar' }).count(), 0);
  await p.nav('lidlar'); await p.locator('.card', { hasText: 'Vali' }).click(); await p.waitForSelector('#drawer[open] .msgs'); await p.locator('#drawer .more summary').first().click(); await p.locator('#drawer', { hasText: 'Sotuvchi' }).waitFor(); await p.context().close();
});
test('sotuvchi: natijasini koʻradi; telefonda sigʻadi', { skip }, async () => {
  const s = await open('900000002', true); await s.nav('natija'); await s.locator('main', { hasText: 'Tez javob beradi' }).waitFor(); await fits(s, 'natija'); await s.context().close();
  const m = await open('900000001', true); for (const v of ['nazorat', 'nazorat/' + nig, 'sozlama/nazorat', 'lidlar']) { await m.nav(v); await fits(m, v); } await m.context().close();
});
