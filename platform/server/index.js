import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { connect, migrate, q, one } from './db.js';
import { Err, phone } from './util.js';
import { api } from './api.js';
import { hooks } from './hooks.js';
import { mcpRouter } from './mcp.js';
import { role } from './auth.js';
import { certificateView } from './learn.js';
import * as video from './video.js';
import * as ombor from './ombor.js';
import { publicDoc } from './docs.js';
import { tick, deliver, summarize } from './events.js';
import { coach } from './rop.js';
import { publicView, sweep } from './files.js';
import { daily } from './backup.js';
import { productOf, title } from './products.js';
import fs from 'node:fs';
import { pollMail } from './mail.js';
import cors from './cors.js';

const PUB = path.join(import.meta.dirname, '../public');
export function createApp() {
  const app = express();
  app.set('trust proxy', 1); app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:'], mediaSrc: ["'self'", 'blob:', ...ombor.origin()], connectSrc: ["'self'", ...ombor.origin()], frameSrc: ['https://player.vdocipher.com', 'https://www.youtube-nocookie.com', 'https://player.vimeo.com', 'https://kinescope.io'], frameAncestors: ["'none'"], objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], upgradeInsecureRequests: null } },
    crossOriginEmbedderPolicy: false, referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));
  app.use(cookieParser());
  app.get('/health', async (_q, res) => { await q('select 1'); res.send('ok'); });
  app.get('/form.js', cors, (_q, res) => res.sendFile('form.js', { root: PUB }));
  app.use(hooks);
  app.use(mcpRouter());
  app.get('/video/:token/:file', role('student'), video.serve);
  app.get('/hls.js', (_q, res) => res.sendFile('hls.light.min.js', { root: path.join(import.meta.dirname, '../node_modules/hls.js/dist'), maxAge: 864e5 }));
  app.get('/api/certificate/:code', async (req, res) => { const c = await certificateView(req.params.code); c ? res.json(c) : res.status(404).json({ error: 'Bunday sertifikat yoʻq' }); });
  app.get('/sertifikat/:code', (_q, res) => res.sendFile('certificate.html', { root: PUB }));
  app.get('/api/doc/:token', async (req, res) => { const d = await publicDoc(req.params.token); res.set('cache-control', 'no-store'); d ? res.json(d) : res.status(404).json({ error: 'Bunday hujjat yoʻq' }); });
  app.get('/hujjat/:token', (_q, res) => res.sendFile('hujjat.html', { root: PUB }));
  app.get('/maxfiylik', (_q, res) => res.sendFile('privacy.html', { root: PUB }));
  app.get('/f/:id', publicView);
  app.use('/api', api);
  const mani = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.webmanifest')));
  app.get('/manifest.webmanifest', (req, res) => { const n = title(productOf(req)); res.type('application/manifest+json').send({ ...mani, name: n, short_name: n }); });
  app.use(express.static(PUB, { maxAge: 0 }));
  app.use((_q, res) => res.status(404).sendFile('index.html', { root: PUB }));
  app.use((e, req, res, _n) => {
    if (e.code === 'LIMIT_FILE_SIZE') e = new Err(/\/files$/.test(req.path) ? 'Fayl 20 MB dan katta' : 'Video 2 GB dan katta. Kichikroq qilib yuklang.', 413);
    if (e.type === 'entity.too.large') e = new Err('Maʼlumot juda katta', 413);
    const st = e.status || (e.code === '22P02' || e.code === '22003' || e.code === '23503' ? 400 : 500);
    if (st >= 500 && !(e instanceof Err)) console.error(req.method, req.path, e);
    if (res.headersSent) return res.destroy();
    res.status(st).json({ error: e instanceof Err ? e.message : st < 500 ? 'Soʻrov notoʻgʻri' : 'Tizim xatosi. Qayta urining.', ...e.extra });
  });
  return app;
}
export async function boot() {
  if (!process.env.APP_SECRET || process.env.APP_SECRET.length < 32) throw new Error('APP_SECRET kerak (kamida 32 belgi)');
  if (process.env.NODE_ENV === 'production') {
    if (process.env.DEV_LOGIN) throw new Error('DEV_LOGIN productionda ishlamaydi');
    if (!process.env.PUBLIC_URL?.startsWith('https://')) throw new Error('PUBLIC_URL https bilan kerak');
  }
  connect(); await migrate();
  if (process.env.FOUNDER_PHONE && !await one(`select 1 from users where role='founder'`)) await q(`insert into users(phone,name,role) values($1,$2,'founder') on conflict(phone) do update set role='founder'`, [phone(process.env.FOUNDER_PHONE), process.env.FOUNDER_NAME || 'Asoschi']);
  return createApp();
}
if (process.argv[1] === import.meta.filename) {
  const app = await boot(), port = Number(process.env.PORT) || 3000;
  const srv = app.listen(port, () => console.log('nuvi: http://localhost:' + port));
  const loop = (fn, ms) => { let on = false; const t = setInterval(async () => { if (on) return; on = true; await fn().catch(e => console.error(fn.name, e.message)); on = false; }, ms); t.unref(); };
  await video.resume(); loop(async function prepare() { while (await video.prepare()); }, 5000); loop(tick, 15000); loop(pollMail, 60000); loop(deliver, 3000); loop(summarize, 20000); loop(coach, 6e4); loop(daily, 6e5);
  loop(async function clean() { await q('delete from sessions where expires_at<now()'); await q('delete from oauth_grants where expires_at<now()'); await q(`delete from notifications where created_at<now()-interval '90 days'`); await sweep(); }, 36e5);
  process.on('SIGTERM', () => { srv.close(() => process.exit(0)); setTimeout(() => srv.closeAllConnections(), 5000).unref(); });
}
