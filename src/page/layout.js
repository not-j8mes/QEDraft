// Divides the test into pages. The whole test stays one column that can be written in. Where a page ends, a gap as tall as
// the margins is put into that column, so everything after it lies on the next sheet. Print shows the same column through
// a window for each page, so it cannot come out differently.
import {Extension} from '@tiptap/core'
import {Plugin,PluginKey} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {TableMap} from '@tiptap/pm/tables'
import {papers} from '../model/file.js'
import {drawMath,factsOf} from './views.js'

/** The space between two sheets on the screen. */
export const between=24
const edge=36,bandGap=12
const pixels=value=>parseFloat(value)||0
const element=(tag,className='')=>{
  const node=document.createElement(tag)
  node.className=className
  return node
}

/** `raw` is how tall a gap should be, and `room` is how tall it is once the borders around it are taken into account.
 * @typedef {{pos:number,kind:string,raw:number,room:number,columns?:number,top:number,page:number,piece?:number}} Gap */
/** @typedef {{start:number,top:number,inside?:boolean}} Start Where a page begins: in the document, and in the column. */
const key=new PluginKey('layout')
const empty={gaps:[],wide:[],pieces:[],shifts:[],away:[],shown:DecorationSet.empty}
function drawGap(gap) {
  const dom=element(gap.kind==='row' ? 'tr' : gap.kind==='line' ? 'span' : 'div','gap gap-'+gap.kind)
  dom.contentEditable='false'
  dom.dataset.page=String(gap.page)
  if (gap.kind==='row') {
    const cell=document.createElement('td')
    cell.colSpan=gap.columns||1
    dom.append(cell)
  }
  dom.style.height=gap.room+'px'
  return dom
}
function draw(doc,{gaps,wide,pieces,shifts,away}) {
  const shown=[]
  for (const gap of gaps) if (gap.kind!=='space')
    shown.push(Decoration.widget(gap.pos,()=>drawGap(gap),{side:-1,key:`gap-${gap.page}-${gap.kind}`,ignoreSelection:true}))
  for (const {from,to} of wide) shown.push(Decoration.node(from,to,{class:'wide'}))
  for (const {from,to} of away) shown.push(Decoration.node(from,to,{class:'away'}))
  for (const {from,to,parts} of pieces) shown.push(Decoration.node(from,to,{},{pieces:parts}))
  for (const {from,to,kind,dx,dy} of shifts) {
    const attrs={class:{block:'shift',line:'shift-line',label:'shift-label'}[kind],style:`--dx:${dx}px;--dy:${dy}px`}
    shown.push(kind==='line' ? Decoration.inline(from,to,attrs) : Decoration.node(from,to,attrs))
  }
  return DecorationSet.create(doc,shown)
}
export const Layout=Extension.create({
  name:'layout',
  addProseMirrorPlugins:()=>[new Plugin({key,
    state:{
      init:()=>empty,
      apply(tr,old) {
        const next=tr.getMeta(key)
        if (next) return {...next,shown:draw(tr.doc,next)}
        return tr.docChanged ? {...old,shown:old.shown.map(tr.mapping,tr.doc)} : old
      },
    },
    props:{decorations:state=>key.getState(state).shown},
  })],
})

const holds=(node,type)=>{
  let found=false
  node.descendants(child=>{
    if (child.type.name===type) found=true
    return !found
  })
  return found
}
/** Whether something belongs with what comes after it, and should not be left at the bottom of a page without it. */
function staysWith(node,next) {
  const type=node.type.name,after=next.type.name
  return type==='section' || type==='heading' || node.attrs.keepWithNext===true ||
    node.isTextblock && ['diagram','image','answerSpace','mathBlock'].includes(after)
}

/**
 * @typedef {{pages:{number:number,questions:string[],begins:string[],marks:number,room:number}[],current:number,moved:any[],overflows:any[],revision:number,focused:string}} Pages
 * @param {{editor:any,canvas:HTMLElement,stage:HTMLElement,scaled:HTMLElement,sheets:HTMLElement,bands:HTMLElement,print:HTMLElement,getTest:()=>any,
 *   drawBand:(which:'header'|'footer',page:number,pages:number)=>HTMLElement,changed:(pages:Pages)=>void}} options
 */
