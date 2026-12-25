import {LIMITS,inspectFile,matchDecoded,checkDimensions} from './preflight.mjs';
import {checkedCover,makeShape,historyPush,pointAt,safeName} from './core.mjs';
import {paintMarks} from './renderer.mjs';
import {makeDemo,demoMarks} from './demo.mjs';
import {t,localize,toggleLanguage,errorText} from './i18n.mjs';

const $=id=>document.getElementById(id);
const source=$('source'),overlay=$('overlay'),viewport=$('viewport'),space=$('canvas-space'),box=$('image-box');
const sc=source.getContext('2d'),oc=overlay.getContext('2d');
const state={
  size:null,info:null,marks:[],undo:[],redo:[],nextId:1,selected:null,tool:'cover',color:'blue',
  draft:null,pointer:null,pan:null,cursor:null,keyboard:false,fit:true,zoom:1,
  busy:false,exporting:false,importJob:0,importNote:null,drawNote:null,coverNote:null,exportNote:null,
};
const labels={cover:['Cover','Маска'],rect:['Rectangle','Рамка'],arrow:['Arrow','Стрелка'],label:['Label','Текст'],pan:['Pan','Сдвиг']};
const titleFor=tool=>t(...labels[tool]);
const countCovers=()=>state.marks.filter(m=>m.type==='cover').length;
const pair=(en,ru)=>({en,ru});
function message(kind,value,error=false){state[kind]={value,error};renderNotes();}
function noteText(note){return note.value instanceof Error?errorText(note.value):t(note.value.en,note.value.ru);}
function renderNotes(){
  for(const [id,key] of [['import-note','importNote'],['draw-note','drawNote'],['cover-note','coverNote'],['export-note','exportNote']]){
    const node=$(id),note=state[key];node.classList.toggle('error',Boolean(note?.error));
    if(note){node.textContent=noteText(note);node.hidden=false;}
    else if(id==='cover-note'){node.textContent=t('Coordinates use the image’s top-left pixel.','Начало координат в левом верхнем углу.');node.hidden=false;}
    else if(id==='export-note'){node.textContent=countCovers()?t('PNG at original image dimensions. Original metadata is not copied.','PNG в исходном размере, без копирования исходных метаданных.'):t('No covers in this export. Review the image before posting.','В экспорте нет масок. Проверь изображение перед публикацией.');node.hidden=false;}
    else{node.textContent='';node.hidden=true;}
  }
}
function refreshCaption(){
  if(!state.info)return;
  $('source-name').textContent=state.info.name;$('source-name').title=state.info.name;
  $('source-size').textContent=`${state.size.width} × ${state.size.height} px · ${state.info.demo?t('Original demo','Демо'):state.info.format}`;
  renderCoordinate();
}
function renderCoordinate(){
  $('coordinate').textContent=state.cursor?`x: ${Math.round(state.cursor.x)} · y: ${Math.round(state.cursor.y)}`:'x: — · y: —';
}
const element=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
function symbol(id){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  svg.setAttribute('class','icon');svg.setAttribute('aria-hidden','true');use.setAttribute('href','#i-'+id);svg.append(use);return svg;
}
function renderMarks(){
  const list=$('mark-list'),scroll=list.scrollTop,focused=Number(document.activeElement?.dataset?.mark);
  list.replaceChildren();$('marks-count').textContent=String(state.marks.length);
  $('cover-count').textContent=t(`${countCovers()} cover(s)`,`Масок: ${countCovers()}`);
  if(!state.marks.length){list.append(element('p','empty-marks',t('No marks yet. Choose a tool and draw.','Разметки нет. Выбери инструмент и рисуй.')));return;}
  for(const mark of [...state.marks].reverse()){
    const btn=element('button','mark-row');btn.type='button';btn.dataset.mark=String(mark.id);btn.setAttribute('aria-pressed',String(mark.id===state.selected));
    btn.setAttribute('aria-label',t(`Select ${titleFor(mark.type)} #${mark.id}`,`Выбрать: ${titleFor(mark.type)} №${mark.id}`));
    const glyph=element('span','mark-glyph'+(mark.type==='cover'?' cover':''));glyph.append(symbol(mark.type));
    const meta=element('span','mark-meta');
    const desc=mark.type==='arrow'?`${mark.x1}, ${mark.y1} → ${mark.x2}, ${mark.y2}`:mark.type==='label'?`${mark.x}, ${mark.y} / ${mark.text}`:`${mark.x}, ${mark.y} / ${mark.width} × ${mark.height}`;
    meta.append(element('b','',titleFor(mark.type)),element('small','',desc));
    btn.append(glyph,meta,element('span','mark-id','#'+String(mark.id).padStart(2,'0')));
    btn.addEventListener('click',()=>{cancelDraft();state.selected=mark.id;renderMarks();renderControls();draw();});
    list.append(btn);
  }
  list.scrollTop=scroll;if(focused)list.querySelector(`[data-mark="${focused}"]`)?.focus({preventScroll:true});
}
function styleValues(){return {color:state.color,stroke:$('stroke').valueAsNumber,font:$('font-size').valueAsNumber,text:$('label-text').value};}
function renderControls(){
  const n=state.marks.length;
  for(const btn of document.querySelectorAll('.tool'))btn.setAttribute('aria-pressed',String(btn.dataset.tool===state.tool));
  for(const btn of document.querySelectorAll('.swatch'))btn.setAttribute('aria-pressed',String(btn.dataset.color===state.color));
  $('tool-name').textContent=titleFor(state.tool);
  $('cover-help').hidden=state.tool!=='cover';
  $('style-props').hidden=!['rect','arrow','label'].includes(state.tool);
  $('stroke-props').hidden=state.tool==='label';
  $('label-props').hidden=state.tool!=='label';
  $('pan-help').hidden=state.tool!=='pan';
  box.classList.toggle('pan',state.tool==='pan');
  $('undo').disabled=!state.undo.length||state.busy;
  $('redo').disabled=!state.redo.length||state.busy;
  $('clear').disabled=!n||state.busy;
  $('remove').disabled=state.busy||!state.marks.some(m=>m.id===state.selected);
  $('export').disabled=!state.size||state.busy||state.exporting||Boolean(state.draft);
  $('open').disabled=state.busy;$('demo').disabled=state.busy;
  $('cover-form').querySelector('button').disabled=state.busy||!state.size||n>=LIMITS.marks;
  const messages={
    cover:['Drag an area to cover pixels.','Протяни область, чтобы закрыть пиксели.'],
    rect:['Drag to draw an outline rectangle.','Протяни область, чтобы нарисовать рамку.'],
    arrow:['Drag from the arrow tail to its tip.','Протяни стрелку от начала к наконечнику.'],
    label:['Click the canvas to place your label.','Нажми на холст, чтобы поставить подпись.'],
    pan:['Drag the zoomed canvas to move it.','Потяни увеличенный холст для перемещения.'],
  };
  $('canvas-help').textContent=t(...messages[state.tool])+' '+(state.tool==='pan'?t('Keyboard: arrow keys pan.','Клавиатура: стрелки сдвигают холст.'):state.tool==='label'?t('Keyboard: move with arrows, Enter places text.','Клавиатура: стрелки перемещают курсор, Enter ставит текст.'):t('Keyboard: arrows, Enter starts and finishes; Esc cancels.','Клавиатура: стрелки, Enter начинает и завершает; Esc отменяет.'));
  $('zoom-out').disabled=!state.size||state.zoom<=.0201;$('zoom-in').disabled=!state.size||state.zoom>=capZoom()-.0001;
}
function renderAll(){refreshCaption();renderMarks();renderControls();renderNotes();draw();}
function capZoom(){return state.size?Math.min(16,8192/Math.max(state.size.width,state.size.height)):1;}
function layout(recenter=false){
  if(!state.size)return;
  const {width,height}=state.size,margin=36;
  const prevX=(viewport.scrollLeft+viewport.clientWidth/2)/Math.max(1,space.offsetWidth),prevY=(viewport.scrollTop+viewport.clientHeight/2)/Math.max(1,space.offsetHeight);
  if(state.fit)state.zoom=Math.min(8,Math.max(1,viewport.clientWidth-margin)/width,Math.max(1,viewport.clientHeight-margin)/height);
  const w=Math.max(1,Math.round(width*state.zoom)),h=Math.max(1,Math.round(height*state.zoom));
  box.style.width=w+'px';box.style.height=h+'px';space.style.width=w+margin+'px';space.style.height=h+margin+'px';
  viewport.scrollLeft=(recenter ? .5 : prevX)*space.offsetWidth-viewport.clientWidth/2;
  viewport.scrollTop=(recenter ? .5 : prevY)*space.offsetHeight-viewport.clientHeight/2;
  $('zoom').textContent=(state.zoom<.1?(state.zoom*100).toFixed(1):Math.round(state.zoom*100))+'%';
  renderControls();draw();
}
function zoomBy(factor){cancelDraft();state.fit=false;state.zoom=Math.max(.02,Math.min(capZoom(),state.zoom*factor));layout();}
function draftShape(){
  if(!state.draft)return null;
  try{return makeShape(state.draft.tool,state.draft.start,state.draft.end,state.size,state.draft.style);}catch{return null;}
}
function draw(){
  if(!state.size)return;
  oc.clearRect(0,0,overlay.width,overlay.height);
  const draft=draftShape();
  paintMarks(oc,draft?[...state.marks,draft]:state.marks,state.size);
  // Editor-only guides are never sent through the export renderer.
  const scale=Math.max(.02,state.zoom);
  const m=state.marks.find(m=>m.id===state.selected);
  if(m&&state.tool!=='pan'){
    oc.save();oc.strokeStyle='#c2e6ff';oc.lineWidth=Math.max(.8,1.2/scale);oc.setLineDash([5/scale,4/scale]);
    if(m.type==='cover'||m.type==='rect')oc.strokeRect(m.x,m.y,m.width,m.height);
    else if(m.type==='arrow'){oc.beginPath();oc.arc(m.x1,m.y1,5/scale,0,Math.PI*2);oc.arc(m.x2,m.y2,5/scale,0,Math.PI*2);oc.stroke();}
    else if(m.type==='label')oc.strokeRect(m.x-4/scale,m.y-4/scale,8/scale,8/scale);
    oc.restore();
  }
  if(state.keyboard&&state.cursor&&state.tool!=='pan'){
    const {x,y}=state.cursor,l=9/scale;
    oc.save();oc.strokeStyle='#f0f7ff';oc.lineWidth=Math.max(1,1.2/scale);oc.beginPath();oc.moveTo(x-l,y);oc.lineTo(x+l,y);oc.moveTo(x,y-l);oc.lineTo(x,y+l);oc.stroke();oc.restore();
  }
}
function fillCoords(mark){
  const form=$('cover-form');for(const k of ['x','y','width','height'])form.elements.namedItem(k).value=String(mark[k]);
}
function resetCoords(){
  const form=$('cover-form');
  for(const [k,max] of [['x',state.size.width-1],['y',state.size.height-1],['width',state.size.width],['height',state.size.height]])form.elements.namedItem(k).max=String(max);
  fillCoords({x:0,y:0,width:Math.min(120,state.size.width),height:Math.min(36,state.size.height)});
}
function replaceSource(image,info,marks=[]){
  cancelDraft();
  const width=image.width,height=image.height;checkDimensions(width,height);
  source.width=width;source.height=height;overlay.width=width;overlay.height=height;
  sc.drawImage(image,0,0);
  state.size={width,height};state.info=info;state.marks=marks.map(m=>({...m}));state.undo=[];state.redo=[];
  state.nextId=Math.max(0,...state.marks.map(m=>m.id))+1;state.selected=null;state.fit=true;state.cursor=null;state.keyboard=false;
  state.coverNote=null;state.drawNote=null;state.exportNote=null;
  resetCoords();renderAll();layout(true);
}
function allowReplace(){return !state.info||state.info.demo||!state.marks.length||confirm(t('Replace the current image and its marks?','Заменить текущее изображение и разметку?'));}
function openDemo(){
  if(state.busy||!allowReplace())return;
  const c=makeDemo();state.importNote=null;replaceSource(c,{name:'Release-desk.demo.png',format:'PNG',demo:true},demoMarks);c.width=c.height=1;
}
async function openFile(file){
  if(state.busy||!file)return;
  state.busy=true;const job=++state.importJob;cancelDraft();renderControls();
  message('importNote',pair('Opening image locally…','Открываю изображение на устройстве…'));
  let image;
  try{
    if(file.size>LIMITS.fileBytes)throw Error('Image file exceeds 12 MiB.');
    const data=new Uint8Array(await file.arrayBuffer());if(job!==state.importJob)return;
    const head=inspectFile(data);
    try{image=await createImageBitmap(new Blob([data],{type:head.mime}));}catch{throw Error('The browser could not decode this image.');}
    if(job!==state.importJob)return;matchDecoded(head,image.width,image.height);
    if(!allowReplace()){message('importNote',pair('Current image kept.','Текущее изображение оставлено.'));return;}
    state.importNote={value:pair('Image opened on this device.','Изображение открыто на устройстве.'),error:false};
    replaceSource(image,{name:safeName(file.name),format:head.format,demo:false});
  }catch(error){message('importNote',error,true);}
  finally{image?.close();state.busy=false;renderControls();}
}
function changeMarks(next,selected){
  state.undo=historyPush(state.undo,state.marks);state.redo=[];state.marks=next;state.selected=selected??null;
  state.exportNote=null;state.drawNote=null;renderAll();
}
function add(mark){
  if(state.marks.length>=LIMITS.marks)throw Error('Mark limit reached (256).');
  const item={...mark,id:state.nextId++};
  if(mark.type==='cover'){fillCoords(mark);state.coverNote=null;}
  changeMarks([...state.marks,item],item.id);
}
function travel(from,to){
  if(state.busy||!state[from].length)return;
  cancelDraft();state[to]=historyPush(state[to],state.marks);state.marks=state[from].pop();state.selected=null;state.exportNote=null;state.drawNote=null;renderAll();
}
function cancelDraft(){
  const old=state.pointer;
  state.draft=null;state.pointer=null;state.pan=null;
  if(old!==null&&box.hasPointerCapture(old))box.releasePointerCapture(old);
  renderControls();draw();
}
function setTool(tool){cancelDraft();state.tool=tool;state.drawNote=null;renderControls();renderNotes();draw();}
function locate(e){return pointAt(box.getBoundingClientRect(),state.size,e.clientX,e.clientY);}
function startDraft(p,kind){
  state.draft={tool:state.tool,start:p,end:p,style:styleValues(),kind};state.drawNote=null;renderControls();renderNotes();draw();
}
function commitDraft(p){
  const draft=state.draft;state.draft=null;renderControls();
  try{add(makeShape(draft.tool,draft.start,p,state.size,draft.style));}
  catch(error){message('drawNote',error,true);draw();}
}
function placeLabel(p){
  try{add(makeShape('label',p,p,state.size,styleValues()));}
  catch(error){message('drawNote',error,true);}
}
function releasePointer(id){state.pointer=null;state.pan=null;if(box.hasPointerCapture(id))box.releasePointerCapture(id);}
box.addEventListener('pointerdown',e=>{
  if(state.busy||!state.size||e.button!==0||state.pointer!==null)return;
  e.preventDefault();cancelDraft();viewport.focus({preventScroll:true});state.keyboard=false;state.cursor=locate(e);renderCoordinate();
  if(state.tool==='label'){placeLabel(state.cursor);return;}
  state.pointer=e.pointerId;box.setPointerCapture(e.pointerId);
  if(state.tool==='pan'){state.pan={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};return;}
  startDraft(state.cursor,'pointer');
});
box.addEventListener('pointermove',e=>{
  if(!state.size)return;
  if(state.pan&&state.pointer===e.pointerId){
    viewport.scrollLeft=state.pan.left-(e.clientX-state.pan.x);
    viewport.scrollTop=state.pan.top-(e.clientY-state.pan.y);return;
  }
  state.cursor=locate(e);renderCoordinate();
  if(state.pointer===e.pointerId&&state.draft){state.draft.end=state.cursor;draw();}
});
box.addEventListener('pointerup',e=>{
  if(state.pointer!==e.pointerId)return;
  const p=locate(e),ended=!!state.draft;
  releasePointer(e.pointerId);if(ended)commitDraft(p);
});
for(const event of ['pointercancel','lostpointercapture'])box.addEventListener(event,e=>{if(state.pointer===e.pointerId)cancelDraft();});
viewport.addEventListener('focus',()=>{if(!state.cursor&&state.size)state.cursor={x:Math.floor(state.size.width/2),y:Math.floor(state.size.height/2)};state.keyboard=true;draw();renderCoordinate();});
viewport.addEventListener('blur',()=>{state.keyboard=false;draw();});
function revealCursor(){
  const p=state.cursor,x=box.offsetLeft+p.x/state.size.width*box.offsetWidth,y=box.offsetTop+p.y/state.size.height*box.offsetHeight;
  if(x<viewport.scrollLeft||x>viewport.scrollLeft+viewport.clientWidth)viewport.scrollLeft=x-viewport.clientWidth/2;
  if(y<viewport.scrollTop||y>viewport.scrollTop+viewport.clientHeight)viewport.scrollTop=y-viewport.clientHeight/2;
}
viewport.addEventListener('keydown',e=>{
  if(state.busy||!state.size||e.ctrlKey||e.metaKey||e.altKey||state.pointer!==null)return;
  const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  if(Object.hasOwn(dirs,e.key)){
    e.preventDefault();const [dx,dy]=dirs[e.key];
    if(state.tool==='pan'){viewport.scrollLeft+=dx*40;viewport.scrollTop+=dy*40;return;}
    const amount=e.shiftKey?10:1,p=state.cursor??{x:0,y:0};
    state.cursor={x:Math.max(0,Math.min(state.size.width,p.x+dx*amount)),y:Math.max(0,Math.min(state.size.height,p.y+dy*amount))};
    state.keyboard=true;if(state.draft?.kind==='keyboard')state.draft.end=state.cursor;renderCoordinate();revealCursor();draw();
  }else if(e.key==='Home'||e.key==='End'){
    e.preventDefault();state.cursor=e.key==='Home'?{x:0,y:0}:{x:state.size.width,y:state.size.height};state.keyboard=true;
    if(state.draft?.kind==='keyboard')state.draft.end=state.cursor;renderCoordinate();revealCursor();draw();
  }else if(['Enter',' '].includes(e.key)&&state.tool!=='pan'){
    e.preventDefault();state.keyboard=true;const p=state.cursor??{x:0,y:0};
    if(state.tool==='label'){placeLabel(p);return;}
    if(state.draft?.kind==='keyboard')commitDraft(p);else startDraft(p,'keyboard');
  }else if(e.key==='Escape'){e.preventDefault();cancelDraft();}
});
document.addEventListener('keydown',e=>{
  if(e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
    e.preventDefault();e.shiftKey?travel('redo','undo'):travel('undo','redo');
  }else if(e.key==='Escape'&&state.draft){cancelDraft();}
});
$('cover-form').addEventListener('submit',e=>{
  e.preventDefault();if(!state.size||state.busy)return;cancelDraft();
  try{
    const rect={};for(const k of ['x','y','width','height'])rect[k]=e.currentTarget.elements.namedItem(k).valueAsNumber;
    add(checkedCover(rect,state.size));message('coverNote',pair('Exact cover added.','Точная маска добавлена.'));
  }catch(error){message('coverNote',error,true);}
});
$('cover-form').noValidate=true;
$('undo').addEventListener('click',()=>travel('undo','redo'));$('redo').addEventListener('click',()=>travel('redo','undo'));
$('clear').addEventListener('click',()=>{cancelDraft();if(!state.busy&&state.marks.length){changeMarks([],null);state.coverNote=null;renderNotes();}});
$('remove').addEventListener('click',()=>{cancelDraft();if(!state.busy&&state.selected!==null)changeMarks(state.marks.filter(m=>m.id!==state.selected),null);});
for(const btn of document.querySelectorAll('.tool'))btn.addEventListener('click',()=>setTool(btn.dataset.tool));
for(const btn of document.querySelectorAll('.swatch'))btn.addEventListener('click',()=>{state.color=btn.dataset.color;renderControls();});
$('zoom-out').addEventListener('click',()=>zoomBy(.8));$('zoom-in').addEventListener('click',()=>zoomBy(1.25));$('zoom-fit').addEventListener('click',()=>{cancelDraft();state.fit=true;layout(true);});
$('lang').addEventListener('click',()=>{toggleLanguage();renderAll();paintOffline();});
$('open').addEventListener('click',()=>$('file').click());$('file').addEventListener('change',e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';void openFile(f);});$('demo').addEventListener('click',openDemo);
let dragDepth=0;
function fileDrag(e){return [...(e.dataTransfer?.types??[])].includes('Files');}
const panel=document.querySelector('.canvas-panel');
panel.addEventListener('dragenter',e=>{if(!fileDrag(e))return;e.preventDefault();dragDepth++;if(!state.busy)panel.classList.add('dragging');});
panel.addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;panel.classList.remove('dragging');}});
panel.addEventListener('dragover',e=>{if(fileDrag(e)){e.preventDefault();e.dataTransfer.dropEffect=state.busy?'none':'copy';}});
panel.addEventListener('drop',e=>{if(!fileDrag(e))return;e.preventDefault();dragDepth=0;panel.classList.remove('dragging');if(e.dataTransfer.files.length===1)void openFile(e.dataTransfer.files[0]);else message('importNote',pair('Open one image at a time.','Открой одно изображение за раз.'),true);});
document.addEventListener('dragover',e=>{if(fileDrag(e))e.preventDefault();});
document.addEventListener('drop',e=>{if(fileDrag(e))e.preventDefault();});

