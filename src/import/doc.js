// The words of a Word document from before 2007. Its equations, pictures and look are in a form that cannot be read here.
const mark=[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]
export const isDoc=bytes=>mark.every((value,index)=>bytes[index]===value)
const damaged=()=>new Error('This Word document is damaged and cannot be read.')

/** The files inside the file. @param {Uint8Array} bytes */
function streams(bytes) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),size=1<<view.getUint16(30,true),small=1<<view.getUint16(32,true),per=size/4
  const at=sector=>(sector+1)*size,most=Math.ceil(bytes.length/size)+1
  const table=[]
  const addTable=sector=>{for (let index=0;index<per;index++) table.push(view.getUint32(at(sector)+index*4,true))}
  for (let index=0;index<109;index++) {const sector=view.getUint32(76+index*4,true);if (sector<0xfffffffa) addTable(sector)}
  for (let more=view.getUint32(68,true),turn=0;more<0xfffffffa && turn<most;turn++) {
    for (let index=0;index<per-1;index++) {const sector=view.getUint32(at(more)+index*4,true);if (sector<0xfffffffa) addTable(sector)}
    more=view.getUint32(at(more)+(per-1)*4,true)
  }
  const chain=(first,next,limit)=>{const found=[];for (let sector=first;sector<0xfffffffa && found.length<limit;sector=next[sector]??0xfffffffe) found.push(sector);return found}
  const join=(list,from,length)=>{const all=new Uint8Array(list.length*length);list.forEach((sector,index)=>all.set(from(sector),index*length));return all}
  const read=first=>join(chain(first,table,most),sector=>bytes.subarray(at(sector),at(sector)+size),size)
  const folder=read(view.getUint32(48,true)),entries=new DataView(folder.buffer),tiny=new Uint32Array(read(view.getUint32(60,true)).buffer)
  const found=new Map()
  let pool=new Uint8Array()
  for (let start=0;start+128<=folder.length;start+=128) {
    const length=entries.getUint16(start+64,true),name=new TextDecoder('utf-16le').decode(folder.subarray(start,start+Math.max(0,length-2))),first=entries.getUint32(start+116,true),long=entries.getUint32(start+120,true)
    if (folder[start+66]===5) pool=read(first)
    else if (folder[start+66]===2) found.set(name,()=>(long<view.getUint32(56,true) ? join(chain(first,tiny,pool.length/small+1),sector=>pool.subarray(sector*small,(sector+1)*small),small) : read(first)).subarray(0,long))
  }
  return found
}
/** @param {Uint8Array} bytes @returns {{text:string,missed:boolean}} */
export function readDoc(bytes) {
  let text=''
  try {
    const found=streams(bytes),main=found.get('WordDocument')?.()
    if (!main) throw damaged()
    const view=new DataView(main.buffer,main.byteOffset,main.byteLength),flags=view.getUint16(10,true)
    if (flags&0x100) throw new Error('This Word document has a password. Save a copy without one and choose that.')
    const pieces=found.get(flags&0x200 ? '1Table' : '0Table')?.()
    if (!pieces) throw damaged()
    const list=new DataView(pieces.buffer,pieces.byteOffset,pieces.byteLength),letters=view.getUint32(76,true)
    let at=view.getUint32(0x1a2,true)
    while (pieces[at]===1) at+=3+list.getUint16(at+1,true)
    if (pieces[at]!==2) throw damaged()
    const count=(list.getUint32(at+1,true)-4)/12,wide=new TextDecoder('utf-16le'),narrow=new TextDecoder('windows-1252')
    for (let index=0;index<count;index++) {
      const from=list.getUint32(at+5+index*4,true),to=Math.min(letters,list.getUint32(at+9+index*4,true)),place=list.getUint32(at+5+(count+1)*4+index*8+2,true),length=to-from
      if (length<=0) break
      const start=place&0x3fffffff
      text+=place&0x40000000 ? narrow.decode(main.subarray(start/2,start/2+length)) : wide.decode(main.subarray(start,start+length*2))
    }
  } catch (error) {throw error instanceof RangeError || error instanceof TypeError ? damaged() : error}
  // Signs that Word uses for itself: 1 and 8 stand for an object or a drawing, 7 ends a cell, and 19 to 21 are around a field.
  const sign=code=>String.fromCharCode(code),missed=text.includes(sign(1)) || text.includes(sign(8))
  let words='',quiet=0
  /** Whether the instructions of a field are being read, and not yet the words it shows. @type {boolean[]} */
  const fields=[]
  for (const letter of text.replaceAll(sign(7)+sign(7),'\n')) {
    const code=letter.charCodeAt(0)
    if (code===19) {fields.push(true);quiet++}
    else if (code===20 && fields.at(-1)) {fields[fields.length-1]=false;quiet--}
    else if (code===21 && fields.length) {if (fields.pop()) quiet--}
    else if (!quiet) words+=code===7 ? '\t' : code===30 ? '-' : code>=11 && code<=13 ? '\n' : code<32 && code!==9 && code!==10 ? '' : letter
  }
  return {text:words,missed}
}
