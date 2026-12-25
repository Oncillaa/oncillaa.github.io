import {LIMITS,inspectFile,checkDecodedDimensions,analysePixels,summary,filterAssets,safeName,cleanTag,contactLayout,makeReport} from './core.mjs';
import {makeDemo} from './demo.mjs';
import {t,locale,localize,switchLanguage,errorText} from './i18n.mjs';

const $=id=>document.getElementById(id);
const state={items:[],selected:new Set(),active:null,nextId:1,busy:false,notice:null,exportNote:null,exporting:false};
const active=()=>state.items.find(i=>i.id===state.active);
const selected=()=>state.items.filter(i=>state.selected.has(i.id));
const filters=()=>({query:$('query').value,format:$('format').value,alpha:$('alpha').value,geometry:$('geometry').value,tag:$('tag-filter').value});
const visible=()=>filterAssets(state.items,filters());
const alphaLabels={opaque:['Opaque','Нет'],cutout:['Binary','Бинарная'],translucent:['Partial','Частичная'],transparent:['Clear','Пустой']};
const alphaName=i=>t(...alphaLabels[i.alpha]);
const bytesText=n=>n===0?'0 B':n<1024?`${n} B`:n<1024**2?`${(n/1024).toLocaleString(locale(),{maximumFractionDigits:1})} KiB`:`${(n/1024**2).toLocaleString(locale(),{maximumFractionDigits:1})} MiB`;
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function note(en,ru,error=false){state.notice={en,ru,error};renderNotice();}
function renderNotice(){
  const n=state.notice,b=$('status');b.hidden=!n;b.classList.toggle('error',Boolean(n?.error));b.textContent=n?t(n.en,n.ru):'';
}
function renderSummary(){
  const totals=summary(state.items);
  $('metric-total').textContent=String(totals.files);
  $('metric-alpha').textContent=String(totals.nonOpaque);
  $('metric-npot').textContent=String(totals.nonPowerOfTwo);
  $('metric-size').textContent=bytesText(totals.sourceBytes);
}
function renderTagFilter(){
  const box=$('tag-filter'),old=box.value;
  box.replaceChildren(new Option(t('All tags','Все теги'),'all'),new Option(t('No tag','Без тега'),'none'));
  for(const tag of Array.from(new Set(state.items.map(i=>i.tag).filter(Boolean))).sort((a,b)=>a.localeCompare(b,locale())))
    box.add(new Option(tag,'tag:'+tag));
  box.value=[...box.options].some(o=>o.value===old)?old:'all';
}
function renderSelection(){
  const inView=visible();
  $('visible-count').textContent=String(inView.length);
  $('selection-total').textContent=t(`${state.selected.size} selected / ${inView.length} visible`,`Выбрано ${state.selected.size} / видно ${inView.length}`);
  $('select-visible').disabled=!inView.some(i=>!state.selected.has(i.id));
  $('unselect-all').disabled=!state.selected.size;
  $('export-json').disabled=!state.selected.size;
  $('export-sheet').disabled=!state.selected.size||state.exporting;
  $('remove').disabled=state.busy;
  $('remove-all').disabled=state.busy||!state.items.length;
  $('demo').disabled=state.busy||state.items.length>=LIMITS.count;
  $('add-files').disabled=state.busy;
  const n=state.exportNote,p=$('export-note');
  p.classList.toggle('error',Boolean(n?.error));
  p.textContent=n?t(n.en,n.ru):t(
    `${state.selected.size} assets · JSON includes filenames and metadata; PNG is a visual index.`,
    `${state.selected.size} файлов · JSON с именами и характеристиками; PNG — визуальный каталог.`
  );
}
function copyThumb(item,width,height){
  const scale=Math.min(width/item.thumb.width,height/item.thumb.height,10);
  const c=makeCanvas(Math.max(1,Math.round(item.thumb.width*scale)),Math.max(1,Math.round(item.thumb.height*scale)));
  const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(item.thumb,0,0,c.width,c.height);c.setAttribute('aria-hidden','true');return c;
}
function renderList(){
  const list=$('asset-list'),scroll=list.scrollTop,focused=Number(document.activeElement?.dataset?.id);
  const items=visible();list.replaceChildren();
  if(!items.length){list.append(el('div','empty',state.items.length?t('No matches. Change the filters.','Нет совпадений. Измени фильтры.'):t('Add images to start the inspection.','Добавь изображения для анализа.')));return;}
  const frag=document.createDocumentFragment();
  for(const item of items){
    const row=el('div','asset-row'+(item.id===state.active?' active':''));row.dataset.row=String(item.id);
    const checkWrap=el('label','export-check'),check=el('input');check.type='checkbox';check.checked=state.selected.has(item.id);check.dataset.id=String(item.id);
    check.setAttribute('aria-label',t('Select '+item.name+' for export','Выбрать '+item.name+' для экспорта'));
    check.addEventListener('change',()=>{if(check.checked)state.selected.add(item.id);else state.selected.delete(item.id);state.exportNote=null;renderSelection();});
    checkWrap.append(check);
    const button=el('button','asset-open');button.type='button';button.dataset.id=String(item.id);button.setAttribute('aria-pressed',String(item.id===state.active));button.setAttribute('aria-label',t('Inspect '+item.name,'Проверить '+item.name));
    button.addEventListener('click',()=>selectAsset(item.id,true));
    const file=el('span','filecell'),thumb=el('span','thumb');thumb.append(copyThumb(item,45,43));const label=el('span','filetext');
    const filename=el('span','filename',item.name);filename.style.display='block';filename.title=item.name;
    label.append(filename,el('small','',item.format+' · '+bytesText(item.sourceBytes)));file.append(thumb,label);
    const dims=el('span','dimcell');dims.append(el('strong','',`${item.width} × ${item.height}`),el('span','cell-mark'+(item.powerOfTwo?'':' npot'),item.powerOfTwo?'POT':'NPOT'));
    const alpha=el('span','alphacell');alpha.append(el('span','alpha-label '+item.alpha,alphaName(item)));
    const tag=el('span','tagcell');const tagText=el('span','tag-text'+(item.tag?'':' empty-tag'),item.tag||'—');tagText.title=item.tag;tag.append(tagText);
    button.append(file,dims,alpha,tag);row.append(checkWrap,button);frag.append(row);
  }
  list.append(frag);list.scrollTop=scroll;
  if(focused)list.querySelector(`.asset-open[data-id="${focused}"]`)?.focus({preventScroll:true});
}
function yesNo(x){return x?t('Yes','Да'):t('No','Нет');}
function layoutPreview(){
  const item=active();if(!item)return;
  const stage=$('preview-stage'),img=$('detail-image');
  const ratio=Math.max(.001,Math.min((stage.clientWidth-16)/item.width,(stage.clientHeight-16)/item.height,12));
  img.style.width=`${Math.max(1,Math.round(ratio*item.width))}px`;
  img.style.height=`${Math.max(1,Math.round(ratio*item.height))}px`;
}
function drawDetail(){
  const item=active();$('empty-detail').hidden=!!item;$('detail-body').hidden=!item;
  $('detail-id').textContent=item?'#'+String(item.id).padStart(2,'0'):'—';
  if(!item){$('detail-preview').width=$('detail-preview').height=1;return;}
  $('detail-name').textContent=item.name;$('detail-name').title=item.name;$('detail-format').textContent=item.format;
  const canvas=$('detail-preview');canvas.width=item.thumb.width;canvas.height=item.thumb.height;canvas.getContext('2d').drawImage(item.thumb,0,0);
  const b=$('detail-bounds');b.hidden=!item.bounds||!$('show-bounds').checked;$('preview-empty').hidden=!!item.bounds;
  if(item.bounds){b.style.left=item.bounds.x/item.width*100+'%';b.style.top=item.bounds.y/item.height*100+'%';b.style.width=item.bounds.width/item.width*100+'%';b.style.height=item.bounds.height/item.height*100+'%';}
  $('detail-size').textContent=`${item.width} × ${item.height} px`;
  $('detail-bytes').textContent=bytesText(item.sourceBytes);
  $('detail-pot').textContent=yesNo(item.powerOfTwo);
  $('detail-alpha').textContent=alphaName(item);
  $('detail-coverage').textContent=item.coveragePercent.toLocaleString(locale(),{maximumFractionDigits:2})+'%';
  $('detail-edge').textContent=item.bounds?yesNo(item.touchesEdge):'—';
  $('detail-box').textContent=item.bounds?`${item.bounds.x}, ${item.bounds.y} / ${item.bounds.width} × ${item.bounds.height}`:'—';
  const total=item.width*item.height;
  for(const [id,pixels] of [['bar-opaque',item.opaquePixels],['bar-partial',item.partialAlphaPixels],['bar-zero',item.transparentPixels]])$(id).style.width=pixels/total*100+'%';
  $('tag').value=item.tag;layoutPreview();
}
function renderAll(){renderSummary();renderTagFilter();renderList();drawDetail();renderSelection();renderNotice();}
function selectAsset(id,reveal=false){if(!state.items.some(i=>i.id===id))return;state.active=id;renderList();drawDetail();if(reveal&&window.innerWidth<=700)$('details-title').scrollIntoView({block:'start'});}
function setBusy(b){state.busy=b;renderSelection();}

