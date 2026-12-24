/* Savolli bot va hujjatlar (shartnoma, hisob) */
const BK={choice:'Tugmali savol',text:'Yozib javob beradi',phone:'Raqamini soʻrash',end:'Xayrlashuv'},nid=()=>'n'+Math.random().toString(36).slice(2,8);
const newBot=()=>{const[a,b,c,d]=[nid(),nid(),nid(),nid()],C=ME.schema.courses.slice(0,9).map(x=>({t:x.title.slice(0,20).trim(),to:b,tag:''}));return{name:'Yangi mijoz',start:'new',word:'',active:true,nodes:[{id:a,kind:'choice',text:'Assalomu alaykum, {ism}. Qaysi kurs qiziqtiradi?',save:'course',options:[...C,{t:'Hali bilmayman',to:b,tag:''}]},{id:b,kind:'choice',text:'Bu sohada tajribangiz bormi?',save:'',options:[{t:'Ha',to:c,tag:'tajribali'},{t:'Yoʻq',to:c,tag:''}]},{id:c,kind:'phone',text:'Raqamingizni yuboring, menejer sizga qoʻngʻiroq qiladi.',to:d},{id:d,kind:'end',text:'Rahmat. Menejer tez orada yozadi.'}]}};
const stepName=(n,i)=>{const s=(n.text||BK[n.kind]).replace(/\s+/g,' ');return `${i+1}. ${s.length>36?s.slice(0,34).trim()+'…':s}`};
const toSel=(id,n,v,t)=>`<select id="${id}" aria-label="${t}">${opts([['','Sotuvchiga berish'],...D.b.nodes.map((x,i)=>[x.id,stepName(x,i),x]).filter(x=>x[0]!==n.id).map(x=>[x[0],x[1]])],v)}</select>`;
const saveSel=(i,n)=>f('Javobni kartaga yozish',`<select id="bs-${i}">${opts([['','Yozilmasin'],['name','Ism'],['course','Kurs'],...ME.schema.fields.map(x=>[x.id,x.name])],n.save)}</select>`);
const nodeUI=(n,i)=>`<section class="box nd"><div class="row sp"><h2>${i+1}-qadam</h2><button type="button" class="btn ic" data-a="nodedel" data-v="${i}" aria-label="${i+1}-qadamni oʻchirish">${ic('x')}</button></div><div class="stack">${f('Turi',`<select id="bk-${i}" data-c="nodekind" data-k="${i}">${opts(BK,n.kind)}</select>`)}${f('Bot nima yozadi',`<textarea id="bt-${i}" rows="2" maxlength="1000" required>${esc(n.text)}</textarea>`)}
 ${n.kind==='choice'?`<div class="f"><small>Javoblar va keyingi qadam</small>${n.options.map((o,j)=>`<div class="an"><input id="bo-${i}-${j}" value="${esc(o.t)}" maxlength="20" placeholder="Javob" aria-label="${j+1}-javob" required>${toSel(`bg-${i}-${j}`,n,o.to,`${j+1}-javobdan keyin`)}<input id="ba-${i}-${j}" value="${esc(o.tag)}" maxlength="40" placeholder="Teg" aria-label="${j+1}-javob tegi"><button type="button" class="btn ic" data-a="optdel" data-v="${i}/${j}" aria-label="${j+1}-javobni oʻchirish">${ic('x')}</button></div>`).join('')}${n.options.length<10?`<button type="button" class="btn t" style="justify-self:start" data-a="optadd" data-v="${i}">Javob qoʻshish</button>`:''}</div>${saveSel(i,n)}`:n.kind==='end'?'<small>Shundan keyin suhbat sotuvchiga oʻtadi.</small>':(n.kind==='text'?saveSel(i,n):'')+f('Keyingi qadam',toSel('bg-'+i,n,n.to,'Keyingi qadam'))}</div></section>`;
