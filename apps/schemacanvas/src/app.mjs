import {FORMAT,VERSION,TYPES,LIMITS,validate,clone,parse,stringify,ddl,stats,nextName,removeTable,removeColumn,targets,clampPoint} from './model.mjs';
import {demo} from './demo.mjs';
import {texts,errorText} from './strings.mjs';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const a=document.createElement(tag); if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
const btn=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
const box=(cls,...children)=>{const b=el('div',cls);b.append(...children);return b;};
const lookup=(d,id)=>d.tables.find(t=>t.id===id);
const label=(txt,field)=>{const l=el('label','',txt);field.setAttribute('aria-label',txt);l.append(field);return l;};
const input=(value='',type='text')=>{const i=el('input');i.type=type;if(type==='checkbox')i.checked=value;else i.value=value;return i;};
let sequence=0;
const id=()=>{let candidate;do {candidate=globalThis.crypto?.randomUUID?'x'+crypto.randomUUID().replaceAll('-',''):'x'+Date.now().toString(36)+'_'+(++sequence).toString(36);}while(doc.tables.some(t=>t.id===candidate||t.columns.some(c=>c.id===candidate)));return candidate;};
const KEY='oncilla.schemacanvas.v1';
let doc=demo(),savedText=null,lang=navigator.language?.toLowerCase().startsWith('ru')?'ru':'en',status='example',selection='stations',hist=[],future=[],view='diagram',zoom=1,manual=false,drag=null,submitFn=null,noteTimer;
try{const pref=localStorage.getItem(KEY+'.language');if(pref==='ru'||pref==='en')lang=pref;const stored=localStorage.getItem(KEY);if(stored){doc=parse(stored);savedText=JSON.stringify(doc);status='savedBefore';selection=doc.tables[0]?.id;}}catch{}
const L=k=>texts[lang][k]??k;
const active=()=>lookup(doc,selection);
const toast=(text,bad=false)=>{const a=$('toast');clearTimeout(noteTimer);a.textContent=text;a.className='toast'+(bad?' bad':'');a.hidden=false;noteTimer=setTimeout(()=>a.hidden=true,4500);};
const title=(node,msg)=>{node.title=msg;node.setAttribute('aria-label',msg);};
function record(next,pick=selection) {
 validate(next);if(JSON.stringify(next)===JSON.stringify(doc))return;
 hist.push([doc,selection]);if(hist.length>60)hist.shift();future=[];doc=next;selection=lookup(doc,pick)?pick:doc.tables[0]?.id;status=JSON.stringify(doc)===savedText?'saved':'dirty';render();
}
function edit(mutate,pick=selection){const next=clone(doc);mutate(next);record(next,pick);}
function travel(from,to){if(!from.length)return;const [d,s]=from.pop();to.push([doc,selection]);doc=d;selection=s;status=JSON.stringify(doc)===savedText?'saved':'dirty';render();}
function openModal(name,children,fn,action='saveChanges'){
 $('modal-title').textContent=name;$('modal-body').replaceChildren(...children);$('modal-error').textContent='';$('submit').textContent=L(action);submitFn=fn;if(!$('dialog').open)$('dialog').showModal();setTimeout(()=>{if($('dialog').open)($('modal-body').querySelector('input:not([type=checkbox])')??$('cancel')).focus();},0);
}
$('form').onsubmit=e=>{e.preventDefault();try{submitFn?.();$('dialog').close();}catch(err){$('modal-error').textContent=errorText(err.message,lang);}};
$('cancel').onclick=()=>$('dialog').close();
$('dialog').onclose=()=>{submitFn=null;};
function ask(name,msg,fn,action='confirm'){openModal(name,[el('p','',msg)],fn,action);}
function pick(table,pan=false){selection=table;render();if(pan)centerOn(table);}
function centerOn(tid){const t=lookup(doc,tid);if(!t||view!=='diagram')return;const sc=$('scroller');sc.scrollLeft=(t.x+108)*zoom-sc.clientWidth/2;sc.scrollTop=(t.y+(42+28*t.columns.length)/2)*zoom-sc.clientHeight/2;}
function badge(c){const b=el('span','badge'+(c.pk?' pk':c.ref?' fk':''),c.pk?'PK':c.ref?'FK':c.required?'·':'○');b.title=c.pk?L('pkTitle'):c.ref?L('relation'):c.required?'NOT NULL':'NULL';return b;}
function tableForm(t=null) {
 const nm=input(t?.name??nextName(doc.tables.map(v=>v.name),'new_table'));nm.maxLength=63;nm.required=true;
 openModal(L(t?'editName':'newName'),[label(L('name'),nm),el('p','',L('nameHelp'))],()=>{
  if(t){edit(d=>lookup(d,t.id).name=nm.value.trim());}else{
   const i=id(),n=doc.tables.length;edit(d=>d.tables.push({id:i,name:nm.value.trim(),x:42+(n%3)*275,y:45+(Math.floor(n/3)%8)*200,columns:[{id:id(),name:'id',type:'INTEGER',pk:true,required:true,ref:null}]}),i); centerOn(i);
  }
 },t?'saveChanges':'add');
}
function colForm(t,c=null) {
 const nm=input(c?.name??nextName(t.columns.map(x=>x.name),'field'));nm.required=true;nm.maxLength=63;
 const ty=el('select');for(const tp of TYPES){const o=el('option','',tp);o.value=tp;ty.append(o);}ty.value=c?.type??'TEXT';
 const pk=input(c?.pk??false,'checkbox'),req=input(c?.required??true,'checkbox'),fk=el('select');
 const syncPK=()=>{req.disabled=pk.checked;if(pk.checked)req.checked=true;};syncPK();pk.onchange=syncPK;
 const listTargets=()=>{const old=fk.value;fk.replaceChildren();let opt=el('option','',L('none'));opt.value='';fk.append(opt);for(const {ref,label} of targets(doc,ty.value)){opt=el('option','',label);opt.value=ref.table+'/'+ref.column;fk.append(opt);}if(old)fk.value=old;if(fk.selectedIndex===-1)fk.selectedIndex=0;};listTargets();if(c?.ref)fk.value=c.ref.table+'/'+c.ref.column;ty.onchange=listTargets;
 const arr=[label(L('name'),nm),label(L('type'),ty),label(L('pk'),pk),label(L('required'),req),label(L('fk'),fk),el('p','',L('source'))];
 if(c){const drop=btn('danger-btn',L('dropCol'),()=>{if(t.columns.length<=1){$('modal-error').textContent=L('cantDelete');return;}ask(L('dropCol')+': '+c.name,L('deleteColWarn'),()=>record(removeColumn(doc,t.id,c.id)), 'del');});arr.push(drop);}
 openModal(L(c?'editField':'newField'),arr,()=>edit(d=>{
  const tab=lookup(d,t.id),r=fk.value.split('/'),v={id:c?.id??id(),name:nm.value.trim(),type:ty.value,pk:pk.checked,required:req.checked,ref:fk.value?{table:r[0],column:r[1]}:null};
  if(c)tab.columns[tab.columns.findIndex(x=>x.id===c.id)]=v;else tab.columns.push(v);
 }),c?'saveChanges':'add');
}
function readyWorker(r){return new Promise((resolve,reject)=>{const w=r.installing??r.waiting??r.active;if(!w){reject(new Error());return;}const timeout=setTimeout(()=>finish(false),12000);function finish(ok){clearTimeout(timeout);w.removeEventListener('statechange',onState);ok?resolve():reject(new Error());}function onState(){if(w.state==='activated')finish(true);else if(w.state==='redundant')finish(false);}w.addEventListener('statechange',onState);onState();});}
function workOptions(){const n=input(doc.name);n.required=true;n.maxLength=72;
 const blank=btn('text-btn',L('blank'),()=>ask(L('blank'),L('replace'),()=>{manual=false;record({format:FORMAT,version:VERSION,name:L('blankName'),tables:[]});}));const ex=btn('text-btn',L('loadExample'),exampleConfirm);
 const offline=btn('btn small',L('offline'),async()=>{offline.disabled=true;const original=offline.textContent;offline.textContent=L('offlineWait');try{if(!navigator.serviceWorker)throw new Error();const base=new URL('../',import.meta.url),r=await navigator.serviceWorker.register(new URL('sw.js',base),{scope:base.href});if(!r.active)await readyWorker(r);toast(L('offlineDone'));}catch{toast(L('offlineFail'),true);}finally{offline.disabled=false;offline.textContent=original;}});
 openModal(L('renameDoc'),[label(L('nameDoc'),n),el('p','',L('localOnly')),blank,ex,...(['http:','https:'].includes(location.protocol)?[el('p','',L('offlineHelp')),offline]:[el('p','',L('portableHint'))])],()=>edit(d=>d.name=n.value.trim()));
}
function exampleConfirm(){ask(L('loadExample'),L('replace'),()=>{manual=false;record(demo(),'stations');});}
function inspector(){const pane=$('inspector');pane.replaceChildren();const t=active();if(!t){pane.append(box('inspect-block',el('p','inspect-info',L('first'))));return;}
 const ident=el('span','kind',L('table')+' / '+String(doc.tables.indexOf(t)+1).padStart(2,'0')), pencil=btn('icon-btn','✎',()=>tableForm(t));title(pencil,L('editName'));const pk=t.columns.find(c=>c.pk);
 pane.append(box('inspect-block',ident,box('inspect-title',el('h2','',t.name),pencil),el('p','inspect-info',pk?L('pkTitle')+': '+pk.name:L('noPK'))));
 const add=btn('tiny-btn','＋',()=>colForm(t));title(add,L('newField'));const list=el('ul','ins-list');for(const c of t.columns){const li=el('li'),b=btn('ins-row','',()=>colForm(t,c));b.append(badge(c),el('span','label',c.name),el('span','arrow','›'));title(b,L('editField')+': '+c.name);li.append(b);list.append(li);}
 pane.append(box('inspect-block',box('section-inline',el('span','cap',L('fields')+' / '+String(t.columns.length).padStart(2,'0')),add),list));
 const xp=input(t.x,'number'),yp=input(t.y,'number');for(const [i,max,key] of [[xp,LIMITS.x,'x'],[yp,LIMITS.y,'y']]){i.min=0;i.max=max;i.step=1;i.onchange=()=>{if(!i.value||!i.checkValidity()){i.reportValidity();i.value=t[key];return;}edit(d=>{lookup(d,t.id)[key]=Number(i.value);});};}
 pane.append(box('inspect-block',el('span','cap',L('coords')),box('coords',label('X',xp),label('Y',yp))));
 const rel=box('inspect-block',el('span','cap',L('relSection')));let count=0;for(const m of doc.tables)for(const col of m.columns)if(col.ref && (m.id===t.id||col.ref.table===t.id)){const out=m.id===t.id,other=out?lookup(doc,col.ref.table):m,key=lookup(doc,col.ref.table).columns.find(z=>z.id===col.ref.column);const b=btn('linked','',()=>pick(other.id,true));const text=out?L('outgoing'):L('incoming');b.append(el('span','link-arrow',out?'→':'←'),box('linked-meta',el('span','',other.name),el('small','',out?col.name+' → '+key.name:key.name+' ← '+col.name)));title(b,text+': '+other.name);rel.append(b);count++;}if(!count)rel.append(el('p','inspect-info',L('isolated')));pane.append(rel);
 pane.append(btn('danger-btn',L('drop'),()=>ask(L('drop')+': '+t.name,L('deleteWarn'),()=>record(removeTable(doc,t.id)),'del')));
}
const NS='http://www.w3.org/2000/svg', W=216,HD=41,ROW=28;
const svg=(kind,props)=>{const a=document.createElementNS(NS,kind);for(const [k,v] of Object.entries(props))a.setAttribute(k,String(v));return a;};
function loc(t){return drag?.id===t.id?drag.pos:t;}
function bounds(){return {w:Math.max(340,...doc.tables.map(t=>loc(t).x+W+60)),h:Math.max(260,...doc.tables.map(t=>loc(t).y+HD+ROW*t.columns.length+50))};}
function edges(){const s=$('edges');s.replaceChildren();for(const t of doc.tables)for(const [i,c] of t.columns.entries())if(c.ref){
 const p=lookup(doc,c.ref.table),j=p.columns.findIndex(f=>f.id===c.ref.column),a=loc(t),b=loc(p);
 const sx=t===p?a.x+W:b.x>=a.x?a.x+W:a.x,ex=t===p?a.x+W:b.x>=a.x?b.x:b.x+W;
 const sy=a.y+HD+ROW*(i+.5)+1,ey=b.y+HD+ROW*(j+.5)+1,dir=sx===a.x?-1:1,dist=Math.min(170,Math.max(36,Math.abs(sx-ex)*.55));
 const d=t===p?'M '+sx+' '+sy+' C '+(sx+54)+' '+(sy+20)+', '+(ex+54)+' '+(ey-20)+', '+ex+' '+ey:'M '+sx+' '+sy+' C '+(sx+dir*dist)+' '+sy+', '+(ex-dir*dist)+' '+ey+', '+ex+' '+ey;
 const hot=t.id===selection||p.id===selection;s.append(svg('path',{d,class:'edge'+(hot?' hot':'')}),svg('circle',{cx:sx,cy:sy,r:3,class:'end-dot'+(hot?' hot':'')}),svg('circle',{cx:ex,cy:ey,r:3,class:'end-dot'+(hot?' hot':'')}));
 }}
