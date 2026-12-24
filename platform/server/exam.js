// Imtihon, soʻrovnoma, dars bahosi va kurs tahlili.
import { q, one, tx } from './db.js';
import { Err, need, str } from './util.js';
import { audit, myEnrollments } from './core.js';
import { award, certificate, lessonFor, map } from './learn.js';
import { notify } from './bus.js';
import { clean, right, open, solve, mix, shuffled, pin } from './savol.js';

/* ---------- Imtihon ---------- */
const int = (v, a, b, m) => { v = Number(v); if (!Number.isInteger(v) || v < a || v > b) throw new Err(m); return v; };
const KEEP = ['highest', 'latest', 'first'], SHOW = ['none', 'given', 'all'];
/** mix: savol tartibi, shuf: variant tartibi, one: bittadan koʻrsatish, show: natijada nima koʻrinadi, wait: qayta topshirishgacha daqiqa, keep: qaysi urinish hisob. */
const rules = (o = {}) => ({ mix: o.mix !== false, shuf: !!o.shuf, one: !!o.one, show: SHOW.includes(o.show) ? o.show : 'given', wait: int(o.wait || 0, 0, 43200, 'Kutish 0 dan 43 200 daqiqagacha'), keep: KEEP.includes(o.keep) ? o.keep : 'highest' });