X.bot=[async()=>{const d=await get('/bots');if(S.arg==='bot')return d;const i=+S.arg.slice(4);return{b:d.list.find(b=>b.id===i)||newBot()}},d=>d.list?sub('Savolli bot',(d.on?'':`<p class="dim" style="margin-bottom:24px">Bot Telegram yoki Instagram ulanganda ishlaydi. <a href="#sozlama/ulanish">Ulash</a></p>`)+(d.list.length?`<ul class="rows">${d.list.map(b=>ln({h:'sozlama/bot-'+b.id,i:ic('ai'),t:esc(b.name),s:b.start==='new'?'Yangi mijoz yozganda':'Kalit soʻz: '+esc(b.word),e:b.active?`${b.done} / ${b.runs} oxirigacha javob berdi`:'Oʻchiq'})).join('')}</ul>`:empty('Bot yangi mijozga savol beradi, javobini kartaga yozadi va sotuvchiga topshiradi.')),`<button class="btn p" data-a="go" data-v="sozlama/bot-0">${ic('plus')}Bot qoʻshish</button>`):
 page(back('sozlama/bot','Savolli bot')+head(d.b.id?esc(d.b.name):'Yangi bot',`<button class="btn" data-a="simstart">${ic('play')}Sinab koʻrish</button>`)+`<form novalidate data-f="bot"><div class="stack">${f('Nomi',`<input id="b-name" value="${esc(d.b.name)}" maxlength="80" required>`)}${f('Qachon boshlanadi',`<select id="b-start" data-c="botstart">${opts({new:'Yangi mijoz birinchi marta yozganda',word:'Mijoz kalit soʻz yozganda'},d.b.start)}</select>`)}${d.b.start==='word'?f('Kalit soʻzlar, vergul bilan',`<input id="b-word" value="${esc(d.b.word)}" maxlength="200" placeholder="narx, kurs" required>`):''}</div><div class="stack" style="margin-top:24px">${d.b.nodes.map(nodeUI).join('')}</div>${d.b.nodes.length<30?'<button type="button" class="btn t" data-a="nodeadd">Qadam qoʻshish</button>':''}
 <div class="gap"><label class="opt"><input type="checkbox" role="switch" class="sw" id="b-on"${d.b.active?' checked':''}><span>Yoqilgan</span></label></div><small>Sotuvchi yozsa yoki mijoz savolni ikki marta tushunmasa, bot toʻxtaydi. 30 daqiqa javob boʻlmasa, sotuvchiga eslatiladi. {ism} oʻrniga mijoz ismi qoʻyiladi.</small><div class="row" style="margin-top:24px"><button class="btn p">Saqlash</button>${d.b.id?`<button type="button" class="btn t" style="color:var(--bad)" data-a="botdel" data-v="${d.b.id}">Oʻchirish</button>`:''}</div></form>`)];
const botRead=()=>{const b=D.b;b.name=val('b-name');b.start=$('#b-start').value;if($('#b-word'))b.word=val('b-word');b.active=$('#b-on').checked;b.nodes.forEach((n,i)=>{n.text=$('#bt-'+i).value;if($('#bs-'+i))n.save=$('#bs-'+i).value;if($('#bg-'+i))n.to=$('#bg-'+i).value;if(n.kind==='choice')n.options.forEach((o,j)=>{const e=$(`#bo-${i}-${j}`);if(e)Object.assign(o,{t:e.value,to:$(`#bg-${i}-${j}`).value,tag:$(`#ba-${i}-${j}`).value})})})};
const botEdit=fn=>{botRead();S.dirty=1;fn(D.b.nodes);draw(1)};
M.nodeadd=()=>{botEdit(N=>N.push({id:nid(),kind:'choice',text:'',save:'',options:[{t:'',to:'',tag:''}]}));$('#bt-'+(D.b.nodes.length-1)).focus()};
M.nodedel=v=>{if(D.b.nodes.length<2)return toast('Kamida bitta qadam qolsin');botEdit(N=>{const[x]=N.splice(v,1);for(const n of N){if(n.to===x.id)n.to='';n.options?.forEach(o=>{if(o.to===x.id)o.to=''})}})};
M.optadd=v=>{botEdit(N=>N[v].options.push({t:'',to:'',tag:''}));$(`#bo-${v}-${D.b.nodes[v].options.length-1}`).focus()};
M.optdel=v=>{const[i,j]=v.split('/');if(D.b.nodes[i].options.length<2)return toast('Kamida bitta javob qolsin');botEdit(N=>N[i].options.splice(j,1))};
MC.nodekind=t=>{const i=+t.dataset.k,k=t.value;botEdit(N=>{const n=N[i];n.kind=k;if(k==='choice')n.options??=[{t:'',to:'',tag:''}];n.save??='';n.to??=''});foc(`#bk-${i}-b`)};
MC.botstart=()=>{botRead();draw(1);foc('#b-start-b')};
MF.bot=async()=>{botRead();await post('/bots',D.b);toast('Saqlandi');go('sozlama/bot')};
M.botdel=v=>sure('Bot oʻchirilsinmi?','Oʻchirish','botdel2',v);M.botdel2=async v=>{S.dirty=0;await del('/bots/'+v);shut();go('sozlama/bot')};
/* Sinab koʻrish: hech kimga xabar ketmaydi */
let SIM=null;
const simDraw=()=>{const n=SIM.n,done=!n||n.kind==='end';modal(`<div class="sim"><h1>Sinab koʻrish</h1><div class="msgs">${SIM.log.map(m=>`<div class="m ${m.me?'':'o'}">${esc(m.t)}</div>`).join('')}${done?'<p class="ev">Suhbat sotuvchiga oʻtdi</p>':''}</div>${done?'<button class="btn w" data-a="simstart">Boshidan</button>':n.kind==='choice'?`<div class="chips">${n.options.filter(o=>o.t.trim()).map(o=>`<button class="btn" data-a="simpick" data-v="${n.options.indexOf(o)}">${esc(o.t)}</button>`).join('')}</div>`:`<form novalidate class="row" data-f="sim"><input id="sim-t" aria-label="Javob" placeholder="${n.kind==='phone'?'90 123 45 67':'Javob yozing'}" required><button class="btn p">Yuborish</button></form>`}</div>`);const b=$('#modal .msgs');b.scrollTop=b.scrollHeight};
const simGo=id=>{SIM.n=D.b.nodes.find(n=>n.id===id)||null;if(SIM.n)SIM.log.push({t:SIM.n.text.replaceAll('{ism}','Aziza')});simDraw()};
M.simstart=()=>{botRead();SIM={log:[]};simGo(D.b.nodes[0].id)};M.simpick=v=>{const o=SIM.n.options[v];SIM.log.push({t:o.t,me:1});simGo(o.to)};MF.sim=async()=>{SIM.log.push({t:val('sim-t'),me:1});simGo(SIM.n.to)};

