export const LIMITS=Object.freeze({fileBytes:12*1024*1024,pixels:4*1024*1024,dimension:4096,marks:256,history:48,text:72});
const fail=message=>{throw Error(message);};
const ascii=(b,o,n)=>String.fromCharCode(...b.subarray(o,o+n));
export function checkDimensions(width,height) {
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>LIMITS.dimension||height>LIMITS.dimension)
    fail('Image dimensions must be 1–4096 px.');
  if(width*height>LIMITS.pixels)fail('Image needs ≤ 4,194,304 pixels.');
}
const table=new Uint32Array(256);
for(let i=0;i<256;i++){
  let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;table[i]=n>>>0;
}
export function crc32(bytes,from=0,to=bytes.length) {
  let n=0xffffffff;
  for(let i=from;i<to;i++)n=table[(n^bytes[i])&255]^(n>>>8);
  return (n^0xffffffff)>>>0;
}
function png(b) {
  const magic=[137,80,78,71,13,10,26,10];
  if(!magic.every((x,i)=>b[i]===x))fail('Malformed PNG header.');
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let i=8,size,seenData=false,dataBytes=0,endedData=false,palette=false,color,depth=0,count=0;
  while(i+12<=b.length){
    if(++count>16384)fail('Too many image chunks.');
    const len=v.getUint32(i,false),tag=ascii(b,i+4,4),p=i+8,end=p+len;
    if(end+4>b.length)fail('Image container is truncated.');
    if(!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(tag))fail('Malformed PNG header.');
    if(count===1&&tag!=='IHDR')fail('Malformed PNG header.');
    if(['acTL','fcTL','fdAT'].includes(tag))fail('Animated images are not supported.');
    if(tag==='IHDR'){
      if(count!==1||len!==13)fail('Malformed PNG header.');
      const width=v.getUint32(p,false),height=v.getUint32(p+4,false);
      checkDimensions(width,height);color=b[p+9];depth=b[p+8];
      const options={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};
      if(!options[color]?.includes(depth)||b[p+10]||b[p+11]||b[p+12]>1)fail('Malformed PNG header.');
      size={width,height};
    }else if(tag==='PLTE'){
      if(seenData||palette||[0,4].includes(color)||len<3||len>768||len%3||(color===3&&len/3>2**depth))fail('Malformed PNG palette.');
      palette=true;
    }else if(tag==='IDAT'){
      if(endedData||(color===3&&!palette))fail('Malformed PNG image data.');
      seenData=true;dataBytes+=len;
    }else if(tag!=='IEND'&&/^[A-Z]/.test(tag))fail('Unknown required PNG chunk.');
    if(tag!=='IDAT'&&seenData)endedData=true;
    if(crc32(b,i+4,end)!==v.getUint32(end,false))fail('Image checksum failed.');
    i=end+4;
    if(tag==='IEND'){
      if(len||!dataBytes||i!==b.length)fail('Malformed PNG end marker.');
      return size;
    }
  }
  fail('Image container is truncated.');
}
function jpeg(b) {
  let i=2,size;
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  const supported=new Set([0xc0,0xc1,0xc2]),frames=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
  while(i<b.length){
    if(b[i++]!==255)fail('Malformed JPEG header.');
    while(b[i]===255)i++;
    const marker=b[i++];
    if(marker===0xda){
      if(!size||i+2>b.length||v.getUint16(i,false)<2||i+v.getUint16(i,false)>b.length||b.at(-2)!==255||b.at(-1)!==0xd9)
        fail('Incomplete JPEG scan.');
      return size;
    }
    if(!Number.isInteger(marker)||marker===0xd9||marker===0xd8||marker===0)fail('Malformed JPEG header.');
    if(marker===1||marker>=0xd0&&marker<=0xd7)continue;
    if(i+2>b.length)fail('Image container is truncated.');
    const len=v.getUint16(i,false);
    if(len<2||i+len>b.length)fail('Image container is truncated.');
    if(frames.has(marker)){
      if(size||!supported.has(marker)||len<8||b[i+2]!==8)fail('Unsupported JPEG frame.');
      const height=v.getUint16(i+3,false),width=v.getUint16(i+5,false),channels=b[i+7];
      if(![1,3,4].includes(channels)||len!==8+channels*3)fail('Malformed JPEG header.');
      checkDimensions(width,height);size={width,height};
    }
    i+=len;
  }
  fail('Incomplete JPEG scan.');
}
function webp(b) {
  if(b.length<20)fail('Malformed WebP header.');
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength),u24=i=>b[i]|b[i+1]<<8|b[i+2]<<16;
  if(v.getUint32(4,true)!==b.length-8)fail('Image container is truncated.');
  let i=12,frame,canvas,count=0;
  while(i+8<=b.length){
    if(++count>16384)fail('Too many image chunks.');
    const tag=ascii(b,i,4),len=v.getUint32(i+4,true),p=i+8,end=p+len+(len&1);
    if(end>b.length)fail('Image container is truncated.');
    if(tag==='ANIM'||tag==='ANMF')fail('Animated images are not supported.');
    if(tag==='VP8X'){
      if(i!==12||len!==10||canvas)fail('Malformed WebP header.');
      if(b[p]&2)fail('Animated images are not supported.');
      canvas={width:u24(p+4)+1,height:u24(p+7)+1};checkDimensions(canvas.width,canvas.height);
    }else if(tag==='VP8 '||tag==='VP8L'){
      if(frame)fail('More than one WebP frame.');
      if(tag==='VP8 '){
        if(len<10||(b[p]&1)||b[p+3]!==157||b[p+4]!==1||b[p+5]!==42)fail('Malformed WebP frame.');
        frame={width:v.getUint16(p+6,true)&0x3fff,height:v.getUint16(p+8,true)&0x3fff};
      }else{
        if(len<5||b[p]!==0x2f)fail('Malformed WebP frame.');
        const bits=v.getUint32(p+1,true);if(bits>>>29)fail('Unsupported WebP frame.');
        frame={width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1};
      }
      checkDimensions(frame.width,frame.height);
    }
    i=end;
  }
  if(i!==b.length||!frame||canvas&&(canvas.width!==frame.width||canvas.height!==frame.height))fail('Malformed WebP frame.');
  return frame;
}
export function inspectFile(bytes) {
  if(!(bytes instanceof Uint8Array)||bytes.length<12)fail('Choose a static PNG, JPEG or WebP.');
  if(bytes.length>LIMITS.fileBytes)fail('Image file exceeds 12 MiB.');
  if(bytes[0]===137&&ascii(bytes,1,3)==='PNG')return {mime:'image/png',format:'PNG',...png(bytes)};
  if(bytes[0]===255&&bytes[1]===216)return {mime:'image/jpeg',format:'JPEG',...jpeg(bytes)};
  if(ascii(bytes,0,4)==='RIFF'&&ascii(bytes,8,4)==='WEBP')return {mime:'image/webp',format:'WebP',...webp(bytes)};
  fail('Choose a static PNG, JPEG or WebP.');
}
export function matchDecoded(header,width,height) {
  checkDimensions(width,height);
  if(!((header.width===width&&header.height===height)||(header.height===width&&header.width===height)))
    fail('Image dimensions do not match its header.');
}
