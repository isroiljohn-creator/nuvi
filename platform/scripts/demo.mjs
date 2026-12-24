// Koʻrgazma nusxa: public/ + seed qilingan serverdan olingan javoblar. node scripts/demo.mjs http://localhost:3000 chiqish_papkasi
import fs from 'node:fs'; import path from 'node:path';
const [, , base, out] = process.argv, PUB = path.join(import.meta.dirname, '../public');
const ROLES = { seller: '900000002', student: '905550101', curator: '900000004', founder: '900000001' };
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const data = {};
for (const [role, phone] of Object.entries(ROLES)) {
  let cookie = ''; const h = { 'content-type': 'application/json', 'x-nuvi': '1' };
  const c = await (await fetch(base + '/api/login/start', { method: 'POST', headers: h, body: JSON.stringify({ phone }) })).json();
  const v = await fetch(base + '/api/login/verify', { method: 'POST', headers: h, body: JSON.stringify({ phone, code: c.code }) }); cookie = v.headers.get('set-cookie').split(';')[0];
  const d = data[role] = {}, get = async p => { const r = await fetch(base + '/api' + p, { headers: { cookie } }); return d[p] = r.ok ? await r.json() : { $s: r.status, ...await r.json() }; };
  await get('/me'); await get('/notifications'); await get('/sessions');
  const all = async (list, f) => { for (const x of list) await get(f(x)); };
  if (role === 'seller' || role === 'founder') { await get('/today'); const l = await get('/leads?pipeline=1'); await all(l, x => '/leads/' + x.id); await get('/chats'); await get('/tasks'); await get('/tasks?who=1'); await get('/calls'); await get('/companies'); }
  if (role === 'founder') { for (const p of ['/debts', '/report', '/overview', '/team', '/settings', '/integrations', '/automations', '/courses', '/courses?id=2', '/courses/1/exams', '/courses/2/exams', '/courses/1/surveys', '/courses/1/analytics', '/broadcasts', '/mcp-info', '/payments', '/audit', '/backups']) await get(p); }
  if (role === 'curator' || role === 'founder') { await all(await get('/reviews'), x => '/reviews/' + x.id); await get('/questions'); await get('/students'); await all((await get('/groups')).list, x => '/groups/' + x.id); }
  if (role === 'student') { const h = await get('/learn'); for (const l of h.modules.flatMap(m => m.lessons)) { await get('/lessons/' + l.id); await get(`/lessons/${l.id}/tutor`); } await all(await get('/homework'), x => '/homework/' + x.lesson_id); await get('/ranking'); }
}
const txt = JSON.stringify(data).replaceAll(base, 'https://app.nuvi.uz');
fs.writeFileSync(path.join(out, 'demo-data.js'), `window.DEMO=${txt.replace(/</g, '\\u003c')};window.DEMO_AT=${Date.now()};\n`);
fs.copyFileSync(path.join(import.meta.dirname, 'demo-runtime.js'), path.join(out, 'demo.js'));
for (const f of ['app.css', 'brand.js', 'app.js', 'ui.js', 'sales.js', 'learn.js', 'manage.js', 'more.js', 'guruh.js', 'ish.js', 'start.js', 'theme.js']) fs.copyFileSync(path.join(PUB, f), path.join(out, f));
fs.appendFileSync(path.join(out, 'app.css'), '#roles{margin-top:24px;display:grid;gap:12px}#roles .chips{justify-content:center}\n');
let html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replace(/(href|src)="\/(?!\/)/g, '$1="').replace(/<link rel="icon"[^>]*>\n/, '').replace(/<meta name="robots"[^>]*>\n/, '').replace('<title>nuvi</title>', '<title>nuvi ekotizimi</title>\n<meta name="claude:search" content="Clickable showcase of the nuvi platform in Uzbek. A person signs in as a seller, student, curator or founder and sees that role\'s product: a sales CRM, a learning platform, a review desk, or company management. Sample data, changes are not saved. Calm white, ink and sky brand look.">').replace('<script src="brand.js">', '<script src="demo-data.js"></script>\n<script src="demo.js"></script>\n<script src="brand.js">');
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('Tayyor:', fs.readdirSync(out).join(', '), Math.round(txt.length / 1024) + ' KB');
