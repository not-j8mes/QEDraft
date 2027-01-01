// What is drawn over the page for the thing that is being worked on: its outline, its tools, the handles that change its
// size, and the button that puts something between two blocks. None of it is on paper.
import {NodeSelection} from '@tiptap/pm/state'
import {$,element} from './dom.js'
import {icon} from './icons.js'
import {menuOpen,openMenu} from './menu.js'
import {choice,enable,press,tool,write} from './parts.js'
import {canMove,current,find,move,selectedNode,selectQuestion,writeIn} from '../edit/structure.js'
import {spaceIcons,spaceNames} from '../commands.js'
import {isMath} from '../math/equations.js'

/** How far a drag goes before an answer space gets another line. */
const steps={lines:24,grid:16,axes:12,blank:12}
/** The size of an answer space in words. */
export function spaceSize({kind,height},unit) {
  const long=unit==='cm' ? Number((height/96*2.54).toFixed(1))+' cm' : Number((height/96).toFixed(2))+' in'
  return kind==='lines' ? `${Math.max(1,Math.floor((height-23)/24)+1)} line${height<47?'':'s'}, ${long}` : long
}
/** Reads marks as they are typed. Nothing is no marks of its own. */
function readMarks(text) {
  const value=text.trim().replace(',','.')
  if (!value) return null
  const number=Number(value)
  return Number.isFinite(number) && number>=0 && number<=9999 ? Number(number.toFixed(2)) : undefined
}
/** A field for the marks of a question. */
export function marksField(app,getId) {
  const input=element('input','marks-field')
  input.inputMode='decimal'
  input.setAttribute('aria-label','Marks')
  input.maxLength=7
  const show=()=>{
    const facts=app.facts.questions.get(getId())
    if (!facts) return
    input.value=facts.own===null ? '' : String(facts.own)
    input.placeholder=facts.parts===null ? '–' : String(facts.parts)
    input.title=facts.own===null && facts.parts!==null ? 'Added up from its parts' : 'Marks'
    input.classList.toggle('differs',facts.differs)
    if (facts.differs) input.title=`The parts add up to ${facts.parts}`
  }
  const save=()=>{
    const marks=readMarks(input.value)
    if (marks===undefined) {app.notify('Marks are a number from 0 to 9999.');show();return}
    app.commands.marks.run(getId(),marks)
    show()
  }
  input.onchange=save
  input.onkeydown=event=>{
    event.stopPropagation()
    if (event.key==='Enter') {event.preventDefault();save();writeIn(app.editor,getId(),true)}
    if (event.key==='Escape') {event.preventDefault();show();app.focus()}
    if (['ArrowUp','ArrowDown'].includes(event.key)) {
      event.preventDefault()
      const now=readMarks(input.value||input.placeholder)||0
      input.value=String(Math.max(0,now+(event.key==='ArrowUp'?1:-1)))
      save()
    }
  }
  return Object.assign(input,{show:()=>{if (document.activeElement!==input) show()}})
}

