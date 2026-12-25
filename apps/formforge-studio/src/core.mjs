/** FormForge project contract. No values/answers, remote actions, arbitrary CSS,
    scripts, markup or network targets belong in this model. */
export const SCHEMA='formforge.project.v1';
export const LIMITS=Object.freeze({bytes:262144,fields:60,options:32,label:100,help:600,placeholder:120,longText:1500,number:1000000000,length:2000});
export const TYPES=Object.freeze(['text','email','tel','textarea','number','date','select','radio','checkbox']);
export const THEMES=Object.freeze(['paper','midnight','fern','linen']);
const MESSAGE={
 'Project is not a plain object.':'Проект должен быть обычным объектом.',
 'Project schema is not supported.':'Неподдерживаемая версия проекта.',
 'Unexpected property in project.':'В проекте есть лишнее свойство.',
 'Invalid project language.':'Недопустимый язык формы.',
 'Unknown theme.':'Неизвестная тема оформления.',
 'Field list is invalid.':'Недопустимый список полей.',
 'Field identifier is invalid or repeated.':'Недопустимый или повторяющийся идентификатор поля.',
 'Unknown field type.':'Неизвестный тип поля.',
 'Invalid field width.':'Недопустимая ширина поля.',
 'Required must be true or false.':'Обязательность поля должна быть true или false.',
 'Text property is invalid or too long.':'Текст отсутствует, недопустим или слишком длинный.',
 'Text contains unsupported control characters.':'В тексте есть недопустимые управляющие символы.',
 'Choice options must contain 1–32 unique nonempty items.':'Нужно от 1 до 32 непустых уникальных вариантов.',
 'Length limit must be a whole number from 0 to 2000.':'Предел длины — целое число от 0 до 2000.',
 'Minimum cannot exceed maximum.':'Минимум не может быть больше максимума.',
 'Number bound is invalid.':'Недопустимая числовая граница.',
 'Step must be a positive number or any.':'Шаг должен быть положительным числом или any.',
 'Date must be a real date in YYYY-MM-DD format.':'Нужна реальная дата в формате ГГГГ-ММ-ДД.',
 'Project file must not exceed 256 KiB.':'Проект не должен превышать 256 КиБ.',
 'Invalid JSON file.':'Некорректный JSON.',
 'Field limit reached.':'Достигнут лимит полей.',
 'Field does not exist.':'Поле не найдено.',
 'A value does not meet the field constraints.':'Значение не соответствует настройкам поля.'
};
export class ModelError extends Error{constructor(message){super(message);this.name='ModelError';}}
const fail=s=>{throw new ModelError(s)};
export const localError=(e,lang)=>lang==='ru'?(MESSAGE[e.message]||'Не удалось выполнить операцию.'):e.message;
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function exact(obj,keys){
 if(!plain(obj))fail('Project is not a plain object.');
 if(Object.keys(obj).some(k=>!keys.includes(k)))fail('Unexpected property in project.');
}
export function line(v,n,required=false,multiline=false){
 if(typeof v!=='string')fail('Text property is invalid or too long.');
 const s=v.replace(/\r\n?/g,'\n').trim();
 if(s.length>n||(required&&!s))fail('Text property is invalid or too long.');
 if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uD800-\uDFFF]/u.test(s) || (!multiline&&/[\n\t]/.test(s)))fail('Text contains unsupported control characters.');
 return s;
}
const isLength=n=>Number.isSafeInteger(n)&&n>=0&&n<=LIMITS.length;
const bound=n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=LIMITS.number;
const date=s=>{
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000'))return false;
 const d=new Date(s+'T00:00:00Z');return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===s;
};
const baseKeys=['id','type','label','help','required','width','placeholder','minLength','maxLength','min','max','step','options'];
const placeholderTypes=['text','email','tel','textarea','number'];
const lengthTypes=['text','email','tel','textarea'];
export function field(spec){
 exact(spec,baseKeys);
 if(typeof spec.id!=='string'||!/^f[1-9]\d{0,7}$/.test(spec.id))fail('Field identifier is invalid or repeated.');
 if(!TYPES.includes(spec.type))fail('Unknown field type.');
 if(typeof spec.required!=='boolean')fail('Required must be true or false.');
 if(!['full','half'].includes(spec.width))fail('Invalid field width.');
 const out={id:spec.id,type:spec.type,label:line(spec.label,LIMITS.label,true),help:line(spec.help??'',LIMITS.help,false,true),required:spec.required,width:spec.width};
 // Disallow extra constraints even if supplied on a type to which they do not apply.
 const allowed=['id','type','label','help','required','width'];
 if(placeholderTypes.includes(out.type)){
  allowed.push('placeholder');out.placeholder=line(spec.placeholder??'',LIMITS.placeholder);
 }
 if(lengthTypes.includes(out.type)){
  allowed.push('minLength','maxLength');
  for(const key of ['minLength','maxLength'])if(spec[key]!==undefined&&spec[key]!==null){if(!isLength(spec[key]))fail('Length limit must be a whole number from 0 to 2000.');out[key]=spec[key];}
  if(out.minLength!==undefined&&out.maxLength!==undefined&&out.minLength>out.maxLength)fail('Minimum cannot exceed maximum.');
 }
 if(out.type==='number'){
  allowed.push('min','max','step');
  for(const key of ['min','max'])if(spec[key]!==undefined&&spec[key]!==null){if(!bound(spec[key]))fail('Number bound is invalid.');out[key]=spec[key];}
  if(out.min!==undefined&&out.max!==undefined&&out.min>out.max)fail('Minimum cannot exceed maximum.');
  const step=spec.step??'any';if(step!=='any'&&(!bound(step)||step<=0))fail('Step must be a positive number or any.');out.step=step;
 }
 if(out.type==='date'){
  allowed.push('min','max');
  for(const key of ['min','max'])if(spec[key]!==undefined&&spec[key]!==null){if(!date(spec[key]))fail('Date must be a real date in YYYY-MM-DD format.');out[key]=spec[key];}
  if(out.min&&out.max&&out.min>out.max)fail('Minimum cannot exceed maximum.');
 }
 if(['select','radio'].includes(out.type)){
  allowed.push('options');
  if(!Array.isArray(spec.options)||!spec.options.length||spec.options.length>LIMITS.options)fail('Choice options must contain 1–32 unique nonempty items.');
  out.options=spec.options.map(x=>line(x,LIMITS.label,true));
  if(new Set(out.options).size!==out.options.length)fail('Choice options must contain 1–32 unique nonempty items.');
 }
 exact(spec,allowed);return out;
}
export function project(input){
 exact(input,['schema','title','description','language','theme','fields']);
 if(input.schema!==SCHEMA)fail('Project schema is not supported.');
 if(!['ru','en'].includes(input.language))fail('Invalid project language.');
 if(!THEMES.includes(input.theme))fail('Unknown theme.');
 if(!Array.isArray(input.fields)||input.fields.length>LIMITS.fields)fail('Field list is invalid.');
 const ids=new Set();
 const fields=input.fields.map(x=>{const f=field(x);if(ids.has(f.id))fail('Field identifier is invalid or repeated.');ids.add(f.id);return f;});
 return {schema:SCHEMA,title:line(input.title,LIMITS.label,true),description:line(input.description??'',LIMITS.longText,false,true),language:input.language,theme:input.theme,fields};
}
export function importProject(source){
 if(typeof source!=='string'||source.length>LIMITS.bytes||new TextEncoder().encode(source).length>LIMITS.bytes)fail('Project file must not exceed 256 KiB.');
 let obj;try{obj=JSON.parse(source.replace(/^\uFEFF/,''));}catch{fail('Invalid JSON file.');}
 return project(obj);
}
export function exportProject(p){
 const text=JSON.stringify(project(p),null,2)+'\n';if(new TextEncoder().encode(text).length>LIMITS.bytes)fail('Project file must not exceed 256 KiB.');return text;
}
export const nextID=p=>{let i=1;const ids=new Set(p.fields.map(f=>f.id));while(ids.has('f'+i))i++;return 'f'+i;};
const typeNames={text:['Short text','Короткий текст'],email:['Email','Email'],tel:['Phone','Телефон'],textarea:['Long text','Длинный текст'],number:['Number','Число'],date:['Date','Дата'],select:['Dropdown','Список'],radio:['Single choice','Один вариант'],checkbox:['Checkbox','Флажок']};
export const typeName=(type,lang='en')=>typeNames[type]?.[lang==='ru'?1:0]||type;
export function defaultField(p,type,lang=p.language){
 if(p.fields.length>=LIMITS.fields)fail('Field limit reached.');
 if(!TYPES.includes(type))fail('Unknown field type.');
 const obj={id:nextID(p),type,label:typeName(type,lang),help:'',required:false,width:'full'};
 if(placeholderTypes.includes(type))obj.placeholder='';
 if(type==='number')obj.step='any';
 if(['radio','select'].includes(type))obj.options=lang==='ru'?['Вариант 1','Вариант 2']:['Option 1','Option 2'];
 return field(obj);
}
export function updateField(p,id,spec){
 if(!p.fields.some(f=>f.id===id)||spec.id!==id)fail('Field does not exist.');
 return project({...p,fields:p.fields.map(f=>f.id===id?spec:f)});
}
export function insertField(p,spec,after=null){
 if(p.fields.length>=LIMITS.fields)fail('Field limit reached.');
 const at=after===null?p.fields.length:p.fields.findIndex(f=>f.id===after)+1;
 const fields=p.fields.slice();fields.splice(at===0&&after!==null?fields.length:at,0,spec);return project({...p,fields});
}
export function moveField(p,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=p.fields.length||to>=p.fields.length||from===to)return p;
 const fields=p.fields.slice(),[f]=fields.splice(from,1);fields.splice(to,0,f);return project({...p,fields});
}
export function duplicateField(p,id){
 const f=p.fields.find(x=>x.id===id);if(!f)fail('Field does not exist.');
 return insertField(p,{...f,id:nextID(p)},id);
}
export const sample=(language='ru')=>project({schema:SCHEMA,language,theme:'paper',title:language==='ru'?'Бриф на новый проект':'New project brief',
 description:language==='ru'?'Несколько деталей, чтобы собрать понятное техническое задание. Это демонстрационный макет локальной формы.':'A few details for a clear project brief. This is a local form mockup.',
 fields:language==='ru'?[
  {id:'f1',type:'text',label:'Название проекта',placeholder:'Например, мобильное приложение',required:true,width:'full',help:'',maxLength:100},
  {id:'f2',type:'email',label:'Контактный email',placeholder:'name@example.test',required:true,width:'half',help:''},
  {id:'f3',type:'date',label:'Желаемая дата',required:false,width:'half',help:''},
  {id:'f4',type:'select',label:'Направление',required:true,width:'full',help:'',options:['Интерфейс и приложение','Сайт или лендинг','Инструмент для разработки']},
  {id:'f5',type:'textarea',label:'Задача и ожидания',placeholder:'Что должно получиться?',required:false,width:'full',help:'',maxLength:1000},
 ]:[
  {id:'f1',type:'text',label:'Project name',placeholder:'e.g. Mobile app',required:true,width:'full',help:'',maxLength:100},
  {id:'f2',type:'email',label:'Contact email',placeholder:'name@example.test',required:true,width:'half',help:''},
  {id:'f3',type:'date',label:'Target date',required:false,width:'half',help:''},
  {id:'f4',type:'select',label:'Project type',required:true,width:'full',help:'',options:['Interface and app','Website or landing page','Developer tool']},
  {id:'f5',type:'textarea',label:'Goal and expectations',placeholder:'What is the desired result?',required:false,width:'full',help:'',maxLength:1000},
 ]});
