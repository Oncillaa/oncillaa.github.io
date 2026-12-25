import {LIMITS,checkDimensions} from './preflight.mjs';
export {LIMITS};

export const COVER_COLOR='#11151c';
export const COLORS=Object.freeze({blue:'#65aaf4',amber:'#e9be73',white:'#f2f7ff',violet:'#a6a0ff'});
const fail=m=>{throw Error(m);};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

export function pointAt(rect,size,x,y){
  if(![rect.left,rect.top,rect.width,rect.height,x,y].every(Number.isFinite)||rect.width<=0||rect.height<=0)fail('Invalid canvas viewport.');
  return {x:clamp((x-rect.left)/rect.width*size.width,0,size.width),y:clamp((y-rect.top)/rect.height*size.height,0,size.height)};
}
function point(p,size){
  if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))fail('Invalid coordinate.');
  return {x:clamp(p.x,0,size.width),y:clamp(p.y,0,size.height)};
}
export function checkedCover(rect,size){
  checkDimensions(size.width,size.height);
  const {x,y,width,height}=rect;
  if(![x,y,width,height].every(Number.isSafeInteger)||x<0||y<0||width<1||height<1||x+width>size.width||y+height>size.height)
    fail('Cover needs whole pixel coordinates inside the image.');
  return {type:'cover',x,y,width,height};
}
export function rectFromDrag(start,end,size){
  const a=point(start,size),b=point(end,size);
  if(a.x===b.x||a.y===b.y)fail('Drag a visible area.');
  const x=Math.floor(Math.min(a.x,b.x)),y=Math.floor(Math.min(a.y,b.y));
  const right=Math.ceil(Math.max(a.x,b.x)),bottom=Math.ceil(Math.max(a.y,b.y));
  return {x,y,width:right-x,height:bottom-y};
}
export function labelText(text){
  const value=Array.from(String(text??'').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,' ').trim()).slice(0,LIMITS.text).join('');
  if(!value)fail('Enter label text first.');
  return value;
}
export function validatedStyle(style={},tool="all"){
  const color=COLORS[style.color];
  if(typeof color!=='string')fail('Choose an annotation color.');
  if(tool!=="label"&&(!Number.isSafeInteger(style.stroke)||style.stroke<1||style.stroke>32))fail('Stroke must be 1–32 px.');
  if(!["rect","arrow"].includes(tool)&&(!Number.isSafeInteger(style.font)||style.font<10||style.font>80))fail('Font size must be 10–80 px.');
  return {color,stroke:style.stroke,font:style.font};
}
export function makeShape(tool,start,end,size,style={}) {
  checkDimensions(size.width,size.height);
  const a=point(start,size),b=point(end??start,size);
  if(tool==='cover')return checkedCover(rectFromDrag(a,b,size),size);
  const {color,stroke,font}=validatedStyle(style,tool);
  if(tool==='rect')return {type:'rect',...rectFromDrag(a,b,size),color,stroke};
  if(tool==='arrow'){
    const x1=Math.round(a.x),y1=Math.round(a.y),x2=Math.round(b.x),y2=Math.round(b.y);
    if(x1===x2&&y1===y2)fail('Drag a visible arrow.');
    return {type:'arrow',x1,y1,x2,y2,color,stroke};
  }
  if(tool==='label')return {type:'label',x:Math.min(size.width-1,Math.floor(a.x)),y:Math.min(size.height-1,Math.floor(a.y)),text:labelText(style.text),font,color};
  fail('Unknown drawing tool.');
}
export function arrowGeometry(mark){
  const dx=mark.x2-mark.x1,dy=mark.y2-mark.y1,length=Math.hypot(dx,dy);
  if(!length)fail('Drag a visible arrow.');
  const ux=dx/length,uy=dy/length,head=Math.min(length*.46,mark.stroke*3.1+9);
  return {left:{x:mark.x2-ux*head-uy*head*.57,y:mark.y2-uy*head+ux*head*.57},
          right:{x:mark.x2-ux*head+uy*head*.57,y:mark.y2-uy*head-ux*head*.57}};
}
export function renderOrder(marks){
  return [...marks.filter(m=>m.type!=='cover'),...marks.filter(m=>m.type==='cover')];
}
export function historyPush(history,marks){
  return [...history,marks.map(m=>({...m}))].slice(-LIMITS.history);
}
export function safeName(s){
  return Array.from(String(s??'').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').replace(/[\\/<>:"|?*]/g,'_').trim()).slice(0,160).join('')||'Image';
}
