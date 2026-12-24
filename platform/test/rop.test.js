// ROP: lid nazorati, kunlik hisobot, koʻrsatkichlar, prognoz, qoʻngʻiroq bahosi, haftalik tahlil, rol.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { start } from './helper.js';
let t, f, r, s1, s2, c, rop, ev, core; const ids = {};
const at = (h, m = 0, back = 0) => { const d = new Date(Date.now() + 18e6 - back * 864e5); d.setUTCHours(h, m, 0, 0); return +d - 18e6; }; // Toshkent vaqti
const notes = id => t.q('select kind,title,body,link from notifications where user_id=$1 order by id', [id]);
const lead = async (name, owner, waiting, stage) => (await t.one(`insert into leads(name,source,owner_id,stage_id,waiting_since,created_at) values($1,'tg',$2,coalesce($4,(select id from stages where kind='open' order by position,id limit 1)),$3::timestamptz,coalesce($3::timestamptz,now())) returning id`, [name, owner, waiting && new Date(waiting), stage ?? null])).id;
before(async () => {
  t = await start('rop'); f = await t.as('900000001'); c = await t.course(f);
  for (const [n, p, role, ext] of [['Nigora', '900000002', 'seller', '101'], ['Sardor', '900000003', 'seller', '102'], ['Rustam', '900000005', 'head', '']]) assert.equal((await f.post('/api/team', { name: n, phone: p, role, ext })).s, 200);
  for (const u of await t.q('select id,name from users')) ids[u.name] = u.id;
  [r, s1, s2] = await Promise.all(['900000005', '900000002', '900000003'].map(t.as)); rop = await import('../server/rop.js'); ev = await import('../server/events.js'); core = await import('../server/core.js');
});
after(() => t.stop());

