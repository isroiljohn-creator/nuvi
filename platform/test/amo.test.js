// amoCRM’dan koʻchirish: soxta amoCRM serveri bilan.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { start } from './helper.js';
let t, f, srv, hits = 0, DB;
const T0 = 1760000000, cv = (n, v, x = {}) => ({ field_name: n, field_type: 'text', values: [].concat(v).map(value => ({ value })), ...x });
const fresh = () => ({
  pipelines: [{ id: 1, name: 'Kurslar', sort: 1, _embedded: { statuses: [{ id: 10, name: 'Неразобранное', sort: 10 }, { id: 11, name: 'Aloqa', sort: 20 }, { id: 142, name: 'Sotildi', sort: 1000 }, { id: 143, name: 'Yopildi', sort: 1100 }] } }, { id: 2, name: 'VIP', sort: 2, _embedded: { statuses: [{ id: 21, name: 'Birinchi', sort: 1 }, { id: 142, name: 'Yutdik', sort: 1000 }, { id: 143, name: 'Boy berdik', sort: 1100 }] } }],
  users: [{ id: 5, name: 'nigora' }, { id: 6, name: 'Eski Sotuvchi' }], companies: [{ id: 70, name: 'Zavod' }],
  contacts: [{ id: 1, name: 'Ali', custom_fields_values: [cv('Телефон', ['+998 90 111 00 01', '901110009'], { field_code: 'PHONE' }), cv('Email', 'ALI@X.UZ', { field_code: 'EMAIL' }), cv('Shahar', 'Buxoro')], _embedded: { tags: [{ name: 'issiq' }] } },
    { id: 2, name: 'Vali', custom_fields_values: [cv('Телефон', '901110002', { field_code: 'PHONE' }), cv('Shahar', 'Navoiy')], _embedded: {} }, { id: 3, name: 'Vali 2', custom_fields_values: [cv('Телефон', '8998901110002'.slice(1), { field_code: 'PHONE' }), cv('Shahar', 'Navoiy')], _embedded: {} },
    { id: 4, name: 'Xato raqam', custom_fields_values: [cv('Телефон', '12', { field_code: 'PHONE' })], _embedded: {} }, { id: 5, name: 'Bitimsiz', custom_fields_values: null, _embedded: {} }, { id: 6, name: 'Oldin bor', custom_fields_values: [cv('Телефон', '907770000', { field_code: 'PHONE' })], _embedded: {} }],
  leads: [{ id: 100, name: 'Eski', price: 500000, responsible_user_id: 5, status_id: 142, pipeline_id: 1, created_at: T0, updated_at: T0 + 9000, custom_fields_values: null, _embedded: { contacts: [{ id: 1, is_main: true }], tags: [] } },
    { id: 101, name: 'Yangi', price: 3000000, responsible_user_id: 5, status_id: 11, pipeline_id: 1, created_at: T0 + 100, updated_at: T0 + 200, custom_fields_values: [cv('Izoh maydon', 'x')], _embedded: { contacts: [{ id: 1, is_main: true }], tags: [{ name: 'vip' }], companies: [{ id: 70 }] } },
    { id: 102, name: 'V', price: 0, responsible_user_id: 6, status_id: 143, pipeline_id: 2, created_at: T0, updated_at: T0, custom_fields_values: null, _embedded: { contacts: [{ id: 2 }], loss_reason: [{ name: 'Qimmat' }] } }, { id: 103, name: 'V2', price: 0, responsible_user_id: 6, status_id: 21, pipeline_id: 2, created_at: T0, updated_at: T0 + 5, custom_fields_values: null, _embedded: { contacts: [{ id: 3 }] } },
    { id: 104, name: 'X', price: 0, responsible_user_id: 6, status_id: 10, pipeline_id: 1, created_at: T0, updated_at: T0, _embedded: { contacts: [{ id: 4 }] } }, { id: 105, name: 'Kontaktsiz', price: 0, responsible_user_id: 6, status_id: 11, pipeline_id: 1, created_at: T0, updated_at: T0, _embedded: { contacts: [] } },
    { id: 106, name: 'Bor', price: 0, responsible_user_id: 6, status_id: 11, pipeline_id: 1, created_at: T0, updated_at: T0, _embedded: { contacts: [{ id: 6 }] } }, { id: 107, is_deleted: true, _embedded: {} }],
  'leads/notes': [{ id: 1, entity_id: 101, note_type: 'common', params: { text: 'Ertaga gaplashamiz' }, created_at: T0 + 300 }, { id: 2, entity_id: 101, note_type: 'call_out', params: { uniq: 'u1', duration: 65, link: 'https://r.uz/1.mp3' }, created_at: T0 + 400 }, { id: 3, entity_id: 999, note_type: 'common', params: { text: 'begona' }, created_at: T0 }],
  'contacts/notes': [{ id: 4, entity_id: 1, note_type: 'call_out', params: { uniq: 'u1', duration: 65 }, created_at: T0 + 400 }, { id: 5, entity_id: 2, note_type: 'call_in', params: { duration: 0 }, created_at: T0 + 500 }],
  tasks: [{ id: 9, entity_type: 'leads', entity_id: 101, task_type_id: 1, text: 'Qoʻngʻiroq qilish', complete_till: T0 + 1e8, responsible_user_id: 5 }],
});
before(async () => {
  t = await start('amo'); f = await t.as('900000001'); await f.post('/api/team', { name: 'Nigora', phone: '900000002', role: 'seller' }); await f.post('/api/leads', { name: 'Bizniki', phone: '907770000' }); DB = fresh();
  srv = http.createServer((req, res) => { hits++; const u = new URL(req.url, 'http://x'), p = u.pathname.replace('/api/v4/', ''); if (req.method !== 'GET') return res.writeHead(500).end(); if (req.headers.authorization !== 'Bearer yaxshi') return res.writeHead(401).end('{}'); if (hits % 7 === 0) return res.writeHead(429).end('{}');
    if (p === 'account') return res.end(JSON.stringify({ name: 'Mening amo' })); if (p === 'leads/pipelines') return res.end(JSON.stringify({ _embedded: { pipelines: structuredClone(DB.pipelines) } }));
    const all = DB[p] || [], n = 2, i = (u.searchParams.get('page') - 1) * n, l = all.slice(i, i + n); if (!l.length) return res.writeHead(204).end(); res.end(JSON.stringify({ _embedded: { [p.split('/').pop()]: l }, _links: i + n < all.length ? { next: { href: 'https://evil.test' } } : {} })); });
  await new Promise(r => srv.listen(0, r)); process.env.AMO_API = 'http://localhost:' + srv.address().port;
});
after(async () => { srv.closeAllConnections(); srv.close(); delete process.env.AMO_API; await t.stop(); });
const lead = async s => { const l = (await f.get('/api/leads?q=' + encodeURIComponent(s))).d; return l[0] && (await f.get('/api/leads/' + l[0].id)).d; };

