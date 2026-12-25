import {translate,localizeStatic} from './i18n.mjs';
import {sample,checked,ordered,parseFile,encodeFile,stamp,parseStamp,readingSpeed,warnings,splitCue,mergeNext,shiftAll,activeAt,MAX_CUES,MAX_BYTES,MAX_TIME,CPS_LIMIT} from './core.mjs';
let lang=new URL(location.href).searchParams.get('lang')==='en'?'en':'ru';
const T=s=>translate(s,lang);
localizeStatic(document,lang);
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const on=(id,evt,fn)=>$(id).addEventListener(evt,fn);
let cues=sample.map(c=>({...c,text:T(c.text)})), id=2, cursor=4700, filename='night-shift.srt', nextId=7, history=[], redo=[], warningsOnly=false, unsaved=false, loadedMedia='', playing=false, req=0, raf=0, videoSeek=false, toastTimer, lastFrame=0, startClock=0, startCursor=0;
let analysis=warnings(cues), tracks=new Map(), rows=new Map(), dialogReturn=null, prevCaption='';
const selected=()=>cues.find(c=>c.id===id);
const pad=n=>String(n).padStart(2,'0');
const short=t=>stamp(t,'.',t>=3600000);
const duration=()=>Math.min(MAX_TIME,Math.max(3000,...cues.map(c=>c.end),loadedMedia&&Number.isFinite($('video').duration)?Math.ceil($('video').duration*1000):0));
const safeName=n=>(String(n).replace(/[\x00-\x1f\x7f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/gu,'_').slice(0,100)||'subtitles');
const isDraft=()=>{const c=selected();return !!c && ($('start').value!==stamp(c.start)||$('end').value!==stamp(c.end)||$('text').value!==c.text);};
const snapshot=()=>({cues,id,cursor,filename});
function take(){redo=[];history.push(snapshot());if(history.length>20)history.shift();unsaved=true;}
function toast(msg){$('toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').textContent='';},4400);}
function guard(fn){try{return fn();}catch(e){toast(T(e.message)||T('Не удалось выполнить действие.'));return false;}}
function baseButton(label,action,cls='btn'){const b=el('button',cls,label);b.type='button';b.addEventListener('click',action);return b;}
function modal(title){pause();dialogReturn=document.activeElement;$('modal-title').textContent=title;$('modal-body').replaceChildren();if(!$('dialog').open)$('dialog').showModal();return $('modal-body');}
function close(){if($('dialog').open)$('dialog').close();}
on('close','click',close);on('dialog','close',()=>{if(dialogReturn?.isConnected)dialogReturn.focus();});
function explain(title,reason){const b=modal(title);b.append(el('p','',reason),baseButton(T('Понятно'),close,'btn primary'));}
function applyDraft(silent=false){
  if(!isDraft())return true;
  const c=selected();
  try{const update=checked({...c,start:parseStamp($('start').value),end:parseStamp($('end').value),text:$('text').value});take();cues=ordered(cues.map(x=>x.id===id?update:x));renderAll();if(!silent)toast(T('Изменения применены.'));return true;}
  catch(e){$('issue').textContent=T(e.message);$('issue').hidden=false;toast(T(e.message));return false;}
}
function selectCue(x,seek=true){
  if(!applyDraft(true))return;
  if(!cues.some(c=>c.id===x))return;
  id=x;if(seek){pause();setCursor(selected().start);}
  drawRows();drawBlocks();drawFields();drawPlayback();
}
function setCursor(value){
  cursor=Math.min(duration(),Math.max(0,Math.round(Number(value)||0)));
  if(loadedMedia&&!videoSeek){const v=$('video');if(Number.isFinite(v.duration)&&v.readyState>=1)try{v.currentTime=Math.min(cursor/1000,v.duration);}catch{}}
  startClock=performance.now();startCursor=cursor;drawPlayback();
}
function pause(){
  playing=false;cancelAnimationFrame(raf);raf=0;const v=$('video');if(!v.paused)v.pause();drawPlayIcon();
}
function drawPlayIcon(){
  $('play').querySelector('use').setAttribute('href','./assets/icons.svg#'+(playing?'pause':'play'));
  const label=playing?T('Пауза'):T('Воспроизвести');$('play').setAttribute('aria-label',label);$('play').title=label+T(' (пробел)');
}
function step(t){
  if(!playing)return;
  if(t-lastFrame>29){
    cursor=Math.min(duration(),Math.floor(loadedMedia ? $('video').currentTime*1000 : startCursor+t-startClock));
    lastFrame=t;drawPlayback();if(cursor>=duration()){pause();return;}
  }raf=requestAnimationFrame(step);
}
async function toggle(){
  if(playing){pause();return;}
  if(!applyDraft(true))return;
  if(loadedMedia && !Number.isFinite($('video').duration)){toast(T('Подождите, пока видео загрузится.'));return;}
  if(cursor>=duration()-1 || (loadedMedia && cursor>=$('video').duration*1000-1))setCursor(0);
  if(loadedMedia){try{await $('video').play();}catch{toast(T('Браузер не смог воспроизвести это видео.'));return;}}
  playing=true;startClock=performance.now();startCursor=cursor;drawPlayIcon();raf=requestAnimationFrame(step);
}
function tickNav(dir){
  if(!applyDraft(true))return;
  const c=dir>0?cues.find(c=>c.start>cursor):[...cues].reverse().find(c=>c.start<cursor);
  if(c)selectCue(c.id);else toast(dir>0?T('Это последняя реплика.'):T('Это первая реплика.'));
}

