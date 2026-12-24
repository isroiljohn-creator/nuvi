// Hodisa → avtomatik xabarlar (Salesbot) va tashqi webhooklar.
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { q, one, tx } from './db.js';
import { Err, need, str, token } from './util.js';

/** Har doim tranzaksiya ichida: hodisa va navbat birga saqlanadi. */
export async function emit(event, lead_id) {
  await q(`insert into runs(automation_id,lead_id,run_at) select a.id,$2,now() from automations a where a.active and a.trigger=$1 and (a.trigger<>'stage' or a.stage_id=(select stage_id from leads where id=$2)) on conflict do nothing`, [event, lead_id]);
  await q(`insert into outbox(webhook_id,event,body) select w.id,$1,(select jsonb_build_object('id',l.id,'name',l.name,'phone',l.phone,'email',l.email,'source',l.source,'stage',s.name,'tags',l.tags) from leads l join stages s on s.id=l.stage_id where l.id=$2) from webhooks w`, [event, lead_id]);
}
export const TRIGGERS = ['created', 'stage', 'paid', 'late', 'silent'];
const STEP = {
  wait: s => ({ do: 'wait', minutes: num(s.minutes, 1, 60 * 24 * 60) }),
  send: s => ({ do: 'send', text: need(str(s.text, 1000), 'Xabar matnini yozing') }),
  tag: s => ({ do: 'tag', tag: need(str(s.tag, 40), 'Tegni yozing') }),
  stage: async s => ({ do: 'stage', stage_id: need(await one(`select id from stages where id=$1 and kind<>'won'`, [s.stage_id]), 'Bosqichni tanlang').id }),
  remind: () => ({ do: 'remind' }),
  task: async s => { const { KINDS } = await import('./work.js'); return { do: 'task', kind: need(Object.hasOwn(KINDS, s.kind) && s.kind, 'Ish turini tanlang'), body: str(s.body, 500), minutes: num(s.minutes, 0, 60 * 24 * 60) }; },
};
const num = (v, a, b) => { v = Number(v); if (!Number.isInteger(v) || v < a || v > b) throw new Err('Kutish vaqti notoʻgʻri'); return v; };
export async function saveAutomation({ id, name, trigger, stage_id = null, steps, stop_on_reply = true, active = true }) {
  name = need(str(name, 80), 'Nomini yozing');
  if (!TRIGGERS.includes(trigger)) throw new Err('Qachon ishlashini tanlang');
  if (trigger === 'stage') need(await one('select 1 from stages where id=$1', [stage_id]), 'Bosqichni tanlang'); else stage_id = null;
  if (!Array.isArray(steps) || !steps.length || steps.length > 20) throw new Err('Kamida bitta qadam qoʻshing');
  const clean = []; for (const s of steps) clean.push(await need(Object.hasOwn(STEP, s.do) && STEP[s.do], 'Qadam notoʻgʻri')(s));
  if (trigger === 'stage' && clean.some(s => s.do === 'stage' && s.stage_id === stage_id)) throw new Err('Bosqich oʻziga qaytib aylanib qoladi');
  const v = [name, trigger, stage_id, JSON.stringify(clean), !!stop_on_reply, !!active];
  if (id) need(await one('update automations set name=$1,trigger=$2,stage_id=$3,steps=$4,stop_on_reply=$5,active=$6 where id=$7 returning id', [...v, id]), 'Topilmadi', 404);
  else await q('insert into automations(name,trigger,stage_id,steps,stop_on_reply,active) values($1,$2,$3,$4,$5,$6)', v);
}

