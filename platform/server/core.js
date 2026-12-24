// Biznes qoidalari. HTTP ham, MCP ham faqat shu yerdagi funksiyalarni chaqiradi.
import { q, one, tx } from './db.js';
import { Err, need, phone, som, str } from './util.js';
import { access, RULES } from './access.js';
import { emit } from './events.js';
import { notify, staff } from './bus.js';
import { ofMessages } from './files.js';
import { holds } from './bots.js';

export const SOURCES = { ig: 'Instagram', tg: 'Telegram', web: 'Sayt', email: 'Email', meta: 'Meta reklama', api: 'API', tel: 'Telefon', manual: 'Qoʻlda', amo: 'amoCRM' };
export const LOST = ['Narxi qimmat', 'Vaqti yoʻq', 'Boshqa joyni tanladi', 'Javob bermayapti', 'Mos kelmadi', 'Boshqa'];
const DEFAULTS = {
  rules: RULES, plan: { month: 0 }, protect: { wm: true, one: true }, tutor: { only: true, hint: true },
  tools: { read: 'auto', write: 'ask', access: 'ask', del: 'off' },
  org: { firma: '', inn: '', manzil: '', bank: '', hisob: '', mfo: '', rahbar: '', firma_tel: '' },
  rop: { warn: 10, boss: 30, move: 60, morning: true, evening: true, weekly: true, script: 'Salomlashib, oʻzini tanishtirdi\nMijozning ehtiyojini soʻradi\nKursni mijozning ehtiyojiga bogʻlab tushuntirdi\nEʼtirozga javob berdi\nKeyingi qadamni aniq kelishdi' },
};
const SAY = { 'rules.mode': 'Darslar ochilishi', 'rules.late': 'Kechiksa yopish', 'rules.grace': 'Kutish, kun', 'rules.demo': 'Bepul darslar', 'plan.month': 'Oylik reja, soʻm', 'protect.wm': 'Video ustida ism', 'protect.one': 'Bitta qurilma', 'tutor.only': 'AI faqat darsdan', 'tutor.hint': 'AI vazifani bajarmasin', 'tools.read': 'MCP koʻrish', 'tools.write': 'MCP lid, xabar, dars', 'tools.access': 'MCP toʻlov va ruxsat', 'tools.del': 'MCP oʻchirish', 'rop.warn': 'Sotuvchiga eslatma, daqiqa', 'rop.boss': 'Rahbarga xabar, daqiqa', 'rop.move': 'Boshqa sotuvchiga oʻtkazish, daqiqa', 'rop.morning': 'Ertalabki reja', 'rop.evening': 'Kun yakuni', 'rop.weekly': 'Haftalik tahlil', 'rop.script': 'Qoʻngʻiroq skripti' };
export async function setting(key) { return { ...DEFAULTS[key], ...(await one('select value from settings where key=$1', [key]))?.value }; }
export async function saveSetting(key, patch, actor) {
  need(DEFAULTS[key], 'Bunday sozlama yoʻq');
  const v = await setting(key);
  for (const [k, x] of Object.entries(patch)) {
    need(k in DEFAULTS[key], 'Bunday sozlama yoʻq');
    if (typeof x !== typeof DEFAULTS[key][k]) throw new Err('Qiymat notoʻgʻri');
    if (typeof x === 'number' && (!Number.isInteger(x) || x < 0)) throw new Err('Musbat son kiriting');
    if (key === 'tools' && !['auto', 'ask', 'off'].includes(x)) throw new Err('Qiymat notoʻgʻri');
    if (k === 'mode' && !['ulush', 'toliq'].includes(x)) throw new Err('Qiymat notoʻgʻri');
    if (k === 'script' && (!x.trim() || x.length > 2000)) throw new Err('Skriptni yozing, 2 000 belgigacha');
    v[k] = key === 'org' ? str(x, 200) : x;
  }
  if (key === 'rop') { const t = [v.warn, v.boss, v.move].filter(Boolean); if (t.some((x, i) => x > 1440 || i && x <= t[i - 1])) throw new Err('Har keyingi vaqt oldingisidan katta boʻlsin'); }
  await q('insert into settings values($1,$2) on conflict(key) do update set value=$2', [key, v]);
  const word = x => x === true ? 'yoqildi' : x === false ? 'oʻchirildi' : ({ ulush: 'toʻlov ulushiga qarab', toliq: 'faqat toʻliq toʻlovda', auto: 'oʻzi bajaradi', ask: 'mendan soʻraydi', off: 'yopiq' })[x] ?? (typeof x === 'string' ? 'yangilandi' : String(x).replace(/\B(?=(\d{3})+$)/g, ' '));
  await audit(actor, 'sozlama', key === 'org' ? 'Rekvizitlar' : Object.entries(patch).map(([k, x]) => `${SAY[key + '.' + k] || k}: ${word(x)}`).join(', '));
  return v;
}
export const audit = (actor, action, detail) => q('insert into audit(user_id,via,action,detail) values($1,$2,$3,$4)', [actor?.id ?? null, actor?.via || 'web', action, detail]);

/* ---------- Lidlar ---------- */
const PAID = `(select coalesce(sum(amount),0) from payments p where p.enrollment_id=e.id and refunded_at is null)`;
const LEAD = `select l.*, s.name stage, s.kind, s.pipeline_id, co.name company, c.title course, coalesce(e.price,l.price,c.price) price, u.name owner, e.id enrollment_id, e.due_at, ${PAID} paid
  from leads l join stages s on s.id=l.stage_id left join companies co on co.id=l.company_id left join courses c on c.id=l.course_id left join users u on u.id=l.owner_id
  left join enrollments e on e.user_id=l.user_id and e.course_id=l.course_id`;
const shape = l => ({ ...l, late: l.enrollment_id && l.paid < l.price && l.due_at ? Math.max(0, Math.floor((Date.now() - new Date(l.due_at)) / 864e5)) : 0 });
const mine = a => a.role === 'seller' ? a.id : null;
/** Sotuv boʻlimini boshqaradiganlar: asoschi va rahbar. */
export const leads = a => ['founder', 'head'].includes(a.role);

