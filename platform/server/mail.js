import nodemailer from 'nodemailer';
import { ImapFlow } from 'imapflow';
import PostalMime from 'postal-mime';
import { config, markOk, markBad } from './integrations.js';
import { inbound } from './core.js';
import { q, one } from './db.js';
import { Err } from './util.js';

const smtp = c => nodemailer.createTransport({ host: c.smtp, port: Number(process.env.SMTP_PORT) || 465, secure: process.env.SMTP_PORT !== '2525', ignoreTLS: process.env.SMTP_PORT === '2525', auth: { user: c.user, pass: c.pass }, connectionTimeout: 10000 });
const imap = c => new ImapFlow({ host: c.imap, port: 993, secure: true, auth: { user: c.user, pass: c.pass }, logger: false });
export async function check(c) {
  try { await smtp(c).verify(); } catch { throw new Err('Pochta serveriga kirib boʻlmadi. Ilova parolini tekshiring.'); }
}
export async function sendMail(c, to, text, lead) {
  const last = await one(`select external_id from messages where lead_id=$1 and channel='email' and dir='in' order by id desc limit 1`, [lead.id]);
  const r = await smtp(c).sendMail({ from: `nuvi <${c.user}>`, to, subject: last ? 'Re: nuvi' : 'nuvi', text, ...(last ? { inReplyTo: last.external_id, references: last.external_id } : {}) });
  return r.messageId;
}
/** Bitta xat → lid. Avtojavob va ommaviy xatlar lid boʻlmaydi. */
export async function onMail(m, own) {
  if (!m.from?.address) return null;
  const from = m.from, a = from.address.toLowerCase(), h = k => (m.headers || []).find(x => x.key === k)?.value || '';
  if (a === own.toLowerCase() || /^(no-?reply|mailer-daemon|postmaster)/.test(a) || h('list-unsubscribe') || (h('auto-submitted') || 'no') !== 'no' || /bulk|list|junk/.test(h('precedence'))) return null;
  const text = (m.text || (m.html || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ')).split(/\n(?:>|On .+ wrote:|-----Original)/)[0].trim();
  return inbound({ channel: 'email', external_id: a, email: a, name: from.name || a, body: [m.subject, text].filter(Boolean).join('\n').slice(0, 4000), message_id: m.messageId });
}
let busy = false;
export async function pollMail() {
  const c = busy ? null : await config('email'); if (!c) return;
  busy = true; const cl = imap(c); cl.on('error', () => {});
  try {
    await cl.connect();
    const box = await cl.mailboxOpen('INBOX');
    const key = 'mail_uid', st = (await one('select value from settings where key=$1', [key]))?.value;
    const valid = String(box.uidValidity), user = c.user;
    // Birinchi ulanishda eski xatlarni olmaymiz
    let uid = st && st.valid === valid && st.user === user ? st.uid : box.uidNext - 1;
    const save = () => q('insert into settings values($1,$2) on conflict(key) do update set value=$2', [key, { valid, uid, user }]);
    if (box.uidNext - 1 > uid) for (const m of await cl.fetchAll(`${uid + 1}:*`, { uid: true, source: true }, { uid: true })) {
      if (m.uid <= uid) continue;
      await onMail(await PostalMime.parse(m.source), c.user); uid = m.uid; await save();
    } else await save();
    await markOk('email');
  } catch (e) { console.error('imap', e.message); await markBad('email', e).catch(() => {}); } finally { await cl.logout().catch(() => {}); busy = false; }
}
