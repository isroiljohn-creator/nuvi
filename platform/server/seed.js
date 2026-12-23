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
await q(`update enrollments set due_at=now()-interval '6 days' where user_id=(select id from users where name='Javohir Islomov')`);
await q(`update leads set tags='{VIP}' where name='Madina Usmonova'`);
const st = await one(`select * from users where name='Malika Yusupova'`), ls = await core.courseLessons(c.id);
for (const l of ls.slice(0, 5)) await learn.finish(st, l.id);
await learn.submit(st, ls[0].id, 'Kofe doʻkoni uchun: «Kuniga 3 ta kofe ichasizmi?»'); await learn.askCurator(st, ls[1].id, 'Ssenariyni ruscha ham yozsam boʻladimi?');
await core.saveSetting('plan', { month: 96000000 }, fo);
console.log('Tayyor. Asoschi 900000001, sotuvchi 900000002, kurator 900000004, oʻquvchi 905550101'); await pool.end();