/** Tayyor filtrlar: javob kutyapti, kechikkan, keyingi qadami yoʻq. */
const STATE = { wait: 'l.waiting_since is not null', over: 'l.next_at<now()', idle: 'l.next_at is null and l.waiting_since is null', today: '(l.waiting_since is not null or l.next_at<$10 or e.due_at<now())' };
export async function listLeads(actor, { search = '', owner = null, stage_id = null, pipeline_id = null, tag = null, company_id = null, source = null, state = null, per = 0, limit = 1000 } = {}) {
  const st = need(!state || Object.hasOwn(STATE, state), 'Filtr notoʻgʻri') && state ? `and s.kind not in ('won','lost') and ${STATE[state]}` : '';
  const s = '%' + search.replace(/[%_\\]/g, '\\$&') + '%';
  // per: doska uchun har bosqichdan nechta karta; stage_n bosqichdagi jami soni
  return (await q(`select * from (${LEAD.replace('select l.*', 'select l.*, row_number() over(partition by l.stage_id order by l.waiting_since nulls last, l.next_at nulls last, l.id desc) rn, count(*) over(partition by l.stage_id)::int stage_n')} where $10::timestamptz is not null and ($1::int is null or l.owner_id=$1) and ($2::int is null or l.owner_id=$2) and ($3::int is null or l.stage_id=$3)
    and ($6::int is null or s.pipeline_id=$6) and ($7::text is null or $7=any(l.tags)) and ($8::int is null or l.company_id=$8) and ($9::text is null or l.source=$9) ${st}
    and (l.name ilike $4 or l.email ilike $4 or coalesce(l.phone,'') like $5)) z where $11=0 or rn<=$11 order by waiting_since nulls last, next_at nulls last, id desc limit $12`,
  [mine(actor), owner, stage_id, s, '%' + (search.replace(/\D/g, '') || (search ? '~' : '')) + '%', pipeline_id, tag, company_id, source, endOfDay(), per, per ? 100000 : limit])).map(({ rn, ...l }) => shape(l));
}
export async function getLead(actor, id) {
  const l = await one(`${LEAD} where l.id=$1 and ($2::int is null or l.owner_id=$2)`, [id, mine(actor)]);
  return shape(need(l, 'Lid topilmadi', 404));
}
export async function leadThread(actor, id) {
  const lead = await getLead(actor, id);
  const msgs = await q('select id,channel,dir,body,created_at from messages where lead_id=$1 order by id desc limit 300', [id]);
  const fs = await ofMessages(msgs.map(m => m.id)); for (const m of msgs) if (fs[m.id]) m.files = fs[m.id];
  const calls = await q('select id,dir,missed,seconds,result,summary,score,checks,transcript is not null txt,record_url is not null rec,created_at from calls where lead_id=$1 order by id desc limit 100', [id]);
  const log = [...msgs.map(m => ({ t: 'msg', ...m })), ...calls.map(c => ({ t: 'call', ...c }))].sort((a, b) => a.created_at - b.created_at);
  const can = (await q(`select channel from lead_channels where lead_id=$1 and channel in ('tg','ig','email')`, [id])).length > 0;
  const tasks = await q('select id,kind,body,due_at from tasks where lead_id=$1 and done_at is null order by due_at', [id]);
  const deals = lead.user_id ? await q(`select c.title,e.price,${PAID} paid,e.created_at from enrollments e join courses c on c.id=e.course_id where e.user_id=$1 order by e.id`, [lead.user_id]) : [];
  return { lead, log, can, tasks, deals, docs: await (await import('./docs.js')).ofLead(id), access: lead.enrollment_id ? await enrollmentAccess(lead.enrollment_id) : null };
}
export const nextSeller = async (except = null) => (await one(`update users set last_assigned=now() where id=(select id from users where role='seller' and active and id is distinct from $1 order by last_assigned nulls first, id limit 1 for update skip locked) returning id`, [except]))?.id ?? null;
export async function createLead(actor, { name, phone: p, email = null, course_id = null, source = 'manual', owner_id, pipeline_id }) {
  const ph = p ? phone(p) : null;
  return tx(async () => {
    if (ph) {
      const old = await one('select l.id,l.name,l.owner_id,u.name owner from leads l left join users u on u.id=l.owner_id where l.phone=$1', [ph]);
      if (old && actor) throw Object.assign(new Err(`Bu raqam bazada bor: ${old.name}`), { extra: { duplicate: { name: old.name, owner: old.owner, id: !mine(actor) || old.owner_id === actor.id ? old.id : null } } });
      if (old) return { id: old.id, old: true };
    }
    const owner = owner_id ?? (actor?.role === 'seller' ? actor.id : await nextSeller());
    const stage = need(await one(`select s.id from stages s join pipelines p on p.id=s.pipeline_id where s.kind='open' and ($1::int is null and not p.archived or p.id=$1) order by p.position,p.id,s.position,s.id limit 1`, [pipeline_id ?? null]), 'Voronka topilmadi');
    const r = await one('insert into leads(name,phone,email,course_id,source,owner_id,stage_id,waiting_since) values($1,$2,$3,$4,$5,$6,$7,now()) returning id',
      [str(name, 120) || 'Nomsiz', ph, email && str(email, 200).toLowerCase(), course_id, source, owner, stage.id]);
    await q('insert into stage_log(lead_id,stage_id) values($1,$2)', [r.id, stage.id]);
    await emit('created', r.id);
    if (actor) await audit(actor, 'lid_yaratish', str(name, 120));
    return r;
  });
}
/** Eski mijoz oʻzi murojaat qildi: arxivdagi karta asosiy voronkaga qaytadi, sotuvchisi yoʻq boʻlsa beriladi. */
export async function wake(id) {
  if (await one('select 1 from leads l join stages s on s.id=l.stage_id join pipelines p on p.id=s.pipeline_id where l.id=$1 and p.archived', [id])) {
    const s = await one(`select s.id from stages s join pipelines p on p.id=s.pipeline_id where s.kind='open' and not p.archived order by p.position,p.id,s.position,s.id limit 1`);
    await q('update leads set lost_reason=null where id=$1', [id]); await moveStage(id, s.id); await sys(id, 'Mijoz qayta murojaat qildi, karta arxivdan chiqdi');
  }
  if (await one('select 1 from leads where id=$1 and owner_id is null', [id])) { const s = await nextSeller(); if (s) await q('update leads set owner_id=$2 where id=$1', [id, s]); }
}
export async function updateLead(actor, id, patch) {
  return tx(async () => {
    const l = await getLead(actor, id);
    if (patch.name !== undefined) await q('update leads set name=$2 where id=$1', [id, need(str(patch.name, 120), 'Ism kiriting')]);
    if (patch.course_id !== undefined) {
      need(await one('select 1 from courses where id=$1', [patch.course_id]), 'Kurs topilmadi');
      if (l.enrollment_id && patch.course_id !== l.course_id) throw new Err('Toʻlov qilgan lidning kursi oʻzgarmaydi');
      await q('update leads set course_id=$2 where id=$1', [id, patch.course_id]);
    }
    if (patch.owner_id !== undefined) {
      if (!leads(actor)) throw new Err('Ruxsat yoʻq', 403);
      need(await one(`select 1 from users where id=$1 and role in ('seller','head','founder') and active`, [patch.owner_id]), 'Sotuvchi topilmadi');
      await q('update leads set owner_id=$2 where id=$1', [id, patch.owner_id]);
      if (patch.owner_id !== actor.id) await notify(patch.owner_id, { kind: 'lead', title: `Sizga lid berildi: ${l.name}`, link: 'lead-' + id });
    }
    if (patch.price !== undefined) {
      if (!leads(actor)) throw new Err('Narxni faqat rahbar oʻzgartiradi', 403);
      if (l.enrollment_id) throw new Err('Toʻlov boshlangan, narx oʻzgarmaydi');
      if (patch.price !== null && (!Number.isInteger(patch.price) || patch.price < 1000)) throw new Err('Narx kamida 1 000 soʻm');
      await q('update leads set price=$2 where id=$1', [id, patch.price]);
    }
    if (patch.stage_id !== undefined) {
      const st = need(await one('select * from stages where id=$1', [patch.stage_id]), 'Bosqich topilmadi');
      if (st.kind === 'won' && l.price && l.paid < l.price) throw new Err('Avval toʻlovni kiriting');
      if (st.kind !== 'lost' && st.id !== l.stage_id) {
        const miss = (await q(`select f.id,f.name from fields f join stages x on x.id=f.from_stage where x.pipeline_id=$1 and (x.position,x.id)<=($2,$3) order by f.position,f.id`, [st.pipeline_id, st.position, st.id])).filter(f => (l.fields[f.id] ?? '') === '');
        if (miss.length) throw new Err(`Avval toʻldiring: ${miss.map(f => f.name).join(', ')}`);
      }
      if (st.kind === 'lost') { need(LOST.includes(patch.lost_reason), 'Rad etish sababini tanlang'); }
      await q('update leads set lost_reason=$2 where id=$1', [id, st.kind === 'lost' ? patch.lost_reason : null]);
      await moveStage(id, st.id);
    }
    if (patch.email !== undefined) {
      const e = str(patch.email, 200).toLowerCase();
      if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Err('Email notoʻgʻri');
      await q('update leads set email=$2 where id=$1', [id, e || null]);
      await q(`delete from lead_channels where lead_id=$1 and channel='email'`, [id]);
      if (e) await q(`insert into lead_channels values('email',$1,$2) on conflict do nothing`, [e, id]);
    }
    if (patch.tags !== undefined) {
      if (!Array.isArray(patch.tags)) throw new Err('Teglar notoʻgʻri');
      await q('update leads set tags=$2 where id=$1', [id, [...new Set(patch.tags.map(t => str(t, 40)).filter(Boolean))].slice(0, 20)]);
    }
    if (patch.company !== undefined) {
      const n = str(patch.company, 200);
      const c = n && (await one('select id from companies where lower(name)=lower($1)', [n]) || await one('insert into companies(name) values($1) returning id', [n]));
      await q('update leads set company_id=$2 where id=$1', [id, c ? c.id : null]);
    }
    if (patch.fields !== undefined) await q('update leads set fields=fields||$2 where id=$1', [id, await cleanFields(patch.fields)]);
    if (patch.next_at !== undefined) {
      const d = patch.next_at === null ? null : new Date(patch.next_at);
      if (d && isNaN(d)) throw new Err('Vaqt notoʻgʻri');
      await q('update leads set next_at=$2, waiting_since=null where id=$1', [id, d]);
    }
    if (patch.phone !== undefined) { const ph = phone(patch.phone); if (ph !== l.phone) await audit(actor, 'lid_yangilash', `${l.name}, telefon: ${l.phone ? '+' + l.phone + ' → ' : ''}+${ph}`); return setPhone(id, ph, actor); }
    const n = await getLead({ role: 'founder' }, id), says = { name: () => 'ismi oʻzgardi', course_id: () => 'kurs: ' + n.course, owner_id: () => 'sotuvchi: ' + n.owner, price: () => 'narx: ' + som(n.price), stage_id: () => 'bosqich: ' + n.stage + (n.lost_reason ? ` (${n.lost_reason})` : ''), email: () => 'email: ' + (n.email || 'oʻchirildi'), tags: () => 'teglar: ' + (n.tags.join(', ') || 'yoʻq'), company: () => 'kompaniya: ' + (n.company || 'yoʻq'), fields: () => 'qoʻshimcha maydon', next_at: () => 'keyingi qadam vaqti' };
    await audit(actor, 'lid_yangilash', `${n.name}, ` + Object.keys(patch).filter(k => says[k] && patch[k] !== undefined).map(k => says[k]()).join(', '));
    return id;
  });
}
export async function moveStage(id, stage_id) {
  if (await one('update leads set stage_id=$2 where id=$1 and stage_id<>$2 returning id', [id, stage_id])) { await q('insert into stage_log(lead_id,stage_id) values($1,$2)', [id, stage_id]); await emit('stage', id); }
}
/** Shu voronkadagi kerakli turdagi bosqichga (boʻlsa) oʻtkazadi. */
const toKind = async (id, kind) => {
  const s = await one('select s.id from stages s where s.kind=$2 and s.pipeline_id=(select pipeline_id from stages where id=(select stage_id from leads where id=$1))', [id, kind]);
  if (s) await moveStage(id, s.id);
};
/** Birinchi bosqichda turgan boʻlsa, keyingi ochiq bosqichga. */
export async function advance(id) {
  const s = await one(`select n.id from leads l join stages s on s.id=l.stage_id join stages n on n.pipeline_id=s.pipeline_id and n.kind='open' and (n.position,n.id)>(s.position,s.id)
    where l.id=$1 and s.kind='open' and not exists(select 1 from stages x where x.pipeline_id=s.pipeline_id and (x.position,x.id)<(s.position,s.id)) order by n.position,n.id limit 1`, [id]);
  if (s) await moveStage(id, s.id);
}
async function cleanFields(input) {
  const out = {};
  for (const [id, v] of Object.entries(input || {})) {
    const f = need(/^\d+$/.test(id) && await one('select * from fields where id=$1', [id]), 'Maydon topilmadi');
    if (v === '' || v === null) { out[id] = null; continue; }
    if (f.type === 'number') { if (!Number.isFinite(Number(v))) throw new Err(`${f.name}: son kiriting`); out[id] = Number(v); }
    else if (f.type === 'date') { if (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(new Date(v))) throw new Err(`${f.name}: sana notoʻgʻri`); out[id] = v; }
    else if (f.type === 'select') { if (!f.options.includes(v)) throw new Err(`${f.name}: roʻyxatdan tanlang`); out[id] = v; }
    else out[id] = str(v, 500);
  }
  return out;
}
/** Raqam boshqa kartada boʻlsa, ikkisi eskisiga birlashadi. actor yoʻq: odam oʻzi botga yuborgan. */
export async function setPhone(id, ph, actor = null) {
  return tx(async () => {
    const me = need(await one('select * from leads where id=$1 for update', [id]), 'Lid topilmadi', 404);
    if (me.phone === ph) return id;
    const other = await one('select * from leads where phone=$1 for update', [ph]);
    if (me.user_id) { // oʻquvchi shu raqam bilan kiradi: raqam almashsa, kirish raqami ham almashadi
      if (!actor) return id;
      if (actor.role !== 'founder') throw new Err('Oʻquvchi raqamini faqat asoschi oʻzgartiradi', 403);
      if (other || await one('select 1 from users where phone=$1', [ph])) throw new Err('Bu raqam boshqa odamga tegishli');
      await q('update users set phone=$2 where id=$1', [me.user_id, ph]); await q('delete from sessions where user_id=$1', [me.user_id]);
    }
    if (!other) { await q('update leads set phone=$2 where id=$1', [id, ph]); return id; }
    if (actor && mine(actor) && other.owner_id !== actor.id) throw new Err('Bu raqam boshqa sotuvchining lidida bor');
    await fold(other, me); return other.id;
  });
}
/** drop kartadagi hamma narsa keep kartaga oʻtadi. */
async function fold(keep, drop) {
  await q(`update bot_runs set status='stop' where lead_id=$1 and status='on' and exists(select 1 from bot_runs where lead_id=$2 and status='on')`, [keep.id, drop.id]);
  for (const t of ['bot_runs', 'docs', 'lead_channels', 'messages', 'calls', 'enrollments', 'tasks', 'stage_log']) await q(`update ${t} set lead_id=$1 where lead_id=$2`, [keep.id, drop.id]);
  await q('update notifications set link=$1 where link=$2', ['lead-' + keep.id, 'lead-' + drop.id]);
  await q('update leads set phone=null where id=$1', [drop.id]);
  await q('update leads set phone=coalesce(phone,$8), user_id=coalesce(user_id,$9), owner_id=coalesce(owner_id,$10), waiting_since=least(waiting_since,$2), course_id=coalesce(course_id,$3), company_id=coalesce(company_id,$4), email=coalesce(email,$5), tags=(select coalesce(array_agg(distinct t),\'{}\') from unnest(tags||$6::text[]) t), fields=$7::jsonb||fields where id=$1', [keep.id, drop.waiting_since, drop.course_id, drop.company_id, drop.email, drop.tags, drop.fields, drop.phone, drop.user_id, drop.owner_id]);
  await q('delete from leads where id=$1', [drop.id]);
  await sys(keep.id, `«${drop.name}» kartasi birlashtirildi${drop.phone && keep.phone && drop.phone !== keep.phone ? `. Ikkinchi raqami: +${drop.phone}` : ''}`);
}
export async function mergeLeads(actor, id, with_id) {
  if (!Number.isInteger(with_id) || id === with_id) throw new Err('Boshqa kartani tanlang');
  await getLead(actor, id); await getLead(actor, with_id);
  return tx(async () => {
    const rows = await q('select * from leads where id=any($1) order by id for update', [[id, with_id]]); let keep = rows.find(l => l.id === id), drop = rows.find(l => l.id === with_id);
    need(keep && drop, 'Lid topilmadi', 404);
    if (keep.user_id && drop.user_id && keep.user_id !== drop.user_id) throw new Err('Ikkalasi ham oʻquvchi, birlashtirib boʻlmaydi');
    if (drop.user_id && !keep.user_id) [keep, drop] = [drop, keep]; // oʻquvchi kartasi qoladi
    await fold(keep, drop); await audit(actor, 'lid_birlashtirish', `${keep.name} + ${drop.name}`);
    return { id: keep.id };
  });
}
export async function deleteLead(actor, id) {
  const l = await getLead(actor, id);
  if (actor.role !== 'founder') throw new Err('Ruxsat yoʻq', 403);
  if (l.enrollment_id) throw new Err('Toʻlovi bor lidni oʻchirib boʻlmaydi');
  await q('delete from leads where id=$1', [id]); await audit(actor, 'lid_ochirish', l.name);
}
export async function today(actor) {
  const last = Object.fromEntries((await q(`select distinct on (m.lead_id) m.lead_id, m.body from messages m join leads l on l.id=m.lead_id where m.dir='in' and l.waiting_since is not null and ($1::int is null or l.owner_id=$1) order by m.lead_id, m.id desc`, [mine(actor)])).map(r => [r.lead_id, r.body]));
  const can = new Set((await q(`select lead_id from lead_channels where channel in ('tg','ig','email')`)).map(r => r.lead_id));
  return (await listLeads(actor, { state: 'today' })).map(l => ({ ...l, last: last[l.id] || null, can: can.has(l.id) })).filter(l => !['won', 'lost'].includes(l.kind) && (l.waiting_since || l.late || (l.next_at && new Date(l.next_at) < endOfDay())))
    .sort((a, b) => rank(a) - rank(b) || new Date(a.waiting_since || a.next_at || 0) - new Date(b.waiting_since || b.next_at || 0));
}
const rank = l => l.waiting_since ? 0 : l.late ? 1 : 2;
/** Toshkent vaqti (UTC+5, yozgi vaqt yoʻq) boʻyicha kun oxiri. */
export const endOfDay = (now = Date.now()) => new Date((Math.floor((now + 18e6) / 864e5) + 1) * 864e5 - 18e6);

