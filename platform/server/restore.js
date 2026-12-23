// Zaxiradan tiklash: node server/restore.js nuvi-....gz [--ustidan]
import { connect, migrate, one, pool } from './db.js';
import { restore } from './backup.js';
const [file, over] = process.argv.slice(2);
if (!file) { console.error('Fayl yoʻlini yozing: node server/restore.js nuvi-2026-01-01-00-00-00.gz'); process.exit(1); }
connect(); await migrate();
if (over !== '--ustidan' && await one('select 1 from leads union select 1 from lessons limit 1')) { console.error('Bazada maʼlumot bor. Hammasi nusxadagisiga almashadi. Rozi boʻlsangiz, oxiriga --ustidan qoʻshing.'); process.exit(1); }
try { await restore(file); console.log('Tiklandi. Hamma qaytadan kiradi.'); } catch (e) { console.error('Tiklanmadi, baza oʻzgarmadi:', e.message); process.exitCode = 1; }
await pool.end();
