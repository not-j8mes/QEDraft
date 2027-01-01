import {runningRegion,runningSettings} from './running.js'
import {TableMap} from '@tiptap/pm/tables'
import {pageSizes} from './model.js'
import {layoutKey} from './extensions.js'

const sheetGap=24
const sheets=document.querySelector('#sheets')
const stage=document.querySelector('.page-stage')
const printRoot=document.createElement('div')
printRoot.id='printRoot'
const measurement=document.createElement('div')
measurement.className='document pagination-measure'
measurement.setAttribute('aria-hidden','true')
const measureRoot=document.createElement('div')
measureRoot.className='print-content'
measurement.append(measureRoot)
document.body.append(printRoot,measurement)
const printStyle=document.createElement('style')
document.head.append(printStyle)

function containsPageBreak(node) {
  let found=false
  node.descendants(child=>{
    if (child.type.name==='pageBreak') found=true
    return !found
  })
  return found
}
const pixels=value=>parseFloat(value)||0
const size=block=>block.before+block.height+block.after
// The space under the last thing on a page is not printed, so it does not have to fit.
const ink=block=>block.before+block.height
const withoutGaps=element=>{
  const clone=element.cloneNode(true)
  clone.querySelectorAll('.pagination-gap').forEach(gap=>gap.remove())
  return clone
}
function renderFragment(fragment) {
  const {block,kind}=fragment
  const {element,node,pos}=block
  if (kind==='whole') return withoutGaps(element)
  const clone=element.cloneNode(false)
  if (!fragment.first) clone.style.marginTop='0'
  if (!fragment.last) clone.style.marginBottom='0'
  if (kind==='work') {
    const artwork=element.cloneNode(true)
    artwork.style.margin='0'
    artwork.style.transform=`translateY(-${fragment.from}px)`
    clone.style.height=fragment.height+'px'
    clone.style.overflow='hidden'
    clone.style.clipPath=''
    if (!fragment.first) clone.classList.add('work-continued')
    clone.append(artwork)
  } else if (kind==='line') {
    const range=document.createRange()
    const widget=offset=>element.querySelector(`.pagination-line[data-position="${pos+1+offset}"]`)
    const start=fragment.from ? widget(fragment.from) : null
    const end=fragment.to<node.content.size ? widget(fragment.to) : null
    if (start) range.setStartAfter(start)
    else range.setStart(element,0)
    if (end) range.setEndBefore(end)
    else range.setEnd(element,element.childNodes.length)
    clone.append(range.cloneContents())
  } else if (kind==='rows') {
    const table=withoutGaps(element)
    const rows=table.querySelectorAll(':scope > table > tbody > tr, :scope > tbody > tr')
    rows.forEach((row,index)=>{
      if (index<fragment.from || index>=fragment.to) row.remove()
    })
    const tableElement=table.matches('table') ? table : table.querySelector('table')
    // The columns are as wide as the words of the whole table make them, on every page that it is on.
    const columns=tableElement.querySelectorAll(':scope > colgroup > col')
    if (columns.length===fragment.widths.length) {
      columns.forEach((column,index)=>{column.style.width=fragment.widths[index]+'px'})
      tableElement.style.width=fragment.widths.reduce((sum,width)=>sum+width,0)+'px'
    }
    if (!fragment.first) {table.style.marginTop='0';tableElement.style.marginTop='0'}
    if (!fragment.last) {table.style.marginBottom='0';tableElement.style.marginBottom='0'}
    return table
  } else {
    let content=clone
    if (kind==='question') {
      if (fragment.first) clone.append(element.querySelector(':scope > .question-label').cloneNode(true))
      content=element.querySelector(':scope > .question-content').cloneNode(false)
      clone.append(content)
    }
    content.append(...fragment.children.map(renderFragment))
  }
  return clone
}
const onScreen=['ProseMirror-selectednode','selectedCell','preview-selected','preview-located','page-shift','shift-line','shift-work','shift-label','shift-table','caret-before','caret-after']
function cleanPrintClone(clone,pageIndex) {
  const clean=node=>{
    node.removeAttribute('contenteditable')
    node.removeAttribute('draggable')
    node.classList.remove(...onScreen)
    for (const name of ['--shift-x','--shift-y','--shown']) node.style.removeProperty(name)
  }
  clean(clone)
  clone.querySelectorAll('[contenteditable],[draggable],'+onScreen.map(name=>'.'+name).join()).forEach(clean)
  clone.querySelectorAll('.pagination-gap,.pagination-line,.column-resize-handle,.ProseMirror-separator').forEach(node=>node.remove())
  clone.querySelectorAll('[id]').forEach(item=>{
    const id=item.id
    item.id=`print-${pageIndex}-${id}`
    clone.querySelectorAll('[fill]').forEach(target=>{
      if (target.getAttribute('fill')===`url(#${id})`) target.setAttribute('fill',`url(#${item.id})`)
    })
  })
  return clone
}

