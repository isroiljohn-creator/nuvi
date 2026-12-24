// Rahbar roli, savolli bot, oʻzi ochiladigan ish, shartnoma va hisob.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { start } from './helper.js';
let t, f, c, conf, ev, bots, hd, se;
const T = i => t.sent.filter(x => /sendMessage/.test(x.url)).at(i ?? -1)?.body;
before(async () => { t = await start('savdo'); f = await t.as('900000001'); for (const [name, phone, role] of [['Nigora', '900000002', 'seller'], ['Rahbar', '900000003', 'head']]) await f.post('/api/team', { name, phone, role }); c = await t.course(f); hd = await t.as('900000003'); se = await t.as('900000002'); conf = (await import('../server/integrations.js')).config; ev = await import('../server/events.js'); bots = await import('../server/bots.js'); await f.put('/api/integrations/tg', { token: 'T' }); });
after(() => t.stop());
let mid = 100;
const tg = async (id, m) => (await t.as()).post('/hooks/telegram', { message: { message_id: ++mid, chat: { id, type: 'private' }, from: { id, first_name: 'Mijoz' + id }, ...m } }, { 'x-telegram-bot-api-secret-token': (await conf('tg')).hook });
const lead = async q => (await f.get('/api/leads?q=' + encodeURIComponent(q))).d;