function itemFromImage(image,meta){
  checkDecodedDimensions(meta,image.width,image.height);
  const source=makeCanvas(image.width,image.height),ctx=source.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Pixel buffer has an unexpected length.');
  try{
    ctx.drawImage(image,0,0);
    const stats=analysePixels(ctx.getImageData(0,0,source.width,source.height).data,source.width,source.height);
    const scale=Math.min(1,LIMITS.preview/Math.max(source.width,source.height));
    const thumb=makeCanvas(Math.max(1,Math.round(source.width*scale)),Math.max(1,Math.round(source.height*scale)));
    const tc=thumb.getContext('2d');tc.imageSmoothingEnabled=true;tc.imageSmoothingQuality='high';tc.drawImage(source,0,0,thumb.width,thumb.height);
    return {id:state.nextId++,name:safeName(meta.name),format:meta.format,sourceBytes:meta.sourceBytes,tag:cleanTag(meta.tag),demo:!!meta.demo,thumb,...stats};
  }finally{source.width=source.height=1;}
}
function append(item){state.items.push(item);state.selected.add(item.id);if(state.active===null)state.active=item.id;}
function deleteItems(predicate){
  const removed=state.items.filter(predicate);
  for(const item of removed){state.selected.delete(item.id);item.thumb.width=item.thumb.height=1;}
  state.items=state.items.filter(i=>!removed.includes(i));
  if(!active())state.active=state.items[0]?.id??null;
  state.exportNote=null;
}
const encodePng=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG export failed.')),'image/png'));

