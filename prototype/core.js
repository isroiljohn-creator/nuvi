const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const som=n=>String(n).replace(/\B(?=(\d{3})+$)/g,' ')+' soʻm';
const mln=n=>(n/1e6).toFixed(1).replace('.0','').replace('.',',')+' mln';
const ini=n=>n.split(' ').map(w=>w[0]).join('').slice(0,2);
const SRC={ig:['Instagram','ig'],tg:['Telegram','tg'],web:['Sayt','web'],tel:['Qoʻngʻiroq','phone']};
const src=(s,t=1)=>`<span class="tag" title="${SRC[s][0]}">${ic(SRC[s][1])}${t?SRC[s][0]:''}</span>`;
const STG=['Yangi','Bogʻlanildi','Malakali','Taklif','Toʻlov kutilmoqda','Toʻlandi'];
const MGR={ng:'Nigora Aliyeva',sj:'Sardor Joʻrayev',dt:'Dilnoza Tosheva'};
const COURSE={cf:{t:'Content Factory',price:4800000,n:24},claude:{t:'Claude Foundation',price:2400000,n:16},ai:{t:'AI praktikum',price:6000000,n:20}};
const MODS=[
['Kontent tizimi',['Bitta odam, bitta jamoa ishi','Mijoz va mavzuni tanlash','30 kunlik kontent reja','Kontent gʻoyalar bazasi']],
['Ssenariy va hook',['Yaxshi hook qanday yoziladi','Ssenariy uchun prompt','Ovozga mos matn','Ssenariyni tekshirish']],
['Rasm va dizayn',['Rasm uchun prompt','Brend uslubida post','Karusel yigʻish','Muqova tayyorlash']],
['Video va montaj',['AI bilan video yaratish','Montaj tartibi','Subtitr va ovoz','Reels yigʻish']],
['Reklama',['Reklama gʻoyasi','Target sozlash','Natijani oʻqish','Byudjetni taqsimlash']],
['Mijoz bilan ishlash',['Xizmat paketi','Birinchi mijoz','Hisobot berish','Yakuniy loyiha']]];
const L=(id,name,course,s,stage,m,next,late,ago,log)=>({id,name,phone:'+998 90 555 '+String(10+id*7%89)+' '+String(11+id*13%88),course,src:s,stage,m,next,late,ago,log:log||[]});
const S0={me:101,app:'crm',view:'crm-bugun',open:null,chat:2,q:'',fsrc:'',fm:'',mode:'board',lesson:6,done:6,xp:1240,quiz:null,tab:'konspekt',hw:0,callf:'hammasi',mcpc:'claude',conn:{ig:1,tg:1,web:1,meta:0,pbx:1,zad:0,sip:0,payme:1,click:1,uzum:0,hook:0},dist:'navbat',
rules:{mode:'ulush',late:1,grace:3,demo:2},prot:{drm:1,wm:1,dev:2,one:1,exp:1},aiset:{only:1,hint:1,esc:1,tone:'Sodda va sabrli'},dec:{},
leads:[
L(1,'Aziza Karimova','cf','ig',0,'ng','Birinchi javob',1,'4 daq',[['ig','Assalomu alaykum. Content Factory narxi qancha?']]),
L(2,'Bekzod Rahimov','claude','tg',0,'sj','Birinchi javob',0,'11 daq',[['tg','Kursga yozilmoqchiman, qachon boshlanadi?'],['tg','Kechqurun oʻqisa boʻladimi?']]),
L(3,'Gulnora Saidova','ai','web',0,'dt','Bugun 15:30',0,'26 daq',[['web','Saytdagi forma: AI praktikum, oʻzim uchun bot qurmoqchiman']]),
L(4,'Otabek Normatov','cf','tel',1,'ng','Bugun 14:00',0,'1 soat',[['tel','Kiruvchi qoʻngʻiroq, 3:12. Agentlikda SMM boʻlib ishlaydi, narxni soʻradi.']]),
L(5,'Shahnoza Ergasheva','cf','ig',1,'sj','Kecha 17:00',1,'1 kun',[['ig','Oʻylab koʻraman, rahmat']]),
L(6,'Jamshid Qodirov','claude','tg',1,'dt','Bugun 16:15',0,'2 soat',[['tg','Offlayn guruh bormi?']]),
L(7,'Madina Usmonova','ai','ig',2,'ng','Bugun 15:00',0,'3 soat',[['ig','Menda 4 kishilik jamoa bor, hammamiz oʻqisak boʻladimi?'],['tel','Chiquvchi qoʻngʻiroq, 6:40. Jamoa uchun taklif kutyapti.']]),
L(8,'Rustam Xolmatov','cf','web',2,'sj','Ertaga 11:00',0,'5 soat',[['web','Saytdagi forma: Content Factory']]),
L(9,'Kamola Yoʻldosheva','cf','ig',3,'dt','Bugun 17:00',0,'1 soat',[['ig','Boʻlib toʻlash bormi?'],['ig','Ha, ikkiga boʻlib toʻlaysiz. Taklifni yubordim.',1]]),
L(10,'Sherzod Mirzayev','ai','tel',3,'ng','Ertaga 10:00',0,'1 kun',[['tel','Chiquvchi qoʻngʻiroq, 4:05. Taklifni rahbariga koʻrsatadi.']]),
L(101,'Malika Yusupova','cf','ig',4,'ng','Bugun 18:00',0,'40 daq',[['ig','Assalomu alaykum, reklamangizni koʻrdim'],['tel','Chiquvchi qoʻngʻiroq, 7:25. Boʻlib toʻlashga rozi, birinchi qism toʻlandi.'],['tg','Qolganini bugun kechqurun toʻlayman']]),
L(102,'Javohir Islomov','cf','tg',4,'sj','6 kun kechikdi',1,'2 kun',[['tg','Oylik tushsa toʻlayman']]),
L(103,'Nilufar Hamidova','claude','web',5,'dt','',0,'2 kun',[['web','Saytdagi forma: Claude Foundation']]),
L(104,'Doniyor Fayziyev','cf','ig',5,'ng','',0,'4 kun',[['ig','Toʻlov qildim, chek mana']])],
st:{101:{paid:2400000,late:0,due:'Bugun',man:'',done:6,dev:1},102:{paid:1600000,late:6,due:'6 kun oldin',man:'',done:4,dev:2},103:{paid:2400000,late:0,due:'',man:'',done:11,dev:1},104:{paid:4800000,late:0,due:'',man:'',done:17,dev:2}},
hws:[{t:'30 kunlik kontent reja',l:3,s:'ok',score:92,ans:'Kofe doʻkoni uchun 30 kunlik reja tuzdim.',fb:'Reja aniq, har postda maqsad bor. Keyingi safar har haftaga bitta savolli post qoʻshing.'},{t:'5 ta hook yozing',l:5,s:'fix',score:64,ans:'1. Kofe ichishni bilasizmi? 2. Bizda aksiya bor',fb:'2 ta hook umumiy boʻlib qolgan. Raqam yoki aniq vaziyat qoʻshib, 2- va 4-hookni qayta yozing.'},{t:'Bitta Reels ssenariysi',l:6,s:'new',score:0,ans:'',fb:''}],
calls:[[4,'in','12:42','3:12','ng','SMM boʻlib ishlaydi, narxni soʻradi. Kechqurungi guruhga qiziqdi. Keyingi qadam: 14:00 da qayta qoʻngʻiroq.'],[7,'out','11:20','6:40','ng','Jamoasi 4 kishi. Umumiy chegirma soʻradi. Keyingi qadam: jamoa uchun taklif yuborish.'],[5,'miss','10:58','','sj',''],[101,'out','10:15','7:25','ng','Birinchi qism toʻlangan. Qolganini bugun toʻlaydi. Keyingi qadam: 18:00 da eslatish.'],[10,'out','Kecha 16:30','4:05','ng','Taklifni rahbariga koʻrsatadi. Eʼtiroz: muddat uzoq. Keyingi qadam: ertaga 10:00.'],[8,'miss','Kecha 13:07','','sj','']],
ai:[['a','Salom. Dars yuzasidan savolingiz boʻlsa, yozing. Vazifani siz uchun bajarmayman, lekin yoʻlini koʻrsataman.']],
mcp:[],log:[['11:32','Claude','lidlar_royxati','Bugungi lidlar oʻqildi'],['10:05','ChatGPT','hisobot_olish','Haftalik sotuv hisoboti'],['Kecha','Claude','dars_yaratish','«Karusel yigʻish» qoralama boʻldi']]};
let S=structuredClone(S0);
const lead=id=>S.leads.find(l=>l.id===+id);
const price=id=>COURSE[lead(id).course].price;
// Darslar ochilish qoidasi: CRM toʻlovi + admin qoidasi + qoʻlda belgilash
function access(id){const s=S.st[id],n=COURSE[lead(id).course].n,r=S.rules;
 if(!s)return{open:0,n,why:'Toʻlov yoʻq',k:'bad'};
 const demo=Math.min(r.demo,n);
 if(s.man==='open')return{open:n,n,why:'Admin ochgan',k:'ok'};
 if(s.man==='close')return{open:0,n,why:'Admin yopgan',k:'bad'};
 const p=s.paid/price(id);
 if(p>=1)return{open:n,n,why:'Toʻliq toʻlangan',k:'ok'};
 if(r.late&&s.late>r.grace)return{open:demo,n,why:`${s.late} kun kechikkan, yopildi`,k:'bad'};
 if(r.mode==='toliq')return{open:demo,n,why:'Toʻliq toʻlov kutilmoqda',k:'bad'};
 return{open:Math.max(demo,Math.floor(p*n/4)*4),n,why:`${Math.round(p*100)}% toʻlangan`,k:s.late?'bad':''}}
