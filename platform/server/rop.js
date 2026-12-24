// Sotuv rahbari (ROP) ishi: lid nazorati, kunlik hisobot, sotuvchi koʻrsatkichlari, reja prognozi, haftalik tahlil.
import { q, one, tx } from './db.js';
import { Err, need, som } from './util.js';
import { audit, endOfDay, nextSeller, report, setting, sys, today } from './core.js';
import { notify, staff } from './bus.js';
import { dayTime } from './events.js';
import * as ai from './ai.js';

const DAY = 864e5, TZ = 18e6; // Toshkent, UTC+5
const local = now => new Date(now + TZ), ymd = now => local(now).toISOString().slice(0, 10);
const bosses = async () => [...await staff('founder'), ...await staff('head')];
/** Ikki vaqt orasidagi ish vaqti (9:00–21:00), ms. Tunda kelgan lid tunda «kechikmaydi». */
const worked = t => { t = +new Date(t) + TZ; return Math.floor(t / DAY) * 432e5 + Math.min(432e5, Math.max(0, t % DAY - 324e5)); };
export const workMs = (a, b) => worked(b) - worked(a);

/* ---------- 1. Lid nazorati ---------- */
/** Keyingi qadam: 1 sotuvchiga eslatma, 2 rahbarga xabar, 3 boshqa sotuvchiga oʻtkazish. Har qadam oldingisidan keyin oʻz vaqtini kutadi. */
export function nextStep({ waiting_since, nudge, nudge_at }, limits, now) {
  for (let i = nudge; i < 3; i++) if (limits[i]) {
    const ok = workMs(waiting_since, now) >= limits[i] * 6e4 && (!nudge || workMs(nudge_at, now) >= (limits[i] - (limits[nudge - 1] || 0)) * 6e4);
    return ok ? i + 1 : 0;
  }
  return 0;
}
export async function control(now = Date.now()) {
  if (dayTime(now)) return;
  const s = await setting('rop'), limits = [s.warn, s.boss, s.move]; if (!limits.some(Boolean)) return;
  // Qoʻngʻiroq qilingan yoki kiruvchi qoʻngʻiroqqa javob berilgan boʻlsa, lid qarovsiz emas
  const rows = await q(`select * from (select l.id,l.name,l.owner_id,u.name owner,s.kind,l.waiting_since,case when l.nudge_for=l.waiting_since then l.nudge else 0 end nudge,l.nudge_at
    from leads l join stages s on s.id=l.stage_id left join users u on u.id=l.owner_id where l.waiting_since>$1 and s.kind in ('open','pay')
    and not exists(select 1 from calls c where c.lead_id=l.id and c.created_at>=l.waiting_since and (c.dir='out' or not c.missed))) x where nudge<3 order by waiting_since`, [new Date(now - 3 * DAY)]);
  const warn = new Map(), late = [], moved = [];
  for (const l of rows) {
    const step = nextStep(l, limits, now); if (!step) continue;
    const to = await tx(async () => {
      if (!await one('update leads set nudge=$2,nudge_for=waiting_since,nudge_at=$3 where id=$1 and waiting_since is not null and owner_id is not distinct from $4 returning id', [l.id, step, new Date(now), l.owner_id])) return null;
      if (step < 3 || l.kind !== 'open') return 0;
      const id = await nextSeller(l.owner_id); if (!id) return 0;
      const u = await one('update leads set owner_id=$2 where id=$1 returning (select name from users where id=$2) name', [l.id, id]);
      await sys(l.id, `Javob berilmagani uchun ${l.owner ? l.owner + 'dan ' : ''}${u.name}ga oʻtdi`);
      await audit({ via: 'nazorat' }, 'lid_otkazish', `${l.name}: ${l.owner || 'sotuvchisiz'} → ${u.name}`);
      return { id, name: u.name };
    });
    if (to === null) continue;
    if (step === 1 && l.owner_id) warn.set(l.owner_id, [...warn.get(l.owner_id) || [], l]);
    if (step === 2) late.push(l);
    if (to) moved.push({ ...l, to });
  }
  const link = a => a.length === 1 ? 'lead-' + a[0].id : 'lidlar', key = k => `${k}:${now}`, names = (a, f) => a.slice(0, 8).map(f).join('\n') + (a.length > 8 ? `\nva yana ${a.length - 8} ta` : '');
  for (const [id, a] of warn) await notify(id, { kind: 'lead', title: a.length === 1 ? `${a[0].name} javob kutyapti` : `${a.length} ta lid javob kutyapti`, body: a.length === 1 ? 'Hozir yozing yoki qoʻngʻiroq qiling' : names(a, l => l.name), link: link(a), key: key('warn') });
  if (late.length) await notify(await bosses(), { kind: 'lead', title: `${late.length} ta lid javobsiz qoldi`, body: names(late, l => `${l.name}: ${l.owner || 'sotuvchisi yoʻq'}`), link: link(late), key: key('late'), max: 1000 });
  for (const l of moved) await notify(l.to.id, { kind: 'lead', title: `Sizga lid berildi: ${l.name}`, body: 'Oldingi sotuvchi javob bermadi. Hozir yozing.', link: 'lead-' + l.id, key: `move${l.id}:${now}` });
  if (moved.length) await notify(await bosses(), { kind: 'lead', title: `${moved.length} ta lid boshqa sotuvchiga oʻtdi`, body: names(moved, l => `${l.name}: ${l.owner || 'sotuvchisiz'} → ${l.to.name}`), link: link(moved), key: key('moved'), max: 1000 });
}

