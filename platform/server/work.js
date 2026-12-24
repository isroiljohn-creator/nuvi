// Sotuvchi ishlari: vazifalar, tayyor javoblar, saqlangan filtrlar, ommaviy xabar, qayta savdo.
import { q, one, tx } from './db.js';
import { Err, need, str } from './util.js';
import { audit, endOfDay, getLead, leads, moveStage, sys, workTime } from './core.js';
import { notify } from './bus.js';
import { dayTime } from './events.js';

export const KINDS = { call: 'Qoʻngʻiroq', meet: 'Uchrashuv', write: 'Xabar yozish', other: 'Boshqa' };
/* Ish egasi: user_id berilgan boʻlsa oʻsha odam, aks holda lidning sotuvchisi. */
const TASK = `select t.id,t.lead_id,t.kind,t.body,t.due_at,t.done_at,t.result,l.name lead,coalesce(t.user_id,l.owner_id) user_id,u.name who from tasks t join leads l on l.id=t.lead_id left join users u on u.id=coalesce(t.user_id,l.owner_id)`;
const own = a => a.role === 'seller' ? a.id : null;
export const listTasks = (actor, { done = false, lead_id = null, who = null } = {}) => q(`${TASK} where ($1::int is null or l.owner_id=$1) and ($2::int is null or t.lead_id=$2) and (t.done_at is not null)=$3 and ($4::int is null or coalesce(t.user_id,l.owner_id)=$4) order by ${done ? 't.done_at desc' : 't.due_at'} limit 500`, [own(actor), lead_id, done, who]);
export const dueCount = async actor => (await one(`select count(*)::int n from tasks t join leads l on l.id=t.lead_id where t.done_at is null and t.due_at<$2 and coalesce(t.user_id,l.owner_id)=$1`, [actor.id, endOfDay()])).n;
/** Eng yaqin ish lidning «keyingi qadam» vaqti boʻladi. */
const sync = (lead_id, was = null) => q(`update leads set next_at=(select min(due_at) from tasks where lead_id=$1 and done_at is null) where id=$1 and (next_at is null or next_at=$2 or next_at>(select min(due_at) from tasks where lead_id=$1 and done_at is null))`, [lead_id, was]);
export async function addTask(actor, lead_id, { kind = 'call', body = '', due_at, mine = false }) {
  const l = await getLead(actor, lead_id), at = new Date(due_at);
  need(Object.hasOwn(KINDS, kind), 'Ish turini tanlang'); if (!due_at || isNaN(at)) throw new Err('Ish vaqtini tanlang');
  return tx(async () => {
    const t = await one('insert into tasks(lead_id,user_id,kind,body,due_at,created_by) values($1,$2,$3,$4,$5,$6) returning id', [lead_id, mine && leads(actor) ? actor.id : null, kind, str(body, 500), at, actor.id]);
    await sync(lead_id); await audit(actor, 'ish', `${l.name}: ${KINDS[kind]}`);
    if (!mine && l.owner_id && l.owner_id !== actor.id) await notify(l.owner_id, { kind: 'task', title: `Yangi ish: ${KINDS[kind]}, ${l.name}`, body: str(body, 500), link: 'lead-' + lead_id });
    return t;
  });
}
/** Avtomatika ochgan ish: ish vaqtiga tushadi, lidning sotuvchisiga boradi. */
export async function autoTask(l, { kind, body, minutes }, now = Date.now()) {
  await tx(async () => { await q('insert into tasks(lead_id,kind,body,due_at) values($1,$2,$3,$4)', [l.id, kind, body, workTime(now + minutes * 6e4)]); await sync(l.id); });
  const { owner_id } = await one('select owner_id from leads where id=$1', [l.id]);
  await notify(owner_id, { kind: 'task', title: `Yangi ish: ${KINDS[kind]}, ${l.name}`, body, link: 'lead-' + l.id });
}
const task = async (actor, id) => need(await one(`${TASK} where t.id=$1 and ($2::int is null or l.owner_id=$2) and t.done_at is null`, [id, own(actor)]), 'Ish topilmadi yoki bajarilgan', 404);
export async function doneTask(actor, id, result) {
  const t = await task(actor, id); result = str(result, 500);
  await tx(async () => { await q('update tasks set done_at=now(),result=$2 where id=$1', [id, result]); await sync(t.lead_id, t.due_at); await sys(t.lead_id, `${KINDS[t.kind]} bajarildi${t.body ? ': ' + t.body : ''}${result ? '. Natija: ' + result : ''}`); });
}
export async function deleteTask(actor, id) { const t = await task(actor, id); await tx(async () => { await q('delete from tasks where id=$1', [id]); await sync(t.lead_id, t.due_at); await audit(actor, 'ish_ochirish', `${t.lead}: ${KINDS[t.kind]}`); }); }
export async function taskReminders() {
  for (const t of await q(`${TASK} where t.done_at is null and t.due_at<=now() and t.due_at>now()-interval '1 day'`)) await notify(t.user_id, { kind: 'task', title: `Ish vaqti keldi: ${KINDS[t.kind]}, ${t.lead}`, body: t.body, link: 'lead-' + t.lead_id, key: `task${t.id}:${+t.due_at}` });
}

