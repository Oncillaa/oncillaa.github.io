import {COVER_COLOR,arrowGeometry,renderOrder} from './core.mjs';
export function paintMark(ctx,mark,size){
  ctx.save();
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation='source-over';
  if(mark.type==='cover'){
    // Exact integer native-pixel rectangle, fully opaque and always drawn after all annotations.
    ctx.fillStyle=COVER_COLOR;
    ctx.fillRect(mark.x,mark.y,mark.width,mark.height);
  }else if(mark.type==='rect'){
    ctx.strokeStyle=mark.color;ctx.lineWidth=mark.stroke;
    const inset=Math.min(mark.stroke/2,mark.width/2,mark.height/2);
    ctx.strokeRect(mark.x+inset,mark.y+inset,Math.max(0,mark.width-2*inset),Math.max(0,mark.height-2*inset));
  }else if(mark.type==='arrow'){
    const head=arrowGeometry(mark);
    ctx.strokeStyle=mark.color;ctx.fillStyle=mark.color;ctx.lineWidth=mark.stroke;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(mark.x1,mark.y1);ctx.lineTo(mark.x2,mark.y2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(mark.x2,mark.y2);ctx.lineTo(head.left.x,head.left.y);ctx.lineTo(head.right.x,head.right.y);ctx.closePath();ctx.fill();
  }else if(mark.type==='label'){
    const pad=Math.max(3,Math.round(mark.font*.3));
    ctx.font=`700 ${mark.font}px system-ui, sans-serif`;ctx.textBaseline='middle';
    const width=Math.min(size.width,Math.ceil(ctx.measureText(mark.text).width+pad*2));
    const height=Math.min(size.height,Math.ceil(mark.font*1.35+pad));
    const x=Math.min(mark.x,size.width-width),y=Math.min(mark.y,size.height-height);
    ctx.fillStyle='#111b2c';ctx.fillRect(x,y,width,height);
    ctx.fillStyle=mark.color;ctx.fillRect(x,y,Math.min(3,width),height);
    ctx.fillStyle='#f2f7ff';ctx.fillText(mark.text,x+pad,y+height/2,Math.max(1,width-pad*2));
  }
  ctx.restore();
}
export function paintMarks(ctx,marks,size){
  // Covers win even if an arrow or label was added later. Preview and export share this rule.
  for(const mark of renderOrder(marks))paintMark(ctx,mark,size);
}