export function createPages({editor,canvas,stage,scaled,sheets,bands,print,getTest,drawBand,changed}) {
  const {view}=editor
  const root=view.dom
  const paper=document.createElement('style')
  document.head.append(paper)
  let zoom=1,across=1,beside=1,focused='',frame=0,revision=0,current=1,arrived=-1
  let width=816,height=1056,top=72,bottom=72
  /** @type {Start[]} */
  let starts=[{start:0,top:0}]
  let lastLayout='',lastDoc=null,tops=[]
  let moved=[],overflows=[],rooms=[]
  /** @type {Pages} */
  let snapshot={pages:[],current:1,moved:[],overflows:[],revision:0,focused:''}
  const step=()=>height+between
  const placeOf=page=>({left:page%across*(width+between),top:Math.floor(page/across)*step()})

  /** The size of the paper and its margins. A header or footer that needs more than its margin gets it. */
  function measurePaper() {
    const {page,style}=getTest()
    const size=papers[page.paper]
    ;[width,height]=page.landscape ? [size[1],size[0]] : size
    const room=which=>{
      const band=drawBand(which,2,2)
      band.style.visibility='hidden'
      bands.append(band)
      const needed=band.textContent.trim() ? edge+band.offsetHeight+bandGap : 0
      band.remove()
      return needed
    }
    // For the whole window, because copies of pages are also shown beside the page and in dialogs.
    const {style:shared}=document.documentElement,set=(name,value)=>{if (shared.getPropertyValue(name)!==value) shared.setProperty(name,value)}
    for (const [name,value] of Object.entries({'--pw':width+'px','--ph':height+'px','--mr':page.right+'px','--ml':page.left+'px','--band-edge':edge+'px',
      '--font':`"${style.font}"`,'--size':style.size+'pt','--question-gap':style.questionGap+'px','--part-gap':style.partGap+'px',
      '--label-weight':style.boldNumbers?700:400,'--mark-weight':style.boldMarks?700:400})) set(name,value)
    top=Math.max(page.top,room('header'))
    bottom=Math.max(page.bottom,room('footer'))
    // However large the margins are, a page keeps an inch to write on.
    const most=height-96
    if (top+bottom>most) [top,bottom]=[top,bottom].map(value=>value*most/(top+bottom))
    for (const [name,value] of Object.entries({'--mt':top+'px','--mb':bottom+'px','--body':height-top-bottom+'px'})) set(name,value)
    paper.textContent=`@page { size: ${width/96}in ${height/96}in; margin: 0; }`
  }
  const base=()=>root.getBoundingClientRect().top+top*zoom
  function measure(node,pos,from) {
    const dom=view.nodeDOM(pos)
    if (!(dom instanceof HTMLElement)) return null
    const box=dom.getBoundingClientRect(),style=getComputedStyle(dom)
    const before=pixels(style.marginTop),start=(box.top-from)/zoom
    return {node,pos,dom,top:start,bottom:(box.bottom-from)/zoom,height:box.height/zoom,at:{pos,top:start-before,kind:'block'}}
  }
  const children=(node,start,from)=>{
    const found=[]
    node.forEach((child,offset)=>{const block=measure(child,start+offset,from);if (block) found.push(block)})
    return found
  }
  /** The lines of a paragraph, from the boxes of its words and equations. */
  function linesOf({node,pos},from) {
    const boxes=[]
    node.forEach((child,offset)=>{
      const start=pos+1+offset
      if (child.isText) {
        const range=document.createRange(),a=view.domAtPos(start,1),b=view.domAtPos(start+child.nodeSize,-1)
        range.setStart(a.node,a.offset)
        range.setEnd(b.node,b.offset)
        boxes.push(...[...range.getClientRects()].filter(box=>box.height>0))
      } else {
        const dom=view.nodeDOM(start)
        if (dom instanceof HTMLElement && dom.getClientRects().length) boxes.push(dom.getBoundingClientRect())
      }
    })
    const lines=[]
    for (const box of boxes.sort((a,b)=>a.top-b.top)) {
      const line=lines.at(-1),shared=line ? Math.min(line.bottom,box.bottom)-box.top : 0
      if (line && shared>Math.min(line.bottom-line.top,box.height)*.5) line.bottom=Math.max(line.bottom,box.bottom)
      else lines.push({top:box.top,bottom:box.bottom})
    }
    return lines.map(line=>({top:(line.top-from)/zoom,bottom:(line.bottom-from)/zoom}))
  }
  /** Where in the document the line begins whose top is at `y`. */
  function offsetAt({node,pos},y,from) {
    let low=0,high=node.content.size
    while (low<high) {
      const middle=(low+high)>>1,{node:dom,offset}=view.domAtPos(pos+1+middle,1)
      const range=document.createRange()
      range.setStart(dom,offset)
      const end=view.domAtPos(Math.min(pos+2+middle,pos+1+node.content.size),-1)
      range.setEnd(end.node,end.offset)
      const box=[...range.getClientRects()].find(item=>item.height>0)
      if (box && ((box.top+box.bottom)/2-from)/zoom<y) low=middle+1
      else high=middle
    }
    return pos+1+low
  }
  /** How far the first line of a question is below its top, which a tall fraction can make a lot. */
  function firstBaseline(content,ascent) {
    let item=content.firstElementChild
    if (content.parentElement.matches('.bare')) return firstBaseline(content.querySelector('.question-content'),ascent)
    if (item?.matches('ul,ol')) item=item.querySelector('p')
    if (!item) return null
    const first=item.matches('.math-block') ? item : [...item.childNodes].find(node=>node instanceof Text ? node.length : !node.matches('br,img,.gap'))
    if (!first) return null
    const strut=first instanceof HTMLElement && (first.shadowRoot||first.querySelector('math-field')?.shadowRoot||first).querySelector('.ML__strut')
    if (strut) return strut.getBoundingClientRect().bottom/zoom-ascent
    if (!item.matches('p,h1,h2,h3')) return null
    const range=document.createRange()
    range.selectNodeContents(first)
    const box=range.getClientRects()[0]
    return box ? box.top/zoom : null
  }
  // Numbers and marks stand on the same line as the first words, and a long number makes more room for itself.
  function alignLabels() {
    const context=/** @type {any} */(document.createElement('canvas').getContext('2d'))
    const found=[...root.querySelectorAll('.question')].filter(dom=>dom.offsetParent).map(dom=>{
      const label=dom.querySelector(':scope > .question-label'),style=getComputedStyle(label)
      context.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const ascent=context.measureText('1').fontBoundingBoxAscent
      const range=document.createRange()
      range.selectNodeContents(label)
      const start=range.getBoundingClientRect().top/zoom-pixels(dom.style.getPropertyValue('--drop'))
      const line=firstBaseline(dom.querySelector(':scope > .question-content'),ascent)
      return {dom,drop:line===null ? 0 : Math.max(0,Math.round((line-start)*4)/4),needed:label.offsetWidth+pixels(style.fontSize)*.4,ruled:dom.parentElement.matches('.ruled')}
    })
    for (const {dom,drop,needed,ruled} of found) {
      const usual=pixels(getComputedStyle(dom).fontSize)*2.35
      const set=(name,value)=>{if (dom.style.getPropertyValue(name)!==value) dom.style.setProperty(name,value)}
      set('--drop',drop ? drop+'px' : '')
      set('--label-room',needed>usual && !ruled ? needed+'px' : '')
    }
  }
  // A row of parts that is too tall for a page cannot stay beside each other. Its parts go below each other instead.
  function findWide(doc,body,from) {
    const wide=[]
    doc.descendants((node,pos)=>{
      if (node.type.name==='parts' && node.attrs.columns>1) {
        const cells=children(node,pos+1,from)
        for (let at=0;at<cells.length;at+=node.attrs.columns) {
          const row=cells.slice(at,at+node.attrs.columns)
          if (Math.max(...row.map(cell=>cell.bottom))-Math.min(...row.map(cell=>cell.top))>body+.5 || row.some(cell=>holds(cell.node,'pageBreak')))
            for (const {pos,node} of row) wide.push({from:pos,to:pos+node.nodeSize})
        }
      }
      return !node.isTextblock
    })
    return wide
  }
  function divide(doc) {
    const body=height-top-bottom,from=base()
    /** @type {Start[]} */
    const pages=[{start:0,top:0}]
    /** @type {Gap[]} */
    const gaps=[]
    const pieces=[]
    let origin=0,filled=false,pending=false,loose=false
    // In a question that may go on on the next page, so may the room for its answer. Axes stay whole.
    const splits=node=>loose && node.type.name==='answerSpace' && node.attrs.kind!=='axes'
    moved=[]
    overflows=[]
    const isWide=new Set(key.getState(editor.state).wide.map(item=>item.from))
    function turn(at,inside=false) {
      const raw=step()-(at.top-origin)
      gaps.push({...at,page:pages.length,raw,room:raw})
      pages.push({start:at.pos,top:at.top,inside})
      origin=at.top
      filled=pending=false
    }
    const overflow=(block,by)=>overflows.push({pos:block.pos,page:pages.length,by})
    function splitText(block,at) {
      const lines=linesOf(block,from)
      if (lines.length<2) return false
      let first=0
      for (let index=0;index<lines.length;index++) {
        if (lines[index].bottom-origin<=body+.5) continue
        if (index===first) {
          if (!filled || first) return first>0
          turn(at)
          index--
          continue
        }
        turn({pos:offsetAt(block,lines[index].top,from),top:lines[index].top,kind:'line'})
        first=index
      }
      filled=true
      return true
    }
    function splitTable(block,at) {
      const wrapper=view.nodeDOM(block.pos)
      const rows=[...wrapper.querySelectorAll(':scope > table > tbody > tr:not(.gap), :scope > tbody > tr:not(.gap)')]
      if (rows.length<2) return false
      const columns=TableMap.get(block.node).width
      let through=0,start=block.pos+1,open=null
      block.node.forEach((row,offset,index)=>{
        const box=rows[index].getBoundingClientRect()
        // Rows that share a tall cell stay on one page.
        open??={pos:start+offset,top:(box.top-from)/zoom,index}
        row.forEach(cell=>{through=Math.max(through,index+(cell.attrs.rowspan||1)-1)})
        if (index<through) return
        const end=(box.bottom-from)/zoom
        if (end-origin>body+.5) {
          if (open.index) turn({pos:open.pos,top:open.top,kind:'row',columns})
          else if (filled) turn(at)
          if (end-origin>body+.5) overflow(block,end-origin-body)
        }
        filled=true
        open=null
      })
      return true
    }
    function splitSpace(block,at) {
      const size=block.node.attrs.height,unit={lines:24,grid:16}[block.node.attrs.kind]||1
      const parts=[]
      let used=0
      while (used<size) {
        const room=body-(block.top+used-origin)
        if (!used && filled && room<60) {turn(at);continue}
        const length=size-used<=room+.5 ? size-used : Math.max(unit,Math.floor(room/unit)*unit)
        parts.push({height:length})
        used+=length
        if (used<size) {
          turn({pos:block.pos,top:block.top+used,kind:'space',piece:parts.length-1},true)
          parts.at(-1).next=pages.length-1
        }
      }
      filled=true
      pieces.push({from:block.pos,to:block.pos+block.node.nodeSize,parts})
    }
    function placeParts(block,at) {
      const cells=children(block.node,block.pos+1,from)
      for (let index=0;index<cells.length;) {
        const beside=isWide.has(cells[index].pos) ? 1 : block.node.attrs.columns
        const row=cells.slice(index,index+beside),start=index ? {...cells[index].at,kind:'grid'} : at
        if (row.length===1) place(row[0],start)
        else {
          if (pending) turn(start)
          if (Math.max(...row.map(cell=>cell.bottom))-origin>body+.5 && filled) turn(start)
          filled=true
        }
        index+=beside
      }
    }
    function placeAll(blocks,at) {
      blocks.forEach((block,index)=>{
        const start=index ? block.at : at||block.at
        let last=index
        while (last+1<blocks.length && staysWith(blocks[last].node,blocks[last+1].node)) last++
        if (last>index && filled && !pending) {
          const end=splits(blocks[last].node) ? Math.min(blocks[last].bottom,blocks[last].top+72) : blocks[last].bottom
          if (end-origin>body+.5 && end-start.top<=body+.5) turn(start)
        }
        place(block,start)
      })
    }
    function place(block,at) {
      const {node}=block,type=node.type.name,question=type==='question'
      if (pending) turn(at)
      if (type==='pageBreak') {pending=true;return}
      if (question && node.attrs.newPage && filled) turn(at)
      const over=block.bottom-origin-body,forced=!node.isLeaf && !node.isTextblock && holds(node,'pageBreak')
      if (over<=.5 && !forced) {filled=true;return}
      const tall=block.bottom-at.top>body+.5
      if (!tall && !forced && !(question && !node.attrs.keep) && !splits(node)) {
        if (filled) {
          // Room that is left over because a whole question went to the next page. The teacher can see why.
          if (question && node.attrs.id && at.pos===block.pos) moved.push({id:node.attrs.id,page:pages.length,short:over,left:body-(at.top-origin)})
          turn(at)
        }
        filled=true
        return
      }
      if (question || ['bulletList','orderedList','listItem'].includes(type)) {
        const was=loose
        if (question) loose=!node.attrs.keep
        placeAll(children(node,block.pos+1,from),at)
        loose=was
        filled=true
      } else if (type==='parts') placeParts(block,at)
      else if (type==='table' && splitTable(block,at)) return
      else if (type==='answerSpace') splitSpace(block,at)
      else if (node.isTextblock && splitText(block,at)) return
      else {
        if (filled) turn(at)
        filled=true
        if (block.bottom-origin>body+.5) overflow(block,block.bottom-origin-body)
      }
    }
    placeAll(children(doc,0,from),null)
    if (pending) turn({pos:doc.content.size,top:root.scrollHeight,kind:'block'})
    // What is left below the last thing on each page.
    const last=children(doc,0,from).at(-1)
    rooms=pages.map((page,index)=>Math.max(0,body-((index+1<pages.length ? pages[index+1].top : last?.bottom??0)-page.top)))
    return {pages,gaps,pieces}
  }
  /** With two pages beside each other, everything on a page is drawn where its sheet is. Nothing in the column moves. */
  function shiftsOf(doc,pages,pieces) {
    const shifts=[],by=page=>({dx:placeOf(page).left,dy:placeOf(page).top-page*step()})
    const pageAt=pos=>{
      let page=0
      while (page+1<pages.length && (pages[page+1].start<pos || pages[page+1].start===pos && !pages[page+1].inside)) page++
      return page
    }
    const add=(kind,from,to,page)=>{
      const {dx,dy}=by(page)
      if (dx || dy) shifts.push({kind,from,to,dx,dy})
    }
    const visit=(node,pos)=>{
      const end=pos+node.nodeSize,page=pageAt(pos)
      const inner=pages.flatMap(({start,inside},index)=>start>pos && start<end || inside && start===pos ? [index] : [])
      if (!inner.length) {add('block',pos,end,page);return}
      if (node.type.name==='answerSpace') {
        const parts=pieces.find(item=>item.from===pos)?.parts||[]
        parts.forEach((part,index)=>Object.assign(part,by(page+index)))
      } else if (node.isTextblock) {
        let from=pos+1
        for (const index of [...inner,null]) {
          const to=index===null ? end-1 : pages[index].start
          add('line',from,to,pageAt(from))
          from=to
        }
      } else {
        if (node.type.name==='question') add('label',pos,end,page)
        node.forEach((child,offset)=>visit(child,pos+1+offset))
      }
    }
    doc.forEach((node,offset)=>visit(node,offset))
    return shifts
  }
  const dispatch=next=>{view.dispatch(editor.state.tr.setMeta(key,next).setMeta('addToHistory',false))}
  // Borders and the space between rows add to a gap, so once the gaps are in place they are measured and put right.
  function align(gaps) {
    const from=base(),found=gaps.map(gap=>root.querySelector(`.gap[data-page="${gap.page}"]`))
    gaps.forEach((gap,index)=>{if (found[index]) found[index].style.height=gap.room+'px'})
    const ends=found.map(dom=>dom ? (dom.getBoundingClientRect().bottom-from)/zoom : 0)
    let corrected=0
    gaps.forEach((gap,index)=>{
      const dom=found[index]
      if (!dom) return
      const space=gap.kind==='grid' ? pixels(getComputedStyle(dom.parentElement).rowGap) : 0
      const drift=gap.page*step()-space-(ends[index]+corrected)
      if (Math.abs(drift)<.02) return
      gap.room=Math.max(0,gap.room+drift)
      dom.style.height=gap.room+'px'
      corrected+=drift
    })
  }
  function layout() {
    cancelAnimationFrame(frame)
    frame=0
    if (editor.isDestroyed) return
    measurePaper()
    widen(beside)
    const {doc}=editor.state,scroll={left:canvas.scrollLeft,top:canvas.scrollTop}
    if (focused && !factsOf(editor.state).questions.has(focused)) focused=''
    root.classList.toggle('one-question',Boolean(focused))
    root.classList.add('measuring','narrow')
    // Fit an equation that is wider than its line. Every other one keeps its size.
    for (const dom of root.querySelectorAll('.math:not(.editing),.math-block:not(.editing)')) {
      const art=dom.firstElementChild
      if (!art) continue
      art.style.zoom=''
      const room=dom.closest('p,h1,h2,h3,.math-block')?.clientWidth||0,wanted=art.getBoundingClientRect().width/zoom
      if (room && wanted>room) art.style.zoom=String((room-1)/wanted)
    }
    alignLabels()
    let away=[],wide=[],divided={pages:[{start:0,top:0}],gaps:[],pieces:[]},shifts=[]
    if (focused) {
      doc.forEach((node,pos)=>{
        if (node.attrs.id!==focused) away.push({from:pos,to:pos+node.nodeSize})
      })
      moved=[]
      overflows=[]
    } else {
      wide=findWide(doc,height-top-bottom,base())
      if (JSON.stringify(wide)!==JSON.stringify(key.getState(editor.state).wide)) {
        dispatch({...key.getState(editor.state),wide})
        lastLayout=''
      }
      root.classList.remove('narrow')
      divided=divide(doc)
    }
    const {pages,gaps,pieces}=divided
    for (const {parts,from} of pieces) parts.forEach((part,index)=>{
      const gap=gaps.find(item=>item.kind==='space' && item.pos===from && item.piece===index)
      if (gap) Object.defineProperty(part,'gap',{enumerable:true,get:()=>gap.room})
    })
    starts=pages
    const columns=focused ? 1 : Math.min(across,pages.length)
    if (columns>1) shifts=shiftsOf(doc,pages,pieces)
    root.classList.remove('measuring','narrow')
    const next={gaps,wide,pieces,shifts,away}
    // Two layouts are the same when only the measured height of their gaps differs.
    const signature=JSON.stringify(next,(name,value)=>name==='room' || name==='gap' || name==='top' ? undefined : value)
    if (signature!==lastLayout || doc!==lastDoc) dispatch(next)
    lastLayout=signature
    root.classList.add('unshifted')
    align(key.getState(editor.state).gaps)
    const total=focused ? 0 : pages.length*step()-between
    root.style.minHeight=total+'px'
    const from=root.getBoundingClientRect().top
    tops=[...root.children].map(dom=>dom.classList.contains('gap') ? null : (dom.getBoundingClientRect().top-from)/zoom)
    root.classList.remove('unshifted')
    drawSheets(columns)
    canvas.scrollLeft=scroll.left
    canvas.scrollTop=scroll.top
    lastDoc=doc
    publish()
  }
  /** Makes the column as wide as the sheets beside each other. What is written in it keeps the width of one. */
  function widen(columns) {
    const spread=columns*(width+between)-between
    beside=columns
    scaled.style.width=root.style.width=spread+'px'
    root.style.paddingRight=`calc(var(--mr) + ${spread-width}px)`
    return spread
  }
  function drawSheets(columns) {
    const count=starts.length,rows=Math.ceil(count/columns)
    const spread=widen(columns),deep=focused ? Math.max(360,root.offsetHeight) : rows*step()-between
    scaled.style.transform=`scale(${zoom})`
    stage.style.width=spread*zoom+'px'
    stage.style.height=deep*zoom+'px'
    while (sheets.children.length>count) sheets.lastElementChild?.remove()
    while (sheets.children.length<count) sheets.append(element('div','sheet'))
    ;[...sheets.children].forEach((sheet,page)=>{
      const {left,top}=placeOf(page)
      Object.assign(/** @type {HTMLElement} */(sheet).style,{left:left+'px',top:top+'px',height:(focused ? deep : height)+'px'})
    })
    // A header that is being written in stays where it is.
    if (bands.contains(document.activeElement)) return
    bands.replaceChildren(...focused ? [] : starts.flatMap((_,page)=>/** @type {const} */(['header','footer']).map(which=>{
      const band=drawBand(which,page+1,count),{left,top}=placeOf(page)
      const place=element('div','band-sheet')
      Object.assign(place.style,{left:left+'px',top:top+'px'})
      band.dataset.page=String(page+1)
      place.append(band)
      return place
    })))
  }
  /** The page that something in the document is on, from 1. */
  function pageOf(pos) {
    let page=0
    while (page+1<starts.length && starts[page+1].start<=pos) page++
    return page+1
  }
  function publish() {
    const {doc}=editor.state,facts=factsOf(editor.state)
    const pages=focused && snapshot.pages.length ? snapshot.pages : starts.map((_,index)=>({number:index+1,questions:[],begins:[],marks:0,room:rooms[index]??0}))
    if (!focused) doc.forEach((node,pos)=>{
      if (node.type.name!=='question') return
      const first=pageOf(pos),last=pageOf(pos+node.nodeSize-1)
      pages[first-1].begins.push(node.attrs.id)
      pages[first-1].marks=Number((pages[first-1].marks+(facts.questions.get(node.attrs.id)?.marks||0)).toFixed(6))
      for (let page=first;page<=last;page++) pages[page-1].questions.push(node.attrs.id)
    })
    const where=pos=>{
      const at=doc.resolve(pos)
      for (let depth=at.depth;depth>0;depth--) if (at.node(depth).type.name==='question') return at.node(depth).attrs.id
      return at.nodeAfter?.type.name==='question' ? at.nodeAfter.attrs.id : null
    }
    snapshot={pages,current:Math.min(current,pages.length),moved,overflows:overflows.map(item=>({...item,id:where(item.pos)})),revision:++revision,focused}
    look()
    changed(snapshot)
  }
  /** Works out which page is in the middle of the window. One that was gone to stays the current one until the window moves. */
  function look(event) {
    if (focused || arrived>=0 && Math.abs(canvas.scrollTop-arrived)<2) return
    arrived=-1
    const box=canvas.getBoundingClientRect(),line=(box.top+box.height*.45-stage.getBoundingClientRect().top)/zoom
    const row=Math.max(0,Math.min(Math.ceil(starts.length/across)-1,Math.floor(line/step())))
    const first=row*across,writing=pageOf(editor.state.selection.from)-1
    const page=writing>first && writing<first+across ? writing : first
    if (current===page+1 && snapshot.current===current) return
    current=page+1
    snapshot={...snapshot,current}
    if (event) changed(snapshot)
  }
  const schedule=()=>{if (!frame) frame=requestAnimationFrame(layout)}

  /** A copy of a page, for print and for its small picture. It has nothing in it that belongs to the editor. */
  function copyPage(number) {
    const page=element('section','print-page'),index=number-1,offset=index*step()
    const text=element('div','sheet-text')
    text.lang=root.lang||'en'
    ;[...root.children].forEach((dom,at)=>{
      if (tops[at]===null || !(dom instanceof HTMLElement) || dom.matches('.ProseMirror-gapcursor,.ProseMirror-widget')) return
      const start=tops[at]-offset,next=tops.slice(at+1).find(value=>value!==null)
      if (start>height-bottom+1 || next!==undefined && next-offset<=top+.5) return
      if (next===undefined && start+dom.offsetHeight<=top+.5 && index) return
      const copy=/** @type {HTMLElement} */(dom.cloneNode(true)),place=element('div','placed')
      copy.style.marginTop='0'
      place.style.top=start+'px'
      place.append(copy)
      text.append(place)
    })
    clean(text,number)
    const shown=drawBand('header',number,starts.length),below=drawBand('footer',number,starts.length)
    for (const band of [shown,below]) for (const cell of band.querySelectorAll('[contenteditable]')) cell.removeAttribute('contenteditable')
    page.append(shown,text,below)
    return page
  }
  function clean(text,number) {
    // A question on two pages is copied whole for each of them. What belongs to the other page only keeps its place.
    const first=text.querySelector(`.gap[data-page="${number-1}"]`),last=text.querySelector(`.gap[data-page="${number}"]`)
    for (const dom of text.querySelectorAll('.question-label,.mark,p,h1,h2,h3,li,tr:not(.gap),.section,.math-block,.diagram,.picture,.piece')) {
      const before=first && !dom.contains(first) && first.compareDocumentPosition(dom)&Node.DOCUMENT_POSITION_PRECEDING
      const after=last && !dom.contains(last) && last.compareDocumentPosition(dom)&Node.DOCUMENT_POSITION_FOLLOWING
      if (before || after) dom.style.visibility='hidden'
    }
    for (const dom of [text,...text.querySelectorAll('*')]) {
      dom.removeAttribute('contenteditable')
      dom.removeAttribute('draggable')
      dom.classList.remove('ProseMirror-selectednode','selectedCell','shift','shift-line','shift-label','editing','working')
      if (dom.style?.length) for (const name of ['--dx','--dy']) dom.style.removeProperty(name)
    }
    for (const dom of text.querySelectorAll('math-field')) {
      const holder=dom.closest('.math,.math-block')
      if (holder) drawMath(holder,holder.dataset.latex||'')
    }
    for (const dom of text.querySelectorAll('.column-resize-handle,.ProseMirror-separator,.ProseMirror-trailingBreak:not(:only-child),.page-break')) dom.remove()
    // Patterns are found by name, and the page that is written on has the same names.
    for (const dom of text.querySelectorAll('pattern[id]')) {
      const old=dom.id
      dom.id=`copy-${++copies}`
      for (const user of dom.parentElement.querySelectorAll(`[fill="url(#${old})"]`)) user.setAttribute('fill',`url(#${dom.id})`)
    }
  }
  let copies=0
  /** Puts a true copy of every page where the printer finds them. */
  function preparePrint() {
    const was=focused
    focused=''
    layout()
    print.replaceChildren(...starts.map((_,page)=>copyPage(page+1)))
    if (was) {focused=was;layout()}
  }
  root.addEventListener('load',schedule,true)
  root.addEventListener('asset-ready',schedule)
  canvas.addEventListener('scroll',look,{passive:true})
  document.fonts.addEventListener('loadingdone',schedule)
  document.fonts.ready.then(schedule)
  return {
    layout,schedule,copyPage,preparePrint,pageOf,
    get snapshot() {return snapshot},
    get zoom() {return zoom},
    get across() {return across},
    get size() {return {width,height,top,bottom}},
    /** Whether the pages are behind what was typed last. */
    get waiting() {return Boolean(frame)},
    setZoom(value) {
      if (value===zoom) return
      // What is in the middle of the window stays there.
      const middle=(canvas.scrollTop+canvas.clientHeight/2-stage.offsetTop)/zoom,side=(canvas.scrollLeft+canvas.clientWidth/2-stage.offsetLeft)/zoom
      zoom=value
      drawSheets(focused ? 1 : Math.min(across,starts.length))
      canvas.scrollTop=middle*zoom+stage.offsetTop-canvas.clientHeight/2
      canvas.scrollLeft=side*zoom+stage.offsetLeft-canvas.clientWidth/2
      look()
      changed(snapshot)
    },
    setAcross(value) {across=value;lastLayout='';layout()},
    /** Shows one question by itself, or the whole test again. @param {string} id */
    focus(id) {
      if (focused===id) return
      focused=id
      lastLayout=''
      layout()
    },
    /** Brings a page to the top of the window. */
    goTo(number,smooth=false) {
      const {top}=placeOf(Math.max(0,Math.min(starts.length-1,number-1)))
      canvas.scrollTo({top:stage.offsetTop+top*zoom-16,behavior:smooth ? 'smooth' : 'instant'})
      arrived=canvas.scrollTop
      if (smooth) arrived=-1
      current=number
      snapshot={...snapshot,current}
      changed(snapshot)
    },
    destroy() {
      cancelAnimationFrame(frame)
      paper.remove()
    },
  }
}
