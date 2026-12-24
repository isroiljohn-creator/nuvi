// Tashqi xizmatlar. Kalitlar bazada shifrlangan holda turadi (APP_SECRET).
import { q, one } from './db.js';
import { Err, need, seal, open, token, str } from './util.js';

const F = (key, label, secret = true) => ({ key, label, secret });
export const SERVICES = {
  tg: { name: 'Telegram bot', fields: [F('token', 'BotFather bergan token. Bot boshqa dasturda ishlamasin')] },
  ig: { name: 'Instagram', fields: [F('token', 'Instagram access token'), F('app_secret', 'Ilova maxfiy kaliti (App secret)')], hook: '/hooks/instagram', verify: true },
  meta: { name: 'Meta reklama formasi', fields: [F('token', 'Sahifa access token'), F('app_secret', 'Ilova maxfiy kaliti (App secret)')], hook: '/hooks/meta', verify: true },
  amo: { name: 'amoCRM', fields: [F('domain', 'Manzil, masalan kompaniya.amocrm.ru', false), F('token', 'Uzoq muddatli token')] },
  sendly: { name: 'Sendly', fields: [], auto: true, hook: '/hooks/sendly' },
  web: { name: 'Sayt', fields: [], auto: true },
  pbx: { name: 'OnlinePBX', fields: [F('domain', 'Domen, masalan nuvi.onpbx.ru', false), F('api_key', 'API kalit')], hook: '/hooks/pbx' },
  payme: { name: 'Payme', fields: [F('merchant', 'Kassa ID', false), F('key', 'Kassa kaliti')], hook: '/hooks/payme' },
  click: { name: 'Click', fields: [F('service_id', 'Service ID', false), F('merchant_id', 'Merchant ID', false), F('secret', 'Secret key')], hook: '/hooks/click' },
  uzum: { name: 'Uzum Bank', fields: [F('service_id', 'Service ID', false), F('login', 'Webhook login', false), F('password', 'Webhook parol')], hook: '/hooks/uzum' },
  email: { name: 'Email', fields: [F('user', 'Email manzil', false), F('pass', 'Ilova paroli'), F('smtp', 'SMTP server, masalan smtp.gmail.com', false), F('imap', 'IMAP server, masalan imap.gmail.com', false)] },
  sms: { name: 'SMS (Eskiz)', fields: [F('email', 'Email', false), F('password', 'Parol')] },
  drm: { name: 'Video DRM (VdoCipher)', fields: [F('secret', 'API secret key')] },
  stt: { name: 'Qoʻngʻiroqni matnga aylantirish (ElevenLabs)', fields: [F('key', 'ElevenLabs API kaliti')] },
  s3: { name: 'Zaxira xotira (S3)', fields: [F('endpoint', 'Endpoint, https:// bilan', false), F('region', 'Region, masalan auto', false), F('bucket', 'Bucket nomi', false), F('key', 'Access key ID', false), F('secret', 'Secret access key')] },
  ai: { name: 'AI ustoz (Claude)', fields: [F('key', 'Claude API kaliti')] },
};
export const base = () => (process.env.PUBLIC_URL || 'http://localhost:' + (process.env.PORT || 3000)).replace(/\/$/, '');
/** Umumiy bot: boshqa dasturda ishlab turgan bot. Tokeni va xabarlari oʻzida qoladi, u bizga faqat kirish raqamini uzatadi va biz bergan matnni yuboradi. */
export const relay = () => process.env.TG_RELAY_URL && process.env.TG_RELAY_KEY ? { token: 'relay', shared: true, hook: process.env.TG_RELAY_KEY, username: process.env.TG_RELAY_BOT || 'nuvi_ai' } : null;
export async function config(key) {
  if (key === 'login') return relay() || config('tg'); // kirish kodi va bildirishnoma boti
  const r = await one('select config from integrations where key=$1', [key]);
  if (r) return open(r.config);
  if (key === 'ai' && process.env.ANTHROPIC_API_KEY) return { key: process.env.ANTHROPIC_API_KEY };
  return null;
}
export async function http(url, { json, form, data, headers = {}, method, timeout = 10000 } = {}) {
  const r = await fetch(url, { method: method || (json || form || data ? 'POST' : 'GET'), signal: AbortSignal.timeout(timeout),
    headers: { ...(json ? { 'content-type': 'application/json' } : {}), ...headers }, body: json ? JSON.stringify(json) : form ? new URLSearchParams(form) : data });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Err('Xizmat javob bermadi', 502), { detail: d, code: r.status });
  return d;
}
export const markOk = key => q('update integrations set last_error=null, error_at=null where key=$1 and last_error is not null', [key]);
export const markBad = (key, e) => q('update integrations set last_error=$2, error_at=now() where key=$1', [key, String(e?.detail?.description || e?.detail?.error?.message || e?.message || e).slice(0, 200)]);
const TG = () => process.env.TELEGRAM_API || 'https://api.telegram.org';
const viaRelay = (method, json) => { if (method !== 'sendMessage' || json instanceof FormData) throw new Err('Bu bot orqali faqat matn yuboriladi'); return http(`${process.env.TG_RELAY_URL.replace(/\/$/, '')}/nuvi/sendMessage`, { json, headers: { 'x-nuvi-key': process.env.TG_RELAY_KEY } }); };
export const telegram = async (tok, method, json) => tok === 'relay' ? viaRelay(method, json) : http(`${TG()}/bot${tok}/${method}`, json instanceof FormData ? { data: json, timeout: 60000 } : { json });
export const telegramFile = async (tok, file_id) => `${TG()}/file/bot${tok}/${(await telegram(tok, 'getFile', { file_id })).result.file_path}`;

