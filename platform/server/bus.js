// Bildirishnoma: bazaga yoziladi, ochiq sahifaga darhol, Telegramga navbat bilan boradi.
import { q, one } from './db.js';
const open = new Map(); // user_id → ulanishlar
export function listen({ id: user_id, session_hash }, res) {
  res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.flushHeaders(); res.write('retry: 4000\n\n');
  const set = open.get(user_id) || open.set(user_id, new Set()).get(user_id); set.add(res);
  const t = setInterval(async () => { if (await one('select 1 from sessions where token_hash=$1', [session_hash]).catch(() => 1)) res.write(': \n\n'); else res.end(); }, 25000);
  res.on('close', () => { clearInterval(t); set.delete(res); if (!set.size) open.delete(user_id); });
}
/** Tranzaksiya yakunlanib ulgursin: biroz kutib yuboramiz. */
export const push = (user_id, event, data = {}) => { const t = setTimeout(() => { for (const r of open.get(user_id) || []) r.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }, 250); t.unref(); };
/** Bitta lid yoki sahifa boʻyicha oʻqilmagan eskisi oʻrniga yangisi turadi. key berilsa, bir marta boradi. */
export async function notify(users, { kind, title, body = '', link = '', key = null, max = 300 }) {
  for (const id of new Set([users].flat().filter(Boolean))) {
    if (!key) await q('delete from notifications where user_id=$1 and kind=$2 and link=$3 and read_at is null', [id, kind, link]);
    const r = await one(`insert into notifications(user_id,kind,title,body,link,key) values($1,$2,$3,$4,$5,$6) on conflict do nothing returning id`, [id, kind, title.slice(0, 200), body.slice(0, max), link, key]);
    if (r) push(id, 'note', { title });
  }
}
export const staff = async (...roles) => (await q('select id from users where role=any($1) and active', [roles])).map(r => r.id);
