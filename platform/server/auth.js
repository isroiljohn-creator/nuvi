import crypto from 'node:crypto';
import { q, one } from './db.js';
import { Err, need, hash, token, same, phone } from './util.js';
import { config, telegram, sendSms } from './integrations.js';
import { allow } from './products.js';

const DAYS = 30;
export async function issueCode(ph) {
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  await q(`insert into login_codes values($1,$2,now()+interval '10 minutes',0) on conflict(phone) do update set code_hash=$2, expires_at=excluded.expires_at, tries=0`, [ph, hash(ph + code)]);
  return code;
}
const toLog = async ph => { console.log(`Asoschining kirish kodi: ${await issueCode(ph)} (10 daqiqa ishlaydi)`); return { sent: 'log' }; };
export async function startLogin(raw, product = null) {
  const ph = phone(raw);
  const u = need(await one('select * from users where phone=$1 and active', [ph]), 'Bu raqam roʻyxatda yoʻq', 404);
  allow(product, u.role);
  if (process.env.DEV_LOGIN === '1') return { sent: 'dev', code: await issueCode(ph) };
  const tg = await config('login');
  if (tg && u.telegram_id) {
    try { await sendCode(tg, u); return { sent: 'telegram' }; }
    catch (e) { console.error('kirish kodi', e.message); if (u.role === 'founder') return toLog(ph); throw new Err('Telegram javob bermadi, birozdan keyin urining', 502); }
  }
  if (await config('sms')) { await sendSms(ph, `nuvi kirish kodi: ${await issueCode(ph)}`); return { sent: 'sms' }; }
  if (tg) return { sent: 'link', url: `https://t.me/${tg.username}?start=kirish` };
  // Birinchi kirish: bot ham, SMS ham yoʻq. Kod faqat server jurnaliga yoziladi, uni loyiha egasi koʻradi
  if (u.role === 'founder') return toLog(ph);
  throw new Err('Kod yuborish hali ulanmagan', 503);
}
export const sendCode = async (tg, u) => telegram(tg.token, 'sendMessage', { chat_id: u.telegram_id, text: `Kirish kodi: ${await issueCode(u.phone)}\n10 daqiqa ishlaydi. Hech kimga bermang.` });

export async function verifyLogin(raw, code, agent = '') {
  const ph = phone(raw);
  const c = await one('update login_codes set tries=tries+1 where phone=$1 and expires_at>now() and tries<5 returning *', [ph]);
  if (!c) throw new Err('Kod eskirgan. Yangisini oling.');
  if (!same(c.code_hash, hash(ph + String(code).trim()))) throw new Err('Kod notoʻgʻri');
  await q('delete from login_codes where phone=$1', [ph]);
  const u = need(await one('select * from users where phone=$1 and active', [ph]), 'Ruxsat yoʻq', 403);
  const t = token();
  await q(`insert into sessions(token_hash,user_id,expires_at,agent) values($1,$2,now()+interval '${DAYS} days',$3)`, [hash(t), u.id, String(agent).slice(0, 300)]);
  return { token: t, user: u };
}
export const COOKIE = 'nuvi';
export const cookieOpts = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: DAYS * 864e5, path: '/' });
export async function sessionUser(req) {
  const t = req.cookies?.[COOKIE]; if (!t) return null;
  const u = await one('select u.*, s.token_hash session_hash from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now() and u.active', [hash(t)]);
  if (u && (!u.last_seen || Date.now() - u.last_seen > 3e5)) { await q('update users set last_seen=now() where id=$1', [u.id]); await q('update sessions set seen_at=now() where token_hash=$1', [u.session_hash]); }
  return u || null;
}
/** Rol tekshiruvi har bir soʻrovda serverda. */
export const role = (...roles) => async (req, res, next) => {
  req.user = req.user || await sessionUser(req);
  if (!req.user) return res.status(401).json({ error: 'Qaytadan kiring' });
  if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Ruxsat yoʻq' });
  next();
};