/** Tunda xabar yubormaymiz: 9:00–21:00 Toshkent. */
export function dayTime(now = Date.now()) {
  const h = new Date(now + 18e6).getUTCHours();
  if (h >= 9 && h < 21) return null;
  const d = new Date(now + 18e6); if (h >= 21) d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(9, 0, 0, 0);
  return new Date(d - 18e6);
}
export async function tick(now = Date.now()) {
  // Vaqtga bogʻliq hodisalar: har lidga 30 kunda bir marta
  await q(`insert into runs(automation_id,lead_id,run_at) select a.id,l.id,now() from automations a join leads l on true join stages s on s.id=l.stage_id
    where a.active and s.kind not in ('won','lost') and not exists(select 1 from runs r where r.automation_id=a.id and r.lead_id=l.id and r.created_at>now()-interval '30 days') and (
      (a.trigger='late' and exists(select 1 from enrollments e where e.lead_id=l.id and e.due_at<now()-interval '1 day' and e.price>(select coalesce(sum(amount),0) from payments p where p.enrollment_id=e.id and refunded_at is null)))
      or (a.trigger='silent' and l.waiting_since is null and (select dir='out' and created_at<now()-interval '1 day' and created_at>now()-interval '7 days' from messages m where m.lead_id=l.id and dir<>'sys' order by id desc limit 1))) on conflict do nothing`);
  let n = 0; while (n < 100 && await step(now)) n++;
  const cohort = await import('./cohort.js'), work = await import('./work.js'), bots = await import('./bots.js'), rop = await import('./rop.js');
  for (const f of [flush, reminders, cohort.lessonReminders, work.taskReminders, bots.botTimeouts, function control() { return rop.control(now); }, function dailyReports() { return rop.dailyReports(now); }, function broadcasts() { return work.sendBroadcasts(now); }, deliver]) await f().catch(e => console.error(f.name, e.message)); // biri yiqilsa, qolgani ishlaydi
  return n;
}
async function step(now) {
  // Qadam avval "band" qilinadi, keyin bajariladi: xato boʻlsa xabar ikki marta ketmaydi
  const r = await tx(async () => {
    const r = await one(`select r.*, a.steps, a.active from runs r join automations a on a.id=r.automation_id where r.status='wait' and r.run_at<=$1 order by r.run_at,r.id limit 1 for update of r skip locked`, [new Date(now)]);
    if (!r) return null;
    r.s = r.steps[r.step];
    if (!r.active || !r.s) { await q('update runs set status=$2 where id=$1', [r.id, r.active ? 'done' : 'stopped']); return { skip: 1 }; }
    const night = r.s.do === 'send' && dayTime(now);
    if (night) { await q('update runs set run_at=$2 where id=$1', [r.id, night]); return { skip: 1 }; }
    const at = new Date(now + (r.s.do === 'wait' ? r.s.minutes * 6e4 : 0)), last = r.step + 1 >= r.steps.length;
    await q('update runs set step=step+1, run_at=$2, status=$3 where id=$1', [r.id, at, last ? 'done' : 'wait']);
    return r;
  });
  if (!r) return false; if (r.skip) return true;
  try {
    const { sendToLead } = await import('./hooks.js'), core = await import('./core.js'), s = r.s;
    const l = await one('select id,name from leads where id=$1', [r.lead_id]);
    if (s.do === 'send') await sendToLead(null, l, s.text.replaceAll('{ism}', l.name.split(' ')[0]));
    if (s.do === 'tag') await q('update leads set tags=array_append(tags,$2) where id=$1 and not $2=any(tags)', [l.id, s.tag]);
    if (s.do === 'stage') await tx(() => core.moveStage(l.id, s.stage_id));
    if (s.do === 'task') await (await import('./work.js')).autoTask(l, s, now);
    if (s.do === 'remind') await q('update leads set next_at=now() where id=$1', [l.id]);
  } catch (e) { await q(`update runs set status='error', note=$2 where id=$1`, [r.id, e.message]); }
  return true;
}

