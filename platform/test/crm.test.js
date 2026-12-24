import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { start } from './helper.js';
let t, f, s1, s2, st, c;
before(async () => { t = await start('crm'); f = await t.as('900000001');
  await f.post('/api/team', { name: 'Nigora', phone: '900000002', role: 'seller' }); await f.post('/api/team', { name: 'Sardor', phone: '900000003', role: 'seller' }); await f.post('/api/team', { name: 'Umida', phone: '900000004', role: 'curator' });
  s1 = await t.as('900000002'); s2 = await t.as('900000003'); c = await t.course(f); st = (await f.get('/api/me')).d.schema.pipelines[0].stages; });
after(() => t.stop());
const S = k => st.find(x => x.kind === k).id;
test('kirish: notoʻgʻri kod, begona raqam, 5 urinish', async () => {
  const a = await t.as(); assert.equal((await a.post('/api/login/start', { phone: '999999999' })).s, 404);
  const { d } = await a.post('/api/login/start', { phone: '900000002' }), bad = d.code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await a.post('/api/login/verify', { phone: '900000002', code: bad })).s, 400);
  assert.equal((await a.post('/api/login/verify', { phone: '900000002', code: d.code })).s, 400);
});
test('CSRF sarlavhasiz yozib boʻlmaydi', async () => assert.equal((await f.post('/api/leads', { name: 'x' }, { 'x-nuvi': '0' })).s, 403));
test('rollar: sotuvchi boshqaruvga kira olmaydi', async () => { for (const p of ['/api/overview', '/api/settings', '/api/team', '/api/students', '/api/reviews', '/api/debts', '/api/learn', '/api/integrations']) assert.equal((await s1.get(p)).s, 403, p); const k = await t.as('900000004'); for (const p of ['/api/leads', '/api/today', '/api/overview']) assert.equal((await k.get(p)).s, 403, p); assert.equal((await (await t.as()).get('/api/leads')).s, 401); });
test('sotuvchi faqat oʻz lidini koʻradi', async () => {
  const id = (await s1.post('/api/leads', { name: 'Aziza', phone: '+998 90 555 11 22', course_id: c.c })).d.id;
  assert.equal((await s2.get('/api/leads/' + id)).s, 404); assert.equal((await s2.patch('/api/leads/' + id, { name: 'x' })).s, 404); assert.equal((await s2.post(`/api/leads/${id}/payment`, { amount: 1000 })).s, 404);
  assert.equal((await s1.get('/api/leads?q=5551122')).d.length, 1); assert.equal((await s1.get('/api/leads?q=azi')).d.length, 1); assert.equal((await s2.get('/api/leads')).d.length, 0);
  assert.equal((await s2.post('/api/leads', { name: 'B', phone: '905551122' })).s, 400);
  assert.equal((await s1.patch('/api/leads/' + id, { owner_id: 1 })).s, 403);
});
test('toʻlov: hisob ochiladi, bosqich oʻzi oʻtadi, ortiqcha qabul qilinmaydi', async () => {
  const id = (await s1.get('/api/leads?q=aziza')).d[0].id;
  assert.equal((await s1.patch('/api/leads/' + id, { stage_id: S('won') })).s, 400);
  assert.equal((await s1.post(`/api/leads/${id}/payment`, { amount: 3000001 })).s, 400);
  let r = await s1.post(`/api/leads/${id}/payment`, { amount: 1000000, method: 'Naqd' }); assert.equal(r.d.access.open, 2);
  assert.equal((await s1.get('/api/leads/' + id)).d.lead.kind, 'pay');
  // Bir vaqtda ikki toʻlov: faqat bittasi sigʻadi
  const two = await Promise.all([1, 2].map(() => s1.post(`/api/leads/${id}/payment`, { amount: 2000000, method: 'Karta' })));
  assert.deepEqual(two.map(x => x.s).sort(), [200, 400]);
  r = await s1.get('/api/leads/' + id); assert.equal(r.d.lead.kind, 'won'); assert.equal(r.d.access.open, 6); assert.equal(r.d.lead.paid, 3000000);
  assert.equal((await t.as('905551122')) && 1, 1);
  assert.equal((await f.del('/api/leads/' + id)).s, 400);
  assert.equal((await f.get('/api/report')).d.revenue, 3000000);
});
test('voronka, maydon, teg, kompaniya', async () => {
  const p = (await f.post('/api/pipelines', { name: 'Korporativ', stages: [{ name: 'Uchrashuv' }, { name: 'Shartnoma' }, { name: 'Oldi', kind: 'won' }] })).d.id;
  let sch = (await f.get('/api/me')).d.schema; const pp = sch.pipelines.find(x => x.id === p); assert.deepEqual(pp.stages.map(x => x.name), ['Uchrashuv', 'Shartnoma', 'Toʻlovda', 'Oldi', 'Rad etdi']);
  await f.post('/api/fields', { name: 'Shahar', type: 'select', options: ['Toshkent', 'Samarqand'] }); await f.post('/api/fields', { name: 'Xodimlar', type: 'number' });
  sch = (await f.get('/api/me')).d.schema; const [a, b] = sch.fields;
  const id = (await f.post('/api/leads', { name: 'Zavod', pipeline_id: p })).d.id;
  assert.equal((await f.patch('/api/leads/' + id, { fields: { [a.id]: 'Buxoro' } })).s, 400);
  assert.equal((await f.patch('/api/leads/' + id, { fields: { [a.id]: 'Toshkent', [b.id]: '12' }, tags: ['VIP', 'VIP', ' b2b '], company: 'Artel' })).s, 200);
  const l = (await f.get('/api/leads/' + id)).d.lead; assert.deepEqual(l.tags, ['VIP', 'b2b']); assert.equal(l.company, 'Artel'); assert.equal(l.fields[b.id], 12);
  assert.equal((await f.get(`/api/leads?tag=VIP&pipeline=${p}`)).d.length, 1); assert.equal((await f.get('/api/companies')).d[0].leads, 1);
  assert.equal((await f.del('/api/pipelines/' + p)).s, 400);
  // Lid turgan bosqich oʻchirilsa, lid yoʻqolmaydi
  await f.post('/api/pipelines', { id: p, name: 'Korporativ', stages: [{ id: pp.stages[1].id, name: 'Shartnoma' }] });
  assert.equal((await f.get('/api/leads/' + id)).d.lead.stage, 'Shartnoma');
  await f.del('/api/fields/' + a.id); assert.equal((await f.get('/api/leads/' + id)).d.lead.fields[a.id], undefined);
  assert.equal((await s1.post('/api/pipelines', { name: 'x', stages: [{ name: 'y' }] })).s, 403);
});
test('qoʻngʻiroq natijasi keyingi qadamni qoʻyadi', async () => {
  const id = (await s1.post('/api/leads', { name: 'Otabek', phone: '905550000' })).d.id;
  assert.ok((await s1.get('/api/today')).d.some(l => l.id === id));
  await s1.post(`/api/leads/${id}/call-result`, { result: 'interested', seconds: 65 });
  const d = (await s1.get('/api/leads/' + id)).d; assert.equal(d.lead.stage, 'Suhbatda'); assert.equal(d.log.at(-1).seconds, 65); assert.ok(!(await s1.get('/api/today')).d.some(l => l.id === id && l.waiting_since));
});
test('sotuvchi ketganda lidlari boshqasiga oʻtadi, sessiyasi yopiladi', async () => {
  const u = (await f.get('/api/team')).d.find(x => x.name === 'Nigora'); await f.post('/api/team', { ...u, active: false });
  assert.equal((await s1.get('/api/leads')).s, 401); assert.ok((await s2.get('/api/leads?q=otabek')).d.length === 1);
});
test('API kalit', async () => {
  const k = (await f.post('/api/keys', { name: 'Tilda' })).d.key, a = await t.as(); assert.equal((await a.get('/api/v1/leads')).s, 401);
  const r = await a.post('/api/v1/leads', { name: 'API lid', phone: '905559999' }, { authorization: 'Bearer ' + k, 'x-nuvi': '' }); assert.equal(r.s, 200);
  assert.equal((await a.get('/api/v1/leads?search=API', { authorization: 'Bearer ' + k })).d[0].source, 'api');
});