async function seedDemo(){
  if(state.busy||state.items.some(i=>i.demo))return;
  setBusy(true);
  try{
    for(const entry of makeDemo()){
      if(state.items.length>=LIMITS.count){entry.canvas.width=entry.canvas.height=1;continue;}
      try{
        const blob=await encodePng(entry.canvas);
        append(itemFromImage(entry.canvas,{name:entry.name,format:'PNG',sourceBytes:blob.size,tag:entry.tag,width:entry.canvas.width,height:entry.canvas.height,demo:true}));
      }finally{entry.canvas.width=entry.canvas.height=1;}
    }
    state.notice=null;
  }catch(error){note(errorTextEn(error),errorTextRu(error),true);}
  finally{setBusy(false);renderAll();}
}
function errorBoth(error){return [errorText(error,'en'),errorText(error,'ru')];}
const errorTextEn=error=>errorBoth(error)[0];
const errorTextRu=error=>errorBoth(error)[1];
async function importImages(files){
  if(state.busy||!files.length)return;
  const list=Array.from(files).slice(0,LIMITS.count),extra=Math.max(0,files.length-LIMITS.count),wasOnlyDemo=state.items.length>0&&state.items.every(i=>i.demo);
  setBusy(true);let admitted=0,bytesTotal=0,trimmedDemo=false;
  const rejected=[];
  for(const [n,file] of list.entries()){
    if(state.items.length>=LIMITS.count&&(!wasOnlyDemo||trimmedDemo)){rejected.push([safeName(file.name),'Library is full.','Библиотека заполнена.']);continue;}
    if(file.size>LIMITS.fileBytes){rejected.push([safeName(file.name),'File is larger than 12 MiB.','Файл больше 12 МиБ.']);continue;}
    if(bytesTotal+file.size>LIMITS.batchBytes){rejected.push([safeName(file.name),'Batch exceeds 96 MiB.','Один импорт ограничен 96 МиБ.']);continue;}
    bytesTotal+=file.size;
    note(`Reading image ${n+1} of ${list.length}…`,`Читаю изображение ${n+1} из ${list.length}…`);
    let bitmap;
    try{
      const data=new Uint8Array(await file.arrayBuffer());const head=inspectFile(data);
      try{bitmap=await createImageBitmap(new Blob([data],{type:head.mime}));}catch{throw Error('The browser could not decode this image.');}
      const item=itemFromImage(bitmap,{...head,name:file.name,sourceBytes:file.size});
      if(wasOnlyDemo&&!trimmedDemo){deleteItems(i=>i.demo);trimmedDemo=true;}
      append(item);admitted++;
    }catch(error){const [en,ru]=errorBoth(error);rejected.push([safeName(file.name),en,ru]);}
    finally{bitmap?.close();}
  }
  setBusy(false);renderAll();
  const en=`${admitted} image(s) added.`,ru=`Добавлено изображений: ${admitted}.`;
  if(rejected.length||extra){
    const skipped=rejected.length+extra;
    const brief=(i)=>rejected.slice(0,5).map(r=>r[0]+' — '+r[i]).join('\n');
    note(en+` Skipped: ${skipped}.\n`+brief(1)+((rejected.length>5||extra)?'\n…':''),
      ru+` Пропущено: ${skipped}.\n`+brief(2)+((rejected.length>5||extra)?'\n…':''),true);
  }else note(en,ru);
}

