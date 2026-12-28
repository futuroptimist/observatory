// Original Kepler crab pixel art. One 16×16 logical grid; no resampling,
// runtime libraries, external artwork or antialiasing. PNG encodes the same
// hard-edged pixels at 16 and 32; SVG groups runs of equal-color pixels.
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {deflateSync} from 'node:zlib';
const palette={
 '.':'00000000',o:'612d39ff',s:'b94b46ff',r:'fa805dff',h:'ffad86ff',
 w:'f7fcf8ff',p:'203047ff',c:'95ebebff',d:'316a76ff',
};
const grid=[
 '................',
 '.....oo..oo.....',
 '....owwoowwo....',
 '....owpowpwo....',
 '.oo..oro.oro..oo',
 'orrs..roor..odco',
 'orrhoorrrroodcco',
 '.ossrrrrrrrrsco.',
 '..orrrcwwrrrso..',
 '.oorrrhwwrrrrsoo',
 'orrsrrrrrrrrsorr',
 '.ossohrrrrhoss.o',
 '.or..osssso..ro.',
 'orr.oos..soo.rro',
 '.o..or....ro..o.',
 '................',
];
if(grid.length!==16||grid.some(r=>r.length!==16||[...r].some(k=>!palette[k])))throw Error('invalid pixel grid');
const svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">','<title>Kepler the crab</title>'];
for(const [k,rgba] of Object.entries(palette)){
 if(k==='.')continue;
 const d=[];
 grid.forEach((row,y)=>{for(let x=0;x<16;){if(row[x]!==k){x++;continue;}let end=x+1;while(row[end]===k)end++;d.push('M'+x+' '+y+'h'+(end-x)+'v1H'+x+'z');x=end;}});
 if(d.length)svg.push('<path fill="#'+rgba.slice(0,6)+'" d="'+d.join('')+'"/>');
}
svg.push('</svg>');
const out=name=>fileURLToPath(new URL('../src/'+name,import.meta.url));
writeFileSync(out('favicon.svg'),svg.join('\n')+'\n');
// Tiny standards-compliant PNG writer; avoids adding a native image dependency.
function crc32(bytes){let c=0xffffffff;for(const byte of bytes){c^=byte;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,bytes){const name=Buffer.from(type),length=Buffer.alloc(4),crc=Buffer.alloc(4);length.writeUInt32BE(bytes.length);crc.writeUInt32BE(crc32(Buffer.concat([name,bytes])));return Buffer.concat([length,name,bytes,crc]);}
export function renderPNG(scale){
 const size=16*scale,head=Buffer.alloc(13);head.writeUInt32BE(size,0);head.writeUInt32BE(size,4);head[8]=8;head[9]=6;
 const raw=Buffer.alloc(size*(size*4+1));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)Buffer.from(palette[grid[Math.floor(y/scale)][Math.floor(x/scale)]],'hex').copy(raw,y*(size*4+1)+1+x*4);
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
for(const scale of [1,2])writeFileSync(out('favicon-'+16*scale+'.png'),renderPNG(scale));
