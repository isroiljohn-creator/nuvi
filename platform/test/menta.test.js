// Academy: ketma-ket va sanali darslar, bloklar, mashq, savol turlari, imtihon qoidalari, toʻplam, bepul kurs, kurator doirasi.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { start } from './helper.js'; import { gates } from '../server/access.js'; import { clean, right, open, shuffled, solve } from '../server/savol.js';
let t, f, k, k2, u, u2, c, mods; const ok = r => { assert.equal(r.s, 200, JSON.stringify(r.d)); return r.d; }, no = (r, re, s = 400) => { assert.equal(r.s, s, JSON.stringify(r.d)); if (re) assert.match(r.d.error, re); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
before(async () => { t = await start('menta'); f = await t.as('900000001'); for (const [n, p] of [['Umida', '900000004'], ['Aziz', '900000014']]) ok(await f.post('/api/team', { name: n, phone: p, role: 'curator' })); k = await t.as('900000004'); k2 = await t.as('900000014'); c = await t.course(f);
  ok(await f.post('/api/enroll', { course_id: c.c, free: true, text: 'Malika 905551234\nBekzod 905551235' })); u = await t.as('905551234'); u2 = await t.as('905551235'); mods = (ok(await f.get('/api/courses'))).modules; });
after(() => t.stop());
const why = async w => ok(await w.get('/api/learn')).modules.flatMap(m => m.lessons.map(l => l.why));
const course = p => f.post('/api/courses', { id: c.c, title: 'Content Factory', price: 3000000, ...p });

test('gates: toʻlov birinchi, koʻrilgan dars yopilmaydi, bonus ushlab turmaydi', () => {
  const L = [[1, 1], [2, 1], [3, 2, true], [4, 3]].map(([id, module, bonus]) => ({ id, module, bonus: !!bonus })), g = (o, s, l = L) => gates({ open: o }, null, l, s);
  assert.deepEqual(g(4, {}), ['', '', '', '']); assert.deepEqual(g(2, { seq: true }), ['', 'prev', 'pay', 'pay']);
  assert.deepEqual(g(4, { seq: true, done: new Set([1, 2]) }), ['', '', '', ''], 'bonus koʻrilmasa ham keyingi modul ochiq'); assert.deepEqual(g(4, { seq: true, done: new Set([1, 2]), debt: new Set([1]) }), ['', '', '', 'prev'], 'imtihon qarzi');
  const at = L.map(l => l.module === 3 ? { ...l, opens_at: new Date(Date.now() + 1e6) } : l); assert.equal(g(4, {}, at)[3], 'date'); assert.equal(g(4, { done: new Set([4]) }, at)[3], ''); assert.equal(gates({ open: 4 }, 'open', at, { seq: true }).join(''), '');
});
test('savollar: tekshirish, javob, aralashtirish', () => {
  const G = clean({ k: 'gap', q: 'Poytaxt ___, daryo ___', answer: [['Toshkent', 'Tashkent'], 'Chirchiq'] }, 0); assert.ok(right(G, [' tashkent ', 'CHIRCHIQ'])); assert.ok(!right(G, ['Toshkent'])); assert.throws(() => clean({ k: 'gap', q: 'a ___ b ___', answer: [['x']] }, 0), /2 ta/); assert.ok(!('answer' in open(G)));
  const S = clean({ k: 'select', q: 'Hook [[pastda|*boshida]] boʻladi' }, 0); assert.deepEqual(S.answer, [1]); assert.equal(open(S).q, 'Hook [[pastda|boshida]] boʻladi', 'yulduzcha oʻquvchiga bormaydi'); assert.ok(right(S, [1])); assert.ok(!right(S, [0])); assert.equal(solve(S), 'boshida'); assert.throws(() => clean({ k: 'select', q: '[[a|b]]' }, 0), /\*/);
  const M = clean({ k: 'many', q: 'x', options: ['a', 'b', 'c', 'd'], answer: [0, 2] }, 0); for (let i = 0; i < 20; i++) assert.equal(solve(shuffled(M)).split(', ').sort().join(), 'a,c');
});
test('ketma-ket kurs: keyingi dars oldingisi tugagach ochiladi, sana va bonus', async () => {
  ok(await course({ seq: true })); assert.deepEqual(await why(u), ['', 'prev', 'prev', 'prev', 'prev', 'prev']);
  let r = await u.get('/api/lessons/' + c.lessons[1]); assert.equal(r.s, 402); assert.equal(r.d.why, 'prev'); assert.equal((await u.post(`/api/lessons/${c.lessons[1]}/play`)).s, 402); assert.equal((await u.post(`/api/lessons/${c.lessons[1]}/finish`)).s, 402);
  r = ok(await u.post(`/api/lessons/${c.lessons[0]}/finish`)); assert.equal(r.next, c.lessons[1], 'tugatgach keyingisi ochiladi'); assert.equal((await why(u))[1], '');
  ok(await f.post('/api/modules', { id: mods[0].id, title: 'M0', opens_at: new Date(Date.now() + 864e5).toISOString() })); assert.deepEqual((await why(u)).slice(0, 2), ['', 'date']); ok(await f.post('/api/modules', { id: mods[0].id, title: 'M0', opens_at: null }));
  ok(await f.post('/api/modules', { id: mods[2].id, title: 'M2', bonus: true })); assert.deepEqual((await why(u)).slice(4), ['', '']); ok(await course({ seq: false })); assert.ok((await why(u)).every(x => !x));
});
test('dars bloklari va mashq: javob oʻquvchiga ketmaydi, ball bir marta', async () => {
  const id = c.lessons[1], base = { id, module_id: mods[0].id, title: 'D01', minutes: 5, notes: 'K', task: 'Yozing', published: true }, pic = ok(await f.file('a.png', PNG, 'image/png')).id;
  no(await f.post('/api/lessons', { ...base, blocks: [{ t: 'embed', url: 'https://evil.uz/x' }] })); no(await f.post('/api/lessons', { ...base, blocks: [{ t: 'video', id: 'yoq.mp4' }] }), /video/); no(await f.post('/api/lessons', { ...base, points: 5000 }), /1 000/);
  ok(await f.post('/api/lessons', { ...base, points: 7, task_points: 9, blocks: [{ t: 'text', v: '## Salom' }, { t: 'image', file: pic, cap: 'Rasm' }, { t: 'embed', url: 'https://youtu.be/dQw4w9WgXcQ' }] }));
  const l = ok(await u.get('/api/lessons/' + id)); assert.deepEqual(l.blocks.map(b => b.t), ['text', 'image', 'embed']); assert.equal(l.files.length, 0, 'blokdagi rasm materiallarda takrorlanmaydi'); assert.equal((await u.get('/api/files/' + pic)).s, 200);
  ok(await f.post('/api/lessons', { ...base, blocks: l.blocks })); assert.equal(ok(await u.get('/api/lessons/' + id)).blocks.length, 3, 'qayta saqlansa buzilmaydi');
  ok(await f.put(`/api/lessons/${id}/practice`, { questions: [{ k: 'gap', q: 'a ___', answer: ['b'] }, { k: 'one', q: 'z', options: ['1', '2'], answer: [1] }] })); assert.ok(!JSON.stringify(ok(await u.get('/api/lessons/' + id)).practice).includes('answer'));
  let r = ok(await u.post(`/api/lessons/${id}/practice`, { answers: [['x'], 1] })); assert.deepEqual(r.ok, [false, true]); assert.equal(r.answers, null); r = ok(await u.post(`/api/lessons/${id}/practice`, { answers: [['b'], 1] })); assert.equal(r.points, 10); assert.equal(ok(await u.post(`/api/lessons/${id}/practice`, { answers: [['b'], 1] })).points, 0);
  assert.equal(ok(await u.post(`/api/lessons/${id}/finish`)).points, 7); assert.equal(ok(await u.post('/api/homework/' + id, { answer: 'J' })).points, 9);
});
test('imtihon: kutish, oxirgi urinish hisobi, toʻgʻri javobni koʻrsatish, rasm', async () => {
  const pic = ok(await f.file('q.png', PNG, 'image/png')).id, Q = [{ k: 'one', q: 'Qaysi?', options: ['x', 'y'], answer: [1], imgs: [pic] }], P = { module_id: mods[0].id, title: 'Test', questions: Q, pass: 100, minutes: 0, attempts: 0, published: true, points: 33 };
  let x = ok(await f.post('/api/exams', { ...P, opts: { wait: 60, show: 'all' } })).id; assert.equal((await u.get('/api/files/' + pic)).s, 200); assert.equal((await (await t.as()).get('/api/files/' + pic)).s, 401);
  const go = async a => { const s = ok(await u.post(`/api/exams/${x}/start`)); assert.ok(!JSON.stringify(s).includes('answer')); return ok(await u.post('/api/tries/' + s.try, { answers: [a] })); };
  let r = await go(0); assert.deepEqual(r.answers, ['y']); assert.ok(r.again); no(await u.post(`/api/exams/${x}/start`), /vaqti/);
  ok(await f.post('/api/exams', { ...P, id: x, opts: { keep: 'latest', show: 'none' } })); r = await go(1); assert.equal(r.points, 33); assert.equal(r.ok, null); r = await go(0); assert.equal(ok(await u.get('/api/exams/' + x)).passed, false, 'oxirgisi hisob');
  ok(await f.post('/api/exams', { ...P, id: x, required: false, opts: { keep: 'highest' } })); await go(0); assert.equal(ok(await u.get('/api/exams/' + x)).passed, true, 'eng yaxshisi hisob');
});
test('soʻrovnoma: yangi turlar va shart boʻlgani', async () => {
  const s = ok(await f.post('/api/surveys', { course_id: c.c, title: 'S', required: true, questions: [{ k: 'likert', q: 'a' }, { k: 'scale', q: 'b', max: 7 }, { k: 'many', q: 'c', options: ['p', 'q', 'r'] }] })).id;
  no(await u.post(`/api/surveys/${s}/answer`, { answers: [3, 8, [0]] })); no(await u.post(`/api/surveys/${s}/answer`, { answers: [3, 7, []] })); ok(await u.post(`/api/surveys/${s}/answer`, { answers: [4, 7, [0, 2]] }));
  const r = ok(await f.get(`/api/surveys/${s}/results`)).questions; assert.equal(r[0].counts[3].n, 1); assert.equal(r[1].counts.length, 7); assert.deepEqual(r[2].counts.map(z => z.n), [1, 0, 1]); assert.equal(ok(await u2.get('/api/learn')).surveys[0].required, true);
});
test('bepul kurs va toʻplam', async () => {
  const a = ok(await f.post('/api/courses', { title: 'Bepul', price: 1000000, free: true, category: 'AI' })).id, b = ok(await f.post('/api/courses', { title: 'Pullik', price: 1000000 })).id;
  no(await u.post(`/api/courses/${b}/join`), null, 404); assert.equal(ok(await u.get('/api/learn')).free[0].id, a); const e = ok(await u.post(`/api/courses/${a}/join`)).id; assert.equal(ok(await u.post(`/api/courses/${a}/join`)).id, e); assert.equal(ok(await u.get('/api/learn?e=' + e)).title, 'Bepul');
  no(await f.post('/api/collections', { title: 'T', course_ids: [999] })); const col = ok(await f.post('/api/collections', { title: 'T', course_ids: [a, b] })).id; assert.equal(ok(await f.post('/api/enroll', { collection_id: col, free: true, text: 'Yangi 905551299' })).added, 1);
  assert.equal(ok(await (await t.as('905551299')).get('/api/learn')).courses.length, 2); assert.equal((await u.get('/api/collections')).s, 403); ok(await f.del('/api/collections/' + col));
});
test('kurator oʻz guruhini koʻradi, guruh reytingi, fikrga javob', async () => {
  const cur = ok(await f.get('/api/groups')).curators, g = ok(await f.post('/api/groups', { title: 'G', course_id: c.c, curator_id: cur.find(x => x.name === 'Aziz').id })).id, es = ok(await f.get('/api/students')).filter(s => s.course === 'Content Factory'); ok(await f.put(`/api/enrollments/${es.find(s => s.name === 'Malika').id}/group`, { group_id: g }));
  assert.equal(ok(await k.get('/api/reviews')).length, 0); assert.equal(ok(await k2.get('/api/reviews')).length, 1); assert.equal(ok(await f.get('/api/reviews')).length, 1); ok(await k2.post('/api/reviews/' + ok(await k2.get('/api/reviews'))[0].id, { status: 'ok', feedback: 'Zoʻr' }));
  assert.equal(ok(await u.get('/api/ranking')).top.length, 3); assert.equal(ok(await u.get('/api/ranking?doira=guruh')).top.length, 1);
  ok(await u.post(`/api/lessons/${c.lessons[0]}/rate`, { stars: 4, note: 'Yaxshi' })); const a = ok(await f.get(`/api/courses/${c.c}/analytics`)); assert.equal(a.curators.find(x => x.name === 'Aziz').checked, 1); assert.equal(a.rank[0].name, 'Malika');
  ok(await f.post('/api/ratings/reply', { user_id: a.notes[0].user_id, lesson_id: a.notes[0].lesson_id, reply: 'Rahmat' })); assert.ok(ok(await u.get('/api/notifications')).some(n => n.body === 'Rahmat'));
});
test('AI qoralama: test va kurs', async () => {
  t.reply['/v1/messages'] = b => ({ id: 'm', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify(b.output_config.format.schema.properties.questions ? { questions: [{ k: 'one', q: 'Q', options: ['a', 'b'], correct: [0], accept: [] }, { k: 'one', q: 'yaroqsiz', options: ['a'], correct: [5], accept: [] }] } : { title: 'AI kurs', about: 'A', modules: [{ title: 'M', lessons: [{ title: 'L', minutes: 9, notes: 'N', task: 'T' }] }] }) }] });
  assert.ok((await f.post('/api/exams/draft', { module_id: mods[0].id, n: 5 })).s >= 400, 'AI ulanmagan'); ok(await f.put('/api/integrations/ai', { key: 'K' })); assert.equal(ok(await f.post('/api/exams/draft', { module_id: mods[0].id, n: 5 })).questions.length, 1);
  const id = ok(await f.post('/api/courses/draft', { topic: 'AI', n: 6 })).id, e = ok(await f.get('/api/courses?id=' + id)); assert.equal(e.modules[0].lessons[0].published, false); assert.equal(e.courses.find(x => x.id === id).published, false);
});
test('Claude vositalari: imtihon yozadi, qaytaradi', async () => {
  const { TOOLS } = await import('../server/mcp.js'), a = { ...(await t.one(`select * from users where role='founder'`)), via: 'Claude' }, n = async () => ok(await f.get(`/api/courses/${c.c}/exams`)).length, was = await n();
  await TOOLS.imtihon_saqlash.run({ modul_id: mods[1].id, nomi: 'AI imtihon', savollar: [{ tur: 'one', savol: 'q', variantlar: ['a', 'b'], togri: [0] }] }, a); assert.equal(await n(), was + 1);
  await TOOLS.mashq_saqlash.run({ dars_id: c.lessons[1], savollar: [] }, a); const L = await TOOLS.ozgarishlar.run({}, a); assert.equal(L.length, 2); await TOOLS.ozgarishni_qaytarish.run({ raqam: L[0].raqam }, a); assert.equal(ok(await u.get('/api/lessons/' + c.lessons[1])).practice.length, 2); await TOOLS.ozgarishni_qaytarish.run({ raqam: L[1].raqam }, a); assert.equal(await n(), was);
  await TOOLS.kurs_yaratish.run({ nomi: 'Yangi', modullar: [{ nomi: 'M', darslar: [{ nomi: 'D' }] }] }, a); await TOOLS.ozgarishni_qaytarish.run({ raqam: (await TOOLS.ozgarishlar.run({}, a))[0].raqam }, a); assert.ok(!ok(await f.get('/api/courses')).courses.some(x => x.title === 'Yangi'));
});
