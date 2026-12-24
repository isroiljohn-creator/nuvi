// Savolli bot: mijozga tugmali savol beradi, javobni kartaga yozadi, oxirida sotuvchiga topshiradi. Telegram va Instagram.
import { q, one, tx } from './db.js';
import { Err, need, str, phone } from './util.js';
import { notify, staff } from './bus.js';

const BOT = { id: null, role: 'founder', via: 'Bot' }, IDLE = 30;
/** Bogʻlanishlar toʻgʻri boʻlsagina saqlanadi: yoʻq savolga olib boradigan javob qolmaydi. */
export async function saveBot(actor, { id, name, start = 'new', word = '', active = true, nodes }) {
  name = need(str(name, 80), 'Nomini yozing');
  if (!['new', 'word'].includes(start)) throw new Err('Qachon boshlanishini tanlang');
  word = start === 'word' ? need(words(str(word, 200)).join(', '), 'Kalit soʻzni yozing') : '';
  if (!Array.isArray(nodes) || !nodes.length || nodes.length > 30) throw new Err('1 dan 30 gacha qadam boʻlsin');
  const ids = nodes.map(n => String(n.id)), fields = (await q('select id from fields')).map(f => String(f.id));
  if (new Set(ids).size !== ids.length || !ids.every(i => /^\w{1,12}$/.test(i))) throw new Err('Qadam notoʻgʻri');
  const to = v => { v = String(v ?? ''); if (v && !ids.includes(v)) throw new Err('Javob oʻchirilgan savolga olib boryapti'); return v; };
  const clean = nodes.map((n, i) => {
    const at = `${i + 1}-qadam`, text = need(str(n.text, 1000), `${at}: matnini yozing`), o = { id: String(n.id), kind: n.kind, text };
    if (n.kind === 'end') return o;
    if (n.kind === 'phone') return { ...o, to: to(n.to) };
    const save = String(n.save ?? ''); if (save && !['name', 'course', ...fields].includes(save)) throw new Err(`${at}: maydon topilmadi`);
    if (n.kind === 'text') return { ...o, save, to: to(n.to) };
    if (n.kind !== 'choice') throw new Err(`${at}: turini tanlang`);
    const options = (Array.isArray(n.options) ? n.options : []).map(x => ({ t: str(x.t, 20), tag: str(x.tag, 40), to: to(x.to) })).filter(x => x.t);
    if (!options.length || options.length > 10) throw new Err(`${at}: 1 dan 10 gacha javob yozing`);
    if (new Set(options.map(x => low(x.t))).size !== options.length) throw new Err(`${at}: javoblar takrorlangan`);
    return { ...o, save, options };
  });
  if (clean[0].kind === 'end') throw new Err('Bot savoldan boshlansin');
  const v = [name, start, word, !!active, JSON.stringify(clean)];
  const r = id ? need(await one('update bots set name=$1,start=$2,word=$3,active=$4,nodes=$5 where id=$6 returning id', [...v, id]), 'Topilmadi', 404) : await one('insert into bots(name,start,word,active,nodes) values($1,$2,$3,$4,$5) returning id', v);
  await q('insert into audit(user_id,via,action,detail) values($1,$2,$3,$4)', [actor.id, 'web', 'bot', name]);
  return r;
}
export const listBots = () => q(`select b.*, (select count(*)::int from bot_runs r where r.bot_id=b.id) runs, (select count(*)::int from bot_runs r where r.bot_id=b.id and status='done') done from bots b order by id`);
export async function deleteBot(id) { for (const r of await q(`select lead_id from bot_runs where bot_id=$1 and status='on'`, [id])) await finish(r.lead_id, 'stop'); await q('delete from bots where id=$1', [id]); }