function download(blob){
  const url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download='frameproof-edit.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('export').addEventListener('click',async()=>{
  if(state.busy||state.exporting||state.draft||!state.size)return;
  state.exporting=true;renderControls();let output;
  try{
    output=document.createElement('canvas');output.width=state.size.width;output.height=state.size.height;
    const ctx=output.getContext('2d');ctx.drawImage(source,0,0);
    // Flatten using the same painter and final opaque covers; no editor guides, image chunks or metadata copied.
    paintMarks(ctx,state.marks,state.size);
    const covers=countCovers();const blob=await new Promise((ok,no)=>output.toBlob(b=>b?ok(b):no(Error('PNG export failed.')),'image/png'));
    download(blob);message('exportNote',covers?pair('PNG download started. Review the final image.','Загрузка PNG началась. Проверь итоговый файл.'):pair('PNG download started without covers. Review it before posting.','Загрузка PNG без масок началась. Проверь его перед публикацией.'));
  }catch(error){message('exportNote',error,true);}
  finally{if(output)output.width=output.height=1;state.exporting=false;renderControls();}
});
let resizeQueued=false;
new ResizeObserver(()=>{if(resizeQueued)return;resizeQueued=true;requestAnimationFrame(()=>{resizeQueued=false;layout();});}).observe(viewport);
let offlineState='idle';
function paintOffline(){
  const b=$('offline');b.disabled=offlineState==='saving'||offlineState==='saved';
  b.textContent=offlineState==='saving'?t('Saving app…','Сохраняю приложение…'):offlineState==='saved'?t('Available offline','Доступно без сети'):t('Save offline','Сохранить офлайн');
}
async function checkOffline(){
  if(!navigator.serviceWorker||!window.isSecureContext)return;
  try{
    const registration=await navigator.serviceWorker.getRegistration(),scope=new URL('./',location.href).href;
    if(registration?.active&&registration.scope===scope&&(await caches.keys()).some(n=>n.startsWith('frameproof / '+scope+' / '))){offlineState='saved';paintOffline();}
  }catch{}
}
$('offline').addEventListener('click',async()=>{
  if(offlineState!=='idle')return;
  if(!navigator.serviceWorker||!window.isSecureContext){message('importNote',pair('Offline installation needs HTTPS or localhost.','Для установки нужен HTTPS или localhost.'),true);return;}
  offlineState='saving';paintOffline();
  try{
    const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    if(!reg.active){
      const worker=reg.installing||reg.waiting;
      if(!worker)throw Error('No worker.');
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>{worker.removeEventListener('statechange',done);reject(Error('Timeout.'));},15000);
        const done=()=>{if(worker.state==='activated'||worker.state==='redundant'){clearTimeout(timeout);worker.removeEventListener('statechange',done);worker.state==='activated'?resolve():reject(Error('Install failed.'));}};
        worker.addEventListener('statechange',done);done();
      });
    }
    offlineState='saved';message('importNote',pair('App files saved. Images and marks are never cached.','Файлы приложения сохранены. Изображения и разметка не попадают в кэш.'));
  }catch{offlineState='idle';message('importNote',pair('Could not save offline files.','Не удалось сохранить приложение для офлайна.'),true);}
  paintOffline();
});
localize();paintOffline();if(document.documentElement.lang==='ru')$('label-text').value='Заметка';openDemo();void checkOffline();
