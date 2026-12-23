import express, { Router } from 'express';
import crypto from 'node:crypto';
import cors from './cors.js';
import { rateLimit } from 'express-rate-limit';
import { q, one, tx } from './db.js';
import { Err, need, same, phone, str } from './util.js';
import { config, telegram, http, base, markOk, markBad } from './integrations.js';
import { inbound, setPhone, settle, refund, advance, createLead } from './core.js';
import { sendMail } from './mail.js';
import { notify, push } from './bus.js';
import { sendCode } from './auth.js';

export const hooks = Router();
const raw = express.json({ limit: '1mb', verify: (req, _r, buf) => { req.raw = buf; } });

/* ---------- Telegram ---------- */
hooks.post('/hooks/telegram', raw, async (req, res) => {
  const c = await config('tg');
  if (!c || !same(req.get('x-telegram-bot-api-secret-token') || '', c.hook)) return res.sendStatus(403);
  const m = req.body?.message;
  if (m?.chat?.type === 'private') await onTelegram(c, m);
  res.sendStatus(200);
});
const say = (c, chat_id, text, extra = {}) => telegram(c.token, 'sendMessage', { chat_id, text, ...extra });
async function onTelegram(c, m) {
  const chat = String(m.chat.id), name = [m.from.first_name, m.from.last_name].filter(Boolean).join(' ');
  if (m.contact) {
    // Faqat odamning oʻz raqami: birovning kontaktini yuborib kirib boʻlmaydi
    if (m.contact.user_id !== m.from.id) return say(c, chat, 'Faqat oʻz raqamingizni yuboring.');
    const ph = phone(m.contact.phone_number);
    const u = await one('update users set telegram_id=$2 where phone=$1 and active returning *', [ph, m.chat.id]);
    const ch = await one(`select lead_id from lead_channels where channel='tg' and external_id=$1`, [chat]);
    if (ch) await setPhone(ch.lead_id, ph).catch(e => console.error('setPhone', e.message));
    else if (!u || u.role === 'student') {
      const l = await one('select id from leads where phone=$1', [ph]);
      if (l) await q(`insert into lead_channels values('tg',$1,$2) on conflict do nothing`, [chat, l.id]);
    }
    await say(c, chat, 'Rahmat, raqamingiz saqlandi.', { reply_markup: { remove_keyboard: true } });
    if (u) await sendCode(c, u);
    return;
  }
  if (/^\/start kirish/.test(m.text || '')) return say(c, chat, 'Kirish kodi uchun raqamingizni yuboring.', { reply_markup: { keyboard: [[{ text: 'Raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
  const body = /^\/start/.test(m.text || '') ? 'Botni ochdi' : m.text || m.caption || (m.voice ? '[Ovozli xabar]' : m.photo ? '[Rasm]' : '[Fayl]');
  const r = await inbound({ channel: 'tg', external_id: chat, name, body, message_id: `${chat}:${m.message_id}` });
  if (r?.fresh) await say(c, chat, 'Assalomu alaykum. Savolingizni yozing, menejerimiz javob beradi.');
}

/* ---------- Instagram ---------- */
hooks.get('/hooks/instagram', async (req, res) => {
  const c = await config('ig');
  if (c && req.query['hub.mode'] === 'subscribe' && same(req.query['hub.verify_token'] || '', c.verify)) return res.type('text').send(String(req.query['hub.challenge'] ?? ''));
  res.sendStatus(403);
});
hooks.post('/hooks/instagram', raw, async (req, res) => {
  const c = await config('ig');
  const sig = c && 'sha256=' + crypto.createHmac('sha256', c.app_secret).update(req.raw || '').digest('hex');
  if (!c || !same(req.get('x-hub-signature-256') || '', sig)) return res.sendStatus(403);
  for (const e of req.body.entry || []) for (const m of e.messaging || []) {
    if (!m.message || m.message.is_echo) continue;
    const id = String(m.sender.id), known = await one(`select 1 from lead_channels where channel='ig' and external_id=$1`, [id]);
    const p = known ? {} : await http(`${IG()}/${id}?fields=name,username&access_token=${encodeURIComponent(c.token)}`).catch(() => ({}));
    await inbound({ channel: 'ig', external_id: id, name: p.name || p.username || 'Instagram mijozi', body: m.message.text || '[Rasm yoki fayl]', message_id: m.message.mid });
  }
  res.sendStatus(200);
});
const IG = () => process.env.INSTAGRAM_API || 'https://graph.instagram.com/v21.0';

/** Mijozga javob: u yozgan kanalda. */
export async function sendToLead(actor, lead, body) {
  body = need(str(body), 'Xabar yozing');
  const ch = await one(`select * from lead_channels where lead_id=$1 and channel in ('tg','ig','email') order by (select max(id) from messages m where m.lead_id=$1 and m.channel=lead_channels.channel) desc nulls last limit 1`, [lead.id]);
  if (!ch) throw new Err('Bu odam bilan yozishma yoʻq, qoʻngʻiroq qiling');
  const c = need(await config(ch.channel), 'Kanal uzilgan, Sozlamalardan ulang');
  let ext;
  try {
    if (ch.channel === 'tg') ext = `${ch.external_id}:${(await say(c, ch.external_id, body)).result.message_id}`;
    else if (ch.channel === 'email') ext = await sendMail(c, ch.external_id, body, lead);
    else ext = (await http(`${IG()}/me/messages`, { json: { recipient: { id: ch.external_id }, message: { text: body } }, headers: { authorization: 'Bearer ' + c.token } })).message_id;
    await markOk(ch.channel);
  } catch (e) { await markBad(ch.channel, e); throw new Err(ch.channel === 'email' ? 'Email yuborilmadi. Pochta sozlamasini tekshiring.' : ch.channel === 'ig' ? 'Instagram xabarni qabul qilmadi. Mijoz 24 soatdan beri yozmagan boʻlishi mumkin.' : 'Telegram xabarni qabul qilmadi. Mijoz botni bloklagan boʻlishi mumkin.', 502); }
  await tx(async () => {
    await q(`insert into messages(lead_id,channel,dir,body,external_id,author_id) values($1,$2,'out',$3,$4,$5)`, [lead.id, ch.channel, body, ext, actor?.id ?? null]);
    if (!actor) return; // avtomatik xabar odamning javobini almashtirmaydi
    await advance(lead.id);
    await q(`update leads set waiting_since=null, next_at=case when next_at is null or next_at<now() then now()+interval '1 day' else next_at end where id=$1`, [lead.id]);
  });
}

/* ---------- Meta reklama formasi ---------- */
hooks.get('/hooks/meta', async (req, res) => {
  const c = await config('meta');
  if (c && req.query['hub.mode'] === 'subscribe' && same(req.query['hub.verify_token'] || '', c.verify)) return res.type('text').send(String(req.query['hub.challenge'] ?? ''));
  res.sendStatus(403);
});
hooks.post('/hooks/meta', raw, async (req, res) => {
  const c = await config('meta'), sig = c && 'sha256=' + crypto.createHmac('sha256', c.app_secret).update(req.raw || '').digest('hex');
  if (!c || !same(req.get('x-hub-signature-256') || '', sig)) return res.sendStatus(403);
  for (const e of req.body.entry || []) for (const ch of e.changes || []) {
    const id = String(ch.value?.leadgen_id || ''); if (ch.field !== 'leadgen' || !/^\d+$/.test(id)) continue;
    const d = await http(`${process.env.META_API || 'https://graph.facebook.com/v21.0'}/${id}?access_token=${encodeURIComponent(c.token)}`).then(async d => { await markOk('meta'); return d; }, async e => { await markBad('meta', e); throw e; });
    const f = Object.fromEntries((d.field_data || []).map(x => [x.name, x.values?.[0]])), ph = f.phone_number || f.phone;
    let p = null; try { p = phone(ph); } catch {}
    await inbound({ channel: 'meta', external_id: id, name: f.full_name || f.first_name || 'Reklama mijozi', phone: p, body: Object.entries(f).map(([k, v]) => `${k}: ${v}`).join('\n') || 'Reklama formasi', message_id: id });
  }
  res.sendStatus(200);
});

/* ---------- Sayt formasi ---------- */
hooks.options('/api/public/lead', cors);
hooks.post('/api/public/lead', cors, rateLimit({ windowMs: 6e5, limit: 20, message: { error: 'Birozdan keyin urining' } }), express.json({ limit: '10kb' }), async (req, res) => {
  const c = await config('web');
  if (!c || !same(req.body?.key || '', c.key)) return res.status(403).json({ error: 'Kalit notoʻgʻri' });
  if (req.body.website) return res.json({ ok: true }); // botlar uchun tuzoq
  const course = await one('select id from courses where title=$1', [str(req.body.course, 200)]);
  await inbound({ channel: 'web', name: need(str(req.body.name, 120), 'Ismingizni yozing'), phone: phone(req.body.phone), course_id: course?.id, body: str(req.body.message, 1000) || 'Saytda ariza qoldirdi' });
  res.json({ ok: true });
});

/* ---------- OnlinePBX ---------- */
hooks.post('/hooks/pbx/:key', express.urlencoded({ extended: false }), express.json(), async (req, res) => {
  const c = await config('pbx');
  if (!c || !same(req.params.key, c.hook)) return res.sendStatus(403);
  const b = req.body || {}, ev = b.event || '';
  if (/start/.test(ev) && /in/.test(b.direction || '')) { // kiruvchi qoʻngʻiroq: kartani ekranga chiqaramiz
    let l; try { l = await one('select id,name,phone,owner_id from leads where phone=$1', [phone(b.caller)]); } catch {}
    if (l?.owner_id) push(l.owner_id, 'call', { id: l.id, name: l.name, phone: l.phone });
    return res.sendStatus(200);
  }
  if (!/end|missed/.test(ev)) return res.sendStatus(200);
  const inb = /in/.test(b.direction || '') || ev === 'call_missed';
  let ph; try { ph = phone(inb ? b.caller : b.callee); } catch { return res.sendStatus(200); }
  await tx(async () => {
    await q('select pg_advisory_xact_lock(hashtext($1))', ['pbx' + ph]);
    let l = await one('select id from leads where phone=$1', [ph]);
    const secs = Number(b.dialog_duration) || 0, missed = inb && (ev === 'call_missed' || !secs);
    if (!l && !inb) return;
    if (!l) l = await createLead(null, { name: '+' + ph, phone: ph, source: 'tel' });
    await q(`insert into calls(lead_id,dir,missed,seconds,record_url,provider_id) values($1,$2,$3,$4,$5,$6) on conflict(provider_id) do update set seconds=excluded.seconds, missed=excluded.missed, record_url=coalesce(excluded.record_url,calls.record_url)`,
      [l.id, inb ? 'in' : 'out', missed, secs, /^https:\/\//.test(b.download_url || '') ? b.download_url : null, b.uuid || null]);
    if (missed) { const w = await one('update leads set waiting_since=coalesce(waiting_since,now()) where id=$1 returning owner_id,name', [l.id]); await notify(w.owner_id, { kind: 'call', title: `Javobsiz qoʻngʻiroq: ${w.name}`, link: 'lead-' + l.id }); }
  });
  res.sendStatus(200);
});

/* ---------- Payme Merchant API ---------- */
const perr = (code, uz, data) => ({ code, message: { uz, ru: uz, en: uz }, data });
hooks.post('/hooks/payme', express.json(), async (req, res) => {
  const { id = null, method, params = {} } = req.body || {}, c = await config('payme');
  const [, pass] = Buffer.from((req.get('authorization') || '').replace(/^Basic /, ''), 'base64').toString().split(/:(.*)/s);
  if (!c || !same(pass || '', c.key)) return res.json({ id, error: perr(-32504, 'Ruxsat yoʻq') });
  if (!PAYME[method]) return res.json({ id, error: perr(-32601, 'Metod topilmadi') });
  try { res.json({ id, result: await tx(() => PAYME[method](params)) }); }
  catch (e) { if (!e.payme) console.error('payme', e); res.json({ id, error: e.payme || perr(-32400, 'Tizim xatosi') }); }
});
const fail = (...a) => { throw Object.assign(new Error('payme'), { payme: perr(...a) }); };
const order = async (p, lock) => {
  const id = Number(p.account?.order_id);
  const o = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await one(`select * from orders where id=$1 ${lock ? 'for update' : ''}`, [id]) : null;
  if (!o || o.status !== 'new') fail(-31050, 'Buyurtma topilmadi', 'order_id');
  if (p.amount !== o.amount * 100) fail(-31001, 'Summa notoʻgʻri');
  const e = await one(`select price-(select coalesce(sum(amount),0) from payments where enrollment_id=e.id and refunded_at is null) l from enrollments e where id=$1`, [o.enrollment_id]);
  if (o.amount > e.l) fail(-31050, 'Buyurtma toʻlangan', 'order_id');
  return o;
};
const ptx = async id => (await one('select * from payme_tx where id=$1 for update', [id])) || fail(-31003, 'Tranzaksiya topilmadi');
const view = t => ({ create_time: t.create_time, perform_time: t.perform_time, cancel_time: t.cancel_time, transaction: t.id, state: t.state, reason: t.reason });
const PAYME = {
  async CheckPerformTransaction(p) { await order(p); return { allow: true }; },
  async CreateTransaction(p) {
    const t = await one('select * from payme_tx where id=$1 for update', [p.id]);
    if (t) { if (t.state !== 1 || Date.now() - t.time > 432e5) fail(-31008, 'Amalni bajarib boʻlmaydi'); return view(t); }
    const o = await order(p, true);
    if (await one('select 1 from payme_tx where order_id=$1 and state=1', [o.id])) fail(-31050, 'Buyurtma toʻlanmoqda', 'order_id');
    return view(await one('insert into payme_tx(id,order_id,amount,state,time,create_time) values($1,$2,$3,1,$4,$5) returning *', [p.id, o.id, p.amount, p.time, Date.now()]));
  },
  async PerformTransaction(p) {
    const t = await ptx(p.id);
    if (t.state === 2) return view(t);
    if (t.state !== 1 || Date.now() - t.time > 432e5) fail(-31008, 'Amalni bajarib boʻlmaydi');
    const o = await one('select * from orders where id=$1 for update', [t.order_id]);
    try { await settle(o.enrollment_id, { amount: o.amount, method: 'Payme', provider_id: t.id }); } catch (e) { if (e instanceof Err) fail(-31008, e.message); throw e; }
    await q(`update orders set status='paid' where id=$1`, [o.id]);
    return view(await one('update payme_tx set state=2, perform_time=$2 where id=$1 returning *', [t.id, Date.now()]));
  },
  async CancelTransaction(p) {
    const t = await ptx(p.id);
    if (t.state < 0) return view(t);
    if (t.state === 2) { const pay = await one(`select id from payments where method='Payme' and provider_id=$1`, [t.id]); if (pay) await refund(pay.id); }
    await q(`update orders set status=$2 where id=$1`, [t.order_id, t.state === 2 ? 'refunded' : 'cancelled']);
    return view(await one('update payme_tx set state=$2, cancel_time=$3, reason=$4 where id=$1 returning *', [t.id, -t.state, Date.now(), p.reason ?? null]));
  },
  async CheckTransaction(p) { return view(await ptx(p.id)); },
  async GetStatement(p) { return { transactions: (await q('select * from payme_tx where time between $1 and $2 order by time', [p.from, p.to])).map(t => ({ ...view(t), id: t.id, time: t.time, amount: t.amount, account: { order_id: String(t.order_id) } })) }; },
};

/* ---------- Click ---------- */
hooks.post('/hooks/click', express.urlencoded({ extended: false }), async (req, res) => {
  const b = req.body || {}, c = await config('click'), out = (error, error_note, x = {}) => res.json({ click_trans_id: b.click_trans_id, merchant_trans_id: b.merchant_trans_id, error, error_note, ...x });
  const fin = b.action === '1';
  const sign = c && crypto.createHash('md5').update([b.click_trans_id, b.service_id, c.secret, b.merchant_trans_id, fin ? b.merchant_prepare_id : '', b.amount, b.action, b.sign_time].join('')).digest('hex');
  if (!c || !same(b.sign_string || '', sign) || b.service_id !== c.service_id) return out(-1, 'SIGN CHECK FAILED!');
  if (!['0', '1'].includes(b.action)) return out(-3, 'Action not found');
  await tx(async () => {
    const id = /^\d{1,9}$/.test(b.merchant_trans_id) ? Number(b.merchant_trans_id) : 0;
    const o = await one('select * from orders where id=$1 for update', [id]);
    if (!o) return out(-5, 'Order not found');
    if (Math.abs(Number(b.amount) - o.amount) > 0.01) return out(-2, 'Incorrect amount');
    if (o.status === 'paid') return out(-4, 'Already paid');
    if (!fin) {
      const t = await one('insert into click_tx(click_id,order_id) values($1,$2) on conflict(click_id) do update set order_id=click_tx.order_id returning id', [b.click_trans_id, o.id]);
      return out(0, 'Success', { merchant_prepare_id: t.id });
    }
    const t = await one('select * from click_tx where id=$1 and click_id=$2 and order_id=$3', [/^\d+$/.test(b.merchant_prepare_id) ? b.merchant_prepare_id : 0, b.click_trans_id, o.id]);
    if (!t) return out(-6, 'Transaction not found');
    if (Number(b.error) < 0 || t.state === 'cancelled') { await q(`update click_tx set state='cancelled' where id=$1`, [t.id]); return out(-9, 'Transaction cancelled'); }
    try { await settle(o.enrollment_id, { amount: o.amount, method: 'Click', provider_id: b.click_trans_id }); } catch (e) { if (e instanceof Err) return out(-7, e.message); throw e; }
    await q(`update orders set status='paid' where id=$1`, [o.id]); await q(`update click_tx set state='done' where id=$1`, [t.id]);
    out(0, 'Success', { merchant_confirm_id: t.id });
  });
});
export async function orderStatus(user_id, id) {
  return need(await one('select o.status,o.amount from orders o join enrollments e on e.id=o.enrollment_id where o.id=$1 and e.user_id=$2', [id, user_id]), 'Topilmadi', 404);
}
export async function payLink(user_id, { enrollment_id, amount, provider }) {
  const e = need(await one(`select e.id, price-(select coalesce(sum(amount),0) from payments where enrollment_id=e.id and refunded_at is null) l from enrollments e where id=$1 and user_id=$2`, [enrollment_id, user_id]), 'Topilmadi', 404);
  if (!Number.isInteger(amount) || amount < 1000 || amount > e.l) throw new Err('Summa notoʻgʻri');
  const c = need(['payme', 'click'].includes(provider) && await config(provider), 'Bu toʻlov usuli ulanmagan');
  const o = await one('insert into orders(enrollment_id,amount) values($1,$2) returning id', [e.id, amount]);
  if (provider === 'payme') return 'https://checkout.paycom.uz/' + Buffer.from(`m=${c.merchant};ac.order_id=${o.id};a=${amount * 100};c=${base()}/?order=${o.id}`).toString('base64');
  return 'https://my.click.uz/services/pay?' + new URLSearchParams({ service_id: c.service_id, merchant_id: c.merchant_id, amount, transaction_param: o.id, return_url: `${base()}/?order=${o.id}` });
}
