import {ChevronDown,MoveVertical} from 'lucide'
import {$,element} from './dom.js'
import {answerSpaces,describeHeight,nextHeight,printedHeight,settleHeight,spaceLimits,spaceStep} from './answer-space.js'
import {createFit} from './page-fit.js'
import {blockAt,changeBlock} from './page-map.js'

// How far above and below the end of a question the arrow appears, for a pointer and for a finger.
const near=[8,10]
const nearFinger=[14,18]
// How far past a full page the pointer has to go before the question leaves it.
const hold=36
const fromText='""'

/**
 * The arrow at the end of every question on the printed page. Dragging it gives students more or less room to write.
 * Each size is drawn on the page while the pointer moves, and the test changes once, when it is let go.
 * @param {any} options
 */
export function createPageSpace({overlay,getPaginator,getZoom,getSelected,getEntry,getName,select,finishEditing,draw,saveSpace,saveContent,openMenu,notify,icon}) {
  const {viewport,root}=overlay
  const area=element('div','space-area')
  const pill=element('div','space-tools')
  const handle=element('div','space-handle')
  const options=element('button','space-options')
  const size=element('span','space-size')
  handle.id='spaceHandle'
  handle.tabIndex=0
  handle.title='Drag to change the answer space'
  handle.setAttribute('role','separator')
  handle.setAttribute('aria-orientation','horizontal')
  handle.setAttribute('aria-valuemin','0')
  handle.append(icon(MoveVertical,16))
  options.id='spaceOptions'
  options.type='button'
  options.title='Answer space options'
  options.setAttribute('aria-haspopup','menu')
  options.setAttribute('aria-expanded','false')
  options.append(icon(ChevronDown,14))
  size.setAttribute('aria-hidden','true')
  area.hidden=pill.hidden=size.hidden=true
  pill.append(handle,options,size)
  root.append(area,pill)

  // `edges` holds every place where answer space ends or could start. `shown` is the one the arrow is at.
  let edges=null,hovered=null,tapped=null,shown=null,drag=null,finger=false
  const keyOf=id=>'space:'+id
  function readEdges() {
    const found=[]
    const add=(kind,question,block,index=0)=>{
      const box=overlay.measure(block),whole=overlay.measure(question)
      if (box.right<=box.left) return null
      const id=question.dataset.questionId,key=kind==='inserted'?`block:${id}:${index}`:keyOf(id)
      const edge={kind,id,index,question,key,own:key,short:0,level:Number(question.dataset.level),
        ...box,from:kind==='inserted'?box.left:whole.left,to:kind==='inserted'?box.right:whole.right}
      found.push(edge)
      return edge
    }
    for (const question of $('printEditor').querySelectorAll('.question[data-question-id]')) {
      const id=question.dataset.questionId
      if (!id) continue
      const blocks=[...question.querySelector(':scope > .question-content').children].filter(block=>!block.matches('.pagination-gap'))
      // Working space placed in the text itself keeps its own size.
      const inserted=[...question.querySelectorAll('.working-space')].filter(block=>block.dataset.qeid===fromText && block.closest('.question')===question)
      inserted.forEach((block,index)=>add('inserted',question,block,index))
      const space=blocks.find(block=>block.dataset.qeid===JSON.stringify(id))
      const parts=blocks.findIndex(block=>block.matches('.subquestion-row'))
      const last=(parts<0?blocks:blocks.slice(0,parts)).at(-1)
      // Room goes under the words, before any parts. Under text that already ends in space, that space grows instead.
      const edge=space ? add('space',question,space) : last && !inserted.includes(last) ? add('none',question,last) : null
      // Beside a longer part, the empty paper under this one is its own too, so the arrow is also at the end of the row.
      const row=edge && parts<0 && question.parentElement.matches('.subquestion-cell') ? question.closest('.subquestion-row') : null
      const short=row ? overlay.measure(row).bottom-edge.bottom : 0
      if (short>near[1]) found.push({...edge,key:edge.key+':row',bottom:edge.bottom+short,short})
    }
    return found
  }
  const all=()=>edges ??= readEdges()
  const find=key=>all().find(edge=>edge.key===key)||null
  function edgeAt(event) {
    const {x,y}=overlay.point(event),[above,under]=finger?nearFinger:near
    const over=event.target.closest?.('[data-question-id]')
    let best=null
    for (const edge of all()) {
      const below=y-edge.bottom
      if (x<edge.from-4 || x>edge.to+4 || below>under || below<-Math.min(above,(edge.bottom-edge.top)/3)) continue
      // The first line of the next question is not the end of this one.
      if (over && over!==edge.question && !over.contains(edge.question)) continue
      const distance=Math.abs(below)
      if (!best || distance<best.distance-.5 || distance<best.distance+.5 && edge.level>best.edge.level) best={edge,distance}
    }
    return best?.edge||null
  }
  /** @returns {{question:any,work:string,height:number}|null} */
  function spaceAt({kind,id,index}) {
    const question=getEntry(id)?.question
    if (!question) return null
    if (kind==='inserted') {
      const attrs=blockAt(question.content,'workingSpace',index)
      return attrs && {question,work:attrs.kind||'Blank',height:Number(attrs.height)||96}
    }
    return question.work==='None' ? {question,work:'Blank',height:0} : {question,work:question.work,height:printedHeight(question)}
  }
  function place(on) {
    const resting=!hovered && !drag
    if (tapped?.id!==getSelected()) tapped=null
    const edge=on ? find(drag?.key) || find(hovered) || find(tapped?.key) || find(keyOf(getSelected())) : null
    const space=edge && spaceAt(edge)
    shown=space?edge:null
    pill.hidden=!shown
    area.hidden=!shown || resting && !pill.contains(document.activeElement)
    if (!shown) return
    const empty=edge.kind==='none'
    const height=drag?drag.value:space.height
    pill.classList.toggle('resting',resting)
    pill.style.left=(edge.left+edge.right)/2+'px'
    pill.style.top=edge.bottom+'px'
    area.style.left=edge.left+'px'
    area.style.width=edge.right-edge.left+'px'
    area.style.top=(empty?edge.bottom-edge.short:edge.top)+'px'
    area.style.height=(empty?edge.short:edge.bottom-edge.top)+'px'
    options.hidden=edge.kind==='inserted'
    const name=getName(edge.id)
    handle.setAttribute('aria-label',`Answer space for ${name}`)
    handle.setAttribute('aria-valuemax',spaceLimits(space.work)[1])
    handle.setAttribute('aria-valuenow',Math.round(height))
    handle.setAttribute('aria-valuetext',describeHeight(height?space.work:'None',height))
    options.setAttribute('aria-label',`Answer space options for ${name}`)
  }
  const draftOf=({edge,question,work},height)=>edge.kind==='inserted'
    ? {questionId:edge.id,content:changeBlock(question.content,'workingSpace',edge.index,{height})}
    : height ? {questionId:edge.id,work,height} : {questionId:edge.id,work:'None'}
  function save({edge,question,work},height,group) {
    if (edge.kind==='inserted') saveContent(question,changeBlock(question.content,'workingSpace',edge.index,{height}),group)
    else saveSpace([question],height?{work,height}:{work:'None',height:answerSpaces[0][2]},group)
  }
  const wholeStep=work=>['Lined','Graph paper'].includes(work)?spaceStep(work):1
  function fitFor(target) {
    return createFit({id:target.edge.id,original:target.height,grain:wholeStep(target.work),getSnapshot:()=>getPaginator().getSnapshot(),
      draw:height=>draw(height===target.height?null:draftOf(target,height))})
  }
  function press(event,edge) {
    let target=null,fit=null
    overlay.follow(event,{
      handle,
      begin() {
        const space=spaceAt(edge)
        if (!space) return false
        target={edge,...space}
        fit=fitFor(target)
        drag={key:edge.own,value:space.height}
        size.hidden=false
        return true
      },
      move({dy,exact}) {
        const asked=target.height+(edge.short+dy)/getZoom()
        const least=edge.kind==='inserted'?spaceLimits(target.work)[0]:0
        const wanted=Math.max(least,settleHeight(target.work,asked,exact))
        const {drawn,away}=fit.draw(wanted)
        // The end of the page holds on to the pointer for a moment, so filling a page needs no aim.
        const full=Boolean(away) && wanted>drawn && asked<=drawn+hold/getZoom()
        drag.value=full?drawn:wanted
        size.textContent=describeHeight(drag.value?target.work:'None',drag.value)+(full?' · fills the page':away?' · '+away:'')
        overlay.refresh()
      },
      drop() {
        const {value}=drag
        drag=null
        size.hidden=true
        if (value===target.height) {draw(null);return}
        save(target,value)
        handle.focus({preventScroll:true})
        keepInView(edge.own)
      },
      cancel() {
        drag=hovered=null
        size.hidden=true
        draw(null)
      },
    })
  }
  // The question may have gone to another page.
  function keepInView(key) {
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      edges=null
      const edge=find(key)
      if (!edge) return
      const top=viewport.scrollTop,bottom=top+viewport.clientHeight
      if (edge.bottom>bottom-24 || edge.bottom<top+24) viewport.scrollTop=Math.max(0,edge.bottom-viewport.clientHeight*.6)
    }))
  }
  function changeKind(question,work) {
    if (work===question.work) return
    const starting=answerSpaces.find(([,key])=>key===work)[2]
    // Another kind keeps the size already chosen. A single line, or none, has a size of its own.
    const keeps=![question.work,work].some(kind=>['None','Answer line'].includes(kind))
    saveSpace([question],{work,height:keeps && settleHeight(work,printedHeight(question)) || starting})
  }
  function fillPage(edge) {
    const target={edge,...spaceAt(edge)}
    const {drawn}=fitFor(target).draw(spaceLimits(target.work)[1])
    if (drawn<=target.height || drawn<spaceLimits(target.work)[0]) {
      draw(null)
      notify('There is no more room on this page.')
      return
    }
    save(target,drawn)
    keepInView(edge.own)
  }
  options.onclick=()=>{
    const edge=shown,entry=edge && getEntry(edge.id)
    if (!entry) return
    const {question,parent,items}=entry
    const alike=parent ? items.filter(part=>!part.children.length) : []
    openMenu([
      ...answerSpaces.map(([label,work])=>[work==='None'?'No answer space':label,()=>changeKind(question,work),false,question.work===work]),
      ['Fill the rest of the page',()=>fillPage(edge),question.work==='Answer line'],
      ...(alike.length>1 && alike.includes(question) ? [['Same space for every part',
        ()=>saveSpace([question,...alike.filter(part=>part!==question)],{work:question.work,height:question.height})]] : []),
    ],options)
  }
  handle.addEventListener('pointerdown',event=>{
    event.preventDefault()
    if (shown) press(event,shown)
  })
  handle.onclick=()=>{if (!options.hidden) options.click()}
  // A finger has no hover. A tap on the end of a question brings the arrow there, and stays on the page.
  viewport.addEventListener('pointerdown',event=>{finger=event.pointerType==='touch'},true)
  viewport.addEventListener('click',event=>{
    const edge=finger && $('printEditor').contains(event.target) ? edgeAt(event) : null
    if (!edge) return
    event.stopPropagation()
    select(edge.id)
    tapped=edge
    overlay.place()
  },true)
  $('printEditor').addEventListener('pointerdown',event=>{
    if (finger || event.button) return
    const edge=edgeAt(event)
    if (!edge) return
    event.preventDefault()
    press(event,edge)
  })
  handle.addEventListener('keydown',event=>{
    const direction={ArrowDown:1,ArrowUp:-1}[event.key]
    if (!direction || !shown || overlay.dragging) return
    event.preventDefault()
    const edge=shown
    if (!finishEditing('page')) return
    const space=spaceAt(edge)
    if (!space) return
    const height=Math.max(edge.kind==='inserted'?spaceLimits(space.work)[0]:0,nextHeight(space.work,space.height,direction))
    if (height===space.height) return
    save({edge,...space},height,edge.own)
    keepInView(edge.own)
  })
  pill.addEventListener('focusin',overlay.refresh)
  pill.addEventListener('focusout',overlay.refresh)
  overlay.add({
    place,
    changed() {edges=null},
    hover(event) {
      const next=event && edgeAt(event)?.key || null
      viewport.classList.toggle('on-edge',Boolean(next))
      if (next===hovered) return
      hovered=next
      overlay.place()
    },
  })
}
