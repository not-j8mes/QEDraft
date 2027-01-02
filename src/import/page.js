// One page of a PDF as rows of words. A PDF only says where every sign and line is, so lines of words, powers, fractions,
// tables and lines to write on are worked out from their places here.

import {pieces,toLatex} from '../edit/recognize.js'

/** A piece of text with the left end of its baseline. Everything is in points from the top left. @typedef {{text:string,x:number,y:number,w:number,size:number,top?:number,bottom?:number,made?:boolean}} Item */
/** Something drawn, as the box around it. `slant` when it is not only level and upright lines. @typedef {{x:number,y:number,w:number,h:number,slant?:boolean,root?:number}} Box */

/** Words with some equations already in them, as one equation. */
const asOne=line=>pieces(line).map(({text,latex})=>latex??toLatex(text)).join('')
const over=(a,b,c,d)=>Math.max(0,Math.min(b,d)-Math.max(a,c))
/** Small digits that come out of "Microsoft: Print to PDF" as letters of another alphabet. */
export const readable=text=>text.replace(/[\u0b34-\u0b3d]/g,digit=>String(digit.charCodeAt(0)-0xb34)).replace(/[\ufb00-\ufb06]/g,sign=>sign.normalize('NFKC')).replace(/[˚◦]|(?<=\d\s?)∘/g,'°').replace(/ℎ/g,'h').replaceAll('\0','').replaceAll('\u200b','')

