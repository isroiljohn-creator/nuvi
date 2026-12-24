import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import { start } from './helper.js';
let t, f, c, conf, ev;
before(async () => { t = await start('hooks'); f = await t.as('900000001'); await f.post('/api/team', { name: 'Nigora', phone: '900000002', role: 'seller' }); c = await t.course(f); conf = (await import('../server/integrations.js')).config; ev = await import('../server/events.js');
  await f.put('/api/integrations/tg', { token: 'T' }); });
after(() => t.stop());
const tg = async (m, key) => (await t.as()).post('/hooks/telegram', { message: { chat: { id: m.id || 77, type: 'private' }, from: { id: m.id || 77, first_name: 'Bekzod' }, ...m, id: undefined } }, { 'x-telegram-bot-api-secret-token': key ?? (await conf('tg')).hook });
test('kalitlar bazada ochiq turmaydi', async () => { assert.ok(!(await t.one(`select config from integrations where key='tg'`)).config.includes('"T"')); assert.ok(!JSON.stringify((await f.get('/api/integrations')).d).includes('"token":"T"')); });
test('Telegram: lid, takror xabar, javob', async () => {
  assert.equal((await tg({ message_id: 1, text: 'x' }, 'bad')).s, 403);
  await Promise.all([tg({ message_id: 1, text: 'Narxi qancha?' }), tg({ message_id: 1, text: 'Narxi qancha?' }), tg({ message_id: 2, text: 'Salom' })]);
  const l = (await f.get('/api/leads?q=bekzod')).d; assert.equal(l.length, 1); assert.ok(l[0].waiting_since); assert.equal(l[0].owner, 'Nigora');
  assert.equal((await f.get('/api/leads/' + l[0].id)).d.log.length, 2);
  assert.equal((await f.post(`/api/leads/${l[0].id}/message`, { text: 'Assalomu alaykum' })).s, 200);
  assert.equal(t.sent.at(-1).body.text, 'Assalomu alaykum'); assert.equal(t.sent.at(-1).body.chat_id, '77');
  assert.equal((await f.get('/api/leads/' + l[0].id)).d.lead.waiting_since, null);
  t.reply.sendMessage = { $status: 403 }; assert.equal((await f.post(`/api/leads/${l[0].id}/message`, { text: 'x' })).s, 502); delete t.reply.sendMessage;
});
test('Telegram kontakti: oʻzganiki oʻtmaydi, oʻziniki kartalarni birlashtiradi', async () => {
  const web = (await f.post('/api/leads', { name: 'Bekzod sayt', phone: '905550101' })).d.id;
  await tg({ message_id: 5, contact: { user_id: 1, phone_number: '998905550101' } }); assert.match(t.sent.at(-1).body.text, /oʻz raqamingizni/);
  await tg({ message_id: 6, contact: { user_id: 77, phone_number: '998905550101' } });
  assert.equal((await f.get('/api/leads?q=bekzod')).d.length, 1); assert.ok((await f.get('/api/leads/' + web)).d.log.some(m => m.body === 'Narxi qancha?'));
});
test('Instagram imzosi', async () => {
  await f.put('/api/integrations/ig', { token: 'I', app_secret: 'S' }); t.reply['/900'] = { username: 'aziza' };
  const b = JSON.stringify({ entry: [{ messaging: [{ sender: { id: '900' }, message: { mid: 'm1', text: 'Salom' } }, { sender: { id: '1' }, message: { mid: 'm2', text: 'biz', is_echo: true } }] }] }), a = await t.as();
  assert.equal((await a.post('/hooks/instagram', b, { 'x-hub-signature-256': 'sha256=0' })).s, 403);
  assert.equal((await a.post('/hooks/instagram', b, { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 'S').update(b).digest('hex') })).s, 200);
  assert.equal((await f.get('/api/leads?q=aziza')).d[0].source, 'ig');
  const v = (await f.get('/api/integrations')).d.services.find(x => x.key === 'ig').verify; assert.equal(String((await a.get(`/hooks/instagram?hub.mode=subscribe&hub.verify_token=${v}&hub.challenge=42`)).d), '42');
});
test('sayt formasi va telefoniya', async () => {
  await f.put('/api/integrations/web'); const key = (await conf('web')).key, a = await t.as();
  assert.equal((await a.post('/api/public/lead', { key: 'x', name: 'A', phone: '905550202' })).s, 403);
  assert.equal((await a.post('/api/public/lead', { key, name: '<b>A</b>', phone: '905550202', course: 'Content Factory' })).s, 200);
  assert.equal((await f.get('/api/leads?q=5550202')).d[0].course, 'Content Factory');
  await f.put('/api/integrations/pbx', { domain: 'd', api_key: 'k' }); const h = '/hooks/pbx/' + (await conf('pbx')).hook;
  const call = { event: 'call_missed', direction: 'inbound', caller: '998905550303', uuid: 'u1' }; await a.post(h, call); await a.post(h, call);
  const l = (await f.get('/api/leads?q=5550303')).d[0]; assert.equal(l.source, 'tel'); assert.equal((await f.get('/api/leads/' + l.id)).d.log.length, 1); assert.equal((await a.post('/hooks/pbx/x', call)).s, 403);
});
const enroll = async phone => { const l = (await f.post('/api/leads', { name: 'O' + phone, phone, course_id: c.c })).d.id; await f.post(`/api/leads/${l}/payment`, { amount: 1000000 }); const u = await t.as(phone), h = (await u.get('/api/learn')).d; return { l, u, e: h.id, open: async () => (await u.get('/api/learn')).d.access.open }; };
test('Payme: toʻliq sikl', async () => {
  await f.put('/api/integrations/payme', { merchant: 'M', key: 'K' }); const o = await enroll('905551001');
  const url = (await o.u.post('/api/pay', { enrollment_id: o.e, amount: 2000000, provider: 'payme' })).d.url, order = Buffer.from(url.split('/').pop(), 'base64').toString().match(/order_id=(\d+)/)[1];
  const a = await t.as(), rpc = async (method, params, key = 'K') => (await a.post('/hooks/payme', { id: 1, method, params }, { authorization: 'Basic ' + Buffer.from('Paycom:' + key).toString('base64') })).d, acc = { account: { order_id: order }, amount: 200000000 };
  assert.equal((await rpc('CheckPerformTransaction', acc, 'bad')).error.code, -32504);
  assert.equal((await rpc('CheckPerformTransaction', { ...acc, amount: 5 })).error.code, -31001); assert.equal((await rpc('CheckPerformTransaction', { ...acc, account: { order_id: '999' } })).error.code, -31050);
  assert.equal((await rpc('CheckPerformTransaction', acc)).result.allow, true);
  const time = Date.now(), n = await rpc('CreateTransaction', { ...acc, id: 'tx1', time }); assert.equal(n.result.state, 1); assert.deepEqual(await rpc('CreateTransaction', { ...acc, id: 'tx1', time }), n);
  assert.equal((await rpc('CreateTransaction', { ...acc, id: 'tx2', time })).error.code, -31050);
  const p = await rpc('PerformTransaction', { id: 'tx1' }); assert.equal(p.result.state, 2); assert.deepEqual(await rpc('PerformTransaction', { id: 'tx1' }), p);
  assert.equal(await o.open(), 6); assert.equal((await rpc('GetStatement', { from: time - 1, to: time + 1 })).result.transactions.length, 1);
  assert.equal((await rpc('CancelTransaction', { id: 'tx1', reason: 5 })).result.state, -2); assert.equal(await o.open(), 2); assert.equal((await f.get('/api/leads/' + o.l)).d.lead.kind, 'pay');
});
test('Click: imzo va takror', async () => {
  await f.put('/api/integrations/click', { service_id: '10', merchant_id: '20', secret: 'Z' }); const o = await enroll('905551002');
  const order = new URL((await o.u.post('/api/pay', { enrollment_id: o.e, amount: 2000000, provider: 'click' })).d.url).searchParams.get('transaction_param'), a = await t.as();
  const go = async (x, secret = 'Z') => { const b = { click_trans_id: '5', service_id: '10', merchant_trans_id: order, merchant_prepare_id: '', amount: '2000000', action: '0', error: '0', sign_time: 't', ...x }; b.sign_string = crypto.createHash('md5').update(b.click_trans_id + b.service_id + secret + b.merchant_trans_id + (b.action === '1' ? b.merchant_prepare_id : '') + b.amount + b.action + b.sign_time).digest('hex'); return (await a.post('/hooks/click', new URLSearchParams(b).toString(), { 'content-type': 'application/x-www-form-urlencoded' })).d; };
  assert.equal((await go({}, 'bad')).error, -1); assert.equal((await go({ amount: '1' })).error, -2);
  const p = await go({}); assert.equal(p.error, 0); assert.equal((await go({ action: '1', merchant_prepare_id: String(p.merchant_prepare_id) })).error, 0); assert.equal(await o.open(), 6);
  assert.equal((await go({ action: '1', merchant_prepare_id: String(p.merchant_prepare_id) })).error, -4);
});
test('Email: xat lid boʻladi, avtojavob boʻlmaydi', async () => {
  const { onMail } = await import('../server/mail.js'), m = { from: { address: 'Ali@x.uz', name: 'Ali' }, subject: 'Kurs', text: 'Narxi?\n> eski', messageId: '<1>' };
  assert.ok(await onMail(m, 'nuvi@x.uz')); assert.equal(await onMail(m, 'nuvi@x.uz'), null); assert.equal(await onMail({ ...m, messageId: '2', headers: [{ key: 'auto-submitted', value: 'auto-replied' }] }, 'nuvi@x.uz'), null);
  const l = (await f.get('/api/leads?q=ali@x')).d[0]; assert.equal((await f.get('/api/leads/' + l.id)).d.log[0].body, 'Kurs\nNarxi?');
});
test('Avtomatik xabarlar: ketma-ketlik, javobda toʻxtash, tungi vaqt', async () => {
  const day = Date.parse('2026-12-23T07:00:00Z'); // 12:00 Toshkent
  assert.equal(ev.dayTime(day), null); assert.equal(ev.dayTime(Date.parse('2026-12-23T18:00:00Z')).toISOString(), '2026-12-24T04:00:00.000Z'); assert.equal(ev.dayTime(Date.parse('2026-12-23T00:00:00Z')).toISOString(), '2026-12-23T04:00:00.000Z');
  await ev.tick(Date.now());
  const sch = (await f.get('/api/me')).d.schema.pipelines[0].stages; assert.equal((await f.post('/api/automations', { name: 'x', trigger: 'created', steps: [] })).s, 400);
  assert.equal((await f.post('/api/automations', { name: 'Salomlash', trigger: 'created', steps: [{ do: 'send', text: 'Salom, {ism}' }, { do: 'tag', tag: 'yangi' }, { do: 'wait', minutes: 60 }, { do: 'stage', stage_id: sch[2].id }] })).s, 200);
  const at = (h, d = 0) => { const x = new Date(); x.setUTCDate(x.getUTCDate() + 1 + d); x.setUTCHours(h - 5, 0, 0, 0); return x.getTime(); };
  await tg({ id: 88, message_id: 1, text: 'Salom' }); await ev.tick(at(12));
  let l = (await f.get('/api/leads?tag=yangi')).d; assert.equal(l.length, 1); assert.ok(t.sent.some(x => x.body?.text === 'Salom, Bekzod')); assert.equal(l[0].stage, 'Yangi'); assert.ok(l[0].waiting_since, 'avtoxabar sotuvchini boʻshatmaydi');
  await ev.tick(at(14)); assert.equal((await f.get('/api/leads/' + l[0].id)).d.lead.stage, 'Taklif');
  await tg({ id: 89, message_id: 1, text: 'Salom' }); await ev.tick(at(12)); await tg({ id: 89, message_id: 2, text: 'Yana' }); await ev.tick(at(15));
  l = (await f.get('/api/leads?tag=yangi')).d; assert.deepEqual(l.map(x => x.stage).sort(), ['Taklif', 'Yangi']);
  await tg({ id: 90, message_id: 1, text: 'Salom' }); await ev.tick(at(23)); assert.equal((await f.get('/api/leads?tag=yangi')).d.length, 2); await ev.tick(at(10, 1)); assert.equal((await f.get('/api/leads?tag=yangi')).d.length, 3);
});
test('webhook ichki manzilga yuborilmaydi', async () => { for (const url of ['http://example.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://10.0.0.1/']) assert.equal((await f.post('/api/webhooks', { url })).s, 400, url); });

