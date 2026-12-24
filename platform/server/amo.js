// amoCRM’dan koʻchirish: server oʻzi oladi, amoCRM’da hech narsa oʻzgarmaydi. Bir odam bitta karta boʻladi. Qayta yurgizsa, faqat yangilari qoʻshiladi.
import { q, one, tx } from './db.js';
import { Err, need, open, phone, seal, som, str, token as rnd } from './util.js';
import { audit } from './core.js';
import { base, config, markOk } from './integrations.js';
import { home } from './products.js';

const wait = ms => new Promise(r => setTimeout(r, ms)), low = s => str(s, 200).toLowerCase();
export function host(raw) {
  const h = str(raw, 200).toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, ''), d = h.includes('.') ? h : h + '.amocrm.ru';
  if (!/^[a-z0-9-]+\.(amocrm\.(ru|com)|kommo\.com)$/.test(d)) throw new Err('amoCRM manzili notoʻgʻri. Masalan: kompaniya.amocrm.ru'); return d;
}
async function call(c, path, tries = 0) {
  let r; try { r = await fetch(`${process.env.AMO_API || 'https://' + c.domain}/api/v4/${path}`, { headers: { authorization: 'Bearer ' + c.token }, redirect: 'manual', signal: AbortSignal.timeout(40000) }); }
  catch (e) { if (tries < 5) { await wait(2000 * (tries + 1)); return call(c, path, tries + 1); } throw new Err('amoCRM javob bermayapti. Birozdan keyin davom ettiring.'); }
  if (r.status === 204) return null;
  if (r.status === 401) throw new Err('amoCRM tokeni notoʻgʻri yoki muddati tugagan');
  if ([402, 403].includes(r.status)) throw new Err('amoCRM ruxsat bermadi. Obuna faolligini va token huquqlarini tekshiring.');
  if ((r.status === 429 || r.status >= 500) && tries < 6) { await wait((process.env.AMO_API ? 5 : 1500) * 2 ** tries); return call(c, path, tries + 1); }
  if (!r.ok) throw new Err(`amoCRM xatosi: HTTP ${r.status}`);
  return r.json();
}
export const check = async c => { c.domain = host(c.domain); const a = await call(c, 'account'); c.name = str(a?.name, 120); };
/** Hamma sahifa. amoCRM sekundiga 7 tagacha soʻrovga ruxsat beradi. */
async function* pages(c, path, key) {
  for (let p = 1; ; p++) {
    const d = await call(c, `${path}${path.includes('?') ? '&' : '?'}limit=250&page=${p}`), l = d?._embedded?.[key] || []; if (l.length) yield l;
    if (!d?._links?.next || !l.length) return; await wait(process.env.AMO_API ? 0 : 170);
  }
}