/** Words of one line from left to right, with raised and lowered signs marked. @param {Item[]} items */
export function lineOf(items) {
  const sorted=items.toSorted((a,b)=>a.x-b.x),sizes=new Map()
  for (const item of sorted) if (!item.made) sizes.set(Math.round(item.size*2)/2,(sizes.get(Math.round(item.size*2)/2)||0)+item.text.trim().length+(item.size>9?.5:0))
  const size=[...sizes].sort((a,b)=>b[1]-a[1])[0]?.[0]||sorted[0].size
  // Powers can have more signs than what they are powers of.
  const largest=Math.max(...[...sizes.keys()].filter(value=>value<=size*1.6)),main=largest>size*1.25 && sorted.some(item=>!item.made && item.size<largest*.86 && item.y<(sorted.find(other=>other.size>largest*.9)?.y??0)-largest*.15) ? largest : size
  const level=sorted.filter(item=>!item.made && item.size>=main*.88),middle=level.map(item=>item.y).sort((a,b)=>a-b)[level.length>>1]??sorted[0].y
  let text='',end=null,mode='',held=''
  const flush=()=>{
    if (!mode) return
    const words=held.trim()
    if (words) text=mode==='^' && (/^°$/.test(words) || /^(st|nd|rd|th)$/.test(words)) ? text.trimEnd()+words : `${text.trimEnd()}${mode}(${words})`
    mode=held=''
  }
  for (const item of sorted) {
    const small=!item.made && item.size<main*.86,shift=middle-item.y,now=!small || /^[°'′’"”“.,]+$/.test(item.text.trim()) ? '' : shift>main*.14 ? '^' : shift<-main*.06 ? '_' : ''
    const gap=end===null ? 0 : item.x-end,space=gap>main*.17
    if (now!==mode) {flush();if (space && !now) text+=' ';mode=now}
    else if (space) {if (mode) held+=' ';else text+=' '}
    if (mode) held+=item.text
    else text+=item.text
    end=item.x+item.w
  }
  flush()
  // Equations of Google Docs have a gap after the decimal point.
  return text.replace(/ {2,}/g,' ').replace(/(?<=[=<>≤≥≈+\-−]\s*\d+)\. (?=\d)/g,'.')
}

/** Signs over and under a short line become a fraction, the smallest first. @param {Item[]} items @param {Box[]} level @param {Box[]} marks Short slanted strokes, which can begin a root. */
function buildUp(items,level,marks) {
  let left=items
  const used=new Set()
  for (const bar of level.toSorted((a,b)=>a.w-b.w)) {
    const near=left.filter(item=>item.x>bar.x-4 && item.x+item.w<bar.x+bar.w+4 && !/^[_\s]*$/.test(item.text))
    const size=Math.max(0,...near.filter(item=>Math.abs(item.y-bar.y)<26).map(item=>item.size))||12
    const up=near.filter(item=>(item.bottom??item.y+item.size*.2)<=bar.y+item.size*.3 && bar.y-item.y<size*1.5 && item.y<=bar.y+1),down=near.filter(item=>!up.includes(item) && item.y>bar.y+2 && item.y-bar.y<size*1.9)
    const across=list=>list.length ? Math.max(...list.map(item=>item.x+item.w))-Math.min(...list.map(item=>item.x)) : 0
    const sideways=[...up,...down].some(item=>left.some(other=>other!==item && !near.includes(other) && Math.abs(other.y-item.y)<2 && other.x<bar.x+bar.w+3 && other.x+other.w>bar.x-3))
    if (up.length && down.length && !sideways && Math.max(across(up),across(down))>bar.w*.3-4) {
      const top=Math.min(...up.map(item=>item.top??item.y-item.size*.8)),bottom=Math.max(...down.map(item=>item.bottom??item.y+item.size*.25)),inner=list=>asOne(lineOf(list))
      left=[...left.filter(item=>!up.includes(item) && !down.includes(item)),{text:`\\(\\frac{${inner(up)}}{${inner(down)}}\\)`,x:bar.x,y:bar.y+size*.28,w:bar.w,size,top,bottom,made:true}]
      used.add(bar)
    } else if (!up.length && down.length) {
      // A line right over some signs, with a stroke before it, is a root.
      const tick=marks.find(mark=>Math.abs(mark.x+mark.w-bar.x)<4 && mark.w<16 && mark.h<40 && over(mark.y,mark.y+mark.h,bar.y-3,bar.y+size*1.4)>4),under=down.filter(item=>item.y-item.size-bar.y<4)
      const sign=left.find(item=>item.text.trim().endsWith('√') && Math.abs(item.x+item.w-bar.x)<4 && Math.abs(item.y-down[0].y)<size)
      if (!tick && !sign || !under.length) continue
      const from=tick?.x??bar.x
      if (sign) {const rest=sign.text.trim().slice(0,-1);left=left.flatMap(item=>item!==sign ? [item] : rest ? [{...item,text:rest,w:item.w-item.size*.6}] : [])}
      left=[...left.filter(item=>!under.includes(item)),{text:`\\(\\sqrt{${asOne(lineOf(under))}}\\)`,x:from,y:under[0].y,w:bar.x+bar.w-from,size:under[0].size,top:bar.y,bottom:Math.max(...under.map(item=>item.y+item.size*.25)),made:true}]
      used.add(bar)
      if (tick) used.add(tick)
    }
  }
  // A root can also be drawn in one go, and then it ends with the line over what is under it.
  for (const sign of marks) {
    const under=sign.root===undefined ? [] : left.filter(item=>item.x+item.w/2>sign.root-1 && item.x+item.w/2<sign.x+sign.w+2 && item.y>sign.y && item.y<sign.y+sign.h+4)
    if (!under.length) continue
    left=[...left.filter(item=>!under.includes(item)),{text:`\\(\\sqrt{${asOne(lineOf(under))}}\\)`,x:sign.x,y:under[0].y,w:sign.w,size:under[0].size,top:sign.y,bottom:sign.y+sign.h,made:true}]
    used.add(sign)
  }
  return {items:left,used}
}

/** @param {{items:Item[],lines:Box[],pictures:Box[],width:number,height:number}} page
 * @returns {{rows:import('./arrange.js').Row[],crops:Box[]}} */
export function readPage({items:given,lines:drawn,pictures,width,height}) {
  const level=drawn.filter(line=>!line.slant && line.h<=2.5 && line.w>3),upright=drawn.filter(line=>!line.slant && line.w<=2.5 && line.h>8),other=drawn.filter(line=>line.slant || line.w>2.5 && line.h>2.5)
  // A piece with a gap in it can have another piece in that gap.
  const items=given.map(item=>({...item,text:readable(item.text)})).filter(item=>item.text.trim()).flatMap((item,_,all)=>{
    const words=item.text.trim().split(/\s+/)
    const split=words.length>1 && level.some(line=>line.w<320 && !upright.some(bar=>bar.x>line.x-3 && bar.x<line.x+line.w+3 && bar.y<line.y+3 && bar.y+bar.h>line.y-3) && Math.abs(item.y-line.y)<item.size*1.5 && (line.x+line.w>item.x+2 && line.x+line.w<item.x+item.w-2 || line.x>item.x+2 && line.x<item.x+item.w-2))
    if (words.length<2 || !split && !all.some(other=>other!==item && Math.abs(other.y-item.y)<item.size*.5 && other.x>item.x+1 && other.x<item.x+item.w-1)) return [item]
    const letters=words.join('').length,share=Math.min(item.size*.5,item.w/(letters+words.length-1)),gap=(item.w-letters*share)/(words.length-1)
    let x=item.x
    return words.map(text=>{const own={...item,text,x,w:text.length*share};x+=own.w+gap;return own})
  })
  /** @type {any[]} */
  const rows=[],crops=[]
  const inside=(item,box,edge=1)=>item.x+item.w/2>box.x-edge && item.x+item.w/2<box.x+box.w+edge && item.y-item.size*.35>box.y-edge && item.y-item.size*.35<box.y+box.h+edge
  const block=(box,what)=>rows.push({top:box.y,bottom:box.y+box.h,page:0,segs:[{x:box.x,w:box.w,text:'',block:what}]})

  // Tables: level and upright lines that meet.
  const ruled=new Set(),meets=(a,b)=>a.x<b.x+b.w+3 && a.x+a.w>b.x-3 && a.y<b.y+b.h+3 && a.y+a.h>b.y-3
  const taken=new Set(),dividers=[...upright],boxes=[]
  for (const start of upright) {
    if (ruled.has(start)) continue
    const group=new Set([start])
    for (const line of group) for (const next of [...level,...upright]) if (!group.has(next) && meets(line,next)) group.add(next)
    const edges=(list,key)=>list.map(line=>line[key]).sort((a,b)=>a-b).filter((value,index,all)=>!index || value-all[index-1]>4)
    const flat=[...group].filter(line=>level.includes(line)),tall=[...group].filter(line=>upright.includes(line)),ys=edges(flat,'y'),xs=edges(tall,'x')
    if (ys.length<2 || xs.length<2) continue
    const box={x:xs[0],y:ys[0],w:xs.at(-1)-xs[0],h:ys.at(-1)-ys[0]},held=items.filter(item=>inside(item,box))
    if (flat.reduce((sum,line)=>sum+(Math.abs(line.y-ys[0])<4 ? line.w : 0),0)<box.w*.8 || box.w<40) continue
    group.forEach(line=>ruled.add(line))
    const cells=ys.slice(1).map((low,row)=>xs.slice(1).map((right,column)=>held.filter(item=>inside(item,{x:xs[column],y:ys[row],w:right-xs[column],h:low-ys[row]},0))))
    const words=cells.map(row=>row.map(cell=>cell.length ? rowsOf(cell).map(line=>lineOf(line)).join('\n').trim() : ''))
    // Boxes around parts are only there to keep them apart.
    if (words.flat().filter(text=>/^\(?[a-h][.)]/.test(text)).length>1) continue
    const even=list=>Math.max(...list)-Math.min(...list)<4,steps=list=>list.slice(1).map((value,index)=>value-list[index])
    if (cells.flat().length>35 && held.every(item=>item.text.trim().length<4) && held.length<cells.flat().length*.2 && even(steps(xs)) && even(steps(ys))) {
      // Names of axes around a grid say that it is one to graph on.
      const names=items.filter(item=>/^[xyt]$/.test(item.text.trim()) && inside(item,box,20))
      for (const item of [...held,...names]) taken.add(item)
      block(box,{type:'answerSpace',attrs:{kind:names.length>1 ? 'axes' : 'grid',height:Math.round(box.h*4/3)}})
      continue
    }
    boxes.push(box)
    if (cells.flat().length<2) continue
    held.forEach(item=>taken.add(item))
    block(box,{type:'table',rows:words})
  }

  // Drawings and pictures, with the letters that are on them.
  const fractions=level.filter(line=>!ruled.has(line) && line.w<320),ticks=other.filter(line=>line.root!==undefined || line.w<16 && line.h<40)
  const built=buildUp(items.filter(item=>!taken.has(item)),fractions,ticks)
  // Colour behind words is not a drawing.
  const behind=line=>boxes.some(box=>line.x>box.x-4 && line.y>box.y-4 && line.x+line.w<box.x+box.w+4 && line.y+line.h<box.y+box.h+4) || items.some(item=>item.text.trim().length>13 && inside(item,line))
  let shapes=other.filter(line=>!built.used.has(line) && !behind(line) && !(line.w>width*.9 && line.h>height*.9) && line.w+line.h>12).map(line=>({...line}))
  for (const line of [...level,...upright]) if (!ruled.has(line) && !built.used.has(line) && shapes.some(shape=>meets(shape,line) && shape.w+shape.h>30)) {shapes.push({...line});taken.add(line)}
  for (let again=true;again;) {
    again=false
    joined: for (const one of shapes) for (const two of shapes) if (one!==two && one.x<two.x+two.w+8 && one.x+one.w>two.x-8 && one.y<two.y+two.h+8 && one.y+one.h>two.y-8) {
      const right=Math.max(one.x+one.w,two.x+two.w),bottom=Math.max(one.y+one.h,two.y+two.h)
      one.x=Math.min(one.x,two.x);one.y=Math.min(one.y,two.y);one.w=right-one.x;one.h=bottom-one.y
      shapes=shapes.filter(shape=>shape!==two)
      again=true
      break joined
    }
  }
  const figures=shapes.filter(shape=>shape.w>24 && shape.h>24).map(shape=>{
    // Names and lengths stand just outside a drawing, with nothing beside them.
    const near=built.items.filter(item=>inside(item,shape,26) && /^(?![[(/]?\s*\d+\s*(?:marks?)?[\])]$|\/|\(?[a-h]\)|\d+[.)])[^_]{1,9}$/.test(item.text.trim()) && !built.items.some(other=>other!==item && other.text.trim().length>9 && Math.abs(other.y-item.y)<4 && other.x<item.x+item.w+12 && other.x+other.w>item.x-12))
    const left=Math.min(shape.x-4,...near.map(item=>item.x-3)),top=Math.min(shape.y-4,...near.map(item=>item.y-item.size)),right=Math.max(shape.x+shape.w+4,...near.map(item=>item.x+item.w+3)),bottom=Math.max(shape.y+shape.h+4,...near.map(item=>item.y+item.size*.3))
    return {x:left,y:top,w:right-left,h:bottom-top}
  })
  for (const box of [...pictures.filter(box=>box.w>8 && box.h>6),...figures]) {
    for (const item of built.items) if (inside(item,box) && item.text.length<14) taken.add(item)
    crops.push(box)
    rows.push({top:box.y,bottom:box.y+box.h,page:0,segs:[{x:box.x,w:box.w,text:'',block:{type:'crop',box}}],...(box.h<44 ? {note:'An equation here came in as a picture. Type it as an equation to be able to change it.'} : {})})
  }

  // Lines of words.
  const words=built.items.filter(item=>!taken.has(item))
  for (const line of rowsOf(words)) {
    const sorted=line.toSorted((a,b)=>a.x-b.x),groups=[]
    for (const item of sorted) {
      const last=groups.at(-1),end=last ? Math.max(...last.map(one=>one.x+one.w)) : 0,cut=last && dividers.some(bar=>bar.h>40 && bar.x>end-3 && bar.x<item.x+3 && bar.y<item.y && bar.y+bar.h>item.y-item.size)
      if (!last || item.x-end>Math.max(18,item.size*1.5) || cut) groups.push([item])
      else last.push(item)
    }
    const segs=groups.map(group=>({x:group[0].x,w:Math.max(...group.map(item=>item.x+item.w))-group[0].x,text:lineOf(group).trim()})).filter(seg=>seg.text)
    if (segs.length) rows.push({top:Math.min(...line.map(item=>item.top??item.y-item.size*.8)),bottom:Math.max(...line.map(item=>item.bottom??item.y+item.size*.25)),page:0,size:Math.max(...line.filter(item=>!item.made).map(item=>item.size),0),segs})
  }
  // Long lines that nothing stands on are for writing.
  for (const line of level) {
    if (line.w<110 || upright.some(bar=>bar.h>40 && meets(bar,line)) || ruled.has(line) || built.used.has(line) || taken.has(line) || items.some(item=>item.y<=line.y+1 && line.y-item.y<7 && over(item.x,item.x+item.w,line.x,line.x+line.w)>item.w*.5)) continue
    rows.push({top:line.y-14,bottom:line.y,page:0,rule:true,segs:[{x:line.x,w:line.w,text:'__________'}]})
  }
  // An equation that is a picture comes after the words it stands beside, and after all of a sentence that it stands in.
  rows.sort((a,b)=>a.top-b.top)
  for (const row of rows.filter(row=>row.segs[0].block?.type==='crop')) {
    const [{x,w}]=row.segs,near=rows.filter(other=>other!==row && !other.segs[0].block && !other.rule && other.top+other.bottom>row.top*2 && other.top+other.bottom<(row.top+Math.min(64,row.bottom-row.top))*2 && other.segs[0].x<x),beside=rows.indexOf(near.sort((a,b)=>Math.max(...b.segs.filter(seg=>seg.x<x).map(seg=>seg.x))-Math.max(...a.segs.filter(seg=>seg.x<x).map(seg=>seg.x)))[0])
    if (beside<0) continue
    let last=rows[beside]
    if (last.segs.some(seg=>seg.x+seg.w>x+w) && row.bottom-row.top<44) for (const next of rows.slice(beside+1)) if (!next.segs[0].block && !next.rule && next.top-last.bottom<9 && !/^(?:\d+[.)]|\(?[a-z]\))/.test(next.segs[0].text)) last=next;else if (next!==row) break
    row.top=Math.max(row.top,last.top+.1)
    row.bottom=Math.max(row.bottom,row.top+1)
  }
  rows.sort((a,b)=>a.top-b.top)
  return {rows,crops}
}

