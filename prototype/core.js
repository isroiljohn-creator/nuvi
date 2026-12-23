const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const som=n=>String(n).replace(/\B(?=(\d{3})+$)/g,' ')+' soʻm';
const mln=n=>(n/1e6).toFixed(1).replace('.0','').replace('.',',')+' mln';
const ini=n=>n.split(' ').map(w=>w[0]).join('').slice(0,2);
const av=(n,d)=>`<span class="av ${d||''}" aria-hidden="true">${esc(ini(n))}</span>`;
const SRC={ig:['Instagram','ig'],tg:['Telegram','tg'],web:['Sayt','web'],tel:['Telefon','phone']};
const STG=['Yangi','Suhbatda','Taklif','Toʻlovda','Oʻquvchi'];
const MGR={ng:'Nigora Aliyeva',sj:'Sardor Joʻrayev'};
const COURSE={cf:{t:'Content Factory',price:4800000,n:24},claude:{t:'Claude Foundation',price:2400000,n:16},ai:{t:'AI praktikum',price:6000000,n:20}};
const MODS=[['Kontent tizimi',['Bitta odam, bitta jamoa ishi','Mijoz va mavzuni tanlash','30 kunlik kontent reja','Kontent gʻoyalar bazasi']],['Ssenariy va hook',['Yaxshi hook qanday yoziladi','Ssenariy uchun prompt','Ovozga mos matn','Ssenariyni tekshirish']],['Rasm va dizayn',['Rasm uchun prompt','Brend uslubida post','Karusel yigʻish','Muqova tayyorlash']],['Video va montaj',['AI bilan video yaratish','Montaj tartibi','Subtitr va ovoz','Reels yigʻish']],['Reklama',['Reklama gʻoyasi','Target sozlash','Natijani oʻqish','Byudjetni taqsimlash']],['Mijoz bilan ishlash',['Xizmat paketi','Birinchi mijoz','Hisobot berish','Yakuniy loyiha']]];
// Rol → faqat oʻziga tegishli mahsulot
const ROLE={
sotuvchi:{who:'Nigora Aliyeva',t:'Sotuvchi',d:'Lidlar va qoʻngʻiroqlar',apps:{CRM:['bugun','lidlar','suhbatlar','qongiroqlar']}},
oquvchi:{who:'Malika Yusupova',t:'Oʻquvchi',d:'Darslar va vazifalar',apps:{Academy:['darslar','vazifalar','reyting']}},
kurator:{who:'Umida Sobirova',t:'Kurator',d:'Vazifa tekshirish va savollar',apps:{Academy:['tekshiruv','savollar','oquvchilar']}},
asoschi:{who:'Isroiljon',t:'Asoschi',d:'Hammasini koʻradi va boshqaradi',apps:{Boshqaruv:['umumiy','jamoa','sozlama'],CRM:['lidlar','suhbatlar','qongiroqlar','tolovlar','hisobot'],Academy:['oquvchilar','kurslar','tekshiruv','savollar']}}};
const NAV={bugun:['Bugun','day'],lidlar:['Lidlar','board'],suhbatlar:['Suhbatlar','chat'],qongiroqlar:['Qoʻngʻiroqlar','phone'],tolovlar:['Toʻlovlar','pay'],hisobot:['Hisobot','chart'],darslar:['Darslar','play'],vazifalar:['Vazifalar','task'],reyting:['Reyting','cup'],tekshiruv:['Tekshiruv','task'],savollar:['Savollar','chat'],oquvchilar:['Oʻquvchilar','users'],kurslar:['Kurslar','book'],umumiy:['Umumiy','chart'],jamoa:['Jamoa','users'],sozlama:['Sozlamalar','gear']};
const L=(id,name,course,src,stage,m,next,late,ago,log)=>({id,name,phone:'+998 90 555 '+String(10+id*7%89)+' '+String(11+id*13%88),course,src,stage,m,next,late,ago,log});
const call0=(d,sum,out)=>['tel',{d,sum,out}];
let S={v:2,role:'',app:'',view:'kirish',sub:'',open:0,chat:0,q:'',fm:'',cur:0,callf:'hammasi',lesson:6,done:6,xp:1240,quiz:-1,donet:0,hw:-1,rv:-1,extra:0,ask:0,
conn:{ig:1,tg:1,web:1,pbx:1,payme:1,click:0},rules:{mode:'ulush',late:1},prot:{drm:1,wm:1,one:1},aiset:{only:1,hint:1},tools:{read:'auto',write:'ask',access:'ask',del:'off'},
leads:[
L(1,'Aziza Karimova','cf','ig',0,'ng','Javob kutyapti',1,'4 daq',[['ig','Assalomu alaykum. Content Factory narxi qancha?']]),
L(2,'Bekzod Rahimov','claude','tg',0,'ng','Javob kutyapti',0,'11 daq',[['tg','Kursga yozilmoqchiman, qachon boshlanadi?'],['tg','Kechqurun oʻqisa boʻladimi?']]),
L(3,'Gulnora Saidova','ai','web',0,'sj','Bugun 15:30',0,'26 daq',[['web','AI praktikum. Oʻzim uchun bot qurmoqchiman']]),
L(4,'Otabek Normatov','cf','tel',1,'ng','Bugun 14:00',0,'1 soat',[call0('3:12','Agentlikda SMM boʻlib ishlaydi, narxni soʻradi. Kechki guruhga qiziqdi.')]),
L(5,'Shahnoza Ergasheva','cf','ig',1,'sj','Kecha 17:00',1,'1 kun',[['ig','Oʻylab koʻraman, rahmat']]),
L(7,'Madina Usmonova','ai','ig',1,'ng','Bugun 15:00',0,'3 soat',[['ig','4 kishimiz, hammamiz oʻqisak boʻladimi?'],call0('6:40','Jamoasi 4 kishi. Umumiy chegirma soʻradi, taklif kutyapti.',1)]),
L(9,'Kamola Yoʻldosheva','cf','ig',2,'sj','Bugun 17:00',0,'1 soat',[['ig','Boʻlib toʻlash bormi?'],['ig','Ha, ikkiga boʻlib toʻlaysiz.',1]]),
L(10,'Sherzod Mirzayev','ai','tel',2,'ng','Ertaga 10:00',0,'1 kun',[call0('4:05','Taklifni rahbariga koʻrsatadi. Muddat uzoq deb oʻylayapti.',1)]),
L(101,'Malika Yusupova','cf','ig',3,'ng','Bugun 18:00',0,'40 daq',[['ig','Assalomu alaykum, reklamangizni koʻrdim'],call0('7:25','Boʻlib toʻlashga rozi. Birinchi qismini toʻladi.',1),['tg','Qolganini bugun kechqurun toʻlayman']]),
L(102,'Javohir Islomov','cf','tg',3,'ng','Toʻlov 6 kun kechikdi',1,'2 kun',[['tg','Oylik tushsa toʻlayman']]),
L(103,'Nilufar Hamidova','claude','web',4,'sj','',0,'2 kun',[['web','Claude Foundation']]),
L(104,'Doniyor Fayziyev','cf','ig',4,'ng','',0,'4 kun',[['ig','Toʻlov qildim, chek mana']])],
st:{101:{paid:2400000,late:0,man:'',done:6,seen:'Bugun'},102:{paid:1600000,late:6,man:'',done:4,seen:'5 kun oldin'},103:{paid:2400000,late:0,man:'',done:11,seen:'Bugun'},104:{paid:4800000,late:0,man:'',done:17,seen:'Kecha'}},
hws:[{t:'Bitta Reels ssenariysi',l:6,s:'new',ans:'',fb:''},{t:'5 ta hook yozing',l:5,s:'fix',ans:'1. Kofe ichishni bilasizmi?\n2. Bizda aksiya bor',fb:'Hooklar umumiy. Har biriga raqam yoki aniq vaziyat qoʻshing.'},{t:'30 kunlik kontent reja',l:3,s:'ok',ans:'Kofe doʻkoni uchun 30 kunlik reja.',fb:'Reja aniq, har postda maqsad bor.'}],
rvs:[{w:'Doniyor Fayziyev',t:'Birinchi mijoz',ans:'Stomatologiyaga yozdim: «Instagramingizda 3 oydan beri post yoʻq. 1 haftada 5 ta video tayyorlab beraman.» Ertaga uchrashamiz.',ai:88,fb:'Taklif aniq va muddat bor. Uchrashuvga bitta namuna video olib boring.'},{w:'Javohir Islomov',t:'30 kunlik kontent reja',ans:'Har kuni post chiqaraman.',ai:41,fb:'Bu hali reja emas. Birinchi hafta uchun 7 ta mavzu yozing.'}],
qs:[{w:'Nilufar Hamidova',q:'Claude mijoz maʼlumotini saqlab qoladimi?',l:'11-dars'},{w:'Malika Yusupova',q:'Ssenariyni ruscha ham yozsam boʻladimi?',l:'6-dars'}],
ai:[['a','Salom. Shu dars boʻyicha savol bering.']],mcp:[]};
const lead=id=>S.leads.find(l=>l.id===+id),price=id=>COURSE[lead(id).course].price;
const paid=id=>S.st[id]?.paid||0,left=id=>price(id)-paid(id);
// Darslar ochilish qoidasi
function access(id){const s=S.st[id],n=COURSE[lead(id).course].n,r=S.rules,R=(open,why,k='')=>({open,n,why,k});
 if(!s)return R(0,'Toʻlov yoʻq','bad');if(s.man==='open')return R(n,'Qoʻlda ochilgan','ok');if(s.man==='close')return R(0,'Qoʻlda yopilgan','bad');
 const p=s.paid/price(id);if(p>=1)return R(n,'Toʻliq toʻlagan','ok');if(r.late&&s.late>3)return R(2,`${s.late} kun kechikkan`,'bad');
 if(r.mode==='toliq')return R(2,'Toʻliq toʻlamagan','bad');return R(Math.max(2,Math.floor(p*n/4)*4),`${Math.round(p*100)}% toʻlagan`)}