test('ish vaqti: tun sanalmaydi', () => {
  const w = (a, b) => rop.workMs(new Date(a), new Date(b)) / 6e4;
  assert.equal(w('2026-12-23T10:00+05:00', '2026-12-23T10:30+05:00'), 30); assert.equal(w('2026-12-23T20:50+05:00', '2026-12-24T09:05+05:00'), 15);
  assert.equal(w('2026-12-23T23:00+05:00', '2026-12-24T09:00+05:00'), 0); assert.equal(w('2026-12-23T03:00+05:00', '2026-12-23T09:10+05:00'), 10);
});
test('nazorat: eslatma → rahbar → boshqa sotuvchi, har qadam oʻz vaqtida', async () => {
  const id = await lead('Ali', ids.Nigora, at(10)), who = async () => (await t.one('select owner_id from leads where id=$1', [id])).owner_id;
  await rop.control(at(10, 9)); assert.equal((await notes(ids.Nigora)).length, 0);
  await rop.control(at(10, 11)); await rop.control(at(10, 12)); assert.deepEqual((await notes(ids.Nigora)).map(n => n.title), ['Ali javob kutyapti']); assert.equal((await notes(ids.Rustam)).length, 0);
  await rop.control(at(10, 32)); assert.match((await notes(ids.Rustam))[0].body, /Ali: Nigora/); assert.equal((await notes(ids['Asoschi Bir'])).length, 1); assert.equal(await who(), ids.Nigora);
  await rop.control(at(11, 3)); assert.equal(await who(), ids.Sardor); assert.equal((await notes(ids.Sardor))[0].link, 'lead-' + id);
  await rop.control(at(13)); assert.equal(await who(), ids.Sardor, 'bir kutishda bir marta oʻtadi');
});
test('nazorat: server oʻchib yonsa ham lid birdaniga olib qoʻyilmaydi; qoʻngʻiroq qilingan va tundagi lidga tegmaydi', async () => {
  await t.q('delete from notifications'); const id = await lead('Eski', ids.Nigora, at(9)), called = await lead('Gaplashgan', ids.Nigora, at(9)); await t.q(`insert into calls(lead_id,dir,seconds,created_at) values($1,'out',50,$2)`, [called, new Date(at(9, 5))]);
  await rop.control(at(15)); await rop.control(at(15, 1)); const l = await t.one('select owner_id,nudge from leads where id=$1', [id]); assert.deepEqual(l, { owner_id: ids.Nigora, nudge: 1 });
  assert.equal((await t.one('select nudge from leads where id=$1', [called])).nudge, 0); await rop.control(at(22)); assert.equal((await t.one('select nudge from leads where id=$1', [id])).nudge, 1);
  await f.patch('/api/settings/rop', { warn: 0, boss: 0, move: 0 }); await rop.control(at(20)); assert.equal((await t.one('select nudge from leads where id=$1', [id])).nudge, 1, 'oʻchirilgan'); await f.patch('/api/settings/rop', { warn: 10, boss: 30, move: 60 });
  assert.equal((await f.patch('/api/settings/rop', { warn: 40 })).s, 400); assert.equal((await f.patch('/api/settings/rop', { script: ' ' })).s, 400);
});
test('kunlik hisobot: ertalab sotuvchiga, kechqurun rahbarga, bir martadan', async () => {
  await t.q('delete from notifications'); const id = await lead('Karim', ids.Nigora, null); await f.patch('/api/leads/' + id, { phone: '905550011', course_id: c.c }); assert.equal((await f.post(`/api/leads/${id}/payment`, { amount: 3000000 })).s, 200); await t.q('delete from notifications');
  await rop.dailyReports(at(8, 59)); assert.equal((await notes(ids.Nigora)).length, 0);
  await rop.dailyReports(at(9, 1)); await rop.dailyReports(at(9, 2)); const a = await notes(ids.Nigora); assert.equal(a.length, 1); assert.match(a[0].body, /Javob kutyapti, 2 kishi: .*Eski/); assert.equal((await notes(ids.Rustam)).length, 0);
  await rop.dailyReports(at(20, 1)); await rop.dailyReports(at(20, 2)); const b = await notes(ids['Asoschi Bir']), p = await notes(ids.Rustam); assert.equal(b.length, 1); assert.match(b[0].body, /tushum: 3 000 000 soʻm/); assert.match(b[0].body, /Nigora: \d+ qoʻngʻiroq, 1 sotuv/); assert.match(b[0].body, /Javobsiz 3 ta lid/); assert.equal(p.length, 1); assert.doesNotMatch(p[0].body, /soʻm/);
});
test('koʻrsatkich: birinchi javob, konversiya, chek, koʻp yoʻqotadigan bosqich', async () => {
  const day = 5, st = await t.q(`select id,name,kind from stages order by position,id`), open = st.filter(s => s.kind === 'open'), lost = st.find(s => s.kind === 'lost');
  const x = await lead('Tez', ids.Sardor, at(10, 0, day)); await t.q('update leads set owner_at=created_at where id=$1', [x]);
  await t.q(`insert into messages(lead_id,channel,dir,body,created_at) values($1,'tg','out','avto',$2)`, [x, new Date(at(10, 1, day))]); await t.q(`insert into messages(lead_id,channel,dir,body,author_id,created_at) values($1,'tg','out','Salom',$2,$3)`, [x, ids.Sardor, new Date(at(10, 12, day))]);
  await t.q('insert into stage_log(lead_id,stage_id,at) values($1,$2,$4),($1,$3,$5)', [x, open[1].id, lost.id, new Date(at(11, 0, day)), new Date(at(12, 0, day))]); await t.q('update leads set stage_id=$2,waiting_since=null where id=$1', [x, lost.id]);
  const m = await rop.metrics(new Date(at(0, 0, 30)), new Date(at(23, 59))), s = m[ids.Sardor], n = m[ids.Nigora];
  assert.equal(s.reply, 12, 'avtomatik xabar javob emas'); assert.deepEqual(s.lost, { name: open[1].name, n: 1 }); assert.equal(n.won, 1); assert.equal(n.avg, 3000000); assert.equal(n.conv, Math.round(1 / n.leads * 100));
});
test('prognoz', () => {
  const now = Date.parse('2026-12-11T00:00:00+05:00'), p = rop.forecast({ revenue: 24e6, plan: 100e6, avg: 1e6 }, now); // 10 kun oʻtdi, 21 kun qoldi
  assert.equal(p.pct, 74); assert.equal(p.left, 21); assert.equal(p.need, 76); assert.equal(rop.say(p), 'Shu surʼatda oy oxirida rejaning 74% bajariladi, kuniga yana 4 ta sotuv kerak');
  assert.equal(rop.forecast({ revenue: 1, plan: 0 }), null); assert.match(rop.say(rop.forecast({ revenue: 100e6, plan: 100e6, avg: 1e6 }, now)), /bajarildi: 100%/);
});
test('qoʻngʻiroq bahosi: matn saqlanadi, ball bandlardan, toʻqilgan iqtibos olib tashlanadi; ichki raqam sotuvchini topadi', async () => {
  process.env.STT_API = process.env.TELEGRAM_API; await f.put('/api/integrations/stt', { key: 'e' }); await f.put('/api/integrations/ai', { key: 'a' }); await f.put('/api/integrations/pbx', { domain: 'd', api_key: 'k' });
  const w = (text, speaker_id) => ({ text, speaker_id }); t.reply['/speech-to-text'] = { text: 'x', words: [w('Assalomu', 's0'), w(' ', 's0'), w('alaykum', 's0'), w('Narxi qancha?', 's1')] };
  const say = o => ({ id: 'm', type: 'message', role: 'assistant', model: 'm', stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify(o) }] });
  t.reply['/v1/messages'] = say({ summary: 'Narx soʻradi.', checks: [{ n: 1, result: 'yes', note: 'Salom berdi', quote: 'assalomu alaykum' }, { n: 2, result: 'no', note: 'Soʻramadi', quote: 'Bunday gap yoʻq edi' }, { n: 3, result: 'no', note: '', quote: '' }, { n: 4, result: 'na', note: '', quote: '' }, { n: 5, result: 'yes', note: '', quote: '' }] });
  const hook = (await f.get('/api/integrations')).d.services.find(s => s.key === 'pbx').hook, a = await t.as(); await a.post(new URL(hook).pathname, { event: 'call_end', direction: 'outbound', caller: '102', callee: '998905550011', dialog_duration: 60, download_url: 'https://x.uz/a.mp3', uuid: 'u1' });
  assert.equal((await t.one(`select user_id from calls where provider_id='u1'`)).user_id, ids.Sardor); await ev.summarize();
  const k = await t.one(`select * from calls where provider_id='u1'`); assert.equal(k.transcript, 'A: Assalomu alaykum\nB: Narxi qancha?'); assert.equal(k.score, 50); assert.equal(k.checks[0].quote, 'assalomu alaykum'); assert.equal(k.checks[1].quote, ''); assert.equal(k.checks[3].ok, null);
  assert.equal((await r.get(`/api/calls/${k.id}/text`)).s, 200); assert.equal((await s2.get(`/api/calls/${k.id}/text`)).s, 404, 'begona lid'); assert.equal((await r.get('/api/rop/' + ids.Sardor)).d.list[0].score, 50);
  // Haftalik tahlil
  await t.q(`update users set created_at=now()-interval '60 days'`); const wk = new Date(rop.lastWeek(at(10)) + 'T12:00:00+05:00'); await t.q('insert into calls(lead_id,dir,seconds,user_id,created_at,transcript,score) select lead_id,dir,seconds,user_id,$1::timestamptz,transcript,score from calls where id=$2 union all select lead_id,dir,seconds,user_id,$1::timestamptz,transcript,score from calls where id=$2', [wk, k.id]);
  t.reply['/v1/messages'] = say({ good: 'Salomlashadi', practice: 'Savol bering', mistakes: [{ title: 'Ehtiyoj soʻralmadi', client: 'Karim', example: 'Narxi qancha?', better: 'Maqsadingiz nima?' }, { title: 'Toʻqima', client: 'X', example: 'hech qachon aytilmagan gap', better: '' }] });
  for (let i = 0; i < 3; i++) await rop.coach(at(10)); const d = (await s2.get('/api/rop/' + ids.Sardor)).d; assert.equal(d.coach.length, 1); assert.deepEqual(d.coach[0].data.mistakes.map(m => m.title), ['Ehtiyoj soʻralmadi']);
  assert.equal((await t.q('select 1 from coach')).length, 2, 'har sotuvchiga bir marta'); assert.ok((await notes(ids.Sardor)).some(n => n.title === 'Haftalik tahlilingiz')); assert.equal((await s1.get('/api/rop/' + ids.Sardor)).s, 404);
});
test('ROP roli: hamma lid va jamoa koʻrsatkichi bor, pul va sozlama yoʻq', async () => {
  await f.post('/api/plans', { [ids.Nigora]: 5000000 }); await f.patch('/api/settings/plan', { month: 10000000 });
  const all = (await r.get('/api/leads')).d; assert.ok(all.some(l => l.owner === 'Nigora') && all.some(l => l.owner === 'Sardor')); const id = all.find(l => l.name === 'Eski').id;
  assert.equal((await r.patch('/api/leads/' + id, { owner_id: ids.Sardor })).s, 200); assert.equal((await s1.patch('/api/leads/' + (await s1.get('/api/leads')).d[0].id, { owner_id: ids.Sardor })).s, 403); assert.equal((await s1.patch('/api/leads/' + (await s1.get('/api/leads')).d[0].id, { price: 5000 })).s, 403);
  for (const p of ['/settings', '/payments', '/debts', '/team', '/overview', '/integrations', '/audit', '/backups', '/export/lidlar', '/doc-templates', '/courses', '/students']) assert.equal((await r.get('/api' + p)).s, 403, p);
  for (const x of [r, s1]) assert.equal((await x.put('/api/pipelines/1/archive', { on: true })).s, 403);
  assert.equal((await r.post('/api/team', { name: 'X', phone: '900000099', role: 'founder' })).s, 403); assert.equal((await r.del('/api/leads/' + id)).s, 403);
  const o = (await r.get('/api/rop')).d, rep = (await r.get('/api/report')).d; assert.equal(o.sellers.length, 2); assert.equal(o.forecast.done, 30); assert.doesNotMatch(JSON.stringify([o.sellers, rep, (await r.get('/api/rop/' + ids.Nigora)).d]), /revenue|avg|"plan":"?\d|bars/); assert.equal(rep.sellers.find(s => s.name === 'Nigora').pct, 60); assert.ok('revenue' in (await f.get('/api/rop')).d.sellers[0]);
  assert.equal((await s1.get('/api/rop')).s, 403); assert.ok(!('plan' in (await r.get('/api/me')).d.schema.sellers[0]));
});