/** Items on one line of words together, even when some are raised. @param {Item[]} items @returns {Item[][]} */
function rowsOf(items) {
  const found=[]
  const boxOf=item=>item.made ? [item.y-item.size*.9,item.y+item.size*.3] : [item.y-item.size*.75,item.y+item.size*.2]
  for (const item of items.toSorted((a,b)=>b.size-a.size || a.y-b.y || a.x-b.x)) {
    const [top,bottom]=boxOf(item)
    let best=null,most=0
    for (const row of found) for (const other of row) {
      const [high,low]=boxOf(other),share=over(top,bottom,high,low)/Math.min(bottom-top,low-high),near=Math.max(other.x-item.x-item.w,item.x-other.x-other.w)<item.size*.7
      if (share>(item.size<other.size*.86 && near ? .2 : .6) && share+(near?1:0)>most) {best=row;most=share+(near?1:0)}
    }
    if (best) best.push(item)
    else found.push([item])
  }
  return found
}

/** What is printed on the top and bottom of every page is taken off. @param {{rows:any[],height:number}[]} pages */
export function withoutBands(pages) {
  const largest=Math.max(0,...(pages[0]?.rows||[]).map(row=>row.size||0))
  const seen=new Map(),key=(row,height)=>{
    const place=row.top<84 ? 'top' : row.bottom>height-62 ? 'bottom' : ''
    return place && !row.segs.some(seg=>seg.block && seg.block.type!=='crop') ? place+(row.rule ? 'rule'+Math.round(row.bottom/3) : row.segs.map(seg=>seg.block ? 'picture'+Math.round(seg.w) : seg.text).join('|').replace(/\d+/g,'#')) : ''
  }
  pages.forEach(({rows,height})=>new Set(rows.map(row=>key(row,height))).forEach(name=>{if (name) seen.set(name,(seen.get(name)||0)+1)}))
  const bands={top:[],bottom:[]}
  const left=pages.map(({rows,height},index)=>({rows:rows.filter(row=>{
    const name=key(row,height),lone=name.startsWith('bottom') && /^(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(row.segs[0].text)
    // A name that is over every page stays on the first one.
    if (!index && name.startsWith('top') && row.size===largest && largest>13) return true
    const foot=pages.length<2 && name.startsWith('bottom') && (row.segs.some(seg=>/^page\s*\d+$/i.test(seg.text)) || row.rule && rows.some(other=>other.top>row.bottom-2 && other.segs.some(seg=>/^page\s*\d+$/i.test(seg.text))))
    if (!name || seen.get(name)<2 && !lone && !foot) return true
    if (!row.rule && !bands[name.startsWith('top')?'top':'bottom'].some(item=>item.name===name)) bands[name.startsWith('top')?'top':'bottom'].push({name,row,first:index===0})
    return false
  }),height}))
  return {pages:left,bands}
}