export async function list() {
  const rows = await q('select key,config,last_error,error_at from integrations'), have = Object.fromEntries(rows.map(r => [r.key, open(r.config)]));
  return Object.entries(SERVICES).map(([key, s]) => {
    const c = have[key];
    const o = { key, name: s.name, fields: s.fields, on: !!c || (key === 'ai' && !!process.env.ANTHROPIC_API_KEY) };
    if (c && s.hook) o.hook = base() + s.hook + (['pbx', 'sendly'].includes(key) ? '/' + c.hook : '');
    const bad = rows.find(r => r.key === key); if (bad?.last_error) Object.assign(o, { error: bad.last_error, error_at: bad.error_at });
    if (c && s.verify) o.verify = c.verify;
    if (c && key === 'tg') o.bot = c.username;
    if (key === 'tg' && relay()) o.login = relay().username;
    if (c && key === 'web') o.code = `<script src="${base()}/form.js" data-key="${c.key}"></script>`;
    return o;
  });
}
export async function connectService(key, input) {
  const s = need(SERVICES[key], 'Bunday ulanish yoʻq', 404), c = {};
  for (const f of s.fields) c[f.key] = need(str(input?.[f.key], 2000), `${f.label}: toʻldiring`);
  if (key === 'web') c.key = token(12);
  if (key === 'pbx') c.hook = token(18);
  if (key === 'sendly') c.hook = token(24);
  if (key === 'ig' || key === 'meta') c.verify = token(12);
  if (key === 'tg') {
    let me; try { me = await telegram(c.token, 'getMe', {}); } catch { throw new Err('Telegram bu tokenni qabul qilmadi'); }
    // Boshqa dasturda ishlayotgan botni tortib olmaymiz: u yerda xabarlar toʻxtab qoladi
    const at = (await telegram(c.token, 'getWebhookInfo', {}).catch(() => null))?.result?.url;
    if (at && new URL(at).pathname !== '/hooks/telegram') throw new Err(`Bu bot boshqa dasturga ulangan: ${new URL(at).host}`);
    c.username = me.result.username; c.hook = token(24);
    if (base().startsWith('https')) await telegram(c.token, 'setWebhook', { url: base() + '/hooks/telegram', secret_token: c.hook, allowed_updates: ['message'] });
  }
  if (key === 'amo') await (await import('./amo.js')).check(c);
  if (key === 's3') await (await import('./backup.js')).checkS3(c);
  if (key === 'email') await (await import('./mail.js')).check(c);
  await q('insert into integrations(key,config) values($1,$2) on conflict(key) do update set config=$2, updated_at=now(), last_error=null, error_at=null', [key, seal(c)]);
}
export async function disconnectService(key) {
  const c = await config(key);
  if (key === 'tg' && c) await telegram(c.token, 'deleteWebhook', {}).catch(() => {});
  await q('delete from integrations where key=$1', [key]);
}

let sms = null;
export async function sendSms(phone, message) {
  const c = await config('sms'); if (!c) return false;
  if (!sms || sms.email !== c.email || sms.at < Date.now() - 20 * 864e5) {
    const d = await http('https://notify.eskiz.uz/api/auth/login', { form: { email: c.email, password: c.password } });
    sms = { email: c.email, at: Date.now(), token: d.data.token };
  }
  try { await http('https://notify.eskiz.uz/api/message/sms/send', { form: { mobile_phone: phone, message, from: '4546' }, headers: { authorization: 'Bearer ' + sms.token } }); }
  catch (e) { sms = null; throw e; }
  return true;
}
/** OnlinePBX: avval xodim telefoni, keyin mijozniki jiringlaydi. */
export async function pbxCall(from, to) {
  const c = await config('pbx'); if (!c || !from) return false;
  const root = `https://api2.onlinepbx.ru/${encodeURIComponent(c.domain)}`;
  const a = await http(root + '/auth.json', { form: { auth_key: c.api_key } });
  await http(root + '/call/now.json', { form: { from, to }, headers: { 'x-pbx-authentication': `${a.data.key_id}:${a.data.key}` } });
  return true;
}
