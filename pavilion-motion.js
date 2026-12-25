'use strict';
(()=>{
 const root=document.documentElement,mq=matchMedia('(prefers-reduced-motion: reduce)'),items=[...document.querySelectorAll('[data-reveal]')];
 if(!('IntersectionObserver' in window))return;
 let observer=null,progress=null,pending=false;
 const visible=el=>{if(el.hidden||!el.getClientRects().length)return false;const r=el.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight};
 const reveal=(el,instant=false)=>{if(instant)el.classList.add('instant');el.classList.add('revealed');observer?.unobserve(el)};
 function measure(){pending=false;if(!progress)return;const max=root.scrollHeight-innerHeight;progress.value=max>0?Math.max(0,Math.min(100,scrollY/max*100)):0}
 function schedule(){if(!pending){pending=true;requestAnimationFrame(measure)}}
 function connect(){observer?.disconnect();observer=null;
  if(mq.matches){root.classList.remove('pavilion-motion');items.forEach(el=>reveal(el,true));progress?.remove();progress=null;return}
  items.forEach(el=>{if(visible(el))reveal(el,true)});
  observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting)reveal(e.target)}),{threshold:0,rootMargin:'0px 0px -18px 0px'});
  root.classList.add('pavilion-motion');
  for(const el of items)if(!el.classList.contains('revealed'))observer.observe(el);
  if(!progress){progress=document.createElement('progress');progress.className='pavilion-progress';progress.max=100;progress.value=0;progress.setAttribute('aria-hidden','true');progress.setAttribute('aria-label','Положение на странице');document.body.prepend(progress)}
  measure();
 }
 // A filtered card that becomes visible must be usable immediately; reveal it before the next paint.
 const mutation=new MutationObserver(entries=>{for(const e of entries)if(!e.target.hidden&&visible(e.target))reveal(e.target,true);schedule()});
 for(const item of items)mutation.observe(item,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-reveal]');if(el)reveal(el,true)});
 addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});
 mq.addEventListener('change',connect);connect();
})();

/* Visible, seamless 2D rain loop; original city image never transforms. */
(()=>{
 'use strict';
 const stage=document.querySelector('.rain-stage'),layer=stage?.querySelector('.rain-canvas'),toggle=stage?.querySelector('.rain-toggle');
 if(!stage||!layer||!toggle)return;
 // Move the decorative surface above the photo's dark gradient but beneath the content.
 stage.append(layer);
 const caption=toggle.parentElement;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let onScreen=true,paused=false;
 function sync(){
  toggle.hidden=reduced.matches;
  toggle.setAttribute('aria-pressed',String(paused));
  toggle.textContent=paused?'Включить дождь':'Пауза дождя';
  const active=!paused&&!reduced.matches&&!document.hidden;
  document.body.classList.toggle('rain-playing',active);
  document.body.classList.toggle('rain-below',!onScreen&&!reduced.matches);
  const toggleHost=onScreen?caption:document.body;if(toggle.parentElement!==toggleHost)toggleHost.append(toggle);
  stage.classList.toggle('rain-playing',active&&onScreen);
 }
 toggle.addEventListener('click',()=>{paused=!paused;sync()});
 if('IntersectionObserver' in window)new IntersectionObserver(entries=>{onScreen=entries[0].isIntersecting;sync()},{threshold:0}).observe(stage);
 document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);sync();
})();
