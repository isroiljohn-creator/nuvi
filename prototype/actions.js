{
const now=()=>new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const closeD=()=>{$('#drawer').close();S.open=null};
const go=h=>{if(location.hash==='#'+h)route();else location.hash=h};
const re=()=>{render(1);if(S.open&&$('#drawer').open)drawer()};
function payDlg(id){const l=lead(id),left=price(id)-(S.st[id]?.paid||0);if(left<=0)return toast('Bu kurs toʻliq toʻlangan');
 modal(`<form data-f="pay" data-i="${id}"><h2>${esc(l.name)}: toʻlov</h2><p class="dim">${COURSE[l.course].t}. Qoldiq ${som(left)}.</p><label class="f">Summa, soʻm<input id="pay-sum" type="number" min="1000" max="${left}" step="1000" value="${left}" required></label><div class="chips"><button type="button" class="btn s" data-a="half" data-v="${left/2}">Yarmi</button><button type="button" class="btn s" data-a="half" data-v="${left}">Hammasi</button></div><label class="f">Usul<select id="pay-how"><option>Payme</option><option>Click</option><option>Naqd</option></select></label><div class="row"><button class="btn p grow">Toʻlovni tasdiqlash</button><button type="button" class="btn" data-a="mclose">Bekor qilish</button></div></form>`)}
function doPay(id,sum,how){const l=lead(id),was=access(id).open;S.st[id]??={paid:0,late:0,due:'1 oydan keyin',man:'',done:0,dev:0};const s=S.st[id];s.paid+=sum;s.late=0;s.due='1 oydan keyin';S.extra+=sum;l.late=0;
 if(s.paid>=price(id)){l.stage=5;l.next=''}else{l.stage=4;l.next='1 oydan keyin'}
 const a=access(id);l.log.push(['pay',`${som(sum)} toʻlandi, ${how}. Academy’da ${a.open} ta dars ochiq.`]);
 toast(`${som(sum)} qabul qilindi. ${Math.max(0,a.open-was)} ta dars ochildi.`,S.app==='academy'?null:['#as-'+id,'Academy’da koʻrish'])}
function stage(id,i){const l=lead(id);if(i===5&&(S.st[id]?.paid||0)<price(id))return payDlg(id);l.stage=i;toast(`${l.name}: ${STG[i]}`);re()}
let ct;function call(id,num){const l=id?lead(id):null;let s=0;const c=$('#call');if($('#drawer').open)closeD();c.hidden=false;clearInterval(ct);
 c.innerHTML=`<div class="stack"><div><small>Qoʻngʻiroq, <span id="ctm">0:00</span></small><h2>${esc(l?l.name:num)}</h2><small>${l?l.phone+' · '+COURSE[l.course].t:'Bazada yoʻq raqam'}</small></div><div class="row"><button class="btn grow" data-a="mute">Ovozsiz</button><button class="btn end grow" data-a="hang" data-v="${id||''}">Tugatish</button></div></div>`;
 ct=setInterval(()=>{s++;const e=$('#ctm');if(e)e.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},1000)}
const AI=[[/hook/i,'Hook videoning birinchi 2 soniyasi: odam oʻzini taniydigan aniq vaziyat. Sarlavha mavzuni aytadi, hook esa toʻxtatadi. Oʻz mijozingiz kecha nima degani esingizdami? Shundan boshlang.'],[/misol/i,'Stomatologiya uchun: «Tish ogʻrigʻi tunda kuchayadi. Sababi oddiy.» Endi xuddi shu qolipda oʻz sohangiz uchun bittasini yozing, men tekshiraman.'],[/tekshir|vazifa/i,'Matnni shu yerga joylang. Uch narsaga qarayman: hook aniqmi, voqea tushunarlimi, chaqiriq bormi. Tayyorini yozib bermayman, qayerini tuzatishni aytaman.'],[/kurator|odam/i,'Savolingizni kurator Umidaga oʻtkazdim. Suhbat tarixi ham bordi, javobi shu yerga keladi.']];
const ask=q=>{S.ai.push(['u',q],['a',(AI.find(a=>a[0].test(q))||[0,'Bu savol darsda toʻgʻridan-toʻgʻri yoritilmagan. Xohlasangiz, kuratorga oʻtkazaman. (Prototipdagi namuna javob)'])[1]]);render(1)};
const MC={late:()=>['hisobot_olish','Kimning toʻlovi kechikkan?',()=>{const x=Object.keys(S.st).filter(i=>S.st[i].late&&S.st[i].paid<price(i));return x.length?x.map(i=>`${lead(i).name}: ${S.st[i].late} kun, qoldiq ${som(price(i)-S.st[i].paid)}`).join('\n'):'Kechikkan toʻlov yoʻq.'}],
open:()=>['ruxsat_ozgartirish','Javohirga darslarni och',()=>{S.st[102].man='open';return 'Javohir Islomovga 24 ta dars ochildi.'}],
new:()=>['lid_kochirish','Yangi lidlarni sotuvchilarga taqsimla',()=>{const k=Object.keys(MGR),x=S.leads.filter(l=>l.stage===0);x.forEach((l,i)=>l.m=k[i%3]);return x.length?x.map(l=>`${l.name}: ${MGR[l.m]}`).join('\n'):'Yangi lid yoʻq.'}],
rep:()=>['hisobot_olish','Haftalik hisobot ber',()=>'Shu hafta tushum 12 mln soʻm, oʻtgan hafta 16,8 mln edi. Eng yaxshi manba: Sayt, 3,5%.']};
const runM=k=>{const [t,,f]=MC[k]();const r=f();S.mcp.push(['a',r,t]);S.log.unshift([now(),S.mcpc==='claude'?'Claude':'ChatGPT',t,r.split('\n')[0]])};
const spd=['1x','1.25x','1.5x','2x'];let vt=0,von=0,vs=0;
setInterval(()=>{const r=$('#vr-o');if(!r||!von)return;vt=Math.min(+r.max,vt+[1,1.25,1.5,2][vs]);r.value=vt;$('#vt').textContent=Math.floor(vt/60)+':'+String(Math.floor(vt%60)).padStart(2,'0')},1000);
setInterval(()=>{const w=$('#wm');if(w){w.style.left=5+Math.random()*50+'%';w.style.top=8+Math.random()*68+'%'}},4000);
const A={
lead:v=>{S.open=+v;drawer()},close:closeD,mclose:()=>$('#modal').close(),mode:v=>{S.mode=v;render(1)},callf:v=>{S.callf=v;render(1)},tab:v=>{S.tab=v;render(1);von=0},mcpc:v=>{S.mcpc=v;render(1)},
call:v=>call(+v),mute:(v,b)=>{b.textContent=b.textContent==='Ovozsiz'?'Ovozni yoqish':'Ovozsiz'},
hang:v=>{clearInterval(ct);const d=$('#ctm').textContent;if(!v){$('#call').hidden=true;return}$('#call').innerHTML=`<div class="stack"><h2>Qoʻngʻiroq natijasi</h2>${[['Qiziqdi',2],['Qayta qoʻngʻiroq',1],['Koʻtarmadi',-1]].map(r=>`<button class="btn w" data-a="res" data-v="${v}" data-r="${r[0]}" data-s="${r[1]}" data-d="${d}">${r[0]}</button>`).join('')}</div>`},
res:(v,b)=>{const l=lead(v),r=b.dataset;l.log.push(['tel',`Chiquvchi qoʻngʻiroq, ${r.d}. Natija: ${r.r}.`]);if(+r.s>l.stage)l.stage=+r.s;l.late=0;l.next=r.r==='Qiziqdi'?'Ertaga 11:00':'Ertaga 10:00';$('#call').hidden=true;toast(`${l.name}: ${r.r}. Keyingi qadam ${l.next}.`);re()},
stage:v=>stage(S.open,+v),pay:v=>payDlg(+v),half:v=>{$('#pay-sum').value=v},
tochat:v=>{const l=lead(v);if(!l.log.some(g=>g[0]==='ig'||g[0]==='tg'))l.log.push(['tg','Telegram orqali suhbat boshlandi',1]);S.chat=+v;closeD();go('crm-suhbatlar')},
chat:v=>{S.chat=+v;render(1)},usesugg:()=>{$('#reply').value=sugg(lead(S.chat));$('#reply').focus()},
newlead:()=>modal(`<form data-f="lead"><h2>Yangi lid</h2><label class="f">Ism familiya<input id="n-name" required></label><label class="f">Telefon<input id="n-phone" inputmode="tel" placeholder="+998 90 555 00 00" required></label><label class="f">Kurs<select id="n-course">${opts(Object.fromEntries(Object.entries(COURSE).map(([k,c])=>[k,c.t])))}</select></label><div class="row"><button class="btn p grow">Qoʻshish</button><button type="button" class="btn" data-a="mclose">Bekor qilish</button></div></form>`),
audio:(v,b)=>{const on=b.dataset.on!=='1';b.dataset.on=on?'1':'0';b.innerHTML=ic(on?'pause':'play');clearInterval(b._t);const w=[...b.parentNode.querySelectorAll('.wave i')];let n=w.filter(x=>x.classList.contains('on')).length;if(on)b._t=setInterval(()=>{if(!b.isConnected||n>=w.length){clearInterval(b._t);b.innerHTML=ic('play');b.dataset.on='0';w.forEach(x=>x.classList.remove('on'));return}w[n++].classList.add('on')},180)},
conn:v=>{const c=CON.flatMap(x=>x[1]).find(x=>x[0]===v),on=S.conn[v];const step={ig:['Instagram biznes hisobingizga kiring','Sahifani tanlang','Sinov xabarini yuboring'],tg:['BotFather bergan tokenni kiriting','Salomlashuv matnini tanlang','Botga /start yozib tekshiring'],web:['Kodni nusxalang','Saytning </body> qatoridan oldin qoʻying','Formaga sinov arizasi yuboring']}[v]||['Xizmat hisobingizga kiring','Kalitni nusxalab kiriting','Sinov yuborib tekshiring'];
 modal(`<div><h2>${c[1]}</h2><ol class="stack">${step.map((t,i)=>`<li class="row"><b class="acc">${i+1}</b><span>${esc(t)}</span></li>`).join('')}</ol>${v==='web'?`<code class="code">${esc('<script src="https://crm.nuvi.uz/form.js" data-key="SIZNING_KALIT"></script>')}</code>`:''}<div class="row"><button class="btn ${on?'':'p'} grow" data-a="ctog" data-v="${v}">${on?'Uzish':'Ulash'}</button><button class="btn" data-a="mclose">Yopish</button></div></div>`)},
ctog:v=>{S.conn[v]=S.conn[v]?0:1;$('#modal').close();toast(S.conn[v]?'Ulandi':'Uzildi');render(1)},
go,lesson:v=>{S.lesson=+v;S.quiz=null;S.tab='konspekt';vt=von=0;go('academy-dars')},
vplay:(v,b)=>{von=von?0:1;b.innerHTML=ic(von?'pause':'play');b.setAttribute('aria-label',von?'Pauza':'Ijro')},spd:(v,b)=>{vs=(vs+1)%4;b.textContent=spd[vs]},
cap:()=>{$('#vid').insertAdjacentHTML('beforeend',`<div class="cap"><b>DRM ishlagan qurilmada yozuv shunday qora chiqadi</b><small style="color:#C9C9C6">Skrinshot ham xuddi shunday. Oʻquvchi ekranida dars odatdagidek davom etadi.</small><button class="btn s" data-a="uncap">Darsga qaytish</button></div>`)},uncap:()=>$('.cap').remove(),
done:()=>{const n=lessons()[S.lesson].n;if(S.me===101)S.done=Math.max(S.done,n);S.st[S.me].done=Math.max(S.st[S.me].done,n);S.xp+=20;const nx=S.lesson+1;toast('Dars tugadi, +20 XP',nx<my().n?['#academy-kurs','Keyingi dars']:null);render(1)},
quiz:v=>{if(S.quiz!==null)return;S.quiz=+v;if(S.quiz===1){S.xp+=10;toast('Toʻgʻri, +10 XP')}render(1)},
hw:v=>{S.hw=+v;render(1)},hwgo:v=>{S.me=101;S.hw=+v;go('academy-vazifalar')},ask,
interest:v=>{const l=lead(S.me);l.log.push(['note',`Academy ichida ${COURSE[v].t} kursiga qiziqdi`]);toast(`${COURSE[v].t}: arizangiz CRM’ga tushdi`)},remind:()=>toast('Payshanba 18:30 da Telegram’da eslatamiz'),
as:v=>{S.me=+v;S.lesson=0;go('academy-bosh');toast(`${lead(v).name} koʻrayotgan sahifa`,['#admin-oquvchilar','Adminga qaytish'])},
addlesson:()=>{MODS[2][1].push('Yangi dars');toast('3-modulga qoralama dars qoʻshildi');render(1)},pub:()=>toast('Oʻzgarishlar oʻquvchilarga koʻrindi'),saved:()=>toast('Saqlandi'),blockdev:(v,b)=>{b.disabled=true;b.textContent='Chiqarildi'},invite:()=>toast('Taklif havolasi asosiy tizimda yuboriladi'),
copy:v=>navigator.clipboard.writeText(v).then(()=>toast('Nusxalandi'),()=>toast('Brauzer nusxalashga ruxsat bermadi, matnni qoʻlda belgilang')),
copydec:()=>A.copy('nuvi qarorlari:\n'+DEC.filter(d=>S.dec[d[0]]).map(d=>`${d[1]} ${S.dec[d[0]]}`).join('\n')),
mcp:k=>{const [t,q]=MC[k]();S.mcp.push(['u',q]);const p=S.tools[t];if(p==='off')S.mcp.push(['a','Bu amal admin tomonidan yopilgan.',t]);else if(p==='ask')S.mcp.push(['a','Bu amal tasdiqni talab qiladi.',t,k]);else runM(k);render(1)},
mcpok:k=>{S.mcp.at(-1)[3]=0;runM(k);render(1)},mcpno:()=>{S.mcp.at(-1)[3]=0;S.mcp.push(['a','Bekor qilindi, hech narsa oʻzgarmadi.']);render(1)}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)A[b.dataset.a](b.dataset.v,b);if(e.target===$('#drawer'))closeD()});
const F={
pay:f=>{const id=+f.dataset.i,sum=+$('#pay-sum').value;if(!(sum>0))return;doPay(id,sum,$('#pay-how').value);$('#modal').close();re()},
lead:()=>{const l={...L(200+S.leads.length,$('#n-name').value.trim(),$('#n-course').value,'tel',0,'ng','Birinchi javob',0,'Hozir',[['note','Qoʻlda qoʻshildi']]),phone:$('#n-phone').value.trim()};S.leads.unshift(l);$('#modal').close();toast(l.name+' qoʻshildi');go('crm-lidlar')},
next:()=>{const l=lead(S.open);l.next=$('#next-step').value.trim();l.late=0;toast('Keyingi qadam saqlandi');re()},note:()=>{const v=$('#note-text').value.trim();if(v){lead(S.open).log.push(['note',v]);re()}},
reply:()=>{const v=$('#reply').value.trim();if(!v)return;const l=lead(S.chat);l.log.push([l.src==='ig'?'ig':'tg',v,1]);if(!l.stage)l.stage=1;l.late=0;render(1);$('#reply').focus()},
dial:()=>{const v=$('#dial').value.trim();if(!v)return;const d=v.replace(/\D/g,''),l=S.leads.find(l=>l.phone.replace(/\D/g,'').endsWith(d.slice(-9))&&d.length>=9);call(l?.id,v)},
ask:()=>{const v=$('#ask').value.trim();if(v){ask(v);$('#ask').focus()}},
hw:()=>{const h=S.hws[S.hw],v=$('#hw-text').value.trim();if(!v)return toast('Avval javobingizni yozing');h.ans=v;h.s='wait';h.score=78;h.fb='Tuzilishi joyida. Hookga bitta raqam yoki aniq joy qoʻshsangiz, kuchliroq boʻladi. (Namuna fikr)';S.xp+=50;toast('Topshirildi, +50 XP',['#admin-tekshiruv','Kurator koʻrinishi']);render(1)},
grade:(f,s)=>{const h=S.hws[+f.dataset.i];h.score=+$('#g-score').value;h.fb=$('#g-fb').value;h.s=s?.value==='fix'?'fix':'ok';toast('Baho oʻquvchiga yuborildi',['#academy-vazifalar','Koʻrish']);render()}};
document.addEventListener('submit',e=>{const k=e.target.dataset.f;if(k){e.preventDefault();F[k](e.target,e.submitter)}});
document.addEventListener('input',e=>{if(e.target.id==='q'){S.q=e.target.value;$('#board').innerHTML=board()}if(e.target.id==='vr-o')vt=+e.target.value});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='fsrc'||t.id==='fm'){S[t.id]=t.value;$('#board').innerHTML=board()}
 if(t.dataset.man){S.st[t.dataset.man].man=t.value;render(1);toast(`${lead(t.dataset.man).name}: ${access(t.dataset.man).open} ta dars ochiq`)}
 if(t.dataset.set){const p=t.dataset.set.split('.'),v=t.classList.contains('sw')?+t.checked:t.type==='number'?Math.min(+t.max,Math.max(+t.min,Math.round(+t.value||0))):t.value;let o=S;p.slice(0,-1).forEach(k=>o=o[k]);o[p.at(-1)]=v;if(p[0]==='dec')try{localStorage.nuviDec=JSON.stringify(S.dec)}catch{}const id=t.id;render(1);if(id)document.getElementById(id)?.focus({preventScroll:true})}});
