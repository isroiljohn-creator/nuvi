import fs from 'node:fs'; import { chromium } from 'playwright-core'; import { start } from './helper.js';
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium';
export const skip = !fs.existsSync(CHROME) && 'Chrome topilmadi', errs = [];
export let t, f, b, c;
export async function up(name) { if (skip) return; t = await start(name); f = await t.as('900000001'); for (const [n, p, r] of [['Nigora', '900000002', 'seller'], ['Umida', '900000004', 'curator'], ['Sardor', '900000012', 'seller'], ['Aziz', '900000014', 'curator']]) await f.post('/api/team', { name: n, phone: p, role: r }); c = await t.course(f); b = await chromium.launch({ executablePath: CHROME, args: ['--disable-component-update', '--disable-background-networking'] }); }
export async function down() { if (skip) return; await b.close(); await t.stop(); }
export const open = async (phone, mobile) => {
  const x = await b.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } }), p = await x.newPage(); p.setDefaultTimeout(5000);
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /TypeError|ReferenceError/.test(m.text())) errs.push(m.text()); }); // ushlab qolingan xato ham koʻrinsin await p.route(/fonts\.g/, r => r.abort());
  await p.goto(t.base); await p.fill('#lg-phone', phone); await p.click('form .btn.p'); await p.waitForSelector('#lg-code'); await p.fill('#lg-code', (await p.locator('main p').first().textContent()).match(/\d{6}/)[0]); await p.waitForSelector('#nav');
  p.nav = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForFunction(h => location.hash === '#' + h && S.view + (S.arg ? '/' + S.arg : '') === h && !document.querySelector('#main[data-busy]'), h); };
  p.calm = re => p.waitForFunction(re => new RegExp(re).test(location.hash) && '#' + S.view + '/' + S.arg === location.hash && !document.querySelector('#main[data-busy]'), re);
  p.pick = async (id, text) => { await p.click(`#${id}-b`); await p.locator(`#${id}-l [role=option]`, { hasText: text }).first().click(); };
  p.toast = s => p.locator('#toast', { hasText: s }).waitFor();
  return p;
};
