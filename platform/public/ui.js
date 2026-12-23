// nuvi dropdown, izoh, fayl va maydon xatolari: brauzerniki oʻrniga
{
let uid=0;const phone=()=>innerWidth<=560;
// Ochiq roʻyxat tugmasiga ergashadi: sahifa surilsa yoki karta choʻzilsa ham. Tugma koʻrinmay qolsa, yopiladi.
const fit=(b,p)=>{if(phone()){p.style.cssText='';return}const r=b.getBoundingClientRect(),h=p.offsetHeight,w=Math.max(r.width,p.offsetWidth),up=r.bottom+8+h>innerHeight&&r.top>h+8;p.style.cssText=`min-width:${r.width}px;top:${up?r.top-h-8:r.bottom+8}px;left:${Math.max(8,Math.min(r.left,innerWidth-w-8))}px`};
window.place=(b,p)=>{p.showPopover();fit(b,p);let last='';const follow=()=>{if(!p.matches(':popover-open'))return;const r=b.getBoundingClientRect(),k=[r.x,r.y,r.width,p.offsetHeight].join();if(!b.isConnected||r.bottom<0||r.top>innerHeight)return p.hidePopover();if(k!==last){last=k;fit(b,p)}requestAnimationFrame(follow)};requestAnimationFrame(follow)};
function select(s){if(s._ui)return;s._ui=1;const id=s.id||'s'+uid++,lab=s.closest('label.f'),name=s.getAttribute('aria-label')||lab?.firstChild?.textContent.trim()||document.querySelector(`label[for="${id}"]`)?.textContent||'Tanlash';
 const f=document.querySelector(`label[for="${id}"]`);if(f)f.htmlFor=id+'-b';
 const w=document.createElement('span');w.className='sel';w.style.cssText=s.style.cssText;s.before(w);w.append(s);s.hidden=true;s.tabIndex=-1;
 w.insertAdjacentHTML('afterbegin',`<button type="button" id="${id}-b" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}-l"><span></span>${ic('down')}</button><div class="pop" popover="auto" id="${id}-l" role="listbox" aria-label="${esc(name)}">${[...s.options].map((o,i)=>`<div role="option" id="${id}-${i}" data-i="${i}"><span>${esc(o.text)}</span>${ic('check')}</div>`).join('')}</div>`);
 const b=w.firstChild,p=b.nextSibling,O=[...p.children];let at=0,was=0,typed='',tm;
 const sync=()=>{b.firstChild.textContent=s.options[s.selectedIndex]?.text||'';b.setAttribute('aria-label',name+': '+b.firstChild.textContent);O.forEach((o,i)=>o.setAttribute('aria-selected',i===s.selectedIndex))};
 const hi=i=>{at=(i+O.length)%O.length;O.forEach((o,j)=>o.classList.toggle('at',j===at));b.setAttribute('aria-activedescendant',O[at].id);O[at].scrollIntoView({block:'nearest'})};
 const open=()=>{place(b,p);hi(Math.max(0,s.selectedIndex))},pick=i=>{p.hidePopover();b.focus();if(i!==s.selectedIndex){s.selectedIndex=i;sync();s.dispatchEvent(new Event('change',{bubbles:true}))}};
 p.addEventListener('toggle',e=>{b.setAttribute('aria-expanded',e.newState==='open');if(e.newState!=='open')b.removeAttribute('aria-activedescendant')});
 b.addEventListener('pointerdown',()=>was=p.matches(':popover-open'));
 b.addEventListener('click',e=>{e.preventDefault();if(e.detail&&was){was=0;if(p.matches(':popover-open'))p.hidePopover()}else if(!p.matches(':popover-open'))open()});
 p.addEventListener('click',e=>{e.preventDefault();const o=e.target.closest('[data-i]');if(o)pick(+o.dataset.i)});
 p.addEventListener('pointermove',e=>{const o=e.target.closest('[data-i]');if(o&&+o.dataset.i!==at)hi(+o.dataset.i)});
 b.addEventListener('keydown',e=>{const on=p.matches(':popover-open'),k=e.key;
  if(!on){if(['ArrowDown','ArrowUp','Enter',' '].includes(k)){e.preventDefault();open()}return}
  if(k==='ArrowDown')hi(at+1);else if(k==='ArrowUp')hi(at-1);else if(k==='Home')hi(0);else if(k==='End')hi(O.length-1);else if(k==='Enter'||k===' ')pick(at);else if(k==='Tab'){p.hidePopover();return}else if(k==='Escape')p.hidePopover();
  else if(k.length===1){typed+=k.toLowerCase();clearTimeout(tm);tm=setTimeout(()=>typed='',600);const i=O.findIndex(o=>o.textContent.trim().toLowerCase().startsWith(typed));if(i>=0)hi(i)}else return;e.preventDefault();e.stopPropagation()});
 sync()}
const pad=n=>String(n).padStart(2,'0'),MON=['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr'];
window.dayName=v=>{if(!v)return 'Sana yoʻq';const t=today(),d=Math.round((Date.parse(v)-Date.parse(t))/864e5);if(d===0)return 'Bugun';if(d===1)return 'Ertaga';if(d===-1)return 'Kecha';const[y,m,k]=v.split('-');return `${+k}-${MON[m-1].toLowerCase()}`+(Math.abs(d)<300?'':' '+y)};
window.today=()=>new Date(Date.now()+18e6).toISOString().slice(0,10);
function date(s){if(s._ui)return;s._ui=1;s.type='hidden';const name=s.getAttribute('aria-label')||'Sana',w=document.createElement('span');w.className='sel';s.before(w);w.append(s);
 w.insertAdjacentHTML('afterbegin',`<button type="button" aria-haspopup="dialog" aria-expanded="false"><span></span>${ic('cal')}</button><div class="pop cal" popover="auto" role="dialog" aria-label="${esc(name)}"></div>`);
 const b=w.firstChild,p=b.nextSibling;let y,m,was=0;const sync=()=>{b.firstChild.textContent=dayName(s.value);b.setAttribute('aria-label',name+': '+dayName(s.value))};
 const draw=()=>{const f=(new Date(Date.UTC(y,m,1)).getUTCDay()+6)%7,n=new Date(Date.UTC(y,m+1,0)).getUTCDate();p.innerHTML=`<div class="ch"><button type="button" data-m="-1" aria-label="Oldingi oy">${ic('back')}</button><b>${MON[m]} ${y}</b><button type="button" data-m="1" aria-label="Keyingi oy">${ic('next')}</button></div><div class="cg">${['Du','Se','Ch','Pa','Ju','Sh','Ya'].map(x=>`<small>${x}</small>`).join('')}${'<i></i>'.repeat(f)}${Array.from({length:n},(_,i)=>{const v=`${y}-${pad(m+1)}-${pad(i+1)}`;return `<button type="button" data-d="${v}" class="${v===s.value?'on':''}${v===today()?' td':''}"${v===s.value?' aria-current="date"':''}>${i+1}</button>`}).join('')}</div><div class="cf"><button type="button" class="btn t" data-d="${today()}">Bugun</button><button type="button" class="btn t" data-d="">Tozalash</button></div>`};
 b.addEventListener('pointerdown',()=>was=p.matches(':popover-open'));p.addEventListener('toggle',e=>b.setAttribute('aria-expanded',e.newState==='open'));
 b.addEventListener('click',e=>{e.preventDefault();if(e.detail&&was){was=0;return}const v=(s.value||today()).split('-');y=+v[0];m=v[1]-1;draw();place(b,p);(p.querySelector('.on')||p.querySelector('.td')||p.querySelector('[data-d]')).focus()});
 p.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const t=e.target.closest('button');if(!t)return;if(t.dataset.m){m+=+t.dataset.m;if(m<0){m=11;y--}if(m>11){m=0;y++}draw();p.querySelector(`[data-m="${t.dataset.m}"]`).focus();return}s.value=t.dataset.d;sync();p.hidePopover();b.focus();s.dispatchEvent(new Event('change',{bubbles:true}))});
 p.addEventListener('keydown',e=>{const k={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key],c=document.activeElement;if(!k||!c.closest('.cg'))return;e.preventDefault();const L=[...p.querySelectorAll('.cg [data-d]')];L[L.indexOf(c)+k]?.focus()});
 sync()}