let dg;document.addEventListener('dragstart',e=>{const c=e.target.closest?.('.card');if(c){dg=+c.dataset.v;e.dataTransfer.setData('text/plain',dg);e.dataTransfer.effectAllowed='move'}});
document.addEventListener('dragover',e=>{const c=e.target.closest?.('.col');document.querySelectorAll('.col.over').forEach(x=>x!==c&&x.classList.remove('over'));if(c&&dg){e.preventDefault();c.classList.add('over')}});
document.addEventListener('drop',e=>{const c=e.target.closest?.('.col');if(c&&dg){e.preventDefault();stage(dg,+c.dataset.stage)}});
document.addEventListener('dragend',()=>{dg=0;document.querySelectorAll('.col.over').forEach(x=>x.classList.remove('over'))});
document.addEventListener('contextmenu',e=>{if(e.target.closest('.vid'))e.preventDefault()});
$('#drawer').addEventListener('close',()=>{S.open=null});
function route(){let h=location.hash.slice(1);const m=h.match(/^as-(\d+)$/);if(m&&lead(m[1])){S.me=+m[1];if($('#drawer').open)closeD();history.replaceState(null,'','#academy-kurs');h='academy-kurs'}if(h&&!V[h])h='';if(!h)h=S.view;if($('#drawer').open)closeD();S.view=h;von=0;render();scrollTo(0,0)}
addEventListener('hashchange',route);
const start=d=>{if(d?.leads)S={...S,...d,open:null};else try{S.dec=JSON.parse(localStorage.nuviDec||'{}')}catch{}route()};
const hot=window.claude?.hot;hot?.snapshot?.(()=>S);hot?.ready?hot.ready(start):start(hot?.data);
}
