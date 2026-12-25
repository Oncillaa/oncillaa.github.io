import {LIMITS} from './limits.mjs';
import {inspectPng,checkDimensions} from './png.mjs';
export {LIMITS};

const ascii = (bytes, offset, length) => String.fromCharCode(...bytes.subarray(offset,offset+length));

function JPEG(bytes) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let i=2, header;
  const final=new Set([0xc0,0xc1,0xc2]);
  const frameMarkers=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
  // Scan only the header, never EXIF/IPTC payloads.
  while(i<bytes.length) {
    if(bytes[i++]!==255) throw Error('Malformed JPEG header.');
    while(bytes[i]===255)i++;
    const marker=bytes[i++];
    if(marker===0xda) {
      if(!header) throw Error('JPEG has no supported frame header.');
      // The decoder validates the scan; require a plausible scan and end marker.
      if(i+2>bytes.length || view.getUint16(i,false)<2 || i+view.getUint16(i,false)>bytes.length ||
          bytes.at(-2)!==255 || bytes.at(-1)!==0xd9) throw Error('JPEG scan is incomplete.');
      return header;
    }
    if(marker===0xd9 || marker===0x00 || marker===0xd8 || !Number.isInteger(marker)) throw Error('Malformed JPEG header.');
    if(marker===0x01 || (marker>=0xd0 && marker<=0xd7)) continue;
    if(i+2>bytes.length) throw Error('JPEG header is incomplete.');
    const length=view.getUint16(i,false);
    if(length<2 || i+length>bytes.length) throw Error('JPEG header is incomplete.');
    if(frameMarkers.has(marker)) {
      if(header || !final.has(marker) || length<8 || bytes[i+2]!==8) throw Error('JPEG frame is unsupported.');
      const height=view.getUint16(i+3,false),width=view.getUint16(i+5,false);
      const components=bytes[i+7];
      if(![1,3,4].includes(components) || length!==8+3*components) throw Error('JPEG frame is unsupported.');
      checkDimensions(width,height); header={width,height};
    }
    i+=length;
  }
  throw Error('JPEG has no image scan.');
}
function WebP(bytes) {
  if(bytes.length<20) throw Error('Malformed WebP header.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u24=i=>bytes[i]|bytes[i+1]<<8|bytes[i+2]<<16;
  if(view.getUint32(4,true)!==bytes.length-8) throw Error('WebP container is incomplete.');
  let i=12,extended,frame,chunks=0;
  while(i+8<=bytes.length) {
    if(++chunks>16384) throw Error('Too many WebP chunks.');
    const kind=ascii(bytes,i,4),len=view.getUint32(i+4,true),data=i+8;
    const next=data+len+(len&1);
    if(next>bytes.length)throw Error('WebP container is incomplete.');
    if(kind==='ANIM'||kind==='ANMF')throw Error('Animated images are not supported.');
    if(kind==='VP8X') {
      if(extended || i!==12 || len!==10)throw Error('Malformed WebP header.');
      if(bytes[data]&2)throw Error('Animated images are not supported.');
      extended={width:u24(data+4)+1,height:u24(data+7)+1}; checkDimensions(extended.width,extended.height);
    }
    if(kind==='VP8 ' || kind==='VP8L') {
      if(frame) throw Error('WebP has more than one frame.');
      if(kind==='VP8 ') {
        if(len<10 || (bytes[data]&1) || bytes[data+3]!==157 || bytes[data+4]!==1 || bytes[data+5]!==42)throw Error('Malformed WebP frame.');
        frame={width:view.getUint16(data+6,true)&0x3fff,height:view.getUint16(data+8,true)&0x3fff};
      } else {
        if(len<5||bytes[data]!==0x2f)throw Error('Malformed WebP frame.');
        const bits=view.getUint32(data+1,true);
        if(bits>>>29)throw Error('Unsupported WebP version.');
        frame={width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1};
      }
      checkDimensions(frame.width,frame.height);
    }
    i=next;
  }
  if(i!==bytes.length||!frame)throw Error('WebP has no complete image frame.');
  if(extended && (extended.width!==frame.width||extended.height!==frame.height))throw Error('Inconsistent WebP dimensions.');
  return frame;
}

/** Container preflight to bound allocations before browser decoding. */
export function inspectFile(bytes) {
  if(!(bytes instanceof Uint8Array)||bytes.length<12)throw Error('Choose a static PNG, JPEG or WebP image.');
  if(bytes.length>LIMITS.fileBytes)throw Error('File is larger than 12 MiB.');
  let info;
  if(bytes[0]===137&&ascii(bytes,1,3)==='PNG')info={format:'PNG',mime:'image/png',...inspectPng(bytes)};
  else if(bytes[0]===255&&bytes[1]===216)info={format:'JPEG',mime:'image/jpeg',...JPEG(bytes)};
  else if(ascii(bytes,0,4)==='RIFF'&&ascii(bytes,8,4)==='WEBP')info={format:'WebP',mime:'image/webp',...WebP(bytes)};
  else throw Error('Choose a static PNG, JPEG or WebP image.');
  return info;
}
export function checkDecodedDimensions(header,width,height) {
  checkDimensions(width,height);
  if(!((header.width===width&&header.height===height)||(header.height===width&&header.width===height)))
    throw Error('Decoded image dimensions do not match the header.');
}

export const isPot=n=>Number.isSafeInteger(n)&&n>0&&(n&(n-1))===0;

export function analysePixels(pixels,width,height) {
  checkDimensions(width,height);
  if(!(pixels instanceof Uint8ClampedArray || pixels instanceof Uint8Array)||pixels.length!==width*height*4)
    throw Error('Pixel buffer has an unexpected length.');
  let alphaZero=0,partialAlpha=0,opaque=0,minX=width,maxX=-1,minY=height,maxY=-1;
  const length=width*height;
  for(let i=0;i<length;i++) {
    const a=pixels[i*4+3];
    if(a===0){alphaZero++;continue;}
    if(a===255)opaque++;else partialAlpha++;
    const x=i%width,y=(i-x)/width;
    if(x<minX)minX=x;
    if(x>maxX)maxX=x;
    if(y<minY)minY=y;
    if(y>maxY)maxY=y;
  }
  const visible=opaque+partialAlpha, bounds=visible?{x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1}:null;
  return {
    width,height,powerOfTwo:isPot(width)&&isPot(height),
    alpha:!visible?'transparent':partialAlpha?'translucent':alphaZero?'cutout':'opaque',
    opaquePixels:opaque,transparentPixels:alphaZero,partialAlphaPixels:partialAlpha,visiblePixels:visible,
    coveragePercent: Math.round(visible/length*10000)/100,
    bounds,touchesEdge:!!bounds&&(minX===0||minY===0||maxX===width-1||maxY===height-1),
  };
}
export function safeName(name) {
  return String(name??'').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').replace(/[\\/<>:"|?*]/g,'_').trim().slice(0,160)||'image';
}
export function cleanTag(tag) {
  return String(tag??'').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().slice(0,LIMITS.tag);
}
const fold=s=>String(s??'').toLocaleLowerCase().replace(/ё/g,'е');
export function filterAssets(items,filters={}) {
  const q=fold(filters.query).trim();
  return items.filter(item=>
    (!q||fold(item.name+' '+item.tag).includes(q))&&
    (!filters.format||filters.format==='all'||item.format===filters.format)&&
    (!filters.alpha||filters.alpha==='all'||(filters.alpha==='any'?item.alpha!=='opaque':item.alpha===filters.alpha))&&
    (!filters.geometry||filters.geometry==='all'||(filters.geometry==='npot'?!item.powerOfTwo:item.powerOfTwo))&&
    (!filters.tag||filters.tag==='all'||(filters.tag==='none'?!item.tag:filters.tag.slice(4)===item.tag))
  );
}
export function summary(items) {
  return {
    files:items.length, sourceBytes:items.reduce((sum,i)=>sum+i.sourceBytes,0),
    nonOpaque:items.filter(i=>i.alpha!=='opaque').length,
    nonPowerOfTwo:items.filter(i=>!i.powerOfTwo).length,
  };
}
export function contactLayout(count) {
  if(!Number.isInteger(count)||count<1||count>LIMITS.count)throw Error('Select between 1 and 48 assets.');
  const tileWidth=224,tileHeight=204,margin=24,gap=12,heading=78;
  const cols=Math.min(6,Math.ceil(Math.sqrt(count))),rows=Math.ceil(count/cols);
  return {tileWidth,tileHeight,margin,gap,heading,cols,rows,width:2*margin+cols*tileWidth+(cols-1)*gap,height:heading+margin+rows*tileHeight+(rows-1)*gap};
}
export function makeReport(items) {
  if(!items.length||items.length>LIMITS.count)throw Error('Select between 1 and 48 assets.');
  return {
    schema:'assetinspector.report.v1',summary:summary(items),
    assets:items.map(i=>({
      name:safeName(i.name),format:i.format,sourceBytes:i.sourceBytes,tag:cleanTag(i.tag),
      width:i.width,height:i.height,powerOfTwo:i.powerOfTwo,alpha:i.alpha,
      opaquePixels:i.opaquePixels,transparentPixels:i.transparentPixels,
      partialAlphaPixels:i.partialAlphaPixels,visiblePixels:i.visiblePixels,
      coveragePercent:i.coveragePercent,bounds:i.bounds?{...i.bounds}:null,touchesEdge:i.touchesEdge,
    })),
  };
}