// Drops the space under the last thing on a page. In print it would make the page taller than its paper, and the rest
// of it would come out on a sheet of its own.
function trimEnd(body) {
  let last=body.lastElementChild
  while (last) {
    last.style.marginBottom='0'
    last=last.matches('.question') ? last.querySelector(':scope > .question-content').lastElementChild : last.matches('.assessment-group') ? last.lastElementChild : null
  }
}
// Which questions each page shows, in reading order with the questions that hold them, and which of those began on
// an earlier page. A row of side-by-side parts counts as split only when pieces of it are really on two pages.
function describePages(frames) {
  const begun=new Set(),rowsBegun=new Set()
  return frames.map(({start,fragments},index)=>{
    const questions=new Set(),rows=new Map()
    const visit=(node,pos,owner)=>{
      if (node.type.name==='question' && node.attrs.qeId) questions.add(owner=node.attrs.qeId)
      if (node.type.name==='subquestionRow') rows.set(pos,owner)
      return owner
    }
    const descend=(node,pos,owner)=>{
      const inside=visit(node,pos,owner)
      node.forEach((child,offset)=>descend(child,pos+1+offset,inside))
    }
    const read=(fragment,owner)=>{
      const {block:{node,pos},children}=fragment
      if (!children) return fragment.kind==='whole' ? descend(node,pos,owner) : visit(node,pos,owner)
      const inside=visit(node,pos,owner)
      children.forEach(child=>read(child,inside))
    }
    fragments.forEach(fragment=>read(fragment,null))
    const page={page:index+1,start,questions:[...questions],continues:[...questions].filter(id=>begun.has(id)),
      splitRows:[...rows].filter(([pos,owner])=>owner&&rowsBegun.has(pos)).map(([,owner])=>owner)}
    questions.forEach(id=>begun.add(id))
    for (const pos of rows.keys()) rowsBegun.add(pos)
    return page
  })
}
const edgeItems='.print-content :is(p,h1,h2,h3,img,table,.diagram,.working-space,.question-label,.mark,.equation-inline > .ML__latex,.equation-block > .ML__latex)'
// Finds the question that holds something on the page, and where it comes among the same things in that question.
function ownPlace(element,selector) {
  const owner=element.closest('[data-question-id]')
  const within=owner||element.closest('.ProseMirror')
  const same=[...within?.querySelectorAll(selector)||[]].filter(item=>item.closest('[data-question-id]')===owner)
  return {questionId:owner?.dataset.questionId||null,occurrence:Math.max(0,same.indexOf(element))}
}

/**
 * How far everything on each page is from where it is in the text. The text is one long column, and its pages lie one
 * under the other in it. `placeOf` says where each page is now.
 * @param {any[]} frames @param {(index:number)=>{x:number,y:number}} placeOf
 */
function shiftsOf(frames,placeOf) {
  const shifts=[]
  frames.forEach(({fragments},index)=>{
    const {x,y}=placeOf(index)
    const visit=({block:{pos,node},kind,children,first,last,from,to,height})=>{
      const end=pos+node.nodeSize
      if (children) {
        if (kind==='question' && first) shifts.push({kind:'label',from:pos,to:end,x,y})
        children.forEach(visit)
      } else if (kind==='line') shifts.push({kind,from:pos+1+from,to:pos+1+to,x,y})
      else if (kind==='rows') {
        if (first) shifts.push({kind:'table',from:pos,to:end,x:0,y:0})
        node.forEach((row,offset,at)=>{if (at>=from && at<to) shifts.push({kind:'block',from:pos+1+offset,to:pos+1+offset+row.nodeSize,x,y})})
      } else if (kind==='work') {
        // One block cannot be in two places. What does not fit on its first page is drawn on the sheets after it.
        if (first) shifts.push({kind:last?'block':'work',from:pos,to:end,x,y,clip:last?0:height})
      } else shifts.push({kind:'block',from:pos,to:end,x,y})
    }
    fragments.forEach(visit)
  })
  return shifts
}

/**
 * @param {any} editor
 * @param {(layout:any)=>void} changed Called after the pages are laid out, and when another page comes into view.
 * @param {()=>number} getAcross How many pages are side by side.
 */