test('boshqa dasturdagi bot tortib olinmaydi', async () => { t.reply.getWebhookInfo = { ok: true, result: { url: 'https://boshqa.uz/webhook' } }; const n = t.sent.length, r = await f.put('/api/integrations/tg', { token: 'YANGI' }); delete t.reply.getWebhookInfo; assert.equal(r.s, 400); assert.match(r.d.error, /boshqa\.uz/); assert.ok(!t.sent.slice(n).some(x => /setWebhook/.test(x.url))); });

test('umumiy bot: faqat kirish, lid ochilmaydi, token kerak emas', async () => {
  await t.q(`delete from integrations where key in ('tg','sms')`); const dev = process.env.DEV_LOGIN; Object.assign(process.env, { TG_RELAY_URL: t.mock + '/bot', TG_RELAY_KEY: 'umumiy-kalit' }); const { startLogin, verifyLogin } = await import('../server/auth.js');
  const a = await t.as(), hook = (m, key = 'umumiy-kalit') => a.post('/hooks/telegram', { message: { message_id: 1, chat: { id: 9090, type: 'private' }, from: { id: 9090, first_name: 'Begona' }, ...m } }, { 'x-telegram-bot-api-secret-token': key }), leads = async () => (await t.q('select count(*)::int n from leads'))[0].n, out = () => t.sent.filter(x => x.url === '/bot/nuvi/sendMessage');
  try {
    delete process.env.DEV_LOGIN; const was = await leads(); t.sent.length = 0; const r = await startLogin('900000001'); assert.equal(r.url, 'https://t.me/nuvi_ai?start=kirish');
    assert.equal((await hook({ text: 'x' }, 'xato')).s, 403); await hook({ text: 'Dars qachon' }); assert.equal(out().length, 0); assert.equal(await leads(), was, 'oddiy xabar lid boʻlmaydi');
    await hook({ text: '/start kirish' }); assert.equal(out().at(-1).headers['x-nuvi-key'], 'umumiy-kalit'); assert.ok(out().at(-1).body.reply_markup.keyboard[0][0].request_contact);
    await hook({ contact: { phone_number: '+998900000001', user_id: 1 } }); assert.match(out().at(-1).body.text, /oʻz raqamingizni/); await hook({ contact: { phone_number: '+998991110000', user_id: 9090 } }); assert.match(out().at(-1).body.text, /roʻyxatda yoʻq/); assert.equal(await leads(), was);
    await hook({ contact: { phone_number: '998900000001', user_id: 9090 } }); assert.ok((await verifyLogin('900000001', out().at(-1).body.text.match(/\d{6}/)[0])).token); assert.deepEqual(await startLogin('900000001'), { sent: 'telegram' }); assert.equal(out().at(-1).body.chat_id, 9090);
    t.reply['/bot/nuvi/sendMessage'] = { $status: 500 }; const log = console.log, L = []; console.log = x => L.push(x); try { assert.deepEqual(await startLogin('900000001'), { sent: 'log' }); } finally { console.log = log; delete t.reply['/bot/nuvi/sendMessage']; } assert.equal(L.length, 1);
    assert.ok(!t.sent.some(x => /setWebhook|deleteWebhook|getUpdates/.test(x.url)), 'botning ulanishiga tegilmaydi'); process.env.DEV_LOGIN = dev; const s = (await f.get('/api/integrations')).d.services.find(x => x.key === 'tg'); assert.equal(s.on, false, 'mijozlar boti alohida'); assert.equal(s.login, 'nuvi_ai');
  } finally { process.env.DEV_LOGIN = dev; delete process.env.TG_RELAY_URL; delete process.env.TG_RELAY_KEY; await t.q(`update users set telegram_id=null where phone='998900000001'`); }
});