/* ---------- Tokensiz ulash: amoCRM integratsiyani oʻzi ochadi, kalitini serverga yuboradi ---------- */
const PEND = 30 * 6e4, root = () => process.env.AMO_API || 'https://www.amocrm.ru', back = () => base() + '/hooks/amo/ok';
const put = c => q('insert into integrations(key,config) values($1,$2) on conflict(key) do update set config=$2, updated_at=now(), last_error=null, error_at=null', ['amo', seal(c)]);
/** Baza bir marta alohida koʻchirilgan (har bitim alohida karta). Bu yoʻl uni takrorlab yubormasin. */
const once = async () => { if (await load('amo_import')) throw new Err('amoCRM bazasi allaqachon koʻchirilgan'); };
export async function authUrl(actor) {
  await once();
  if (!base().startsWith('https') && !process.env.AMO_API) throw new Err('Bu usul faqat https manzilda ishlaydi');
  const state = rnd(24); await save('amo_auth', { state, at: Date.now(), user: actor.id });
  const p = new URLSearchParams({ state, name: 'nuvi CRM', description: 'Lid va mijozlarni nuvi CRM’ga koʻchirish', redirect_uri: back(), secrets_uri: base() + '/hooks/amo/secrets' }); p.append('scopes[]', 'crm');
  return { url: `${root()}/oauth/?${p}` };
}
const pending = async state => { const a = await load('amo_auth'); return a && str(state, 100) === a.state && Date.now() - a.at < PEND ? a : null; };
/** amoCRM yangi ochilgan integratsiyaning kalitlarini yuboradi. */
export async function secrets(b) {
  const a = await pending(b?.state); if (!a || !b.client_id || !b.client_secret) { console.error('amo kalit', a ? 'maydon: ' + Object.keys(b || {}).join() : 'state mos emas'); return false; }
  await save('amo_auth', { ...a, keys: seal({ id: str(b.client_id, 200), secret: str(b.client_secret, 500) }) }); return true;
}
const grant = async (domain, body) => {
  const r = await fetch(`${process.env.AMO_API || 'https://' + domain}/oauth2/access_token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, redirect_uri: back() }), redirect: 'manual', signal: AbortSignal.timeout(20000) }), d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) { console.error('amo token', r.status, str(d.hint || d.title || d.detail, 200)); throw new Err('amoCRM ruxsatni tasdiqlamadi. Qayta urinib koʻring.'); }
  return { token: d.access_token, refresh: d.refresh_token, exp: Date.now() + (Number(d.expires_in) || 86400) * 1000 };
};
/** Asoschi «Ruxsat berish»ni bosgach qaytadi: ulaydi va koʻchirishni boshlaydi. */
export async function finish({ state, code, referer, error }) {
  const to = home('CRM') + '/#sozlama/amo', bad = async m => { await save('amo_job', { status: 'error', error: m, n: {}, beat: Date.now() }); return to; };
  let a = await pending(state); if (!a) return to; if (error || !code) return bad('amoCRM’da ruxsat berilmadi.');
  for (let i = 0; i < 30 && !a?.keys; i++) { await wait(process.env.AMO_API ? 20 : 500); a = await pending(state); } // kalitlar biroz keyin kelishi mumkin
  if (!a?.keys) return bad('amoCRM kalitlarni yubormadi. Qayta urinib koʻring.');
  try {
    const domain = host(referer), k = open(a.keys), c = { domain, id: k.id, secret: k.secret, ...await grant(domain, { client_id: k.id, client_secret: k.secret, grant_type: 'authorization_code', code: str(code, 5000) }) };
    await check(c); await put(c); await q(`delete from settings where key='amo_auth'`); await start({ id: a.user });
  } catch (e) { if (!(e instanceof Err)) console.error('amo', e); return bad(e instanceof Err ? e.message : 'Kutilmagan xato. Qayta urinib koʻring.'); }
  return to;
}
async function renew(c) { if (!c.refresh || c.exp - Date.now() > 36e5) return c; Object.assign(c, await grant(c.domain, { client_id: c.id, client_secret: c.secret, grant_type: 'refresh_token', refresh_token: c.refresh })); await put(c); return c; }

/* ---------- Holat ---------- */
const load = async k => (await one('select value from settings where key=$1', [k]))?.value || null;
const save = (k, v) => q('insert into settings values($1,$2) on conflict(key) do update set value=$2', [k, v]);
export async function state() { const c = await config('amo'), j = await load('amo_job'); if (j?.status === 'run' && Date.now() - j.beat > 120000) j.status = 'stuck'; return { on: !!c, domain: c?.domain, name: c?.name, job: j, cards: (await one(`select count(*)::int n from leads where source='amo'`)).n }; }
let busy = false;
export async function start(actor) {
  await once();
  let c = need(await config('amo'), 'Avval amoCRM’ni ulang'); if (busy || (await state()).job?.status === 'run') throw new Err('Koʻchirish ketyapti');
  c = await renew(c);
  busy = true; const j = { status: 'run', step: 'Zaxira nusxa olinyapti', beat: Date.now(), at: Date.now(), n: {} }; await save('amo_job', j);
  const tell = async (step, n = {}) => { j.step = step; Object.assign(j.n, n); j.beat = Date.now(); await save('amo_job', j); };
  const go = (async () => {
    try { if (!process.env.AMO_API) await (await import('./backup.js')).run(); await move(c, tell); j.status = 'done'; j.step = ''; await markOk('amo'); await audit(actor, 'amo', `${j.n.cards || 0} ta karta koʻchdi`); }
    catch (e) { console.error('amo', e); j.status = 'error'; j.error = e instanceof Err ? e.message : 'Kutilmagan xato. Davom ettirib koʻring.'; }
    finally { busy = false; j.beat = Date.now(); await save('amo_job', j).catch(() => {}); }
  })();
  if (process.env.AMO_API) await go;
}
/** Koʻchirilgan, hali toʻlov qilmagan kartalarni olib tashlaydi. */
export async function undo(actor) {
  if (busy || (await state()).job?.status === 'run') throw new Err('Avval koʻchirish tugasin');
  return tx(async () => {
    const n = (await q(`delete from leads where source='amo' and user_id is null returning id`)).length, m = await load('amo_map');
    await q(`delete from lead_channels where channel='amo'`); await q(`delete from messages where channel='amo'`); await q(`delete from calls where provider_id like 'amo:%'`); await q(`delete from tasks where ext like 'amo:%'`);
    for (const id of Object.values(m?.pipes || {})) if (!await one('select 1 from leads l join stages s on s.id=l.stage_id where s.pipeline_id=$1 limit 1', [id]) && (await one('select count(*)::int n from pipelines')).n > 1) await q('delete from pipelines where id=$1', [id]);
    await q(`delete from settings where key in ('amo_map','amo_job')`); await audit(actor, 'amo_bekor', `${n} ta karta`); return { n };
  });
}

/* ---------- Koʻchirish ---------- */
const cf = x => (x.custom_fields_values || []).map(f => ({ name: str(f.field_name, 60), code: f.field_code, type: f.field_type, v: (f.values || []).map(v => f.field_type === 'date' || f.field_type === 'birthday' ? new Date(v.value * 1000 + 18e6).toISOString().slice(0, 10) : f.field_type === 'date_time' ? new Date(v.value * 1000 + 18e6).toISOString().slice(0, 16).replace('T', ' ') : typeof v.value === 'object' ? '' : String(v.value ?? '')).filter(Boolean) })).filter(f => f.v.length);
const tidy = p => { try { return phone(p); } catch { return null; } };
const day = s => new Date(s * 1000 + 18e6).toISOString().slice(0, 10).split('-').reverse().join('.');

async function pipelines(c) {
  const m = await load('amo_map') || { pipes: {}, stages: {} }, all = (await call(c, 'leads/pipelines'))?._embedded?.pipelines || [];
  for (const p of all.sort((a, b) => a.sort - b.sort)) {
    if (m.pipes[p.id] && await one('select 1 from pipelines where id=$1', [m.pipes[p.id]])) continue;
    await tx(async () => {
      const id = m.pipes[p.id] = (await one('insert into pipelines(name,position) values($1,(select coalesce(max(position),0)+1 from pipelines)) returning id', [str(p.name, 80) || 'amoCRM'])).id, st = p._embedded?.statuses || [];
      const add = async (s, kind, pos) => { m.stages[`${p.id}:${s.id}`] = (await one('insert into stages(pipeline_id,name,position,kind) values($1,$2,$3,$4) returning id', [id, str(s.name, 60) || 'Bosqich', pos, kind])).id; };
      const open = st.filter(s => ![142, 143].includes(s.id)).sort((a, b) => a.sort - b.sort); for (const [i, s] of (open.length ? open : [{ id: 0, name: 'Yangi' }]).entries()) await add(s, 'open', i);
      await add({ id: 'pay', name: 'Toʻlovda' }, 'pay', 100); await add(st.find(s => s.id === 142) || { id: 142, name: 'Sotildi' }, 'won', 101); await add(st.find(s => s.id === 143) || { id: 143, name: 'Rad etdi' }, 'lost', 102);
      await save('amo_map', m);
    });
  }
  return { m, name: Object.fromEntries(all.flatMap(p => (p._embedded?.statuses || []).map(s => [`${p.id}:${s.id}`, all.length > 1 ? `${p.name}, ${s.name}` : s.name]))) };
}
export async function move(c, tell) {
  await tell('Voronkalar'); const { m, name: SN } = await pipelines(c);
  const users = {}; for await (const l of pages(c, 'users', 'users')) for (const u of l) users[u.id] = str(u.name, 60);
  const ours = Object.fromEntries((await q(`select id,name from users where role in ('seller','head','founder') and active`)).map(u => [low(u.name), u.id])), owner = id => ours[low(users[id] || '')] ?? null;
  const co = {}; for await (const l of pages(c, 'companies', 'companies')) for (const x of l) co[x.id] = str(x.name, 200);
  const people = new Map(); for await (const l of pages(c, 'contacts', 'contacts')) { for (const x of l) { const f = cf(x); people.set(x.id, { name: str(x.name, 120), phones: [...new Set(f.filter(y => y.code === 'PHONE').flatMap(y => y.v))], email: f.find(y => y.code === 'EMAIL')?.v[0] || null, co: x._embedded?.companies?.[0]?.id, f: f.filter(y => !['PHONE', 'EMAIL'].includes(y.code)), tags: (x._embedded?.tags || []).map(t => t.name) }); } await tell('Kontaktlar olinyapti', { contacts: people.size }); }
  const groups = new Map(); let deals = 0;
  for await (const l of pages(c, 'leads?with=contacts,loss_reason', 'leads')) {
    for (const d of l) { if (d.is_deleted) continue; deals++; const k = (d._embedded?.contacts || []).sort((a, b) => !!b.is_main - !!a.is_main)[0]?.id, key = k ? 'c' + k : 'd' + d.id;
      (groups.get(key) || groups.set(key, []).get(key)).push({ id: d.id, name: str(d.name, 120), price: Math.round(Number(d.price)) || 0, who: d.responsible_user_id, st: `${d.pipeline_id}:${d.status_id}`, pipe: d.pipeline_id, open: ![142, 143].includes(d.status_id), at: d.created_at, up: d.updated_at || d.created_at, tags: (d._embedded?.tags || []).map(t => t.name), co: d._embedded?.companies?.[0]?.id, lost: d._embedded?.loss_reason?.[0]?.name, f: cf(d) }); }
    await tell('Bitimlar olinyapti', { deals });
  }
  // Kartaning asosiy bitimi: ochigʻi, keyin eng yangisi. Raqam takror boʻlsa ham shu tartib hal qiladi
  const best = (a, b) => b.open - a.open || b.up - a.up, list = [...groups].map(([k, d]) => [k, d.sort(best)]).sort((a, b) => best(a[1][0], b[1][0]));
  // Koʻp toʻldirilgan maydonlar CRM maydoni boʻladi, qolgani karta tarixida izoh boʻlib turadi
  const seen = {}; for (const [k, [d]] of list) for (const n of new Set([...d.f, ...(people.get(+k.slice(1))?.f || [])].filter(f => f.type !== 'tracking_data').map(f => f.name))) seen[n] = (seen[n] || 0) + 1;
  const fid = {}; for (const n of Object.keys(seen).filter(n => seen[n] >= Math.max(3, list.length * .1)).sort((a, b) => seen[b] - seen[a]).slice(0, 8)) fid[n] = ((await one('select id,type from fields where lower(name)=lower($1)', [n])) || await one(`insert into fields(name,type,options,position) values($1,'text','[]',(select coalesce(max(position),0)+1 from fields)) returning id,type`, [n]));
  const cid = {}, company = async id => { const n = co[id]; if (!n) return null; return cid[n] ??= (await one('select id from companies where lower(name)=lower($1)', [n]) || await one('insert into companies(name) values($1) returning id', [n])).id; };
  const map = new Map((await q(`select external_id,lead_id from lead_channels where channel='amo'`)).map(r => [r.external_id, r.lead_id])), total = list.length; let cards = 0, merged = 0, old = 0, bad = 0;
  for (let i = 0; i < list.length; i += 200) {
    await tx(async () => {
      for (const [key, ds] of list.slice(i, i + 200)) {
        const d = ds[0], p = key[0] === 'c' ? people.get(+key.slice(1)) : null, nums = (p?.phones || []).map(tidy), ph = nums.find(Boolean) || null; let id = map.get(key), isNew = false;
        if (id) old++;
        else if (ph && (id = (await one('select id from leads where phone=$1', [ph]))?.id)) merged++;
        else {
          if (p?.phones.length && !ph) bad++;
          const fields = {}; for (const f of [...(p?.f || []), ...d.f]) if (fid[f.name]) { const v = f.v.join(', ').slice(0, 500); if (fid[f.name].type === 'text') fields[fid[f.name].id] = v; }
          const own = owner(d.who), tags = [...new Set([...d.tags, ...(p?.tags || []), ...(!own && users[d.who] ? ['amo: ' + users[d.who]] : [])].map(t => str(t, 40)).filter(Boolean))].slice(0, 20), sid = m.stages[d.st], stage = sid && await one('select id from stages where id=$1', [sid]) || await one(`select id from stages where pipeline_id=$1 and kind='open' order by position,id limit 1`, [m.pipes[d.pipe] ?? 0]) || await one(`select s.id from stages s join pipelines p on p.id=s.pipeline_id where s.kind='open' order by p.position,p.id,s.position,s.id limit 1`);
          id = (await one(`insert into leads(name,phone,email,source,owner_id,stage_id,company_id,tags,fields,price,lost_reason,created_at) values($1,$2,$3,'amo',$4,$5,$6,$7,$8,$9,$10,to_timestamp($11)) returning id`, [p?.name || d.name || (ph ? '+' + ph : 'Nomsiz'), ph, p?.email ? str(p.email, 200).toLowerCase() : null, own, stage.id, await company(d.co ?? p?.co), tags, fields, d.price >= 1000 ? d.price : null, d.st.endsWith(':143') ? str(d.lost, 100) || 'Boshqa' : null, d.at])).id;
          await q('insert into stage_log(lead_id,stage_id,at) values($1,$2,to_timestamp($3))', [id, stage.id, d.at]); isNew = true; cards++;
        }
        for (const e of [key, ...ds.map(x => 'd' + x.id)]) if (!map.has(e)) { map.set(e, id); await q(`insert into lead_channels values('amo',$1,$2) on conflict do nothing`, [e, id]); }
        const rest = [...(p?.f || []), ...d.f].filter(f => !fid[f.name] || !isNew).map(f => `${f.name}: ${f.v.join(', ')}`), info = ['amoCRM’dan koʻchdi', ...ds.map(x => `${x.name || 'Bitim'}: ${SN[x.st] || 'bosqich nomaʼlum'}${x.price ? ', ' + som(x.price) : ''}, ${day(x.at)}${x.lost ? `, sababi: ${x.lost}` : ''}`), users[d.who] && `Masʼul: ${users[d.who]}`, p?.phones.length > 1 && `Raqamlari: ${p.phones.join(', ')}`, p?.phones.length === 1 && !ph && `Yozilgan raqam: ${p.phones[0]}`, ...rest].filter(Boolean).join('\n');
        await q(`insert into messages(lead_id,channel,dir,body,external_id,created_at) values($1,'amo','sys',$2,$3,to_timestamp($4)) on conflict do nothing`, [id, info.slice(0, 8000), 'info:' + key, d.at]);
      }
    });
    await tell('Kartalar yozilyapti', { cards, merged, old, bad, left: Math.max(0, total - i - 200) });
  }
  // Izoh va qoʻngʻiroqlar
  let notes = 0, calls = 0; const seenN = new Set();
  for (const [ent, pre] of [['leads', 'd'], ['contacts', 'c']]) for await (const l of pages(c, `${ent}/notes?filter[note_type][]=common&filter[note_type][]=call_in&filter[note_type][]=call_out`, 'notes')) {
    const T = [[], [], [], []], K = [[], [], [], [], [], [], []];
    for (const n of l) {
      const id = map.get(pre + n.entity_id), p = n.params || {}; if (!id) continue;
      if (n.note_type === 'common') { const t = str(p.text, 4000); if (t) { T[0].push(id); T[1].push(t); T[2].push('n' + n.id); T[3].push(n.created_at); } continue; }
      const k = 'amo:' + str(p.uniq || n.id, 100); if (seenN.has(k)) continue; seenN.add(k); const sec = Math.min(36000, Math.max(0, Math.round(Number(p.duration)) || 0)), inb = n.note_type === 'call_in';
      [id, inb ? 'in' : 'out', inb && !sec, sec, /^https:\/\//.test(p.link || '') ? p.link : null, k, n.created_at].forEach((v, i) => K[i].push(v));
    }
    if (T[0].length) notes += (await q(`insert into messages(lead_id,channel,dir,body,external_id,created_at) select a,'amo','sys',b,c,to_timestamp(d) from unnest($1::int[],$2::text[],$3::text[],$4::bigint[]) x(a,b,c,d) on conflict do nothing returning id`, T)).length;
    if (K[0].length) calls += (await q(`insert into calls(lead_id,dir,missed,seconds,record_url,provider_id,created_at) select a,b,c,d,e,f,to_timestamp(g) from unnest($1::int[],$2::text[],$3::bool[],$4::int[],$5::text[],$6::text[],$7::bigint[]) x(a,b,c,d,e,f,g) on conflict do nothing returning id`, K)).length;
    await tell('Izoh va qoʻngʻiroqlar yozilyapti', { notes, calls });
  }
  let tasks = 0;
  for await (const l of pages(c, 'tasks?filter[is_completed]=0', 'tasks')) for (const t of l) {
    const id = map.get((t.entity_type === 'contacts' ? 'c' : 'd') + t.entity_id); if (!id || t.is_completed) continue;
    if (await one(`insert into tasks(lead_id,user_id,kind,body,due_at,ext) values($1,$2,$3,$4,to_timestamp($5),$6) on conflict(ext) do nothing returning id`, [id, owner(t.responsible_user_id), { 1: 'call', 2: 'meet' }[t.task_type_id] || 'other', str(t.text, 500), t.complete_till, 'amo:' + t.id])) tasks++;
  }
  await q(`update leads l set next_at=x.d from (select lead_id,min(due_at) d from tasks where done_at is null and ext is not null group by 1) x where x.lead_id=l.id and l.next_at is null`);
  await tell('Tugadi', { tasks, left: 0, nodeal: [...people.keys()].filter(k => !groups.has('c' + k)).length });
}