/** Eslatma ish vaqtiga tushsin: 9:00–19:00 Toshkent, daqiqasi 30 ga karrali. */
export function workTime(t) {
  const d = new Date(Math.ceil(t / 18e5) * 18e5 + 18e6), h = d.getUTCHours();
  if (h >= 19) { d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(10, 0, 0, 0); } else if (h < 9) d.setUTCHours(10, 0, 0, 0);
  return new Date(d - 18e6);
}
/** Kanaldan kelgan xabar: kartani topadi yoki yaratadi. */
export async function inbound({ channel, source = channel, external_id, name, phone: ph, email = null, body, message_id = null, course_id = null }) {
  return tx(async () => {
    if (external_id) await q('select pg_advisory_xact_lock(hashtext($1))', [channel + ':' + external_id]);
    if (message_id && await one('select 1 from messages where channel=$1 and external_id=$2', [channel, message_id])) return null;
    let id = external_id && (await one('select lead_id from lead_channels where channel=$1 and external_id=$2', [channel, external_id]))?.lead_id;
    let fresh = false;
    if (!id) {
      const r = await createLead(null, { name, phone: ph, email, course_id, source });
      id = r.id; fresh = !r.old;
      if (external_id) await q('insert into lead_channels values($1,$2,$3)', [channel, external_id, id]);
    }
    if (!fresh) await wake(id);
    const held = ['tg', 'ig'].includes(channel) && await holds(id, fresh, str(body));
    const m = await one(`insert into messages(lead_id,channel,dir,body,external_id) values($1,$2,'in',$3,$4) returning id`, [id, channel, str(body) || '…', message_id]);
    await q(held ? 'update leads set waiting_since=null where id=$1 and $2' : 'update leads set waiting_since=coalesce(waiting_since,now()) where id=$1', held ? [id, fresh] : [id]);
    await q(`update runs r set status='stopped', note='Mijoz javob berdi' from automations a where a.id=r.automation_id and a.stop_on_reply and r.lead_id=$1 and r.status='wait' and r.created_at<now()`, [id]);
    await q(`update leads set stage_id=(select id from stages f where f.pipeline_id=s.pipeline_id and f.kind='open' order by position,id limit 1) from stages s where leads.id=$1 and s.id=leads.stage_id and s.kind='lost'`, [id]);
    const w = await one('select owner_id,name from leads where id=$1', [id]);
    if (!held) await notify(w.owner_id ?? await staff('head', 'founder'), { kind: 'lead', title: fresh ? `Yangi lid: ${w.name}` : `${w.name} yozdi`, body: str(body), link: 'lead-' + id });
    return { id, fresh, held, message: m.id };
  });
}
export const sys = (lead_id, body) => q(`insert into messages(lead_id,channel,dir,body) values($1,'sys','sys',$2)`, [lead_id, body]);

