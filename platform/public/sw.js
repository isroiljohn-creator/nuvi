// Ilova qobigʻi: internet boʻlsa har doim yangisi, boʻlmasa oxirgi nusxasi. Shaxsiy maʼlumot saqlanmaydi.
const C='nuvi-5',SHELL=['/','/app.css','/theme.js','/brand.js','/app.js','/ui.js','/sales.js','/learn.js','/manage.js','/sites.js','/more.js','/guruh.js','/dars.js','/ru.js','/ish.js','/bot.js','/amo.js','/start.js','/icon.svg'];
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)))});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;const k=e.request.mode==='navigate'&&u.pathname==='/'?'/':u.pathname;if(!SHELL.includes(k))return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(C).then(x=>x.put(k,c)))}return r},()=>caches.match(k).then(r=>r||Response.error())))});
addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(self.registration.showNotification(d.title||'nuvi',{body:d.body||'',icon:'/icon-192.png',tag:d.link||'nuvi',data:d.link||''}))});
addEventListener('notificationclick',e=>{e.notification.close();const h='/#'+(e.notification.data||'');e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(async w=>{const c=w.find(x=>new URL(x.url).pathname==='/');if(c){await c.focus();return c.navigate(h)}return clients.openWindow(h)}))});
