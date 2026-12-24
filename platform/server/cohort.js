// Guruhlar: roʻyxat bilan qoʻshish, jonli darslar, davomat, eʼlonlar, vazifa eslatmasi.
import { q, one, tx } from './db.js';
import { Err, need, phone, str } from './util.js';
import { access } from './access.js';
import { audit, courseLessons, createLead, setting } from './core.js';
import { notify } from './bus.js';

const PAID = '(select coalesce(sum(amount),0) from payments p where p.enrollment_id=e.id and refunded_at is null)';
/** Koʻrilgan, lekin vazifasi topshirilmagan yoki qaytarilgan darslar. */
const OWES = `from progress p join lessons l on l.id=p.lesson_id and l.published and l.task<>'' join modules m on m.id=l.module_id left join submissions s on s.user_id=p.user_id and s.lesson_id=l.id where p.user_id=e.user_id and m.course_id=e.course_id and (s.id is null or s.status='fix')`;
const group = async id => need(await one('select g.*, g.starts_on::text starts_on, c.title course from groups g join courses c on c.id=g.course_id where g.id=$1', [id]), 'Guruh topilmadi', 404);

export const groups = () => q(`select g.id,g.title,g.course_id,g.curator_id,g.starts_on::text,g.active,c.title course,u.name curator,
  (select count(*)::int from enrollments e where e.group_id=g.id) students, (select min(starts_at) from meetings m where m.group_id=g.id and m.starts_at>now()) next_at
  from groups g join courses c on c.id=g.course_id left join users u on u.id=g.curator_id order by g.active desc, g.id desc`);