test('Sendly: lid tushadi, takror va sinov lid ochmaydi, begona raqam almashtirilmaydi', async () => {
  await f.put('/api/integrations/sendly', {}); const s = (await f.get('/api/integrations')).d.services.find(x => x.key === 'sendly'), p = new URL(s.hook).pathname, a = await t.as(), n = async () => (await t.q('select count(*)::int n from leads'))[0].n;
  const L = { contactId: 'c-1', full_name: 'Farhod Atoyev', phone: '+998936580001', source: 'farhod.ataev', channelType: 'instagram', interest: 'Mijoz kurs sotib olmoqchi', message: '93 658 00 01', tags: ['Lid', 'Issiq', 'Telefon qoldirgan'] };
  assert.equal((await a.post('/hooks/sendly/xato', L)).s, 403); assert.equal((await a.post(p, { ...L, contactId: '' })).s, 400); const was = await n();
  assert.equal((await a.post(p, { ...L, contactId: 'integration-test-1', source: 'sendly_test' })).d.test, true); assert.equal(await n(), was);
  await Promise.all([a.post(p, L), a.post(p, L)]); assert.equal(await n(), was + 1); const l = (await f.get('/api/leads?q=farhod')).d[0]; assert.equal(l.phone, '998936580001'); assert.equal(l.source, 'ig'); assert.deepEqual(l.tags, ['Issiq']); assert.ok(l.waiting_since);
  const d = (await f.get('/api/leads/' + l.id)).d; assert.equal(d.log.filter(m => m.channel === 'sendly').length, 1); assert.match(d.log[0].body, /sotib olmoqchi[^]*https:\/\/ig\.me\/m\/farhod\.ataev/); assert.equal(d.can, false, 'javob Sendly’da yoziladi');
  await a.post(p, { ...L, interest: 'Toʻladi', tags: ['Sotib oldi'] }); assert.equal(await n(), was + 1); assert.deepEqual((await f.get('/api/leads/' + l.id)).d.lead.tags.sort(), ['Issiq', 'Sotib oldi']);
  await a.post(p, { contactId: 'c-2', full_name: "Noma'lum mijoz", phone: '12', source: 'aziza.sh', message: 'Narxi?' }); const z = (await f.get('/api/leads?q=aziza.sh')).d[0]; assert.equal(z.phone, null); assert.match((await f.get('/api/leads/' + z.id)).d.log[0].body, /Yozgan raqami: 12/);
  await a.post(p, { contactId: 'c-2', phone: '936580001', source: 'aziza.sh', message: 'Raqamim' }); assert.equal((await f.get('/api/leads/' + z.id)).d.lead.phone, null); await a.post(p, { contactId: 'c-2', phone: '936580002', source: 'aziza.sh', message: 'Mana' }); assert.equal((await f.get('/api/leads/' + z.id)).d.lead.phone, '998936580002');
  await f.del('/api/integrations/sendly'); assert.equal((await a.post(p, L)).s, 403);
});
