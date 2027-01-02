// Rows of a page in the order they are read. Parts that stand beside each other become one after the other, each with the
// words, pictures and room to answer that were under it.

/** `block` is a picture, a table or an answer space. Places and sizes are in points.
 * @typedef {{x:number,w:number,text:string,block?:any}} Seg */
/** @typedef {{top:number,bottom:number,page:number,segs:Seg[],rule?:boolean,note?:string,size?:number,title?:boolean,heading?:boolean,full?:boolean}} Row */
/** @typedef {{rows:Row[],end:number,wide:number,missed:string[],over?:{text:string}[],size:number,font:string,page:any,total?:number|null}} Reading */
/** @typedef {{text:string,page?:number,beside?:boolean,blocks?:any[],note?:string,title?:boolean,heading?:boolean,full?:boolean}} Line */

const romans=['i','ii','iii','iv','v','vi','vii','viii','ix','x']
const number=/^(?:[A-Z]\d{1,2}[.):]\s|[A-Z]\([ivx]{1,4}\)|[IVX]{2,5}[.)]\s|(?:question|q)\s*\.?\s*\d{1,3}\b|\d{1,3}\s*[.)](?=\s|$)|\d{1,3}\s*\(?[a-z]\))/i
const marker=/^\(?([a-z]|[A-H]|[ivx]{2,4})(?:\)|\.(?=\s|$))\s*/
const follows=(name,last)=>name.length===1 && last.length===1 && name.charCodeAt(0)===last.charCodeAt(0)+1 || romans.includes(name) && romans.indexOf(name)===romans.indexOf(last)+1 && romans.includes(last)
/** From this much on, empty room was left to write in. */
const room=36,axisNames=/^(?:(?:[xyt]|\\\(\s*(?:[xyt]|\\theta)\s*\\\))\s*)+$/