test('ulash: begona manzil va yomon token oʻtmaydi', async () => {
  for (const d of ['evil.test', 'localhost:1', 'a b', 'a.amocrm.ru.evil.test', '127.0.0.1']) assert.equal((await f.put('/api/integrations/amo', { domain: d, token: 'yaxshi' })).s, 400, d);
  assert.match((await f.put('/api/integrations/amo', { domain: 'nuvi', token: 'yomon' })).d.error, /tokeni/); assert.equal((await f.post('/api/amo')).s, 400);
  assert.equal((await f.put('/api/integrations/amo', { domain: 'https://nuvi.amocrm.ru/leads', token: 'yaxshi' })).s, 200); const s = (await f.get('/api/amo')).d; assert.equal(s.domain, 'nuvi.amocrm.ru'); assert.equal(s.name, 'Mening amo'); assert.ok(!JSON.stringify(s).includes('yaxshi'));
  assert.equal((await (await t.as('900000002')).get('/api/amo')).s, 403);
});
test('koʻchirish: bir odam bitta karta, tarix, ish, qoʻngʻiroq; xabar va avtomatika ishlamaydi', async () => {
  await f.post('/api/automations', { name: 'Salom', trigger: 'created', steps: [{ do: 'tag', tag: 'avto' }] }); const nt = (await t.q('select count(*)::int n from notifications'))[0].n;
  assert.equal((await f.post('/api/amo')).s, 200); const j = (await f.get('/api/amo')).d.job; assert.equal(j.status, 'done', j.error); assert.deepEqual([j.n.deals, j.n.contacts, j.n.cards, j.n.merged, j.n.bad, j.n.notes, j.n.calls, j.n.tasks, j.n.nodeal], [7, 6, 4, 2, 1, 1, 2, 1, 1]);
  const a = await lead('Ali'); assert.equal(a.lead.stage, 'Aloqa', 'ochiq bitim ustun'); assert.equal(a.lead.phone, '998901110001'); assert.equal(a.lead.email, 'ali@x.uz'); assert.equal(a.lead.owner, 'Nigora'); assert.equal(Number(a.lead.price), 3000000); assert.equal(a.lead.company, 'Zavod'); assert.deepEqual(a.lead.tags.sort(), ['issiq', 'vip']); assert.equal(a.lead.source, 'amo'); assert.equal(new Date(a.lead.created_at) / 1000, T0 + 100); assert.equal(a.lead.waiting_since, null);
  const fid = (await t.one(`select id from fields where name='Shahar'`)).id; assert.equal(a.lead.fields[fid], 'Buxoro'); assert.equal(await t.one(`select 1 from fields where name='Izoh maydon'`), undefined);
  const info = a.log.find(m => /koʻchdi/.test(m.body)).body; assert.match(info, /Eski: Kurslar, Sotildi, 500 000 soʻm/); assert.match(info, /901110009/); assert.match(info, /Izoh maydon: x/); assert.ok(a.log.some(m => m.body === 'Ertaga gaplashamiz')); assert.equal(a.log.filter(m => m.t === 'call').length, 1); assert.equal(a.log.find(m => m.t === 'call').rec, true); assert.equal(a.tasks[0].kind, 'call'); assert.equal(a.lead.next_at, a.tasks[0].due_at);
  const v = await lead('Vali'); assert.equal(v.lead.name, 'Vali 2'); assert.equal(v.lead.stage, 'Birinchi'); assert.deepEqual(v.lead.tags, ['amo: Eski Sotuvchi']); assert.ok(v.log.some(m => /sababi: Qimmat/.test(m.body)), 'takror raqamli kontakt tarixi qoʻshildi');
  const b = await lead('Bizniki'); assert.equal(b.lead.source, 'manual'); assert.equal(b.lead.stage, 'Yangi'); assert.ok(b.log.some(m => /Bor: Kurslar, Aloqa/.test(m.body))); assert.match((await lead('Xato raqam')).log[0].body, /Yozilgan raqam: 12/); assert.ok(await lead('Kontaktsiz'));
  assert.equal((await t.q('select count(*)::int n from notifications'))[0].n, nt); assert.equal((await t.q(`select count(*)::int n from runs`))[0].n, 0); assert.deepEqual((await f.get('/api/me')).d.schema.pipelines.map(p => p.name).slice(1), ['Kurslar', 'VIP']);
});
test('qayta yurgizish: takrorlanmaydi, sotuvchi oʻzgartirgani qoladi, yangisi qoʻshiladi', async () => {
  const a = (await lead('Ali')).lead, n = async () => (await t.q('select (select count(*) from leads)::int l,(select count(*) from messages)::int m,(select count(*) from calls)::int c,(select count(*) from tasks)::int t,(select count(*) from pipelines)::int p'))[0], was = await n(); await f.patch('/api/leads/' + a.id, { name: 'Ali aka' });
  await f.post('/api/amo'); assert.equal((await f.get('/api/amo')).d.job.status, 'done'); assert.deepEqual(await n(), was); assert.ok(await lead('Ali aka'));
  DB.contacts.push({ id: 8, name: 'Yangi kontakt', custom_fields_values: null, _embedded: {} }); DB.leads.push({ id: 200, name: 'N', price: 0, responsible_user_id: 5, status_id: 11, pipeline_id: 1, created_at: T0, updated_at: T0, _embedded: { contacts: [{ id: 8 }] } }); await f.post('/api/amo'); assert.equal((await n()).l, was.l + 1);
});
test('uzilib qolsa xato aytiladi va davom ettiriladi; oʻchirish faqat koʻchganlarni oʻchiradi', async () => {
  await t.q(`update settings set value=value||'{"status":"run","beat":1}' where key='amo_job'`); assert.equal((await f.get('/api/amo')).d.job.status, 'stuck'); await f.post('/api/amo'); assert.equal((await f.get('/api/amo')).d.job.status, 'done');
  const r = (await f.del('/api/amo')).d; assert.equal(r.n, 5); assert.equal(await lead('Kontaktsiz'), undefined); const b = await lead('Bizniki'); assert.ok(b); assert.ok(!b.log.some(m => m.channel === 'amo')); assert.equal((await f.get('/api/me')).d.schema.pipelines.length, 1); assert.equal((await f.get('/api/amo')).d.job, null);
});
