import path from 'node:path';
import fsp from 'node:fs/promises';
import { UPLOADS, mine, ofLesson, ofSubmission } from './files.js';
import { q, one, tx } from './db.js';
import { Err, need, hash, token, str, phone } from './util.js';
import { courseLessons, enrollmentAccess, myEnrollments, setting, audit } from './core.js';
import * as ai from './ai.js';
import { notify, staff } from './bus.js';
import { config, http } from './integrations.js';

export { UPLOADS };
export const award = (u, key, amount) => q('insert into points(user_id,key,amount) values($1,$2,$3) on conflict do nothing returning amount', [u, key, amount]);

/** YouTube, Vimeo yoki Kinescope havolasi → pleyer manzili. */
export function embedUrl(v) {
  let u; try { u = new URL(v); } catch { throw new Err('Video havolasi notoʻgʻri'); }
  const h = u.hostname.replace(/^(www|m)\./, ''), last = u.pathname.split('/').filter(Boolean).at(-1) || '';
  const yt = h === 'youtu.be' ? last : /^youtube(-nocookie)?\.com$/.test(h) ? u.searchParams.get('v') || last : '';
  if (/^[\w-]{11}$/.test(yt)) return `https://www.youtube-nocookie.com/embed/${yt}?rel=0`;
  if (/^(player\.)?vimeo\.com$/.test(h) && /^\d+$/.test(last)) return `https://player.vimeo.com/video/${last}`;
  if (h === 'kinescope.io' && /^[\w-]{8,}$/.test(last)) return `https://kinescope.io/embed/${last}`;
  throw new Err('YouTube, Vimeo yoki Kinescope havolasini qoʻying');
}
export async function home(user, enrollment_id) {
  const all = await myEnrollments(user.id);
  const e = all.find(x => x.id === enrollment_id) || all[0];
  if (!e) return { courses: [] };
  const lessons = await courseLessons(e.course_id), a = await enrollmentAccess(e.id);
  const done = new Set((await q('select lesson_id from progress where user_id=$1', [user.id])).map(r => r.lesson_id));
  const mods = [];
  lessons.forEach((l, i) => { (mods[l.module] ??= { title: l.module_title, lessons: [] }).lessons.push({ id: l.id, n: i + 1, title: l.title, minutes: l.minutes, done: done.has(l.id), open: i < a.open }); });
  const flat = mods.flatMap(m => m.lessons);
  return { courses: all.map(x => ({ id: x.id, title: x.course })), id: e.id, course_id: e.course_id, title: e.course, about: (await one('select about from courses where id=$1', [e.course_id])).about, left: Math.max(0, e.price - e.paid), access: a, modules: mods, next: flat.find(l => !l.done) || null, certificate: (await one('select code from certificates where user_id=$1 and course_id=$2', [user.id, e.course_id]))?.code || null, done: flat.filter(l => l.done).length, total: flat.length, pay: { payme: !!(await config('payme')), click: !!(await config('click')), uzum: !!(await config('uzum')) } };
}
/** Dars faqat toʻlovi yetgan oʻquvchiga ochiladi. Hamma dars yoʻllari shu yerdan oʻtadi. */
export async function lessonFor(user, id) {
  const l = need(await one('select l.*, m.course_id from lessons l join modules m on m.id=l.module_id where l.id=$1 and l.published', [id]), 'Dars topilmadi', 404);
  const e = need((await myEnrollments(user.id)).find(x => x.course_id === l.course_id), 'Bu kurs sizda yoʻq', 403);
  const all = await courseLessons(l.course_id), i = all.findIndex(x => x.id === id), a = await enrollmentAccess(e.id);
  if (i >= a.open) throw Object.assign(new Err('Bu dars yopiq', 402), { extra: { enrollment_id: e.id, left: Math.max(0, e.price - e.paid) } });
  const module = { title: all[i].module_title, lessons: all.map((x, j) => ({ id: x.id, n: j + 1, title: x.title, open: j < a.open, module: x.module })).filter(x => x.module === all[i].module) };
  return { ...l, module, n: i + 1, next: i + 1 < a.open ? all[i + 1].id : null, enrollment_id: e.id };
}
export async function lessonView(user, id) {
  const l = await lessonFor(user, id), seen = new Set((await q('select lesson_id from progress where user_id=$1', [user.id])).map(r => r.lesson_id));
  l.module.lessons.forEach(x => { x.done = seen.has(x.id); });
  return { id: l.id, n: l.n, title: l.title, minutes: l.minutes, notes: l.notes, module: l.module, task: !!l.task, video: l.video?.provider || null, next: l.next,
    quiz: l.quiz ? { q: l.quiz.q, options: l.quiz.options } : null, done: !!await one('select 1 from progress where user_id=$1 and lesson_id=$2', [user.id, id]),
    files: await ofLesson(id), stars: (await one('select stars from ratings where user_id=$1 and lesson_id=$2', [user.id, id]))?.stars || 0,
    ai: await ai.aiOn(), wm: (await setting('protect')).wm ? `${user.name}, +${user.phone}` : null };
}
export async function play(user, id) {
  const l = await lessonFor(user, id), v = need(l.video, 'Video hali yuklanmagan', 404), p = await setting('protect'), t = token();
  await tx(async () => {
    await q('delete from play_sessions where expires_at<now()');
    if (p.one) await q('update play_sessions set active=false where user_id=$1 and session_hash<>$2', [user.id, user.session_hash]);
    await q(`insert into play_sessions(token_hash,user_id,lesson_id,session_hash,expires_at) values($1,$2,$3,$4,now()+interval '4 hours')`, [hash(t), user.id, id, user.session_hash]);
  });
  if (v.provider === 'file') return { token: t, src: '/video/' + t };
  if (v.provider === 'embed') return { token: t, frame: v.url };
  const c = need(await config('drm'), 'Video xizmati uzilgan', 503);
  const annotate = p.wm ? JSON.stringify([{ type: 'rtext', text: `${user.name} +${user.phone}`, alpha: '0.35', color: '0xFFFFFF', size: '15', interval: '5000' }]) : undefined;
  const d = await http(`${process.env.VDO_API || 'https://dev.vdocipher.com'}/api/videos/${encodeURIComponent(v.id)}/otp`, { json: { ttl: 300, ...(annotate ? { annotate } : {}) }, headers: { authorization: 'Apisecret ' + c.secret } });
  return { token: t, frame: 'https://player.vdocipher.com/v2/?' + new URLSearchParams({ otp: d.otp, playbackInfo: d.playbackInfo }) };
}
export async function ping(user, t) {
  return { ok: !!await one('select 1 from play_sessions where token_hash=$1 and user_id=$2 and active and expires_at>now()', [hash(t), user.id]) };
}
export async function stream(req, res) {
  const s = await one('select l.video from play_sessions p join lessons l on l.id=p.lesson_id where p.token_hash=$1 and p.user_id=$2 and p.session_hash=$3 and p.active and p.expires_at>now()', [hash(req.params.token), req.user.id, req.user.session_hash]);
  if (s?.video?.provider !== 'file') return res.sendStatus(403);
  res.set({ 'cache-control': 'private, no-store', 'content-disposition': 'inline', 'content-type': 'video/mp4' });
  res.sendFile(s.video.id, { root: UPLOADS, dotfiles: 'deny' }, e => { if (e && !res.headersSent) res.sendStatus(e.status || 500); });
}
export async function finish(user, id) {
  const l = await lessonFor(user, id);
  await q('insert into progress(user_id,lesson_id) values($1,$2) on conflict do nothing', [user.id, id]);
  const g = await award(user.id, 'lesson:' + id, 20);
  return { points: g[0]?.amount || 0, next: l.next, certificate: await certificate(user, l.course_id) };
}
export async function quiz(user, id, choice) {
  const l = await lessonFor(user, id), z = need(l.quiz, 'Savol yoʻq', 404), ok = choice === z.answer;
  // Birinchi javob hisoblanadi
  const first = await q('insert into points(user_id,key,amount) values($1,$2,$3) on conflict do nothing returning amount', [user.id, 'quiz:' + id, ok ? 10 : 0]);
  return { ok, answer: z.answer, points: first[0]?.amount || 0 };
}
/** Muddat dars koʻrilgan kundan sanaladi: guruh qachon boshlangani ahamiyatsiz. */
const DUE = `case when l.task_days>0 then p.done_at+l.task_days*interval '1 day' end`;
const homeworkRows = u => q(`select l.id lesson_id,l.title,l.task,s.status,s.answer,s.feedback,s.ai_feedback,s.score,${DUE} due_at from enrollments e join modules m on m.course_id=e.course_id join lessons l on l.module_id=m.id left join submissions s on s.lesson_id=l.id and s.user_id=$1 left join progress p on p.lesson_id=l.id and p.user_id=$1
  where e.user_id=$1 and l.published and l.task<>'' and (s.id is not null or p.user_id is not null) order by (coalesce(s.status,'new') in ('new','fix')) desc, m.position,l.position`, [u]);