/** Questions in two columns, one column after the other. Each keeps the room it had under it. @param {Row[]} rows */
function unfold(rows) {
  const out=[],valued=seg=>{
    const found=/^(?:([A-Z])|q(?:uestion)?\s*)?(\d{1,3})\s*[.):](?=\s|$)/i.exec(seg.text||'')
    return found ? (found[1]?.charCodeAt(0)||0)*1000+Number(found[2]) : null
  }
  let moved=0
  for (const page of new Set(rows.map(row=>row.page))) {
    const own=rows.filter(row=>row.page===page).map(row=>({...row,top:row.top+moved,bottom:row.bottom+moved})),starts=own.flatMap(row=>row.segs.flatMap(seg=>valued(seg)===null ? [] : [{row,x:seg.x,value:valued(seg)}]))
    const left=Math.min(...starts.map(start=>start.x)),right=starts.filter(start=>start.x>left+120),x=right[0]?.x
    const from=right[0]?.row.top,last=right.at(-1)?.row.top,inside=row=>row.top>=from-6
    const plain=right.length>1 && right.every(start=>Math.abs(start.x-x)<8) && new Set(starts.map(start=>start.value)).size===starts.length && !own.some(row=>inside(row) && row.top<=last && row.segs.some(seg=>seg.x<x-10 && seg.x+seg.w>x+20))
    if (!plain) {out.push(...own);continue}
    const region=own.filter(inside)
    // What goes right across again, and a heading just over it, comes after both columns.
    let stop=region.findIndex(row=>row.top>last && row.segs.some(seg=>seg.x<x-10 && seg.x+seg.w>x+20))
    if (stop>0 && !region[stop].rule && region[stop-1].segs.every(seg=>!seg.block && seg.x<x-10 && valued(seg)===null) && region[stop-1].top-region[stop-2]?.bottom>14) stop--
    const rest=stop<0 ? [] : region.slice(stop),low=rest[0]?.top??Math.max(...region.map(row=>row.bottom))+24,blocks=[]
    for (const side of [0,1]) {
      let block={value:-1,top:from,rows:[]}
      blocks.push(block)
      for (const row of stop<0 ? region : region.slice(0,stop)) {
        const segs=row.segs.filter(seg=>(seg.x>=x-10)===Boolean(side))
        if (!segs.length) continue
        if (valued(segs[0])!==null) {block={value:valued(segs[0]),top:row.top,rows:[]};blocks.push(block)}
        // A line that reaches the edge of its column goes on in the next one.
        const edge=Math.max(...(stop<0 ? region : region.slice(0,stop)).flatMap(other=>other.segs.filter(seg=>!seg.block && (seg.x>=x-10)===Boolean(side)).map(seg=>seg.x+seg.w)))
        block.rows.push({...row,segs,full:!row.rule && segs.length===1 && segs[0].x+segs[0].w>edge-(edge-(side ? x : left))*.25})
      }
      const mine=blocks.filter(one=>one.side===undefined)
      mine.forEach((one,index)=>Object.assign(one,{side,low:mine[index+1]?.top??low}))
    }
    out.push(...own.filter(row=>!inside(row)))
    let at=from
    for (const block of blocks.filter(one=>one.rows.length).sort((a,b)=>a.value-b.value)) {
      for (const row of block.rows) out.push({...row,top:row.top-block.top+at,bottom:row.bottom-block.top+at})
      at+=block.low-block.top
    }
    const shift=at-low
    out.push(...rest.map(row=>({...row,top:row.top+shift,bottom:row.bottom+shift})))
    moved+=shift
  }
  return {rows:out,moved}
}
/** @param {Row[]} given @param {number} last Where the last page ends. @returns {Line[]} */
export function arrange(given,last) {
  const {rows,moved}=unfold(given),end=last+moved
  /** @type {Line[]} */
  const lines=[]
  /** @type {{x:number,name:string,bottom:number|null,page:number,rule:boolean,lines:Line[]}[]} */
  let columns=[]
  const column=(x,name)=>({x,name,bottom:null,page:0,rule:false,lines:[]})
  let sheet=0
  const leave=(at,top)=>{
    if (at.bottom===null) return
    // Room down to the foot of a page is only what was left there, and a little less lets the question stay on its page.
    const whole=top-at.bottom,gap=at.page && sheet!==at.page && whole>130 ? whole-60 : whole
    if (gap>=(at.rule ? room*1.8 : room)) at.lines.push({text:'',blocks:[{type:'answerSpace',attrs:{kind:'blank',height:Math.round(Math.min(gap,900)*1.2)}}]})
    else if (gap>=11) at.lines.push({text:''})
  }
  const axes=line=>line.blocks?.some(block=>block.attrs?.kind==='axes')
  const close=top=>{
    columns.forEach((at,index)=>{
      if (!at.lines.length) return
      leave(at,top)
      // The names of axes that were drawn are on the new ones already.
      if (at.lines.some(line=>axes(line))) at.lines=at.lines.filter(line=>!axisNames.test(line.text))
      if (!at.lines.length) return
      if (index) at.lines[0].beside=true
      lines.push(...at.lines,{text:''})
    })
    columns=[]
  }
  for (const row of rows) {
    sheet=row.page
    if (row.title || row.heading) close(row.top)
    /** @type {Map<any,Seg[]>} */
    const parts=new Map()
    const give=(at,seg)=>parts.set(at,[...parts.get(at)||[],seg])
    row.segs.forEach((seg,index)=>{
      if (!seg.text && !seg.block) return
      const numbered=!index && !seg.block && number.test(seg.text) && (columns.length<2 || seg.x<columns[0].x+12)
      const rest=numbered ? seg.text.replace(/^\d{1,3}\s*[.)]?\s*/,'') : seg.text,name=seg.block ? '' : marker.exec(rest)?.[1]||'',last=columns.at(-1)
      if (numbered) {
        close(row.top)
        columns=[column(seg.x,name)]
        return give(columns[0],seg)
      }
      if (name) {
        const words={...seg,text:seg.text.replace(marker,found=>found.trim()+' ')}
        if (last?.name && follows(name,last.name) && seg.x>last.x+50) {columns.push(column(seg.x,name));return give(columns.at(-1),words)}
        if (columns.length<2 && !index || seg.x<=columns[0]?.x+12) {
          // A letter inside a part, such as i) under a), stays with it.
          close(row.top)
          columns=[column(seg.x,name)]
          return give(columns[0],words)
        }
      }
      if (columns.length>1) {
        const at=columns.findLast(item=>item.x<=seg.x+25)||columns[0],next=columns[columns.indexOf(at)+1]
        if (!next || row.segs.length>1 || seg.x+seg.w<next.x+60) return give(at,seg)
        // Words right across the page are not in a column any more.
        close(row.top)
      }
      if (!columns.length) columns=[column(seg.x,'')]
      give(columns[0],seg)
    })
    for (const [at,segs] of parts) {
      if (!(row.rule && at.rule)) leave(at,row.top)
      const text=segs.filter(seg=>!seg.block).map(seg=>seg.text).join('    '),blocks=segs.filter(seg=>seg.block).map(seg=>seg.block)
      if (text) at.lines.push({text,page:row.page,...(row.title?{title:true}:{}),...(row.heading?{heading:true}:{}),...(row.full?{full:true}:{}),...(row.note?{note:row.note}:{})})
      // Axes lie over the empty lines that were left for them.
      if (blocks.some(block=>block.attrs?.kind==='axes') && at.lines.at(-1)?.blocks?.[0].attrs?.kind==='blank') at.lines.pop()
      if (blocks.length) at.lines.push({text:'',page:row.page,blocks,...(row.note && !text?{note:row.note}:{})})
      at.bottom=Math.max(at.bottom??0,row.bottom)
      at.rule=Boolean(row.rule)
      at.page=row.page
    }
    if (row.heading) close(row.bottom)
  }
  sheet++
  close(end)
  return lines
}
