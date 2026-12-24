// Imtihon, soʻrovnoma, dars bahosi va kurs tahlili.
import { q, one, tx } from './db.js';
import { Err, need, str } from './util.js';
import { audit, courseLessons, enrollmentAccess, myEnrollments } from './core.js';
import { award, certificate, lessonFor } from './learn.js';
import { notify } from './bus.js';

/* ---------- Imtihon ---------- */
const norm = s => String(s ?? '').toLowerCase().replace(/[ʻʼ’‘`´]/g, "'").replace(/\s+/g, ' ').trim();
const int = (v, a, b, m) => { v = Number(v); if (!Number.isInteger(v) || v < a || v > b) throw new Err(m); return v; };
/** k: one (bitta javob), many (bir nechta), text (yozib javob beradi) */
function clean(x, i) {
  const n = `${i + 1}-savol: `, text = need(str(x?.q, 1000), n + 'matnini yozing');
  if (x.k === 'text') { const answer = [...new Set((x.answer || []).map(a => str(a, 200)).filter(Boolean))].slice(0, 20); need(answer.length, n + 'toʻgʻri javobni yozing'); return { k: 'text', q: text, answer }; }
  if (!['one', 'many'].includes(x.k)) throw new Err(n + 'turini tanlang');
  const options = (x.options || []).map(o => str(o, 300)); if (options.length < 2 || options.length > 10 || options.some(o => !o)) throw new Err(n + '2 dan 10 gacha variant yozing');
  const answer = [...new Set(x.answer || [])].filter(a => Number.isInteger(a) && options[a]).sort((a, b) => a - b);
  if (!answer.length || (x.k === 'one' && answer.length !== 1)) throw new Err(n + 'toʻgʻri javobni belgilang');
  return { k: x.k, q: text, options, answer };
}
const right = (x, a) => x.k === 'text' ? x.answer.some(t => norm(t) === norm(a)) : JSON.stringify([...new Set([a].flat())].filter(Number.isInteger).sort((p, r) => p - r)) === JSON.stringify(x.answer);

export const examList = course_id => q(`select x.id,x.module_id,x.title,x.questions,x.pass,x.minutes,x.attempts,x.published,(select count(distinct user_id)::int from tries t where t.exam_id=x.id) taken from exams x join modules m on m.id=x.module_id where m.course_id=$1 order by x.id`, [course_id]);
export async function saveExam(actor, p) {
  const title = need(str(p.title, 200), 'Nomini yozing'); if (!Array.isArray(p.questions) || !p.questions.length || p.questions.length > 100) throw new Err('1 dan 100 gacha savol boʻlsin');
  const v = [title, JSON.stringify(p.questions.map(clean)), int(p.pass, 1, 100, 'Oʻtish bali 1 dan 100 gacha'), int(p.minutes, 0, 600, 'Vaqt 0 dan 600 daqiqagacha'), int(p.attempts, 0, 100, 'Urinishlar 0 dan 100 gacha'), !!p.published];
  if (!p.id) need(await one('select 1 from modules where id=$1', [p.module_id]), 'Modul topilmadi', 404);
  const r = p.id ? need(await one('update exams set title=$1,questions=$2,pass=$3,minutes=$4,attempts=$5,published=$6 where id=$7 returning id', [...v, p.id]), 'Imtihon topilmadi', 404)
    : await one('insert into exams(title,questions,pass,minutes,attempts,published,module_id) values($1,$2,$3,$4,$5,$6,$7) returning id', [...v, p.module_id]);
  await audit(actor, 'imtihon', title); return r;
}
/** Topshirilgan imtihon oʻchmaydi, yashiriladi. */
export async function deleteExam(actor, id) {
  const x = need(await one('select title from exams where id=$1', [id]), 'Imtihon topilmadi', 404), used = await one('select 1 from tries where exam_id=$1 limit 1', [id]);
  await q(used ? 'update exams set published=false where id=$1' : 'delete from exams where id=$1', [id]); await audit(actor, 'imtihon_ochirish', x.title); return { hidden: !!used };
}
export async function examResults(id) {
  const x = need(await one('select title,pass from exams where id=$1', [id]), 'Imtihon topilmadi', 404);
  return { ...x, rows: await q('select u.name,max(t.score)::int score,bool_or(t.passed) passed,count(*)::int tries,max(t.finished_at) at from tries t join users u on u.id=t.user_id where t.exam_id=$1 and t.finished_at is not null group by u.id order by score desc,u.name', [id]) };
}
/** Modulning hamma darsi ochiq boʻlsa, imtihoni ham ochiq. */
async function examFor(user, id) {
  const x = need(await one('select x.*,m.course_id from exams x join modules m on m.id=x.module_id where x.id=$1 and x.published', [id]), 'Imtihon topilmadi', 404);
  const e = need((await myEnrollments(user.id)).find(e => e.course_id === x.course_id), 'Bu kurs sizda yoʻq', 403);
  if (!await isOpen(e, x.module_id)) throw Object.assign(new Err('Bu imtihon yopiq', 402), { extra: { left: Math.max(0, e.price - e.paid) } });
  return x;
}
async function isOpen(e, module_id) { const a = await enrollmentAccess(e.id); return a.open > 0 && (await courseLessons(e.course_id)).every((l, i) => l.module_id !== module_id || i < a.open); }
const best = (user, id) => one(`select count(*)::int used, coalesce(max(score),0)::int best, coalesce(bool_or(passed),false) passed from tries where user_id=$1 and exam_id=$2 and finished_at is not null`, [user.id, id]);
const over = (t, x, grace = 0) => x.minutes > 0 && Date.now() > +t.started_at + x.minutes * 6e4 + grace;
export async function examView(user, id) {
  const x = await examFor(user, id), t = await one('select started_at from tries where user_id=$1 and exam_id=$2 and finished_at is null', [user.id, id]);
  return { id, title: x.title, n: x.questions.length, pass: x.pass, minutes: x.minutes, attempts: x.attempts, going: !!t && !over(t, x), ...await best(user, id) };
}
export async function startExam(user, id) {
  const x = await examFor(user, id);
  return tx(async () => {
    await q('select id from users where id=$1 for update', [user.id]);
    let t = await one('select * from tries where user_id=$1 and exam_id=$2 and finished_at is null', [user.id, id]);
    if (t && over(t, x)) { await q('update tries set finished_at=now(),score=0,passed=false where id=$1', [t.id]); t = null; }
    if (!t) {
      const b = await best(user, id); if (x.attempts && b.used >= x.attempts) throw new Err('Urinishlar tugadi');
      t = await one('insert into tries(exam_id,user_id,questions) values($1,$2,$3) returning *', [id, user.id, JSON.stringify(x.questions.map(z => [Math.random(), z]).sort((p, r) => p[0] - r[0]).map(z => z[1]))]);
    }
    return { try: t.id, title: x.title, left: x.minutes ? Math.max(0, Math.round((+t.started_at + x.minutes * 6e4 - Date.now()) / 1000)) : null, questions: t.questions.map(({ k, q: text, options }) => ({ k, q: text, options })) };
  });
}
export async function submitExam(user, try_id, answers) {
  if (!Array.isArray(answers)) throw new Err('Javoblar notoʻgʻri');
  const r = await tx(async () => {
    const t = need(await one('select t.*,x.pass,x.minutes,x.attempts,m.course_id from tries t join exams x on x.id=t.exam_id join modules m on m.id=x.module_id where t.id=$1 and t.user_id=$2 for update of t', [try_id, user.id]), 'Urinish topilmadi', 404);
    if (t.finished_at) throw new Err('Bu urinish yakunlangan');
    const late = over(t, t, 3e4), ok = t.questions.map((z, i) => !late && right(z, answers[i])), score = Math.round(ok.filter(Boolean).length / ok.length * 100), passed = score >= t.pass;
    await q('update tries set finished_at=now(),answers=$2,score=$3,passed=$4 where id=$1', [t.id, JSON.stringify(answers.slice(0, ok.length)), score, passed]);
    const b = await best(user, t.exam_id);
    return { score, passed, late, pass: t.pass, ok, more: !t.attempts || b.used < t.attempts, exam_id: t.exam_id, course_id: t.course_id };
  });
  const g = r.passed ? await award(user.id, 'exam:' + r.exam_id, 50) : [];
  return { ...r, points: g[0]?.amount || 0, certificate: r.passed ? await certificate(user, r.course_id) : null };
}

/* ---------- Soʻrovnoma ---------- */
/** k: stars (1–5), nps (0–10), one (bitta variant), text (ixtiyoriy matn) */
const ask = (x, i) => {
  const text = need(str(x?.q, 500), `${i + 1}-savol matnini yozing`); if (!['stars', 'nps', 'one', 'text'].includes(x.k)) throw new Err(`${i + 1}-savol turini tanlang`);
  if (x.k !== 'one') return { k: x.k, q: text };
  const options = (x.options || []).map(o => str(o, 200)).filter(Boolean); if (options.length < 2) throw new Err(`${i + 1}-savolga kamida 2 variant yozing`); return { k: 'one', q: text, options };
};
export const surveys = course_id => q('select s.id,s.title,s.questions,s.anon,s.active,(select count(*)::int from survey_answers a where a.survey_id=s.id) n from surveys s where s.course_id=$1 order by s.id desc', [course_id]);
export async function saveSurvey(actor, { id, course_id, title, questions, anon = false, active = true }) {
  title = need(str(title, 200), 'Nomini yozing'); if (!Array.isArray(questions) || !questions.length || questions.length > 30) throw new Err('1 dan 30 gacha savol boʻlsin');
  const qs = JSON.stringify(questions.map(ask));
  if (id) {
    const s = need(await one('select questions,(select count(*)::int from survey_answers where survey_id=$1) n from surveys where id=$1', [id]), 'Soʻrovnoma topilmadi', 404);
    if (s.n && JSON.stringify(s.questions.map(ask)) !== qs) throw new Err('Javob kelgan, savollar endi oʻzgarmaydi');
    await q('update surveys set title=$2,questions=$3,anon=anon or $4,active=$5 where id=$1', [id, title, qs, !!anon, !!active]);
  } else {
    need(await one('select 1 from courses where id=$1', [course_id]), 'Kurs topilmadi', 404);
    id = (await one('insert into surveys(course_id,title,questions,anon,active) values($1,$2,$3,$4,$5) returning id', [course_id, title, qs, !!anon, !!active])).id;
    if (active) await notify((await q('select user_id from enrollments where course_id=$1', [course_id])).map(r => r.user_id), { kind: 'survey', title: `Soʻrovnoma: ${title}`, link: 'darslar/sorov-' + id, key: 'survey' + id });
  }
  await audit(actor, 'sorovnoma', title); return { id };
}
export async function deleteSurvey(actor, id) { const s = need(await one('delete from surveys where id=$1 returning title', [id]), 'Soʻrovnoma topilmadi', 404); await audit(actor, 'sorovnoma_ochirish', s.title); }
const mySurvey = (user, id) => one('select s.* from surveys s join enrollments e on e.course_id=s.course_id and e.user_id=$1 where s.id=$2 and s.active and not exists(select 1 from survey_answers a where a.survey_id=s.id and a.user_id=$1)', [user.id, id]);
export async function surveyView(user, id) { const s = need(await mySurvey(user, id), 'Soʻrovnoma yopilgan yoki javob berib boʻlgansiz', 404); return { id, title: s.title, anon: s.anon, questions: s.questions }; }
export async function answerSurvey(user, id, answers) {
  const s = need(await mySurvey(user, id), 'Soʻrovnoma yopilgan yoki javob berib boʻlgansiz', 404);
  const v = s.questions.map((x, i) => { const a = answers?.[i]; if (x.k === 'text') return str(a, 2000); const [lo, hi] = { stars: [1, 5], nps: [0, 10], one: [0, (x.options?.length || 1) - 1] }[x.k]; if (!Number.isInteger(a) || a < lo || a > hi) throw new Err(`${i + 1}-savolga javob bering`); return a; });
  await q('insert into survey_answers(survey_id,user_id,answers) values($1,$2,$3) on conflict do nothing', [id, user.id, JSON.stringify(v)]);
}
export async function surveyResults(id) {
  const s = need(await one('select title,questions,anon from surveys where id=$1', [id]), 'Soʻrovnoma topilmadi', 404), rows = await q('select u.name,a.answers from survey_answers a join users u on u.id=a.user_id where a.survey_id=$1 order by a.created_at desc', [id]);
  return { title: s.title, anon: s.anon, n: rows.length, questions: s.questions.map((x, i) => {
    const a = rows.map(r => r.answers[i]), avg = a.length ? Math.round(a.reduce((p, r) => p + Number(r), 0) / a.length * 10) / 10 : 0;
    if (x.k === 'text') return { ...x, texts: rows.map(r => ({ name: s.anon ? null : r.name, t: r.answers[i] })).filter(r => r.t).slice(0, 200) };
    if (x.k === 'nps') return { ...x, nps: a.length ? Math.round((a.filter(n => n >= 9).length - a.filter(n => n <= 6).length) / a.length * 100) : 0, avg };
    const from = x.k === 'stars' ? 1 : 0, names = x.k === 'stars' ? ['1', '2', '3', '4', '5'] : x.options;
    return { ...x, ...(x.k === 'stars' ? { avg } : {}), counts: names.map((name, j) => ({ name, n: a.filter(n => n === j + from).length })) };
  }) };
}

/* ---------- Dars bahosi va tahlil ---------- */
export async function rate(user, id, { stars, note = '' }) {
  await lessonFor(user, id);
  await q('insert into ratings(user_id,lesson_id,stars,note) values($1,$2,$3,$4) on conflict(user_id,lesson_id) do update set stars=$3,note=$4,created_at=now()', [user.id, id, int(stars, 1, 5, '1 dan 5 gacha baho qoʻying'), str(note, 1000)]);
}
export async function analytics(course_id) {
  const c = need(await one('select id,title from courses where id=$1', [course_id]), 'Kurs topilmadi', 404);
  return { ...c, students: (await one('select count(*)::int n from enrollments where course_id=$1', [course_id])).n,
    lessons: await q(`select l.id,l.title,l.task<>'' task,(select count(*)::int from progress p where p.lesson_id=l.id) done,(select count(*)::int from submissions s where s.lesson_id=l.id) hw,(select count(*)::int from submissions s where s.lesson_id=l.id and s.status='ok') ok,(select round(avg(stars),1) from ratings r where r.lesson_id=l.id) stars
      from lessons l join modules m on m.id=l.module_id where m.course_id=$1 and l.published order by m.position,m.id,l.position,l.id`, [course_id]),
    notes: await q(`select u.name,l.title,r.stars,r.note,r.created_at from ratings r join users u on u.id=r.user_id join lessons l on l.id=r.lesson_id join modules m on m.id=l.module_id where m.course_id=$1 and r.note<>'' order by r.created_at desc limit 30`, [course_id]) };
}
export async function forStudent(user, course_id, enrollment_id) {
  if (!course_id) return {};
  const e = { id: enrollment_id, course_id }, xs = await q(`select x.id,x.title,x.module_id,coalesce((select bool_or(passed) from tries t where t.exam_id=x.id and t.user_id=$2),false) passed from exams x join modules m on m.id=x.module_id where m.course_id=$1 and x.published order by m.position,m.id,x.id`, [course_id, user.id]);
  return { exams: await Promise.all(xs.map(async x => ({ id: x.id, title: x.title, passed: x.passed, open: await isOpen(e, x.module_id) }))),
    surveys: await q('select s.id,s.title from surveys s where s.course_id=$1 and s.active and not exists(select 1 from survey_answers a where a.survey_id=s.id and a.user_id=$2) order by s.id', [course_id, user.id]) };
}