function file(i){if(i._ui)return;i._ui=1;const w=document.createElement('span');w.className='file';if(!i.getAttribute('aria-label'))i.setAttribute('aria-label','Fayl tanlang');i.before(w);w.append(i);w.insertAdjacentHTML('beforeend',`${ic('plus')}<span>Fayl tanlang</span>`);i.addEventListener('change',()=>w.lastChild.textContent=i.files[0]?.name||'Fayl tanlang')}
const scan=()=>{document.querySelectorAll('input[data-date]').forEach(date);document.querySelectorAll('select').forEach(select);document.querySelectorAll('input[type=file]:not(.bare)').forEach(file)};
new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
// summa: 2 400 000
const spaced=v=>v.replace(/\D/g,'').replace(/^0+/,'').replace(/\B(?=(\d{3})+$)/g,' ');
window.digits=v=>+String(v).replace(/\D/g,'');window.spaced=n=>spaced(String(n));
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.sum!=null){const n=t.value.slice(0,t.selectionStart).replace(/\D/g,'').length;t.value=spaced(t.value);let i=0,k=0;while(k<n&&i<t.value.length)if(/\d/.test(t.value[i++]))k++;t.setSelectionRange(i,i)}clear(t)});
document.addEventListener('focusout',e=>{const t=e.target;if(t.type!=='tel')return;const d=t.value.replace(/\D/g,''),n=d.length===9?'998'+d:d;if(/^998\d{9}$/.test(n))t.value=n.replace(/^998(\d\d)(\d{3})(\d\d)(\d\d)$/,'+998 $1 $2 $3 $4')});
// xatolar
const clear=t=>{if(t.getAttribute('aria-invalid')){t.removeAttribute('aria-invalid');t.removeAttribute('aria-describedby');document.getElementById(t.id+'-e')?.remove()}};
// Xato maydon nomining oʻrnida chiqadi: oyna oʻlchami oʻzgarmaydi. Sigʻmasa yoki maydon nomi boʻlmasa, pastdagi xabarda.
window.mark=(t,m)=>{clear(t);const l=t.closest('label.f'),w=t.closest('.sel')||t;t.setAttribute('aria-invalid','true');let ok=false;if(l){l.insertAdjacentHTML('beforeend',`<span class="err" id="${t.id}-e" role="alert">${esc(m)}</span>`);const e=l.lastChild;ok=e.scrollWidth<=e.clientWidth+1;if(!ok)e.remove()}if(ok)t.setAttribute('aria-describedby',t.id+'-e');else toast(m);w.classList.remove('shake');void w.offsetWidth;w.classList.add('shake')};
window.unmark=f=>f.querySelectorAll('[aria-invalid]').forEach(clear);
window.valid=f=>{let bad;unmark(f);for(const t of f.querySelectorAll('[required],[data-sum]')){const v=t.value.trim();let m='';if(!v){const n=t.closest('label.f')?.firstChild?.textContent.trim();m=n&&n.length<26?`${n}: toʻldiring`:'Toʻldiring'}else if(t.type==='tel'&&digits(v).toString().length<9)m='Raqam toʻliq emas';else if(t.dataset.sum!=null&&(digits(v)<1000||digits(v)>+t.dataset.max))m=`1 000 dan ${spaced(t.dataset.max)} gacha`;if(m){mark(t,m);bad??=t}}bad?.focus();return !bad};
// izohlar
const tip=document.createElement('div');tip.id='tip';tip.popover='manual';tip.setAttribute('role','tooltip');document.body.append(tip);
const show=t=>{tip.textContent=t.dataset.tip;tip.showPopover();const r=t.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.max(8,Math.min(r.left+r.width/2-w/2,innerWidth-w-8))+'px';tip.style.top=(r.top>h+12?r.top-h-8:r.bottom+8)+'px'},hide=()=>{if(tip.matches(':popover-open'))tip.hidePopover()};
document.addEventListener('pointerover',e=>{const t=e.target.closest?.('[data-tip]');t&&e.pointerType!=='touch'?show(t):hide()});
document.addEventListener('focusin',e=>{const t=e.target.closest('[data-tip]');t&&e.target.matches(':focus-visible')?show(t):hide()});
for(const x of['pointerdown','keydown'])document.addEventListener(x,hide,true);addEventListener('scroll',hide,true);
}