test('rahbar: hamma lid, narx va hisobot; toʻlovlar, sozlama va oʻchirish yopiq', async () => {
  const id = (await se.post('/api/leads', { name: 'Sotuvchi lidi', phone: '905550101', course_id: c.c })).d.id, uid = (await hd.get('/api/me')).d.user.id;
  assert.equal((await hd.get('/api/leads/' + id)).s, 200); assert.equal((await hd.patch('/api/leads/' + id, { price: 2000000, owner_id: uid })).s, 200); assert.equal((await se.get('/api/leads/' + id)).s, 404, 'lid sotuvchidan oʻtdi');
  for (const u of ['report', 'broadcasts', 'tasks', 'chats', 'calls']) assert.equal((await hd.get('/api/' + u)).s, 200, u);
  for (const u of ['debts', 'payments', 'settings', 'team', 'integrations', 'audit', 'export/lidlar', 'students', 'courses', 'overview', 'bots', 'doc-templates', 'backups']) assert.equal((await hd.get('/api/' + u)).s, 403, u);
  assert.equal((await hd.del('/api/leads/' + id)).s, 403); assert.equal((await hd.post('/api/team', { name: 'X', phone: '901112233', role: 'founder' })).s, 403);
  const p = (await hd.post(`/api/leads/${id}/payment`, { amount: 500000 })).d; assert.ok(p.payment_id); assert.equal((await hd.post(`/api/payments/${p.payment_id}/refund`)).s, 403);
  assert.equal((await se.get('/api/debts')).s, 403); assert.equal((await se.patch('/api/leads/' + id, { price: 1000 })).s, 404);
});
test('sotuvchi boʻlmasa, yangi lid rahbar va asoschiga aytiladi', async () => {
  const id = (await f.get('/api/team')).d.find(m => m.role === 'seller'); await t.q('update users set active=false where id=$1', [id.id]);
  await tg(500, { text: 'Salom' }); await t.q('update users set active=true where id=$1', [id.id]);
  for (const u of [f, hd]) assert.ok((await u.get('/api/notifications')).d.some(n => /Mijoz500/.test(n.title)));
});
const N = (field) => [{ id: 'a', kind: 'choice', text: 'Salom, {ism}. Qaysi biri?', save: 'course', options: [{ t: 'Kontent', to: 'b', tag: 'kontent' }, { t: 'Boshqa', to: '', tag: '' }] }, { id: 'b', kind: 'text', text: 'Qaysi shahardansiz?', save: field, to: 'c' }, { id: 'c', kind: 'phone', text: 'Raqamingiz?', to: 'd' }, { id: 'd', kind: 'end', text: 'Rahmat' }];
test('bot: notoʻgʻri tuzilgani saqlanmaydi', async () => {
  const bad = async (o, re) => { const r = await f.post('/api/bots', { name: 'B', nodes: N(''), ...o }); assert.equal(r.s, 400); assert.match(r.d.error, re); };
  await bad({ name: ' ' }, /Nomini/); await bad({ nodes: [] }, /qadam/); await bad({ start: 'word' }, /Kalit soʻz/);
  await bad({ nodes: N('').slice(0, 1) }, /oʻchirilgan savol/); await bad({ nodes: [{ id: 'd', kind: 'end', text: 'x' }] }, /savoldan boshlansin/);
  await bad({ nodes: [{ id: 'a', kind: 'choice', text: 'x', options: [{ t: 'Ha' }, { t: 'ha ' }] }] }, /takrorlangan/); await bad({ nodes: [{ id: 'a', kind: 'text', text: 'x', save: '999' }] }, /maydon/); await bad({ nodes: [{ id: 'a', kind: 'zzz', text: 'x' }] }, /turini/);
  assert.equal((await se.post('/api/bots', { name: 'B', nodes: N('') })).s, 403);
});
test('bot: savol beradi, kartaga yozadi, oxirida sotuvchiga topshiradi', async () => {
  await t.q(`update courses set title='Kontent fabrikasi' where id=$1`, [c.c]); await f.post('/api/fields', { name: 'Shahar', type: 'text' }); const fid = (await t.one(`select id from fields where name='Shahar'`)).id;
  assert.equal((await f.post('/api/bots', { name: 'Yangi', nodes: N(String(fid)) })).s, 200);
  await t.q('delete from notifications'); await tg(600, { text: '/start' }); let l = (await lead('Mijoz600'))[0];
  assert.equal(T().text, 'Salom, Mijoz600. Qaysi biri?'); assert.deepEqual(T().reply_markup.keyboard, [[{ text: 'Kontent' }], [{ text: 'Boshqa' }]]);
  assert.equal(l.waiting_since, null, 'bot gaplashayotganda sotuvchi kutilmaydi'); assert.equal((await t.q('select 1 from notifications')).length, 0);
  await tg(600, { text: 'nima?' }); assert.match(T().text, /Pastdagi/); await tg(600, { text: ' kontent' }); assert.equal(T().text, 'Qaysi shahardansiz?'); assert.equal(T().reply_markup.remove_keyboard, true);
  await tg(600, { text: 'Buxoro' }); assert.equal(T().reply_markup.keyboard[0][0].request_contact, true);
  await tg(600, { contact: { user_id: 600, phone_number: '998905556600' } }); assert.equal(T().text, 'Rahmat');
  l = (await lead('Mijoz600'))[0]; assert.equal(l.phone, '998905556600'); assert.equal(l.course_id, c.c); assert.deepEqual(l.tags, ['kontent']); assert.equal(l.fields[fid], 'Buxoro'); assert.ok(l.waiting_since);
  const n = await t.q(`select title,body from notifications where title like 'Yangi lid%'`); assert.equal(n.length, 1); assert.match(n[0].body, /Kontent, Buxoro/);
  const was = t.sent.length; await tg(600, { text: 'Yana savolim bor' }); assert.equal(t.sent.length, was, 'tugagan bot qayta gapirmaydi');
  const b = (await f.get('/api/bots')).d; assert.equal(b.on, true); assert.equal(b.list[0].done, 1);
});
test('bot: ikki marta tushunmasa yoki sotuvchi yozsa toʻxtaydi, jim qolsa eslatadi', async () => {
  await tg(601, { text: 'salom' }); await tg(601, { text: 'bilmadim' }); await tg(601, { text: 'odam kerak' }); const a = (await lead('Mijoz601'))[0]; assert.ok(a.waiting_since); assert.equal((await t.one('select status from bot_runs where lead_id=$1', [a.id])).status, 'done');
  await tg(602, { text: 'salom' }); const b = (await lead('Mijoz602'))[0]; await f.post(`/api/leads/${b.id}/message`, { text: 'Men yordam beraman' }); assert.equal((await t.one('select status from bot_runs where lead_id=$1', [b.id])).status, 'stop'); await tg(602, { text: 'Kontent' }); assert.equal(T().text, 'Men yordam beraman'); assert.ok((await lead('Mijoz602'))[0].waiting_since);
  await tg(603, { text: 'salom' }); const d = (await lead('Mijoz603'))[0]; await t.q(`update bot_runs set updated_at=now()-interval '31 minutes' where lead_id=$1`, [d.id]); await ev.tick(); assert.ok((await lead('Mijoz603'))[0].next_at); assert.ok((await t.q(`select 1 from notifications where title like 'Mijoz603 bot savoliga%'`)).length);
  t.reply.sendMessage = { $status: 403 }; await tg(604, { text: 'salom' }); delete t.reply.sendMessage; assert.ok((await lead('Mijoz604'))[0].waiting_since, 'yuborilmasa ham lid yoʻqolmaydi');
});
test('bot: qoʻlda yozilgan begona raqam birovning kartasiga qoʻshilmaydi', async () => {
  const own = (await f.post('/api/leads', { name: 'Egasi', phone: '907778899' })).d.id; await tg(605, { text: 'salom' }); await tg(605, { text: 'Kontent' }); await tg(605, { text: 'Samarqand' }); await tg(605, { text: '12' }); assert.match(T().text, /toʻliq/); await tg(605, { text: '90 777 88 99' });
  const l = (await lead('Mijoz605'))[0]; assert.ok(l && l.id !== own); assert.equal(l.phone, null); assert.ok((await f.get('/api/leads/' + l.id)).d.log.some(m => /boshqa kartada bor/.test(m.body))); assert.equal((await f.get('/api/leads/' + own)).d.log.length, 0);
});
test('bot: kalit soʻz, Instagram tugmalari, birlashganda davom etadi', async () => {
  const id = (await f.post('/api/bots', { name: 'Narx', start: 'word', word: 'Narx, price', nodes: [{ id: 'q', kind: 'choice', text: 'Online yoki offline?', options: [{ t: 'Online', to: '' }] }] })).d.id;
  await tg(602, { text: 'narxlar' }); assert.notEqual(T().text, 'Online yoki offline?', 'butun soʻz boʻlsin'); await tg(602, { text: 'Kurs NARX qancha?' }); assert.equal(T().text, 'Online yoki offline?'); await tg(602, { text: '1' });
  const { sendToLead } = await import('../server/hooks.js'); await f.put('/api/integrations/ig', { token: 'I', app_secret: 'S' }); const l = (await f.post('/api/leads', { name: 'Insta', phone: '901230000' })).d.id; await t.q(`insert into lead_channels values('ig','i1',$1)`, [l]);
  await sendToLead(null, { id: l, name: 'Insta' }, 'Savol', null, { keys: ['Ha'], contact: false }); assert.deepEqual(t.sent.at(-1).body.message.quick_replies, [{ content_type: 'text', title: 'Ha', payload: 'Ha' }]);
  await tg(606, { text: 'narx' }); await f.del('/api/bots/' + id); assert.ok((await lead('Mijoz606'))[0].waiting_since, 'oʻchirilsa, mijoz sotuvchiga oʻtadi');
});
test('kirish boti alohida: mijozlar boti hisobga tegmaydi', async () => {
  Object.assign(process.env, { TG_RELAY_URL: t.mock + '/bot', TG_RELAY_KEY: 'k' });
  try { await tg(700, { contact: { user_id: 700, phone_number: '998900000002' } }); assert.equal((await t.one(`select telegram_id from users where phone='998900000002'`)).telegram_id, null); assert.equal((await conf('login')).username, 'nuvi_ai'); assert.equal((await conf('tg')).username, 'nuvi_bot'); }
  finally { delete process.env.TG_RELAY_URL; delete process.env.TG_RELAY_KEY; }
});
test('avtomatika: bosqichga oʻtganda sotuvchiga ish ochiladi', async () => {
  const st = (await f.get('/api/me')).d.schema.pipelines[0].stages, s2 = st.filter(s => s.kind === 'open')[1].id; const mk = steps => f.post('/api/automations', { name: 'Ish', trigger: 'stage', stage_id: s2, steps });
  assert.equal((await mk([{ do: 'task', kind: 'zzz', minutes: 0 }])).s, 400); assert.equal((await mk([{ do: 'task', kind: 'call', minutes: -1 }])).s, 400); assert.equal((await mk([{ do: 'task', kind: 'call', body: 'Taklifni soʻrash', minutes: 1440 }])).s, 200);
  const id = (await se.post('/api/leads', { name: 'Ishli', phone: '903334455' })).d.id; await se.patch('/api/leads/' + id, { stage_id: s2 }); await ev.tick();
  const d = (await se.get('/api/leads/' + id)).d; assert.equal(d.tasks.length, 1); assert.equal(d.tasks[0].body, 'Taklifni soʻrash'); assert.ok(new Date(d.tasks[0].due_at) - Date.now() > 80e6); assert.equal(d.lead.next_at, d.tasks[0].due_at);
  assert.ok((await se.get('/api/notifications')).d.some(n => /Yangi ish: Qoʻngʻiroq, Ishli/.test(n.title))); await ev.tick(); assert.equal((await se.get('/api/leads/' + id)).d.tasks.length, 1);
});
test('hujjat: shablon, yetishmagan maʼlumot, raqam, ommaviy havola', async () => {
  const { inWords } = await import('../server/docs.js'); assert.equal(inWords(4800000), 'toʻrt million sakkiz yuz ming'); assert.equal(inWords(1000001), 'bir million bir'); assert.equal(inWords(21015), 'yigirma bir ming oʻn besh');
  assert.match((await f.post('/api/doc-templates', { title: 'X', body: '{yoqbelgi}' })).d.error, /yoqbelgi/); const tpl = (await f.post('/api/doc-templates', { title: 'Shartnoma', body: '# Shartnoma\n{raqam}, {ism}, {narx} ({narx_soz}), {shahar}, {toʻlangan}\n{jadval}\n{rekvizit}' })).d.id;
  const id = (await se.post('/api/leads', { name: 'Olim <b>', phone: '904445566' })).d.id, mk = () => se.post(`/api/leads/${id}/docs`, { template_id: tpl });
  assert.match((await mk()).d.error, /Kartada.*narx/); const fid = (await t.one(`select id from fields where name='Shahar'`)).id; await se.patch('/api/leads/' + id, { course_id: c.c, fields: { [fid]: 'Navoiy' } }); assert.match((await mk()).d.error, /Rekvizitlarda.*Firma/);
  assert.equal((await f.patch('/api/settings/org', { firma: 'nuvi MChJ', inn: '123' })).s, 200); assert.equal((await f.patch('/api/settings/org', { zzz: 'x' })).s, 400); assert.equal((await mk()).s, 200); assert.equal((await mk()).s, 200);
  const d = (await se.get('/api/leads/' + id)).d.docs, y = new Date(Date.now() + 18e6).getUTCFullYear(); assert.deepEqual(d.map(x => x.number), [`${y}-002`, `${y}-001`]);
  const a = await t.as(), tok = d[1].url.split('/').pop(), v = (await a.get('/api/doc/' + tok)).d; assert.match(v.body, /Olim <b>/); assert.match(v.body, /Navoiy, 0 soʻm/); assert.match(v.body, /soʻm \([a-zʻ ]+ soʻm\)/); assert.equal(v.data.us[0][1], 'nuvi MChJ'); assert.equal(v.id, undefined); assert.equal(v.url, undefined);
  await se.patch('/api/leads/' + id, { name: 'Boshqa' }); await f.patch('/api/settings/org', { firma: 'Yangi' }); assert.deepEqual((await a.get('/api/doc/' + tok)).d.body, v.body, 'chiqarilgani oʻzgarmaydi');
  assert.equal((await a.get('/api/doc/' + 'x'.repeat(43))).s, 404); assert.equal((await a.get('/hujjat/' + tok)).s, 200); assert.equal((await se.post(`/api/docs/${d[0].id}/send`)).s, 400, 'yozishma yoʻq');
  await t.q(`insert into lead_channels values('tg','888',$1)`, [id]); assert.equal((await se.post(`/api/docs/${d[0].id}/send`)).s, 200); assert.match(T().text, /Shartnoma: http.*hujjat/);
  const other = (await f.post('/api/team', { name: 'Ikkinchi', phone: '900000009', role: 'seller' })).s; assert.equal(other, 200); const s2 = await t.as('900000009'); assert.equal((await s2.post(`/api/docs/${d[0].id}/send`)).s, 404); assert.equal((await s2.post(`/api/leads/${id}/docs`, { template_id: tpl })).s, 404);
  assert.equal((await se.del('/api/docs/' + d[0].id)).s, 403); assert.equal((await hd.del('/api/docs/' + d[0].id)).s, 200); await f.del('/api/doc-templates/' + tpl); assert.equal((await se.get('/api/leads/' + id)).d.docs.length, 1);
});