function sizeDiagram(){if(view!=='diagram')return;const sc=$('scroller');if(!sc.clientWidth)return;const {w,h}=bounds();if(!manual)zoom=window.innerWidth<=620?.85:Math.max(.4,Math.min(1.15,(sc.clientWidth-4)/w,(sc.clientHeight-4)/h));
 const width=Math.max(w,Math.ceil(sc.clientWidth/zoom)),height=Math.max(h,Math.ceil(sc.clientHeight/zoom));const st=$('stage');st.style.width=width+'px';st.style.height=height+'px';st.style.transform='scale('+zoom+')';$('sizer').style.width=Math.max(sc.clientWidth,Math.floor(width*zoom))+'px';$('sizer').style.height=Math.max(sc.clientHeight,Math.floor(height*zoom))+'px';$('edges').setAttribute('width',width);$('edges').setAttribute('height',height);$('zoom').textContent=Math.round(zoom*100)+'%';}
function zoomSet(value){if(view!=='diagram')return;const sc=$('scroller'),x=(sc.scrollLeft+sc.clientWidth/2)/zoom,y=(sc.scrollTop+sc.clientHeight/2)/zoom;manual=true;zoom=Math.max(.15,Math.min(2.5,value));sizeDiagram();sc.scrollLeft=x*zoom-sc.clientWidth/2;sc.scrollTop=y*zoom-sc.clientHeight/2;}
function drawNodes(){const root=$('nodes');root.replaceChildren();$('empty').hidden=doc.tables.length!==0;
 for(const [k,t] of doc.tables.entries()){const n=el('article','node'+(t.id===selection?' selected':''));n.dataset.table=t.id;n.style.left=t.x+'px';n.style.top=t.y+'px';const hd=btn('node-head','',e=>{if(e.detail===0){pick(t.id);focusNode(t.id);}});hd.append(el('span','glyph'),el('span','',t.name),el('small','',String(k+1).padStart(2,'0')));title(hd,t.name+' · '+L('hint'));hd.setAttribute('aria-pressed',String(t.id===selection));
 hd.onpointerdown=e=>{if(e.button!==0||drag)return;e.preventDefault();hd.focus({preventScroll:true});const sc=$('scroller');drag={id:t.id,anchor:{x:e.clientX,y:e.clientY},start:{x:t.x,y:t.y},pos:{x:t.x,y:t.y},scroll:{x:sc.scrollLeft,y:sc.scrollTop},pid:e.pointerId,zoom};hd.setPointerCapture(e.pointerId);if(selection!==t.id){selection=t.id;for(const node of root.children){const yes=node.dataset.table===selection;node.classList.toggle('selected',yes);node.querySelector('button').setAttribute('aria-pressed',String(yes));}inspector();tableIndex();edges();}};
 hd.onpointermove=e=>{if(drag?.id!==t.id||e.pointerId!==drag.pid)return;const sc=$('scroller');drag.pos=clampPoint(drag.start.x+(e.clientX-drag.anchor.x+sc.scrollLeft-drag.scroll.x)/drag.zoom,drag.start.y+(e.clientY-drag.anchor.y+sc.scrollTop-drag.scroll.y)/drag.zoom);n.style.left=drag.pos.x+'px';n.style.top=drag.pos.y+'px';edges();};
 hd.onpointerup=e=>{if(drag?.id!==t.id||e.pointerId!==drag.pid)return;const pos=drag.pos;drag=null;if(hd.hasPointerCapture(e.pointerId))hd.releasePointerCapture(e.pointerId);if(pos.x!==t.x||pos.y!==t.y){manual=true;edit(d=>Object.assign(lookup(d,t.id),pos));focusNode(t.id);}else{edges();}};
 hd.onpointercancel=()=>{if(drag){drag=null;render();}};
 hd.onlostpointercapture=()=>{if(drag?.id===t.id){drag=null;render();}};
 hd.onkeydown=e=>{const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!dir)return;e.preventDefault();const step=e.shiftKey?10:1;manual=true;edit(d=>Object.assign(lookup(d,t.id),clampPoint(t.x+dir[0]*step,t.y+dir[1]*step)),t.id);focusNode(t.id);};
 n.append(hd);for(const c of t.columns){const r=btn('nrow','',()=>{pick(t.id);colForm(active(),active().columns.find(k=>k.id===c.id));});title(r,L('editField')+': '+t.name+'.'+c.name);r.append(badge(c),el('span','',c.name),el('small','',c.type));n.append(r);}root.append(n);
 }sizeDiagram();edges();}
