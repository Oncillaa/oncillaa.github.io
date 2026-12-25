// Original screenshot mock-up. All strings and panels are fictional demo data.
export function makeDemo(){
  const c=document.createElement('canvas');c.width=900;c.height=550;
  const x=c.getContext('2d');
  function fill(color,a,b,w,h){x.fillStyle=color;x.fillRect(a,b,w,h);}
  function text(color,font,value,a,b){x.fillStyle=color;x.font=font;x.fillText(value,a,b);}
  function rounded(color,border,a,b,w,h,r=8){x.beginPath();x.roundRect(a,b,w,h,r);x.fillStyle=color;x.fill();if(border){x.strokeStyle=border;x.lineWidth=1;x.stroke();}}
  fill('#101723',0,0,900,550);fill('#192638',0,0,900,50);
  for(const [a,color] of [[22,'#64798c'],[36,'#738ba3'],[50,'#83a0be']]){x.fillStyle=color;x.beginPath();x.arc(a,25,4,0,Math.PI*2);x.fill();}
  text('#d7e8f9','700 13px system-ui','ONYX / RELEASE DESK',72,30);
  text('#8ea6c1','12px monospace','DEMO WORKSPACE',744,29);
  fill('#142132',0,50,174,500);
  text('#89a5c1','bold 10px monospace','WORKSPACE',21,85);
  for(const [i,t] of ['Overview','Builds','Assets','Settings'].entries()){
    if(i===1)rounded('#294663',null,12,100+i*43,150,34,4);
    fill(i===1?'#9cc8f4':'#56728f',25,112+i*43,9,9);
    text(i===1?'#e1efff':'#a0b6cc','13px system-ui',t,45,121+i*43);
  }
  text('#7795af','11px monospace','SYNTHETIC DATA',21,507);
  text('#9eb8d3','11px monospace','BUILD / 08',200,89);
  text('#f0f5fc','800 29px system-ui','Ready for review.',200,127);
  text('#a1b3c9','13px system-ui','Release preview and project information',201,151);
  rounded('#192838','#344e6a',200,174,420,145);
  text('#9cb3cc','bold 11px monospace','BUILD RESULT',216,199);
  fill('#83b9ec',216,211,8,8);text('#e4f2ff','700 23px system-ui','Build passed',234,229);
  text('#829eb8','12px monospace','28 checks complete',217,256);
  fill('#304d6b',216,274,378,8);fill('#83b4df',216,274,378,8);
  rounded('#192838','#344e6a',638,174,237,145);
  text('#9cb3cc','bold 11px monospace','PROJECT NOTES',653,199);
  text('#8ba1bb','12px system-ui','Draft identifier',654,223);
  rounded('#2b4058',null,652,230,207,30,4);
  text('#d8e6f4','bold 13px monospace','SAMPLE-NOTE-042',661,250);
  text('#829eb8','11px system-ui','Fictional placeholder',654,282);
  rounded('#192838','#344e6a',200,337,675,173);
  text('#9cb3cc','bold 11px monospace','ASSET CHECKLIST',216,363);
  for(const [i,[name,v]] of [['Icons','Complete'],['Screenshots','Ready'],['Documentation','Review']].entries()){
    const y=390+i*42;fill('#30445b',216,y+12,642,1);
    fill('#466886',219,y-11,7,7);text('#d4e4f4','13px system-ui',name,237,y-3);
    text('#a7bee1','12px monospace',v,728,y-3);
  }
  return c;
}
export const demoMarks=[
  {id:1,type:'rect',x:207,y:207,width:220,height:57,color:'#65aaf4',stroke:3},
  {id:2,type:'arrow',x1:495,y1:316,x2:420,y2:262,color:'#e9be73',stroke:4},
  {id:3,type:'label',x:440,y:310,text:'Verified preview',font:15,color:'#65aaf4'},
  {id:4,type:'cover',x:657,y:236,width:171,height:20},
];
