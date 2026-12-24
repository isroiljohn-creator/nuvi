import { Router, json } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { rateLimit } from 'express-rate-limit';
import { q, one } from './db.js';
import { Err, need, hash, token, str } from './util.js';
import { role, startLogin, verifyLogin, COOKIE, cookieOpts, sessionUser } from './auth.js';
import * as core from './core.js';
import * as learn from './learn.js';
import * as cohort from './cohort.js';
import * as exam from './exam.js';
import * as work from './work.js';
import * as bots from './bots.js';
import * as docs from './docs.js';
import * as amo from './amo.js';
import * as ev from './events.js';
import * as mcp from './mcp.js';
import { list, config, connectService, disconnectService, pbxCall, base } from './integrations.js';
import { sendToLead, payLink, orderStatus } from './hooks.js';
import * as ai from './ai.js';
import { listen } from './bus.js';
import { productOf, urls } from './products.js';
import * as files from './files.js';
import * as push from './push.js';
import * as backup from './backup.js';
import * as sites from './sites.js';
import cors from './cors.js';
import fsp from 'node:fs/promises';

export const api = Router();
// Interfeys fayllari oʻzgarsa, ochiq sahifalar yangilanishni taklif qiladi
const PUB = new URL('../public/', import.meta.url), VERSION = hash((await Promise.all((await fsp.readdir(PUB)).sort().map(f => fsp.readFile(new URL(f, PUB))))).join('')).slice(0, 10);
const limit = (n, m = 15) => rateLimit({ windowMs: m * 6e4, limit: n, message: { error: 'Juda koʻp urinish. Birozdan keyin qayting.' }, skip: () => process.env.DEV_LOGIN === '1' && process.env.NO_LIMIT === '1' });
const h = fn => async (req, res) => { const r = await fn(req, res); if (!res.headersSent) res.json(r ?? { ok: true }); };
const id = (req, k = 'id') => { const n = Number(req.params[k]); if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new Err('Topilmadi', 404); return n; };
const num = v => v === undefined || v === '' ? null : Number.isInteger(Number(v)) ? Number(v) : null;

/* Tashqi API: Authorization: Bearer nuvi_... */
const byKey = async (req, res, next) => {
  const t = (req.get('authorization') || '').replace(/^Bearer /, '');
  const k = t.startsWith('nuvi_') && await one('update api_keys set used_at=now() where hash=$1 returning name', [hash(t)]);
  if (!k) return res.status(401).json({ error: 'API kalit notoʻgʻri' });
  req.user = { id: null, role: 'founder', via: 'API: ' + k.name }; next();
};
api.use('/v1', limit(600), json({ limit: '100kb' }), byKey);
api.get('/v1/leads', h(req => core.listLeads(req.user, { search: str(req.query.search, 100), stage_id: num(req.query.stage_id), tag: req.query.tag || null })));
api.get('/v1/schema', h(() => core.schema()));
api.post('/v1/leads', h(req => core.createLead(req.user, { ...req.body, owner_id: undefined, source: 'api' })));
api.patch('/v1/leads/:id', h(async req => ({ id: await core.updateLead(req.user, id(req), req.body) })));
api.get('/v1/groups', h(() => cohort.groups()));
api.get('/v1/groups/:id', h(req => cohort.groupView(req.user, id(req))));

/* Ommaviy: saytlar shu yerdan tahrirlangan matnni oladi */
api.get('/site-content/:site', limit(6000), cors, h(async (req, res) => { res.set('cache-control', 'public, max-age=30'); return sites.published(req.params.site); }));

/* CSRF: begona sayt bu sarlavhani qoʻsha olmaydi */
api.use((req, res, next) => ['GET', 'HEAD'].includes(req.method) || req.get('x-nuvi') === '1' ? next() : res.status(403).json({ error: 'Ruxsat yoʻq' }));
api.use(json({ limit: '1mb' }));