/* ---------- Webhook ---------- */
const priv = ip => net.isIPv6(ip) ? !/^[23]/.test(ip) : /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|2[2-5]\d)\./.test(ip);
async function publicUrl(url) {
  const u = new URL(url); if (u.protocol !== 'https:' || u.username) throw new Err('https manzil kiriting');
  if ((await dns.lookup(u.hostname, { all: true })).some(a => priv(a.address))) throw new Err('Ichki manzilga yuborib boʻlmaydi');
}
export async function addWebhook(url) {
  try { await publicUrl(url); } catch (e) { throw e instanceof Err ? e : new Err('Manzil topilmadi'); }
  const secret = token(24); await q('insert into webhooks(url,secret) values($1,$2)', [url, secret]); return { secret };
}
async function flush() {
  for (let i = 0; i < 50; i++) {
    const o = await one(`update outbox o set tries=tries+1, run_at=now()+(interval '1 minute'*power(4,tries)) from webhooks w where w.id=o.webhook_id and o.id=(select id from outbox where run_at<=now() order by id limit 1 for update skip locked) returning o.*, w.url, w.secret`);
    if (!o) return;
    const body = JSON.stringify({ event: o.event, lead: o.body, id: o.id });
    let st; try {
      await publicUrl(o.url);
      const r = await fetch(o.url, { method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json', 'x-nuvi-signature': crypto.createHmac('sha256', o.secret).update(body).digest('hex') } });
      st = r.ok ? 'ok' : 'HTTP ' + r.status;
    } catch (e) { st = e.message.slice(0, 100); }
    await q('update webhooks set last_status=$2 where id=$1', [o.webhook_id, st]);
    if (st === 'ok' || o.tries >= 5) await q('delete from outbox where id=$1', [o.id]);
  }
}

/* ---------- Oʻquvchiga toʻlov eslatmasi, Telegram navbati, qoʻngʻiroq xulosasi ---------- */
async function reminders() {
  const { notify } = await import('./bus.js'), { som } = await import('./util.js');
  for (const e of await q(`select * from (select e.id,e.user_id,e.due_at,c.title,e.price-(select coalesce(sum(amount),0) from payments p where p.enrollment_id=e.id and refunded_at is null) l from enrollments e join courses c on c.id=e.course_id where e.due_at<now()+interval '3 days' and e.due_at>now()-interval '30 days') x where l>0`)) {
    const late = e.due_at < new Date(), k = `due${late ? 'late' : ''}${e.id}:${e.due_at.toISOString().slice(0, 10)}`;
    await notify(e.user_id, { kind: 'due', title: late ? 'Toʻlov muddati oʻtdi' : 'Toʻlov muddati yaqin', body: `${e.title}: ${som(e.l)}`, link: 'darslar', key: k });
  }
}
export async function deliver() { await sendTelegram(); await (await import('./push.js')).sendPush(); }
async function sendTelegram() {
  const { config, telegram } = await import('./integrations.js'), { linkTo } = await import('./products.js'), c = await config('login');
  for (let i = 0; i < 30; i++) {
    const n = await one(`update notifications n set tg_at=now() from users u where u.id=n.user_id and n.id=(select n.id from notifications n join users u on u.id=n.user_id where n.tg_at is null and n.read_at is null and n.created_at>now()-interval '6 hours' and u.telegram_id is not null and u.tg_on and u.active order by n.id limit 1 for update of n skip locked) returning n.*, u.telegram_id`);
    if (!n || !c) return;
    await telegram(c.token, 'sendMessage', { chat_id: n.telegram_id, text: [n.title, n.body, linkTo(n.link)].filter(Boolean).join('\n'), link_preview_options: { is_disabled: true } }).catch(e => console.error('tg note', e.message));
  }
}
/** Soʻzlarni gapiruvchilar boʻyicha qatorlarga yigʻadi: «A: ...», «B: ...». */
export function dialog({ text = '', words = [] }) {
  const ids = [...new Set(words.map(w => w.speaker_id).filter(Boolean))]; if (ids.length < 2) return String(text || '').trim();
  const out = []; let who;
  for (const w of words) { if (w.speaker_id && w.speaker_id !== who) { who = w.speaker_id; out.push(`${String.fromCharCode(65 + ids.indexOf(who) % 26)}: `); } if (out.length) out[out.length - 1] += w.text; }
  return out.map(x => x.trim()).join('\n');
}
/** Uzoq ishlaydi, shuning uchun alohida navbatda. */
export async function summarize() {
  const { config, markOk, markBad } = await import('./integrations.js'), stt = await config('stt'), ai = await import('./ai.js');
  if (!stt || !await ai.aiOn()) return;
  const c = await one(`update calls set tries=tries+1 where id=(select id from calls where record_url is not null and summary is null and tries<3 and seconds>=10 and created_at>now()-interval '3 days' order by id limit 1 for update skip locked) returning *`);
  if (!c) return;
  try {
    const f = new FormData(); f.append('model_id', 'scribe_v1'); f.append('diarize', 'true'); f.append('cloud_storage_url', c.record_url);
    const r = await fetch(`${process.env.STT_API || 'https://api.elevenlabs.io'}/v1/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': stt.key }, body: f, signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error('ElevenLabs HTTP ' + r.status);
    const text = dialog(await r.json()).slice(0, 30000); await markOk('stt');
    if (!text) return void await q('update calls set summary=$2 where id=$1', [c.id, 'Yozuvda gap topilmadi.']);
    await q('update calls set transcript=$2 where id=$1', [c.id, text]);
    const v = await (await import('./rop.js')).rateCall(text);
    await q('update calls set summary=$2,checks=$3,score=$4 where id=$1', [c.id, v.summary, JSON.stringify(v.checks), v.score]);
  } catch (e) { console.error('summary', e.message); await markBad('stt', e); }
}