function saveBlob(blob,filename){
  const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function exportStatus(en,ru,error=false){state.exportNote={en,ru,error};renderSelection();}
function clipped(ctx,text,max){let s=Array.from(String(text));while(s.length>1&&ctx.measureText(s.join('')).width>max)s.pop();return s.join('')+(s.length<Array.from(String(text)).length?'…':'');}
function buildSheet(items){
  const l=contactLayout(items.length),canvas=makeCanvas(l.width,l.height),ctx=canvas.getContext('2d');
  ctx.fillStyle='#0f1723';ctx.fillRect(0,0,l.width,l.height);
  ctx.fillStyle='#a1c9fb';ctx.font='bold 20px system-ui';ctx.fillText('ASSET / INDEX',24,33);
  ctx.fillStyle='#9aaec8';ctx.font='11px monospace';ctx.fillText(`ONCILLA LAB  ·  ${items.length} ${t('IMAGES','ФАЙЛОВ')}  ·  ${t('VISUAL REFERENCE','ВИЗУАЛЬНЫЙ КАТАЛОГ')}`,24,55,l.width-48);
  for(const [i,item] of items.entries()){
    const x=l.margin+i%l.cols*(l.tileWidth+l.gap),y=l.heading+Math.floor(i/l.cols)*(l.tileHeight+l.gap);
    const w=l.tileWidth,h=l.tileHeight;
    ctx.fillStyle='#182539';ctx.fillRect(x,y,w,h);ctx.strokeStyle='#3d5473';ctx.strokeRect(x+.5,y+.5,w-1,h-1);
    ctx.save();ctx.beginPath();ctx.rect(x+10,y+10,w-20,137);ctx.clip();
    for(let cy=0;cy<12;cy++)for(let cx=0;cx<18;cx++){
      ctx.fillStyle=(cx+cy)%2?'#25384f':'#1c2a3e';ctx.fillRect(x+10+cx*12,y+10+cy*12,12,12);
    }
    const scale=Math.min((w-26)/item.thumb.width,131/item.thumb.height);
    const sw=Math.max(1,Math.floor(item.thumb.width*scale)),sh=Math.max(1,Math.floor(item.thumb.height*scale));
    ctx.imageSmoothingEnabled=scale<1;ctx.drawImage(item.thumb,Math.round(x+w/2-sw/2),Math.round(y+78-sh/2),sw,sh);
    ctx.restore();
    ctx.fillStyle='#e7f2ff';ctx.font='bold 12px system-ui';ctx.fillText(clipped(ctx,item.name,w-28),x+10,y+164);
    ctx.fillStyle='#a7c7f1';ctx.font='11px monospace';ctx.fillText(`${item.width} × ${item.height}  ·  ${item.format}`,x+10,y+180,w-20);
    ctx.fillStyle='#879eb9';ctx.font='10px monospace';
    ctx.fillText(clipped(ctx,(item.powerOfTwo?'POT':'NPOT')+' / '+alphaName(item)+(item.tag?' / '+item.tag:''),w-25),x+10,y+194);
  }
  return canvas;
}
$('export-json').addEventListener('click',()=>{
  try{const items=selected();saveBlob(new Blob([JSON.stringify(makeReport(items),null,2)+'\n'],{type:'application/json'}),'assetinspector-report.json');exportStatus('Report download started.','Загрузка отчёта началась.');}
  catch(e){exportStatus(errorTextEn(e),errorTextRu(e),true);}
});
$('export-sheet').addEventListener('click',async()=>{
  if(state.exporting)return;
  state.exporting=true;renderSelection();let sheet;
  try{sheet=buildSheet(selected());saveBlob(await encodePng(sheet),'assetinspector-contact.png');exportStatus('Contact sheet download started.','Загрузка листа началась.');}
  catch(error){exportStatus(errorTextEn(error),errorTextRu(error),true);}
  finally{if(sheet)sheet.width=sheet.height=1;state.exporting=false;renderSelection();}
});
$('add-files').addEventListener('click',()=>$('files').click());
$('files').addEventListener('change',event=>{const files=Array.from(event.currentTarget.files);event.currentTarget.value='';void importImages(files);});
$('demo').addEventListener('click',()=>{if(state.items.some(i=>i.demo)){note('Demo images are already in the library.','Демо-изображения уже в библиотеке.');return;}void seedDemo();});
$('remove-all').addEventListener('click',()=>{
  if(state.busy)return;
  if(state.items.some(i=>!i.demo)&&!confirm(t('Clear all analysed assets and tags?','Убрать все проанализированные ассеты и теги?')))return;
  deleteItems(()=>true);state.notice=null;renderAll();
});
$('remove').addEventListener('click',()=>{if(state.busy||!active())return;deleteItems(i=>i.id===state.active);renderAll();});
$('select-visible').addEventListener('click',()=>{for(const i of visible())state.selected.add(i.id);state.exportNote=null;renderList();renderSelection();});
$('unselect-all').addEventListener('click',()=>{state.selected.clear();state.exportNote=null;renderList();renderSelection();});
for(const k of ['query','format','alpha','geometry','tag-filter'])$(k).addEventListener(k==='query'?'input':'change',()=>{renderList();renderSelection();});
$('show-bounds').addEventListener('change',()=>{$('detail-bounds').hidden=!active()?.bounds||!$('show-bounds').checked;});
$('tag-form').addEventListener('submit',e=>{e.preventDefault();const item=active();if(!item)return;item.tag=cleanTag($('tag').value);state.exportNote=null;renderAll();$('tag').focus();});
$('lang').addEventListener('click',()=>{const draft=$('tag').value;switchLanguage();renderAll();paintOffline();if(active())$('tag').value=draft;});
$('back-library').addEventListener('click',()=>$('library-title').scrollIntoView({block:'start'}));
let dragDepth=0;
function fileDrag(e){return [...(e.dataTransfer?.types??[])].includes('Files');}
const panel=$('library-panel');
panel.addEventListener('dragenter',e=>{if(!fileDrag(e))return;e.preventDefault();dragDepth++;if(!state.busy)panel.classList.add('dragging');});
panel.addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;panel.classList.remove('dragging');}});
panel.addEventListener('dragover',e=>{if(fileDrag(e)){e.preventDefault();e.dataTransfer.dropEffect=state.busy?'none':'copy';}});
panel.addEventListener('drop',e=>{if(!fileDrag(e))return;e.preventDefault();dragDepth=0;panel.classList.remove('dragging');void importImages(e.dataTransfer.files);});
document.addEventListener('dragover',e=>{if(fileDrag(e))e.preventDefault();});
document.addEventListener('drop',e=>{if(fileDrag(e))e.preventDefault();});
new ResizeObserver(layoutPreview).observe($('preview-stage'));
let offlineState='idle';
function paintOffline(){
  const b=$('offline');b.disabled=offlineState==='saving'||offlineState==='saved';
  b.textContent=offlineState==='saving'?t('Saving app…','Сохраняю приложение…'):offlineState==='saved'?t('Available offline','Доступно без сети'):t('Save offline','Сохранить офлайн');
}
async function checkOffline(){
  if(!navigator.serviceWorker||!window.isSecureContext)return;
  try{
    const registration=await navigator.serviceWorker.getRegistration();
    const scope=new URL('./',location.href).href;
    if(registration?.active&&registration.scope===scope&&(await caches.keys()).some(n=>n.startsWith('assetinspector / '+scope+' / '))){
      offlineState='saved';paintOffline();
    }
  }catch{}
}
$('offline').addEventListener('click',async()=>{
  if(offlineState!=='idle')return;
  if(!navigator.serviceWorker||!window.isSecureContext){note('Offline installation needs HTTPS or localhost.','Для установки нужен HTTPS или localhost.',true);return;}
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
    offlineState='saved';note('App files saved. Images and reports are not cached.','Файлы приложения сохранены. Изображения и отчёты не попадают в кэш.');
  }catch{offlineState='idle';note('Could not save offline files.','Не удалось сохранить приложение для офлайна.',true);}
  paintOffline();
});
localize();paintOffline();renderAll();void seedDemo();void checkOffline();