const low = s => String(s).trim().toLowerCase().replace(/[ʻʼ'‘’`]/g, '');
const words = s => [...new Set(s.split(',').map(w => w.trim()).filter(Boolean))];
const parts = s => low(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ');
async function pick(text, fresh) {
  const all = await q('select * from bots where active order by id'), t = ` ${parts(text)} `;
  return all.find(b => b.start === 'word' && words(b.word).some(w => parts(w) && t.includes(` ${parts(w)} `))) || (fresh ? all.find(b => b.start === 'new') : null) || null;
}
const running = lead_id => one(`select 1 from bot_runs where lead_id=$1 and status='on'`, [lead_id]);
/** Bot gaplashayotgan yoki boshlaydigan boʻlsa, sotuvchi hozircha bezovta qilinmaydi. */
export const holds = async (lead_id, fresh, text) => !!(await running(lead_id) || await pick(text, fresh));
export { running };

/** sent: mijoz Telegram tugmasi bilan yuborgan, tasdiqlangan oʻz raqami. */
export async function onMessage(lead_id, { text = '', sent = null, fresh = false } = {}) {
  const core = await import('./core.js');
  const step = await tx(async () => {
    const r = await one(`select r.*, b.nodes from bot_runs r join bots b on b.id=r.bot_id where r.lead_id=$1 and r.status='on' for update of r`, [lead_id]);
    if (!r) {
      const b = await pick(text, fresh); if (!b) return null;
      await q('insert into bot_runs(bot_id,lead_id,node) values($1,$2,$3)', [b.id, lead_id, b.nodes[0].id]);
      return { say: b.nodes[0] };
    }
    const n = r.nodes.find(n => n.id === r.node); if (!n) return { end: 'done' };
    let val = str(text, 500), o = null, ph = sent;
    if (n.kind === 'choice') { o = n.options.find(x => low(x.t) === low(val)) || n.options[/^\d{1,2}$/.test(val) ? val - 1 : -1]; if (!o) return miss(r, n, 'Pastdagi javoblardan birini tanlang.'); val = o.t; }
    if (n.kind === 'phone' && !ph) { try { ph = phone(val); } catch { return miss(r, n, 'Raqamni toʻliq yozing. Masalan: 90 123 45 67'); } }
    let id = lead_id;
    if (ph) {
      val = '+' + ph; const other = !sent && await one('select 1 from leads where phone=$1 and id<>$2', [ph, id]);
      // Qoʻlda yozilgan raqam tasdiqlanmagan: boshqa odamning kartasiga qoʻshilib ketmasin
      if (other) await core.sys(id, `Mijoz yozgan raqam: ${val}. Bu raqam boshqa kartada bor, tekshirib birlashtiring.`);
      else { if (sent) await core.sys(id, `Raqamini yubordi: ${val}`); id = await core.setPhone(id, ph); }
    }
    await keep(core, id, n, val, o);
    const next = r.nodes.find(x => x.id === (o ? o.to : n.to));
    await q(`update bot_runs set answers=answers||$2::jsonb, miss=0, node=coalesce($3,node), updated_at=now() where id=$1`, [r.id, JSON.stringify([val]), next?.id ?? null]);
    return { id, say: next, end: !next || next.kind === 'end' ? 'done' : null };
  });
  if (!step) return false;
  const id = step.id || lead_id;
  if (step.say) try { await ask(id, step.say, step.hint); } catch (e) { console.error('bot', e.message); step.end = 'error'; }
  if (step.end) await finish(id, step.end);
  return true;
}
async function miss(r, n, hint) {
  if (r.miss) return { end: 'done' }; // ikkinchi marta ham tushunmasak, odamga beramiz
  await q('update bot_runs set miss=1, updated_at=now() where id=$1', [r.id]); return { say: n, hint };
}
async function keep(core, id, n, val, o) {
  const patch = {}, l = await one('select tags,course_id,user_id from leads where id=$1', [id]);
  if (o?.tag && !l.tags.includes(o.tag)) patch.tags = [...l.tags, o.tag];
  if (n.save === 'name') patch.name = val;
  else if (n.save === 'course') { const c = !l.user_id && (await q('select id,title from courses where published order by id')).find(c => low(c.title).startsWith(low(val))); if (c) patch.course_id = c.id; }
  else if (n.save) patch.fields = { [n.save]: val };
  for (const [k, v] of Object.entries(patch)) try { await tx(() => core.updateLead(BOT, id, { [k]: v })); } catch (e) { if (!(e instanceof Err)) throw e; } // maydonga mos kelmasa, javob yozishmada qoladi
}
async function ask(id, n, hint) {
  const { sendToLead } = await import('./hooks.js'), l = await one('select id,name from leads where id=$1', [id]);
  await sendToLead(null, l, hint || n.text.replaceAll('{ism}', l.name.split(' ')[0]), null, { keys: n.options?.map(o => o.t) || [], contact: n.kind === 'phone' });
}
/** Suhbat sotuvchiga oʻtadi. left: mijoz savolga javob bermay ketdi. */
async function finish(id, status) {
  const r = await one(`update bot_runs set status=$2, updated_at=now() where lead_id=$1 and status='on' returning answers`, [id, status]); if (!r) return;
  const l = status === 'left' ? await one('update leads set next_at=least(coalesce(next_at,now()),now()) where id=$1 returning name,owner_id', [id]) : await one('update leads set waiting_since=coalesce(waiting_since,now()) where id=$1 returning name,owner_id', [id]);
  await notify(l.owner_id ?? await staff('head', 'founder'), { kind: 'lead', title: status === 'left' ? `${l.name} bot savoliga javob bermadi` : `Yangi lid: ${l.name}`, body: r.answers.join(', '), link: 'lead-' + id });
}
/** Sotuvchi oʻzi yozsa, bot jim turadi. */
export const hush = lead_id => q(`update bot_runs set status='stop', updated_at=now() where lead_id=$1 and status='on'`, [lead_id]);
export async function botTimeouts() { for (const r of await q(`select lead_id from bot_runs where status='on' and updated_at<now()-interval '${IDLE} minutes'`)) await finish(r.lead_id, 'left'); }
