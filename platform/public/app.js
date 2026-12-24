const $=s=>document.querySelector(s);
/** Roʻyxat tugmasi chizilgandan keyin paydo boʻladi. */
const foc=s=>setTimeout(()=>$(s)?.focus());
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Xabardagi havola bosiladigan boʻlsin. */
const links=s=>esc(s).replace(/https:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace('https://','')}</a>`);
const som=n=>String(n).replace(/\B(?=(\d{3})+$)/g,' ')+' soʻm';
const mln=n=>n>=1e6?(n/1e6).toFixed(1).replace('.0','').replace('.',',')+' mln':String(n).replace(/\B(?=(\d{3})+$)/g,' ');
const ini=n=>String(n).trim().split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
const av=(n,d)=>`<span class="av ${d||''}" aria-hidden="true">${esc(ini(n))}</span>`;
const tel=p=>p?p.replace(/^998(\d\d)(\d{3})(\d\d)(\d\d)$/,'+998 $1 $2 $3 $4').replace(/^(\d{11,})$/,'+$1'):'';
const SRC={ig:['Instagram','ig'],tg:['Telegram','tg'],web:['Sayt','web'],sendly:['Sendly','chat'],amo:['amoCRM','board'],tel:['Telefon','phone'],email:['Email','mail'],api:['API','plug'],meta:['Meta reklama','ig'],manual:['Qoʻlda','users']};
// Toshkent vaqti
const TZ={timeZone:'Asia/Tashkent'},ymd=d=>new Date(+new Date(d)+18e6).toISOString().slice(0,10),hm=d=>new Date(d).toLocaleTimeString('ru-RU',{...TZ,hour:'2-digit',minute:'2-digit'});
const when=d=>{if(!d)return'';const n=dayName(ymd(d));return n==='Bugun'?hm(d):`${n} ${hm(d)}`};
const whenD=d=>dayName(ymd(d))==='Bugun'?'Bugun '+hm(d):when(d);
const qs=o=>{const s=String(new URLSearchParams(o));return s?'?'+s:''};
const day=d=>d?dayName(ymd(d)):'Hali kirmagan';
const ago=d=>{const m=Math.floor((Date.now()-new Date(d))/6e4);return m<1?'hozir':m<60?m+' daq':m<1440?Math.floor(m/60)+' soat':Math.floor(m/1440)+' kun'};

let ME=null,D=null,S={app:'',view:'',arg:'',open:0,chat:0,q:'',fm:'',pipe:0,tag:'',company:'',cur:0,callf:'all'};
const NAV={bugun:['Bugun','day'],lidlar:['Lidlar','board'],ishlar:['Ishlar','task'],guruhlar:['Guruhlar','cal'],suhbatlar:['Suhbatlar','chat'],qongiroqlar:['Qoʻngʻiroq','phone'],kompaniyalar:['Kompaniyalar','home'],tolovlar:['Toʻlovlar','pay'],hisobot:['Hisobot','chart'],darslar:['Darslar','play'],vazifalar:['Vazifalar','task'],reyting:['Reyting','cup'],tekshiruv:['Tekshiruv','task'],savollar:['Savollar','chat'],oquvchilar:['Oʻquvchilar','users'],kurslar:['Kurslar','book'],umumiy:['Umumiy','chart'],nazorat:['Nazorat','bolt'],natija:['Natijam','chart'],jamoa:['Jamoa','users'],saytlar:['Saytlar','web'],sozlama:['Sozlamalar','gear']};
const co=()=>ME?.companies?['kompaniyalar']:[];
const ROLES={
 seller:['Sotuvchi',()=>({CRM:['bugun','lidlar','ishlar','suhbatlar','qongiroqlar','natija',...co()]})],
 head:['Sotuv rahbari',()=>({CRM:['nazorat','lidlar','ishlar','suhbatlar','qongiroqlar','tolovlar','hisobot',...co()]})],
 student:['Oʻquvchi',()=>({Academy:['darslar','vazifalar','reyting']})],
 curator:['Kurator',()=>({Academy:['tekshiruv','savollar','oquvchilar','guruhlar']})],
 founder:['Asoschi',()=>({Boshqaruv:['umumiy','jamoa','saytlar','sozlama'],CRM:['lidlar','ishlar','suhbatlar','qongiroqlar','nazorat','tolovlar','hisobot',...co()],Academy:['oquvchilar','guruhlar','kurslar','tekshiruv','savollar']})]};
/** Alohida domenda faqat oʻsha mahsulot koʻrinadi. */
const boss=()=>ME.user.role==='founder',lead=()=>['founder','head'].includes(ME.user.role);// sotuvni boshqaradi
const allApps=()=>ROLES[ME.user.role][1]();
const apps=()=>{const a=allApps();return S.product&&a[S.product]?{[S.product]:S.product==='CRM'&&boss()?[...a.CRM,'sozlama']:a[S.product]}:a};
const atHost=d=>{if('urls' in d){S.product=d.product;S.urls=d.urls;document.title=d.product?`nuvi ${d.product}`:'nuvi'}return d};

class ApiError extends Error{constructor(m,s,d){super(m);this.s=s;this.d=d}}
async function api(method,path,body){let r;try{r=await fetch('/api'+path,{method,headers:{'x-nuvi':'1',...(body instanceof FormData?{}:{'content-type':'application/json'})},body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body)})}catch{throw new ApiError('Internet yoʻq. Ulanishni tekshiring.',0)}
 const d=await r.json().catch(()=>({}));if(r.status===401&&ME?.user){ME={user:null};S.expired=location.hash.slice(1);route()}if(!r.ok)throw new ApiError(d.error||'Tizim xatosi. Qayta urining.',r.status,d);return d}
const get=p=>api('GET',p),post=(p,b={})=>api('POST',p,b),patch=(p,b)=>api('PATCH',p,b),put=(p,b={})=>api('PUT',p,b),del=p=>api('DELETE',p);

const V={};// view → [yuklash, chizish]
const head=(t,r='')=>`<div class="head"><h1>${t}</h1>${r}</div>`;
/** Fayllar: rasm koʻrinadi, ovoz eshitiladi, qolgani yuklab olinadi. */
const kb=n=>n>1e6?(n/1e6).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(n/1e3))+' KB';
const att=(fs=[])=>fs.map(x=>{const u='/api/files/'+x.id,n=esc(x.name);return /^image\//.test(x.mime)?`<a class="pic" href="${u}" target="_blank"><img src="${u}" alt="${n}" loading="lazy"></a>`:/^audio\//.test(x.mime)?`<div class="aud"><audio preload="none" data-src="${u}"></audio><div class="play"><button type="button" class="btn ic" data-a="audio" aria-label="Tinglash">${ic('play')}</button><div class="bar grow"><i style="width:0"></i></div></div></div>`:/^video\//.test(x.mime)?`<a class="fl" href="${u}" target="_blank">${ic('play')}<span>${n}<small>${kb(x.size)}</small></span></a>`:`<a class="fl" href="${u}" download>${ic('file')}<span>${n}<small>${kb(x.size)}</small></span></a>`}).join('');
const FILES='image/*,audio/*,video/mp4,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip';
const upFile=async file=>{if(file.size>20*1024*1024)throw new Error('Fayl 20 MB dan katta');const fd=new FormData();fd.append('file',file);return api('POST','/files',fd)};
/** Server xatosi: qaysi maydonga tegishli boʻlsa, oʻshanda; aks holda pastdagi xabarda. Forma qimirlamaydi. */
const formErr=(f,m)=>{unmark(f);if(!m)return;const L=[...f.querySelectorAll('label.f input:not([type=file]):not([type=hidden]),label.f textarea')].filter(e=>e.offsetParent),t=/raqam|telefon/i.test(m)&&L.find(e=>e.type==='tel')||/email/i.test(m)&&L.find(e=>/mail|user/.test(e.id))||/summa|narx|qoldiq/i.test(m)&&L.find(e=>e.dataset.sum!=null)||/baho/i.test(m)&&L.find(e=>e.id==='g-sc')||/tuzatish/.test(m)&&L.find(e=>e.id==='g-fb')||(L.length===1?L[0]:null);if(t){mark(t,m);t.focus()}else toast(m)};
const page=(h,w='')=>`<div class="page ${w}">${h}</div>`;
/** Keng ekranda ustunli jadval, telefonda oddiy qator. cells: [html, faqatKeng?] */
const table=(cols,heads,rows)=>`<div class="tb" style="--c:${cols}"><div class="th" aria-hidden="true">${heads.map(h=>`<span>${h}</span>`).join('')}<span></span></div><ul>${rows.map(r=>`<li><button class="tr" data-a="${r.a}" data-v="${esc(r.v)}">${r.cells.map(c=>Array.isArray(c)?`<span class="hm">${c[0]}</span>`:`<span>${c}</span>`).join('')}${ic('next')}</button></li>`).join('')}</ul></div>`;
const who=(n,sub='')=>`<span class="who">${av(n)}<span><b>${esc(n)}</b>${sub?`<small class="om">${sub}</small>`:''}</span></span>`;
const meter=(x,n,t='')=>`<span class="mt"><span class="bar"><i style="width:${n?Math.min(100,x/n*100):0}%"></i></span><small>${t}</small></span>`;
const delta=(x,p)=>{if(!p)return'';const d=Math.round((x-p)/p*100);return `<span class="${d<0?'bad':d>0?'ok':'dim'}">${d>0?'+':''}${d}%</span> <span data-tip="Oʻtgan oyning shu kunigacha boʻlgan qismi bilan solishtirildi">oʻtgan oyga nisbatan</span>`};
const split=(a,b,c='')=>`<div class="split ${c}"><div>${a}</div><div>${b}</div></div>`;
const back=(h,t)=>`<a class="back" href="#${h}">${ic('back')}${t}</a>`;
const empty=(t,b='')=>`<div class="now"><p class="dim">${t}</p>${b}</div>`;
const ln=o=>`<li><${o.h?'a href="#'+o.h+'"':'button data-a="'+o.a+'" data-v="'+esc(o.v)+'"'} class="ln"${o.cur?' aria-current="true"':''}>${o.i||'<span></span>'}<span><b>${o.t}</b>${o.s?`<small>${o.s}</small>`:''}</span>${o.e?`<span class="end ${o.k||''}">${o.e}</span>`:''}${ic('next')}</${o.h?'a':'button'}></li>`;
const opts=(o,v)=>(Array.isArray(o)?o:Object.entries(o)).map(([k,t])=>`<option value="${esc(k)}"${String(k)===String(v??'')?' selected':''}>${esc(t)}</option>`).join('');
const radio=(n,o,v,a)=>`<fieldset aria-label="${n}">${Object.entries(o).map(([k,t])=>`<label class="opt"><input type="radio" name="${n}" id="${n}-${k||'x'}" value="${k}" data-c="${a}"${k===String(v)?' checked':''}><span>${t}</span></label>`).join('')}</fieldset>`;
const foot=b=>`<button class="btn p w">${b}</button>`;
const f=(l,h)=>`<label class="f">${l}${h}</label>`;
/** Sotuvchidan yuqori: hamma lidni koʻradi, sotuvchini almashtiradi. */
/** Jamoa koʻrinishi. Kirish oynasi ketmaguncha yoqilmaydi, aks holda forma sakraydi. */
const pro=()=>{const c=document.body.classList;c.toggle('pro',!!ME.user&&ME.user.role!=='student'&&!c.contains('in'))};
function side(){if(!ME.user)return;pro();const R=ROLES[ME.user.role],P=apps(),A=Object.keys(P);if(!P[S.app]?.includes(S.view))S.app=A.find(a=>P[a].includes(S.view))||A[0];
 $('#side').innerHTML=`<div class="brand">${word('currentColor')}${A.length>1?`<button data-a="apps" aria-expanded="false" aria-label="Mahsulot: ${S.app}">${S.app}${ic('down')}</button><div class="pop" id="menu" popover="auto">${A.map(a=>`<a href="#${P[a][0]}" data-app="${a}"${a===S.app?' aria-current="true"':''}>${a}${ic('check')}</a>`).join('')}</div>`:`<span>${S.app}</span>`}</div>
 <nav id="nav" aria-label="${S.app}">${P[S.app].map(k=>`<a href="#${k}"${k===S.view?' aria-current="page"':''}>${ic(NAV[k][1])}${NAV[k][0]}${ME[k]?`<i>${ME[k]}</i>`:''}</a>`).join('')}</nav>
 <div class="util"><button data-a="find" aria-label="Qidirish">${ic('find')}<span>Qidirish</span><kbd>/</kbd></button><button data-a="bell" aria-label="Xabarlar${ME.unread?`, ${ME.unread} ta yangi`:''}">${ic('bell')}<span>Xabarlar</span>${ME.unread?`<i>${ME.unread>99?'99+':ME.unread}</i>`:''}</button></div>
 <button class="prof" data-a="prof" aria-label="${esc(ME.user.name)}, ${R[0]}. Profil">${av(ME.user.name)}<span>${esc(ME.user.name)}<small>${R[0]}</small></span></button>`}
const refreshMe=async()=>{const v=ME?.v,n=atHost(await get('/me'));if(!n.user&&ME?.user){ME={user:null};S.expired=location.hash.slice(1);return route()}ME=n;side();if(v&&n.v&&v!==n.v&&!S.stale){S.stale=1;clearTimeout(tt);T.innerHTML='<div><span>nuvi yangilandi</span><button data-a="refresh">Yangilash</button></div>';liftToast()}};
let seq=0;
/** Sahifani yuklab chizadi. keep: joyida yangilash. */
async function load(keep){const n=++seq,v=V[S.view+(S.arg&&V[S.view+'/']?'/':'')]||V[S.view];
 const sk=keep||document.body.classList.contains('in')?0:setTimeout(()=>{if(n===seq)$('#main').innerHTML='<div class="page load" role="status" aria-label="Yuklanmoqda"><i></i><i></i><i></i><i></i></div>'},150);if(!keep){$('#main').dataset.busy=1;$('#main').classList.remove('enter')}
 try{const d=await v[0]();clearTimeout(sk);if(n!==seq)return;delete $('#main').dataset.busy;D=d;draw(keep)}catch(e){if(e instanceof TypeError||e instanceof ReferenceError)console.error(e);clearTimeout(sk);if(n===seq)delete $('#main').dataset.busy;if(n===seq&&ME.user)unveil(),$('#main').innerHTML=page(empty(esc(e.message),`<button class="btn" data-a="reload">Qayta urinish</button>`))}}
/** Doskada karta koʻchsa, eski joyidan yangisiga silliq boradi. */
const spots=()=>new Map([...document.querySelectorAll('.card')].filter(e=>e.offsetParent).map(e=>[e.dataset.v,e.getBoundingClientRect()]));
const glide=was=>{if(calm.matches||!was.size)return;for(const e of document.querySelectorAll('.card')){const r=e.offsetParent&&e.getBoundingClientRect();if(!r)continue;const o=was.get(e.dataset.v),kf=!o?[{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}]:Math.abs(o.x-r.x)+Math.abs(o.y-r.y)>1?[{transform:`translate(${o.x-r.x}px,${o.y-r.y}px)`},{transform:'none'}]:0;if(kf)e.animate(kf,{duration:350,easing:'cubic-bezier(.16,1,.3,1)'})}};
/** Kirishdan ichkariga: chap panel torayib yon menyuga (telefonda yuqori qatorga) aylanadi, logo oʻz joyiga uchadi, sahifa qatorma-qator ochiladi. */
const unveil=()=>{const B=document.body;if(!B.classList.contains('in'))return false;const g=$('#main>.gate'),y=scrollY,{font,color}=getComputedStyle(B);B.classList.remove('in');pro();if(!g||calm.matches)return true;
 Object.assign(g.style,{font,color,position:'fixed',inset:`${-y}px 0 auto`,zIndex:95,pointerEvents:'none'});g.inert=true;g.setAttribute('aria-hidden','true');g.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));document.documentElement.append(g);requestAnimationFrame(()=>morph(g));return true};
const ROLL=[{transform:'translateY(100%)',clipPath:'inset(0 0 100% 0)'},{transform:'none',clipPath:'inset(0 0 0 0)'}],WIPE=[{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0 0)'}];
const morph=g=>{const io='cubic-bezier(.65,0,.35,1)',out='cubic-bezier(.16,1,.3,1)',A=(e,k,o)=>e?.animate(k,{fill:'both',easing:io,...o}),D={duration:760,delay:60},side=$('#side'),F=g.querySelector('figure'),a=F.getBoundingClientRect(),b=side.getBoundingClientRect(),r=x=>({left:x.left+'px',top:x.top+'px',width:x.width+'px',height:x.height+'px'});
 // hamma qism avval turgan joyida mahkamlanadi
 const C=g.lastElementChild,cr=C.getBoundingClientRect(),cap=F.querySelector('figcaption'),kr=cap?.getBoundingClientRect(),pat=F.querySelector(':scope>svg'),ph=pat.getBoundingClientRect(),L=F.querySelector('figcaption b svg,span svg'),l=L.getBoundingClientRect();Object.assign(C.style,{position:'fixed',margin:0,...r(cr)});if(cap)Object.assign(cap.style,{position:'absolute',left:kr.left-a.left+'px',top:kr.top-a.top+'px',width:kr.width+'px',height:kr.height+'px',margin:0});
 // kirish formasi yigʻiladi
 [...C.querySelectorAll('h1,p,label.f,.btn.t')].forEach((e,i)=>A(e,[{transform:'none',clipPath:'inset(0 0 0 0)'},{transform:'translateY(-100%)',clipPath:'inset(100% 0 0 0)'}],{duration:240,delay:i*25,easing:'cubic-bezier(.7,0,.84,0)'}));
 A(g.querySelector('.btn.p'),[{clipPath:'inset(0 0 0 0 round 12px)'},{clipPath:'inset(0 100% 0 0 round 12px)'}],{duration:320,delay:60});
 // panel → menyu
 const T=side.querySelector('.brand svg'),t=T.getBoundingClientRect(),W=L.cloneNode(true);
 Object.assign(pat.style,{position:'absolute',left:0,top:0,flex:'none',width:ph.width+'px',height:ph.height+'px'});Object.assign(F.style,{position:'fixed',margin:0,zIndex:1});W.style.cssText='position:fixed;z-index:2;display:block';W.querySelectorAll('[fill]').forEach(p=>p.setAttribute('fill','currentColor'));const c0=L.querySelector('[fill]')?.getAttribute('fill')||'#fff';L.closest('b,span').style.visibility='hidden';g.append(W);T.style.visibility='hidden';
 A(F,[{...r(a),backgroundColor:getComputedStyle(F).backgroundColor},{...r(b),backgroundColor:getComputedStyle(side).backgroundColor}],D);A(pat,[{transform:'none'},{transform:'translateY(-102%)'}],{...D,duration:600});A(F.querySelector('figcaption div'),[{transform:'none'},{transform:'translateY(260px)'}],{duration:240,easing:'cubic-bezier(.7,0,.84,0)'});
 A(W,[{...r(l),color:c0},{...r(t),color:getComputedStyle(T.parentElement).color}],D);
 // menyu va sahifa oʻz joyida ochiladi
 const nav=[...side.querySelectorAll('.brand>:not(svg),#nav a,.util button,.prof')],kids=[...($('#main').firstElementChild?.children||[])].slice(0,12);nav.forEach((e,i)=>A(e,ROLL,{duration:350,delay:640+i*40,easing:out,fill:'backwards'}));kids.forEach((e,i)=>A(e,e.offsetHeight<90?ROLL:WIPE,{duration:e.offsetHeight<90?350:600,delay:360+i*70,easing:out,fill:'backwards'}));
 setTimeout(()=>{T.style.visibility='';side.querySelector('.brand svg')?.style.removeProperty('visibility');g.remove()},840)};
let et;function draw(keep){const first=unveil();const was=keep?spots():new Map(),msgs=keep?document.querySelectorAll('#main .m').length:1e9;const M=$('#main');M.classList.toggle('enter',!keep&&!first);clearTimeout(et);if(!keep)et=setTimeout(()=>M.classList.remove('enter'),1800);const v=V[S.view+(S.arg&&V[S.view+'/']?'/':'')]||V[S.view],y=scrollY,kx=$('.kan')?.scrollLeft||0,cy=new Map([...document.querySelectorAll('.col')].map(c=>[c.dataset.stage,c.scrollTop])),h=$('#main').scrollTop;$('#main').innerHTML=v[1](D);if($('.kan'))$('.kan').scrollLeft=kx;if(keep)document.querySelectorAll('.col').forEach(c=>c.scrollTop=cy.get(c.dataset.stage)||0);scrollTo(0,keep?y:0);document.querySelectorAll('.msgs').forEach(m=>m.scrollTop=m.scrollHeight);glide(was);const ms=document.querySelectorAll('#main .m');if(ms.length>msgs)ms[ms.length-1].classList.add('new');if(!keep&&S.moved){S.moved=0;M.focus({preventScroll:true})}if(S.focusQ&&$('#q')){S.focusQ=0;$('#q').focus()}}
const T=$('#toast');for(const d of document.querySelectorAll('dialog'))d.addEventListener('close',()=>document.body.append(T));
// Xabar har doim eng ustki oynada tursin: oyna qayta chizilsa ham yoʻqolmaydi
const liftToast=()=>($('#modal[open]')||$('#drawer[open]')||document.body).append(T);
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const clearToast=()=>{const d=T.firstChild;if(!d)return;undo=null;if(calm.matches)return d.remove();d.classList.add('go');d.onanimationend=()=>d.remove()};
let tt,undo=null;function toast(t,back,ok){undo=back||null;setTimeout(liftToast);T.innerHTML=`<div>${ok?doneMark():''}<span>${esc(t)}</span>${back?'<button data-a="undo">Qaytarish</button>':''}</div>`;clearTimeout(tt);tt=setTimeout(clearToast,back||t.length>50?8000:4500)}
const modal=h=>{$('#modal').innerHTML=h+`<button class="mx" data-a="mclose" aria-label="Yopish">${ic('x')}</button>`;if(!$('#modal').open)$('#modal').showModal();liftToast()};
const shut=()=>$('#modal').close();
const go=h=>{if(location.hash==='#'+h)route();else location.hash=h};
const val=id=>$('#'+id)?.value.trim()??'';
