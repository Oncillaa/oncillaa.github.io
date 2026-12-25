import {project} from './core.mjs';
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const attr=(key,value)=>value===undefined?'':' '+key+'="'+esc(value)+'"';
export const COPY={
 ru:{select:'Выберите вариант…',optional:'Необязательное поле',required:'Обязательное поле',check:'Проверить поля',reset:'Очистить тестовый ввод',tag:'МАКЕТ / НЕ ДЛЯ СБОРА ДАННЫХ',footer:'Проверка только в этой вкладке. Значения не отправляются, не сохраняются и не входят в экспорт проекта. Не вводите реальные персональные данные.',empty:'В этой форме пока нет полей.',ok:'Проверка пройдена. Ничего не отправлено.',bad:'Проверьте поля: ',cleared:'Тестовый ввод очищен.'},
 en:{select:'Choose an option…',optional:'Optional field',required:'Required field',check:'Check fields',reset:'Clear test input',tag:'MOCKUP / NO DATA COLLECTION',footer:'Validation happens in this tab only. Values are not submitted, stored, or exported in the project. Do not enter real personal data.',empty:'This form has no fields yet.',ok:'Validation passed. Nothing was submitted.',bad:'Review fields: ',cleared:'Test input cleared.'}
};
const req=f=>f.required?' required':'';
const star=f=>f.required?'<span class="ff-star" aria-hidden="true">*</span>':'';
const description=f=>f.help?'<span class="ff-help" id="ff-help-'+f.id+'">'+esc(f.help)+'</span>':'';
const aria=f=>f.help?' aria-describedby="ff-help-'+f.id+'"':'';
const group=f=>' data-ff-control data-group="'+f.id+'"';
const label=f=>'<label class="ff-label" for="ff-'+f.id+'">'+esc(f.label)+star(f)+'</label>';
function fieldMarkup(f,c){
 const wrap='<div class="ff-field ff-'+f.width+'" data-ff-field="'+f.id+'">';
 const ending='</div>';
 const base=' id="ff-'+f.id+'" autocomplete="off"'+group(f)+aria(f)+req(f);
 const values=attr('min',f.min)+attr('max',f.max)+attr('step',f.step)+attr('minlength',f.minLength)+attr('maxlength',f.maxLength)+attr('placeholder',f.placeholder);
 switch(f.type){
  case 'textarea':return wrap+label(f)+description(f)+'<textarea'+base+values+' rows="3"></textarea>'+ending;
  case 'select':return wrap+label(f)+description(f)+'<select'+base+'><option value="" selected>'+esc(c.select)+'</option>'+f.options.map((o,i)=>'<option value="'+(i+1)+'">'+esc(o)+'</option>').join('')+'</select>'+ending;
  case 'radio':return wrap+'<fieldset class="ff-group"'+aria(f)+'><legend>'+esc(f.label)+star(f)+'</legend>'+description(f)+f.options.map((o,i)=>'<label class="ff-choice"><input type="radio" name="ff-'+f.id+'" value="'+(i+1)+'" autocomplete="off"'+group(f)+aria(f)+req(f)+'><span>'+esc(o)+'</span></label>').join('')+'</fieldset>'+ending;
  case 'checkbox':return wrap+'<label class="ff-choice ff-checkbox"><input type="checkbox"'+base+'><span>'+esc(f.label)+star(f)+'</span></label>'+description(f)+ending;
  default:return wrap+label(f)+description(f)+'<input type="'+f.type+'"'+base+values+'>'+ending;
 }
}
// Pure HTML render; all dynamic text and attribute values are escaped, and IDs/types/
 // themes are validated before the template is interpolated.