/* ---------- Qoʻngʻiroqlar ---------- */
export async function listCalls(actor) {
  return q(`select c.id,c.lead_id,c.dir,c.missed,c.seconds,c.result,c.score,c.created_at,c.record_url is not null rec,l.name from calls c join leads l on l.id=c.lead_id
    where ($1::int is null or l.owner_id=$1) order by c.created_at desc, c.id desc limit 100`, [mine(actor)]);
}
export const RESULTS = { interested: ['Qiziqdi', 24], again: ['Qayta qoʻngʻiroq', 24], noanswer: ['Koʻtarmadi', 3] };
export async function callResult(actor, id, { result, seconds = 0 }) {
  const r = need(RESULTS[result], 'Natija notoʻgʻri');
  await getLead(actor, id);
  return tx(async () => {
    // Telefoniya yozib boʻlgan qoʻngʻiroqni ikkinchi marta yaratmaymiz
    const c = await one(`update calls set result=$2, user_id=$3 where id=(select id from calls where lead_id=$1 and dir='out' and result is null and created_at>now()-interval '30 minutes' order by id desc limit 1) returning id`, [id, r[0], actor.id]);
    if (!c) await q(`insert into calls(lead_id,dir,seconds,result,user_id) values($1,'out',$2,$3,$4)`, [id, Math.min(36000, Math.max(0, Math.round(seconds) || 0)), r[0], actor.id]);
    const next = workTime(Date.now() + r[1] * 36e5);
    await q('update leads set next_at=$2, waiting_since=null where id=$1', [id, next]);
    if (result === 'interested') await advance(id);
    return { next_at: next };
  });
}