export function createPaginator(editor,getPage,getZoom,getFields=()=>({}),changed=()=>{},getAcross=()=>1) {
  // Main questions that did not fit, and by how much: `page` is where one would have begun.
  let shorts=[]
  let frames=[], lastLayout='', frameId=0
  /** @type {{revision:number,currentPage:number,pageCount:number,pages:any[],fits:any[],shorts:{questionId:string,page:number,short:number,tall:boolean}[]}} */
  let snapshot=Object.freeze({revision:0,currentPage:1,pageCount:1,pages:[],fits:[],shorts:[]}),measured=null,signed=''
  let activeLayout={gaps:[],wide:[]},across=1
  let width=816,height=1056,bodyTop=72,bodyBottom=72
  let running=runningSettings(getPage())
  const root=editor.view.dom
  const viewport=root.closest('.workspace')
  function measureRunning(settings,page) {
    measurement.style.width=(width-page.left-page.right)+'px'
    const clearance=pixels(getComputedStyle(measurement).getPropertyValue('--running-gap'))*4/3||12
    const reserve=(region,distance,margin)=>{
      const pageNumbers=new Set([1,2,...Object.keys(settings.pageOverrides||{}).map(Number).filter(Number.isFinite)])
      const candidates=[...pageNumbers].map(number=>runningRegion(settings,region,number,getFields()))
      measureRoot.replaceChildren(...candidates)
      const tallest=Math.max(...candidates.map(node=>node.getBoundingClientRect().height))
      return Math.max(margin,tallest ? distance+tallest+clearance : 0)
    }
    const top=reserve('header',settings.headerDistance,page.top)
    const bottom=reserve('footer',settings.footerDistance,page.bottom)
    measureRoot.replaceChildren()
    return {top,bottom}
  }
  function validateRunning(settings) {
    const {top,bottom}=measureRunning(settings,getPage())
    if (top+bottom>height-96) throw new Error('Leave at least one inch of printable space for the questions.')
  }
  function regions(number) {
    return ['header','footer'].map(region=>{
      const band=runningRegion(running,region,number,{...getFields(),pageCount:frames.length})
      band.querySelectorAll('[contenteditable]').forEach(node=>node.removeAttribute('contenteditable'))
      return band
    })
  }
  // Draws the pages at another size as they are, for every step of a drag. `settings` then lays them out again, which
  // settles the rounding: a few pixels at most.
  function scale() {
    // Set here, only the pages have to be styled again.
    viewport.style.setProperty('--zoom',String(getZoom()/100))
  }
  function settings() {
    const page=getPage()
    ;[width,height]=pageSizes[page.paper]
    if (page.orientation==='Landscape') [width,height]=[height,width]
    running=runningSettings(page)
    const reserved=measureRunning(running,page)
    const factor=Math.min(1,(height-96)/(reserved.top+reserved.bottom))
    bodyTop=reserved.top*factor
    bodyBottom=reserved.bottom*factor
    const style=document.documentElement.style
    for (const [name,value] of Object.entries({pw:width,ph:height,mt:bodyTop,mr:page.right,mb:bodyBottom,ml:page.left}))
      style.setProperty('--'+name,value+'px')
    style.setProperty('--zoom',getZoom()/100)
    viewport?.style.removeProperty('--zoom')
    document.querySelector('#pageHint').textContent=page.paper+' · '+page.orientation
    root.style.tabSize=page.tab+'px'
    measureRoot.style.tabSize=page.tab+'px'
    printStyle.textContent=`@page { size: ${width/96}in ${height/96}in; margin: 0; }`
    schedule()
  }
  /** @type {{page:number,top:number}|null} */
  let wanted=null
  /** Makes this the current page, after the window was moved to it. */
  function arrive(page) {
    wanted={page,top:viewport.scrollTop}
    updateStatus()
  }
  function updateStatus() {
    const {from}=editor.state.selection
    let current=0
    if (viewport) {
      // Where writing happens on the pages, the current one is the one in the middle of the window. A page that was gone to
      // stays the current one until the pages move, because the last pages can be too short to get there.
      const box=viewport.getBoundingClientRect(),line=box.top+(editor.isEditable ? box.height*.45 : 16)
      if (wanted && Math.abs(viewport.scrollTop-wanted.top)<2 && wanted.page<=sheets.children.length) current=wanted.page-1
      else {
        wanted=null
        for (let i=1;i<sheets.children.length;i++) {
          if (sheets.children[i].getBoundingClientRect().top<=line) current=i
        }
        // Of two pages side by side, it is the one that is written on, and otherwise the first.
        if (across>1) {
          const first=current-current%across,writing=frames.findLastIndex(frame=>frame.start<=from)
          current=writing>=first && writing<=current ? writing : first
        }
      }
    } else {
      for (let i=1;i<frames.length;i++) if (frames[i].start<=from) current=i
    }
    if (snapshot.currentPage===current+1) return
    snapshot=Object.freeze({...snapshot,currentPage:current+1})
    changed(snapshot)
  }
  // The revision only moves when the pages themselves change, so zooming keeps the results of a check.
  function publish() {
    const pages=describePages(frames)
    const fits=[]
    for (const holder of root.querySelectorAll('.equation-inline,.equation-block')) {
      const ratio=Number(/** @type {any} */(holder.querySelector(':scope > .ML__latex'))?.style.zoom)
      if (!ratio || ratio>=.995) continue
      const pos=editor.view.posAtDOM(holder,0)
      fits.push({...ownPlace(holder,'.equation-inline,.equation-block'),percent:Math.floor(ratio*100),
        page:Math.max(1,frames.findLastIndex(frame=>frame.start<=pos)+1)})
    }
    const {doc}=editor.state
    const signature=JSON.stringify([frames.map(frame=>frame.start),pages,fits,width,height,bodyTop,bodyBottom,getPage()])
    const revision=snapshot.revision+(doc===measured&&signature===signed?0:1)
    measured=doc
    signed=signature
    snapshot=Object.freeze({revision,currentPage:Math.min(snapshot.currentPage,frames.length),pageCount:frames.length,pages,fits,shorts})
    const before=snapshot
    updateStatus()
    if (snapshot===before) changed(snapshot)
  }
  // Compares what is on each finished page with its margins. The pages have to be on screen for this.
  function findEdges() {
    const found=[]
    const zoom=getZoom()/100,{left,right}=getPage()
    ;[...sheets.children].forEach((sheet,index)=>{
      const frame=sheet.getBoundingClientRect()
      const limits={left,top:bodyTop,right:width-right,bottom:height-bodyBottom}
      for (const item of sheet.querySelectorAll(edgeItems)) {
        const box=item.getBoundingClientRect()
        // Only the visible part of an answer space that continues on another page is on this one.
        if (!box.width || !box.height || item.parentElement.closest('.working-space')) continue
        const at={left:(box.left-frame.left)/zoom,right:(box.right-frame.left)/zoom,top:(box.top-frame.top)/zoom,bottom:(box.bottom-frame.top)/zoom}
        for (const side of ['left','top']) if (at[side]<limits[side]-2) found.push({page:index+1,side,questionId:ownPlace(item,'*').questionId})
        for (const side of ['right','bottom']) if (at[side]>limits[side]+2) found.push({page:index+1,side,questionId:ownPlace(item,'*').questionId})
      }
    })
    return found
  }
  function dispatchLayout(layout) {
    activeLayout=layout
    editor.view.dispatch(editor.state.tr.setMeta(layoutKey,layout).setMeta('addToHistory',false))
  }
  // Return to the preview zoom, then resize each gap so the next page still starts at the top of its sheet.
  function alignGaps(gaps) {
    const widgets=[...root.querySelectorAll('.pagination-gap')]
    const bottoms=()=>{
      const {top}=root.getBoundingClientRect()
      return widgets.map(widget=>widget.getBoundingClientRect().bottom-top)
    }
    widgets.forEach((widget,index)=>{widget.style.height=gaps[index].height+'px'})
    const zoom=getZoom()/100
    const wanted=zoom===1 ? [] : bottoms()
    stage.style.removeProperty('--zoom')
    if (zoom===1) return
    let corrected=0
    bottoms().forEach((bottom,index)=>{
      const drift=wanted[index]-bottom/zoom-corrected
      widgets[index].style.height=Math.max(0,gaps[index].height+drift)+'px'
      corrected+=drift
    })
  }
  function layout() {
    cancelAnimationFrame(frameId)
    const pageBody=height-bodyTop-bodyBottom
    // Browsers round thin borders up at small zooms, which adds up over a long table. Measuring at
    // 100% keeps the printed page breaks the same whatever the window size or preview zoom.
    const zoom=1
    const scroll=viewport && {left:viewport.scrollLeft,top:viewport.scrollTop}
    stage.style.setProperty('--zoom','1')
    // Everything is measured in the one column that it is in the text.
    stage.classList.remove('spread')
    const nextFrames=[{start:0,fragments:[]}]
    const gaps=[]
    let used=0
    let pendingBreak=false
    const wrappers=[]
    const missed=[]
    // Called where a main question is about to leave a page, or is taller than one.
    function miss(block,short,tall=false) {
      const {type,attrs}=block.node
      if (type.name==='question' && attrs.level===1 && attrs.keep && !wrappers.length) missed.push({questionId:attrs.qeId,page:nextFrames.length,short,tall})
    }
    function advance(pos,kind='block',columns=0) {
      // Move an unopened question as a unit so its label travels with its first line.
      const unopened=wrappers.find(wrapper=>wrapper.kind==='question' && !wrapper.started && pos>wrapper.block.pos)
      if (unopened) {
        pos=unopened.block.pos
        kind=unopened.breakKind
        columns=0
        used-=unopened.block.before
      }
      const current=nextFrames.at(-1)
      current.height=height
      gaps.push({pos,height:Math.max(0,current.height+sheetGap-used),kind,columns})
      nextFrames.push({start:pos,fragments:[]})
      wrappers.forEach(wrapper=>{wrapper.fragment=null})
      used=unopened?.block.before||0
      pendingBreak=false
    }
    function append(fragment) {
      let fragments=nextFrames.at(-1).fragments
      for (const wrapper of wrappers) {
        if (!wrapper.fragment) {
          wrapper.fragment={block:wrapper.block,kind:wrapper.kind,children:[],first:!wrapper.started,last:false}
          wrapper.started=true
          fragments.push(wrapper.fragment)
        }
        fragments=wrapper.fragment.children
      }
      fragments.push(fragment)
    }
    function within(block,kind,breakKind,callback) {
      const wrapper={block,kind,breakKind,started:false,fragment:null}
      wrappers.push(wrapper)
      used+=block.before
      callback()
      if (wrapper.fragment) wrapper.fragment.last=true
      used+=block.after
      wrappers.pop()
    }
    function readChildren(parent,parentStart) {
      const blocks=[]
      parent.forEach((node,offset)=>{
        const pos=parentStart+offset
        const element=editor.view.nodeDOM(pos)
        if (!(element instanceof HTMLElement)) return
        const bounds=element.getBoundingClientRect()
        const style=getComputedStyle(element)
        blocks.push({pos,node,element,height:bounds.height/zoom,
          before:pixels(style.marginTop),after:pixels(style.marginBottom)})
      })
      return blocks
    }
    function measureBand(block,children) {
      measurement.style.width=block.element.getBoundingClientRect().width/zoom+'px'
      const band=block.element.cloneNode(false)
      band.classList.remove('pagination-wide')
      band.append(...children.map(child=>{
        const clone=withoutGaps(child.element)
        clone.classList.remove('pagination-wide')
        return clone
      }))
      measureRoot.replaceChildren(band)
      return band.getBoundingClientRect().height
    }
    const oldWidgets=[...root.querySelectorAll('.pagination-gap')]
    oldWidgets.forEach(element=>{element.style.display='none'})
    // Keep ordinary expressions at the configured size, fitting only an indivisible
    // expression that would otherwise extend beyond its entire line or grid cell.
    function fitWideMath() {
      for (const expression of root.querySelectorAll(':is(.equation-inline,.equation-block) > .ML__latex')) {
        expression.style.zoom=''
        const line=expression.closest('p,h1,h2,h3,.equation-block')
        const width=expression.getBoundingClientRect().width
        const mark=line?.matches('[data-assessment-part="marked-equation"],[data-assessment-part="display-equation"]')
          ? line.querySelector('.mark-right') : null
        const available=(line?.getBoundingClientRect().width||0)-(mark?mark.getBoundingClientRect().width+10*zoom:0)
        if (available>0 && width>available) expression.style.zoom=String((available-.5*zoom)/width)
      }
    }
    for (const label of root.querySelectorAll('.question-label')) {
      const question=label.parentElement
      question.style.removeProperty('--label-fit')
      const style=getComputedStyle(question)
      const needed=label.getBoundingClientRect().width/zoom+pixels(style.fontSize)*.4
      if (needed>pixels(style.paddingLeft)) question.style.setProperty('--label-fit',needed+'px')
    }
    fitWideMath()
    const wide=[]
    function findWide(parent,start) {
      for (const block of readChildren(parent,start)) {
        const type=block.node.type.name
        if (!['columns','assessmentGroup','question','subquestionRow','subquestionCell'].includes(type)) continue
        if (type==='subquestionRow') {
          const cells=readChildren(block.node,block.pos+1)
          // A row taller than the page cannot stay intact. Flow its cells sequentially
          // at their assigned widths so the usual text and table break rules still apply.
          if (Math.max(...cells.map(size))>pageBody+.5 || containsPageBreak(block.node))
            wide.push({from:block.pos,to:block.pos+block.node.nodeSize})
        }
        if (block.node.type.name==='columns') for (const child of readChildren(block.node,block.pos+1)) {
          if (child.node.type.name!=='pageBreak' && (containsPageBreak(child.node) || measureBand(block,[child])>pageBody-.5)) {
            wide.push({from:child.pos,to:child.pos+child.node.nodeSize})
          }
        }
        findWide(block.node,block.pos+1)
      }
    }
    findWide(editor.state.doc,0)
    const oldWide=root.querySelectorAll('.pagination-wide').length
    if (wide.length!==oldWide || JSON.stringify(wide)!==JSON.stringify(activeLayout.wide)) {
      dispatchLayout({gaps:[],wide})
      fitWideMath()
    }
    const widePositions=new Set(wide.map(item=>item.from))

    function linePosition(block,offset) {
      const start=editor.view.domAtPos(block.pos+1+offset)
      const end=editor.view.domAtPos(block.pos+2+offset,-1)
      const range=document.createRange()
      range.setStart(start.node,start.offset)
      range.setEnd(end.node,end.offset)
      const rect=[...range.getClientRects()].find(box=>box.height>0)
      return rect ? (rect.top-block.element.getBoundingClientRect().top)/zoom : null
    }
    function splitText(block,breakKind) {
      const length=block.node.content.size
      if (length<2 || !block.node.isTextblock) return false
      const origin=linePosition(block,0)
      if (origin===null) return false
      const lineHeight=pixels(getComputedStyle(block.element).lineHeight)||20
      let from=0,top=0,moved=false
      while (used+block.height-top+(from===0 ? block.before : 0)+block.after>pageBody+.5) {
        const before=from===0 ? block.before : 0
        const limit=top+pageBody-used-before
        let low=from+1,high=length
        while (low<high) {
          const middle=(low+high)>>1
          const line=linePosition(block,middle)
          if (line===null) {low=length;break}
          if (line-origin>limit-lineHeight+.5) high=middle
          else low=middle+1
        }
        const cut=low<length ? linePosition(block,low) : null
        if (cut===null || cut-origin<=top) {
          if (from===0 && used>0 && !moved) {
            advance(block.pos,breakKind)
            moved=true
            continue
          }
          if (from===0) return false
          break
        }
        append({block,kind:'line',from,to:low,first:from===0,last:false})
        used+=before+cut-origin-top
        advance(block.pos+1+low,'line')
        from=low
        top=cut-origin
      }
      if (from===0) return false
      append({block,kind:'line',from,to:length,first:false,last:true})
      used+=block.height-top+block.after
      return true
    }
    function splitTable(block,breakKind) {
      const rows=readChildren(block.node,block.pos+1)
      if (rows.length<2) return false
      const bundles=[]
      let through=0
      rows.forEach((row,index)=>{
        row.node.forEach(cell=>{through=Math.max(through,index+(cell.attrs.rowspan||1)-1)})
        if (index===through) bundles.push(index+1)
      })
      if (!bundles.length) return false
      const bounds=block.element.getBoundingClientRect()
      const head=block.before+Math.max(0,(rows[0].element.getBoundingClientRect().top-bounds.top)/zoom)
      const tail=block.after+Math.max(0,(bounds.bottom-rows.at(-1).element.getBoundingClientRect().bottom)/zoom)
      const columns=TableMap.get(block.node).width
      const whole=rows.find(({node})=>node.childCount===columns)
      const widths=whole ? [...whole.element.children].map(cell=>cell.getBoundingClientRect().width/zoom) : []
      let first=0,start=0,rowUsed=head
      for (const end of bundles) {
        const batch=rows.slice(start,end).reduce((sum,row)=>sum+row.height,0)
        if (used+rowUsed+batch+tail>pageBody+.5) {
          if (first<start) {
            append({block,kind:'rows',widths,from:first,to:start,first:first===0,last:false})
            used+=rowUsed
            advance(rows[start].pos,'row',columns)
            first=start
            rowUsed=0
          } else if (first===0 && used>0) advance(block.pos,breakKind)
        }
        rowUsed+=batch
        start=end
      }
      append({block,kind:'rows',widths,from:first,to:rows.length,first:first===0,last:true})
      used+=rowUsed+tail
      return true
    }
    function splitColumns(block,breakKind) {
      const children=readChildren(block.node,block.pos+1)
      // A whole-column child is laid out as a full-width band when it cannot fit at column width.
      within(block,'columns',breakKind,()=>{
        let start=0
        while (start<children.length) {
          const child=children[start]
          const kind=start===0 ? breakKind : 'column'
          // An initial break belongs outside the wrapper so its first margin stays on the new page.
          const boundary=start===0 ? block.pos : child.pos
          if (pendingBreak) advance(boundary,kind)
          if (child.node.type.name==='pageBreak') {
            pendingBreak=true
            start++
            continue
          }
          if (widePositions.has(child.pos)) {
            place(child,'column')
            start++
            continue
          }
          let end=start+1
          while (end<children.length && !widePositions.has(children[end].pos) && children[end].node.type.name!=='pageBreak') end++
          const limit=end
          const room=pageBody-used
          const heightAt=end=>measureBand(block,children.slice(start,end))
          const firstHeight=heightAt(start+1)
          let lo=start+1,hi=lo,bandHeight=firstHeight
          if (firstHeight<=room+.5) {
            // Probe outward from this page so large sections do not repeatedly clone the entire tail.
            while (hi<limit && bandHeight<=room+.5) {
              lo=hi
              hi=Math.min(limit,start+2*(hi-start))
              bandHeight=heightAt(hi)
            }
            if (bandHeight<=room+.5) lo=hi
            while (lo<hi) {
              const middle=Math.ceil((lo+hi)/2)
              const fitted=heightAt(middle)
              if (fitted<=room+.5) lo=middle
              else hi=middle-1
            }
            bandHeight=heightAt(lo)
          }
          const band=children.slice(start,lo)
          if (bandHeight>room+.5 && used>0) {
            advance(boundary,kind)
            // Re-evaluate the whole band against the new page's available height.
            continue
          }
          for (const item of band) append({block:item,kind:'whole'})
          used+=bandHeight
          start=lo
          if (start<limit) advance(children[start].pos,'column')
        }
      })
    }
    function splitWork(block,breakKind) {
      const workHeight=pixels(block.element.style.height)||block.height
      let from=0
      while (from<workHeight) {
        const before=from===0?block.before:0
        const remaining=workHeight-from
        const room=pageBody-used-before
        const last=remaining+block.after<=room+.5
        const length=last?remaining:Math.min(remaining,Math.floor(room))
        if (length<12 && !last && used>before) {
          advance(block.pos,breakKind)
          continue
        }
        append({block,kind:'work',from,height:length,first:from===0,last})
        used+=before+length+(last?block.after:0)
        from+=length
        if (!last && from<workHeight) advance(block.pos+block.node.nodeSize,breakKind)
      }
    }
    function place(block,breakKind='block') {
      const type=block.node.type.name
      if (pendingBreak) advance(block.pos,breakKind)
      if (type==='pageBreak') {pendingBreak=true;return}
      const height=size(block)
      const oversized=ink(block)>pageBody+.5
      if (oversized) miss(block,ink(block)-pageBody,true)
      if (type==='columns' && (oversized || readChildren(block.node,block.pos+1).some(child=>child.node.type.name==='pageBreak' || widePositions.has(child.pos)))) {
        splitColumns(block,breakKind)
        return
      }
      if (type==='subquestionRow' && widePositions.has(block.pos)) {
        within(block,type,breakKind,()=>placeChildren(readChildren(block.node,block.pos+1),'block'))
        return
      }
      if ((type==='question' || type==='assessmentGroup' || type==='subquestionCell') && (oversized || containsPageBreak(block.node) ||
          (type==='question' && !block.node.attrs.keep && used>0 && used+ink(block)>pageBody+.5 && block.node.childCount>1))) {
        within(block,type,breakKind,()=>placeChildren(readChildren(block.node,block.pos+1),'block'))
        return
      }
      if (oversized && type==='workingSpace') {splitWork(block,breakKind);return}
      if (oversized && type==='table' && splitTable(block,breakKind)) return
      if (oversized && splitText(block,breakKind)) return
      if (used>0 && used+ink(block)>pageBody+.5) {
        miss(block,used+ink(block)-pageBody)
        advance(block.pos,breakKind)
      }
      append({block,kind:'whole'})
      used+=height
    }
    function placeChildren(blocks,breakKind='block') {
      for (let i=0;i<blocks.length;i++) {
        const block=blocks[i]
        let groupSize=size(block),nextIndex=i
        while (nextIndex+1<blocks.length) {
          const current=blocks[nextIndex]
          const next=blocks[nextIndex+1]
          if (!current.node.attrs.keepWithNext && !['diagram','image'].includes(next.node.type.name) && !(current.node.type.name==='question' &&
              next.node.type.name==='question' && current.node.attrs.level<next.node.attrs.level)) break
          groupSize+=size(next)
          nextIndex++
        }
        const groupInk=groupSize-blocks[nextIndex].after
        if (used>0 && groupInk<=pageBody && used+groupInk>pageBody+.5) {
          miss(block,used+groupInk-pageBody)
          advance(block.pos,breakKind)
        }
        place(block,breakKind)
      }
    }
    placeChildren(readChildren(editor.state.doc,0))
    nextFrames.at(-1).height=height
    if (pendingBreak) nextFrames.push({start:editor.state.doc.content.size,fragments:[],height})
    oldWidgets.forEach(element=>{element.style.display=''})
    measureRoot.replaceChildren()

    frames=nextFrames
    shorts=missed
    across=Math.max(1,Math.min(getAcross(),frames.length))
    const placeOf=index=>({left:index%across*(width+sheetGap),top:Math.floor(index/across)*(height+sheetGap)})
    const shifts=across>1 ? shiftsOf(frames,index=>{
      const {left,top}=placeOf(index)
      return {x:left,y:top-index*(height+sheetGap)}
    }) : []
    const nextLayout={gaps,wide,...(shifts.length?{shifts}:{})}
    const signature=JSON.stringify(nextLayout)
    if (signature!==lastLayout || root.querySelectorAll('.pagination-gap').length!==gaps.length ||
        shifts.length && root.querySelectorAll('.page-shift').length<shifts.filter(({kind})=>kind==='block').length) {
      lastLayout=signature
      dispatchLayout(nextLayout)
    }
    alignGaps(gaps)
    const spread=across*width+(across-1)*sheetGap
    const deep=placeOf(frames.length-1).top+height
    stage.style.setProperty('--stage',spread+'px')
    stage.style.setProperty('--deep',deep+'px')
    stage.style.minHeight=deep+'px'
    stage.classList.toggle('spread',across>1)
    sheets.replaceChildren(...frames.map(({height:sheetHeight},index)=>{
      const sheet=document.createElement('div')
      sheet.className='sheet'
      sheet.setAttribute('role','group')
      sheet.setAttribute('aria-label',`Page ${index+1} of ${frames.length}`)
      sheet.dataset.start=frames[index].start
      const {left,top}=placeOf(index)
      sheet.style.top=top+'px'
      if (left) sheet.style.left=left+'px'
      sheet.style.height=sheetHeight+'px'
      sheet.append(...regions(index+1),renderBody(frames[index],index,'preview'))
      return sheet
    }))
    if (scroll) {viewport.scrollLeft=scroll.left;viewport.scrollTop=scroll.top}
    publish()
  }
  function schedule() {
    cancelAnimationFrame(frameId)
    frameId=requestAnimationFrame(layout)
  }
  function renderBody({fragments},index,surface) {
    const body=document.createElement('div')
    body.className='print-content'
    body.style.tabSize=getPage().tab+'px'
    body.append(...fragments.map((fragment,part)=>cleanPrintClone(renderFragment(fragment),`${surface}-${index}-${part}`)))
    trimEnd(body)
    return body
  }
  function renderPrint() {
    printRoot.replaceChildren(...frames.map((frame,index)=>{
      const sheet=document.createElement('section')
      sheet.className='print-page'
      sheet.dataset.start=frame.start
      sheet.append(...regions(index+1),renderBody(frame,index,'print'))
      return sheet
    }))
  }
  function preparePrint() {
    if (root.getBoundingClientRect().width) layout()
    renderPrint()
  }
  window.addEventListener('beforeprint',preparePrint)
  document.fonts.ready.then(()=>{if (!editor.isDestroyed) schedule()})
  root.addEventListener('load',schedule,true)
  root.addEventListener('asset-ready',schedule)
  viewport?.addEventListener('scroll',updateStatus,{passive:true})
  document.fonts.addEventListener('loadingdone',schedule)
  return {settings,scale,schedule,layout,updateStatus,arrive,preparePrint,findEdges,ownPlace,getSnapshot:()=>snapshot,validateRunning,destroy(){
    cancelAnimationFrame(frameId)
    window.removeEventListener('beforeprint',preparePrint)
    root.removeEventListener('load',schedule,true)
    root.removeEventListener('asset-ready',schedule)
    viewport?.removeEventListener('scroll',updateStatus)
    document.fonts.removeEventListener('loadingdone',schedule)
  }}
}
