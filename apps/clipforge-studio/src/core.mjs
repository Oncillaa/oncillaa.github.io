// Plain text subtitle model. All times are integer milliseconds.
export const MAX_TIME = 24 * 60 * 60 * 1000;
export const MAX_CUES = 1000;
export const MAX_TEXT = 2400;
export const MAX_BYTES = 1024 * 1024;
export const MIN_SPLIT = 100;
export const CPS_LIMIT = 18;
const badControl = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;
const error = message => { throw new Error(message); };
const safeTime = t => Number.isSafeInteger(t) && t >= 0 && t <= MAX_TIME;
const normalize = s => String(s).replace(/\r\n?/g, '\n');

export function stamp(ms, sep = '.', hours = true) {
  if (!safeTime(ms)) error('Время вне диапазона 00:00–24:00.');
  const pad = (n, w=2) => String(n).padStart(w,'0');
  return (hours ? pad(Math.floor(ms/3600000))+':' : '') +
    pad(hours ? Math.floor(ms/60000)%60 : Math.floor(ms/60000))+':'+
    pad(Math.floor(ms/1000)%60)+sep+pad(ms%1000,3);
}

export function parseStamp(input, compact = true) {
  const match=String(input).trim().match(/^(?:(\d{2}):)?(\d{2}):(\d{2})[.,](\d{3})$/u);
  if (!match || (!compact && !match[1])) error('Нужен таймкод ЧЧ:ММ:СС.мсс, например 00:01:04.250.');
  const [,hh='00', mm, ss, frac]=match;
  const value= +hh*3600000 + +mm*60000 + +ss*1000 + +frac;
  if (+mm>59 || +ss>59 || !safeTime(value)) error('Таймкод за пределами допустимого диапазона.');
  return value;
}

export function plainText(input) {
  const s=normalize(input).trim();
  if (!s || s.length>MAX_TEXT) error('Реплика: от 1 до 2400 символов.');
  if (badControl.test(s) || /\n[\t ]*\n/u.test(s)) error('Пустые строки и управляющие символы внутри реплики не поддерживаются.');
  if (s.includes('-->')) error('Уберите «-->» из текста: это разделитель таймкодов.');
  return s;
}

export function checked(cue) {
  if (!safeTime(cue.start) || !safeTime(cue.end) || cue.end<=cue.start)
    error('Конец должен быть позже начала; допустимо от 0 до 24 часов.');
  return {id:cue.id, start:cue.start, end:cue.end, text:plainText(cue.text)};
}

export function ordered(cues) {
  return [...cues].sort((a,b)=>a.start-b.start || a.end-b.end); // stable sort
}