/* ---------- Toʻlov va ruxsat ---------- */
export const courseLessons = async (course_id, all = false) => {
  const r = await q(`select l.*, m.title module_title, m.opens_at, m.bonus, dense_rank() over(order by m.position,m.id)-1 module from lessons l join modules m on m.id=l.module_id
    where m.course_id=$1 and (l.published or $2) order by m.position,m.id,l.position,l.id`, [course_id, all]);
  return r;
};
const ENR = `select e.*, c.title course, u.name, u.phone, u.last_seen, ${PAID} paid from enrollments e join courses c on c.id=e.course_id join users u on u.id=e.user_id`;
export async function enrollmentAccess(id) {
  const e = need(await one(`${ENR} where e.id=$1`, [id]), 'Topilmadi', 404);
  return access(e, await courseLessons(e.course_id), await setting('rules'));
}
export async function myEnrollments(user_id) { return q(`${ENR} where e.user_id=$1 order by e.id`, [user_id]); }

/** Toʻlov: hisob va kurs yoʻq boʻlsa yaratadi, bosqich va muddatni yangilaydi. */
export async function addPayment(actor, lead_id, { amount, method = 'Naqd' }) {
  return tx(async () => {
    const l = await getLead(actor, lead_id);
    need(l.course_id, 'Avval kursni tanlang'); need(l.phone, 'Avval telefon raqamini kiriting');
    if (!['Naqd', 'Karta', 'Payme', 'Click', 'Uzum', 'Oʻtkazma'].includes(method)) throw new Err('Toʻlov usuli notoʻgʻri');
    await q('select id from leads where id=$1 for update', [lead_id]);
    const u = await one(`insert into users(phone,name,role) values($1,$2,'student') on conflict(phone) do update set phone=excluded.phone returning id`, [l.phone, l.name]);
    await q('update leads set user_id=$2 where id=$1', [lead_id, u.id]);
    const e = await one(`insert into enrollments(user_id,lead_id,course_id,price) values($1,$2,$3,$4) on conflict(user_id,course_id) do update set lead_id=coalesce(enrollments.lead_id,excluded.lead_id) returning id`, [u.id, lead_id, l.course_id, l.price]);
    const r = await settle(e.id, { amount, method, created_by: actor.id });
    await audit(actor, 'tolov', `${l.name}: ${som(amount)}, ${method}`);
    return r;
  });
}
export async function settle(enrollment_id, { amount, method, provider_id = null, created_by = null }) {
  return tx(async () => {
    await q('select id from enrollments where id=$1 for update', [enrollment_id]);
    const e = need(await one(`${ENR} where e.id=$1`, [enrollment_id]), 'Topilmadi', 404);
    const left = e.price - e.paid;
    if (!Number.isInteger(amount) || amount < 1000) throw new Err('Summa kamida 1 000 soʻm');
    if (amount > left) throw new Err(`Qoldiq ${som(left)}`);
    const p = await one('insert into payments(enrollment_id,amount,method,provider_id,created_by) values($1,$2,$3,$4,$5) returning id', [enrollment_id, amount, method, provider_id, created_by]);
    const full = amount === left;
    await q(`update enrollments set due_at=$2 where id=$1`, [enrollment_id, full ? null : new Date(Date.now() + 30 * 864e5)]);
    if (e.lead_id) {
      // Karta boshqa kursning yangi savdosida boʻlsa, uning bosqichi oʻzgarmaydi
      if (await one('select 1 from leads where id=$1 and course_id=$2', [e.lead_id, e.course_id])) {
        await q('update leads set next_at=$2, waiting_since=null where id=$1', [e.lead_id, full ? null : workTime(Date.now() + 29 * 864e5)]);
        await toKind(e.lead_id, full ? 'won' : 'pay');
      }
      await sys(e.lead_id, `${som(amount)} toʻlandi`);
      await emit('paid', e.lead_id);
      if (provider_id) await notify([(await one('select owner_id from leads where id=$1', [e.lead_id])).owner_id, ...await staff('founder')], { kind: 'pay', title: `${e.name} ${som(amount)} toʻladi`, body: `${method}, ${e.course}`, link: 'lead-' + e.lead_id, key: 'pay' + p.id });
    }
    return { payment_id: p.id, access: await enrollmentAccess(enrollment_id) };
  });
}
export async function refund(payment_id) {
  return tx(async () => {
    const p = await one('update payments set refunded_at=now() where id=$1 and refunded_at is null returning *', [payment_id]);
    if (!p) return;
    const e = await one('update enrollments set due_at=now() where id=$1 returning lead_id,course_id', [p.enrollment_id]);
    if (e.lead_id) { if (await one('select 1 from leads where id=$1 and course_id=$2', [e.lead_id, e.course_id])) await toKind(e.lead_id, 'pay'); await sys(e.lead_id, `${som(p.amount)} qaytarildi`); }
  });
}
export async function setOverride(actor, enrollment_id, v) {
  if (!['', 'open', 'close'].includes(v)) throw new Err('Qiymat notoʻgʻri');
  const e = need(await one('update enrollments e set override=$2 from users u where e.id=$1 and u.id=e.user_id returning u.name', [enrollment_id, v]), 'Topilmadi', 404);
  await audit(actor, 'ruxsat', `${e.name}: ${{ '': 'toʻlovga qarab', open: 'ochiq', close: 'yopiq' }[v]}`);
  return enrollmentAccess(enrollment_id);
}
export async function debts() {
  return (await q(`select * from (${ENR}) x where paid<price order by due_at nulls last`)).map(e => ({ id: e.id, lead_id: e.lead_id, name: e.name, course: e.course, paid: e.paid, price: e.price, due_at: e.due_at, left: e.price - e.paid, late: e.due_at ? Math.max(0, Math.floor((Date.now() - new Date(e.due_at)) / 864e5)) : 0 })).sort((a, b) => b.late - a.late);
}
export async function students() {
  const rows = await q(`select x.*, (select title from groups g where g.id=x.group_id) grp, (select count(*) from progress p join lessons l on l.id=p.lesson_id join modules m on m.id=l.module_id where p.user_id=x.user_id and m.course_id=x.course_id and l.published)::int done from (${ENR}) x order by x.last_seen nulls first, x.name`);
  const rules = await setting('rules'), cache = {};
  return Promise.all(rows.map(async e => ({ id: e.id, user_id: e.user_id, name: e.name, course: e.course, course_id: e.course_id, group_id: e.group_id, group: e.grp, override: e.override, due_at: e.due_at, done: e.done, last_seen: e.last_seen, access: access(e, await (cache[e.course_id] ??= courseLessons(e.course_id)), rules) })));
}