export const examList = course_id => q(`select x.id,x.module_id,x.title,x.questions,x.pass,x.minutes,x.attempts,x.published,x.opts,x.required,x.points,(select count(distinct user_id)::int from tries t where t.exam_id=x.id) taken from exams x join modules m on m.id=x.module_id where m.course_id=$1 order by x.id`, [course_id]);
export async function saveExam(actor, p) {
  const title = need(str(p.title, 200), 'Nomini yozing'); if (!Array.isArray(p.questions) || !p.questions.length || p.questions.length > 100) throw new Err('1 dan 100 gacha savol boʻlsin');
  const v = [title, JSON.stringify(p.questions.map(clean)), int(p.pass, 1, 100, 'Oʻtish bali 1 dan 100 gacha'), int(p.minutes, 0, 600, 'Vaqt 0 dan 600 daqiqagacha'), int(p.attempts, 0, 100, 'Urinishlar 0 dan 100 gacha'), !!p.published, JSON.stringify(rules(p.opts)), p.required !== false, int(p.points ?? 50, 0, 1000, 'Ball 0 dan 1 000 gacha')];
  return tx(async () => {
  if (!p.id) need(await one('select 1 from modules where id=$1', [p.module_id]), 'Modul topilmadi', 404);
  const r = p.id ? need(await one('update exams set title=$1,questions=$2,pass=$3,minutes=$4,attempts=$5,published=$6,opts=$7,required=$8,points=$9 where id=$10 returning id', [...v, p.id]), 'Imtihon topilmadi', 404)
    : await one('insert into exams(title,questions,pass,minutes,attempts,published,opts,required,points,module_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id', [...v, p.module_id]);
  await pin(actor, 'exam_id', r.id, JSON.parse(v[1]).flatMap(x => x.imgs || []));
  await audit(actor, 'imtihon', title); return r; });
}
/** Topshirilgan imtihon oʻchmaydi, yashiriladi. */
export async function deleteExam(actor, id) {
  const x = need(await one('select title from exams where id=$1', [id]), 'Imtihon topilmadi', 404), used = await one('select 1 from tries where exam_id=$1 limit 1', [id]);
  await q(used ? 'update exams set published=false where id=$1' : 'delete from exams where id=$1', [id]); await audit(actor, 'imtihon_ochirish', x.title); return { hidden: !!used };
}
export async function examResults(id) {
  const x = need(await one('select title,pass from exams where id=$1', [id]), 'Imtihon topilmadi', 404);
  return { ...x, rows: await q('select u.name,max(t.score) filter(where t.counted)::int score,bool_or(t.passed and t.counted) passed,count(*)::int tries,max(t.finished_at) at from tries t join users u on u.id=t.user_id where t.exam_id=$1 and t.finished_at is not null group by u.id order by score desc,u.name', [id]) };
}
/** Modulning hamma darsi ochiq boʻlsa, imtihoni ham ochiq. */
async function examFor(user, id) {
  const x = need(await one('select x.*,m.course_id from exams x join modules m on m.id=x.module_id where x.id=$1 and x.published', [id]), 'Imtihon topilmadi', 404);
  const e = need((await myEnrollments(user.id)).find(e => e.course_id === x.course_id), 'Bu kurs sizda yoʻq', 403);
  if (!await isOpen(e, x.module_id)) throw Object.assign(new Err('Bu imtihon yopiq', 402), { extra: { left: Math.max(0, e.price - e.paid) } });
  return x;
}
/** Ketma-ket kursda imtihon modul darslari koʻrilgach ochiladi. */
async function isOpen(e, module_id, m) { m ??= await map(e); return m.a.open > 0 && m.lessons.every((l, i) => l.module_id !== module_id || !m.why[i] && (!m.seq || m.done.has(l.id))); }
const best = (user, id) => one(`select count(*)::int used, coalesce(max(score) filter(where counted),0)::int best, coalesce(bool_or(passed and counted),false) passed, max(finished_at) last from tries where user_id=$1 and exam_id=$2 and finished_at is not null`, [user.id, id]);
/** Qaysi urinish hisob: eng yaxshisi, oxirgisi yoki birinchisi. */
const recount = (user_id, exam_id, keep) => q(`update tries t set counted=$3='highest' or t.id=(select id from tries where user_id=$1 and exam_id=$2 and finished_at is not null order by case when $3='latest' then -id else id end limit 1) where user_id=$1 and exam_id=$2`, [user_id, exam_id, keep]);
const again = (x, b) => { const w = x.opts.wait || 0, at = b.last ? +b.last + w * 6e4 : 0; return at > Date.now() ? new Date(at) : null; };
const over = (t, x, grace = 0) => x.minutes > 0 && Date.now() > +t.started_at + x.minutes * 6e4 + grace;
export async function examView(user, id) {
  const x = await examFor(user, id), t = await one('select started_at from tries where user_id=$1 and exam_id=$2 and finished_at is null', [user.id, id]);
  const b = await best(user, id);
  return { id, title: x.title, n: x.questions.length, pass: x.pass, minutes: x.minutes, attempts: x.attempts, keep: x.opts.keep || 'highest', points: x.points, going: !!t && !over(t, x), used: b.used, best: b.best, passed: b.passed, again: again(x, b) };
}
export async function startExam(user, id) {
  const x = await examFor(user, id);
  return tx(async () => {
    await q('select id from users where id=$1 for update', [user.id]);
    let t = await one('select * from tries where user_id=$1 and exam_id=$2 and finished_at is null', [user.id, id]);
    if (t && over(t, x)) { await q('update tries set finished_at=now(),score=0,passed=false where id=$1', [t.id]); await recount(user.id, id, x.opts.keep || 'highest'); t = null; }
    if (!t) {
      const b = await best(user, id); if (x.attempts && b.used >= x.attempts) throw new Err('Urinishlar tugadi'); if (again(x, b)) throw new Err('Qayta topshirish vaqti hali kelmadi');
      t = await one('insert into tries(exam_id,user_id,questions) values($1,$2,$3) returning *', [id, user.id, JSON.stringify((x.opts.mix === false ? x.questions : mix(x.questions)).map(z => x.opts.shuf ? shuffled(z) : z))]);
    }
    return { try: t.id, title: x.title, one: !!x.opts.one, left: x.minutes ? Math.max(0, Math.round((+t.started_at + x.minutes * 6e4 - Date.now()) / 1000)) : null, questions: t.questions.map(open) };
  });
}
export async function submitExam(user, try_id, answers) {
  if (!Array.isArray(answers)) throw new Err('Javoblar notoʻgʻri');
  const r = await tx(async () => {
    const t = need(await one('select t.*,x.pass,x.minutes,x.attempts,x.opts,x.points,m.course_id from tries t join exams x on x.id=t.exam_id join modules m on m.id=x.module_id where t.id=$1 and t.user_id=$2 for update of t', [try_id, user.id]), 'Urinish topilmadi', 404);
    if (t.finished_at) throw new Err('Bu urinish yakunlangan');
    const late = over(t, t, 3e4), ok = t.questions.map((z, i) => !late && right(z, answers[i])), score = Math.round(ok.filter(Boolean).length / ok.length * 100), passed = score >= t.pass;
    await q('update tries set finished_at=now(),answers=$2,score=$3,passed=$4 where id=$1', [t.id, JSON.stringify(answers.slice(0, ok.length)), score, passed]);
    await recount(user.id, t.exam_id, t.opts.keep || 'highest');
    const b = await best(user, t.exam_id), show = t.opts.show || 'given';
    return { score, passed, late, pass: t.pass, n: ok.length, right: ok.filter(Boolean).length, ok: show === 'none' ? null : ok, answers: show === 'all' ? t.questions.map(solve) : null, total: b.passed, award: t.points, again: again(t, b), more: !t.attempts || b.used < t.attempts, exam_id: t.exam_id, course_id: t.course_id };
  });
  const g = r.total ? await award(user.id, 'exam:' + r.exam_id, r.award) : [];
  return { ...r, points: g[0]?.amount || 0, certificate: r.total ? await certificate(user, r.course_id) : null };
}

