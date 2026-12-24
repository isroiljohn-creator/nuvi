// Guruh, imtihon, soʻrovnoma, jadval; sotuvchi ishlari, ommaviy xabar, hisobot, qayta savdo.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { start } from './helper.js';
let t, f, s, k, c, g, st;
before(async () => { t = await start('parity'); f = await t.as('900000001'); await f.post('/api/team', { name: 'Nigora', phone: '900000002', role: 'seller' }); await f.post('/api/team', { name: 'Umida', phone: '900000004', role: 'curator' }); s = await t.as('900000002'); k = await t.as('900000004'); c = await t.course(f); st = (await f.get('/api/me')).d.schema.pipelines[0].stages; });
after(() => t.stop());
const ok = r => { assert.equal(r.s, 200, JSON.stringify(r.d)); return r.d; }, S = n => st.find(x => x.name === n).id;
const tick = async at => (await import('../server/events.js')).tick(at), NOON = Date.parse(new Date().toISOString().slice(0, 10) + 'T07:00:00Z');

test('guruh: roʻyxat bilan qoʻshish, takror, xato qator, jamoa raqami', async () => {
  g = ok(await f.post('/api/groups', { course_id: c.c, title: 'Yanvar', starts_on: '2027-01-05' })).id;
  const list = '1. Ali Valiyev, +998 90 111 00 01\n901110002 Zuhra\nHasan;998901110003\nXato qator\nSotuvchi 900000002\nAli 901110001';
  const r = ok(await f.post('/api/enroll', { group_id: g, free: true, text: list })); assert.equal(r.added, 3); assert.equal(r.had, 1); assert.deepEqual(r.bad.map(b => b.row), [4, 5]);
  const v = ok(await f.get('/api/groups/' + g)); assert.deepEqual(v.students.map(x => x.name), ['Ali Valiyev', 'Hasan', 'Zuhra']); assert.equal(v.starts_on, '2027-01-05'); assert.equal(v.students[0].access.open, 6); assert.equal(v.students[0].access.why, 'Pulsiz');
  assert.equal(ok(await k.get('/api/groups/' + g)).students[0].phone, undefined, 'kurator telefonni koʻrmaydi');
  assert.equal((await k.post('/api/enroll', { group_id: g, text: list })).s, 403); assert.equal((await s.get('/api/groups')).s, 403);
  assert.equal(ok(await f.get('/api/debts')).length, 0, 'pulsiz oʻquvchi qarzdor emas'); assert.equal(ok(await f.get('/api/leads')).length, 0);
  const p = ok(await f.post('/api/enroll', { group_id: g, text: 'Pullik 901110009' })); assert.equal(p.added, 1); assert.equal(ok(await f.get('/api/debts'))[0].left, 3000000); assert.equal(ok(await (await t.as('901110009')).get('/api/learn')).access.open, 2);
});
test('jadval, davomat, eʼlon, eslatma bir marta', async () => {
  const at = new Date(Date.now() + 20 * 36e5).toISOString(); ok(await k.post(`/api/groups/${g}/meetings`, { title: 'Hook', starts_at: at, url: 'https://zoom.us/j/1', weeks: 3 }));
  assert.equal((await k.post(`/api/groups/${g}/meetings`, { title: 'X', starts_at: at, url: 'javascript:alert(1)' })).s, 400);
  let v = ok(await k.get('/api/groups/' + g)); assert.equal(v.meetings.length, 3); const m = v.meetings[0], ali = v.students[0].user_id;
  ok(await k.post(`/api/meetings/${m.id}/marks`, { marks: { [ali]: 'yes' } })); assert.equal((await k.post(`/api/meetings/${m.id}/marks`, { marks: { 1: 'yes' } })).s, 400);
  v = ok(await k.get('/api/groups/' + g)); assert.equal(v.held, 1); assert.equal(v.students[0].here, 1);
  assert.equal(ok(await k.post('/api/posts', { group_id: g, title: 'Diqqat', body: 'Dars onlayn' })).sent, 4);
  await tick(); await tick(); const u = await t.as('901110001'), n = ok(await u.get('/api/notifications')); assert.equal(n.filter(x => x.kind === 'meeting').length, 1); assert.equal(n.filter(x => x.kind === 'post').length, 1);
  const h = ok(await u.get('/api/learn')); assert.equal(h.meetings.length, 3); assert.equal(h.posts[0].title, 'Diqqat');
  await t.q(`update meetings set starts_at=now()+interval '5 minutes' where id=$1`, [m.id]); await tick(); assert.match(ok(await u.get('/api/notifications'))[0].title, /10 daqiqadan/);
});
test('imtihon: turlari, oʻtish bali, urinish, vaqt, sertifikat', async () => {
  const mo = ok(await f.get('/api/courses')).modules[0].id, Q = [{ k: 'one', q: 'Bir', options: ['a', 'b'], answer: [1] }, { k: 'many', q: 'Koʻp', options: ['a', 'b', 'c'], answer: [0, 2] }, { k: 'text', q: 'Yoz', answer: ['Oʻzbekiston'] }];
  assert.equal((await f.post('/api/exams', { module_id: mo, title: 'E', questions: [{ k: 'one', q: 'x', options: ['a', 'b'], answer: [] }], pass: 70, minutes: 0, attempts: 0 })).s, 400);
  const e = ok(await f.post('/api/exams', { module_id: mo, title: 'Yakuniy', questions: Q, pass: 70, minutes: 10, attempts: 2, published: true })).id, u = await t.as('901110001');
  assert.equal(ok(await u.get('/api/learn')).exams[0].open, true);
  const go = async wrong => { const r = ok(await u.post(`/api/exams/${e}/start`)); assert.ok(!JSON.stringify(r).includes('answer')); return ok(await u.post('/api/tries/' + r.try, { answers: r.questions.map(z => z.k === 'one' ? (wrong ? 0 : 1) : z.k === 'many' ? [2, 0] : wrong ? 'x' : " o'zbekiston ") })); };
  for (const l of c.lessons) ok(await u.post(`/api/lessons/${l}/finish`)); assert.equal(ok(await u.get('/api/learn')).certificate, null, 'imtihonsiz sertifikat yoʻq');
  let r = await go(true); assert.equal(r.score, 33); assert.equal(r.passed, false); assert.equal(r.more, true);
  r = await go(false); assert.equal(r.score, 100); assert.equal(r.points, 50); assert.ok(r.certificate); assert.equal((await u.post(`/api/exams/${e}/start`)).s, 400, 'urinish tugadi');
  const w = await t.as('901110002'), y = ok(await w.post(`/api/exams/${e}/start`)); assert.equal(ok(await w.post(`/api/exams/${e}/start`)).try, y.try, 'boshlangan urinish davom etadi'); assert.equal((await u.post('/api/tries/' + y.try, { answers: [] })).s, 404, 'begona urinish');
  await t.q(`update tries set started_at=now()-interval '11 minutes' where id=$1`, [y.try]); r = ok(await w.post('/api/tries/' + y.try, { answers: y.questions.map(() => 1) })); assert.equal(r.score, 0); assert.equal(r.late, true);
  assert.equal(ok(await f.get(`/api/exams/${e}/results`)).rows[0].score, 100); assert.equal(ok(await f.del('/api/exams/' + e)).hidden, true);
});
test('modul yopiq boʻlsa imtihon ham yopiq', async () => {
  const mo = ok(await f.get('/api/courses')).modules[2].id, e = ok(await f.post('/api/exams', { module_id: mo, title: 'Oxirgi', questions: [{ k: 'text', q: 'x', answer: ['y'] }], pass: 50, minutes: 0, attempts: 0, published: true })).id, u = await t.as('901110009');
  assert.equal((await u.get('/api/exams/' + e)).s, 402); assert.equal((await u.post(`/api/exams/${e}/start`)).s, 402); ok(await f.del('/api/exams/' + e));
});
test('soʻrovnoma, dars bahosi, tahlil', async () => {
  const id = ok(await f.post('/api/surveys', { course_id: c.c, title: 'Fikr', anon: true, questions: [{ k: 'nps', q: 'Tavsiya?' }, { k: 'one', q: 'Qaysi?', options: ['A', 'B'] }, { k: 'text', q: 'Izoh' }] })).id;
  const a = await t.as('901110001'), b = await t.as('901110002'); assert.equal((await a.post(`/api/surveys/${id}/answer`, { answers: [11, 0, ''] })).s, 400);
  ok(await a.post(`/api/surveys/${id}/answer`, { answers: [10, 0, 'Zoʻr'] })); ok(await b.post(`/api/surveys/${id}/answer`, { answers: [5, 1, ''] })); assert.equal((await a.post(`/api/surveys/${id}/answer`, { answers: [10, 0, ''] })).s, 404);
  const r = ok(await f.get(`/api/surveys/${id}/results`)); assert.equal(r.questions[0].nps, 0); assert.deepEqual(r.questions[1].counts.map(x => x.n), [1, 1]); assert.deepEqual(r.questions[2].texts, [{ name: null, t: 'Zoʻr' }]);
  assert.equal((await f.post('/api/surveys', { id, title: 'Fikr', questions: [{ k: 'text', q: 'Boshqa' }] })).s, 400); ok(await f.post('/api/surveys', { id, title: 'Fikr 2', anon: false, questions: [{ k: 'nps', q: 'Tavsiya?' }, { k: 'one', q: 'Qaysi?', options: ['A', 'B'] }, { k: 'text', q: 'Izoh' }] })); assert.equal(ok(await f.get(`/api/surveys/${id}/results`)).anon, true, 'anonimlik qaytarib olinmaydi');
  ok(await a.post(`/api/lessons/${c.lessons[0]}/rate`, { stars: 4, note: 'Yaxshi' })); const n = ok(await f.get(`/api/courses/${c.c}/analytics`)); assert.equal(n.lessons[0].stars, 4); assert.equal(n.lessons[0].done, 1); assert.equal(n.notes[0].note, 'Yaxshi');
});
test('vazifa muddati, baho, kechikish, guruhga eslatma; dars fayli va YouTube', async () => {
  const L = c.lessons[1], u = await t.as('901110002'), l = ok(await f.get('/api/courses')).modules[0].lessons[1];
  assert.equal((await f.post('/api/lessons', { ...l, embed: 'https://evil.uz/x' })).s, 400);
  ok(await f.post('/api/lessons', { ...l, task_days: 2, embed: 'https://youtu.be/dQw4w9WgXcQ' })); ok(await u.post(`/api/lessons/${L}/finish`)); assert.match(ok(await u.post(`/api/lessons/${L}/play`)).frame, /youtube-nocookie/);
  assert.ok(ok(await u.get('/api/homework/' + L)).due_at); assert.equal(ok(await k.get('/api/groups/' + g)).students.find(x => x.name === 'Zuhra').owes, 1); assert.ok(ok(await k.post(`/api/groups/${g}/nudge`)).sent >= 1);
  await t.q(`update progress set done_at=now()-interval '3 days' where lesson_id=$1`, [L]); ok(await u.post('/api/homework/' + L, { answer: 'Mana' })); const w = ok(await k.get('/api/reviews'))[0].id; assert.equal(ok(await k.get('/api/reviews/' + w)).late, true);
  assert.equal((await k.post('/api/reviews/' + w, { status: 'ok', score: 101 })).s, 400); ok(await k.post('/api/reviews/' + w, { status: 'ok', score: 85 })); assert.equal(ok(await u.get('/api/homework/' + L)).score, 85);
  const x = ok(await f.file('qollanma.pdf', '%PDF')).id; assert.equal((await u.get('/api/files/' + x)).s, 404); ok(await f.post(`/api/lessons/${c.lessons[5]}/files`, { file_id: x })); assert.equal((await u.get('/api/files/' + x)).s, 200); assert.notEqual((await (await t.as('901110009')).get('/api/files/' + x)).s, 200, 'dars yopiq: fayli ham yopiq'); assert.equal((await s.get('/api/files/' + x)).s, 404);
  await t.q(`update files set created_at=now()-interval '2 days'`); await (await import('../server/files.js')).sweep(); assert.equal((await u.get('/api/files/' + x)).s, 200, 'tozalash dars faylini oʻchirmaydi');
});
test('ishlar: keyingi qadam, natija, begona lid', async () => {
  const id = ok(await s.post('/api/leads', { name: 'Vali', phone: '905550001', course_id: c.c })).id, a = new Date(Date.now() - 6e4).toISOString(), b = new Date(Date.now() + 9e7).toISOString();
  ok(await s.post(`/api/leads/${id}/tasks`, { kind: 'meet', body: 'Ofisda', due_at: b })); const x = ok(await s.post(`/api/leads/${id}/tasks`, { kind: 'call', due_at: a })).id;
  assert.equal(new Date(ok(await s.get('/api/leads/' + id)).lead.next_at).toISOString(), a); assert.equal(ok(await s.get('/api/me')).ishlar, 1); await tick(); await tick(); assert.equal(ok(await s.get('/api/notifications')).filter(n => n.kind === 'task').length, 1);
  ok(await s.post(`/api/tasks/${x}/done`, { result: 'Keladi' })); const d = ok(await s.get('/api/leads/' + id)); assert.equal(new Date(d.lead.next_at).toISOString(), b); assert.ok(d.log.some(m => /Natija: Keladi/.test(m.body))); assert.equal(d.tasks.length, 1);
  const o = ok(await f.post('/api/leads', { name: 'Begona', phone: '905550002' })).id; await f.patch('/api/leads/' + o, { owner_id: 1 }); assert.equal((await s.post(`/api/leads/${o}/tasks`, { kind: 'call', due_at: b })).s, 404); assert.equal(ok(await s.get('/api/tasks?done=1')).length, 1);
});
test('majburiy maydon, filtr, qayta savdo, hisobot', async () => {
  ok(await f.post('/api/fields', { name: 'Shahar', type: 'text', from_stage: S('Taklif') })); const F = ok(await f.get('/api/me')).schema.fields[0].id, id = ok(await s.get('/api/leads?q=Vali'))[0].id;
  assert.match((await s.patch('/api/leads/' + id, { stage_id: S('Taklif') })).d.error, /Shahar/); ok(await s.patch('/api/leads/' + id, { stage_id: S('Suhbatda') })); ok(await s.patch('/api/leads/' + id, { fields: { [F]: 'Buxoro' } })); ok(await s.patch('/api/leads/' + id, { stage_id: S('Taklif') }));
  ok(await s.post('/api/views', { name: 'Kutayotgan', query: { state: 'wait', zararli: 1 } })); assert.deepEqual(ok(await s.get('/api/me')).views[0].query, { state: 'wait' }); assert.equal((await s.get('/api/leads?state=drop')).s, 400); assert.equal(ok(await s.get('/api/leads?source=ig')).length, 0);
  const c2 = ok(await f.post('/api/courses', { title: 'Ikkinchi', price: 1000000 })).id; assert.equal((await s.post(`/api/leads/${id}/deal`, { course_id: c2 })).s, 400); ok(await s.post(`/api/leads/${id}/payment`, { amount: 3000000 })); ok(await s.post(`/api/leads/${id}/deal`, { course_id: c2 }));
  let d = ok(await s.get('/api/leads/' + id)); assert.equal(d.lead.stage, 'Yangi'); assert.equal(d.lead.paid, 0); assert.equal(d.lead.price, 1000000); assert.equal(d.deals.length, 1);
  const p = ok(await f.get('/api/payments'))[0].id; ok(await f.post(`/api/payments/${p}/refund`)); assert.equal(ok(await s.get('/api/leads/' + id)).lead.stage, 'Yangi', 'eski kurs qaytarilsa, yangi savdo joyida qoladi');
  ok(await s.post(`/api/leads/${id}/payment`, { amount: 1000000 })); ok(await f.post('/api/plans', { 2: 5000000 }));
  const m = ok(await f.get('/api/report')); assert.equal(m.revenue, 1000000); assert.equal(m.weeks.length, 5); assert.equal(m.weeks.reduce((a, b) => a + b), 1000000); assert.equal(m.sellers[0].plan, 5000000); assert.deepEqual(m.funnel.map(x => x.name), ['Yangi', 'Suhbatda', 'Taklif', 'Toʻlovda', 'Oʻquvchi']); assert.equal(m.funnel[4].n, 1); assert.ok(m.funnel.every((x, i, a) => !i || x.n <= a[i - 1].n));
  const D = n => new Date(Date.now() + 18e6 + n * 864e5).toISOString().slice(0, 10), y = ok(await f.get(`/api/report?from=${D(-1)}&to=${D(0)}`)); assert.equal(y.revenue, 1000000); assert.equal(y.bars.length, 1); assert.equal(ok(await f.get(`/api/report?from=${D(-200)}&to=${D(0)}`)).bars.reduce((a, b) => a + b.sum, 0), 1000000); assert.equal(ok(await f.get(`/api/report?from=${D(-9)}&to=${D(-3)}`)).revenue, 0); assert.equal((await f.get(`/api/report?from=${D(0)}&to=${D(-1)}`)).s, 400);
});
test('ommaviy xabar: faqat yozishmasi borlarga, bir marta, kunduzi', async () => {
  ok(await f.put('/api/integrations/tg', { token: '1:x' })); const core = await import('../server/core.js'), ids = []; for (const i of [1, 2]) ids.push((await core.inbound({ channel: 'tg', external_id: 'u' + i, name: `Mijoz${i} Bir`, body: 'salom' })).id);
  const no = ok(await f.get('/api/leads?q=Begona'))[0].id; assert.equal((await s.post('/api/broadcasts', { ids, text: 'x' })).s, 403); const r = ok(await f.post('/api/broadcasts', { ids: [...ids, no], text: 'Salom, {ism}' })); assert.equal(r.n, 2); assert.equal(r.skipped, 1);
  const n = () => t.sent.filter(x => /Salom, Mijoz\d$/.test(x.body.text)).length; await tick(NOON + 12 * 36e5); assert.equal(n(), 0, 'tunda ketmaydi'); await tick(NOON); await tick(NOON); assert.equal(n(), 2); assert.equal(ok(await f.get('/api/broadcasts'))[0].ok, 2);
  assert.ok(ok(await f.get('/api/leads/' + ids[0])).lead.waiting_since, 'ommaviy xabar javob oʻrniga oʻtmaydi');
});
test('tashqi API: bot guruhni telefon va vazifa holati bilan oladi', async () => { const key = ok(await f.post('/api/keys', { name: 'bot' })).key, a = await t.as(), h = { authorization: 'Bearer ' + key }; assert.equal((await a.get('/api/v1/groups')).s, 401); const v = ok(await a.get('/api/v1/groups/' + g, h)); assert.equal(v.students[0].phone, '998901110001'); assert.ok('owes' in v.students[0]); });
