// Telefon va brauzerga xabarnoma (Web Push). Kalitlar oʻzi yaratiladi.
import * as webpush from 'web-push';
import { q, one } from './db.js';
import { Err, seal, open } from './util.js';
import { base } from './integrations.js';

export async function keys() {
  await q('insert into settings values($1,$2) on conflict do nothing', ['vapid', JSON.stringify(seal(webpush.generateVAPIDKeys()))]);
  return open((await one(`select value from settings where key='vapid'`)).value);
}
const HOST = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[\w-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
export async function subscribe(user, s) {
  let u; try { u = new URL(s?.endpoint); } catch {}
  if (!u || u.protocol !== 'https:' || !HOST.test(u.hostname) || !/^[\w-]{20,200}$/.test(s.keys?.p256dh || '') || !/^[\w-]{10,60}$/.test(s.keys?.auth || '')) throw new Err('Bu brauzer xabarnomasi ishlamaydi');
  await q('insert into push_subs(endpoint,user_id,session_hash,keys) values($1,$2,$3,$4) on conflict(endpoint) do update set user_id=$2,session_hash=$3,keys=$4', [u.href, user.id, user.session_hash, { p256dh: s.keys.p256dh, auth: s.keys.auth }]);
}
export async function sendPush() {
  for (let i = 0; i < 30; i++) {
    const n = await one(`update notifications set push_at=now() where id=(select id from notifications n where push_at is null and read_at is null and created_at>now()-interval '1 hour' and exists(select 1 from push_subs p where p.user_id=n.user_id and p.created_at<=n.created_at) order by id limit 1 for update skip locked) returning *`);
    if (!n) return;
    const k = await keys(), b = base(), msg = JSON.stringify({ id: n.id, title: n.title, body: n.body.slice(0, 300), link: n.link.startsWith('lead-') ? 'lidlar/' + n.link.slice(5) : n.link });
    for (const s of await q('select * from push_subs where user_id=$1', [n.user_id])) try {
      const d = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: s.keys }, msg, { TTL: 3600, vapidDetails: { subject: b.startsWith('https') ? b : 'mailto:push@localhost', ...k } });
      delete d.headers['Content-Length'];
      const r = await fetch(process.env.PUSH_API || d.endpoint, { method: 'POST', headers: d.headers, body: d.body, signal: AbortSignal.timeout(8000) });
      if (r.status === 404 || r.status === 410) await q('delete from push_subs where endpoint=$1', [s.endpoint]);
      else if (!r.ok) console.error('push HTTP', r.status);
    } catch (e) { console.error('push', e.message); }
  }
}