test('birinchi kirish: bot va SMS yoʻq boʻlsa, asoschi kodi faqat jurnalda', async () => {
  const { startLogin, verifyLogin } = await import('../server/auth.js'), was = process.env.DEV_LOGIN, log = console.log, out = []; for (const k of ['tg', 'sms']) await t.q('delete from integrations where key=$1', [k]);
  delete process.env.DEV_LOGIN; console.log = x => out.push(x);
  try { assert.deepEqual(await startLogin('900000001'), { sent: 'log' }); const [w] = await t.q(`select phone from users where role='seller' and active limit 1`); await assert.rejects(startLogin(w.phone), /ulanmagan/); assert.equal(out.length, 1); assert.ok((await verifyLogin('900000001', out[0].match(/\d{6}/)[0])).token); } finally { process.env.DEV_LOGIN = was; console.log = log; }
});
test('katta voronka: har ustundan qismi keladi, soni toʻliq, eksport kesilmaydi', async () => {
  await t.q(`insert into leads(name,source,stage_id) select 'Koʻp '||i,'manual',case when i<=1200 then $1::int else $2::int end from generate_series(1,1250) i`, [S('open'), S('lost')]);
  const many = p => f.get('/api/leads?q=' + encodeURIComponent('Koʻp') + p).then(r => r.d), a = await many('&per=100'), at = (l, k) => l.filter(x => x.stage_id === S(k));
  assert.equal(at(a, 'open').length, 100); assert.equal(at(a, 'open')[0].stage_n, 1200); assert.equal(at(a, 'lost').length, 50); assert.equal(at(a, 'lost')[0].stage_n, 50);
  assert.equal(at(await many('&per=1300'), 'open').length, 1200); const own = await s2.get('/api/leads?per=100'); assert.equal(own.s, 200); assert.equal(own.d.filter(x => x.name.startsWith('Koʻp')).length, 0);
  assert.equal((await f.get('/api/export/lidlar')).d.split('Koʻp ').length - 1, 1250);
  await t.q(`delete from leads where name like 'Koʻp %'`);
});
test('voronka arxivi: tanlovdan chiqadi, kartasi topiladi, mijoz yozsa asosiy voronkaga qaytadi', async () => {
  const id = (await f.post('/api/pipelines', { name: 'Eski kurs', stages: [{ name: 'Bir' }] })).d.id, arch = (i, on) => f.put(`/api/pipelines/${i}/archive`, { on });
  const l = (await f.post('/api/leads', { name: 'Arxiv Odam', phone: '905559911', pipeline_id: id })).d; await t.q('update leads set owner_id=null,waiting_since=null where id=$1', [l.id]);
  assert.equal((await arch(id, true)).s, 200); const P = (await f.get('/api/me')).d.schema.pipelines; assert.equal(P.find(p => p.id === id).archived, true);
  for (const p of P.filter(p => !p.archived).slice(1)) await arch(p.id, true); assert.equal((await arch(P[0].id, true)).s, 400); for (const p of P.filter(p => !p.archived).slice(1)) await arch(p.id, false);
  assert.equal((await f.get('/api/leads?q=Arxiv')).d.length, 1);
  const { inbound } = await import('../server/core.js'); const r = await inbound({ channel: 'web', name: 'Arxiv Odam', phone: '998905559911', body: 'Yana qiziqaman' }); assert.equal(r.id, l.id);
  const x = (await f.get('/api/leads/' + l.id)).d.lead; assert.equal(x.pipeline_id, P[0].id); assert.ok(x.owner_id && x.waiting_since);
});