function drawPlayback(){
  const d=duration();$('time').textContent=short(cursor);$('duration').textContent=short(d);
  $('seek').max=String(d);$('seek').value=String(cursor);$('seek').setAttribute('aria-valuetext',stamp(cursor));
  $('needle').style.left='calc('+Math.min(100,cursor/d*100)+'% - 1px)';
  const act=activeAt(cues,cursor), show=act.map(c=>c.text).join('\n');
  if(show!==prevCaption){$('caption').replaceChildren();if(show)$('caption').append(el('span','',show));prevCaption=show;}
}
function drawRows(){
  const frag=document.createDocumentFragment();rows.clear();
  const fold=s=>s.toLowerCase().replace(/ё/g,'е');
  const q=fold($('find').value.trim());let visible=0;
  cues.forEach((c,i)=>{
    if(q&&!fold(c.text).includes(q))return;
    if(warningsOnly&&!analysis.overlap.has(c.id)&&!analysis.fast.has(c.id))return;
    visible++;

    const b=el('button','cue-row'+(c.id===id?' selected':''));b.type='button';b.setAttribute('aria-pressed',String(c.id===id));b.dataset.id=c.id;
    b.append(el('span','row-number',pad(i+1)),el('span','row-time',short(c.start).slice(0,-1)+' → '+short(c.end).slice(0,-1)));
    const txt=el('span','row-text',c.text.replace(/\n/g,' / '));
    if(analysis.overlap.has(c.id)||analysis.fast.has(c.id))txt.prepend(el('span','row-issue','⚠ '));b.append(txt);
    b.addEventListener('click',()=>selectCue(c.id));frag.append(b);rows.set(c.id,b);
  });
  if(!cues.length)frag.append(el('p','empty',T('Дорожка пуста. Добавьте реплику или импортируйте файл.')));
  if(cues.length&&!visible)frag.append(el('p','empty',T('Ничего не найдено. Измените запрос или выключите фильтр замечаний.')));
  $('cue-list').replaceChildren(frag);$('count').textContent=(q||warningsOnly)?visible+'/'+cues.length:pad(cues.length);$('warn-filter').setAttribute('aria-pressed',String(warningsOnly));

}
on('find','input',drawRows);on('warn-filter','click',()=>{warningsOnly=!warningsOnly;drawRows();});
function drawBlocks(){
  const d=duration(), frag=document.createDocumentFragment();tracks.clear();
  // Draw independent lanes for overlapping cues (at most three visual rows). All cues remain accessible in the list.
  const ends=[], lanes=[];
  for(const c of cues){let lane=ends.findIndex(t=>t<=c.start);if(lane<0)lane=ends.length;ends[lane]=c.end;lanes.push(lane);}
  const numLanes=Math.max(1,Math.min(3,ends.length));$('track').style.height=(12+numLanes*22)+'px';
  cues.forEach((c,i)=>{
    const b=el('button','block'+(c.id===id?' selected':'')+(analysis.overlap.has(c.id)||analysis.fast.has(c.id)?' warn':''),pad(i+1));
    b.type='button';b.style.left=(c.start/d*100)+'%';b.style.width=((c.end-c.start)/d*100)+'%';b.style.top=(5+Math.min(2,lanes[i])*22)+'px';b.style.bottom='auto';b.style.height='21px';b.title=short(c.start)+' · '+c.text;b.setAttribute('aria-label',T('Перейти к реплике ')+(i+1));b.setAttribute('aria-pressed',String(c.id===id));b.addEventListener('click',()=>selectCue(c.id));frag.append(b);tracks.set(c.id,b);
  });
  $('blocks').replaceChildren(frag);const marks=document.createDocumentFragment();for(let i=0;i<5;i++){const t=Math.round(d*i/4);const label=short(t).split('.')[0];marks.append(el('span','',label));}$('marks').replaceChildren(marks);
}
function liveRate(){
  const c=selected();if(!c){$('rate').textContent='—';$('cue-duration').textContent='—';return;}
  try{const tmp=checked({id,start:parseStamp($('start').value),end:parseStamp($('end').value),text:$('text').value});
    const rate=readingSpeed(tmp);$('rate').textContent=rate.toLocaleString(lang,{maximumFractionDigits:1});$('speed-dot').classList.toggle('warn',rate>CPS_LIMIT);$('cue-duration').textContent=((tmp.end-tmp.start)/1000).toLocaleString(lang,{maximumFractionDigits:3})+T(' с');
    const list=[];if(cues.some(x=>x.id!==id&&tmp.start<x.end&&x.start<tmp.end))list.push(T('Пересечение по времени'));if(rate>CPS_LIMIT)list.push(T('Быстрее ')+CPS_LIMIT+T(' зн/с'));$('issue').textContent=list.join(' · ');$('issue').hidden=!list.length;
  }catch(e){$('rate').textContent='—';$('cue-duration').textContent='—';$('issue').textContent=T(e.message);$('issue').hidden=false;}
}
function drawFields(){
  const c=selected();$('start').value=c?stamp(c.start):'';$('end').value=c?stamp(c.end):'';$('text').value=c?c.text:'';
  for(const key of ['start','end','text','apply','split','del'])$(key).disabled=!c;
  $('merge').disabled=!c||cues.indexOf(c)===cues.length-1;$('cue-index').textContent=c?'CUE '+pad(cues.indexOf(c)+1):'CUE —';
  $('issue').hidden=true;liveRate();
}
function renderAll(){
  analysis=warnings(cues);cursor=Math.min(cursor,duration());$('project-name').textContent=filename;$('undo').disabled=!history.length;$('redo').disabled=!redo.length;$('export').disabled=!cues.length;$('shift').disabled=!cues.length;$('add').disabled=cues.length>=MAX_CUES;
  const warn=analysis.count;$('summary').textContent=warn?T('Проверить реплики: ')+warn+T(' из ')+cues.length:T('Проверено ')+cues.length+T(' · пересечений и превышений скорости нет');document.querySelector('.statusdot').classList.toggle('warn',!!warn);
  drawRows();drawBlocks();drawFields();drawPlayback();
}
function changed(next,msg,select=id,at=cursor){pause();take();cues=ordered(next);id=select;cursor=at;renderAll();setCursor(cursor);toast(msg);}
on('edit','submit',e=>{e.preventDefault();if(!isDraft()){toast(T('Изменений нет.'));return;}applyDraft();});
for(const k of ['start','end','text'])on(k,'input',liveRate);
on('play','click',toggle);on('prev','click',()=>tickNav(-1));on('next','click',()=>tickNav(1));
on('seek','input',()=>{pause();setCursor($('seek').value);});
on('track','click',e=>{if(e.target.closest('button'))return;const rect=$('track').getBoundingClientRect();pause();setCursor((e.clientX-rect.left)/rect.width*duration());});
on('split','click',()=>guard(()=>{if(!applyDraft(true))return;const n=nextId;const out=splitCue(cues,id,cursor,n);nextId++;changed(out,T('Реплика разделена в позиции курсора.'),n,cursor);}));
on('merge','click',()=>guard(()=>{if(!applyDraft(true))return;changed(mergeNext(cues,id),T('Две реплики объединены.'));}));
on('add','click',()=>guard(()=>{if(!applyDraft(true))return;if(cues.length>=MAX_CUES)throw Error(T('Достигнут лимит реплик.'));const start=Math.min(cursor,MAX_TIME-2000), c=checked({id:nextId++,start,end:start+2000,text:T('Новая реплика')});changed([...cues,c],T('Реплика добавлена.'),c.id,start);$('text').focus();$('text').select();}));
on('del','click',()=>guard(()=>{const i=cues.findIndex(c=>c.id===id);if(i<0)return;const arr=cues.filter(c=>c.id!==id),sel=arr[Math.min(i,arr.length-1)];changed(arr,T('Реплика удалена. Можно отменить действие.'),sel?.id??null,cursor);}));
function travel(from,to,msg){if(!from.length)return;pause();to.push(snapshot());if(to.length>20)to.shift();const old=from.pop();({cues,id,cursor,filename}=old);nextId=Math.max(0,...cues.map(c=>c.id))+1;unsaved=true;renderAll();setCursor(cursor);toast(msg);}
on('undo','click',()=>travel(history,redo,T('Последнее действие отменено.')));
on('redo','click',()=>travel(redo,history,T('Изменение повторено.')));
on('shift','click',()=>{if(!applyDraft(true))return;const b=modal(T('Сдвиг всей дорожки'));const lbl=el('label','modal-field',T('Сдвиг в миллисекундах'));lbl.htmlFor='offset';const inp=el('input','form-control');inp.id='offset';inp.type='number';inp.step='1';inp.value='500';const err=el('div','modal-error');err.role='alert';
 const f=el('form');const apply=el('button','btn primary',T('Сдвинуть'));apply.type='submit';const acts=el('div','modal-actions');acts.append(baseButton(T('Отмена'),close),apply);
 f.append(lbl,inp,err,acts);f.addEventListener('submit',e=>{e.preventDefault();try{const n=inp.valueAsNumber;if(!n||!Number.isSafeInteger(n))throw Error(T('Введите ненулевое целое число.'));const arr=shiftAll(cues,n);close();changed(arr,T('Вся дорожка сдвинута на ')+n+T(' мс.'),id,Math.min(MAX_TIME,Math.max(0,cursor+n)));}catch(ex){err.textContent=T(ex.message);}});b.append(el('p','',T('Положительное число сдвигает все реплики позже, отрицательное — раньше. Дорожка не может начаться до нуля.')),f);inp.focus();inp.select();});

