// Birinchi kirish uchun: npm run code -- 901234567
import { connect, migrate, pool, one } from './db.js';
import { issueCode } from './auth.js';
import { phone } from './util.js';
connect(); await migrate();
const p = phone(process.argv[2]);
console.log(await one('select 1 from users where phone=$1 and active', [p]) ? 'Kod: ' + await issueCode(p) + ' (10 daqiqa)' : 'Bu raqam roʻyxatda yoʻq');
await pool.end();