/* ---------- Soʻrovnoma ---------- */
/** k: stars (1–5), nps (0–10), likert (qoʻshilish darajasi 1–5), scale (1 dan max gacha), one (bitta variant), many (bir nechta), text (ixtiyoriy matn) */
const LIK = ['Umuman qoʻshilmayman', 'Qoʻshilmayman', 'Bilmadim', 'Qoʻshilaman', 'Toʻliq qoʻshilaman'];
const ask = (x, i) => {
  const text = need(str(x?.q, 500), `${i + 1}-savol matnini yozing`); if (!['stars', 'nps', 'likert', 'scale', 'one', 'many', 'text'].includes(x.k)) throw new Err(`${i + 1}-savol turini tanlang`);
  if (x.k === 'scale') return { k: 'scale', q: text, max: int(x.max || 5, 2, 10, `${i + 1}-savol: shkala 2 dan 10 gacha`) };
  if (!['one', 'many'].includes(x.k)) return { k: x.k, q: text };
  const options = (x.options || []).map(o => str(o, 200)).filter(Boolean); if (options.length < 2) throw new Err(`${i + 1}-savolga kamida 2 variant yozing`); return { k: x.k, q: text, options: options.slice(0, 20) };
};
export const surveys = course_id => q('select s.id,s.title,s.questions,s.anon,s.active,s.required,(select count(*)::int from survey_answers a where a.survey_id=s.id) n from surveys s where s.course_id=$1 order by s.id desc', [course_id]);
export async function saveSurvey(actor, { id, course_id, title, questions, anon = false, active = true, required }) {
  title = need(str(title, 200), 'Nomini yozing'); if (!Array.isArray(questions) || !questions.length || questions.length > 30) throw new Err('1 dan 30 gacha savol boʻlsin');
  const qs = JSON.stringify(questions.map(ask));
  if (id) {
    const s = need(await one('select questions,(select count(*)::int from survey_answers where survey_id=$1) n from surveys where id=$1', [id]), 'Soʻrovnoma topilmadi', 404);
    if (s.n && JSON.stringify(s.questions.map(ask)) !== qs) throw new Err('Javob kelgan, savollar endi oʻzgarmaydi');
    await q('update surveys set title=$2,questions=$3,anon=anon or $4,active=$5,required=coalesce($6,required) where id=$1', [id, title, qs, !!anon, !!active, required ?? null]);
  } else {
    need(await one('select 1 from courses where id=$1', [course_id]), 'Kurs topilmadi', 404);
    id = (await one('insert into surveys(course_id,title,questions,anon,active,required) values($1,$2,$3,$4,$5,$6) returning id', [course_id, title, qs, !!anon, !!active, !!required])).id;
    if (active) await notify((await q('select user_id from enrollments where course_id=$1', [course_id])).map(r => r.user_id), { kind: 'survey', title: `Soʻrovnoma: ${title}`, link: 'darslar/sorov-' + id, key: 'survey' + id });
  }
  await audit(actor, 'sorovnoma', title); return { id };
}
export async function deleteSurvey(actor, id) { const s = need(await one('delete from surveys where id=$1 returning title', [id]), 'Soʻrovnoma topilmadi', 404); await audit(actor, 'sorovnoma_ochirish', s.title); }
const mySurvey = (user, id) => one('select s.* from surveys s join enrollments e on e.course_id=s.course_id and e.user_id=$1 where s.id=$2 and s.active and not exists(select 1 from survey_answers a where a.survey_id=s.id and a.user_id=$1)', [user.id, id]);
export async function surveyView(user, id) { const s = need(await mySurvey(user, id), 'Soʻrovnoma yopilgan yoki javob berib boʻlgansiz', 404); return { id, title: s.title, anon: s.anon, questions: s.questions }; }
export async function answerSurvey(user, id, answers) {
  const s = need(await mySurvey(user, id), 'Soʻrovnoma yopilgan yoki javob berib boʻlgansiz', 404);
  const v = s.questions.map((x, i) => { const a = answers?.[i]; if (x.k === 'text') return str(a, 2000); if (x.k === 'many') { const v = [...new Set([a].flat())].filter(n => Number.isInteger(n) && x.options[n]); if (!v.length) throw new Err(`${i + 1}-savolga javob bering`); return v; } const [lo, hi] = { stars: [1, 5], likert: [1, 5], scale: [1, x.max], nps: [0, 10], one: [0, (x.options?.length || 1) - 1] }[x.k]; if (!Number.isInteger(a) || a < lo || a > hi) throw new Err(`${i + 1}-savolga javob bering`); return a; });
  await q('insert into survey_answers(survey_id,user_id,answers) values($1,$2,$3) on conflict do nothing', [id, user.id, JSON.stringify(v)]);
}
export async function surveyResults(id) {
  const s = need(await one('select title,questions,anon from surveys where id=$1', [id]), 'Soʻrovnoma topilmadi', 404), rows = await q('select u.name,a.answers from survey_answers a join users u on u.id=a.user_id where a.survey_id=$1 order by a.created_at desc', [id]);
  return { title: s.title, anon: s.anon, n: rows.length, questions: s.questions.map((x, i) => {
    const a = rows.map(r => r.answers[i]), avg = a.length ? Math.round(a.reduce((p, r) => p + Number(r), 0) / a.length * 10) / 10 : 0;
    if (x.k === 'text') return { ...x, texts: rows.map(r => ({ name: s.anon ? null : r.name, t: r.answers[i] })).filter(r => r.t).slice(0, 200) };
    if (x.k === 'nps') return { ...x, nps: a.length ? Math.round((a.filter(n => n >= 9).length - a.filter(n => n <= 6).length) / a.length * 100) : 0, avg };
    const num = ['stars', 'likert', 'scale'].includes(x.k), from = num ? 1 : 0, names = x.k === 'likert' ? LIK : num ? Array.from({ length: x.max || 5 }, (_, j) => String(j + 1)) : x.options;
    return { ...x, ...(num ? { avg } : {}), counts: names.map((name, j) => ({ name, n: a.filter(n => [n].flat().includes(j + from)).length })) };
  }) };
}

