import {SCHEMA,LIMITS,TYPES,THEMES,project,field,sample,defaultField,insertField,duplicateField,updateField,moveField,typeName,importProject,exportProject,localError} from './core.mjs';
import {formMarkup,standaloneHTML,wireForm,COPY,FORM_CSS} from './render.mjs';
import {tr,localize} from './i18n.mjs';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const d=document.createElement(tag);if(cls)d.className=cls;if(txt!==undefined)d.textContent=txt;return d;};
const icon=name=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),u=document.createElementNS(s.namespaceURI,'use');s.setAttribute('class','ic');s.setAttribute('aria-hidden','true');u.setAttribute('href','./assets/icons.svg#'+name);s.append(u);return s;};
const params=new URL(location.href).searchParams;
let lang=params.get('lang')==='en'?'en':params.get('lang')==='ru'?'ru':(navigator.language.toLowerCase().startsWith('ru')?'ru':'en');
const t=k=>tr(k,lang);
const pad=n=>String(n).padStart(2,'0');
let p=sample(lang), selected=p.fields[0]?.id??null, mode='field', fileName='project-brief.json', history=[], future=[], dirty=false, draft=null, invalid=false, dragId=null, importJob=0, toastTimer, dialogReturn=null, small=false;
const previewCss=el('style');previewCss.textContent=FORM_CSS;document.head.append(previewCss);
const on=(id,event,fn)=>$(id).addEventListener(event,fn);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function notify(msg){$('toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').textContent='';},4400);}
const say=k=>notify(t(k));
function guard(fn){try{return fn();}catch(e){notify(localError(e,lang));return false;}}
function baseButton(text,fn,cls='btn'){const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;}
function modal(title){dialogReturn=document.activeElement;$('dialog-title').textContent=title;$('dialog-body').replaceChildren();if(!$('dialog').open)$('dialog').showModal();return $('dialog-body');}
function close(){if($('dialog').open)$('dialog').close();}
on('close','click',close);on('dialog','close',()=>{if(dialogReturn?.isConnected)dialogReturn.focus();});
function explain(title,reason){const b=modal(title);b.append(el('p','',reason),baseButton(t('ok'),close,'btn primary'));}
const selectedField=()=>p.fields.find(f=>f.id===selected);
const effective=()=>draft??p;
const snapshot=()=>({p,selected,mode,fileName});
function take(){history.push(snapshot());if(history.length>25)history.shift();future=[];dirty=true;}
function syncButtons(){
 const i=p.fields.findIndex(f=>f.id===selected), n=p.fields.length;
 $('up').disabled=i<=0;$('down').disabled=i<0||i===n-1;$('duplicate').disabled=i<0||n>=LIMITS.fields;$('remove').disabled=i<0;
 $('undo').disabled=!history.length&&!draft&&!invalid;$('redo').disabled=!future.length||invalid||!!draft;
 $('apply').disabled=!draft||invalid;$('discard').hidden=!draft&&!invalid;
 $('save-status').textContent=t(draft||invalid?'pending':dirty?'changed':'ready');
 $('field-count').textContent=pad(n);$('tree-count').textContent=pad(n)+(lang==='ru'?' ПОЛЕЙ':' ITEMS');$('bottom-stats').textContent=pad(n)+(lang==='ru'?' ПОЛЕЙ / ':' FIELDS / ')+pad(p.fields.filter(f=>f.required).length)+(lang==='ru'?' ОБЯЗ.':' REQUIRED');
 for(const b of $('library').querySelectorAll('button'))b.disabled=n>=LIMITS.fields;
}
function resetDraft(){draft=null;invalid=false;$('inspector-error').hidden=true;$('inspector-error').textContent='';}
function ensureCommit(){
 if(invalid){say('draftError');return false;}
 if(draft&&!equal(draft,p)){take();p=draft;resetDraft();}
 return true;
}
function changed(next,msg,selection=selected,newMode=mode){exportProject(next);take();p=next;selected=selection;mode=newMode;resetDraft();renderAll();if(msg)say(msg);}
function focusInspector(){
 if(matchMedia('(max-width:620px)').matches) $('inspector-panel').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
}
function selectField(id,scroll=false){
 if(!ensureCommit())return;
 if(!p.fields.some(f=>f.id===id))return;
 selected=id;mode='field';resetDraft();renderAll();if(scroll)focusInspector();
}
function renderLibrary(){
 const frag=document.createDocumentFragment();
 for(const type of TYPES){
  const b=baseButton('',()=>guard(()=>{if(!ensureCommit())return;const f=defaultField(p,type);changed(insertField(p,f),'added',f.id,'field');focusInspector();}),'library-btn');
  b.dataset.type=type;b.setAttribute('aria-label',(lang==='ru'?'Добавить: ':'Add: ')+typeName(type,lang));b.append(icon(type),el('span','',typeName(type,lang)));frag.append(b);
 }
 $('library').replaceChildren(frag);
}
function drawTree(){
 const oldFocus=document.activeElement?.dataset?.field, scroll=$('field-list').scrollTop;
 const frag=document.createDocumentFragment(), current=effective();
 current.fields.forEach((f,i)=>{
 const b=baseButton('',()=>selectField(f.id,true),'tree-row');b.dataset.field=f.id;b.draggable=true;b.setAttribute('aria-pressed',String(f.id===selected));
 const mini=el('span','tree-icon');mini.append(icon(f.type));
 const labels=el('span','tree-labels'), label=el('span','tree-label',f.label), type=el('span','tree-type',pad(i+1)+' · '+typeName(f.type,lang));if(f.required)label.append(el('span','required-mark','*'));
 labels.append(label,type);const grip=icon('grip');grip.setAttribute('class','ic grip');b.append(mini,labels,grip);
 b.addEventListener('dragstart',e=>{dragId=f.id;e.dataTransfer.setData('text/plain',f.id);e.dataTransfer.effectAllowed='move';});
 b.addEventListener('dragend',()=>{dragId=null;for(const x of $('field-list').querySelectorAll('.drop'))x.classList.remove('drop');});
 b.addEventListener('dragover',e=>{if(dragId&&dragId!==f.id){e.preventDefault();e.dataTransfer.dropEffect='move';b.classList.add('drop');}});
 b.addEventListener('dragleave',()=>b.classList.remove('drop'));
 b.addEventListener('drop',e=>{e.preventDefault();b.classList.remove('drop');const dragged=dragId;dragId=null;if(!dragged||dragged===f.id||!ensureCommit())return;const from=p.fields.findIndex(x=>x.id===dragged),to=p.fields.findIndex(x=>x.id===f.id);if(from>=0&&to>=0)changed(moveField(p,from,to),'moved',dragged,'field');});
 const item=el('div','tree-item');item.setAttribute('role','listitem');item.append(b);frag.append(item);
 });
 if(!current.fields.length)frag.append(el('p','empty',t('empty')));
 $('field-list').replaceChildren(frag);$('field-list').scrollTop=scroll;if(oldFocus){for(const b of $('field-list').querySelectorAll('button'))if(b.dataset.field===oldFocus)b.focus({preventScroll:true});}
}
function drawPreview(){
 // formMarkup escapes every user string and validates the whole project. No user markup/scripts.
 const current=effective(), root=$('preview');root.innerHTML=formMarkup(current,{editor:true});
 wireForm(root.querySelector('[data-ff-root]'),COPY[current.language]);
 for(const node of root.querySelectorAll('[data-ff-field]'))node.classList.toggle('selected',node.dataset.ffField===selected&&mode==='field');
 $('paper-width').textContent=small?(lang==='ru'?'360 · ТЕЛЕФОН':'360 · PHONE'):(lang==='ru'?'АВТО · ШИРОКИЙ':'AUTO · WIDE');$('form-size').textContent=current.fields.length+' '+(lang==='ru'?'полей':'fields')+' · '+t(current.theme).toUpperCase();
}
function inputProperty(id,label,value='',attrs={},kind='input'){
 const wrap=el('div','property'), lab=el('label','',t(label)), input=el(kind);lab.htmlFor=id;input.id=id;
 for(const [k,v] of Object.entries(attrs))input.setAttribute(k,String(v));input.value=value===undefined?'':String(value);
 wrap.append(lab,input);return wrap;
}
function selectProperty(id,label,opts,value){
 const wrap=el('div','property'),lab=el('label','',t(label)),s=el('select');lab.htmlFor=id;s.id=id;
 for(const [v,txt] of opts){const op=el('option','',txt);op.value=v;s.append(op);}s.value=value;wrap.append(lab,s);return wrap;
}
function pair(...nodes){const row=el('div','property-row');row.append(...nodes);return row;}
const hasPlaceholder=f=>['text','email','tel','textarea','number'].includes(f.type);
const hasLength=f=>['text','email','tel','textarea'].includes(f.type);
const isChoice=f=>['select','radio'].includes(f.type);
function drawInspector(){
 $('field-tab').setAttribute('aria-selected',String(mode==='field'));$('field-tab').tabIndex=mode==='field'?0:-1;
 $('form-tab').setAttribute('aria-selected',String(mode==='form'));$('form-tab').tabIndex=mode==='form'?0:-1;
 const body=$('inspector-body');body.setAttribute('aria-labelledby',mode==='field'?'field-tab':'form-tab');body.replaceChildren();
 if(mode==='form'){
  body.append(inputProperty('prop-title','formTitle',p.title,{type:'text',maxlength:LIMITS.label}),inputProperty('prop-description','description',p.description,{maxlength:LIMITS.longText,rows:4},'textarea'),
  selectProperty('prop-language','formLanguage',[['ru','Русский'],['en','English']],p.language),el('p','detail-note',t('languageNote')),el('p','section-label',t('theme')));
  const themes=el('div','theme-choice');
  for(const name of THEMES){const box=el('div'),r=el('input');r.type='radio';r.name='project-theme';r.id='theme-'+name;r.value=name;r.checked=name===p.theme;const lab=el('label');lab.htmlFor=r.id;lab.append(el('span','swatch '+name),el('span','',t(name)));box.append(r,lab);themes.append(box);}body.append(themes);
 }else{
  const f=selectedField();if(!f){body.append(el('p','empty',t('noneSelected')));return;}
  const heading=el('div','inspector-type');heading.append(icon(f.type),el('span','',typeName(f.type,lang)),el('span','id',f.id.toUpperCase()));body.append(heading);
  body.append(inputProperty('prop-label','label',f.label,{type:'text',maxlength:LIMITS.label}),inputProperty('prop-help','hint',f.help,{rows:2,maxlength:LIMITS.help},'textarea'));
  if(hasPlaceholder(f))body.append(inputProperty('prop-placeholder','placeholder',f.placeholder,{type:'text',maxlength:LIMITS.placeholder}));
  body.append(selectProperty('prop-width','width',[['full',t('full')],['half',t('half')]],f.width));
  const req=el('div','property-check'),check=el('input');check.type='checkbox';check.id='prop-required';check.checked=f.required;const lab=el('label','',t('required'));lab.htmlFor=check.id;req.append(check,lab);body.append(req);
  if(hasLength(f)){
   body.append(el('p','section-label',t('validation')),pair(inputProperty('prop-minLength','minLength',f.minLength,{type:'number',min:0,max:LIMITS.length,step:1,placeholder:t('noLimit')}),inputProperty('prop-maxLength','maxLength',f.maxLength,{type:'number',min:0,max:LIMITS.length,step:1,placeholder:t('noLimit')})));
  }else if(['number','date'].includes(f.type)){
    body.append(el('p','section-label',t('validation')),pair(inputProperty('prop-min','minValue',f.min,{type:f.type,step:'any'}),inputProperty('prop-max','maxValue',f.max,{type:f.type,step:'any'})));
    if(f.type==='number')body.append(inputProperty('prop-step','step',f.step==='any'?'':f.step,{type:'number',step:'any',placeholder:t('any')}));
    body.append(el('p','detail-note',t('dateNote')));
  }else if(isChoice(f)){
   body.append(el('p','section-label',t('validation')),inputProperty('prop-options','options',f.options.join('\n'),{rows:4,maxlength:LIMITS.options*(LIMITS.label+1)},'textarea'),el('p','detail-note',t('optionsHelp')));
  }
 }
}
function readOptional(id,kind){
 const e=$(id);if(!e)return undefined;
 if(e.validity?.badInput)throw new Error('Number bound is invalid.');
 if(!e.value)return undefined;return kind==='number'?e.valueAsNumber:e.value;
}
function readDraft(){
 if(mode==='form'){
  return project({...p,title:$('prop-title').value,description:$('prop-description').value,language:$('prop-language').value,theme:document.querySelector('[name="project-theme"]:checked')?.value||p.theme});
 }
 const f=selectedField();if(!f)return p;
 const obj={id:f.id,type:f.type,label:$('prop-label').value,help:$('prop-help').value,required:$('prop-required').checked,width:$('prop-width').value};
 if(hasPlaceholder(f))obj.placeholder=$('prop-placeholder').value;
 if(hasLength(f)){obj.minLength=readOptional('prop-minLength','number');obj.maxLength=readOptional('prop-maxLength','number');}
 if(['number','date'].includes(f.type)){obj.min=readOptional('prop-min',f.type);obj.max=readOptional('prop-max',f.type);if(f.type==='number')obj.step=readOptional('prop-step','number')??'any';}
 if(isChoice(f))obj.options=$('prop-options').value.trim().split('\n').map(s=>s.trim());
 return updateField(p,f.id,field(obj));
}
function updateDraft(){
 try{
  const next=readDraft();exportProject(next); // keep canonical JSON within the size cap
  invalid=false;draft=equal(next,p)?null:next;$('inspector-error').hidden=true;$('inspector-error').textContent='';drawPreview();drawTree();syncButtons();
 }catch(e){invalid=true;draft=null;$('inspector-error').hidden=false;$('inspector-error').textContent=localError(e,lang);drawPreview();drawTree();syncButtons();}
}
$('inspector-body').addEventListener('input',updateDraft);
$('inspector-body').addEventListener('change',updateDraft);
on('apply','click',()=>{if(!draft){if(invalid)say('draftError');else say('noChange');return;}if(ensureCommit()){renderAll();say('applied');}});
on('discard','click',()=>{resetDraft();renderAll();});
function switchMode(m){if(!ensureCommit())return;mode=m;resetDraft();renderAll();}
on('field-tab','click',()=>switchMode('field'));on('form-tab','click',()=>switchMode('form'));
for(const k of ['field-tab','form-tab'])on(k,'keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();switchMode(mode==='field'?'form':'field');$(mode+'-tab').focus();}});
function revealSelected(){
 const list=$('field-list'),node=Array.from(list.querySelectorAll('.tree-row')).find(x=>x.dataset.field===selected);
 if(!node)return;const a=list.getBoundingClientRect(),b=node.getBoundingClientRect();
 if(b.top<a.top)list.scrollTop-=a.top-b.top;
 else if(b.bottom>a.bottom)list.scrollTop+=b.bottom-a.bottom;
}
function renderAll(){drawTree();revealSelected();drawPreview();drawInspector();$('project-name').textContent=fileName;syncButtons();}
function travel(from,to,msg){if(invalid||draft){resetDraft();renderAll();return;}if(!from.length)return;to.push(snapshot());if(to.length>25)to.shift();const old=from.pop();({p,selected,mode,fileName}=old);dirty=true;resetDraft();renderAll();say(msg);}
on('undo','click',()=>travel(history,future,'undone'));on('redo','click',()=>travel(future,history,'redone'));
for(const [id,diff] of [['up',-1],['down',1]])on(id,'click',()=>{if(!ensureCommit())return;const i=p.fields.findIndex(f=>f.id===selected), next=moveField(p,i,i+diff);if(next!==p)changed(next,'moved');});
on('duplicate','click',()=>guard(()=>{if(!ensureCommit())return;const i=p.fields.findIndex(f=>f.id===selected), next=duplicateField(p,selected);changed(next,'copied',next.fields[i+1].id,'field');}));
on('remove','click',()=>{if(!ensureCommit())return;const i=p.fields.findIndex(f=>f.id===selected);if(i<0)return;const next=project({...p,fields:p.fields.filter(f=>f.id!==selected)});changed(next,'deleted',next.fields[Math.min(i,next.fields.length-1)]?.id??null,'field');});
on('new','click',()=>{if(!ensureCommit())return;const b=modal(t('newTitle'));b.append(el('p','',t('newDetails')));
 const acts=el('div','modal-actions');acts.append(baseButton(t('cancel'),close),baseButton(t('emptyProject'),()=>{close();const n=project({schema:SCHEMA,title:t('newDraft'),description:'',language:lang,theme:'paper',fields:[]});take();p=n;selected=null;mode='form';fileName=t('newFile');resetDraft();renderAll();},'btn'),baseButton(t('demo'),()=>{close();take();p=sample(lang);selected=p.fields[0]?.id??null;mode='field';fileName='project-brief.json';resetDraft();renderAll();},'btn primary'));b.append(acts);
});
function cleanName(s){return String(s).replace(/[\x00-\x1f\x7f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/gu,'_').slice(0,100)||'formforge.json';}
function openPicker(){if(!dirty&&!draft&&!invalid){$('project-file').click();return;}
 const b=modal(t('importTitle'));b.append(el('p','',t('importDetails')));const actions=el('div','modal-actions');actions.append(baseButton(t('cancel'),close),baseButton(t('choose'),()=>{close();$('project-file').click();},'btn primary'));b.append(actions);}
on('import','click',openPicker);
on('project-file','change',async()=>{const f=$('project-file').files?.[0];$('project-file').value='';if(!f)return;const job=++importJob;
 try{if(f.size>LIMITS.bytes)throw new Error('Project file must not exceed 256 KiB.');
 let s;try{s=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());}catch{throw new Error('Invalid JSON file.');}
 if(job!==importJob)return;const next=importProject(s);exportProject(next);take();p=next;selected=p.fields[0]?.id??null;mode=p.fields.length?'field':'form';fileName=cleanName(f.name);resetDraft();dirty=false;renderAll();say('imported');
 }catch(e){if(job===importJob)explain(t('importFailed'),localError(e,lang)+' '+t('unchanged'));}
});
function download(text,ext,mime){const url=URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));const a=el('a');a.href=url;a.download=cleanName(fileName.replace(/\.(?:json|html)$/iu,''))+'.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);}
on('export','click',()=>{const hadDraft=!!draft;if(!ensureCommit())return;if(hadDraft)renderAll();else syncButtons();const b=modal(t('exportTitle'));b.append(el('p','',t('exportDetails')));
 for(const [name,desc,ext,fn,mime] of [['jsonTitle','jsonDesc','json',exportProject,'application/json'],['htmlTitle','htmlDesc','html',standaloneHTML,'text/html']]){
 const card=baseButton('',()=>guard(()=>{download(fn(p),ext,mime);if(ext==='json')dirty=false;close();syncButtons();say('saved');}),'export-card');card.id='download-'+ext;card.append(el('b','',t(name)),el('small','',t(desc)));b.append(card);}
 b.append(el('p','modal-foot',t('privacyTag')));
});
on('help','click',()=>{const b=modal(t('guideTitle'));for(const key of ['guide1','guide2','guide3','guide4'])b.append(el('p','',t(key)));b.append(baseButton(t('ok'),close,'btn primary'));});
function device(m){small=m;$('wide').setAttribute('aria-pressed',String(!small));$('phone').setAttribute('aria-pressed',String(small));document.querySelector('.mat-inner').classList.toggle('phone',small);$('paper-width').textContent=small?(lang==='ru'?'360 · ТЕЛЕФОН':'360 · PHONE'):(lang==='ru'?'АВТО · ШИРОКИЙ':'AUTO · WIDE');}
on('wide','click',()=>device(false));on('phone','click',()=>device(true));
function languageButton(){const other=lang==='ru'?'English interface':'Русский интерфейс';$('lang').textContent=lang==='ru'?'EN':'RU';$('lang').title=other;$('lang').setAttribute('aria-label',other);}
on('lang','click',()=>{if(!ensureCommit())return;lang=lang==='ru'?'en':'ru';const u=new URL(location.href);u.searchParams.set('lang',lang);try{window.history.replaceState(null,'',u);}catch{}localize(document,lang);languageButton();renderLibrary();renderAll();});
$('mobile-nav').addEventListener('click',e=>{const target=e.target.closest('[data-jump]');if(!target)return;const panel=$(target.dataset.jump);if(panel)panel.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});});
window.addEventListener('beforeunload',e=>{if(dirty||draft||invalid){e.preventDefault();e.returnValue='';}});
document.addEventListener('keydown',e=>{if($('dialog').open||e.isComposing)return;if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();if(!invalid&&draft&&ensureCommit()){renderAll();say('applied');}}});
localize(document,lang);languageButton();renderLibrary();renderAll();device(false);