/** @param {any} app */
export function createFrame(app) {
  const {editor,commands}=app,{view}=editor,canvas=$('canvas'),stage=$('stage'),overlay=$('overlay')
  const frame=element('div','frame'),grip=element('button','grip'),bar=element('div','float'),badge=element('div','badge'),line=element('div','drop-line'),add=element('button','insert')
  const handles=['s','e','se'].map(way=>{const made=element('div','handle handle-'+way);made.dataset.way=way;return made})
  grip.type=add.type='button'
  grip.append(icon('grip'))
  grip.tabIndex=add.tabIndex=-1
  grip.title='Drag to move. Press for more.'
  grip.setAttribute('aria-label','Move this question')
  add.append(icon('plus'))
  add.title='Put something here'
  add.setAttribute('aria-label','Put something here')
  bar.setAttribute('role','toolbar')
  overlay.append(frame,line,...handles,grip,add,bar,badge)
  for (const part of [frame,grip,bar,badge,line,add,...handles]) part.hidden=true
  let typing=false,dragging=false,hovered=null,insertAt=null,shownBar='',target=null

  const at=rect=>{const base=stage.getBoundingClientRect();return {left:rect.left-base.left,top:rect.top-base.top,width:rect.width,height:rect.height,right:rect.right-base.left,bottom:rect.bottom-base.top}}
  /** @param {any} dom @param {{left:number,top:number,width?:number,height?:number}} box */
  const set=(dom,{left,top,width,height})=>{
    dom.style.left=left+'px'
    dom.style.top=top+'px'
    if (width!==undefined) dom.style.width=width+'px'
    if (height!==undefined) dom.style.height=height+'px'
  }

  // The tools of each kind of thing ------------------------------------------
  const button=(name,options={})=>{
    const made=tool({label:commands[name].label,icon:commands[name].icon,run:()=>commands[name].run(),...options})
    made.refresh=()=>{
      if (commands[name].on) press(made,commands[name].on())
      if (commands[name].can) enable(made,commands[name].can())
    }
    return made
  }
  const split=()=>element('i','split')
  const idNow=()=>target?.id||''
  const bars={
    question() {
      const name=tool({label:'What to do with this question',text:'Question 1',menu:true,className:'strong',run:()=>app.questionMenu(name,idNow())})
      const marks=marksField(app,idNow),marksName=element('label','marks-label'),part=button('part',{text:'Part',run:()=>commands.part.run(idNow())})
      marksName.append(marks,'marks')
      const layout=tool({label:'How the parts are laid out',icon:'parts',menu:true,run:()=>{
        const place=find(editor.state.doc,idNow()),columns=place?.node.lastChild?.attrs.columns||1
        openMenu(layout,[{title:'Parts'},...[1,2,3,4].map(count=>({label:count===1?'Below each other':`${count} beside each other`,checked:columns===count,run:()=>commands.partColumns.run(idNow(),count)}))],{label:'Parts'})
      }})
      const space=tool({label:'Add an answer space',icon:'lines',text:'Answer space',menu:true,run:()=>openMenu(space,
        Object.entries(spaceNames).map(([kind,label])=>({label,icon:spaceIcons[kind],run:()=>commands.space.run(kind,idNow())})),{label:'Answer space'})})
      const more=tool({label:'Question settings',icon:'properties',run:()=>app.inspect('selection')})
      const items=[name,marksName,split(),part,layout,space]
      const rest=[split(),button('duplicate',{run:()=>commands.duplicate.run(idNow())}),button('up'),button('down'),more,button('remove',{label:'Delete this question',run:()=>commands.remove.run(idNow())})]
      for (const item of rest) item.classList.add('spare')
      items.push(...rest)
      return {items,update() {
        const facts=app.facts.questions.get(idNow())
        if (!facts) return
        write(name,`${facts.level===1?'Question':'Part'} ${facts.label.replace(/[.)]$/,'')}`)
        marks.show()
        layout.hidden=!commands.hasParts(idNow())
        enable(part,commands.part.can(idNow()))
      }}
    },
    text:()=>({items:[button('bold'),button('italic'),button('underline'),button('highlight'),button('superscript'),button('subscript'),split(),
      tool({label:'Make this an equation',icon:'sigma',text:'Equation',run:()=>commands.equation.run()}),button('clearText')]}),
    math() {
      const block=choice('Place',[{value:false,label:'In the sentence',icon:'wrap'},{value:true,label:'On its own line',icon:'align-center'}],value=>app.equations.setBlock(value))
      const next=tool({label:'Next empty box',icon:'chevron-right',run:()=>app.equations.next()}),source=tool({label:'LaTeX',text:'LaTeX',run:()=>{
        if (app.equations.open) app.equations.showSource(!app.equations.source)
        else app.equations.openAt(editor.state.selection.from,{asSource:true})
      }})
      const keyboard=tool({label:'Keyboard on the screen',icon:'keyboard',run:()=>app.equations.keyboard()}),symbols=tool({label:'Maths bar',icon:'panel-bottom',run:()=>app.toggle('mathbar')})
      const done=tool({label:'Done',icon:'check',text:true,className:'strong',run:()=>app.equations.finish({focus:true})})
      const gone=tool({label:'Delete this equation',icon:'trash',run:()=>app.equations.open ? app.equations.finish({remove:true,focus:true}) : commands.remove.run()})
      return {items:[block,split(),next,source,keyboard,symbols,split(),gone,done],update() {
        const {open}=app.equations
        block.show(open ? app.equations.block : selectedNode(editor.state)?.type.name==='mathBlock')
        press(source,app.equations.source)
        press(symbols,app.settings.mathbar)
        for (const item of [next,keyboard,done]) item.hidden=!open
      }}
    },
    answerSpace() {
      const kinds=choice('Kind of space',Object.entries(spaceNames).map(([value,label])=>({value,label,icon:spaceIcons[value]})),kind=>commands.selected.run({kind}))
      const change=by=>{
        const {kind,height}=selectedNode(editor.state).attrs,unit=steps[kind]
        commands.selected.run({height:Math.max(unit,Math.min(4000,height+by*unit*(kind==='lines'?1:2)))})
      }
      const less=tool({label:'Less space',icon:'minus',run:()=>change(-1)}),more=tool({label:'More space',icon:'plus',run:()=>change(1)}),size=element('span','float-words')
      return {items:[kinds,split(),less,size,more,split(),button('duplicate'),tool({label:'Exact size',icon:'properties',run:()=>app.inspect('selection')}),button('remove',{label:'Delete this space'})],update() {
        const {attrs}=selectedNode(editor.state)
        kinds.show(attrs.kind)
        size.textContent=spaceSize(attrs,app.settings.unit)
      }}
    },
    diagram:()=>({items:[tool({label:'Change this graph or diagram',icon:'edit',text:'Edit',className:'strong',run:()=>app.inspect('selection')}),split(),...aligners(),split(),button('duplicate'),button('remove',{label:'Delete this'})]}),
    image:()=>({items:[tool({label:'Describe this picture',icon:'edit',text:'Describe',run:()=>app.inspect('selection')}),button('replacePicture'),split(),...aligners(),split(),button('duplicate'),button('remove',{label:'Delete this picture'})]}),
    pageBreak:()=>({items:[element('span','float-words','Page break'),button('remove',{label:'Delete this page break'})]}),
    table() {
      const more=tool({label:'Table',icon:'table',text:true,menu:true,className:'strong',run:()=>openMenu(more,app.tableItems(),{label:'Table'})})
      const quick=(label,name,text)=>tool({label,icon:name,text,run:()=>editor.chain().focus()[label==='Add a row below'?'addRowAfter':'addColumnAfter']().run()})
      return {items:[more,split(),quick('Add a row below','plus','Row'),quick('Add a column to the right','plus','Column')]}
    },
    choices() {
      const columns=choice('Answers beside each other',[1,2,4].map(value=>({value,label:value===1?'Below each other':value+' beside each other',text:String(value)})),value=>commands.columns.run(value))
      return {items:[element('span','float-words','Answers in columns'),columns],update:()=>columns.show(editor.getAttributes('orderedList').columns)}
    },
  }
  const aligners=()=>['left','center','right'].map(name=>{
    const made=tool({label:commands[name].label,icon:commands[name].icon,run:()=>commands[name].run()})
    made.refresh=()=>press(made,selectedNode(editor.state)?.attrs.align===name)
    return made
  })
  const built=new Map()
  function showBar(kind) {
    if (!built.has(kind)) {
      const made=bars[kind]()
      built.set(kind,made)
    }
    const made=built.get(kind)
    if (shownBar!==kind) {
      shownBar=kind
      bar.replaceChildren(...made.items)
      bar.setAttribute('aria-label',{question:'Question tools',text:'Text tools',math:'Equation tools',table:'Table tools'}[kind]||'Tools')
    }
    for (const item of made.items) item.refresh?.()
    made.update?.()
  }

  /** What is being worked on, and where it is on the screen. */
  function findTarget() {
    const {state}=editor,{selection}=state,node=selectedNode(state)
    if (app.equations.open) return {kind:'math',dom:app.equations.field.closest('.editing'),frame:false}
    if (node && isMath(node)) return {kind:'math',dom:view.nodeDOM(selection.from),frame:false}
    if (node && node.type.name!=='question') return bars[node.type.name] ? {kind:node.type.name,dom:view.nodeDOM(selection.from),node,frame:false} : null
    const place=current(state),inTable=editor.isActive('table'),inChoices=editor.isActive('orderedList',{type:'A'})
    if (!selection.empty && !node && !(selection instanceof NodeSelection)) {
      if (selection.$from.parent.inlineContent && state.doc.textBetween(selection.from,selection.to).trim()) return {kind:'text',range:true,frame:false}
      if (inTable) return {kind:'table',dom:tableDom(),frame:false}
      return null
    }
    if (inTable) return {kind:'table',dom:tableDom(),frame:false}
    if (!place) return null
    const dom=view.nodeDOM(place.pos)
    return {kind:inChoices ? 'choices' : 'question',id:place.node.attrs.id,dom,frame:true,chosen:Boolean(node)}
  }
  const tableDom=()=>{
    const {$from}=editor.state.selection
    for (let depth=$from.depth;depth>0;depth--) if ($from.node(depth).type.name==='table') return view.nodeDOM($from.before(depth))
    return null
  }
  /** The part of something that is on the page in view: a question on two pages has an outline on each. */
  function boxOf(found) {
    if (!found.range) return found.dom?.getBoundingClientRect()
    const {from,to}=editor.state.selection,a=view.coordsAtPos(from,1),b=view.coordsAtPos(to,-1)
    const left=Math.min(a.left,b.left),top=Math.min(a.top,b.top),right=Math.max(a.right,b.right),bottom=Math.max(a.bottom,b.bottom)
    return /** @type {any} */({left,top,right,bottom,width:right-left,height:bottom-top})
  }
  function place() {
    const working=document.activeElement===view.dom || view.dom.contains(document.activeElement) || overlay.contains(document.activeElement) || app.isTool(document.activeElement) || menuOpen()
    target=dragging || bands.editing() ? null : findTarget()
    const box=target && boxOf(target)
    if (!target || !box || !box.width && !box.height) {
      for (const part of [frame,grip,bar,...handles]) part.hidden=true
      showHover()
      return
    }
    const spot=at(box)
    frame.hidden=!target.frame
    if (target.frame) {
      set(frame,{left:spot.left-7,top:spot.top-5,width:spot.width+14,height:spot.height+10})
      frame.classList.toggle('chosen',target.chosen)
    }
    grip.hidden=!target.frame
    if (target.frame) set(grip,{left:spot.left-30,top:spot.top-2})
    const resizable=target.kind==='answerSpace' ? ['s'] : target.kind==='diagram' ? ['s','e','se'] : target.kind==='image' ? ['e','se'] : []
    showHandles(target.dom,resizable)
    bar.hidden=typing && target.kind!=='math' || !working
    if (!bar.hidden) {
      showBar(target.kind)
      const view=canvas.getBoundingClientRect(),base=stage.getBoundingClientRect(),{x,y}=freeSpot(box,view)
      set(bar,{left:x-base.left,top:y-base.top})
      if (target.frame && box.bottom<view.top+40 || box.top>view.bottom) bar.hidden=true
    }
    showHover()
  }
  let held={key:'',way:'above',shift:0,small:false}
  /** Where the tools cover the least of the words: above the thing or under it, and as near to its start as they can be. */
  function freeSpot(box,view) {
    const height=bar.offsetHeight,above=box.top-height-9,below=box.bottom+9,highest=view.top+8,lowest=view.bottom-height-8
    const clampX=(x,width)=>Math.max(view.left+8,Math.min(x,view.left+canvas.clientWidth-width-8))
    const wished=width=>target.range || target.kind==='math' ? box.left+box.width/2-width/2 : box.left-7
    const key=[target.kind,target.id,Math.round(box.width),Math.round(box.height),app.pages.snapshot.revision,app.pages.zoom,above>=highest,below<=lowest,canvas.clientWidth].join()
    if (held.key!==key) {
      const rows=[...above>=highest ? [['above',above]] : [],...below<=lowest ? [['below',below]] : []],words=[]
      for (const dom of editor.view.dom.querySelectorAll('p,h1,h2,h3,.section,.question-label,.mark,.math-block,.diagram,.picture,.piece')) {
        const own=dom.getBoundingClientRect()
        if (!own.height || own.bottom<above-4 || own.top>below+height+4) continue
        if (!dom.matches('p,h1,h2,h3,.section')) {words.push(own);continue}
        const range=document.createRange()
        range.selectNodeContents(dom)
        words.push(...range.getClientRects())
      }
      const look=small=>{
        bar.classList.toggle('small',small)
        const width=bar.offsetWidth
        let best=null
        for (const [way,top] of rows) for (let shift=0;shift<=Math.max(0,box.width-width+14);shift+=14) {
          const left=clampX(wished(width)+shift,width)
          const cover=words.reduce((sum,item)=>sum+Math.max(0,Math.min(item.right,left+width)-Math.max(item.left,left))*Math.max(0,Math.min(item.bottom,top+height)-Math.max(item.top,top)),0)
          // Moving away costs a little, so the tools stay near when nothing is gained.
          const cost=cover+shift*1.5+(way==='below' ? 40 : 0)
          if (!best || cost<best.cost) best={way,shift,cost,cover,small}
          if (!cover) break
        }
        return best
      }
      // With no room for all the tools, the ones that are also in the menu of the question are left out.
      const full=look(false),short=full?.cover && target.kind==='question' ? look(true) : null
      held={key,...(short && short.cover<full.cover*.6 ? short : full)||{way:target.range ? 'below' : 'inside',shift:0,small:false}}
    }
    bar.classList.toggle('small',held.small)
    const y=held.way==='above' ? above : held.way==='below' ? below : highest,width=bar.offsetWidth
    return {x:clampX(wished(width)+held.shift,width),y:Math.max(highest,Math.min(y,lowest))}
  }
  function showHandles(dom,ways) {
    const spot=ways.length && dom?.isConnected ? at((dom.querySelector(':scope > .piece:last-child')||dom).getBoundingClientRect()) : null
    for (const handle of handles) {
      const {way}=handle.dataset
      handle.hidden=!spot || !ways.includes(way)
      if (handle.hidden) continue
      set(handle,{left:way==='s' ? spot.left+spot.width/2 : spot.right,top:way==='e' ? spot.top+spot.height/2 : spot.bottom})
      handle.target=dom
    }
  }
  /** An answer space can be made longer without being selected first. */
  function showHover() {
    if (dragging || target && ['answerSpace','diagram','image'].includes(target.kind)) return
    showHandles(hovered,hovered?.isConnected ? ['s'] : [])
  }

  // Changing a size ------------------------------------------------------------
  const posOf=dom=>{
    let found=null
    editor.state.doc.descendants((node,pos)=>{
      if (found===null && ['answerSpace','diagram','image'].includes(node.type.name) && view.nodeDOM(pos)===dom) found=pos
      return found===null
    })
    return found
  }
  const inches=pixels=>app.settings.unit==='cm' ? (pixels/96*2.54).toFixed(1)+' cm' : (pixels/96).toFixed(2)+' in'
  for (const handle of handles) handle.addEventListener('pointerdown',event=>{
    const pos=posOf(handle.target)
    if (event.button || pos===null) return
    event.preventDefault()
    event.stopPropagation()
    handle.setPointerCapture(event.pointerId)
    const {way}=handle.dataset,node=editor.state.doc.nodeAt(pos),{attrs}=node,kind=node.type.name,zoom=app.pages.zoom
    const start={width:attrs.width||handle.target.getBoundingClientRect().width/zoom,height:attrs.height},most=handle.target.parentElement.clientWidth
    const scroll=canvas.scrollTop,listening=new AbortController(),{signal}=listening
    let next=null
    dragging=true
    bar.hidden=frame.hidden=grip.hidden=true
    const silently=change=>{
      const tr=editor.state.tr
      for (const [name,value] of Object.entries(change)) tr.setNodeAttribute(pos,name,value)
      view.dispatch(tr.setMeta('addToHistory',false))
    }
    handle.addEventListener('pointermove',move=>{
      const dx=(move.clientX-event.clientX)/zoom,dy=(move.clientY-event.clientY+canvas.scrollTop-scroll)/zoom
      if (kind==='answerSpace') {
        const unit=move.altKey ? 1 : steps[attrs.kind]
        next={height:Math.max(steps[attrs.kind],Math.min(4000,Math.round((start.height+dy)/unit)*unit))}
      } else {
        const snap=value=>move.altKey ? Math.round(value) : Math.round(value/8)*8
        const width=Math.max(kind==='image'?24:100,Math.min(most,snap(start.width+dx)))
        next=kind==='image' ? {width} : {...(way!=='s'?{width}:{}),...(way!=='e'?{height:Math.max(65,Math.min(650,snap(start.height+dy)))}:{})}
      }
      silently(next)
      app.pages.layout()
      const dom=view.nodeDOM(pos),box=dom.getBoundingClientRect(),spot=at(box)
      showHandles(dom,[way])
      badge.hidden=false
      badge.textContent=kind==='answerSpace' ? spaceSize({...attrs,...next},app.settings.unit) : `${inches(box.width/zoom)} × ${inches(box.height/zoom)}`
      set(badge,{left:spot.left+spot.width/2,top:spot.bottom+12})
      // Near the edge of the window, the page moves along.
      const view2=canvas.getBoundingClientRect()
      if (move.clientY>view2.bottom-24) canvas.scrollTop+=14
      else if (move.clientY<view2.top+24) canvas.scrollTop-=14
    },{signal})
    const end=()=>{
      listening.abort()
      dragging=false
      badge.hidden=true
      if (next) {
        // The whole drag is one step for Undo.
        silently(Object.fromEntries(Object.keys(next).map(name=>[name,attrs[name]])))
        const tr=editor.state.tr
        for (const [name,value] of Object.entries(next)) tr.setNodeAttribute(pos,name,value)
        view.dispatch(tr.setSelection(NodeSelection.create(tr.doc,pos)))
        app.pages.layout()
      } else view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,pos)))
      view.focus()
      place()
    }
    handle.addEventListener('pointerup',end,{signal})
    handle.addEventListener('pointercancel',end,{signal})
  })

  // Moving a question ----------------------------------------------------------
  function dropPlace(event,id) {
    const over=document.elementsFromPoint(event.clientX,event.clientY).find(item=>view.dom.contains(item) && item.closest('.question'))?.closest('.question')
    const all=[...view.dom.querySelectorAll('.question')].filter(dom=>dom.offsetParent)
    // Between questions and in the margins, the nearest one counts.
    const near=over||all.map(dom=>({dom,box:dom.getBoundingClientRect()})).filter(({dom})=>!dom.parentElement.closest('.question'))
      .sort((a,b)=>Math.min(Math.abs(a.box.top-event.clientY),Math.abs(a.box.bottom-event.clientY))-Math.min(Math.abs(b.box.top-event.clientY),Math.abs(b.box.bottom-event.clientY)))[0]?.dom
    if (!near) return null
    const box=near.getBoundingClientRect(),part=(event.clientY-box.top)/box.height,{doc}=editor.state
    // Straight up or down changes the order. Further to the right, where parts begin, it becomes a part.
    const deep=over && part>.2 && event.clientX>box.left+90*app.pages.zoom,wants=[...deep ? ['inside'] : [],part<.5 ? 'before' : 'after']
    const where=wants.find(way=>canMove(doc,id,{target:near.dataset.id,where:/** @type {any} */(way)}))
    return where ? {target:near.dataset.id,where,dom:near} : null
  }
  function drag(id,event) {
    const {clientX:x,clientY:y}=event,listening=new AbortController(),{signal}=listening
    const dom=view.nodeDOM(find(editor.state.doc,id).pos)
    let moving=false,to=null,scrolling=0
    const end=()=>{
      listening.abort()
      clearInterval(scrolling)
      dragging=false
      line.hidden=badge.hidden=true
      dom.classList?.remove('dragged')
      document.body.classList.remove('dragging')
    }
    addEventListener('pointermove',next=>{
      if (!moving && Math.hypot(next.clientX-x,next.clientY-y)<5) return
      if (!moving) {
        moving=dragging=true
        document.body.classList.add('dragging')
        dom.classList.add('dragged')
        place()
      }
      clearInterval(scrolling)
      const view2=canvas.getBoundingClientRect(),way=next.clientY<view2.top+40 ? -1 : next.clientY>view2.bottom-40 ? 1 : 0
      if (way) scrolling=window.setInterval(()=>{canvas.scrollTop+=way*12},16)
      to=dropPlace(next,id)
      line.hidden=!to
      badge.hidden=false
      badge.textContent=to ? {before:'Move here',after:'Move here',inside:'Make it a part of this question'}[to.where] : 'It cannot go here'
      const base=stage.getBoundingClientRect()
      set(badge,{left:next.clientX-base.left+14,top:next.clientY-base.top+14})
      if (!to) return
      const spot=at(to.dom.getBoundingClientRect())
      line.classList.toggle('inside',to.where==='inside')
      if (to.where==='inside') set(line,{left:spot.left-4,top:spot.top-3,width:spot.width+8,height:spot.height+6})
      else set(line,{left:spot.left,top:(to.where==='before' ? spot.top-7 : spot.bottom+5),width:spot.width,height:3})
    },{signal})
    addEventListener('pointerup',()=>{
      end()
      if (!moving) return
      if (to) {
        move(editor,id,to)
        app.pages.layout()
        app.reveal(id)
      }
      place()
    },{signal})
    addEventListener('pointercancel',()=>{end();place()},{signal})
    addEventListener('keydown',key=>{if (key.key==='Escape' && moving) {key.preventDefault();key.stopPropagation();end();place()}},{signal,capture:true})
    return ()=>moving
  }
  let gripped=()=>false
  grip.addEventListener('pointerdown',event=>{
    if (event.button) return
    event.preventDefault()
    const id=idNow()
    selectQuestion(editor,id)
    gripped=drag(id,event)
  })
  grip.onclick=()=>{if (!gripped()) app.questionMenu(grip,idNow())}
  view.dom.addEventListener('pointerdown',event=>{
    typing=false
    const label=/** @type {any} */(event.target).closest('.question-label')
    if (label && !event.button && event.pointerType!=='touch') drag(label.parentElement.dataset.id,event)
  },true)

  // Putting something between two blocks ---------------------------------------
  /** The edge between two blocks that the pointer is near. */
  function edgeNear(event) {
    const {doc}=editor.state,inside=/** @type {any} */(document.elementsFromPoint(event.clientX,event.clientY).find(item=>view.dom.contains(item))?.closest('.question'))
    const found=[]
    const consider=(node,start,dom)=>{
      node.forEach((child,offset,index)=>{
        const box=/** @type {any} */(view.nodeDOM(start+offset))?.getBoundingClientRect?.()
        if (!box?.height) return
        // Before the first block of a question there is its number, so nothing goes there.
        if (index || dom===null) found.push({pos:start+offset,y:box.top-2})
        if (child.type.name!=='parts') found.push({pos:start+offset+child.nodeSize,y:box.bottom+3})
      })
    }
    if (inside) {
      const place=find(doc,inside.dataset.id)
      if (place) consider(place.node,place.pos+1,inside)
    }
    consider(doc,0,null)
    const near=found.map(item=>({...item,away:Math.abs(item.y-event.clientY)})).filter(item=>item.away<9).sort((a,b)=>a.away-b.away)[0]
    return near||null
  }
  function showInsert(event) {
    if (dragging || typing || event.buttons || menuOpen() || app.equations.open || !(event.target instanceof Node) || !view.dom.contains(event.target)) {
      if (!menuOpen() && event.target!==add && !add.contains(event.target)) add.hidden=true
      return
    }
    const sheet=[...$('sheets').children].map(dom=>dom.getBoundingClientRect()).find(box=>event.clientX>=box.left && event.clientX<=box.right && event.clientY>=box.top && event.clientY<=box.bottom)
    const near=sheet && edgeNear(event)
    add.hidden=!near
    if (!near) return
    insertAt=near.pos
    const base=stage.getBoundingClientRect(),margin=app.page.left*app.pages.zoom
    set(add,{left:sheet.left-base.left+Math.max(4,margin-58),top:near.y-base.top-11})
    add.style.setProperty('--line',sheet.width-margin-app.page.right*app.pages.zoom+'px')
    add.style.setProperty('--to',margin-Math.max(4,margin-58)+'px')
  }
  add.onmousedown=event=>event.preventDefault()
  add.onclick=()=>{
    const pos=insertAt
    openMenu(add,app.insertItems(pos),{label:'Put here',closed:()=>{add.hidden=true}})
  }

  canvas.addEventListener('pointermove',event=>{
    if (typing && (event.movementX || event.movementY)) {typing=false;place()}
    const space=/** @type {any} */(event.target).closest?.('.answer-space')
    if (!dragging && !handles.includes(/** @type {any} */(event.target)) && space!==hovered) {hovered=space||null;showHover()}
    showInsert(event)
  })
  canvas.addEventListener('pointerleave',()=>{if (!menuOpen()) add.hidden=true})
  view.dom.addEventListener('keydown',event=>{
    if (event.key.length===1 && !event.metaKey && !event.ctrlKey || ['Backspace','Delete','Enter'].includes(event.key)) {
      typing=true
      add.hidden=true
    }
  },true)
  canvas.addEventListener('scroll',place,{passive:true})
  addEventListener('resize',place)
  app.on('update',place)
  app.on('pages',()=>{place();showNotes()})
  app.on('marks',id=>{
    typing=false
    writeIn(editor,id,true)
    place()
    requestAnimationFrame(()=>{
      const input=/** @type {any} */(bar.querySelector('.marks-field'))
      input?.focus()
      input?.select()
    })
  })

  // Room that is left on a page --------------------------------------------------
  const notes=element('div','page-notes')
  overlay.prepend(notes)
  /** Says why a page has a lot of room left, and what can be done about it. */
  function showNotes() {
    const {moved,overflows,focused}=app.pages.snapshot,{height,bottom}=app.pages.size,zoom=app.pages.zoom
    notes.replaceChildren(...focused ? [] : [...moved.filter(item=>item.left>150 && app.facts.questions.get(item.id)?.level===1).map(item=>{
      const facts=app.facts.questions.get(item.id),note=element('div','page-note'),number=facts.label.replace(/[.)]$/,'')
      note.append(element('span','',`Question ${number} did not fit here. It needs ${inches(item.short)} more.`))
      const fit=app.canFit(item.id,item.short) ? tool({label:'Make it fit, with a smaller answer space',text:'Make it fit',run:()=>app.fit(item.id,item.short)}) : null
      const loose=tool({label:'Let it split, so it begins here and goes on after this page',text:'Let it split',run:()=>commands.attrs.run(item.id,{keep:false})})
      note.append(...[fit,loose].filter(Boolean))
      note.dataset.page=item.page
      return note
    }),...overflows.map(item=>{
      const note=element('div','page-note warning')
      note.append(icon('alert'),element('span','',`This is ${inches(item.by)} taller than the page, and its end is not printed.`))
      note.dataset.page=item.page
      return note
    })])
    const sheets=[...$('sheets').children]
    for (const note of /** @type {any} */(notes.children)) {
      const box=sheets[Number(note.dataset.page)-1]?.getBoundingClientRect()
      if (box) {
        const spot=at(box)
        set(note,{left:spot.left+spot.width/2,top:spot.top+(height-bottom)*zoom-34})
      }
    }
  }
  const bands={editing:()=>Boolean(app.bands?.open)}
  app.placeFrame=place
}