const V={};
const head=(t,r='')=>`<div class="head"><h1>${t}</h1>${r}</div>`;
const page=(h,w='')=>`<div class="page ${w}">${h}</div>`;
const back=(h,t)=>`<a class="back" href="#${h}">${ic('back')}${t}</a>`;
const ln=(o)=>`<li><${o.h?'a href="#'+o.h+'"':'button data-a="'+o.a+'" data-v="'+o.v+'"'} class="ln"${o.cur?' aria-current="true"':''}${o.dis?' disabled':''}>${o.i||'<span></span>'}<span><b>${o.t}</b>${o.s?`<small>${o.s}</small>`:''}</span>${o.e?`<span class="end ${o.k||''}">${o.e}</span>`:''}${ic('next')}</${o.h?'a':'button'}></li>`;
const mine=()=>S.leads.filter(l=>S.role!=='sotuvchi'||l.m==='ng');
const todo=()=>mine().filter(l=>l.stage<4&&(l.late||/Bugun|Javob/.test(l.next))).sort((a,b)=>b.late-a.late||(b.id>100)-(a.id>100)&&b.late-a.late||(/Javob/.test(b.next)-/Javob/.test(a.next))||a.next.localeCompare(b.next));
const cnt=()=>({bugun:todo().length,vazifalar:S.hws.filter(h=>h.s==='new'||h.s==='fix').length,tekshiruv:S.rvs.length,savollar:S.qs.length});
const views=()=>S.role?Object.values(ROLE[S.role].apps).flat():[];
function render(keep){const y=scrollY,kx=$('.kan')?.scrollLeft||0;document.body.classList.toggle('in',S.view==='kirish');
 if(S.role){const R=ROLE[S.role],A=Object.keys(R.apps);if(!R.apps[S.app]?.includes(S.view))S.app=A.find(a=>R.apps[a].includes(S.view))||S.app||A[0];const c=cnt();
 $('#side').innerHTML=`<div class="brand">${word('currentColor')}${A.length>1?`<button data-a="apps" aria-expanded="false" aria-label="Mahsulot: ${S.app}">${S.app}${ic('down')}</button><div class="pop" id="menu" popover="auto">${A.map(a=>`<a href="#${R.apps[a][0]}" data-app="${a}"${a===S.app?' aria-current="true"':''}>${a}${ic('check')}</a>`).join('')}</div>`:`<span>${S.app}</span>`}</div>
 <nav id="nav" aria-label="${S.app}">${R.apps[S.app].map(k=>`<a href="#${k}"${k===S.view?' aria-current="page"':''}>${ic(NAV[k][1])}${NAV[k][0]}${c[k]?`<i>${c[k]}</i>`:''}</a>`).join('')}</nav>
 <button class="prof" data-a="prof" aria-label="${R.who}, ${R.t}. Profil">${av(R.who)}<span>${R.who}<small>${R.t}</small></span></button>`}
 $('#main').innerHTML=(V[S.view+(S.sub?'-'+S.sub:'')]||V[S.view])();
 if($('.kan'))$('.kan').scrollLeft=kx;if(keep)scrollTo(0,y);document.querySelectorAll('.msgs').forEach(m=>m.scrollTop=m.scrollHeight)}