function focusNode(tid){Array.from($('nodes').children).find(n=>n.dataset.table===tid)?.querySelector('button')?.focus({preventScroll:true});}
function tableIndex(){const nav=$('table-list');nav.replaceChildren();doc.tables.forEach((t,i)=>{const b=btn('table-item'+(t.id===selection?' active':''),'',()=>pick(t.id,true));b.setAttribute('aria-pressed',String(t.id===selection));b.append(el('b','',String(i+1).padStart(2,'0')),el('span','',t.name));nav.append(b);});}
function render(){
 document.documentElement.lang=lang;for(const n of document.querySelectorAll('[data-i]'))n.textContent=L(n.dataset.i);
 $('lang').textContent=lang==='en'?'RU':'EN';title($('lang'),L('langTarget'));title($('rename-doc'),L('renameDoc'));title($('undo'),L('undo'));title($('redo'),L('redo'));title($('minus'),L('zoomOut'));title($('plus'),L('zoomIn'));
 const nums=stats(doc);$('workspace-title').textContent=doc.name;$('table-count').textContent=String(nums.tables).padStart(2,'0');$('col-count').textContent=nums.columns;$('ref-count').textContent=nums.refs;$('state-note').textContent=L(status);$('undo').disabled=!hist.length;$('redo').disabled=!future.length;
 for(const [tab,val] of [['diagram-tab','diagram'],['sql-tab','sql']]){$(tab).setAttribute('aria-pressed',String(view===val));$(tab).classList.toggle('selected',view===val);}
 $('canvas-wrap').hidden=view!=='diagram';$('sql-area').hidden=view!=='sql';document.querySelector('.canvas-foot').hidden=view!=='diagram';$('sql-code').textContent=ddl(doc);
 tableIndex();inspector();drawNodes();
}
function download(name,data,mime){const blob=new Blob([data],{type:mime});const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function basename(){return doc.name.toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'schema';}
$('open').onclick=()=>$('import-file').click();$('import-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>LIMITS.bytes){toast(L('sizeError'),true);return;}try{const d=parse(await f.text());ask(L('import')+': '+d.name,L('replace'),()=>{manual=false;record(d,d.tables[0]?.id);});}catch(err){toast(errorText(err.message,lang)||L('readError'),true);}};
$('export').onclick=()=>download(basename()+'.json',stringify(doc),'application/json');$('download-sql').onclick=()=>download(basename()+'.sql',ddl(doc),'text/plain;charset=utf-8');$('copy-sql').onclick=async()=>{try{await navigator.clipboard.writeText(ddl(doc));toast(L('copied'));}catch{toast(L('copyFail'),true);}};
$('save').onclick=()=>{try{localStorage.setItem(KEY,stringify(doc));savedText=JSON.stringify(doc);status='saved';render();toast(L('saved'));}catch{toast(L('notSaved'),true);}};
$('lang').onclick=()=>{lang=lang==='en'?'ru':'en';try{localStorage.setItem(KEY+'.language',lang);}catch{}render();};$('rename-doc').onclick=workOptions;$('add-table').onclick=()=>tableForm();$('empty-add').onclick=()=>tableForm();$('reset').onclick=exampleConfirm;$('undo').onclick=()=>travel(hist,future);$('redo').onclick=()=>travel(future,hist);$('minus').onclick=()=>zoomSet(zoom/1.2);$('plus').onclick=()=>zoomSet(zoom*1.2);$('fit').onclick=()=>{const b=bounds(),s=$('scroller');zoomSet(Math.min(1.4,(s.clientWidth-4)/b.w,(s.clientHeight-4)/b.h));s.scrollLeft=s.scrollTop=0;};
$('diagram-tab').onclick=()=>{view='diagram';render();};$('sql-tab').onclick=()=>{view='sql';render();};
window.addEventListener('keydown',e=>{if(drag||$('dialog').open||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||!(e.ctrlKey||e.metaKey))return;if(e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?travel(future,hist):travel(hist,future);}if(e.key.toLowerCase()==='y'){e.preventDefault();travel(future,hist);}});
$('inspect-jump').onclick=()=>document.querySelector('.inspect').scrollIntoView({block:'start'});$('map-jump').onclick=()=>document.querySelector('.viewhead').scrollIntoView({block:'start'});
new ResizeObserver(()=>{if(!drag)sizeDiagram();}).observe($('scroller'));render();