/* ---------- Shartnoma va hisob ---------- */
const DT=[['Shartnoma',`# Oʻquv xizmati shartnomasi
Raqami: {raqam}
Sana: {sana}

{firma} (keyingi oʻrinlarda «Ijrochi») va {ism} (keyingi oʻrinlarda «Buyurtmachi») quyidagicha kelishdi.

## 1. Shartnoma mavzusi
Ijrochi «{kurs}» kursi boʻyicha oʻquv xizmatini koʻrsatadi, Buyurtmachi uning haqini toʻlaydi.

## 2. Narx va toʻlov
Xizmat narxi: {narx} ({narx_soz}).

## 3. Tomonlar rekvizitlari
{rekvizit}`],['Toʻlov uchun hisob',`# Toʻlov uchun hisob
Raqami: {raqam}
Sana: {sana}
Toʻlovchi: {ism}, {telefon}

{jadval}

Toʻlandi: {tolangan}
Toʻlanishi kerak: {qoldiq}

{rekvizit}`]];
X.hujjat=[async()=>{const d=await get('/doc-templates');if(S.arg==='hujjat')return d;const k=S.arg.slice(7);return{...d,t:k[0]==='t'?{title:DT[k[1]][0],body:DT[k[1]][1]}:d.list.find(t=>t.id===+k)||{title:'',body:''}}},d=>d.t?
 page(back('sozlama/hujjat','Shartnoma va hisob')+head(d.t.id?esc(d.t.title):'Yangi shablon')+`<form novalidate data-f="doctpl" data-i="${d.t.id||0}"><div class="stack">${f('Nomi',`<input id="dt-t" value="${esc(d.t.title)}" maxlength="120" required>`)}${f('Matn',`<textarea id="dt-b" rows="18" maxlength="30000" required>${esc(d.t.body)}</textarea>`)}<div class="f"><small>Bosing, matnga qoʻshiladi. Hujjatda oʻrniga kartadagi maʼlumot chiqadi.</small><div class="chips">${Object.entries(d.marks).map(([k,t])=>`<button type="button" class="btn sm" data-a="mark" data-v="${esc(k)}" data-tip="${esc(t)}">${esc(k)}</button>`).join('')}</div></div><small># bilan boshlangan qator sarlavha boʻladi, ## kichik sarlavha.</small></div><div class="row" style="margin-top:24px"><button class="btn p">Saqlash</button>${d.t.id?`<button type="button" class="btn t" style="color:var(--bad)" data-a="dtdel" data-v="${d.t.id}">Oʻchirish</button>`:''}</div></form>`):
 sub('Shartnoma va hisob',`<ul class="rows" style="margin-bottom:32px">${ln({a:'org',v:0,i:ic('home'),t:'Rekvizitlar',s:esc(d.org.firma)||'Firma nomi, STIR, hisob raqami',e:d.org.firma?'':'Toʻldirish'})}</ul><h2>Shablonlar</h2>${d.list.length?`<ul class="rows">${d.list.map(t=>ln({h:'sozlama/hujjat-'+t.id,i:ic('file'),t:esc(t.title)})).join('')}</ul>`:`<p class="dim" style="margin-bottom:12px">Tayyoridan boshlang. Matnini yuristga koʻrsatib oling.</p><ul class="rows">${DT.map((t,i)=>ln({h:'sozlama/hujjat-t'+i,i:ic('file'),t:t[0]})).join('')}</ul>`}`,`<button class="btn p" data-a="go" data-v="sozlama/hujjat-0">${ic('plus')}Shablon qoʻshish</button>`)];