export const homework = user => homeworkRows(user.id);
export async function homeworkFor(user, id) {
  const l = await lessonFor(user, id); need(l.task, 'Bu darsda vazifa yoʻq', 404);
  const { sid, ...s } = await one('select id sid,status,answer,feedback,ai_feedback,score from submissions where user_id=$1 and lesson_id=$2', [user.id, id]) || {};
  const due = await one(`select ${DUE} due_at from lessons l join progress p on p.lesson_id=l.id and p.user_id=$1 where l.id=$2`, [user.id, id]);
  return { lesson_id: id, title: l.title, task: l.task, due_at: due?.due_at || null, status: 'new', ...s, files: sid ? await ofSubmission(sid) : [] };
}
export async function submit(user, id, answer, file_ids = []) {
  const l = await lessonFor(user, id); need(l.task, 'Bu darsda vazifa yoʻq', 404);
  answer = str(answer, 20000); file_ids = Array.isArray(file_ids) ? [...new Set(file_ids)].slice(0, 5) : [];
  if (!answer && !file_ids.length) throw new Err('Javob yozing yoki fayl qoʻshing');
  const keep = []; for (const f of file_ids) keep.push((await one('select f.id from files f join submissions s on s.id=f.submission_id where f.id::text=$1 and s.user_id=$2 and s.lesson_id=$3', [String(f), user.id, id]) || await mine(user, String(f))).id);
  const s = await tx(async () => { const s = await one(`insert into submissions(lesson_id,user_id,answer) values($1,$2,$3) on conflict(user_id,lesson_id) do update set answer=$3,status='wait',ai_score=null,ai_feedback=null,feedback=null,score=null,created_at=now() where submissions.status='fix' returning id`, [id, user.id, answer]);
    need(s, 'Bu vazifa allaqachon topshirilgan');
    await q('update files set submission_id=null where submission_id=$1 and not id=any($2::uuid[])', [s.id, keep]); if (keep.length) await q('update files set submission_id=$1 where id=any($2::uuid[])', [s.id, keep]);
    return s; });
  const g = await award(user.id, 'hw:' + id, 50);
  await notify(await staff('curator'), { kind: 'review', title: `Yangi vazifa: ${user.name}`, body: l.title, link: 'tekshiruv/' + s.id });
  if (answer && await ai.aiOn()) ai.review({ lesson: l, answer }).then(r => q(`update submissions set ai_score=$2, ai_feedback=$3 where id=$1 and answer=$4`, [s.id, Math.min(100, Math.max(0, r.score)), r.feedback, answer])).catch(e => console.error('review', e.message));
  return { points: g[0]?.amount || 0 };
}
export async function ranking(user) {
  const rows = await q(`select u.id,u.name,coalesce(sum(p.amount),0)::int xp from users u left join points p on p.user_id=u.id where u.active and u.role='student' and exists(select 1 from enrollments a join enrollments b on a.course_id=b.course_id where a.user_id=u.id and b.user_id=$1) group by u.id order by xp desc,u.id`, [user.id]);
  const i = rows.findIndex(r => r.id === user.id);
  const top = rows.slice(0, 10).map((r, j) => ({ ...r, n: j + 1 })); if (i >= 10) top.push({ ...rows[i], n: i + 1 });
  const week = (await q(`select coalesce(sum(p.amount),0)::int n from generate_series(0,6) g left join points p on p.user_id=$1 and (p.created_at at time zone 'Asia/Tashkent')::date=date_trunc('week',now() at time zone 'Asia/Tashkent')::date+g group by g order by g`, [user.id])).map(r => r.n);
  const d = (await one('select count(*)::int n from progress where user_id=$1', [user.id])).n;
  const total = (await one('select count(*)::int n from enrollments e join modules m on m.course_id=e.course_id join lessons l on l.module_id=m.id where e.user_id=$1 and l.published', [user.id])).n;
  const days = (await q(`select distinct (created_at at time zone 'Asia/Tashkent')::date::text d from points where user_id=$1 order by 1`, [user.id])).map(r => Date.parse(r.d) / 864e5);
  let best = 0, run = 0; days.forEach((x, j) => { run = x - days[j - 1] === 1 ? run + 1 : 1; best = Math.max(best, run); });
  return { place: i + 1, top: top.map(r => ({ n: r.n, name: r.id === user.id ? 'Siz' : r.name, xp: r.xp, me: r.id === user.id })), week, badges: [['Birinchi qadam', d >= 1], ['3 kun ketma-ket', best >= 3, `${Math.min(best, 3)} / 3`], ['10 ta dars', d >= 10, `${Math.min(d, 10)} / 10`], ['Kurs tugadi', total > 0 && d >= total, `${d} / ${total}`]] };
}
export async function tutor(user, id, question) {
  const l = await lessonFor(user, id); question = need(str(question, 2000), 'Savol yozing');
  const n = (await one(`select count(*)::int n from tutor_messages where user_id=$1 and role='user' and created_at>now()-interval '1 day'`, [user.id])).n;
  if (n >= 40) throw new Err('Bugungi savollar tugadi. Kuratorga yozing.', 429);
  const history = (await q('select role,body from tutor_messages where user_id=$1 and lesson_id=$2 order by id desc limit 20', [user.id, id])).reverse();
  const r = await ai.tutor({ lesson: l, opts: await setting('tutor'), history, question });
  await tx(async () => { for (const [ro, b] of [['user', question], ['assistant', r.answer]]) await q('insert into tutor_messages(user_id,lesson_id,role,body) values($1,$2,$3,$4)', [user.id, id, ro, b]); });
  return r;
}
export async function tutorHistory(user, id) {
  await lessonFor(user, id);
  const m = (await q('select role,body,created_at from tutor_messages where user_id=$1 and lesson_id=$2 order by id desc limit 50', [user.id, id])).reverse();
  const qs = await q('select body,answer,created_at,answered_at from questions where user_id=$1 and lesson_id=$2 order by id', [user.id, id]);
  return [...m.map(x => ({ me: x.role === 'user', body: x.body, at: x.created_at })), ...qs.flatMap(x => [{ me: true, body: 'Kuratorga: ' + x.body, at: x.created_at }, ...(x.answer ? [{ body: 'Kurator: ' + x.answer, at: x.answered_at }] : [])])].sort((a, b) => a.at - b.at);
}
export async function askCurator(user, id, body) { await lessonFor(user, id); const r = await one('insert into questions(user_id,lesson_id,body) values($1,$2,$3) returning id', [user.id, id, need(str(body, 2000), 'Savol yozing')]); await notify(await staff('curator'), { kind: 'question', title: `Savol: ${user.name}`, body: str(body), link: 'savollar/' + r.id }); }

