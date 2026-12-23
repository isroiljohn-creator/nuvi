// Sinov uchun namuna maʼlumot. Faqat boʻsh, lokal bazada.
import { connect, migrate, pool, q, one } from './db.js';
import * as core from './core.js'; import * as learn from './learn.js';
if (process.env.NODE_ENV === 'production') throw new Error('Productionda ishlamaydi');
connect(); await migrate();
if (await one('select 1 from leads limit 1')) { console.log('Baza boʻsh emas'); process.exit(1); }
const fo = await one(`insert into users(phone,name,role) values('998900000001','Isroiljon','founder') on conflict(phone) do update set name=excluded.name returning *`);
await q(`insert into users(phone,name,role,telegram_id) values('998900000002','Nigora Aliyeva','seller',null),('998900000003','Sardor Joʻrayev','seller',null),('998900000004','Umida Sobirova','curator',null)`);
const c = await learn.saveCourse(fo, { title: 'Content Factory', price: 4800000 }); await learn.saveCourse(fo, { title: 'Claude Foundation', price: 2400000 });
for (const [m, ls] of [['Kontent tizimi', ['Bitta odam, bitta jamoa ishi', 'Mijoz va mavzuni tanlash', '30 kunlik kontent reja', 'Kontent gʻoyalar bazasi']], ['Ssenariy va hook', ['Yaxshi hook qanday yoziladi', 'Ssenariy uchun prompt', 'Ovozga mos matn', 'Ssenariyni tekshirish']], ['Rasm va dizayn', ['Rasm uchun prompt', 'Brend uslubida post', 'Karusel yigʻish', 'Muqova tayyorlash']], ['Video va montaj', ['AI bilan video yaratish', 'Montaj tartibi', 'Subtitr va ovoz', 'Reels yigʻish']]]) {
  const mo = await learn.saveModule(fo, { course_id: c.id, title: m });
  for (const [i, t] of ls.entries()) await learn.saveLesson(fo, { module_id: mo.id, title: t, minutes: 9 + i * 3, published: true, notes: '1. Kim uchun ekanini yozing.\n2. Bitta aniq vaziyat bering.\n3. Ovoz chiqarib oʻqing.', task: i % 2 ? '' : 'Oʻz biznesingiz uchun bitta misol yozing.', quiz: { q: 'Qaysi hook aniqroq?', options: ['Kofe haqida bilmaganlaringiz', 'Kuniga 3 ta kofe ichasizmi? 2 tasi bekorga ketyapti', 'Bizning kofe eng yaxshisi'], answer: 1 } });
}
const N = { id: 2, role: 'seller' };
await core.inbound({ channel: 'ig', external_id: 'a1', name: 'Aziza Karimova', body: 'Assalomu alaykum. Content Factory narxi qancha?' });
await core.inbound({ channel: 'tg', external_id: 'b1', name: 'Bekzod Rahimov', body: 'Kechqurun oʻqisa boʻladimi?' });
await core.inbound({ channel: 'web', name: 'Gulnora Saidova', phone: '998905550103', course_id: c.id, body: 'Saytda ariza qoldirdi' });
await q('update leads set owner_id=2 where id<=2');
for (const [n, p, pay] of [['Otabek Normatov', '905550104'], ['Madina Usmonova', '905550107'], ['Malika Yusupova', '905550101', 2400000], ['Javohir Islomov', '905550102', 1600000], ['Doniyor Fayziyev', '905550105', 4800000]]) {
  const l = await core.createLead(N, { name: n, phone: p, course_id: c.id });
  if (pay) await core.addPayment(N, l.id, { amount: pay, method: 'Naqd' }); else await core.callResult(N, l.id, { result: 'interested', seconds: 192 });
}
const S2 = { id: 3, role: 'seller' };
for (const [n, d, b, m] of [['Kamola Yoʻldosheva', 'ig', 'Boʻlib toʻlash bormi?', 25], ['Rustam Xolmatov', 'tg', '4 kishimiz, chegirma qilasizmi?', 48], ['Zilola Rashidova', 'ig', 'Dars yozuvlari qoladimi?', 190], ['Akmal Tursunov', 'tg', 'Offlayn guruh qayerda oʻtadi?', 75]]) {
  const r = await core.inbound({ channel: d, external_id: n, name: n, course_id: c.id, body: b });
  await q('update leads set owner_id=$2, waiting_since=now()-$3*interval \'1 minute\' where id=$1', [r.id, m === 190 ? 3 : 2, m]); await q('update messages set created_at=now()-$2*interval \'1 minute\' where lead_id=$1', [r.id, m]);
}
const st0 = await one(`select id from stages where name='Taklif'`);
for (const [n, p, who, pay, days] of [['Sevara Olimova', '905550110', S2, 4800000, 2], ['Ibrohim Sattorov', '905550111', S2, 2400000, 8], ['Nilufar Hamidova', '905550112', N, 4800000, 9], ['Shahnoza Ergasheva', '905550113', N, 1600000, 15], ['Jasur Aminov', '905550114', N, 4800000, 20], ['Lola Qosimova', '905550115', S2, 3200000, 38], ['Temur Aliyev', '905550116', N, 4800000, 41]]) {
  const l = await core.createLead(who, { name: n, phone: p, course_id: c.id }); await core.callResult(who, l.id, { result: 'interested', seconds: 90 + days * 13 }); await core.addPayment(who, l.id, { amount: pay, method: 'Karta' });
  const e = (await one('select id,user_id from enrollments where lead_id=$1', [l.id])), at = `now()-${days}*interval '1 day'`;
  await q(`update payments set created_at=${at} where enrollment_id=$1`, [e.id]); await q(`update enrollments set created_at=${at}, due_at=due_at-${days}*interval '1 day' where id=$1`, [e.id]); await q(`update leads set created_at=${at} where id=$1`, [l.id]); await q(`update messages set created_at=${at} where lead_id=$1`, [l.id]); await q(`update calls set created_at=${at} where lead_id=$1`, [l.id]);
  const su = await one('select * from users where id=$1', [e.user_id]); await q(`update users set last_seen=now()-${days % 6}*interval '1 day' where id=$1`, [su.id]);
  for (const x of (await core.courseLessons(c.id)).slice(0, Math.min((await core.enrollmentAccess(e.id)).open, 3 + days % 9))) await learn.finish(su, x.id);
}
for (const [n, p, r] of [['Sherzod Mirzayev', '905550120', 'again'], ['Dilshod Karimov', '905550121', 'interested'], ['Feruza Nazarova', '905550122', 'noanswer']]) { const l = await core.createLead(N, { name: n, phone: p, course_id: c.id }); await core.callResult(N, l.id, { result: r, seconds: 140 }); if (r === 'again') await core.updateLead(N, l.id, { stage_id: st0.id }); }
await q(`insert into calls(lead_id,dir,missed,created_at) select id,'in',true,now()-interval '95 minutes' from leads where name='Otabek Normatov'`);
await q(`update leads set waiting_since=now()-interval '6 minutes' where id=1`); await q(`update messages set created_at=now()-interval '6 minutes' where lead_id=1`);
await q(`update enrollments set due_at=now()-interval '6 days' where user_id=(select id from users where name='Javohir Islomov')`);
await q(`update leads set tags='{VIP}' where name='Madina Usmonova'`);
const st = await one(`select * from users where name='Malika Yusupova'`), ls = await core.courseLessons(c.id);
for (const l of ls.slice(0, 5)) await learn.finish(st, l.id);
await learn.submit(st, ls[0].id, 'Kofe doʻkoni uchun: «Kuniga 3 ta kofe ichasizmi?»'); await learn.askCurator(st, ls[1].id, 'Ssenariyni ruscha ham yozsam boʻladimi?');
await q(`insert into points(user_id,key,amount,created_at) select $1,'d'||g,a,now()-g*interval '1 day' from unnest(array[1,2,3,4,5],array[60,40,80,30,50]) t(g,a)`, [st.id]);
const s3 = await one(`select * from users where name='Nilufar Hamidova'`), s4 = await one(`select * from users where name='Jasur Aminov'`);
await learn.submit(s3, ls[2].id, 'Birinchi hafta: 7 ta mavzu. Dushanba: mijoz savoli, seshanba: jarayon, chorshanba: natija.'); await learn.submit(s4, ls[4].id, '1. Tish ogʻrigʻi nega tunda kuchayadi?\n2. 3 oyda 40 mijoz: nima qildik?'); await learn.askCurator(s4, ls[4].id, 'Hook necha soniya boʻlishi kerak?');
await q(`update leads set source=(array['ig','ig','tg','ig','web','tg','ig'])[1+id%7] where source='manual'`);
await core.saveSetting('plan', { month: 48000000 }, fo);
console.log('Tayyor. Asoschi 900000001, sotuvchi 900000002, kurator 900000004, oʻquvchi 905550101'); await pool.end();
