import { canonicalTags, FORMAT, LIMIT, makeNote, matchingNotes, mergeVaults, normalizeVault, parseMarkdown, parseVault, serializeVault, STORAGE_KEY, tagCounts, VaultError } from './core.js';
import { seed } from './demo.js';
import { issue, tr } from './i18n.js';

const $ = id => document.getElementById(id);
const set = (id,text) => { $(id).textContent = text; };
const el = (tag, cls, text) => {
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
};
const button = (text,cls,callback) => {
  const b=el('button',cls,text);b.type='button';b.addEventListener('click',callback);return b;
};
const shrink = (value,length) => value.length > length ? value.slice(0,length-1)+'…' : value;
const compact = value => value.replace(/\s+/g,' ').trim();
const encoder = new TextEncoder();
const state = {
  lang: navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en',
  vault: null, selected: '', tag: '', query: '', ordering: 'updated',
  view: matchMedia('(max-width:570px)').matches ? 'preview' : 'split',
  savedRaw: null, writeMode: 'ready', dirty: false, initialDemo: false,
};
let paintTimer, saveTimer, toastTimer;
const t = key => tr(key,state.lang);
const formatters=new Map();
function fmt() {
  if(!formatters.has(state.lang))formatters.set(state.lang,{number:new Intl.NumberFormat(state.lang),full:new Intl.DateTimeFormat(state.lang,{month:'short',day:'numeric',year:'numeric'}),short:new Intl.DateTimeFormat(state.lang,{month:'short',day:'numeric'})});
  return formatters.get(state.lang);
}
const count = n => fmt().number.format(n);
function noteCount(n) {
  if (state.lang!=='ru')return count(n)+' '+(n===1?'note':'notes');
  const mod=n%10,hundreds=n%100,k=hundreds>=11&&hundreds<=14?2:mod===1?0:mod>=2&&mod<=4?1:2;
  return count(n)+' '+['заметка','заметки','заметок'][k];
}
const pick = () => state.vault.notes.find(n=>n.id===state.selected);
const noteTitle = n => n.title.trim() || t('Untitled note');
const date = value => fmt().full.format(new Date(value));
const shortDate = value => fmt().short.format(new Date(value));
const canWrite = () => state.writeMode==='ready';
function status(message) {
  set('announce',message);set('toast',message);$('toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true;},2800);
}
function showSaveState() {
  const warn = !canWrite();
  $('storage-stamp').classList.toggle('warn',warn);
  const label = warn ? 'Memory only' : state.dirty ? 'Saving…' : state.initialDemo ? 'Demo notebook' : 'Saved in this browser';
  const desc = warn ? 'Export before closing' : state.dirty ? 'Changes are being saved' : state.initialDemo ? 'Sample notes, saved on edit' : 'Keep occasional backups';
  set('save-state',t(label));set('save-detail',t(desc));
  const warning = $('storage-warning');
  warning.hidden = !warn;
  const messages = {
    failed:'Local storage is unavailable or full. Your edits are still in memory. Export a backup before closing.',
    unreadable:'The saved notebook could not be read. It was not overwritten. Use Backups to download a copy or explicitly replace it.',
    conflict:'Another tab changed the saved notebook. To avoid overwriting it, local saving is paused. Export your current notes or reload.',
  };
  if(warn) warning.textContent=t(messages[state.writeMode]);
}
function wakeStorage() {
  try {
    const savedLang=localStorage.getItem('noteweave-language');
    if(savedLang==='ru'||savedLang==='en')state.lang=savedLang;
  } catch { state.writeMode='failed'; }
  if(canWrite()) {
    try {
      state.savedRaw=localStorage.getItem(STORAGE_KEY);
      if(state.savedRaw!==null) {
        try {state.vault=parseVault(state.savedRaw);}
        catch {state.writeMode='unreadable';}
      }
    } catch {state.writeMode='failed';}
  }
  if(!state.vault) {
    state.vault=normalizeVault(seed(state.lang));
    state.initialDemo=true;
  }
}
function persist() {
  clearTimeout(saveTimer);saveTimer=undefined;
  if(!state.dirty||!canWrite())return;
  try {
    const latest=localStorage.getItem(STORAGE_KEY);
    if(latest!==state.savedRaw){state.writeMode='conflict';showSaveState();return;}
    const raw=serializeVault(state.vault);
    localStorage.setItem(STORAGE_KEY,raw);
    state.savedRaw=raw;state.dirty=false;state.initialDemo=false;
  } catch {state.writeMode='failed';}
  showSaveState();
}
function changed(vault) {
  state.vault=normalizeVault(vault);
  state.dirty=true;state.initialDemo=false;
  clearTimeout(saveTimer);
  if(canWrite())saveTimer=setTimeout(persist,180);
  showSaveState();
}
function newId(used) {
  let id;
  do {
    const random=globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2);
    id='n-'+Date.now().toString(36)+'-'+random;
  }while(used.has(id));
  return id;
}
function clearError() {
  $('edit-error').hidden=true;set('edit-error','');
  for(const id of ['title','tags','markdown'])$(id).setAttribute('aria-invalid','false');
}
function editError(error,field) {
  const node=$('edit-error');node.hidden=false;node.textContent=issue(error,state.lang);
  $(field).setAttribute('aria-invalid','true');
}
function localize() {
  document.documentElement.lang=state.lang;
  document.title=state.lang==='ru'?'NoteWeave · Локальный Markdown-блокнот':'NoteWeave · Local Markdown notebook';
  document.querySelectorAll('[data-msg]').forEach(n=>{n.textContent=t(n.dataset.msg);});
  document.querySelectorAll('[data-label]').forEach(n=>n.setAttribute('aria-label',t(n.dataset.label)));
  set('lang',state.lang==='ru'?'EN':'RU');
  $('lang').setAttribute('aria-label',state.lang==='ru'?'Switch to English':'Переключить на русский');
  $('vault').setAttribute('aria-label',t('Backups'));
  $('new-note').setAttribute('aria-label',t('New note'));
  $('query').placeholder=t('Search title, text, tags...');
  $('query').setAttribute('aria-label',t('Search notes'));
  $('delete-note').setAttribute('aria-label',t('Delete note'));$('delete-note').title=t('Delete note');
  $('dialog-close').setAttribute('aria-label',t('Close dialog'));
  showSaveState();paintLibrary();paintSelected();paintView();
}
function paintLibrary(focus) {
  const notes=state.vault.notes;
  set('note-count',noteCount(notes.length));
  const tags=tagCounts(notes);
  if(state.tag&&!tags.some(tag=>tag.key===state.tag))state.tag='';
  const tagList=$('tag-list');
  tagList.replaceChildren();
  if(!tags.length)tagList.append(el('span','empty',t('No tags yet')));
  for(const tag of tags) {
    const control=button('', 'tag-chip',()=>{
      state.tag=state.tag===tag.key?'':tag.key;
      paintLibrary({kind:'tag',id:tag.key});
    });
    control.dataset.tag=tag.key;
    control.setAttribute('aria-pressed',String(state.tag===tag.key));
    control.title=tag.label;
    control.append(el('span','',tag.label),el('b','',count(tag.count)));
    tagList.append(control);
  }
  $('tag-clear').hidden=!state.tag;
  const filtered=matchingNotes(notes,{query:state.query,tag:state.tag,ordering:state.ordering});
  set('results',count(filtered.length)+' / '+count(notes.length));
  const list=$('note-list');list.replaceChildren();
  for(const note of filtered) {
    const li=el('li');
    const control=button('', 'note-control',()=>select(note.id,true));
    control.dataset.note=note.id;
    if(note.id===state.selected)control.setAttribute('aria-current','true');
    control.title=noteTitle(note);
    const excerpt=compact(note.markdown).replace(/^#+\s*/,'');
    control.append(el('strong','',noteTitle(note)),el('small','',shrink(excerpt,100)||t('No content yet.')));
    const meta=el('span','note-meta');meta.append(el('span','',note.tags.map(x=>'#'+x).join(' ')),el('span','',shortDate(note.updated)));
    control.append(meta);li.append(control);list.append(li);
  }
  $('no-notes').hidden=Boolean(filtered.length);
  if(focus) {
    const all=document.querySelectorAll(focus.kind==='tag'?'[data-tag]':'[data-note]');
    [...all].find(n=>n.dataset[focus.kind]===focus.id)?.focus({preventScroll:true});
  }
}
function paintSelected() {
  clearTimeout(paintTimer);
  const note=pick();
  $('notebook').hidden=!note;$('empty-note').hidden=Boolean(note);
  $('download-note').disabled=!note;$('delete-note').disabled=!note;
  clearError();
  if(!note){set('updated','');$('preview').replaceChildren();return;}
  $('title').value=note.title;
  $('tags').value=note.tags.join(', ');
  $('markdown').value=note.markdown;
  paintMetadata();previewDocument();
}
function paintMetadata() {
  const n=pick();if(!n)return;
  set('updated',t('Updated')+' · '+date(n.updated));
  set('size-note',count(n.markdown.length)+' '+t('chars'));
}
function paintView() {
  $('writing-area').dataset.view=state.view;
  $('editor-pane').hidden=state.view==='preview';$('preview-pane').hidden=state.view==='edit';
  for(const view of ['edit','split','preview'])$('view-'+view).setAttribute('aria-pressed',String(state.view===view));
  if(state.view!=='edit')previewDocument();
}
function select(id,focus=false) {
  if(!state.vault.notes.some(n=>n.id===id))return;
  state.selected=id;persist();
  const mobile=matchMedia('(max-width:790px)').matches;
  if(mobile)$('library-details').open=false;
  paintLibrary(focus&&!mobile?{kind:'note',id}:undefined);paintSelected();
  if(focus&&mobile)$('selected-heading').focus();
}
function commitField(id,key,value) {
  const note=pick();if(!note)return;
  try {
    if(key==='tags')value=canonicalTags(value.split(','));
    if(JSON.stringify(note[key])===JSON.stringify(value)){clearError();return;}
    const edited={...note,[key]:value,updated:Math.max(note.updated,Date.now())};
    changed({format:FORMAT,notes:state.vault.notes.map(n=>n.id===edited.id?edited:n)});
    clearError();paintMetadata();paintLibrary();
    if(key==='markdown'){
      clearTimeout(paintTimer);paintTimer=setTimeout(previewDocument,90);
    }
  } catch(error) {
    // Restore the last accepted field. The remainder of the notebook is untouched.
    $(id).value=key==='tags'?note.tags.join(', '):note[key];
    editError(error,id);
  }
}
function resetFilters() {
  state.tag='';state.query='';$('query').value='';
}
function createNote() {
  try {
    const note=makeNote(newId(new Set(state.vault.notes.map(n=>n.id))));
    changed({format:FORMAT,notes:[note,...state.vault.notes]});
    resetFilters();state.selected=note.id;state.view=matchMedia('(max-width:570px)').matches?'edit':'split';
    if(matchMedia('(max-width:790px)').matches)$('library-details').open=false;
    paintLibrary();paintSelected();paintView();$('title').focus();status(t('Note created.'));
  } catch(error){status(issue(error,state.lang));}
}
function previewTokens(node,tokens) {
  for(const token of tokens) {
    if(token.kind==='text')node.append(document.createTextNode(token.text));
    else if(token.kind==='link') {
      const a=el('a','',token.text);
      a.href=token.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.title=token.url;
      node.append(a);
    } else {
      const type={strong:'strong',em:'em',code:'code'}[token.kind];
      if(type)node.append(el(type,'',token.text));
    }
  }
}
function previewDocument() {
  const out=$('preview'),note=pick();out.replaceChildren();
  $('preview-limit').hidden=true;
  if(!note)return;
  if(!note.markdown.trim()){out.append(el('p','empty',t('No content yet.')));return;}
  const parsed=parseMarkdown(note.markdown);
  $('preview-limit').hidden=!parsed.shortened;
  const frag=document.createDocumentFragment();
  for(const part of parsed.blocks) {
    if(part.kind==='heading') {
      const h=el('h'+part.level);previewTokens(h,part.tokens);frag.append(h);
    } else if(part.kind==='paragraph') {
      const p=el('p');previewTokens(p,part.tokens);frag.append(p);
    } else if(part.kind==='quote') {
      const quote=el('blockquote'),p=el('p');previewTokens(p,part.tokens);quote.append(p);frag.append(quote);
    } else if(part.kind==='rule')frag.append(el('hr'));
    else if(part.kind==='codeblock') {
      const shell=el('div','code-wrap');
      if(part.language)shell.append(el('span','code-language',part.language));
      const pre=el('pre');pre.tabIndex=0;pre.append(el('code','',part.text));shell.append(pre);frag.append(shell);
    } else if(part.kind==='list') {
      const list=el(part.ordered?'ol':'ul');
      if(part.ordered)list.start=part.start;
      for(const item of part.items) {
        const li=el('li',item.done===null?'':item.done?'task done':'task');
        if(item.done!==null) {
          const marker=el('span','task-marker',item.done?'☑':'☐');
          marker.setAttribute('aria-label',t(item.done?'Completed task':'Incomplete task'));
          const words=el('span');li.append(marker,words);previewTokens(words,item.tokens);
        } else previewTokens(li,item.tokens);
        list.append(li);
      }
      frag.append(list);
    }
  }
  out.append(frag);
}
function download(name,text,mime) {
  const blob=new Blob([text],{type:mime}),url=URL.createObjectURL(blob),a=el('a');
  a.download=name;a.href=url;document.body.append(a);a.click();a.remove();
  // Keep the URL alive briefly for browsers with an asynchronous download UI.
  setTimeout(()=>URL.revokeObjectURL(url),30_000);
  status(t('Download started.'));
}
function safeFileName(name) {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'_').replace(/\.md$/i,'').trim().slice(0,80)||'note';
}
function exportNote() {
  const note=pick();if(!note)return;
  download(safeFileName(noteTitle(note))+'.md',note.markdown,'text/markdown;charset=utf-8');
}
function exportVault() {
  try{download('noteweave-backup.json',serializeVault(state.vault),'application/json;charset=utf-8');}
  catch(error){status(issue(error,state.lang));}
}
const modal=$('dialog'),dialog=$('dialog-content');
function showDialog(title) {
  set('dialog-title',t(title));dialog.replaceChildren();
  if(!modal.open)modal.showModal();
}
function removeNote() {
  const selected=pick();if(!selected)return;
  showDialog('Delete note?');
  dialog.append(el('strong','',noteTitle(selected)),el('p','',t('This removes the note from your local notebook. A previous backup can still restore it.')));
  const row=el('div','dialog-row');
  row.append(button(t('Cancel'),'button secondary',()=>modal.close()),button(t('Delete'),'button secondary danger',()=>{
    try {
      changed({format:FORMAT,notes:state.vault.notes.filter(n=>n.id!==selected.id)});
      state.selected=matchingNotes(state.vault.notes,{ordering:state.ordering})[0]?.id??'';
      modal.close();paintLibrary();paintSelected();persist();status(t('Note deleted.'));
    } catch(error){status(issue(error,state.lang));}
  }));
  dialog.append(row);
}
function applyImport(vault,merged) {
  try {
    changed(vault);
    state.selected=matchingNotes(state.vault.notes)[0]?.id??'';
    resetFilters();modal.close();paintLibrary();paintSelected();persist();
    status(t(merged?'Merged without overwriting existing notes.':'Vault imported.'));
  }catch(error){status(issue(error,state.lang));}
}
function replaceDialog(incoming) {
  showDialog('Replace your entire notebook?');
  dialog.append(el('p','',`${count(state.vault.notes.length)} → ${count(incoming.notes.length)} ${t('notes')}`),el('p','',t('Replacing removes the current notes from this notebook. Export a backup first unless you intend to discard them.')));
  const row=el('div','dialog-row');
  row.append(button(t('Download vault JSON'),'button secondary',exportVault),button(t('Cancel'),'button secondary',openBackups),button(t('Replace now'),'button secondary danger',()=>applyImport(incoming,false)));
  dialog.append(row);
}
function resumeLocal() {
  showDialog('Replace the browser’s saved copy?');
  dialog.append(el('p','',t('This writes your current notebook to this browser and replaces any stored NoteWeave data. Download the old data first if you need it.')));
  const row=el('div','dialog-row');
  row.append(button(t('Download stored data'),'button secondary',storedDownload),button(t('Cancel'),'button secondary',openBackups),button(t('Save current notebook locally'),'button primary',()=>{
    try {
      const latest=localStorage.getItem(STORAGE_KEY);
      state.savedRaw=latest;state.writeMode='ready';state.dirty=true;persist();
      if(canWrite())modal.close();
      else openBackups();
    }catch{state.writeMode='failed';showSaveState();openBackups();}
  }));
  dialog.append(row);
}
function storedDownload() {
  try {
    const raw=localStorage.getItem(STORAGE_KEY);
    if(raw===null){status(t('No stored data to download.'));return;}
    // A user-selected recovery download, never interpreted as HTML.
    download('noteweave-stored-recovery.txt',raw,'text/plain;charset=utf-8');
  }catch{status(t('No stored data to download.'));}
}
function openBackups() {
  persist();showDialog('Backups');
  const top=el('div','dialog-surface');
  top.append(el('h3','',t('Export your notebook')),el('p','',t('Export creates one JSON file with all note titles, tags and Markdown. Check it before sharing.')),button(t('Download vault JSON'),'button primary',exportVault));
  const lower=el('div','dialog-surface');
  lower.append(el('h3','',t('Import vault')),el('p','',t('Choose a NoteWeave JSON backup (up to 2 MiB). Examine it before replacing or merging notes.')));
  const file=el('input');file.id='import-file';file.type='file';file.accept='.json,application/json';file.className='sr-only';file.setAttribute('aria-label',t('Choose backup'));
  const label=el('label','button secondary file-button');label.htmlFor=file.id;label.append(el('span','',t('Choose backup')),file);
  const info=el('p','');const error=el('p','dialog-error');error.id='import-error';error.setAttribute('role','alert');
  const actions=el('div','dialog-row');
  lower.append(label,info,error,actions);
  let sequence=0;
  file.addEventListener('change',async()=>{
    const selected=file.files[0],current=++sequence;
    info.textContent='';error.textContent='';actions.replaceChildren();if(!selected)return;
    try {
      if(selected.size>LIMIT.bytes)throw new VaultError('vault-limit');
      let raw;
      try{raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await selected.arrayBuffer());}
      catch{throw new Error('Could not read the file as UTF-8.');}
      if(!modal.open||!dialog.contains(file)||current!==sequence)return;
      const incoming=parseVault(raw);
      info.textContent=shrink(selected.name,90)+' · '+count(incoming.notes.length)+' '+t('incoming notes');
      let merge;
      try{merge=mergeVaults(state.vault,incoming,newId);}
      catch(ex){error.textContent=issue(ex,state.lang);}
      if(merge) {
        info.textContent+='\n'+count(merge.added)+' '+t('will be added')+' · '+count(merge.skipped)+' '+t('identical notes skipped')+' · '+count(merge.conflicts)+' '+t('conflicting IDs copied');
        actions.append(button(t('Merge notes'),'button primary',()=>applyImport(merge.vault,true)));
        info.title=t('Merge keeps existing notes. Conflicting IDs are copied with a fresh ID. Matching copies are skipped.');
      }
      actions.append(button(t('Replace notebook'),'button secondary danger',()=>replaceDialog(incoming)));
    } catch(ex) {
      if(modal.open&&dialog.contains(file)&&current===sequence)error.textContent=issue(ex,state.lang);
    }
  });
  dialog.append(top,lower);
  if(!canWrite()) {
    const recovery=el('div','dialog-surface');
    recovery.append(el('h3','',t('Existing browser storage')),el('p','',t('Local saving is paused. You can download the stored data (including unreadable text) without overwriting it.')));
    const row=el('div','dialog-row');row.append(button(t('Download stored data'),'button secondary',storedDownload),button(t('Resume local saving'),'button secondary',resumeLocal));recovery.append(row);dialog.append(recovery);
  }
}
$('lang').addEventListener('click',()=>{
  state.lang=state.lang==='en'?'ru':'en';
  try{localStorage.setItem('noteweave-language',state.lang);}catch{}
  localize();
});
$('query').addEventListener('input',()=>{state.query=$('query').value;paintLibrary();});
$('sort').addEventListener('change',()=>{state.ordering=$('sort').value;paintLibrary();});
$('tag-clear').addEventListener('click',()=>{state.tag='';paintLibrary();});
$('new-note').addEventListener('click',createNote);
$('empty-new').addEventListener('click',createNote);
$('vault').addEventListener('click',openBackups);
$('delete-note').addEventListener('click',removeNote);
$('download-note').addEventListener('click',exportNote);
$('dialog-close').addEventListener('click',()=>modal.close());
for(const [id,key] of [['title','title'],['tags','tags'],['markdown','markdown']])$(id).addEventListener('input',()=>commitField(id,key,$(id).value));
$('tags').maxLength=LIMIT.tags*(LIMIT.tag+2);
$('markdown').maxLength=LIMIT.body;
$('title').maxLength=LIMIT.title;
$('selected-heading').tabIndex=-1;
for(const view of ['edit','split','preview'])$('view-'+view).addEventListener('click',()=>{state.view=view;paintView();});
window.addEventListener('storage',event=>{
  if(event.key!==STORAGE_KEY&&event.key!==null)return;
  if(!canWrite()||event.newValue===state.savedRaw)return;
  state.writeMode='conflict';clearTimeout(saveTimer);showSaveState();
});
window.addEventListener('pagehide',persist);
wakeStorage();
state.selected=matchingNotes(state.vault.notes)[0]?.id??'';
if(matchMedia('(max-width:790px)').matches)$('library-details').open=false;
localize();