/* ---------- Dars bahosi va tahlil ---------- */
export async function rate(user, id, { stars, note = '' }) {
  await lessonFor(user, id);
  await q('insert into ratings(user_id,lesson_id,stars,note) values($1,$2,$3,$4) on conflict(user_id,lesson_id) do update set stars=$3,note=$4,created_at=now()', [user.id, id, int(stars, 1, 5, '1 dan 5 gacha baho qoʻying'), str(note, 1000)]);
}
/** Oʻquvchining dars haqidagi fikriga javob. */
export async function replyNote(actor, { user_id, lesson_id, reply }) {
  reply = need(str(reply, 1000), 'Javob yozing'); const r = need(await one('update ratings r set reply=$3 from lessons l where l.id=r.lesson_id and r.user_id=$1 and r.lesson_id=$2 returning l.title', [user_id, lesson_id, reply]), 'Fikr topilmadi', 404);
  await notify(user_id, { kind: 'answer', title: `Fikringizga javob: ${r.title}`, body: reply, link: 'darslar/' + lesson_id }); await audit(actor, 'fikr_javob', r.title);
}
export async function analytics(course_id) {
  const c = need(await one('select id,title from courses where id=$1', [course_id]), 'Kurs topilmadi', 404);
  return { ...c, students: (await one('select count(*)::int n from enrollments where course_id=$1', [course_id])).n,
    lessons: await q(`select l.id,l.title,l.task<>'' task,(select count(*)::int from progress p where p.lesson_id=l.id) done,(select count(*)::int from submissions s where s.lesson_id=l.id) hw,(select count(*)::int from submissions s where s.lesson_id=l.id and s.status='ok') ok,(select round(avg(stars),1) from ratings r where r.lesson_id=l.id) stars
      from lessons l join modules m on m.id=l.module_id where m.course_id=$1 and l.published order by m.position,m.id,l.position,l.id`, [course_id]),
    notes: await q(`select r.user_id,r.lesson_id,u.name,l.title,r.stars,r.note,r.reply,r.created_at from ratings r join users u on u.id=r.user_id join lessons l on l.id=r.lesson_id join modules m on m.id=l.module_id where m.course_id=$1 and r.note<>'' order by r.created_at desc limit 30`, [course_id]),
    // Kurator yuklamasi: navbati, 30 kunda tekshirgani va oʻrtacha kutish vaqti
    curators: await q(`select u.name,(select count(*)::int from groups g join enrollments e on e.group_id=g.id where g.curator_id=u.id and g.course_id=$1) students,
      (select count(*)::int from submissions s join lessons l on l.id=s.lesson_id join modules m on m.id=l.module_id join enrollments e on e.user_id=s.user_id and e.course_id=m.course_id join groups g on g.id=e.group_id where g.curator_id=u.id and m.course_id=$1 and s.status='wait') waiting,
      (select count(*)::int from submissions s join lessons l on l.id=s.lesson_id join modules m on m.id=l.module_id where s.reviewed_by=u.id and m.course_id=$1 and s.reviewed_at>now()-interval '30 days') checked,
      (select round(extract(epoch from avg(s.reviewed_at-s.created_at))/3600)::int from submissions s join lessons l on l.id=s.lesson_id join modules m on m.id=l.module_id where s.reviewed_by=u.id and m.course_id=$1 and s.reviewed_at>now()-interval '30 days') hours
      from users u where u.role='curator' and u.active order by waiting desc,u.name`, [course_id]),
    rank: await q(`select u.name,g.title grp,coalesce(sum(p.amount),0)::int xp from enrollments e join users u on u.id=e.user_id left join groups g on g.id=e.group_id left join points p on p.user_id=u.id and (split_part(p.key,':',1) in ('lesson','quiz','hw','practice') and split_part(p.key,':',2)::int in (select l.id from lessons l join modules m on m.id=l.module_id where m.course_id=$1)
      or split_part(p.key,':',1)='exam' and split_part(p.key,':',2)::int in (select x.id from exams x join modules m on m.id=x.module_id where m.course_id=$1)) where e.course_id=$1 group by u.id,g.title order by xp desc,u.name limit 100`, [course_id]) };
}
export async function forStudent(user, course_id, enrollment_id) {
  if (!course_id) return {};
  const e = await one('select id,course_id,user_id,override from enrollments where id=$1', [enrollment_id]), m = await map(e), xs = await q(`select x.id,x.title,x.module_id,coalesce((select bool_or(passed and counted) from tries t where t.exam_id=x.id and t.user_id=$2),false) passed from exams x join modules m on m.id=x.module_id where m.course_id=$1 and x.published order by m.position,m.id,x.id`, [course_id, user.id]);
  return { exams: await Promise.all(xs.map(async x => ({ id: x.id, title: x.title, passed: x.passed, open: await isOpen(e, x.module_id, m) }))),
    surveys: await q('select s.id,s.title,s.required from surveys s where s.course_id=$1 and s.active and not exists(select 1 from survey_answers a where a.survey_id=s.id and a.user_id=$2) order by s.required desc,s.id', [course_id, user.id]) };
}