/* ---------- Kurator ---------- */
export const reviews = () => q(`select s.id,u.name,l.title from submissions s join users u on u.id=s.user_id join lessons l on l.id=s.lesson_id where s.status='wait' order by s.created_at`);
export const reviewOne = async id => { const r = need(await one(`select s.id,u.name,l.title,l.task,s.answer,s.ai_score,s.ai_feedback,coalesce(s.created_at>${DUE},false) late from submissions s join users u on u.id=s.user_id join lessons l on l.id=s.lesson_id left join progress p on p.user_id=s.user_id and p.lesson_id=s.lesson_id where s.id=$1 and s.status='wait'`, [id]), 'Allaqachon tekshirilgan', 404); return { ...r, files: await ofSubmission(id) }; };
export async function grade(actor, id, { status, feedback, score = null }) {
  if (!['ok', 'fix'].includes(status)) throw new Err('Holat notoʻgʻri');
  if (status === 'fix') need(str(feedback), 'Nimani tuzatish kerakligini yozing');
  if (score !== null && (!Number.isInteger(score) || score < 0 || score > 100)) throw new Err('Baho 0 dan 100 gacha');
  const s = need(await one(`update submissions set status=$2,feedback=$3,reviewed_by=$4,score=$5 where id=$1 and status='wait' returning user_id,lesson_id`, [id, status, str(feedback), actor.id, score]), 'Allaqachon tekshirilgan', 404);
  const t = await one('select l.title,u.name from lessons l, users u where l.id=$1 and u.id=$2', [s.lesson_id, s.user_id]);
  await audit(actor, 'vazifa', `${t.name}, «${t.title}»: ${status === 'ok' ? 'qabul qilindi' : 'qaytarildi'}`);
  await notify(s.user_id, { kind: 'grade', title: status === 'ok' ? `«${t.title}» qabul qilindi` : `«${t.title}» qaytarildi`, body: [score !== null && `Baho: ${score}`, str(feedback)].filter(Boolean).join('. '), link: 'vazifalar/' + s.lesson_id });
}
export const questions = () => q(`select x.id,x.body,x.created_at,u.name,l.title from questions x join users u on u.id=x.user_id left join lessons l on l.id=x.lesson_id where x.answer is null order by x.id`);
export async function answer(actor, id, body) {
  const x = need(await one('update questions set answer=$2,answered_by=$3,answered_at=now() where id=$1 and answer is null returning user_id,lesson_id', [id, need(str(body), 'Javob yozing'), actor.id]), 'Allaqachon javob berilgan', 404);
  await notify(x.user_id, { kind: 'answer', title: 'Kurator javob berdi', body: str(body), link: x.lesson_id ? 'darslar/' + x.lesson_id : 'darslar' });
}
export async function remind(user_id) {
  const u = need(await one('select telegram_id,tg_on from users where id=$1', [user_id]), 'Topilmadi', 404);
  await notify(user_id, { kind: 'remind', title: 'Darslaringiz sizni kutyapti', body: 'Bugun bittasini koʻring.', link: 'darslar' });
  return { telegram: !!u.telegram_id && u.tg_on };
}
/** Hamma dars koʻrilib, hamma imtihon topshirilsa, sertifikat bir marta beriladi. */
export async function certificate(user, course_id) {
  const left = await one(`select 1 from lessons l join modules m on m.id=l.module_id where m.course_id=$1 and l.published and not exists(select 1 from progress p where p.user_id=$2 and p.lesson_id=l.id) union all select 1 from exams x join modules m on m.id=x.module_id where m.course_id=$1 and x.published and not exists(select 1 from tries t where t.exam_id=x.id and t.user_id=$2 and t.passed) limit 1`, [course_id, user.id]);
  if (left) return null;
  const code = token(9).replace(/[-_]/g, 'x').slice(0, 10).toUpperCase();
  await q('insert into certificates(code,user_id,course_id,name) values($1,$2,$3,$4) on conflict do nothing', [code, user.id, course_id, user.name]);
  return (await one('select code from certificates where user_id=$1 and course_id=$2', [user.id, course_id])).code;
}
export const certificateView = code => one('select x.code,x.name,x.issued_at,c.title course from certificates x join courses c on c.id=x.course_id where x.code=$1', [String(code).toUpperCase()]);