api.post('/login/start', limit(10), h(req => startLogin(req.body.phone, productOf(req))));
api.post('/login/verify', limit(20), h(async (req, res) => { const r = await verifyLogin(req.body.phone, req.body.code, req.get('user-agent')); res.cookie(COOKIE, r.token, cookieOpts()); return { ok: true }; }));
api.post('/logout', h(async (req, res) => { if (req.cookies[COOKIE]) await q('delete from sessions where token_hash=$1', [hash(req.cookies[COOKIE])]); res.clearCookie(COOKIE, { path: '/' }); }));
api.get('/me', h(async req => {
  const at = { product: productOf(req), urls: urls() }, u = await sessionUser(req); if (!u) return { user: null, ...at };
  const c = { ...at };
  if (['seller', 'head', 'founder'].includes(u.role)) { c.bugun = (await core.today(u)).length; c.schema = await core.schema(); c.ishlar = await work.dueCount(u); c.views = await work.views(u); c.companies = (await one('select count(*)::int n from companies')).n; c.ai = await ai.aiOn(); }
  if (['curator', 'founder'].includes(u.role)) { c.tekshiruv = (await learn.reviews()).length; c.savollar = (await learn.questions()).length; }
  if (u.role === 'student') c.vazifalar = (await learn.homework(u)).filter(x => !x.status || x.status === 'fix').length;
  c.unread = (await one('select count(*)::int n from notifications where user_id=$1 and read_at is null', [u.id])).n;
  return { user: { id: u.id, name: u.name, role: u.role, phone: u.phone, tg: !!u.telegram_id, tg_on: u.tg_on }, v: VERSION, ...c };
}));

const any = role();
const att = multer({ dest: files.UPLOADS + '/tmp', limits: { fileSize: files.MAX, files: 1 }, fileFilter: (_r, f, cb) => { f.originalname = Buffer.from(f.originalname, 'latin1').toString('utf8'); files.allowed(f.originalname) ? cb(null, true) : cb(new Err('Bu turdagi faylni yuborib boʻlmaydi. Rasm, PDF, Word, Excel, ovoz yoki video tanlang.')); } });
api.post('/files', any, limit(120), att.single('file'), h(req => files.save({ name: need(req.file, 'Fayl tanlang').originalname, from: req.file.path, user_id: req.user.id })));
api.get('/files/:id', any, files.view);
api.get('/push', any, h(async () => ({ key: (await push.keys()).publicKey })));
api.post('/push', any, h(req => push.subscribe(req.user, req.body)));
api.post('/push/off', any, h(req => q('delete from push_subs where endpoint=$1 and user_id=$2', [str(req.body.endpoint, 1000), req.user.id]).then(() => null)));
api.get('/events', any, (req, res) => listen(req.user, res));
api.get('/notifications', any, h(req => q('select id,kind,title,body,link,read_at,created_at from notifications where user_id=$1 order by id desc limit 60', [req.user.id])));
api.post('/notifications/read', any, h(req => q('update notifications set read_at=now() where user_id=$1 and read_at is null and ($2::bigint is null or id=$2)', [req.user.id, num(req.body.id)]).then(() => null)));
api.get('/sessions', any, h(async req => (await q('select id,agent,seen_at,created_at,token_hash from sessions where user_id=$1 and expires_at>now() order by seen_at desc', [req.user.id])).map(({ token_hash, ...s }) => ({ ...s, me: token_hash === req.user.session_hash }))));
api.delete('/sessions/:id', any, h(req => q('delete from sessions where user_id=$1 and id=$2', [req.user.id, id(req)]).then(() => null)));
api.post('/sessions/others', any, h(req => q('delete from sessions where user_id=$1 and token_hash<>$2', [req.user.id, req.user.session_hash]).then(() => null)));
api.patch('/profile', any, h(async req => { if (req.body.name !== undefined) await q('update users set name=$2 where id=$1', [req.user.id, need(str(req.body.name, 120), 'Ismingizni yozing')]); if (typeof req.body.tg_on === 'boolean') await q('update users set tg_on=$2 where id=$1', [req.user.id, req.body.tg_on]); }));
api.get('/telegram-link', any, h(async () => { const c = need(await config('login'), 'Telegram bot hali ulanmagan'); return { url: `https://t.me/${c.username}?start=kirish` }; }));
api.get('/search', any, h(req => core.searchAll(req.user, str(req.query.q, 100))));