function openFilePicker(){
  if(!unsaved&&!isDraft()){$('subtitle-file').click();return;}
  const b=modal(T('Заменить дорожку?'));b.append(el('p','',T('Есть несохранённые изменения. Выбор нового файла заменит текущую дорожку. Исходный файл на устройстве не изменится.')));
  const actions=el('div','modal-actions');actions.append(baseButton(T('Отмена'),close),baseButton(T('Выбрать файл'),()=>{close();$('subtitle-file').click();},'btn primary'));b.append(actions);
}
on('import','click',openFilePicker);
on('subtitle-file','change',async()=>{const file=$('subtitle-file').files?.[0];$('subtitle-file').value='';if(!file)return;const token=++req;
 try{if(file.size>MAX_BYTES)throw Error(T('Файл субтитров должен быть не больше 1 МиБ.'));let source;try{source=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error(T('Сохраните файл в UTF-8 и повторите импорт.'));}
 const result=parseFile(source);if(token!==req)return;pause();take();cues=result.cues;id=cues[0].id;nextId=Math.max(...cues.map(c=>c.id))+1;cursor=cues[0].start;filename=safeName(file.name);$('find').value='';warningsOnly=false;unsaved=false;renderAll();setCursor(cursor);
 const note=(result.notes||result.identifiers)?T(' Примечания NOTE и идентификаторы WebVTT не входят в экспорт.'):'';toast(T('Импортировано реплик: ')+cues.length+'.'+note);
 }catch(e){if(token===req)explain(T('Файл не импортирован'),T(e.message)+T(' Текущая дорожка сохранена.'));}});