const plainVtt = s => {
  if (/<[^>]*>/u.test(s)) error('WebVTT с тегами не поддерживается. Используйте субтитры без разметки.');
  if (/&(?!amp;|lt;|gt;|nbsp;|lrm;|rlm;)[a-zA-Z#][\w#-]*;/u.test(s))
    error('Неизвестная HTML-сущность в WebVTT.');
  return s.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/gu,(_,x)=>({amp:'&',lt:'<',gt:'>',nbsp:'\u00a0',lrm:'\u200e',rlm:'\u200f'})[x]);
};
const escapeVtt = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

export function parseFile(source) {
  if (typeof source!=='string' || source.length>MAX_BYTES || new TextEncoder().encode(source).length>MAX_BYTES)
    error('Файл субтитров должен быть не больше 1 МиБ.');
  const body=normalize(source).replace(/^\uFEFF/u,'').trim();
  if (!body) error('Файл пуст.');
  if (badControl.test(body)) error('Это не текстовый файл субтитров.');
  const blocks=body.split(/\n(?:[\t ]*\n)+/u);
  const isVtt=/^WEBVTT(?:[\t ]|$)/u.test(blocks[0].split('\n')[0]);
  if (isVtt) {
    const header=blocks.shift();
    if (header.includes('\n') || header.includes('-->')) error('После заголовка WEBVTT нужна пустая строка. Метаданные заголовка не поддерживаются.');
  }
  let notes=0, identifiers=0, n=0;
  const cues=[];
  for (const block of blocks) {
    n++;
    const lines=block.split('\n');
    if (isVtt && /^NOTE(?:[\t ]|$)/u.test(lines[0])) {notes++; continue;}
    if (isVtt && /^(?:REGION|STYLE)(?:[\t ]|$)/u.test(lines[0])) error('REGION и STYLE не поддерживаются; исходный файл не изменён.');
    if (!lines[0].includes('-->')) {
      if (!isVtt && !/^\d+$/u.test(lines[0].trim())) error('Блок '+n+': ожидался номер или таймкод SRT.');
      lines.shift(); if(isVtt) identifiers++;
    }
    const timing=(lines.shift()||'').trim().match(/^(\S+)[\t ]+-->[\t ]+(\S+)$/u);
    if (!timing) error('Блок '+n+': проверьте таймкоды; параметры позиционирования не поддерживаются.');
    try {
      if (isVtt && (timing[1].includes(',')||timing[2].includes(','))) error('В WebVTT миллисекунды отделяются точкой.');
      cues.push(checked({id:cues.length+1,start:parseStamp(timing[1],isVtt),end:parseStamp(timing[2],isVtt),
        text:isVtt ? plainVtt(lines.join('\n')) : lines.join('\n')}));
    } catch (e) { error('Блок '+n+': '+e.message); }
    if (cues.length>MAX_CUES) error('Не больше 1000 реплик в одном проекте.');
  }
  if (!cues.length) error('В файле нет реплик.');
  return {format:isVtt?'vtt':'srt', cues:ordered(cues),notes,identifiers};
}

export function encodeFile(cues, fmt='srt') {
  if (!['srt','vtt'].includes(fmt)) error('Неизвестный формат.');
  if (!cues.length || cues.length>MAX_CUES) error('Для экспорта нужно от 1 до 1000 реплик.');
  const vtt=fmt==='vtt', sep=vtt?'.':',';
  const content=(vtt?'WEBVTT\n\n':'')+ordered(cues).map((c,i)=>{
    const x=checked(c);
    return (vtt?'':(i+1)+'\n')+stamp(x.start,sep)+' --> '+stamp(x.end,sep)+'\n'+(vtt?escapeVtt(x.text):x.text);
  }).join('\n\n')+'\n';
  if(new TextEncoder().encode(content).length>MAX_BYTES) error('Экспорт превышает 1 МиБ. Сократите проект.');
  return content;
}

export function readingSpeed(cue) {
  const dur=cue.end-cue.start;
  const count=[...cue.text.replace(/\s+/gu,' ').trim()].length;
  return dur>0 ? count*1000/dur : Infinity;
}

export function warnings(cues, limit=CPS_LIMIT) {
  const sorted=ordered(cues), overlap=new Set;
  let furthest=-1, farId=null;
  for (const cue of sorted) {
    if (cue.start<furthest) {overlap.add(cue.id); overlap.add(farId);}
    if (cue.end>furthest) {furthest=cue.end; farId=cue.id;}
  }
  const fast=new Set(sorted.filter(c=>readingSpeed(c)>limit).map(c=>c.id));
  return {overlap,fast, count:new Set([...overlap,...fast]).size};
}

export function splitCue(cues,id,time,newId) {
  if(cues.length>=MAX_CUES) error('Достигнут лимит реплик.');
  const idx=cues.findIndex(c=>c.id===id), c=cues[idx];
  if(!c || !safeTime(time) || time-c.start<MIN_SPLIT || c.end-time<MIN_SPLIT) error('Поставьте курсор внутри реплики, не ближе 0,1 с к краю.');
  const chars=Array.from(c.text), ratio=(time-c.start)/(c.end-c.start);
  if(chars.length<2) error('Одного символа недостаточно для разделения текста.');
  const ideal=chars.length*ratio;
  const bounds=[];
  for(let i=1;i<chars.length;i++) if (/\s/u.test(chars[i]) && !/\s/u.test(chars[i-1]) && chars.slice(i).join('').trim()) bounds.push(i);
  const cut=bounds.length ? bounds.reduce((a,b)=>Math.abs(a-ideal)<=Math.abs(b-ideal)?a:b) : Math.max(1,Math.min(chars.length-1,Math.round(ideal)));
  const left=checked({...c,end:time,text:chars.slice(0,cut).join('')});
  const right=checked({...c,id:newId,start:time,text:chars.slice(cut).join('')});
  if(cues.some(x=>x.id===newId)) error('Идентификатор уже занят.');
  return ordered([...cues.slice(0,idx),left,right,...cues.slice(idx+1)]);
}

export function mergeNext(cues,id) {
  const arr=ordered(cues), i=arr.findIndex(c=>c.id===id);
  if(i<0||i+1>=arr.length) error('После выбранной реплики нет следующей.');
  const c=arr[i], n=arr[i+1];
  return [...arr.slice(0,i),checked({...c,end:Math.max(c.end,n.end),text:c.text+'\n'+n.text}),...arr.slice(i+2)];
}

export function shiftAll(cues,ms) {
  if(!Number.isSafeInteger(ms) || !cues.length) error('Для сдвига нужны реплики и целое число миллисекунд.');
  return cues.map(c=>checked({...c,start:c.start+ms,end:c.end+ms}));
}

export function activeAt(cues,ms) { return cues.filter(c=>c.start<=ms && ms<c.end); }

export const sample=[
  [750,3250,'Ночью последний трамвай идёт в депо.'],
  [3900,6650,'В кабине осталась синяя лампа.'],
  [7200,9700,'За стеклом медленно гаснет город.'],
  [10300,13500,'На пустом табло меняется минута.'],
  [14000,16600,'Двери закроются только утром.'],
  [17300,20400,'До первого рейса здесь тихо.']
].map(([start,end,text],i)=>({id:i+1,start,end,text}));