/* ---------- 4. Sotuvchi koʻrsatkichlari ---------- */
const PAID = 'exists(select 1 from payments p where p.enrollment_id=e.id and p.refunded_at is null)';
const median = a => { if (!a.length) return null; a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
/** Sotuvchi id → {reply: daqiqa, missed, leads, won, conv, sales, avg, lost, score}. Vaqt ish soatlarida sanaladi. */
export async function metrics(a, b) {
  const out = {}, of = id => out[id] ??= { reply: null, missed: 0, leads: 0, won: 0, conv: null, sales: 0, avg: null, lost: null, score: null, scored: 0, times: [], stages: {} };
  // Avtomatik xabar javob emas: faqat odam yozgani yoki qoʻngʻirogʻi. Boshqadan oʻtgan lidning vaqti oʻtgan paytdan sanaladi.
  for (const r of await q(`select l.owner_id,l.created_at,l.owner_at,r.at,r.who,s.kind from leads l join stages s on s.id=l.stage_id left join lateral (select at,who from (
      select created_at at,author_id who from messages where lead_id=l.id and dir='out' and author_id is not null and created_at>=l.created_at
      union all select created_at,coalesce(user_id,l.owner_id) from calls where lead_id=l.id and dir='out' and created_at>=l.created_at) x order by at limit 1) r on true
    where l.created_at>=$1 and l.created_at<$2 and l.source is distinct from 'manual'`, [a, b])) {
    if (r.at && r.who) of(r.who).times.push(workMs(r.owner_at < r.at ? r.owner_at : r.created_at, r.at) / 6e4);
    else if (!r.at && r.owner_id && r.kind === 'open') of(r.owner_id).missed++;
  }
  for (const r of await q(`select l.owner_id id,count(*)::int n,count(*) filter(where exists(select 1 from enrollments e where e.lead_id=l.id and ${PAID}))::int won from leads l where l.owner_id is not null and l.created_at>=$1 and l.created_at<$2 group by 1`, [a, b]))
    Object.assign(of(r.id), { leads: r.n, won: r.won, conv: Math.round(r.won / r.n * 100) });
  for (const r of await q(`select l.owner_id id,count(*)::int n,round(avg(e.price)) avg from enrollments e join leads l on l.id=e.lead_id where l.owner_id is not null and e.created_at>=$1 and e.created_at<$2 and ${PAID} group by 1`, [a, b]))
    Object.assign(of(r.id), { sales: r.n, avg: Number(r.avg) });
  for (const r of await q(`select distinct on (l.id) l.owner_id id,x.name from leads l join stages s on s.id=l.stage_id and s.kind='lost' join stage_log g on g.lead_id=l.id join stages x on x.id=g.stage_id and x.kind<>'lost'
    where l.owner_id is not null and exists(select 1 from stage_log z where z.lead_id=l.id and z.stage_id=l.stage_id and z.at>=$1 and z.at<$2) order by l.id,g.at desc,g.id desc`, [a, b])) { const s = of(r.id).stages; s[r.name] = (s[r.name] || 0) + 1; }
  for (const r of await q(`select coalesce(c.user_id,l.owner_id) id,round(avg(c.score))::int score,count(*)::int n from calls c join leads l on l.id=c.lead_id where c.score is not null and c.created_at>=$1 and c.created_at<$2 and coalesce(c.user_id,l.owner_id) is not null group by 1`, [a, b]))
    Object.assign(of(r.id), { score: r.score, scored: r.n });
  for (const m of Object.values(out)) {
    m.reply = m.times.length ? Math.round(median(m.times)) : null;
    const top = Object.entries(m.stages).sort((x, y) => y[1] - x[1])[0]; m.lost = top ? { name: top[0], n: top[1] } : null;
    delete m.times; delete m.stages;
  }
  return out;
}

/* ---------- 5. Reja prognozi ---------- */
/** Shu surʼatda oy oxirida rejaning necha foizi boʻladi va yana nechta sotuv kerak. */
export function forecast({ revenue, plan, avg }, now = Date.now()) {
  if (!plan) return null;
  const d = local(now), y = d.getUTCFullYear(), m = d.getUTCMonth(), days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const gone = Math.max(1, (d - Date.UTC(y, m, 1)) / DAY), left = days - d.getUTCDate() + 1, gap = Math.max(0, plan - revenue);
  return { done: Math.floor(revenue / plan * 100), pct: Math.round(revenue / gone * days / plan * 100), left, gap, need: avg ? Math.ceil(gap / avg) : null };
}
export function say(f) {
  if (!f) return '';
  if (!f.gap) return `Oylik reja bajarildi: ${f.done}%`;
  const per = f.need && Math.ceil(f.need / f.left);
  return `Shu surʼatda oy oxirida rejaning ${f.pct}% bajariladi` + (!f.need ? '' : f.need > f.left ? `, kuniga yana ${per} ta sotuv kerak` : `, ${f.left} kunda yana ${f.need} ta sotuv kerak`);
}
/** Oʻrtacha chek: oxirgi 90 kundagi sotuvlar, boʻlmasa kurslar narxi. */
const avgSale = async () => Number((await one(`select coalesce((select avg(e.price) from enrollments e where e.created_at>now()-interval '90 days' and ${PAID}),(select avg(price) from courses where published),0) v`)).v);

/* ---------- Rahbar sahifasi ---------- */
const WAIT = `from leads l join stages s on s.id=l.stage_id left join users u on u.id=l.owner_id where l.waiting_since is not null and s.kind in ('open','pay')`;
const range = (now = Date.now()) => [new Date(now - 30 * DAY), new Date(now + DAY)];
export async function overview(actor) {
  const r = await report(), avg = await avgSale(), m = await metrics(...range()), plan = (await setting('plan')).month;
  const waiting = (await q(`select l.owner_id id,count(*)::int n ${WAIT} group by 1`)), over = Object.fromEntries((await q(`select coalesce(t.user_id,l.owner_id) id,count(*)::int n from tasks t join leads l on l.id=t.lead_id where t.done_at is null and t.due_at<now() group by 1`)).map(x => [x.id, x.n]));
  const total = forecast({ revenue: r.revenue, plan, avg });
  const sellers = r.sellers.map(s => { const f = forecast({ revenue: s.revenue, plan: s.plan, avg: m[s.id]?.avg || avg }); return { id: s.id, name: s.name, calls: s.calls, tasks: s.tasks, ...m[s.id], ...(actor.role === 'founder' ? { revenue: s.revenue } : { avg: undefined }), waiting: waiting.find(w => w.id === s.id)?.n || 0, overdue: over[s.id] || 0, plan: f && { done: f.done, pct: f.pct, say: say(f) } }; });
  return { forecast: total && { done: total.done, pct: total.pct, say: say(total) }, sellers, waiting: waiting.reduce((n, w) => n + w.n, 0), list: await q(`select l.id,l.name,l.source,l.waiting_since,u.name owner ${WAIT} order by l.waiting_since limit 12`), ai: await ai.aiOn() };
}
export async function seller(actor, id) {
  if (actor.role === 'seller' && actor.id !== id) throw new Err('Topilmadi', 404);
  const u = need(await one(`select id,name,plan from users where id=$1 and role='seller'`, [id]), 'Sotuvchi topilmadi', 404), s = (await report()).sellers.find(s => s.id === id), m = (await metrics(...range()))[id] || {};
  const f = s && forecast({ revenue: s.revenue, plan: Number(u.plan), avg: m.avg || await avgSale() });
  return { id, name: u.name, ...m, ...(actor.role === 'head' ? { avg: undefined } : {}), calls: s?.calls || 0, plan: f && { done: f.done, pct: f.pct, say: say(f) }, ai: await ai.aiOn(),
    coach: await q(`select week,data from coach where user_id=$1 and data is not null and not data?'empty' order by week desc limit 8`, [id]),
    list: await q(`select c.id,c.lead_id,l.name,c.score,c.checks,c.summary,c.seconds,c.created_at from calls c join leads l on l.id=c.lead_id where c.score is not null and coalesce(c.user_id,l.owner_id)=$1 order by c.id desc limit 20`, [id]) };
}
/** Sotuv rahbari pul hisobotini koʻrmaydi: sonlar va foizlar qoladi. */
export function noMoney(r) {
  const { revenue, bars, weeks, prev, sellers, ...x } = r; void revenue; void bars; void weeks;
  return { ...x, prev: { sales: prev.sales, leads: prev.leads }, sellers: sellers.map(({ revenue, plan, ...s }) => ({ ...s, pct: Number(plan) ? Math.round(revenue / plan * 100) : null })) };
}

/* ---------- 2. Kunlik hisobot ---------- */
export async function dailyReports(now = Date.now()) {
  const h = local(now).getUTCHours(), d = ymd(now), s = await setting('rop');
  const fresh = (ids, key) => q('select id,name,role,plan from users u where id=any($1) and active and not exists(select 1 from notifications n where n.user_id=u.id and n.key=$2)', [ids, key]);
  if (s.morning && h >= 9 && h < 12) for (const u of await fresh(await staff('seller'), 'am' + d)) {
    const t = await today({ id: u.id, role: 'seller' }), wait = t.filter(l => l.waiting_since), late = t.filter(l => !l.waiting_since && l.late), next = t.filter(l => !l.waiting_since && !l.late);
    const w = await one('select count(*)::int n,count(*) filter(where t.due_at<$3)::int old from tasks t join leads l on l.id=t.lead_id where t.done_at is null and t.due_at<$2 and coalesce(t.user_id,l.owner_id)=$1', [u.id, endOfDay(now), new Date(now)]);
    const mon = Number(u.plan) && (await report()).sellers.find(x => x.id === u.id), who = a => `${a.length} kishi: ${a.slice(0, 5).map(l => l.name).join(', ')}${a.length > 5 ? '…' : ''}`;
    await notify(u.id, { kind: 'report', title: 'Bugungi reja', link: 'bugun', key: 'am' + d, max: 1500, body: [wait.length && `Javob kutyapti, ${who(wait)}`, next.length && `Bugun bogʻlanish kerak, ${who(next)}`, late.length && `Toʻlovi kechikkan, ${who(late)}`, w.n && `Ishlar: ${w.n} ta${w.old ? `, ${w.old} tasi kechikkan` : ''}`, mon && say(forecast({ revenue: mon.revenue, plan: Number(u.plan), avg: await avgSale() }, now))].filter(Boolean).join('\n') || 'Navbatda hech kim yoʻq. Yangi lidlarni kuting yoki jim qolganlarga yozing.' });
  }
  if (s.evening && h >= 20) {
    const to = await fresh(await bosses(), 'pm' + d); if (!to.length) return;
    const r = await report({ from: d, to: d }), wait = await q(`select l.name,u.name owner ${WAIT} order by l.waiting_since`), avg = await avgSale(), plan = (await setting('plan')).month, month = await report();
    const lines = money => [`Yangi lid: ${r.leads}, sotuv: ${r.sales}${money ? `, tushum: ${som(r.revenue)}` : ''}`,
      ...r.sellers.map(x => `${x.name}: ${x.calls} qoʻngʻiroq, ${x.sales} sotuv, ${x.tasks} ish${money && x.revenue ? `, ${som(x.revenue)}` : ''}`),
      wait.length ? `Javobsiz ${wait.length} ta lid: ${wait.slice(0, 8).map(l => `${l.name} (${l.owner || 'sotuvchisiz'})`).join(', ')}${wait.length > 8 ? '…' : ''}` : 'Javobsiz lid yoʻq', say(forecast({ revenue: month.revenue, plan, avg }, now))].filter(Boolean).join('\n');
    for (const u of to) await notify(u.id, { kind: 'report', title: 'Kun yakuni', body: lines(u.role === 'founder'), link: 'nazorat', key: 'pm' + d, max: 3000 });
  }
}

/* ---------- 3. Qoʻngʻiroq bahosi ---------- */
export const criteria = text => text.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 12);
/** Ball AI taxmini emas: bajarilgan bandlar / qoʻllangan bandlar. */
export function scoreOf(checks) { const x = checks.filter(c => c.ok !== null); return x.length ? Math.round(x.filter(c => c.ok).length / x.length * 100) : null; }
const flat = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** AI keltirgan iqtibos matnda rostdan bormi. */
const quoted = (s, text) => { const x = flat(s || ''); return x.length > 3 && flat(text).includes(x) ? s : ''; };
export async function rateCall(text) {
  const list = criteria((await setting('rop')).script), r = await ai.callReview(text, list);
  const checks = list.map((name, i) => { const c = r.checks.find(c => c.n === i + 1); return { name, ok: !c || c.result === 'na' ? null : c.result === 'yes', note: c?.note || '', quote: quoted(c?.quote, text) }; });
  return { summary: r.summary, checks, score: scoreOf(checks) };
}
export async function transcript(actor, id) {
  return need(await one('select c.transcript text from calls c join leads l on l.id=c.lead_id where c.id=$1 and c.transcript is not null and ($2::int is null or l.owner_id=$2)', [id, actor.role === 'seller' ? actor.id : null]), 'Matn yoʻq', 404);
}