on('export','click',()=>{if(!applyDraft(true))return;const b=modal(T('Экспорт субтитров'));b.append(el('p','',T('Скачать текстовую дорожку в UTF‑8. Видео в файл не входит.')));
 const acts=el('div','modal-actions');for(const fmt of ['srt','vtt']){acts.append(baseButton(fmt==='srt'?T('Скачать .SRT'):T('Скачать .VTT'),()=>guard(()=>{
 const text=encodeFile(cues,fmt), url=URL.createObjectURL(new Blob([text],{type:fmt==='vtt'?'text/vtt;charset=utf-8':'application/x-subrip;charset=utf-8'}));const a=el('a');a.href=url;a.download=safeName(filename.replace(/\.(?:srt|vtt)$/iu,''))+'.'+fmt;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);unsaved=false;close();toast(T('Файл передан браузеру для скачивания.'));
 }),fmt==='srt'?'btn format-btn primary':'btn format-btn'));}b.append(acts);});
on('help','click',()=>{const b=modal(T('Как пользоваться монтажной'));b.append(el('p','',T('Откройте SRT или простой WebVTT в UTF‑8. Нажмите реплику, введите таймкоды и текст, затем «Применить изменения». Для разделения поставьте курсор внутри реплики с помощью ползунка.')));
 const table=el('table');for(const [key,fn] of [[T('Пробел'),T('Воспроизведение / пауза')],['← / →',T('Сдвиг курсора на 100 мс')],['Shift + ← / →',T('Сдвиг курсора на 1 с')],['Ctrl / ⌘ + Enter',T('Применить реплику')]]){const tr=el('tr'),td=el('td');td.append(el('kbd','',key));tr.append(td,el('td','',fn));table.append(tr);}b.append(table,el('p','muted',T('Скорость выше 18 знаков/с и наложения отмечаются, но не мешают экспорту. Автосохранения нет: экспортируйте перед закрытием. Видео остаётся на устройстве.')),baseButton(T('Понятно'),close,'btn primary'));
 const section=el('section','offline-help'),offline=baseButton(T('Сохранить приложение без сети'),()=>enableOffline(offline));offline.id='enable-offline';
 section.append(el('h3','',T('Доступ без сети')),el('p','muted',T('Сохраняются только файлы редактора. Ваши видео, тексты и правки в кэш не попадают.')),offline);b.append(section);
});
function unloadMedia(showToast=false){
  pause();const v=$('video');const old=loadedMedia;loadedMedia='';v.hidden=true;v.removeAttribute('src');if(old){v.load();URL.revokeObjectURL(old);}document.querySelector('.plate').hidden=false;$('detach').hidden=true;$('monitor-label').textContent=T('Иллюстрация · Night shift');renderAll();if(showToast)toast(T('Видео отключено.'));
}
on('attach','click',()=>$('media-file').click());on('detach','click',()=>unloadMedia(true));
on('media-file','change',()=>{const f=$('media-file').files?.[0];$('media-file').value='';if(!f)return;
 if(f.size>512*1024*1024){explain(T('Видео слишком большое'),T('Предел локального видео — 512 МиБ.'));return;}
 if(!/\.(?:mp4|m4v|webm|ogv|mov)$/i.test(f.name)){explain(T('Неизвестный контейнер'),T('Откройте MP4, M4V, WebM, OGV или MOV с поддерживаемым браузером кодеком.'));return;}
 if(!applyDraft(true))return;unloadMedia();const v=$('video');loadedMedia=URL.createObjectURL(f);v.src=loadedMedia;v.hidden=false;document.querySelector('.plate').hidden=true;$('detach').hidden=false;$('monitor-label').textContent=T('Локальное видео · ')+safeName(f.name);toast(T('Видео открывается на устройстве.'));
});
on('video','loadedmetadata',()=>{if(!loadedMedia)return;const d=$('video').duration;if(!Number.isFinite(d)||d*1000>MAX_TIME){unloadMedia();explain(T('Видео не подключено'),T('Нужен файл длительностью не больше 24 часов.'));return;}drawBlocks();setCursor(cursor);});
on('video','error',()=>{if(!loadedMedia)return;unloadMedia();explain(T('Не удалось открыть видео'),T('Этот браузер не воспроизводит выбранный контейнер или кодек. Дорожка субтитров не изменена.'));});
on('video','ended',()=>{if(loadedMedia){cursor=Math.round($('video').currentTime*1000);pause();drawPlayback();}});
async function enableOffline(b){
 if(!('serviceWorker' in navigator)||!window.isSecureContext){toast(T('Этот браузер не разрешает офлайн-доступ.'));return;}
 b.disabled=true;b.textContent=T('Сохранение файлов редактора…');
 try{
  const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./'});
  if(!reg.active){const worker=reg.installing||reg.waiting;if(!worker)throw Error('No worker');await new Promise((ok,no)=>{
    const done=()=>{if(worker.state==='activated'){clearTimeout(timeout);worker.removeEventListener('statechange',done);ok();}else if(worker.state==='redundant'){clearTimeout(timeout);worker.removeEventListener('statechange',done);no(Error('Installation failed'));}};
    const timeout=setTimeout(()=>{worker.removeEventListener('statechange',done);no(Error('Timeout'));},16000);
    worker.addEventListener('statechange',done);done();
  });}
  b.textContent=T('Приложение доступно без сети в этом браузере.');toast(b.textContent);
 }catch{b.disabled=false;b.textContent=T('Сохранить приложение без сети');toast(T('Не удалось сохранить приложение без сети. Проверьте соединение и настройки браузера.'));}
}
document.addEventListener('keydown',e=>{if($('dialog').open||e.isComposing)return;const field=e.target.closest('input,textarea,select,[contenteditable="true"]');
 if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();applyDraft();return;}if(field||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code==='Space'&&!e.target.closest('button,a')){e.preventDefault();toggle();}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();pause();setCursor(cursor+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?1000:100));}
});
window.addEventListener('beforeunload',e=>{if(unsaved||isDraft()){e.preventDefault();e.returnValue='';}});
function languageButton(){
 const other=lang==='ru'?'English interface':'Русский интерфейс';
 $('lang').textContent=lang==='ru'?'EN':'RU';$('lang').title=other;$('lang').setAttribute('aria-label',other);
}
on('lang','click',()=>{
 const draft=isDraft()?[$('start').value,$('end').value,$('text').value]:null;
 lang=lang==='ru'?'en':'ru';localizeStatic(document,lang);languageButton();
 const url=new URL(location.href);if(lang==='en')url.searchParams.set('lang','en');else url.searchParams.delete('lang');
 try{window.history.replaceState(null,'',url);}catch{}
 renderAll();drawPlayIcon();if(draft){[$('start').value,$('end').value,$('text').value]=draft;liveRate();}
 if(!loadedMedia)$('monitor-label').textContent=T('Иллюстрация · Night shift');
});
languageButton();renderAll();drawPlayIcon();