/* ---------- Hisobot ---------- */
const LOCAL = `now() at time zone 'Asia/Tashkent'`, MSTART = `date_trunc('month', ${LOCAL})`;
const MON = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
const tk = (y, m, d = 1) => new Date(Date.UTC(y, m, d) - 18e6);
const dayOf = (v, m) => { if (!/^\d{4}-\d\d-\d\d$/.test(v || '') || isNaN(new Date(v))) throw new Err(m); return new Date(v + 'T00:00:00+05:00'); };
/** from, to: YYYY-MM-DD, ikkalasi ham kiradi. Berilmasa shu oy, oʻtgan oyning shu kunigacha boʻlgan qismi bilan solishtiriladi. */
export async function report({ from, to, pipeline_id = null } = {}) {
  let a, b, pa, pb, edges, names;
  if (from || to) {
    a = dayOf(from, 'Boshlanish sanasini tanlang'); b = new Date(+dayOf(to, 'Tugash sanasini tanlang') + 864e5);
    if (b <= a) throw new Err('Tugash sanasi boshlanishidan keyin boʻlsin'); if (b - a > 1100 * 864e5) throw new Err('Koʻpi bilan 3 yil');
    pb = a; pa = new Date(2 * a - b); edges = []; names = [];
    if (b - a <= 62 * 864e5) for (let t = +a; t < +b; t += 7 * 864e5) { edges.push(new Date(t)); const x = new Date(t + 18e6).toISOString(); names.push(`${x.slice(8, 10)}.${x.slice(5, 7)}`); }
    else for (let [y, m] = from.split('-').map(Number); tk(y, m - 1) < b; m++) { edges.push(m === Number(from.split('-')[1]) && y === Number(from.slice(0, 4)) ? a : tk(y, m - 1)); const x = new Date(Date.UTC(y, m - 1, 1)).toISOString(); names.push(MON[m - 1 - 12 * Math.floor((m - 1) / 12)]); }
  } else {
    ({ a, b, pa, pb } = await one(`select ${MSTART} at time zone 'Asia/Tashkent' a, now()+interval '1 day' b, (${MSTART}-interval '1 month') at time zone 'Asia/Tashkent' pa, least(${LOCAL}-interval '1 month',${MSTART}) at time zone 'Asia/Tashkent' pb`));
    edges = [0, 1, 2, 3, 4].map(i => new Date(+a + i * 7 * 864e5)); names = edges.map((_, i) => `${i + 1}-hafta`);
  }
  const sums = new Map((await q(`select width_bucket(created_at,$3::timestamptz[]) b, sum(amount) s from payments where refunded_at is null and created_at>=$1 and created_at<$2 group by 1`, [a, b, edges])).map(r => [r.b, Number(r.s)]));
  const bars = names.map((t, i) => ({ t, sum: sums.get(i + 1) || 0 }));
  const total = (x, y) => one(`select (select coalesce(sum(amount),0) from payments where refunded_at is null and created_at>=$1 and created_at<$2) revenue,
    (select count(*)::int from enrollments e where created_at>=$1 and created_at<$2 and exists(select 1 from payments p where p.enrollment_id=e.id and refunded_at is null)) sales,
    (select count(*)::int from leads where created_at>=$1 and created_at<$2) leads`, [x, y]);
  const now = await total(a, b), prev = await total(pa, pb);
  const sources = await q(`select coalesce(l.source,'manual') source, count(*)::int n from enrollments e left join leads l on l.id=e.lead_id where e.created_at>=$1 and e.created_at<$2 and exists(select 1 from payments p where p.enrollment_id=e.id and refunded_at is null) group by 1 order by 2 desc`, [a, b]);
  const sellers = (await q(`select u.id, u.name, u.plan, (select count(*)::int from leads l where l.owner_id=u.id and l.created_at>=$1 and l.created_at<$2) leads, coalesce(k.n,0) calls,
    (select count(*)::int from enrollments e join leads l on l.id=e.lead_id where l.owner_id=u.id and e.created_at>=$1 and e.created_at<$2 and exists(select 1 from payments p where p.enrollment_id=e.id and refunded_at is null)) sales,
    (select count(*)::int from tasks t join leads l on l.id=t.lead_id where coalesce(t.user_id,l.owner_id)=u.id and t.done_at>=$1 and t.done_at<$2) tasks,
    (select coalesce(sum(p.amount),0) from payments p join enrollments e on e.id=p.enrollment_id join leads l on l.id=e.lead_id where l.owner_id=u.id and p.refunded_at is null and p.created_at>=$1 and p.created_at<$2) revenue
    from users u left join (select coalesce(c.user_id,l.owner_id) id, count(*)::int n from calls c join leads l on l.id=c.lead_id where c.created_at>=$1 and c.created_at<$2 group by 1) k on k.id=u.id where u.role='seller' and u.active order by revenue desc, u.name`, [a, b])).map(s => ({ ...s, revenue: Number(s.revenue) }));
  const lost = await q(`select coalesce(lost_reason,'Boshqa') name, count(*)::int n from leads l join stages s on s.id=l.stage_id where s.kind='lost' and l.created_at>=$1 and l.created_at<$2 group by 1 order by 2 desc`, [a, b]);
  // Voronka: shu davrda kelgan lidlardan nechtasi har bosqichga yetgan
  const pipe = pipeline_id || (await one('select id from pipelines where not archived order by position,id limit 1')).id;
  const funnel = await q(`select s.id,s.name,count(r.id)::int n from stages s left join (select l.id, greatest(case when c.kind<>'lost' and c.pipeline_id=$3 then c.position else 0 end, coalesce((select max(x.position) from stage_log g join stages x on x.id=g.stage_id where g.lead_id=l.id and x.pipeline_id=$3 and x.kind<>'lost'),0)) pos
      from leads l join stages c on c.id=l.stage_id where c.pipeline_id=$3 and l.created_at>=$1 and l.created_at<$2) r on r.pos>=s.position where s.pipeline_id=$3 and s.kind<>'lost' group by s.id order by s.position,s.id`, [a, b, pipe]);
  const week = Math.floor((new Date(Date.now() + 18e6).getUTCDate() - 1) / 7);
  return { month: !from, prev, sellers, lost, week, ...now, bars, weeks: bars.map(x => x.sum), funnel, pipeline_id: pipe, sources: sources.map(s => ({ name: SOURCES[s.source] || s.source, n: s.n })) };
}
/** Sotuvchilarning oylik rejasi: {id: soʻm} */
export async function savePlans(actor, plans) {
  for (const [id, v] of Object.entries(plans || {})) { if (!/^\d+$/.test(id) || !Number.isInteger(v) || v < 0 || v > 1e12) throw new Err('Reja notoʻgʻri'); await q(`update users set plan=$2 where id=$1 and role='seller'`, [id, v]); }
  await audit(actor, 'reja', 'Sotuvchilar rejasi');
}
export async function overview() {
  const r = await report(), plan = (await setting('plan')).month;
  const late = (await debts()).filter(d => d.late > 0).length;
  const stuck = await q(`select coalesce(u.name,'Hech kim') name, count(*)::int n from leads l join stages s on s.id=l.stage_id left join users u on u.id=l.owner_id where l.waiting_since<now()-interval '30 minutes' and s.kind not in ('won','lost') group by 1 order by 2 desc`);
  return { ...r, plan, late, stuck, reviews: (await one(`select count(*)::int n from submissions where status='wait'`)).n, approvals: await q(`select id,summary,via,created_at from approvals where status='wait' and created_at>now()-interval '7 days' order by id`) };
}

