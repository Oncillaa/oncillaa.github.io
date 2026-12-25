export const FORMAT = 'schemacanvas';
export const VERSION = 1;
export const TYPES = Object.freeze(['INTEGER','TEXT','REAL','BLOB','NUMERIC']);
export const LIMITS = Object.freeze({tables:24,columns:32,bytes:524288,x:3200,y:2200});
const idPattern = /^[a-z][a-z0-9_]{0,63}$/;
const identPattern = /^[A-Za-z_][A-Za-z_0-9]{0,62}$/;
const isRecord = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const keys = (v, ...allowed) => isRecord(v) && Object.keys(v).every(k=>allowed.includes(k)) && allowed.every(k=>Object.hasOwn(v,k));
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
export function validateIdent(name,table=false) {
 assert(typeof name==='string' && identPattern.test(name),'Use a name of 1–63 ASCII letters, numbers or underscores, starting with a letter or underscore.');
 assert(!(table && /^sqlite_/i.test(name)),'Table names starting with sqlite_ are reserved.');
 return name;
}
export function validate(doc) {
 assert(keys(doc,'format','version','name','tables') && doc.format===FORMAT && doc.version===VERSION,'Not a SchemaCanvas v1 document.');
 assert(typeof doc.name==='string' && doc.name.length>0 && doc.name.length<=72 && doc.name.trim()===doc.name && !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(doc.name),'Workspace title must be 1–72 printable characters.');
 assert(Array.isArray(doc.tables) && doc.tables.length<=LIMITS.tables,'A document can contain up to 24 tables.');
 const tableIds=new Set(), tableNames=new Set();
 for(const t of doc.tables) {
  assert(keys(t,'id','name','x','y','columns'),'Invalid table structure.');
  assert(typeof t.id==='string' && idPattern.test(t.id) && !tableIds.has(t.id),'Invalid or duplicate table ID.');
  tableIds.add(t.id); validateIdent(t.name,true);
  const tn=t.name.toLowerCase(); assert(!tableNames.has(tn),'Table names must be unique (case-insensitive).'); tableNames.add(tn);
  assert(Number.isInteger(t.x)&&t.x>=0&&t.x<=LIMITS.x&&Number.isInteger(t.y)&&t.y>=0&&t.y<=LIMITS.y,'Table position is out of bounds.');
  assert(Array.isArray(t.columns)&&t.columns.length>0&&t.columns.length<=LIMITS.columns,'Each table needs 1–32 columns.');
  const ids=new Set(), names=new Set(); let pk=0;
  for(const c of t.columns) {
   assert(keys(c,'id','name','type','pk','required','ref'),'Invalid column structure.');
   assert(typeof c.id==='string' && idPattern.test(c.id) && !ids.has(c.id),'Invalid or duplicate column ID.'); ids.add(c.id);
   validateIdent(c.name); const cn=c.name.toLowerCase(); assert(!names.has(cn),'Column names must be unique within a table.'); names.add(cn);
   assert(TYPES.includes(c.type),'Unsupported SQLite type.');
   assert(typeof c.pk==='boolean' && typeof c.required==='boolean','Invalid column flags.');
   if(c.pk){pk++;assert(c.required,'Primary keys must be marked NOT NULL.');}
   assert(c.ref===null || (keys(c.ref,'table','column') && typeof c.ref.table==='string' && typeof c.ref.column==='string'),'Invalid reference.');
  }
  assert(pk<=1,'Only single-column primary keys are supported.');
 }
 for(const t of doc.tables) for(const c of t.columns) if(c.ref) {
  const parent=doc.tables.find(o=>o.id===c.ref.table)?.columns.find(o=>o.id===c.ref.column);
  assert(parent && parent.pk && parent.type===c.type,'A foreign key must target an existing primary key of the same type.');
 }
 return doc;
}
export const clone = obj=>structuredClone(obj);
export function parse(text) {
 assert(typeof text==='string' && new TextEncoder().encode(text).length<=LIMITS.bytes,'Document exceeds 512 KiB.');
 let obj; try{obj=JSON.parse(text);}catch{throw new Error('Invalid JSON.');} return validate(obj);
}
export function stringify(doc){return JSON.stringify(validate(doc),null,2)+'\n';}
const quote = v=>'"'+v.replace(/"/g,'""')+'"';
export function ddl(doc) {
 validate(doc);
 const parts=doc.tables.map(t=>{
  const defs=t.columns.map(c=>'  '+[quote(c.name),c.type,c.pk?'PRIMARY KEY':'',c.required?'NOT NULL':''].filter(Boolean).join(' '));
  for (const c of t.columns) if(c.ref) {
   const p=doc.tables.find(a=>a.id===c.ref.table), k=p.columns.find(a=>a.id===c.ref.column);
   defs.push('  FOREIGN KEY ('+quote(c.name)+') REFERENCES '+quote(p.name)+' ('+quote(k.name)+')');
  }
  return 'CREATE TABLE '+quote(t.name)+' (\n'+defs.join(',\n')+'\n);';
 });
 return '-- SchemaCanvas • SQLite DDL\n-- New databases only. Enable foreign_keys on each SQLite connection.\nPRAGMA foreign_keys = ON;\n'+(parts.length?'\n'+parts.join('\n\n')+'\n':'');
}
export function stats(doc){return {tables:doc.tables.length,columns:doc.tables.reduce((a,t)=>a+t.columns.length,0),refs:doc.tables.reduce((a,t)=>a+t.columns.filter(c=>c.ref).length,0)};}
export function removeTable(doc,id){
 const out=clone(doc); assert(out.tables.some(t=>t.id===id),'Table not found.'); out.tables=out.tables.filter(t=>t.id!==id); for(const t of out.tables)for(const c of t.columns)if(c.ref?.table===id)c.ref=null; return validate(out);
}
export function removeColumn(doc,table,column) {
 const out=clone(doc), t=out.tables.find(t=>t.id===table); assert(t,'Table not found.'); assert(t.columns.some(c=>c.id===column),'Column not found.');
 t.columns=t.columns.filter(c=>c.id!==column); for(const x of out.tables)for(const c of x.columns)if(c.ref?.table===table&&c.ref.column===column)c.ref=null; return validate(out);
}
export function nextName(taken,base){
 const set=new Set(taken.map(s=>s.toLowerCase())); if(!set.has(base.toLowerCase()))return base;
 for(let i=2;i<10000;i++){const s=base+'_'+i;if(!set.has(s.toLowerCase()))return s;}
 throw new Error('Too many names.');
}
export function targets(doc,type) {return doc.tables.flatMap(t=>t.columns.filter(c=>c.pk&&c.type===type).map(c=>({ref:{table:t.id,column:c.id},label:t.name+'.'+c.name}))).sort((a,b)=>a.label.localeCompare(b.label));}
export function clampPoint(x,y) {return {x:Math.min(LIMITS.x,Math.max(0,Math.round(x))),y:Math.min(LIMITS.y,Math.max(0,Math.round(y)))};}