/* ---------- Tayyor javoblar va filtrlar ---------- */
export async function saveTemplate(actor, { id, title, body }) {
  title = need(str(title, 80), 'Nomini yozing'); body = need(str(body, 2000), 'Matnini yozing');
  if (id) need(await one('update templates set title=$2,body=$3 where id=$1 returning id', [id, title, body]), 'Topilmadi', 404); else await q('insert into templates(title,body) values($1,$2)', [title, body]);
  await audit(actor, 'shablon', title);
}
export const deleteTemplate = id => q('delete from templates where id=$1', [id]);
export async function saveView(actor, { name, query }) {
  const clean = Object.fromEntries(['pipe', 'q', 'fm', 'tag', 'src', 'state'].filter(k => query?.[k]).map(k => [k, k === 'pipe' ? Number(query[k]) || 0 : str(query[k], 100)]));
  if ((await one('select count(*)::int n from views where user_id=$1', [actor.id])).n >= 30) throw new Err('30 tagacha filtr saqlanadi');
  return one('insert into views(user_id,name,query) values($1,$2,$3) returning id', [actor.id, need(str(name, 60), 'Nomini yozing'), clean]);
}
export const views = actor => q('select id,name,query from views where user_id=$1 order by id', [actor.id]);
export const deleteView = (actor, id) => q('delete from views where id=$1 and user_id=$2', [id, actor.id]);

/* ---------- Ommaviy xabar ---------- */
export async function broadcast(actor, { ids, text }) {
  text = need(str(text, 1000), 'Xabar matnini yozing'); if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || !ids.every(Number.isInteger)) throw new Err('1 dan 1 000 gacha lid tanlang');
  return tx(async () => {
    const b = await one('insert into broadcasts(body,user_id) values($1,$2) returning id', [text, actor.id]);
    const n = (await q(`insert into broadcast_items(broadcast_id,lead_id) select $1,l.id from leads l where l.id=any($2) and exists(select 1 from lead_channels c where c.lead_id=l.id and c.channel in ('tg','ig','email')) returning lead_id`, [b.id, ids])).length;
    need(n, 'Tanlanganlar bilan yozishma yoʻq, xabar yuborib boʻlmaydi'); await audit(actor, 'ommaviy_xabar', `${n} kishiga: ${text.slice(0, 80)}`);
    return { id: b.id, n, skipped: new Set(ids).size - n };
  });
}
export const broadcasts = () => q(`select b.id,b.body,b.created_at,u.name,count(*)::int n,count(*) filter(where i.status='ok')::int ok,count(*) filter(where i.status='wait')::int wait,count(*) filter(where i.status='error')::int bad,min(i.error) error from broadcasts b join broadcast_items i on i.broadcast_id=b.id left join users u on u.id=b.user_id group by b.id,u.name order by b.id desc limit 50`);
export async function stopBroadcast(actor, id) { const n = (await q(`update broadcast_items set status='error',error='Toʻxtatildi' where broadcast_id=$1 and status='wait' returning lead_id`, [id])).length; await audit(actor, 'ommaviy_toxtatish', `${n} ta xabar`); return { n }; }
/** Kunduzi, har 15 soniyada 20 tadan. Avval band qilinadi: xato boʻlsa ham ikki marta ketmaydi. */
export async function sendBroadcasts(now = Date.now()) {
  if (dayTime(now)) return;
  const { sendToLead } = await import('./hooks.js');
  for (let i = 0; i < 20; i++) {
    const x = await one(`update broadcast_items i set status='ok' from broadcasts b, leads l where b.id=i.broadcast_id and l.id=i.lead_id and (i.broadcast_id,i.lead_id)=(select broadcast_id,lead_id from broadcast_items where status='wait' order by broadcast_id,lead_id limit 1 for update skip locked) returning i.*, b.body, l.name`);
    if (!x) return;
    await sendToLead(null, { id: x.lead_id, name: x.name }, x.body.replaceAll('{ism}', x.name.split(' ')[0])).catch(e => q(`update broadcast_items set status='error',error=$3 where broadcast_id=$1 and lead_id=$2`, [x.broadcast_id, x.lead_id, e.message]));
  }
}

/* ---------- Qayta savdo ---------- */
export async function newDeal(actor, id, course_id) {
  return tx(async () => {
    const l = await getLead(actor, id); await q('select id from leads where id=$1 for update', [id]);
    if (!l.enrollment_id || l.paid < l.price) throw new Err('Avval joriy kurs toʻlovini yoping');
    const c = need(await one('select title from courses where id=$1 and published', [course_id]), 'Kursni tanlang');
    if (await one('select 1 from enrollments where user_id=$1 and course_id=$2', [l.user_id, course_id])) throw new Err('Bu kurs unda bor');
    const s = need(await one(`select id from stages where pipeline_id=$1 and kind='open' order by position,id limit 1`, [l.pipeline_id]), 'Voronka topilmadi');
    await q('update leads set course_id=$2,price=null,lost_reason=null,next_at=now() where id=$1', [id, course_id]); await moveStage(id, s.id);
    await sys(id, `Yangi savdo: ${c.title}`); await audit(actor, 'savdo', `${l.name}: ${c.title}`);
  });
}