/* ---------- AI qoralama ---------- */
export async function draft({ module_id, lesson_id, n = 10 }) {
  int(n, 3, 30, '3 dan 30 gacha savol'); const ai = await import('./ai.js');
  const ls = await q('select title,notes from lessons where (module_id=$1 or id=$2) and notes<>$3 order by position,id', [module_id ?? null, lesson_id ?? null, '']); if (!ls.length) throw new Err('Avval dars konspektini yozing: AI shunga tayanadi');
  const m = await one('select title from modules where id=$1 union all select title from lessons where id=$2 limit 1', [module_id ?? null, lesson_id ?? null]);
  const r = await ai.draftTest({ title: m.title, lessons: ls, n }), out = [];
  for (const x of r.questions) try { out.push(clean({ k: x.k, q: x.q, options: x.options, answer: x.k === 'text' ? x.accept : x.k === 'gap' ? x.accept.map(a => [a]) : x.correct }, 0)); } catch { /* yaroqsiz savol tashlanadi */ }
  if (!out.length) throw new Err('AI savol tuza olmadi. Qayta urining.', 503); return { questions: out.slice(0, n) };
}
/** Kurs, modullar va darslar bir yoʻla yaratiladi. Hammasi qoralama. */
export async function outline(actor, { title, about = '', modules }) {
  title = need(str(title, 200), 'Nomini yozing'); if (!Array.isArray(modules) || !modules.length || modules.length > 20 || modules.flatMap(m => m.lessons || []).length > 100) throw new Err('20 tagacha modul va 100 tagacha dars boʻlsin');
  return tx(async () => {
    const c = await one('insert into courses(title,price,published,about) values($1,1000000,false,$2) returning id', [title, str(about, 4000)]);
    for (const [i, m] of modules.entries()) {
      const mo = await one('insert into modules(course_id,title,position) values($1,$2,$3) returning id', [c.id, need(str(m.title, 200), 'Modul nomini yozing'), i]);
      for (const [j, l] of (m.lessons || []).entries()) { const x = typeof l === 'string' ? { title: l } : l; await q('insert into lessons(module_id,position,title,minutes,notes,task) values($1,$2,$3,$4,$5,$6)', [mo.id, j, need(str(x.title, 200), 'Dars nomini yozing'), Math.min(600, Math.max(0, x.minutes | 0)), str(x.notes, 50000), str(x.task, 10000)]); }
    }
    await audit(actor, 'kurs', title + ' (qoralama)'); return c;
  });
}
export async function draftCourse(actor, { topic, who, n = 12 }) { int(n, 3, 40, '3 dan 40 gacha dars'); return outline(actor, await (await import('./ai.js')).draftCourse({ topic: need(str(topic, 500), 'Kurs mavzusini yozing'), who: str(who, 300), n })); }
