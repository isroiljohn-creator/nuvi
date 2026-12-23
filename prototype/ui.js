// nuvi dropdown, izoh, fayl va maydon xatolari: brauzerniki oʻrniga
{
let uid=0;const phone=()=>innerWidth<=560;
window.place=(b,p,end)=>{p.showPopover();if(phone()){p.style.cssText='';return}const r=b.getBoundingClientRect(),h=p.offsetHeight,w=Math.max(r.width,p.offsetWidth),up=r.bottom+8+h>innerHeight&&r.top>h+8;p.style.cssText=`min-width:${r.width}px;top:${up?r.top-h-8:r.bottom+8}px;left:${Math.max(8,Math.min(end?r.right-w:r.left,innerWidth-w-8))}px`};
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
function file(i){if(i._ui)return;i._ui=1;const w=document.createElement('span');w.className='file';i.before(w);w.append(i);i.style.cssText='';w.insertAdjacentHTML('beforeend',`${ic('plus')}<span>Fayl tanlang</span>`);i.addEventListener('change',()=>w.lastChild.textContent=i.files[0]?.name||'Fayl tanlang')}
const scan=()=>{document.querySelectorAll('select').forEach(select);document.querySelectorAll('input[type=file]').forEach(file)};
new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
// summa: 2 400 000
const spaced=v=>v.replace(/\D/g,'').replace(/^0+/,'').replace(/\B(?=(\d{3})+$)/g,' ');
window.digits=v=>+String(v).replace(/\D/g,'');window.spaced=n=>spaced(String(n));
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.sum!=null){const n=t.value.slice(0,t.selectionStart).replace(/\D/g,'').length;t.value=spaced(t.value);let i=0,k=0;while(k<n&&i<t.value.length)if(/\d/.test(t.value[i++]))k++;t.setSelectionRange(i,i)}clear(t)});
// xatolar
const clear=t=>{if(t.getAttribute('aria-invalid')){t.removeAttribute('aria-invalid');t.removeAttribute('aria-describedby');document.getElementById(t.id+'-e')?.remove()}};
window.valid=f=>{let bad;for(const t of f.querySelectorAll('[required],[data-sum]')){clear(t);const v=t.value.trim();let m='';if(!v)m='Toʻldiring';else if(t.type==='tel'&&digits(v).toString().length<9)m='Raqam toʻliq emas';else if(t.dataset.sum!=null&&(digits(v)<1000||digits(v)>+t.dataset.max))m=`1 000 dan ${spaced(t.dataset.max)} gacha`;
 if(m){t.setAttribute('aria-invalid','true');t.setAttribute('aria-describedby',t.id+'-e');t.insertAdjacentHTML('afterend',`<span class="err" id="${t.id}-e" role="alert">${m}</span>`);bad??=t}}bad?.focus();return !bad};
// izohlar
const tip=document.createElement('div');tip.id='tip';tip.popover='manual';tip.setAttribute('role','tooltip');document.body.append(tip);
const show=t=>{tip.textContent=t.dataset.tip;tip.showPopover();const r=t.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.max(8,Math.min(r.left+r.width/2-w/2,innerWidth-w-8))+'px';tip.style.top=(r.top>h+12?r.top-h-8:r.bottom+8)+'px'},hide=()=>{if(tip.matches(':popover-open'))tip.hidePopover()};
document.addEventListener('pointerover',e=>{const t=e.target.closest?.('[data-tip]');t&&e.pointerType!=='touch'?show(t):hide()});
document.addEventListener('focusin',e=>{const t=e.target.closest('[data-tip]');t&&e.target.matches(':focus-visible')?show(t):hide()});
for(const x of['pointerdown','keydown'])document.addEventListener(x,hide,true);addEventListener('scroll',hide,true);
addEventListener('scroll',e=>{if(!phone()&&!e.target.closest?.('.pop'))document.querySelectorAll('.pop:popover-open').forEach(p=>p.hidePopover())},true);
}
