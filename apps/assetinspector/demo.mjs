// Original geometric UI/game-asset set. No source artwork or remote resources.
const create=(w,h)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas;};
const base=(ctx,color,w,h)=>{ctx.fillStyle=color;ctx.fillRect(0,0,w,h);};
const polygon=(ctx,color,points)=>{ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();};
export function makeDemo() {
  const files=[];
  function asset(name,w,h,tag,draw) {
    const canvas=create(w,h);draw(canvas.getContext('2d'));files.push({name,canvas,tag});
  }
  asset('Dock_panel.png',512,256,'UI',c=>{
    c.fillStyle='#192d48';c.strokeStyle='#7397c2';c.lineWidth=4;c.roundRect(35,38,442,180,13);c.fill();c.stroke();
    c.fillStyle='#9dc4eb';c.fillRect(57,61,169,5);c.fillStyle='#557798';c.fillRect(57,76,101,4);
    for(let i=0;i<3;i++){c.fillStyle='#101d2e';c.fillRect(57+i*135,105,117,82);c.fillStyle=i===1?'#83b1e6':'#42688f';c.fillRect(67+i*135,118,97,5);c.fillStyle='#31506e';c.fillRect(67+i*135,139,52,5);c.fillRect(67+i*135,153,72,5);}
  });
  asset('Steel_tile.png',128,128,'Texture',c=>{
    base(c,'#3b4d62',128,128);
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      c.fillStyle=['#35485c','#43586c','#3e5164','#4a6074'][(x*17+y*11+x*y)%4];c.fillRect(x*16,y*16,16,16);
      c.fillStyle='#27394b';c.fillRect(x*16,y*16,16,1);c.fillRect(x*16,y*16,1,16);c.fillStyle='#6b8095';c.fillRect(x*16+3,y*16+3,1,1);
    }
  });
  asset('Signal_badge.png',96,96,'Sprite',c=>{
    c.fillStyle='#213c65';c.fillRect(16,16,64,64);c.fillStyle='#5e92ca';c.fillRect(22,22,52,52);
    c.fillStyle='#132843';c.fillRect(28,28,40,40);c.fillStyle='#a2d4fb';
    c.fillRect(44,34,8,28);c.fillRect(34,44,28,8);c.fillStyle='#d5efff';c.fillRect(44,44,8,8);
  });
  asset('Relay_glow.png',64,64,'FX',c=>{
    const glow=c.createRadialGradient(32,32,1,32,32,27);glow.addColorStop(0,'#e1f4ffff');glow.addColorStop(.24,'#81b5fecc');glow.addColorStop(.5,'#4884e755');glow.addColorStop(1,'#3873dd00');c.fillStyle=glow;c.fillRect(0,0,64,64);
    c.fillStyle='#ebf5ff';c.fillRect(29,29,6,6);
  });
  asset('Night_horizon.png',320,180,'Backdrop',c=>{
    base(c,'#121d32',320,180);
    c.fillStyle='#47698b';c.fillRect(242,20,20,20);
    polygon(c,'#1c344b',[[0,103],[42,61],[88,104],[127,82],[166,107],[230,57],[320,109],[320,180],[0,180]]);
    polygon(c,'#203d56',[[0,126],[58,93],[105,115],[148,100],[205,132],[269,91],[320,114],[320,180],[0,180]]);
    c.fillStyle='#162c44';c.fillRect(0,139,320,41);c.fillStyle='#24466a';c.fillRect(0,143,320,1);c.fillStyle='#7297b9';c.fillRect(55,151,34,1);c.fillRect(221,162,28,1);
  });
  asset('Crosshair_32.png',32,32,'UI',c=>{
    c.fillStyle='#7faee7';c.fillRect(15,4,2,8);c.fillRect(15,20,2,8);c.fillRect(4,15,8,2);c.fillRect(20,15,8,2);c.fillStyle='#dceeff';c.fillRect(15,15,2,2);
  });
  return files;
}