/* ---------- Kurs tahriri ---------- */
export async function editor(course_id) {
  const cs = await q('select id,title,price,published,about from courses order by id'), c = cs.find(x => x.id === course_id) || cs[0];
  if (!c) return { courses: [], modules: [] };
  const mods = await q('select id,title from modules where course_id=$1 order by position,id', [c.id]);
  const ls = await q(`select l.id,l.module_id,l.title,l.minutes,l.notes,l.task,l.quiz,l.video,l.published,l.task_days,(select coalesce(json_agg(json_build_object('id',f.id,'name',f.name,'size',f.size) order by f.created_at),'[]') from files f where f.lesson_id=l.id) files from lessons l join modules m on m.id=l.module_id where m.course_id=$1 order by l.position,l.id`, [c.id]);
  return { courses: cs, id: c.id, title: c.title, price: c.price, modules: mods.map(m => ({ ...m, lessons: ls.filter(l => l.module_id === m.id) })) };
}
export async function saveCourse(actor, { id, title, price, published = true, about }) {
  title = need(str(title, 200), 'Nomini yozing'); if (!Number.isInteger(price) || price < 1000) throw new Err('Narxni kiriting');
  const r = id ? await one('update courses set title=$2,price=$3,published=$4 where id=$1 returning id', [id, title, price, !!published]) : await one('insert into courses(title,price) values($1,$2) returning id', [title, price]);
  if (r && about !== undefined) await q('update courses set about=$2 where id=$1', [r.id, str(about, 4000)]);
  await audit(actor, 'kurs', title); return need(r, 'Kurs topilmadi', 404);
}
export async function saveModule(actor, { id, course_id, title }) {
  title = need(str(title, 200), 'Nomini yozing');
  if (id) return need(await one('update modules set title=$2 where id=$1 returning id', [id, title]), 'Modul topilmadi', 404);
  need(await one('select 1 from courses where id=$1', [course_id]), 'Kurs topilmadi', 404);
  return one('insert into modules(course_id,title,position) values($1,$2,(select coalesce(max(position),0)+1 from modules where course_id=$1)) returning id', [course_id, title]);
}
export async function saveLesson(actor, p) {
  const title = need(str(p.title, 200), 'Nomini yozing'); let quiz = null;
  if (p.quiz?.q) {
    const options = (p.quiz.options || []).map(o => str(o, 300)).filter(Boolean);
    if (options.length < 2 || !Number.isInteger(p.quiz.answer) || !options[p.quiz.answer]) throw new Err('Savolga kamida 2 variant va toʻgʻri javob kerak');
    quiz = { q: str(p.quiz.q, 500), options, answer: p.quiz.answer };
  }
  const days = Number(p.task_days) || 0; if (!Number.isInteger(days) || days < 0 || days > 365) throw new Err('Vazifa muddati 0 dan 365 kungacha');
  const embed = p.embed ? { provider: 'embed', url: embedUrl(p.embed) } : null;
  const min = Number(p.minutes) || 0; if (!Number.isInteger(min) || min < 0 || min > 600) throw new Err('Daqiqani kiriting');
  const v = [title, min, str(p.notes, 50000), str(p.task, 10000), quiz && JSON.stringify(quiz), !!p.published];
  let r;
  if (p.id) r = need(await one('update lessons set title=$1,minutes=$2,notes=$3,task=$4,quiz=$5,published=$6 where id=$7 returning id', [...v, p.id]), 'Dars topilmadi', 404);
  else { need(await one('select 1 from modules where id=$1', [p.module_id]), 'Modul topilmadi', 404); r = await one('insert into lessons(title,minutes,notes,task,quiz,published,module_id,position) values($1,$2,$3,$4,$5,$6,$7,(select coalesce(max(position),0)+1 from lessons where module_id=$7)) returning id', [...v, p.module_id]); }
  if (p.task_days !== undefined) await q('update lessons set task_days=$2 where id=$1', [r.id, days]);
  if (embed) await q('update lessons set video=$2 where id=$1', [r.id, embed]);
  if (p.embed === '') await q(`update lessons set video=null where id=$1 and video->>'provider'='embed'`, [r.id]);
  if (p.drm_id) await q('update lessons set video=$2 where id=$1', [r.id, { provider: 'drm', id: need(/^[\w-]{8,64}$/.test(p.drm_id) && p.drm_id, 'VdoCipher ID notoʻgʻri') }]);
  await audit(actor, 'dars', title); return r;
}
/** Oʻquvchi koʻrgan dars oʻchmaydi, yashiriladi: natijalar yoʻqolmasin. */
export async function deleteLesson(actor, id) {
  const l = need(await one('select title from lessons where id=$1', [id]), 'Dars topilmadi', 404);
  const used = await one('select 1 from progress where lesson_id=$1 union select 1 from submissions where lesson_id=$1 limit 1', [id]);
  await q(used ? 'update lessons set published=false where id=$1' : 'delete from lessons where id=$1', [id]);
  await audit(actor, 'dars_ochirish', l.title); return { hidden: !!used };
}
export async function deleteModule(actor, id) {
  if (await one('select 1 from lessons where module_id=$1 limit 1', [id])) throw new Err('Avval ichidagi darslarni oʻchiring');
  if (await one('select 1 from exams where module_id=$1 limit 1', [id])) throw new Err('Avval ichidagi imtihonni oʻchiring');
  const m = await one('delete from modules where id=$1 returning title', [id]); await audit(actor, 'modul_ochirish', m?.title || '');
}
/** dir: -1 yuqoriga, 1 pastga. table: lessons | modules */
export async function move(kind, id, dir) {
  const [t, g] = kind === 'module' ? ['modules', 'course_id'] : ['lessons', 'module_id'];
  await tx(async () => {
    const me = need(await one(`select * from ${t} where id=$1`, [id]), 'Topilmadi', 404), all = await q(`select id from ${t} where ${g}=$1 order by position,id for update`, [me[g]]), i = all.findIndex(x => x.id === id), j = i + (dir < 0 ? -1 : 1);
    if (!all[j]) return; [all[i], all[j]] = [all[j], all[i]];
    for (const [k, x] of all.entries()) await q(`update ${t} set position=$2 where id=$1`, [x.id, k]);
  });
}
export async function setVideo(id, file) {
  const drop = f => fsp.rm(path.join(UPLOADS, f), { force: true }), old = await one('select video from lessons where id=$1', [id]);
  if (!old) { await drop(file); throw new Err('Dars topilmadi', 404); }
  await q('update lessons set video=$2 where id=$1', [id, { provider: 'file', id: file }]); if (old.video?.provider === 'file') await drop(old.video.id);
}

