import {Axis3d,Grid3x3,Minus,PenLine,Plus,Rows3,Square,SquareDashed} from 'lucide'
import {$,element} from './dom.js'
import {answerSpaces,describeHeight,nextHeight,pressHeight,printedHeight,settleHeight,spaceLimits,spaceOf,spaceStep,startingHeight} from './answer-space.js'
import {createFit} from './page-fit.js'
import {blockAt,changeBlock} from './page-map.js'

// How far above and below the end of a space it can be dragged, for a pointer and for a finger.
const near=[8,10]
// How far past either end. A corner is where people reach first.
const nearEnds=6
const nearFinger=[14,18]
// Words stay words nearly to their end.
const nearWords=4
// How far past a full page the pointer has to go before the question leaves it.
const hold=36
const fromText='""'
const icons={None:SquareDashed,'Answer line':PenLine,Lined:Rows3,Blank:Square,'Graph paper':Grid3x3,'Coordinate plane':Axis3d}

/**
 * The edge at the end of every question on the printed page. Dragging it gives students more or less room to write.
 * The edge stays with the pointer, the page shows the nearest size worth printing, and the test changes once, when it
 * is let go. A click selects the space, and brings a small toolbar for it into the margin of the page.
 * @param {any} options
 */
export function createPageSpace({overlay,getPaginator,getZoom,getSelected,getEntry,getName,select,finishEditing,draw,saveSpace,saveContent,openMenu,menuFor,notify,icon}) {
  const {viewport,root}=overlay
  const tools=element('div','space-tools')
  const rule=element('div','space-rule')
  const handle=element('div','space-handle')
  const add=element('span','space-add','Add space')
  const frame=element('div','space-frame')
  const bar=element('div','space-bar')
  const barButton=(label,glyph)=>{
    const button=element('button')
    button.type='button'
    button.title=label
    button.setAttribute('aria-label',label)
    if (glyph) button.append(icon(glyph,16))
    return button
  }
  const options=barButton('Answer space options'),more=barButton('More space',Plus),less=barButton('Less space',Minus)
  const help=element('span','','Drag up or down, or press the Up and Down arrow keys. Hold Alt while dragging for an exact size.')
  tools.dataset.tool='space'
  handle.id='spaceHandle'
  handle.tabIndex=0
  handle.setAttribute('role','separator')
  handle.setAttribute('aria-orientation','horizontal')
  handle.setAttribute('aria-describedby','spaceHelp')
  help.id='spaceHelp'
  help.hidden=true
  add.setAttribute('aria-hidden','true')
  handle.append(add)
  options.id='spaceOptions'
  options.setAttribute('aria-haspopup','menu')
  options.setAttribute('aria-expanded','false')
  bar.dataset.tool='space'
  bar.setAttribute('role','toolbar')
  tools.hidden=frame.hidden=bar.hidden=true
  tools.append(rule,handle,help)
  bar.append(options,more,less)
  root.append(frame,tools,bar)

  // `edges` holds every place where answer space ends or could start. `shown` is the one with the tools.
  // `barred` is the one the toolbar is for.
  // `held` is the one being dragged, measured alone, because measuring a long test for every move would be slow.
  let edges=null,held=null,barred=null,shown=null,drag=null,finger=false,adjusting=''
  const keyOf=id=>'space:'+id
  const questionsOnPage=()=>[...$('printEditor').querySelectorAll('.question[data-question-id]')]
  function edgesOf(question) {
    const found=[]
    const add=(kind,question,block,index=0)=>{
      const box=overlay.parts(block).at(-1)
      if (box.right<=box.left) return
      const id=question.dataset.questionId,key=kind==='inserted'?`block:${id}:${index}`:keyOf(id)
      const edge={kind,id,index,question,key,level:Number(question.dataset.level),
        ...box}
      found.push(edge)
    }
    const id=question.dataset.questionId
    if (!id) return found
    const blocks=[...question.querySelector(':scope > .question-content').children].filter(block=>!block.matches('.pagination-gap'))
    // Working space placed in the text itself keeps its own size.
    const inserted=[...question.querySelectorAll('.working-space')].filter(block=>block.dataset.qeid===fromText && block.closest('.question')===question)
    inserted.forEach((block,index)=>add('inserted',question,block,index))
    const space=blocks.find(block=>block.dataset.qeid===JSON.stringify(id))
    const parts=blocks.findIndex(block=>block.matches('.subquestion-row'))
    const last=(parts<0?blocks:blocks.slice(0,parts)).at(-1)
    // Room goes under the words, before any parts. Under text that already ends in space, that space grows instead.
    if (space) add('space',question,space)
    else if (last && !inserted.includes(last)) add('none',question,last)
    return found
  }
  const all=()=>edges ??= questionsOnPage().flatMap(edgesOf)
  const find=key=>all().find(edge=>edge.key===key)||null
  function heldEdge() {
    const question=held ? null : questionsOnPage().find(node=>node.dataset.questionId===drag.id)
    return held ??= question && edgesOf(question).find(edge=>edge.key===drag.key) || null
  }
  // Anywhere in a space shows its edge, so there is no need to know where to look for it.
  const spaceUnder=({x,y})=>
    all().find(edge=>edge.kind!=='none' && x>=edge.left && x<=edge.right && y>=edge.top && y<=edge.bottom)||null
  function edgeAt({x,y},target) {
    const [above,under]=finger?nearFinger:near
    if (!target || target.closest('.mark')) return null
    const over=target.closest('[data-question-id]')
    let best=null
    for (const edge of all()) {
      const below=y-edge.bottom,inside=!finger && edge.kind==='none' ? nearWords : above
      const ends=edge.kind==='none'?0:nearEnds
      if (x<edge.left-ends || x>edge.right+ends || below>under || below<-Math.min(inside,(edge.bottom-edge.top)/3)) continue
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
  // Where the bar of the edge is, from its left end: in the middle of what is in sight, and clear of the marks.
  function arrange(edge,empty) {
    const seen=overlay.visible(),half=empty?handle.offsetWidth/2:22,tall=handle.offsetHeight/2
    let from=Math.max(edge.left,seen.left),to=Math.min(edge.right,seen.right)
    if (to-from<half*2) [from,to]=[edge.left,edge.right]
    if (empty) for (const mark of edge.question.querySelectorAll('.mark')) {
      const box=overlay.measure(mark)
      if (box.left>from+half*2 && box.top<edge.bottom+tall && box.bottom>edge.bottom-tall) to=Math.min(to,box.left-4)
    }
    const middle=(from+to)/2
    tools.style.setProperty('--middle',middle-edge.left+'px')
    return middle
  }
  // The toolbar goes into the nearest margin of the page. Zoomed in, or on a phone, there is none, and it goes where it
  // covers least. It starts at the top of the space, so that it stays under the pointer while the space grows.
  let barAt=''
  function placeBar(edge) {
    const seen=overlay.visible(),box=overlay.measure(bar)
    const insight=box.left>=seen.left && box.right<=seen.right && box.top>=seen.top && box.bottom<=seen.bottom
    if (barAt===edge.key && insight && bar.matches(':hover')) return
    barAt=edge.key
    bar.classList.add('upright')
    const size={width:bar.offsetWidth,height:bar.offsetHeight},[start,end]=overlay.margins(edge),empty=edge.kind==='none'
    const top=Math.max(seen.top+8,Math.min(seen.bottom-size.height-8,empty?edge.bottom-size.height/2:edge.top))
    const sides=[{left:start-size.width-6,far:edge.left-start},{left:end+6,far:end-edge.right}].sort((a,b)=>a.far-b.far)
    let at=overlay.clear([...sides.map(({left})=>({left,top})),{left:edge.left-size.width-6,top},{left:edge.right+6,top}],size)
    if (!at) {
      bar.classList.remove('upright')
      const flat={width:bar.offsetWidth,height:bar.offsetHeight},reach=handle.offsetHeight/2+4
      const last=Math.max(seen.left+4,Math.min(seen.right-4,edge.right)-flat.width),lefts=[]
      for (let left=last;left>=Math.max(seen.left+4,start);left-=12) lefts.push(left)
      const places=[edge.bottom+reach,edge.top-flat.height-6].filter(y=>y>=seen.top && y+flat.height<=seen.bottom)
        .flatMap(y=>(lefts.length?lefts:[last]).map(left=>({left,top:y})))
      at=places.length ? overlay.least(places,flat) : {left:last,top:Math.max(seen.top+4,Math.min(seen.bottom-flat.height-4,edge.bottom+reach))}
    }
    bar.style.left=at.left+'px'
    bar.style.top=at.top+'px'
  }
  function placeChosen(on) {
    const edge=on && !drag && overlay.chosen?.tool==='space' ? find(overlay.chosen.key) : null,space=edge && spaceAt(edge)
    barred=space?edge:null
    overlay.fade(frame,Boolean(space) && edge.kind!=='none')
    overlay.fade(bar,Boolean(space))
    if (!space) {barAt='';return}
    Object.assign(frame.style,{left:edge.left+'px',top:edge.top+'px',width:edge.right-edge.left+'px',height:edge.bottom-edge.top+'px'})
    const work=space.height?space.work:'None',name=getName(edge.id),label=answerSpaces.find(([,kind])=>kind===work)[0]
    // Where lines were placed in the text, their kind is chosen there.
    options.hidden=edge.kind==='inserted'
    if (options.dataset.work!==work) {
      options.dataset.work=work
      options.replaceChildren(icon(icons[work],16))
    }
    options.title=work==='None' ? 'Choose an answer space' : label+'. Change it'
    options.setAttribute('aria-label',`Answer space options for ${name}: ${label}`)
    bar.setAttribute('aria-label',`Answer space for ${name}`)
    less.setAttribute('aria-disabled',stepOf(edge,space,-1)===space.height)
    more.setAttribute('aria-disabled',stepOf(edge,space,1)===space.height)
    placeBar(edge)
  }
  function stepOf(edge,{work,height},direction) {
    if (!height) return direction>0 ? startingHeight({work:'None',height:0},work) : 0
    return Math.max(edge.kind==='inserted'?spaceLimits(work)[0]:0,pressHeight(work,height,direction))
  }
  function place(on,target) {
    if (overlay.dragging && !drag) return
    placeChosen(on)
    const active=target?.tool==='space' ? target : null
    const edge=on ? (drag ? heldEdge() : null) || find(active?.key) || barred || find(keyOf(getSelected())) : null
    const space=edge && spaceAt(edge)
    shown=space?edge:null
    tools.hidden=!shown
    if (!overlay.keyed && !saying) adjusting=''
    if (!drag) overlay.hideReadout()
    if (!shown) return
    const height=drag?drag.value:space.height,name=getName(edge.id)
    handle.setAttribute('aria-label',`Answer space for ${name}`)
    handle.setAttribute('aria-valuemin',edge.kind==='inserted'?spaceLimits(space.work)[0]:0)
    handle.setAttribute('aria-valuemax',spaceLimits(space.work)[1])
    handle.setAttribute('aria-valuenow',Math.round(height))
    handle.setAttribute('aria-valuetext',describeHeight(height?space.work:'None',height))
    const mine=barred?.key===edge.key
    if (overlay.rest(tools,!active && !drag && !mine)) return
    const empty=edge.kind==='none' && !drag
    const bottom=edge.bottom+(drag?pullOf(edge):0)
    tools.classList.toggle('chosen',mine)
    tools.classList.toggle('at-edge',Boolean(drag) || ['edge','focus'].includes(active?.zone))
    tools.classList.toggle('empty',empty)
    // Under the wide edge the page still decides. The words "Add space" are a button of their own.
    handle.toggleAttribute('data-through',!empty)
    Object.assign(tools.style,{left:edge.left+'px',top:bottom+'px',width:edge.right-edge.left+'px'})
    const middle=arrange(edge,empty),above=edge.kind!=='none' && bottom-edge.top>=36
    if (drag) overlay.readout(drag.label,{x:drag.x,y:bottom,above,aside:finger?36:14})
    else if (adjusting===edge.key && (mine || overlay.keyed)) overlay.readout(describeHeight(height?space.work:'None',height),{x:middle,y:bottom,above,aside:20})
  }
  // How far the edge is from the end of the space drawn, to stay with the pointer between two sizes. It never goes past
  // the middle of a step, and not at all towards a size that cannot be drawn.
  function pullOf(edge) {
    const {y,half,least,most}=drag
    return Math.max(least?0:-half,Math.min(most?0:half,y-edge.bottom))
  }
  // The edge glides from the pointer to the end of the space.
  /** @type {any} */
  let settling=0
  function settle(on) {
    clearTimeout(settling)
    tools.classList.toggle('settling',on)
    if (on) settling=setTimeout(()=>settle(false),160)
  }
  const draftOf=({edge,question,work},height)=>edge.kind==='inserted'
    ? {questionId:edge.id,content:changeBlock(question.content,'workingSpace',edge.index,{height})}
    : height ? {questionId:edge.id,work,height} : {questionId:edge.id,work:'None'}
  function save({edge,question,work},height,group) {
    if (edge.kind==='inserted') saveContent(question,changeBlock(question.content,'workingSpace',edge.index,{height}),group)
    else saveSpace([question],height?{work,height}:{work:'None',height:answerSpaces[0][2]},group)
  }
  const wholeStep=work=>['Lined','Graph paper'].includes(work)?spaceStep(work):1
  const rootOf=id=>$('printEditor').querySelector(`[data-question-id="${id}"]`)?.closest('.question[data-level="1"]')?.dataset.questionId
  function fitFor(target,drew=()=>{}) {
    return createFit({id:target.edge.id,whole:rootOf(target.edge.id),original:target.height,grain:wholeStep(target.work),getSnapshot:()=>getPaginator().getSnapshot(),
      draw(height) {draw(height===target.height?null:draftOf(target,height));drew()}})
  }
  const letGo=()=>{drag=held=null}
  function press(event,edge) {
    let target=null,fit=null,redrawn=false
    overlay.follow(event,{
      tool:'space',handle,
      begin() {
        const space=spaceAt(edge)
        if (!space) return false
        target={edge,...space}
        fit=fitFor(target,()=>{redrawn=true})
        settle(false)
        held=null
        drag={id:edge.id,key:edge.key,value:space.height,label:'',x:0,y:edge.bottom,half:0,least:false,most:false}
        return true
      },
      move({x,y,dy,exact}) {
        const asked=target.height+dy/getZoom()
        const least=edge.kind==='inserted'?spaceLimits(target.work)[0]:0
        const wanted=Math.max(least,settleHeight(target.work,asked,exact))
        const {drawn,away}=fit.draw(wanted)
        // The end of the page holds on to the pointer for a moment, so filling a page needs no aim.
        const full=Boolean(away) && wanted>drawn && asked<=drawn+hold/getZoom()
        drag.value=full?drawn:wanted
        drag.label=describeHeight(drag.value?target.work:'None',drag.value)+(full?' · Fills page':away?' · '+away:'')
        drag.x=overlay.point({clientX:x,clientY:y}).x
        drag.y=edge.bottom+dy
        drag.half=(exact?1:spaceStep(target.work))/2*getZoom()
        drag.least=drawn<=least || drawn>wanted
        drag.most=drawn>=spaceLimits(target.work)[1] || drawn<wanted
        // Between two sizes nothing on the page has moved, so only the edge has to.
        if (redrawn) overlay.refresh()
        else place(true,null)
        redrawn=false
      },
      drop() {
        const {value}=drag
        letGo()
        settle(true)
        if (value===target.height) {
          draw(null)
          select(edge.id)
        } else save(target,value)
        overlay.choose(targetOf(edge,'inside'))
        if (value===target.height) return
        handle.focus({preventScroll:true})
        keepInView(edge.key)
      },
      cancel() {
        letGo()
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
  function fillPage(edge) {
    const target={edge,...spaceAt(edge)}
    const {drawn}=fitFor(target).draw(spaceLimits(target.work)[1])
    if (drawn<=target.height || drawn<spaceLimits(target.work)[0]) {
      draw(null)
      notify('There is no more room on this page.')
      return
    }
    save(target,drawn)
    keepInView(edge.key)
  }
  options.onclick=()=>{
    const edge=barred,entry=edge && getEntry(edge.id)
    if (!entry) return
    openMenu(menuFor(entry,()=>fillPage(edge)),options)
  }
  // After a press on the toolbar the size is shown for a moment, where the edge is now.
  /** @type {any} */
  let saying=0
  function step(direction) {
    const edge=barred
    if (!edge || !finishEditing('page')) return
    const space=spaceAt(edge),height=space ? stepOf(edge,space,direction) : 0
    if (!space) return
    adjusting=edge.key
    clearTimeout(saying)
    saying=setTimeout(()=>{saying=0;overlay.refresh()},1200)
    if (height===space.height) {overlay.refresh();return}
    save({edge,...space},height,edge.key)
    keepInView(edge.key)
  }
  more.onclick=()=>step(1)
  less.onclick=()=>step(-1)
  // The whole edge can be dragged, as far as the page under it allows.
  handle.addEventListener('pointerdown',event=>{
    event.preventDefault()
    const through=!finger && handle.hasAttribute('data-through')
    const edge=through ? edgeAt(overlay.point(event),overlay.beneath(event)) : shown
    if (edge) press(event,edge)
  })
  // A click is meant for the page. Only a drag is for the edge.
  handle.onclick=event=>{
    if (!event.detail || !shown) return
    if (!handle.hasAttribute('data-through')) {
      select(shown.id)
      overlay.choose(targetOf(shown,'inside'))
      return
    }
    const below=overlay.beneath(event)
    if (below && $('printEditor').contains(below))
      below.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window,detail:1,clientX:event.clientX,clientY:event.clientY}))
  }
  // A finger has no hover. A tap on the end of a question brings the tools there, and stays on the page.
  viewport.addEventListener('pointerdown',event=>{finger=event.pointerType==='touch'},true)
  viewport.addEventListener('click',event=>{
    const target=/** @type {any} */(event.target)
    const edge=finger && $('printEditor').contains(target) ? edgeAt(overlay.point(event),target) : null
    if (!edge) return
    event.stopPropagation()
    select(edge.id)
    overlay.choose(targetOf(edge,'inside'))
    overlay.show(targetOf(edge,'edge'))
  },true)
  $('printEditor').addEventListener('pointerdown',event=>{
    if (finger || event.button) return
    const edge=edgeAt(overlay.point(event),event.target)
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
    adjusting=edge.key
    const height=Math.max(edge.kind==='inserted'?spaceLimits(space.work)[0]:0,nextHeight(space.work,space.height,direction))
    if (height===space.height) {overlay.refresh();return}
    save({edge,...space},height,edge.key)
    keepInView(edge.key)
  })
  handle.addEventListener('blur',()=>{adjusting='';overlay.refresh()})
  const targetOf=(edge,zone)=>({tool:'space',id:edge.id,key:edge.key,zone,rank:zone==='edge'?1:2,pick:edge.kind!=='none' || zone!=='edge'})
  overlay.add({
    name:'space',place,
    changed() {edges=held=null},
    has:target=>Boolean(find(target.key)),
    own() {
      const edge=(overlay.chosen?.tool==='space' ? find(overlay.chosen.key) : null) || find(keyOf(getSelected())) || shown
      return edge && targetOf(edge,'focus')
    },
    control:over=>shown && handle.contains(over) ? targetOf(shown,'edge') : barred && bar.contains(over) ? targetOf(barred,'inside') : null,
    hit(at,over) {
      const edge=edgeAt(at,over),space=edge ? null : spaceUnder(at)
      return edge ? targetOf(edge,'edge') : space && over.closest('#printEditor') ? targetOf(space,'inside') : null
    },
  })
  return {
    /** Gives the space of this question the rest of its page, from the writing panel. */
    fill(id) {
      const entry=getEntry(id)
      if (!entry) return
      const {index,work}=spaceOf(entry.question)
      fillPage(index<0 ? {kind:work==='None'?'none':'space',id,index:0,key:keyOf(id)} : {kind:'inserted',id,index,key:`block:${id}:${index}`})
    },
  }
}