/* ---------- CRM tuzilmasi: voronka, maydon, teg, kompaniya ---------- */
export async function schema() {
  return {
    pipelines: await q(`select p.id,p.name,p.archived,(select json_agg(json_build_object('id',s.id,'name',s.name,'kind',s.kind) order by s.position,s.id) from stages s where s.pipeline_id=p.id) stages from pipelines p order by p.position,p.id`),
    fields: await q('select id,name,type,options,from_stage from fields order by position,id'),
    templates: await q('select id,title,body from templates order by title,id'),
    docs: await q('select id,title from doc_templates order by id'),
    sources: SOURCES,
    tags: (await q('select t, count(*) from leads, unnest(tags) t group by t order by 2 desc, 1 limit 100')).map(r => r.t),
    courses: await q('select id,title,price from courses where published order by id'),
    sellers: await q(`select id,name,plan from users where role='seller' and active order by name`),
    lost: LOST,
  };
}
/** Voronkani butunicha saqlaydi. stages: ekrandagi tartibda. */
export async function savePipeline(actor, { id, name, stages }) {
  return tx(async () => {
    name = need(str(name, 80), 'Voronka nomini yozing');
    if (!Array.isArray(stages) || !stages.length || stages.length > 20) throw new Err('1 dan 20 gacha bosqich boʻlsin');
    const p = id ? need(await one('update pipelines set name=$2 where id=$1 returning id', [id, name]), 'Voronka topilmadi', 404)
      : await one('insert into pipelines(name,position) values($1,(select coalesce(max(position),0)+1 from pipelines)) returning id', [name]);
    const have = await q('select * from stages where pipeline_id=$1', [p.id]), open = stages.filter(s => (s.kind || 'open') === 'open');
    need(open.length, 'Kamida bitta oddiy bosqich kerak');
    const keep = new Set(stages.map(s => s.id).filter(Boolean)), first = have.find(s => s.kind === 'open' && keep.has(s.id));
    for (const s of have) if (!keep.has(s.id) && s.kind === 'open') {
      if (await one('select 1 from leads where stage_id=$1 limit 1', [s.id])) { need(first, 'Lid bor bosqichni oʻchirib boʻlmaydi'); await q('update leads set stage_id=$2 where stage_id=$1', [s.id, first.id]); }
      await q('delete from stages where id=$1', [s.id]);
    }
    for (const [i, s] of open.entries()) {
      const n = need(str(s.name, 60), 'Bosqich nomini yozing');
      if (s.id) need(await one(`update stages set name=$3, position=$4 where id=$1 and pipeline_id=$2 and kind='open' returning id`, [s.id, p.id, n, i]), 'Bosqich topilmadi');
      else await q('insert into stages(pipeline_id,name,position) values($1,$2,$3)', [p.id, n, i]);
    }
    // Tizim bosqichlari: nomi oʻzgaradi, oʻchmaydi
    for (const [k, [kind, dflt]] of [['pay', 'Toʻlovda'], ['won', 'Oʻquvchi'], ['lost', 'Rad etdi']].entries()) {
      const n = str(stages.find(s => s.kind === kind)?.name, 60) || have.find(s => s.kind === kind)?.name || dflt;
      if (!await one('update stages set name=$3, position=$4 where pipeline_id=$1 and kind=$2 returning id', [p.id, kind, n, 100 + k])) await q('insert into stages(pipeline_id,name,position,kind) values($1,$2,$3,$4)', [p.id, n, 100 + k, kind]);
    }
    await audit(actor, 'voronka', name);
    return p.id;
  });
}
const lastPipe = async id => !await one('select 1 from pipelines where not archived and id<>$1 limit 1', [id]);
/** Arxivdagi voronka doska va tanlovlarda chiqmaydi. Kartalari qidiruvda topiladi. */
export async function archivePipeline(actor, id, on) {
  if (on && await lastPipe(id)) throw new Err('Oxirgi voronkani arxivlab boʻlmaydi');
  const p = need(await one('update pipelines set archived=$2 where id=$1 returning name', [id, !!on]), 'Voronka topilmadi', 404); await audit(actor, on ? 'voronka_arxiv' : 'voronka_qaytarish', p.name);
}
export async function deletePipeline(actor, id) {
  if (await lastPipe(id)) throw new Err('Oxirgi voronkani oʻchirib boʻlmaydi');
  if (await one('select 1 from leads l join stages s on s.id=l.stage_id where s.pipeline_id=$1 limit 1', [id])) throw new Err('Avval lidlarni boshqa voronkaga oʻtkazing');
  const p = await one('delete from pipelines where id=$1 returning name', [id]); await audit(actor, 'voronka_ochirish', p?.name || '');
}
export async function saveField(actor, { id, name, type, options = [], from_stage = null }) {
  name = need(str(name, 60), 'Nomini yozing');
  if (!['text', 'number', 'date', 'select'].includes(type)) throw new Err('Turini tanlang');
  options = type === 'select' ? [...new Set(options.map(o => str(o, 60)).filter(Boolean))] : [];
  if (type === 'select' && options.length < 2) throw new Err('Kamida 2 ta variant yozing');
  if (from_stage) need(await one(`select 1 from stages where id=$1 and kind<>'lost'`, [from_stage]), 'Bosqich topilmadi');
  if (id) {
    const f = need(await one('select * from fields where id=$1', [id]), 'Maydon topilmadi', 404);
    if (f.type !== type) throw new Err('Turini oʻzgartirib boʻlmaydi, yangi maydon oching');
    await q('update fields set name=$2, options=$3, from_stage=$4 where id=$1', [id, name, JSON.stringify(options), from_stage || null]);
  } else await q('insert into fields(name,type,options,from_stage,position) values($1,$2,$3,$4,(select coalesce(max(position),0)+1 from fields))', [name, type, JSON.stringify(options), from_stage || null]);
  await audit(actor, 'maydon', name);
}
export async function deleteField(actor, id) {
  await tx(async () => { await q('update leads set fields=fields-$1::text where fields ? $1::text', [String(id)]); const f = await one('delete from fields where id=$1 returning name', [id]); await audit(actor, 'maydon_ochirish', f?.name || ''); });
}
export async function companies(actor, search = '') {
  return q(`select c.id,c.name,c.phone,c.note,count(l.id)::int leads from companies c left join leads l on l.company_id=c.id and ($2::int is null or l.owner_id=$2)
    where c.name ilike $1 group by c.id having $2::int is null or count(l.id)>0 order by c.name limit 300`, ['%' + search.replace(/[%_\\]/g, '\\$&') + '%', mine(actor)]);
}
export async function saveCompany(actor, id, { name, phone: p, note }) {
  need((await companies(actor)).some(c => c.id === id), 'Kompaniya topilmadi', 404);
  await q('update companies set name=$2, phone=$3, note=$4 where id=$1', [id, need(str(name, 200), 'Nomini yozing'), p ? phone(p) : null, str(note, 2000)]);
}