/** Darsga biriktirilgan qoʻllanma, rasm yoki ovoz. */
export async function addFile(user, id, file_id) {
  need(await one('select 1 from lessons where id=$1', [id]), 'Dars topilmadi', 404); const f = await mine(user, String(file_id));
  if ((await ofLesson(id)).length >= 20) throw new Err('Bitta darsga 20 tagacha fayl');
  await q('update files set lesson_id=$2 where id=$1', [f.id, id]);
}
export const dropFile = fid => q(`update files set lesson_id=null, created_at=now() where id::text=$1 and lesson_id is not null`, [String(fid)]);

/* ---------- Jamoa ---------- */
export const team = () => q(`select id,name,phone,role,ext,active from users where role<>'student' and active order by array_position(array['founder','head','seller','curator'],role),name`);
export async function saveMember(actor, { id, name, phone: p, role, ext, active = true }) {
  if (!['founder', 'head', 'seller', 'curator'].includes(role)) throw new Err('Rolni tanlang');
  name = need(str(name, 120), 'Ismni yozing'); p = phone(p); ext = str(ext, 20) || null;
  return tx(async () => {
    if (id) {
      if (id === actor.id && (role !== 'founder' || !active)) throw new Err('Oʻz huquqingizni oʻchirib boʻlmaydi');
      if (await one('select 1 from users where phone=$1 and id<>$2', [p, id])) throw new Err('Bu raqam band');
      need(await one(`update users set name=$2,phone=$3,role=$4,ext=$5,active=$6 where id=$1 and role<>'student' returning id`, [id, name, p, role, ext, !!active]), 'Topilmadi', 404);
      if (!active) await q('delete from sessions where user_id=$1', [id]);
      if (!active || role !== 'founder') await q('delete from oauth_grants where user_id=$1', [id]);
      if (!active || role !== 'seller') for (const l of await q(`select l.id from leads l join stages s on s.id=l.stage_id where l.owner_id=$1 and s.kind not in ('won','lost')`, [id]))
        await q(`update leads set owner_id=(select id from users where role='seller' and active and id<>$2 order by random() limit 1) where id=$1`, [l.id, id]);
    } else {
      if (await one('select 1 from users where phone=$1', [p])) throw new Err('Bu raqam band');
      await q('insert into users(name,phone,role,ext) values($1,$2,$3,$4)', [name, p, role, ext]);
    }
    await audit(actor, 'jamoa', `${name}: ${role}${active ? '' : ' (chiqarildi)'}`);
  });
}