/* ---------- CRM ---------- */
const crm = role('seller', 'head', 'founder'), lead = role('head', 'founder'), boss = role('founder'), cur = role('curator', 'founder'), stu = role('student');
api.get('/today', crm, h(req => core.today(req.user)));
api.get('/leads', crm, h(req => core.listLeads(req.user, { search: str(req.query.q, 100), owner: num(req.query.owner), pipeline_id: num(req.query.pipeline), tag: str(req.query.tag, 40) || null, company_id: num(req.query.company), source: str(req.query.source, 20) || null, state: str(req.query.state, 10) || null, per: 100 })));
api.post('/leads', crm, h(req => core.createLead(req.user, { name: need(str(req.body.name), 'Ismni yozing'), phone: req.body.phone, course_id: req.body.course_id, pipeline_id: req.body.pipeline_id })));
api.post('/leads/bulk', crm, h(req => core.bulk(req.user, req.body)));
api.post('/leads/import', boss, h(req => core.importLeads(req.user, req.body)));
api.get('/leads/:id', crm, h(async req => ({ ...await core.leadThread(req.user, id(req)), ai: await ai.aiOn() })));
api.patch('/leads/:id', crm, h(async req => ({ id: await core.updateLead(req.user, id(req), req.body) })));
api.delete('/leads/:id', boss, h(req => core.deleteLead(req.user, id(req))));
api.post('/leads/:id/message', crm, h(async req => sendToLead(req.user, await core.getLead(req.user, id(req)), req.body.text, req.body.file_id ? String(req.body.file_id) : null)));
api.post('/leads/:id/merge', crm, h(req => core.mergeLeads(req.user, id(req), Number(req.body.with))));
api.post('/leads/:id/note', crm, h(async req => { await core.getLead(req.user, id(req)); await core.sys(id(req), `${req.user.name}: ${need(str(req.body.text), 'Izoh yozing')}`); }));
api.post('/leads/:id/payment', crm, h(req => core.addPayment(req.user, id(req), req.body)));
api.post('/leads/:id/call', crm, h(async req => { const l = await core.getLead(req.user, id(req)); need(l.phone, 'Telefon raqami yoʻq'); return { phone: l.phone, pbx: await pbxCall(req.user.ext, l.phone) }; }));
api.post('/leads/:id/call-result', crm, h(req => core.callResult(req.user, id(req), req.body)));
api.post('/leads/:id/suggest', crm, limit(60), h(async req => { const d = await core.leadThread(req.user, id(req)); return ai.suggest({ lead: d.lead, courses: await q('select title,price from courses where published'), log: d.log.filter(m => m.t === 'msg' && m.dir !== 'sys').slice(-20) }); }));
api.get('/chats', crm, h(req => q(`select l.id,l.name,l.waiting_since,m.channel,m.body,m.created_at from leads l join lateral (select * from messages where lead_id=l.id and dir<>'sys' order by id desc limit 1) m on true where ($1::int is null or l.owner_id=$1) order by m.created_at desc, m.id desc limit 200`, [req.user.role === 'seller' ? req.user.id : null])));
api.get('/calls', crm, h(req => core.listCalls(req.user)));
api.get('/calls/:id/audio', crm, async (req, res) => {
  const c = need(await one('select c.record_url from calls c join leads l on l.id=c.lead_id where c.id=$1 and ($2::int is null or l.owner_id=$2)', [id(req), req.user.role === 'seller' ? req.user.id : null]), 'Topilmadi', 404);
  const r = await fetch(need(c.record_url, 'Yozuv yoʻq', 404), { signal: AbortSignal.timeout(20000) });
  if (!r.ok || !/audio|octet/.test(r.headers.get('content-type') || '')) throw new Err('Yozuv ochilmadi', 502);
  res.set({ 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=3600' }); Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
});
api.get('/companies', crm, h(req => core.companies(req.user, str(req.query.q, 100))));
api.patch('/companies/:id', crm, h(req => core.saveCompany(req.user, id(req), req.body)));
api.get('/tasks', crm, h(req => work.listTasks(req.user, { done: req.query.done === '1', who: num(req.query.who) })));
api.post('/leads/:id/tasks', crm, h(req => work.addTask(req.user, id(req), req.body)));
api.post('/tasks/:id/done', crm, h(req => work.doneTask(req.user, id(req), req.body.result)));
api.delete('/tasks/:id', crm, h(req => work.deleteTask(req.user, id(req))));
api.post('/leads/:id/deal', crm, h(req => work.newDeal(req.user, id(req), num(req.body.course_id))));
api.post('/leads/:id/docs', crm, h(req => docs.createDoc(req.user, id(req), num(req.body.template_id))));
api.post('/docs/:id/send', crm, h(req => docs.sendDoc(req.user, id(req))));
api.delete('/docs/:id', lead, h(req => docs.deleteDoc(req.user, id(req))));
api.get('/doc-templates', boss, h(async () => ({ list: await docs.templates(), marks: await docs.marks(), org: await core.setting('org'), labels: docs.ORG })));
api.post('/doc-templates', boss, h(req => docs.saveTemplate(req.user, req.body)));
api.delete('/doc-templates/:id', boss, h(req => docs.deleteTemplate(id(req)).then(() => null)));
api.get('/amo', boss, h(() => amo.state()));
api.post('/amo/auth', boss, h(req => amo.authUrl(req.user)));
api.post('/amo', boss, h(req => amo.start(req.user)));
api.delete('/amo', boss, h(req => amo.undo(req.user)));
api.get('/bots', boss, h(async () => ({ list: await bots.listBots(), on: (await list()).some(s => ['tg', 'ig'].includes(s.key) && s.on) })));
api.post('/bots', boss, h(req => bots.saveBot(req.user, req.body)));
api.delete('/bots/:id', boss, h(req => bots.deleteBot(id(req)).then(() => null)));
api.post('/views', crm, h(req => work.saveView(req.user, req.body)));
api.delete('/views/:id', crm, h(req => work.deleteView(req.user, id(req)).then(() => null)));
api.post('/templates', boss, h(req => work.saveTemplate(req.user, req.body)));
api.delete('/templates/:id', boss, h(req => work.deleteTemplate(id(req)).then(() => null)));
api.get('/broadcasts', lead, h(() => work.broadcasts()));
api.post('/broadcasts', lead, h(req => work.broadcast(req.user, req.body)));
api.post('/broadcasts/:id/stop', lead, h(req => work.stopBroadcast(req.user, id(req))));
api.post('/plans', boss, h(req => core.savePlans(req.user, req.body)));
api.get('/debts', lead, h(() => core.debts()));
api.get('/payments', lead, h(() => core.payments()));
api.post('/payments/:id/refund', boss, h(req => core.refundManual(req.user, id(req))));
api.put('/enrollments/:id/due', lead, h(req => core.setDue(req.user, id(req), req.body.date)));
api.get('/export/:kind', boss, async (req, res) => { const c = await core.exportCsv(req.user, req.params.kind); res.set({ 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="nuvi-${req.params.kind}.csv"` }).send(c); });
api.get('/backups', boss, h(async () => ({ list: await backup.list(), s3: (await list()).find(s => s.key === 's3') })));
api.post('/backups', boss, h(async req => { const name = await backup.run(); await core.audit(req.user, 'zaxira', name); return { name }; }));
api.get('/backups/:name', boss, async (req, res) => { const f = backup.filePath(req.params.name); await core.audit(req.user, 'zaxira_olish', req.params.name); res.download(f); });
api.get('/audit', boss, h(() => q('select a.id,a.via,a.action,a.detail,a.created_at,u.name from audit a left join users u on u.id=a.user_id order by a.id desc limit 200')));
api.get('/report', lead, h(req => core.report({ from: str(req.query.from, 10), to: str(req.query.to, 10), pipeline_id: num(req.query.pipeline) })));

/* ---------- Oʻquvchi ---------- */
api.get('/learn', stu, h(async req => { const d = await learn.home(req.user, num(req.query.e)); return { ...d, ...await cohort.forStudent(req.user, d.course_id), ...await exam.forStudent(req.user, d.course_id, d.id) }; }));
api.get('/exams/:id', stu, h(req => exam.examView(req.user, id(req))));
api.post('/exams/:id/start', stu, h(req => exam.startExam(req.user, id(req))));
api.post('/tries/:id', stu, h(req => exam.submitExam(req.user, id(req), req.body.answers)));
api.get('/surveys/:id', stu, h(req => exam.surveyView(req.user, id(req))));
api.post('/surveys/:id/answer', stu, h(req => exam.answerSurvey(req.user, id(req), req.body.answers)));
api.post('/lessons/:id/rate', stu, h(req => exam.rate(req.user, id(req), req.body)));
api.get('/lessons/:id', stu, h(req => learn.lessonView(req.user, id(req))));
api.post('/lessons/:id/play', stu, h(req => learn.play(req.user, id(req))));
api.post('/play/ping', stu, h(req => learn.ping(req.user, req.body.token)));
api.post('/lessons/:id/finish', stu, h(req => learn.finish(req.user, id(req))));
api.post('/lessons/:id/quiz', stu, h(req => learn.quiz(req.user, id(req), req.body.choice)));
api.get('/lessons/:id/tutor', stu, h(req => learn.tutorHistory(req.user, id(req))));
api.post('/lessons/:id/tutor', stu, limit(30), h(req => learn.tutor(req.user, id(req), req.body.text)));
api.post('/lessons/:id/curator', stu, limit(20), h(req => learn.askCurator(req.user, id(req), req.body.text)));
api.get('/homework', stu, h(req => learn.homework(req.user)));
api.get('/homework/:id', stu, h(req => learn.homeworkFor(req.user, id(req))));
api.post('/homework/:id', stu, limit(30), h(req => learn.submit(req.user, id(req), req.body.answer, req.body.files)));
api.get('/ranking', stu, h(req => learn.ranking(req.user)));
api.get('/orders/:id', stu, h(req => orderStatus(req.user.id, id(req))));
api.post('/pay', stu, h(async req => ({ url: await payLink(req.user.id, req.body) })));

/* ---------- Kurator ---------- */
api.get('/reviews', cur, h(() => learn.reviews()));
api.get('/reviews/:id', cur, h(req => learn.reviewOne(id(req))));
api.post('/reviews/:id', cur, h(req => learn.grade(req.user, id(req), req.body)));
api.get('/questions', cur, h(() => learn.questions()));
api.post('/questions/:id', cur, h(req => learn.answer(req.user, id(req), req.body.text)));
api.get('/students', cur, h(() => core.students()));
api.post('/students/:id/remind', cur, h(req => learn.remind(id(req))));

api.get('/groups', cur, h(async () => ({ list: await cohort.groups(), curators: await cohort.curators(), courses: await q('select id,title from courses order by id') })));
api.get('/groups/:id', cur, h(req => cohort.groupView(req.user, id(req))));
api.post('/groups/:id/meetings', cur, h(req => cohort.saveMeeting(req.user, id(req), req.body)));
api.delete('/meetings/:id', cur, h(req => cohort.deleteMeeting(req.user, id(req))));
api.post('/meetings/:id/marks', cur, h(req => cohort.mark(req.user, id(req), req.body.marks)));
api.post('/groups/:id/nudge', cur, h(req => cohort.nudge(req.user, id(req))));
api.post('/posts', cur, h(req => cohort.post(req.user, req.body)));

/* ---------- Asoschi ---------- */
api.post('/groups', boss, h(req => cohort.saveGroup(req.user, req.body)));
api.post('/enroll', boss, h(req => cohort.enroll(req.user, req.body)));
api.put('/enrollments/:id/group', boss, h(req => cohort.setGroup(req.user, id(req), num(req.body.group_id))));
api.get('/courses/:id/analytics', boss, h(req => exam.analytics(id(req))));
api.get('/courses/:id/exams', boss, h(req => exam.examList(id(req))));
api.post('/exams', boss, h(req => exam.saveExam(req.user, req.body)));
api.delete('/exams/:id', boss, h(req => exam.deleteExam(req.user, id(req))));
api.get('/exams/:id/results', boss, h(req => exam.examResults(id(req))));
api.get('/courses/:id/surveys', boss, h(req => exam.surveys(id(req))));
api.post('/surveys', boss, h(req => exam.saveSurvey(req.user, req.body)));
api.delete('/surveys/:id', boss, h(req => exam.deleteSurvey(req.user, id(req))));
api.get('/surveys/:id/results', boss, h(req => exam.surveyResults(id(req))));
api.post('/lessons/:id/files', boss, h(req => learn.addFile(req.user, id(req), req.body.file_id)));
api.delete('/lesson-files/:fid', boss, h(req => learn.dropFile(req.params.fid).then(() => null)));
api.put('/enrollments/:id/override', boss, h(req => core.setOverride(req.user, id(req), req.body.value)));
api.get('/courses', boss, h(req => learn.editor(num(req.query.id))));
api.post('/courses', boss, h(req => learn.saveCourse(req.user, req.body)));
api.post('/modules', boss, h(req => learn.saveModule(req.user, req.body)));
api.post('/lessons', boss, h(req => learn.saveLesson(req.user, req.body)));
api.delete('/lessons/:id', boss, h(req => learn.deleteLesson(req.user, id(req))));
api.delete('/modules/:id', boss, h(req => learn.deleteModule(req.user, id(req))));
api.post('/move/:kind/:id', boss, h(req => learn.move(req.params.kind, id(req), Number(req.body.dir))));
const upload = multer({ storage: multer.diskStorage({ destination: (_r, _f, cb) => { fs.mkdirSync(learn.UPLOADS, { recursive: true }); cb(null, learn.UPLOADS); }, filename: (_r, _f, cb) => cb(null, crypto.randomUUID() + '.mp4') }), limits: { fileSize: 2 * 1024 ** 3, files: 1 }, fileFilter: (_r, f, cb) => cb(f.mimetype === 'video/mp4' ? null : new Err('Faqat MP4 video'), f.mimetype === 'video/mp4') });
api.post('/lessons/:id/video', boss, upload.single('video'), h(req => learn.setVideo(id(req), need(req.file, 'Video tanlang').filename)));
api.get('/overview', boss, h(async () => ({ ...await core.overview(), setup: await core.setupSteps() })));
api.post('/approvals/:id', boss, h(async req => ({ message: await mcp.decide(req.user, id(req), req.body.ok === true) })));
api.get('/team', boss, h(() => learn.team()));
api.post('/team', boss, h(req => learn.saveMember(req.user, req.body)));
api.get('/settings', boss, h(async () => Object.fromEntries(await Promise.all(['rules', 'plan', 'protect', 'tutor', 'tools'].map(async k => [k, await core.setting(k)])))));
api.patch('/settings/:key', boss, h(req => core.saveSetting(req.params.key, req.body, req.user)));
api.get('/sites', boss, h(() => sites.listSites()));
api.get('/sites/:site/:page', boss, h(req => sites.sitePage(req.params.site, req.params.page)));
api.put('/sites/:site/:page', boss, h(req => sites.saveSite(req.user, req.params.site, req.params.page, req.body.values)));
api.get('/integrations', boss, h(async () => ({ services: await list(), keys: await q('select id,name,created_at,used_at from api_keys order by id'), hooks: await q('select id,url,last_status from webhooks order by id') })));
api.put('/integrations/:key', boss, h(async req => { await connectService(req.params.key, req.body); await core.audit(req.user, 'ulanish', req.params.key); }));
api.delete('/integrations/:key', boss, h(async req => { await disconnectService(req.params.key); await core.audit(req.user, 'uzish', req.params.key); }));
api.post('/keys', boss, h(async req => { const t = 'nuvi_' + token(); await q('insert into api_keys(name,hash) values($1,$2)', [need(str(req.body.name, 60), 'Nomini yozing'), hash(t)]); return { key: t }; }));
api.delete('/keys/:id', boss, h(req => q('delete from api_keys where id=$1', [id(req)]).then(() => null)));
api.post('/webhooks', boss, h(req => ev.addWebhook(str(req.body.url, 500))));
api.delete('/webhooks/:id', boss, h(req => q('delete from webhooks where id=$1', [id(req)]).then(() => null)));
api.post('/pipelines', boss, h(async req => ({ id: await core.savePipeline(req.user, req.body) })));
api.delete('/pipelines/:id', boss, h(req => core.deletePipeline(req.user, id(req))));
api.post('/fields', boss, h(req => core.saveField(req.user, req.body)));
api.delete('/fields/:id', boss, h(req => core.deleteField(req.user, id(req))));
api.get('/automations', boss, h(() => q(`select a.*, (select count(*)::int from runs r where r.automation_id=a.id) runs, (select count(*)::int from runs r where r.automation_id=a.id and status='error') errors from automations a order by id`)));
api.post('/automations', boss, h(req => ev.saveAutomation(req.body)));
api.delete('/automations/:id', boss, h(req => q('delete from automations where id=$1', [id(req)]).then(() => null)));
api.get('/mcp-info', boss, h(async () => ({ url: base() + '/mcp', apps: await mcp.connected(), log: await q('select via,action,detail,created_at from audit where via not in (\'web\',\'Bot\') order by id desc limit 10') })));
api.delete('/mcp-info/:cid', boss, h(req => mcp.disconnect(req.params.cid).then(() => null)));
api.use((req, res) => res.status(404).json({ error: 'Topilmadi' }));