export const curators = () => q(`select id,name from users where role in ('curator','founder') and active order by role,name`);
export async function groupView(actor, id) {
  const g = await group(id), rules = await setting('rules'), lessons = await courseLessons(g.course_id);
  const rows = await q(`select e.*, u.name, u.phone, u.telegram_id, u.last_seen, ${PAID} paid,
    (select count(*)::int from progress p join lessons l on l.id=p.lesson_id join modules m on m.id=l.module_id where p.user_id=e.user_id and m.course_id=e.course_id and l.published) done,
    (select count(*)::int ${OWES}) owes,
    (select count(*)::int from attendance a join meetings m on m.id=a.meeting_id where m.group_id=$1 and a.user_id=e.user_id and a.status<>'no') here
    from enrollments e join users u on u.id=e.user_id where e.group_id=$1 order by u.name`, [id]);
  const meetings = await q(`select m.id,m.title,m.starts_at,m.minutes,m.url,(select coalesce(json_object_agg(a.user_id,a.status),'{}') from attendance a where a.meeting_id=m.id) marks from meetings m where m.group_id=$1 order by m.starts_at`, [id]);
  return { id, title: g.title, course_id: g.course_id, course: g.course, curator_id: g.curator_id, starts_on: g.starts_on, active: g.active,
    held: meetings.filter(m => Object.keys(m.marks).length).length, meetings,
    students: rows.map(e => ({ id: e.id, user_id: e.user_id, name: e.name, ...(actor.role === 'founder' ? { phone: e.phone, telegram_id: e.telegram_id } : {}), last_seen: e.last_seen, done: e.done, owes: e.owes, here: e.here, access: access(e, lessons, rules) })),
    posts: await q('select id,title,body,created_at from posts where group_id=$1 or (group_id is null and course_id=$2) order by id desc limit 20', [id, g.course_id]) };
}
export async function saveGroup(actor, { id, course_id, title, curator_id = null, starts_on = null, active = true }) {
  title = need(str(title, 120), 'Guruh nomini yozing');
  if (starts_on && (!/^\d{4}-\d\d-\d\d$/.test(starts_on) || isNaN(new Date(starts_on)))) throw new Err('Sana notoʻgʻri');
  if (curator_id) need((await curators()).some(c => c.id === curator_id), 'Kurator topilmadi');
  const v = [title, curator_id || null, starts_on || null, active !== false];
  const r = id ? need(await one('update groups set title=$1,curator_id=$2,starts_on=$3,active=$4 where id=$5 returning id', [...v, id]), 'Guruh topilmadi', 404)
    : (need(await one('select 1 from courses where id=$1', [course_id]), 'Kursni tanlang'), await one('insert into groups(title,curator_id,starts_on,active,course_id) values($1,$2,$3,$4,$5) returning id', [...v, course_id]));
  await audit(actor, 'guruh', title); return r;
}
/** «Ism, telefon» qatorlari. Tartibi va ajratkichi ahamiyatsiz. */
export function parseList(text) {
  return String(text ?? '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).map((line, i) => {
    const m = line.match(/\+?\d[\d\s()-]{7,}\d/), ph = m?.[0] || '';
    return { row: i + 1, phone: ph, name: line.replace(ph, ' ').replace(/^\s*\d+[.)]\s+/, '').replace(/[\s,;:|\t-]+$/, '').replace(/^[\s,;:|\t-]+/, '').replace(/\s+/g, ' ').trim() };
  });
}
/** free: pulsiz, hamma dars ochiq (narx 0). Aks holda kurs narxi bilan, CRM kartasi ham ochiladi. */
export async function enroll(actor, p) {
  if (!p.collection_id) return enroll1(actor, p);
  const c = need(await one('select course_ids from collections where id=$1', [p.collection_id]), 'Toʻplam topilmadi', 404), all = [];
  for (const course_id of c.course_ids) if (await one('select 1 from courses where id=$1', [course_id])) all.push(await enroll1(actor, { ...p, course_id, group_id: null }));
  return { added: Math.max(0, ...all.map(r => r.added)), had: Math.min(...all.map(r => r.had)), bad: all[0]?.bad || [] };
}
async function enroll1(actor, { course_id, group_id = null, text, free = false }) {
  if (group_id) { const g = await group(group_id); course_id = g.course_id; }
  const c = need(await one('select id,title,price from courses where id=$1', [course_id]), 'Kursni tanlang'), rows = parseList(text);
  if (!rows.length || rows.length > 1000) throw new Err('1 dan 1 000 gacha qator boʻlsin');
  const r = { added: 0, had: 0, bad: [] };
  for (const x of rows) {
    const bad = error => r.bad.push({ row: x.row, name: x.name || x.phone, error });
    let ph; try { ph = phone(x.phone); } catch { bad('Telefon notoʻgʻri'); continue; }
    await tx(async () => {
      const old = await one('select id,role from users where phone=$1', [ph]);
      if (old && old.role !== 'student') return bad('Bu raqam jamoa aʼzosiniki');
      const u = old || await one(`insert into users(phone,name,role) values($1,$2,'student') returning id`, [ph, str(x.name, 120) || '+' + ph]);
      let lead = await one('select id from leads where phone=$1', [ph]);
      if (!lead && !free) { lead = await createLead(null, { name: x.name || '+' + ph, phone: ph, course_id, source: 'manual' }); await q('update leads set waiting_since=null,next_at=now() where id=$1', [lead.id]); }
      if (lead) await q('update leads set user_id=coalesce(user_id,$2), course_id=coalesce(course_id,$3) where id=$1', [lead.id, u.id, course_id]);
      const e = await one('insert into enrollments(user_id,lead_id,course_id,price,group_id,due_at) values($1,$2,$3,$4,$5,$6) on conflict(user_id,course_id) do nothing returning id', [u.id, lead?.id ?? null, course_id, free ? 0 : c.price, group_id, free ? null : new Date(Date.now() + 3 * 864e5)]);
      if (e) { r.added++; await notify(u.id, { kind: 'course', title: `Siz «${c.title}» kursiga qoʻshildingiz`, link: 'darslar' }); }
      else { r.had++; if (group_id) await q('update enrollments set group_id=$3 where user_id=$1 and course_id=$2', [u.id, course_id, group_id]); }
    });
  }
  await audit(actor, 'oquvchi_qoshish', `${c.title}: ${r.added} qoʻshildi${free ? ' (pulsiz)' : ''}, ${r.had} bor edi, ${r.bad.length} xato`);
  return r;
}
export async function setGroup(actor, enrollment_id, group_id) {
  const e = need(await one('select e.course_id,u.name from enrollments e join users u on u.id=e.user_id where e.id=$1', [enrollment_id]), 'Topilmadi', 404);
  const g = group_id ? await group(group_id) : null;
  if (g && g.course_id !== e.course_id) throw new Err('Guruh boshqa kursniki');
  await q('update enrollments set group_id=$2 where id=$1', [enrollment_id, g?.id ?? null]);
  await audit(actor, 'guruh', `${e.name}: ${g ? g.title : 'guruhdan chiqarildi'}`);
}

/* ---------- Jonli darslar va davomat ---------- */
export async function saveMeeting(actor, group_id, { id, title, starts_at, minutes = 90, url = '', weeks = 1 }) {
  title = need(str(title, 200), 'Mavzuni yozing'); const g = await group(group_id), at = new Date(starts_at);
  if (!starts_at || isNaN(at)) throw new Err('Dars vaqtini tanlang');
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 600) throw new Err('Davomiyligi 5 dan 600 daqiqagacha');
  url = str(url, 500); if (url && !/^https:\/\/\S+$/.test(url)) throw new Err('Havola https:// bilan boshlansin');
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) throw new Err('Haftalar soni 1 dan 52 gacha');
  if (id) need(await one('update meetings set title=$1,starts_at=$2,minutes=$3,url=$4 where id=$5 and group_id=$6 returning id', [title, at, minutes, url, id, group_id]), 'Dars topilmadi', 404);
  else await q(`insert into meetings(group_id,title,starts_at,minutes,url) select $1,case when $6>1 then $2||' ('||(g+1)||')' else $2 end,$3::timestamptz+g*interval '7 days',$4,$5 from generate_series(0,$6::int-1) g`, [group_id, title, at, minutes, url, weeks]);
  await audit(actor, 'jadval', `${g.title}: ${title}`);
}
export async function deleteMeeting(actor, id) {
  const m = need(await one('delete from meetings where id=$1 returning title', [id]), 'Dars topilmadi', 404); await audit(actor, 'jadval_ochirish', m.title);
}
/** marks: {user_id: 'yes'|'late'|'no'} */
export async function mark(actor, id, marks) {
  const m = need(await one('select m.title,m.group_id,g.title gt from meetings m join groups g on g.id=m.group_id where m.id=$1', [id]), 'Dars topilmadi', 404);
  const mine = new Set((await q('select user_id from enrollments where group_id=$1', [m.group_id])).map(r => String(r.user_id)));
  await tx(async () => { for (const [u, s] of Object.entries(marks || {})) {
    if (!mine.has(u) || !['yes', 'late', 'no'].includes(s)) throw new Err('Belgi notoʻgʻri');
    await q('insert into attendance(meeting_id,user_id,status) values($1,$2,$3) on conflict(meeting_id,user_id) do update set status=$3', [id, +u, s]);
  } await audit(actor, 'davomat', `${m.gt}: ${m.title}`); });
}

