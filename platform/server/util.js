import crypto from 'node:crypto';
export class Err extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
export const need = (v, m, s) => { if (!v) throw new Err(m, s); return v; };
export const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex');
export const token = (n = 32) => crypto.randomBytes(n).toString('base64url');
export const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
/** 901234567 yoki +998 90 123 45 67 → 998901234567 */
export function phone(v) {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  if (d.length < 11 || d.length > 15) throw new Err('Telefon raqami toʻliq emas');
  return d;
}
export const som = n => String(n).replace(/\B(?=(\d{3})+$)/g, ' ') + ' soʻm';
export const str = (v, max = 4000) => String(v ?? '').trim().slice(0, max);

const key = () => crypto.createHash('sha256').update(need(process.env.APP_SECRET, 'APP_SECRET kerak', 500)).digest();
export function seal(obj) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  return Buffer.concat([iv, c.update(JSON.stringify(obj), 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}
export function open(s) {
  const b = Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(-16));
  return JSON.parse(d.update(b.subarray(12, -16), undefined, 'utf8') + d.final('utf8'));
}