export function formMarkup(input,{editor=false}={}){
 const p=project(input), c=COPY[p.language], count=String(p.fields.length).padStart(2,'0');
 return '<article class="ff-sheet ff-theme-'+p.theme+'" lang="'+p.language+'" role="form" aria-labelledby="ff-title" data-ff-root>'+
  '<div class="ff-top"><div class="ff-mark" aria-hidden="true"><i></i><i></i><i></i></div><span class="ff-tag">'+c.tag+'</span><span class="ff-counter" aria-hidden="true">'+count+' F</span></div>'+
  '<h1 id="ff-title" class="ff-title">'+esc(p.title)+'</h1>'+
  (p.description?'<p class="ff-description">'+esc(p.description)+'</p>':'')+
  '<div class="ff-fields">'+(p.fields.length?p.fields.map(f=>fieldMarkup(f,c)).join(''):'<p class="ff-empty">'+esc(c.empty)+'</p>')+'</div>'+
  '<div class="ff-actions"><button data-ff-check type="button" class="ff-check" '+(!p.fields.length?'disabled':'')+'>'+c.check+'</button><button data-ff-clear type="button" class="ff-clear">'+c.reset+'</button></div>'+
  '<p class="ff-status" data-ff-status role="status" aria-live="polite" hidden></p>'+
  '<p class="ff-note">'+c.footer+'</p>'+
 '</article>';
}
// This module deliberately stores no answers or responses. A check only reads native validity.
// The same fixed function is used in the editor and embedded in the exported HTML.
export function wireForm(root,copy){
 const fields=Array.from(root.querySelectorAll('[data-ff-control]'));
 const status=root.querySelector('[data-ff-status]');
 function show(text,bad=false){status.textContent=text;status.hidden=false;status.classList.toggle('ff-error',bad);}
 root.querySelector('[data-ff-check]').addEventListener('click',()=>{
  let first=null;const issues=new Set();
  for(const control of fields)if(!control.checkValidity()){issues.add(control.dataset.group);first??=control;}
  if(first){show(copy.bad+issues.size+'.',true);first.reportValidity();}else show(copy.ok);
 });
 root.querySelector('[data-ff-clear]').addEventListener('click',()=>{
  for(const control of fields){if(control.type==='radio'||control.type==='checkbox')control.checked=false;else if(control.tagName==='SELECT')control.selectedIndex=0;else control.value='';}
  show(copy.cleared);
 });
 // Clear prior check feedback on subsequent interactions; no answer values are retained.
 root.addEventListener('input',()=>{status.hidden=true;status.textContent='';});
}
export const FORM_CSS=`
.ff-sheet{--paper:#f4f3ef;--fg:#202834;--secondary:#5d6876;--rule:#c9cdd0;--input:#fff;--line:#acb3bc;--accent:#2f5b98;--on:#fff;--focus:#2f5b98;--alert:#a62f35;--ok:#285a43;background:var(--paper);color:var(--fg);font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;line-height:1.55;border-radius:4px;padding:clamp(22px,4vw,47px);width:100%;margin:0 auto;text-align:left;overflow-wrap:anywhere;box-sizing:border-box}
.ff-sheet *, .ff-sheet *:before,.ff-sheet *:after{box-sizing:border-box}
.ff-theme-midnight{--paper:#1e2836;--fg:#f0f3f8;--secondary:#b1bfce;--rule:#536278;--input:#162130;--line:#75849a;--accent:#a9c5ff;--on:#14243b;--focus:#b0d1ff;--alert:#ffb5a7;--ok:#b5edc7}
.ff-theme-fern{--paper:#e9eee7;--fg:#24372c;--secondary:#4e6857;--rule:#c2cec4;--input:#f8faf5;--line:#95aa9a;--accent:#456b54;--on:#fff;--focus:#305b41;--alert:#a62f35;--ok:#285a43}
.ff-theme-linen{--paper:#f0e7dc;--fg:#372c27;--secondary:#756359;--rule:#d1beb0;--input:#fffaf6;--line:#b8a296;--accent:#80553b;--on:#fff;--focus:#80553b;--alert:#a62f35;--ok:#285a43}
.ff-top{display:flex;align-items:center;gap:8px;justify-content:space-between;margin-bottom:35px;border-bottom:1px solid var(--rule);padding-bottom:13px}
.ff-mark{width:25px;height:20px;display:grid;grid-template-columns:repeat(3,5px);gap:3px;align-items:end;flex-shrink:0}
.ff-mark i{display:block;width:5px;height:18px;background:var(--accent);transform:skew(-15deg)}
.ff-mark i:nth-child(2){height:13px}.ff-mark i:nth-child(3){height:7px}
.ff-tag,.ff-counter{font:650 9px ui-monospace,Consolas,monospace;letter-spacing:1px;color:var(--secondary)}.ff-tag{margin-right:auto}.ff-counter{font-size:11px;white-space:nowrap;letter-spacing:.25px}
.ff-title{font-size:clamp(24px,4vw,39px);line-height:1.1;letter-spacing:-.055em;font-weight:650;margin:0 0 11px;color:var(--fg);text-wrap:balance}
.ff-description{font-size:14px;color:var(--secondary);margin:0 0 24px;white-space:pre-line}
.ff-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px 13px}.ff-full{grid-column:1/-1}.ff-field{min-width:0;display:flex;flex-direction:column;gap:5px;line-height:1.4;padding:0}
.ff-label,.ff-group legend{font-size:13px;font-weight:630;line-height:1.5;color:var(--fg);display:block}.ff-star{color:var(--accent);font-weight:bold;margin-left:4px}.ff-help{font-size:11px;color:var(--secondary);white-space:pre-line;margin-bottom:3px}
.ff-sheet input:not([type=radio]):not([type=checkbox]),.ff-sheet textarea,.ff-sheet select{font:inherit;font-size:15px;line-height:1.4;background:var(--input);color:var(--fg);border:1px solid var(--line);border-radius:4px;min-height:44px;padding:10px 11px;width:100%;min-width:0;outline-offset:2px;color-scheme:light}
.ff-theme-midnight input:not([type=radio]):not([type=checkbox]),.ff-theme-midnight textarea,.ff-theme-midnight select{color-scheme:dark}
.ff-sheet input::placeholder,.ff-sheet textarea::placeholder{color:var(--secondary);opacity:.85}
.ff-sheet textarea{resize:vertical;min-height:78px}.ff-group{border:0;padding:0;margin:0;min-width:0}.ff-group legend{padding:0 0 6px;max-width:100%}.ff-group .ff-help{display:block}.ff-choice{display:flex;align-items:flex-start;gap:8px;min-height:28px;padding-block:4px;font-size:14px;cursor:pointer}.ff-choice input{width:17px;height:17px;padding:0;flex-shrink:0;accent-color:var(--accent);margin:1px 0 0}.ff-choice span{min-width:0}.ff-checkbox{font-weight:600}
.ff-actions{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap;margin-top:24px;padding-top:16px;border-top:1px solid var(--rule)}.ff-sheet button{border:0;border-radius:4px;font:inherit;font-weight:620;font-size:13px;cursor:pointer;padding:10px 14px;line-height:1.3}
.ff-check{background:var(--accent);color:var(--on);min-height:40px}.ff-clear{color:var(--accent);background:transparent;padding-inline:5px!important}.ff-sheet button:disabled{opacity:.5;cursor:default}
.ff-sheet :is(input,textarea,select,button):focus-visible{outline:2px solid var(--focus);outline-offset:3px}
.ff-sheet :is(input,textarea,select):user-invalid{border-color:var(--alert)}
.ff-status{font-size:12px;color:var(--ok);font-weight:600;margin:12px 0 0}.ff-status.ff-error{color:var(--alert)}.ff-note{margin:12px 0 0;font-size:10px;line-height:1.5;color:var(--secondary)}.ff-empty{color:var(--secondary);font-size:14px;padding-block:22px;border-block:1px dashed var(--rule);grid-column:1/-1}
@media(max-width:450px){.ff-fields{grid-template-columns:minmax(0,1fr)}.ff-sheet{padding:22px 18px}.ff-top{margin-bottom:20px}.ff-description{font-size:13px}.ff-tag{font-size:8px;letter-spacing:.3px}}
`;
// KEEP this exactly in sync with tests: standalone scripts are CSP-allowlisted
// by SHA-256 and are fixed text without any project-specific data.
export const STANDALONE_SCRIPT="("+wireForm.toString().replace(/\r\n?/g,'\n')+")(document.querySelector('[data-ff-root]'),document.documentElement.lang==='ru'?{ok:'Проверка пройдена. Ничего не отправлено.',bad:'Проверьте поля: ',cleared:'Тестовый ввод очищен.'}:{ok:'Validation passed. Nothing was submitted.',bad:'Review fields: ',cleared:'Test input cleared.'});";
export const SCRIPT_SHA256='dkMBUUxguO5jhotfLNGoFSC8YvFgKXUk84RhpnRilKA=';
export function standaloneHTML(input){
 const p=project(input);
 return '<!doctype html>\n<html lang="'+p.language+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
 '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-'+SCRIPT_SHA256+'\'; style-src \'unsafe-inline\'; form-action \'none\'; connect-src \'none\'; object-src \'none\'; base-uri \'none\'">'+
 '<title>'+esc(p.title)+' · FormForge</title><style>*[hidden]{display:none!important}body{margin:0;background:#d4d7da;padding:clamp(12px,4vw,50px);min-height:100vh;box-sizing:border-box}.ff-sheet{max-width:670px;box-shadow:0 12px 40px #1f2c3d22}'+FORM_CSS+'</style></head><body>'+
 '<main>'+formMarkup(p)+'</main><script>'+STANDALONE_SCRIPT+'</script></body></html>\n';
}