/* ---------- Eʼlon va eslatma ---------- */
export async function post(actor, { group_id = null, course_id = null, title, body = '' }) {
  title = need(str(title, 200), 'Sarlavha yozing'); body = str(body, 4000);
  if (group_id) course_id = (await group(group_id)).course_id; else need(await one('select 1 from courses where id=$1', [course_id]), 'Kursni tanlang');
  const p = await one('insert into posts(group_id,course_id,title,body,user_id) values($1,$2,$3,$4,$5) returning id', [group_id, course_id, title, body, actor.id]);
  const to = (await q('select user_id from enrollments where course_id=$1 and ($2::int is null or group_id=$2)', [course_id, group_id])).map(r => r.user_id);
  await notify(to, { kind: 'post', title, body, link: 'darslar', key: 'post' + p.id }); await audit(actor, 'elon', title);
  return { sent: to.length };
}
export async function nudge(actor, group_id) {
  const g = await group(group_id), rows = await q(`select e.user_id,(select count(*)::int ${OWES}) n,(select min(l.title) ${OWES}) t from enrollments e where e.group_id=$1`, [group_id]), late = rows.filter(r => r.n);
  for (const r of late) await notify(r.user_id, { kind: 'remind', title: 'Uyga vazifani yuboring', body: r.n === 1 ? r.t : `${r.n} ta vazifa topshirilmagan`, link: 'vazifalar' });
  await audit(actor, 'vazifa_eslatma', `${g.title}: ${late.length} kishiga`); return { sent: late.length };
}
/** Darsdan 1 kun va 10 daqiqa oldin; vazifa muddatiga 1 kun qolganda. Har biri bir marta boradi. */
export async function lessonReminders() {
  for (const m of await q(`select m.*, e.user_id from meetings m join groups g on g.id=m.group_id and g.active join enrollments e on e.group_id=g.id where m.starts_at>now() and m.starts_at<now()+interval '1 day'`)) {
    const soon = m.starts_at - Date.now() < 6e5, t = new Date(+m.starts_at + 18e6).toISOString();
    if (!soon && m.starts_at - Date.now() < 72e5) continue; // kech qoʻshilgan dars: faqat 10 daqiqa qolgandagi xabar boradi
    await notify(m.user_id, { kind: 'meeting', title: soon ? `10 daqiqadan keyin dars: ${m.title}` : `Ertaga dars: ${m.title}`, body: `${t.slice(8, 10)}.${t.slice(5, 7)}, soat ${t.slice(11, 16)}${m.url ? '\n' + m.url : ''}`, link: 'darslar', key: `meet${soon ? '10' : '1d'}:${m.id}:${+m.starts_at}` });
  }
  for (const h of await q(`select p.user_id,l.id,l.title from progress p join lessons l on l.id=p.lesson_id and l.published and l.task<>'' and (l.task_days>0 or l.task_due is not null) left join submissions s on s.user_id=p.user_id and s.lesson_id=l.id
    where s.id is null and coalesce(l.task_due,p.done_at+l.task_days*interval '1 day') between now() and now()+interval '1 day'`)) await notify(h.user_id, { kind: 'remind', title: 'Vazifa muddati ertaga tugaydi', body: h.title, link: 'vazifalar/' + h.id, key: 'hwdue' + h.id });
}
/** Oʻquvchi bosh sahifasi uchun: yaqin darslar va eʼlonlar. */
export async function forStudent(user, course_id) {
  if (!course_id) return {};
  const e = await one('select group_id from enrollments where user_id=$1 and course_id=$2', [user.id, course_id]);
  return { meetings: e?.group_id ? await q(`select title,starts_at,minutes,url from meetings where group_id=$1 and starts_at+minutes*interval '1 minute'>now() order by starts_at limit 3`, [e.group_id]) : [],
    posts: await q(`select title,body,created_at from posts where course_id=$1 and (group_id is null or group_id=$2) and created_at>now()-interval '14 days' order by id desc limit 3`, [course_id, e?.group_id ?? null]) };
}