const NAV={
crm:[['bugun','Bugun','day'],['lidlar','Lidlar','board'],['suhbatlar','Suhbatlar','chat'],['qongiroqlar','Qoʻngʻiroqlar','phone'],['tolovlar','Toʻlovlar','pay'],['hisobot','Hisobot','chart'],['ulanishlar','Ulanishlar','plug']],
academy:[['bosh','Bosh sahifa','day'],['kurs','Mening kursim','book'],['dars','Dars','play'],['vazifalar','Vazifalar','task'],['reyting','Reyting','cup'],['ustoz','AI ustoz','ai']],
admin:[['oquvchilar','Oʻquvchi va ruxsat','users'],['kurslar','Kurslar','book'],['tekshiruv','Vazifa tekshiruvi','task'],['ustoz','AI ustoz','ai'],['himoya','Video himoyasi','shield'],['mcp','Claude va GPT','plug'],['jamoa','Jamoa','users']],
reja:[['tizim','Tizim va qarorlar','map']]};
const V={};
const head=(t,p,r='')=>`<div class="head"><div><h1>${t}</h1>${p?`<p>${p}</p>`:''}</div>${r}</div>`;
const cnt=()=>({'crm-lidlar':S.leads.filter(l=>l.stage===0).length,'crm-qongiroqlar':S.calls.filter(c=>c[1]==='miss').length,'academy-vazifalar':S.hws.filter(h=>h.s==='new'||h.s==='fix').length});
function render(keep){
 const [app]=S.view.split('-');S.app=app;const y=scrollY;const kx=$('.kan')?.scrollLeft||0;
 const who=app==='academy'?lead(S.me).name:app==='crm'?MGR.ng:'Administrator';
 $('#top').innerHTML=`<a class="logo" href="#crm-bugun">${word('#fff')}</a><nav class="apps" aria-label="Mahsulotlar">${[['crm','CRM','bugun'],['academy','Academy','bosh'],['admin','Admin','oquvchilar'],['reja','Reja','tizim']].map(([k,t,v])=>`<a href="#${k}-${v}"${k===app?' aria-current="true"':''}>${t}</a>`).join('')}</nav><div class="who"><span class="av">${ini(who)}</span><span>${esc(who)}</span></div>`;
 const c=cnt();
 $('#nav').innerHTML=NAV[app].map(([k,t,i])=>{const h=app+'-'+k;return `<a href="#${h}"${h===S.view?' aria-current="page"':''}>${ic(i)}${t}${c[h]?`<i>${c[h]}</i>`:''}</a>`}).join('')+'<p>Prototip. Ismlar, narxlar va raqamlar namuna.</p>';
 $('#main').innerHTML=V[S.view]();
 if($('.kan'))$('.kan').scrollLeft=kx;
 if(keep)scrollTo(0,y);
 document.querySelectorAll('.msgs').forEach(m=>m.scrollTop=m.scrollHeight);
 $('#nav [aria-current]')?.scrollIntoView({block:'nearest',inline:'center'});
}
const T=$('#toast');for(const d of document.querySelectorAll('dialog'))d.addEventListener('close',()=>document.body.append(T));
let tt;function toast(t,link){setTimeout(()=>($('#modal[open]')||$('#drawer[open]')||document.body).append(T));T.innerHTML=`<div><span>${esc(t)}</span>${link?`<a href="${link[0]}">${link[1]}</a>`:''}</div>`;clearTimeout(tt);tt=setTimeout(()=>T.innerHTML='',6000)}
const modal=h=>{$('#modal').innerHTML=h;if(!$('#modal').open)$('#modal').showModal()};
const opts=(o,v)=>Object.entries(o).map(([k,t])=>`<option value="${k}"${k===String(v)?' selected':''}>${t}</option>`).join('');
const seg=(act,o,v)=>`<div class="seg">${Object.entries(o).map(([k,t])=>`<button data-a="${act}" data-v="${k}" aria-pressed="${k===String(v)}">${t}</button>`).join('')}</div>`;
const sw=(id,path,v,l)=>`<input type="checkbox" class="sw" role="switch" id="${id}" data-set="${path}" aria-label="${l}"${v?' checked':''}>`;
