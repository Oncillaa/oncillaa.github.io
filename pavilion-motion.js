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

/* Subtle 2D rain only; never transform the city image or intercept scroll. */
(()=>{
 'use strict';
 const stage=document.querySelector('.rain-stage'),canvas=stage?.querySelector('.rain-canvas'),toggle=stage?.querySelector('.rain-toggle');
 if(!stage||!canvas||!toggle)return;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,last=0,w=0,h=0,drops=[],onScreen=true,paused=false;
 const random=(a,b)=>a+Math.random()*(b-a);
 const fresh=(d={},initial=false)=>Object.assign(d,{x:random(-35,w+40),y:initial?random(-h,h):random(-45,-7),len:random(9,25),speed:random(5,12),alpha:random(.06,.22)});
 function size(){
  const box=stage.getBoundingClientRect();w=box.width;h=box.height;
  if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);drops=Array.from({length:Math.max(12,Math.min(65,Math.round(w/20)))},()=>fresh({},true));
 }
 function tick(t){
  frame=0;if(paused||reduced.matches||document.hidden||!onScreen){last=0;return}
  if(!last||t-last>=30){
   const dt=last?Math.min(2.4,(t-last)/33):1;last=t;ctx.clearRect(0,0,w,h);ctx.lineWidth=.75;
   for(const d of drops){d.x-=d.speed*.065*dt;d.y+=d.speed*dt;if(d.y>h+35||d.x<-45)fresh(d);ctx.strokeStyle='rgba(188,215,231,'+d.alpha+')';ctx.beginPath();ctx.moveTo(d.x,d.y);ctx.lineTo(d.x-d.len*.065,d.y+d.len);ctx.stroke()}
  }
  frame=requestAnimationFrame(tick);
 }
 function sync(){
  const enabled=!reduced.matches;
  toggle.hidden=!enabled;toggle.setAttribute('aria-pressed',String(paused));toggle.textContent=paused?'Включить дождь':'Пауза дождя';
  if(!enabled||paused||document.hidden||!onScreen){if(frame)cancelAnimationFrame(frame);frame=0;last=0;ctx.clearRect(0,0,w,h);return}
  if(!frame){last=0;frame=requestAnimationFrame(tick)}
 }
 toggle.addEventListener('click',()=>{paused=!paused;sync()});
 if('ResizeObserver' in window)new ResizeObserver(()=>{size();sync()}).observe(stage);else addEventListener('resize',()=>{size();sync()},{passive:true});
 if('IntersectionObserver' in window)new IntersectionObserver(entries=>{onScreen=entries[0].isIntersecting;sync()},{threshold:0}).observe(stage);
 document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);size();sync();
})();