M.mark=v=>{const t=$('#dt-b'),s=`{${v}}`;if(!t.selectionEnd)t.selectionStart=t.selectionEnd=t.value.length;t.setRangeText(s,t.selectionStart,t.selectionEnd,'end');S.dirty=1;t.focus()};
MF.doctpl=async x=>{await post('/doc-templates',{id:+x.dataset.i||undefined,title:val('dt-t'),body:val('dt-b')});toast('Saqlandi. Lid kartasidan chiqarasiz.');refreshMe();go('sozlama/hujjat')};
M.dtdel=v=>sure('Shablon oʻchirilsinmi?','Oʻchirish','dtdel2',v,'Oldin chiqarilgan hujjatlar qoladi.');M.dtdel2=async v=>{S.dirty=0;await del('/doc-templates/'+v);shut();refreshMe();go('sozlama/hujjat')};
M.org=()=>modal(`<form novalidate data-f="org"><h1>Rekvizitlar</h1>${Object.entries(D.labels).map(([k,t])=>f(t,`<input id="or-${k}" value="${esc(D.org[k])}" maxlength="200">`)).join('')}${foot('Saqlash')}</form>`);
MF.org=async()=>{await patch('/settings/org',Object.fromEntries(Object.keys(D.labels).map(k=>[k,val('or-'+k)])));shut();toast('Saqlandi');load(1)};
/* lid kartasida */
const cardDocs=d=>ME.schema.docs.length||d.docs.length?`<div class="stack" style="gap:4px"><div class="row sp"><small>Hujjatlar</small>${ME.schema.docs.length?`<button type="button" class="btn t" data-a="newdoc" data-v="${d.lead.id}">${ic('plus')}Hujjat chiqarish</button>`:''}</div>${d.docs.length?`<ul class="rows">${d.docs.map(x=>ln({a:'doc',v:x.id,i:ic('file'),t:esc(x.title),s:x.number,e:day(x.created_at)})).join('')}</ul>`:''}</div>`:'';
M.newdoc=v=>{const T=ME.schema.docs;if(T.length===1)return M.mkdoc(`${v}/${T[0].id}`);modal(`<div><h1>Qaysi hujjat?</h1><ul class="rows">${T.map(t=>ln({a:'mkdoc',v:`${v}/${t.id}`,i:ic('file'),t:esc(t.title)})).join('')}</ul></div>`)};
M.mkdoc=async v=>{const[l,t]=v.split('/'),r=await post(`/leads/${l}/docs`,{template_id:+t});await openLead(l);M.doc(r.id)};
M.doc=v=>{const x=L.docs.find(x=>x.id===+v);modal(`<div><div><h1>${esc(x.title)}</h1><small>${x.number}, ${day(x.created_at)}</small></div><a class="btn p w" href="${esc(x.url)}" target="_blank" rel="noopener">Ochish yoki PDF saqlash</a>${L.can?`<button class="btn w" data-a="senddoc" data-v="${x.id}">Mijozga yuborish</button>`:''}<button class="btn w" data-a="copy" data-v="${esc(x.url)}">Havolani nusxalash</button>${lead()?`<button class="btn t" style="color:var(--bad)" data-a="deldoc" data-v="${x.id}">Hujjatni oʻchirish</button>`:''}</div>`)};
M.senddoc=async v=>{await post(`/docs/${v}/send`);await afterTask('Hujjat yuborildi')};
M.deldoc=v=>sure('Hujjat oʻchirilsinmi?','Oʻchirish','deldoc2',v,'Mijozga yuborilgan havola ham ochilmay qoladi.');M.deldoc2=async v=>{await del('/docs/'+v);await afterTask('Hujjat oʻchirildi')};