/* ---------- 6. AI ROP: haftalik tahlil ---------- */
/** Oʻtgan haftaning dushanbasi, YYYY-MM-DD. */
export const lastWeek = now => { const d = local(now), back = (d.getUTCDay() + 6) % 7 + 7; return ymd(now - back * DAY); };
export async function coach(now = Date.now()) {
  if (dayTime(now) || !(await setting('rop')).weekly || !await ai.aiOn()) return;
  const week = lastWeek(now), a = new Date(week + 'T00:00:00+05:00'), b = new Date(+a + 7 * DAY);
  const u = await one(`select id,name from users u where role='seller' and active and created_at<$2 and not exists(select 1 from coach c where c.user_id=u.id and c.week=$1 and (c.data is not null or c.tries>=3 or c.at>now()-interval '1 hour')) order by id limit 1`, [week, b]);
  if (!u) return;
  await q('insert into coach(user_id,week,tries) values($1,$2,1) on conflict(user_id,week) do update set tries=coach.tries+1,at=now()', [u.id, week]);
  const save = data => q('update coach set data=$3 where user_id=$1 and week=$2', [u.id, week, data]);
  const calls = await q(`select l.name,c.transcript,c.score,c.checks from calls c join leads l on l.id=c.lead_id where c.transcript is not null and coalesce(c.user_id,l.owner_id)=$1 and c.created_at>=$2 and c.created_at<$3 order by c.score nulls last limit 12`, [u.id, a, b]);
  const chats = await q(`select l.name,(select string_agg(case when dir='in' then 'Mijoz: ' else 'Sotuvchi: ' end||left(body,300),E'\n' order by id) from (select id,dir,body from messages where lead_id=l.id and dir<>'sys' and created_at<$3 order by id desc limit 20) m) body
    from leads l where exists(select 1 from messages where lead_id=l.id and author_id=$1 and created_at>=$2 and created_at<$3) order by l.id desc limit 12`, [u.id, a, b]);
  if (calls.length + chats.length < 2) return save({ empty: true }); // ikki suhbatdan xulosa chiqmaydi
  const text = [...calls.map(c => `<qoʻngʻiroq mijoz="${c.name}" ball="${c.score ?? ''}">\n${c.transcript.slice(0, 5000)}\n</qoʻngʻiroq>`), ...chats.map(c => `<yozishma mijoz="${c.name}">\n${c.body}\n</yozishma>`)].join('\n');
  const r = await ai.coach({ name: u.name, script: criteria((await setting('rop')).script), text });
  const data = { good: r.good, practice: r.practice, n: calls.length + chats.length, mistakes: r.mistakes.map(m => ({ ...m, example: quoted(m.example, text) })).filter(m => m.example).slice(0, 3) };
  await save(data);
  const note = { kind: 'report', title: `${u.name}: haftalik tahlil`, body: [...data.mistakes.map((m, i) => `${i + 1}. ${m.title}`), `Mashq: ${data.practice}`].join('\n'), key: `coach${u.id}:${week}`, max: 1500 };
  await notify(await bosses(), { ...note, link: 'nazorat/' + u.id }); await notify(u.id, { ...note, title: 'Haftalik tahlilingiz', link: 'natija' });
}
