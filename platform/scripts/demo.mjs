// Koʻrgazma nusxa: public/ + seed qilingan serverdan olingan javoblar. node scripts/demo.mjs http://localhost:3000 chiqish_papkasi
import fs from 'node:fs'; import path from 'node:path';
const [, , base, out] = process.argv, PUB = path.join(import.meta.dirname, '../public');
const ROLES = { seller: '900000002', student: '905550101', curator: '900000004', founder: '900000001' };
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const data = {};
for (const [role, phone] of Object.entries(ROLES)) {
  let cookie = ''; const h = { 'content-type': 'application/json', 'x-nuvi': '1' };
  const c = await (await fetch(base + '/api/login/start', { method: 'POST', headers: h, body: JSON.stringify({ phone }) })).json();
  const v = await fetch(base + '/api/login/verify', { method: 'POST', headers: h, body: JSON.stringify({ phone, code: c.code }) }); cookie = v.headers.get('set-cookie').split(';')[0];
  const d = data[role] = {}, get = async p => { const r = await fetch(base + '/api' + p, { headers: { cookie } }); return d[p] = r.ok ? await r.json() : { $s: r.status, ...await r.json() }; };
  await get('/me');
  const all = async (list, f) => { for (const x of list) await get(f(x)); };
  if (role === 'seller' || role === 'founder') { await get('/today'); const l = await get('/leads?pipeline=1'); await all(l, x => '/leads/' + x.id); await get('/chats'); await get('/calls'); await get('/companies'); }
  if (role === 'founder') { for (const p of ['/debts', '/report', '/overview', '/team', '/settings', '/integrations', '/automations', '/courses', '/courses?id=2', '/mcp-info']) await get(p); }
  if (role === 'curator' || role === 'founder') { await all(await get('/reviews'), x => '/reviews/' + x.id); await get('/questions'); await get('/students'); }
  if (role === 'student') { const h = await get('/learn'); for (const l of h.modules.flatMap(m => m.lessons)) { await get('/lessons/' + l.id); await get(`/lessons/${l.id}/tutor`); } await all(await get('/homework'), x => '/homework/' + x.lesson_id); await get('/ranking'); }
}
const txt = JSON.stringify(data).replaceAll(base, 'https://app.nuvi.uz');
fs.writeFileSync(path.join(out, 'demo-data.js'), `window.DEMO=${txt.replace(/</g, '\\u003c')};window.DEMO_AT=${Date.now()};\n`);
fs.writeFileSync(path.join(out, 'demo.js'), `// Server oʻrnida: tayyor javoblar. Vaqtlar bugunga suriladi, oʻzgarishlar saqlanmaydi.
{let role='';const D=864e5,shift=Math.floor((Date.now()+18e6)/D)*D-Math.floor((DEMO_AT+18e6)/D)*D,mv=v=>typeof v==='string'&&/^\\d{4}-\\d\\d-\\d\\dT/.test(v)?new Date(+new Date(v)+shift).toISOString():Array.isArray(v)?v.map(mv):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,mv(x)])):v;
const J=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json'}}),PH={'998900000002':'seller','998905550101':'student','998900000004':'curator','998900000001':'founder'};
window.fetch=async(u,o={})=>{const p=String(u).replace(/^\\/api/,''),m=o.method||'GET';
 if(p==='/login/start'){const b=JSON.parse(o.body);role=PH[b.phone.replace(/\\D/g,'').replace(/^(\\d{9})$/,'998$1')]||'';return role?J({sent:'dev',code:'000000'}):J({error:'Koʻrgazmada pastdagi rollardan birini tanlang'},404)}
 if(p==='/login/verify')return J({ok:true});if(p==='/logout'){role='';return J({ok:true})}
 if(p==='/me'&&!role)return J({user:null});
 if(m!=='GET')return J({error:'Bu koʻrgazma nusxa, oʻzgarish saqlanmaydi'},409);
 const d=DEMO[role]||{};let r=d[p];
 if(!r&&p.startsWith('/leads?')){const q=new URLSearchParams(p.slice(7)),s=(q.get('q')||'').toLowerCase();r=d['/leads?pipeline=1'].filter(l=>(!s||(l.name+(l.phone||'')).toLowerCase().includes(s))&&(!q.get('tag')||l.tags.includes(q.get('tag')))&&(!q.get('owner')||l.owner_id===+q.get('owner')))}
 if(!r&&p.startsWith('/learn'))r=d['/learn'];if(!r&&p.startsWith('/courses'))r=d['/courses'];
 return r?J(mv(r),r.$s||200):J({error:'Koʻrgazmada bu sahifa yoʻq'},404)};
const pick=()=>{const f=document.querySelector('.gate form[data-f=login]');if(!f||f.nextElementSibling?.id==='roles')return;f.insertAdjacentHTML('afterend','<div id="roles"><small>Koʻrgazma: kim boʻlib kirasiz?</small><div class="chips">'+[['900000002','Sotuvchi'],['905550101','Oʻquvchi'],['900000004','Kurator'],['900000001','Asoschi']].map(r=>'<button class="btn" type="button" data-role="'+r[0]+'">'+r[1]+'</button>').join('')+'</div></div>')};
new MutationObserver(pick).observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',e=>{const b=e.target.closest('[data-role]');if(!b)return;document.querySelector('#lg-phone').value=b.dataset.role;const t=setInterval(()=>{const c=document.querySelector('#lg-code');if(c){clearInterval(t);c.value='000000';c.form.requestSubmit()}},50);document.querySelector('.gate form').requestSubmit()});}
`);
for (const f of ['app.css', 'brand.js', 'app.js', 'ui.js', 'sales.js', 'learn.js', 'manage.js', 'start.js']) fs.copyFileSync(path.join(PUB, f), path.join(out, f));
fs.appendFileSync(path.join(out, 'app.css'), '#roles{margin-top:24px;display:grid;gap:12px}#roles .chips{justify-content:center}\n');
let html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replace(/(href|src)="\/(?!\/)/g, '$1="').replace(/<link rel="icon"[^>]*>\n/, '').replace(/<meta name="robots"[^>]*>\n/, '').replace('<title>nuvi</title>', '<title>nuvi ekotizimi</title>\n<meta name="claude:search" content="Clickable showcase of the nuvi platform in Uzbek. A person signs in as a seller, student, curator or founder and sees that role\'s product: a sales CRM, a learning platform, a review desk, or company management. Sample data, changes are not saved. Calm white, ink and sky brand look.">').replace('<script src="brand.js">', '<script src="demo-data.js"></script>\n<script src="demo.js"></script>\n<script src="brand.js">');
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('Tayyor:', fs.readdirSync(out).join(', '), Math.round(txt.length / 1024) + ' KB');