/* ---------- Koʻp lid bilan ishlash ---------- */
export async function bulk(actor, { ids, owner_id, stage_id, tag, lost_reason }) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 500) throw new Err('1 dan 500 gacha lid tanlang');
  const bad = []; let ok = 0;
  for (const id of ids) {
    try {
      const patch = {};
      if (owner_id !== undefined) patch.owner_id = owner_id;
      if (stage_id !== undefined) Object.assign(patch, { stage_id, lost_reason });
      if (tag) patch.tags = [...(await getLead(actor, id)).tags, tag];
      await updateLead(actor, id, patch); ok++;
    } catch (e) { if (!(e instanceof Err)) throw e; bad.push({ id, error: e.message }); }
  }
  return { ok, bad };
}
export async function importLeads(actor, { rows, course_id = null, tag = '' }) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 3000) throw new Err('1 dan 3 000 gacha qator boʻlsin');
  if (course_id) need(await one('select 1 from courses where id=$1', [course_id]), 'Kurs topilmadi');
  const r = { added: 0, dup: 0, bad: [] };
  for (const [i, x] of rows.entries()) {
    let ph; try { ph = phone(x.phone); } catch { r.bad.push({ row: i + 1, name: str(x.name, 80), error: 'Telefon notoʻgʻri' }); continue; }
    const c = await createLead(null, { name: x.name || '+' + ph, phone: ph, course_id, source: 'manual' });
    if (c.old) { r.dup++; continue; }
    await q('update leads set waiting_since=null, next_at=now(), tags=$2 where id=$1', [c.id, tag ? [str(tag, 40)] : []]); r.added++;
  }
  await audit(actor, 'import', `${r.added} qoʻshildi, ${r.dup} takror, ${r.bad.length} xato`);
  return r;
}
/** Excel formulasi sifatida ishlab ketmasin. */
const cell = v => { v = v instanceof Date ? v.toISOString().slice(0, 16).replace('T', ' ') : Array.isArray(v) ? v.join(', ') : String(v ?? ''); if (/^[=+\-@\t\r]/.test(v) && !/^\+?\d+$/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
const EXPORT = {
  lidlar: [['Ism', 'Telefon', 'Email', 'Kurs', 'Bosqich', 'Manba', 'Sotuvchi', 'Teglar', 'Toʻlagan', 'Rad sababi', 'Qoʻshilgan'], a => listLeads(a, { limit: 1e6 }).then(l => l.map(x => [x.name, x.phone, x.email, x.course, x.stage, SOURCES[x.source], x.owner, x.tags, x.paid, x.lost_reason, x.created_at]))],
  tolovlar: [['Sana', 'Oʻquvchi', 'Telefon', 'Kurs', 'Summa', 'Usul', 'Holat'], () => payments(100000).then(l => l.map(x => [x.created_at, x.name, x.phone, x.course, x.amount, x.method, x.refunded_at ? 'Qaytarilgan' : 'Qabul qilingan']))],
  oquvchilar: [['Ism', 'Kurs', 'Koʻrgan', 'Jami', 'Ochiq', 'Holat', 'Oxirgi kirish'], () => students().then(l => l.map(x => [x.name, x.course, x.done, x.access.n, x.access.open, x.access.why, x.last_seen]))],
};
export async function exportCsv(actor, kind) {
  const e = need(Object.hasOwn(EXPORT, kind) && EXPORT[kind], 'Topilmadi', 404), rows = await e[1](actor);
  await audit(actor, 'eksport', `${kind}: ${rows.length} qator`);
  return '\ufeff' + [e[0], ...rows].map(r => r.map(cell).join(',')).join('\r\n');
}
export const payments = (limit = 300) => q(`select p.id,p.amount,p.method,p.created_at,p.refunded_at,p.provider_id is not null online,u.name,u.phone,c.title course,e.lead_id from payments p join enrollments e on e.id=p.enrollment_id join users u on u.id=e.user_id join courses c on c.id=e.course_id order by p.created_at desc, p.id desc limit $1`, [limit]);
export async function refundManual(actor, id) {
  const p = need(await one('select p.*,u.name from payments p join enrollments e on e.id=p.enrollment_id join users u on u.id=e.user_id where p.id=$1', [id]), 'Toʻlov topilmadi', 404);
  if (p.refunded_at) throw new Err('Bu toʻlov qaytarilgan');
  if (p.provider_id) throw new Err(`${p.method} toʻlovini ${p.method} kabinetidan qaytaring. Bu yerda oʻzi yangilanadi.`);
  await refund(id); await audit(actor, 'tolov_qaytarish', `${p.name}: ${som(p.amount)}`);
}
export async function setDue(actor, enrollment_id, date) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date || '') || isNaN(new Date(date))) throw new Err('Sanani tanlang');
  const e = need(await one('update enrollments e set due_at=$2 from users u where e.id=$1 and u.id=e.user_id and e.price>(select coalesce(sum(amount),0) from payments where enrollment_id=e.id and refunded_at is null) returning u.name,e.lead_id', [enrollment_id, new Date(date + 'T23:59:00+05:00')]), 'Qarzi yoʻq oʻquvchi');
  await audit(actor, 'tolov_muddati', `${e.name}: ${date}`);
  return enrollmentAccess(enrollment_id);
}
export async function searchAll(actor, s) {
  if (s.length < 2) return { leads: [], students: [] };
  const crm = ['seller', 'head', 'founder'].includes(actor.role), cur = ['curator', 'founder'].includes(actor.role);
  return { leads: crm ? (await listLeads(actor, { search: s, limit: 8 })).map(l => ({ id: l.id, name: l.name, sub: [l.stage, l.course].filter(Boolean).join(', ') })) : [],
    students: cur ? await q(`select e.id,u.name,c.title sub from enrollments e join users u on u.id=e.user_id join courses c on c.id=e.course_id where u.name ilike $1 order by u.name limit 8`, ['%' + s.replace(/[%_\\]/g, '\\$&') + '%']) : [] };
}
/** Asoschi uchun boshlash roʻyxati. */
export async function setupSteps() {
  const h = async (t, sql) => ({ ...t, done: !!await one(sql) });
  return [await h({ t: 'Kurs va dars qoʻshing', h: 'kurslar' }, 'select 1 from lessons where published limit 1'), await h({ t: 'Sotuvchi yoki kurator qoʻshing', h: 'jamoa' }, `select 1 from users where role in ('seller','head','curator') and active limit 1`),
    await h({ t: 'Mijozlar yozadigan Telegram botni ulang', h: 'sozlama/ulanish' }, `select 1 from integrations where key='tg'`), await h({ t: 'Lid manbasini ulang: Instagram yoki sayt', h: 'sozlama/ulanish' }, `select 1 from integrations where key in ('ig','web','meta') limit 1`),
    await h({ t: 'Onlayn toʻlovni ulang: Payme, Click yoki Uzum', h: 'sozlama/ulanish' }, `select 1 from integrations where key in ('payme','click','uzum') limit 1`), await h({ t: 'Oylik reja qoʻying', h: 'sozlama/reja' }, `select 1 from settings where key='plan' and (value->>'month')::bigint>0`)];
}