const T=$('#toast');for(const d of document.querySelectorAll('dialog'))d.addEventListener('close',()=>document.body.append(T));
let tt;function toast(t){setTimeout(()=>($('#modal[open]')||$('#drawer[open]')||document.body).append(T));T.innerHTML=`<div>${esc(t)}</div>`;clearTimeout(tt);tt=setTimeout(()=>T.innerHTML='',4500)}
const modal=h=>{$('#modal').innerHTML=h+`<button class="mx" data-a="mclose" aria-label="Yopish">${ic('x')}</button>`;if(!$('#modal').open)$('#modal').showModal()};
const opts=(o,v)=>Object.entries(o).map(([k,t])=>`<option value="${k}"${k===String(v)?' selected':''}>${t}</option>`).join('');
const radio=(n,o,v,set)=>`<fieldset aria-label="${n}">${Object.entries(o).map(([k,t])=>`<label class="opt"><input type="radio" name="${n}" id="${n}-${k||'x'}" value="${k}" data-set="${set}"${k===String(v)?' checked':''}><span>${t}</span></label>`).join('')}</fieldset>`;
V.kirish=()=>`<div class="gate">${PAT.nu(900,1100,undefined,undefined,.34)}<div><div class="wmk">${word('currentColor')}</div><h1>Kim boʻlib kirasiz?</h1><ul class="rows">${Object.entries(ROLE).map(([k,r])=>ln({a:'enter',v:k,i:av(r.who,'d'),t:r.t,s:r.d})).join('')}</ul><small>Bu tanlov faqat prototipda. Haqiqiy tizimda telefon raqami bilan kiriladi va har kim faqat oʻz sahifasini koʻradi. Maʼlumotlar namuna.</small></div></div>`;
