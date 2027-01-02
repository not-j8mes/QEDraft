// What is drawn over the page for the thing that is being worked on: its outline, its tools, the handles that change its
// size, and the button that puts something between two blocks. None of it is on paper.
import {NodeSelection,TextSelection} from '@tiptap/pm/state'
import {$,element} from './dom.js'
import {icon} from './icons.js'
import {menuOpen,openMenu} from './menu.js'
import {choice,enable,press,tool,write} from './parts.js'
import {canMove,current,find,move,selectedNode,selectQuestion,writeIn} from '../edit/structure.js'
import {spaceIcons,spaceNames} from '../commands.js'
import {openChoicePicker,openSpacePicker} from './responses.js'
import {isMath} from '../math/equations.js'
import {createPoints} from './points.js'
import {followPress} from './press.js'
import {letterAt,reachOf} from './reach.js'

/** How far a drag goes before an answer space gets another line. */
const steps={lines:24,grid:16,axes:12,blank:12}
/** The size of an answer space in words. */
export function spaceSize({kind,height},unit) {
  const long=unit==='cm' ? Number((height/96*2.54).toFixed(1))+' cm' : Number((height/96).toFixed(2))+' in'
  return kind==='lines' ? `${Math.max(1,Math.floor((height-23)/24)+1)} line${height<47?'':'s'}, ${long}` : long
}
/** A length on paper in words. */
export const inches=(pixels,unit)=>unit==='cm' ? (pixels/96*2.54).toFixed(1)+' cm' : (pixels/96).toFixed(2)+' in'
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
  grip.tabIndex=-1
  add.tabIndex=0
  grip.title='Drag to move. Press for more.'
  grip.setAttribute('aria-label','Move this question')
  const addLabel=element('span','insert-label','Question')
  add.append(icon('plus'),addLabel)
  add.title='Put something here'
  add.setAttribute('aria-label','Put something here')
  bar.setAttribute('role','toolbar')
  const actions=tool({label:'Question actions on the page',icon:'more',run:()=>app.questionMenu(actions,idNow())})
  actions.classList.add('frame-actions')
  actions.setAttribute('aria-haspopup','menu')
  const guide=element('div','insert-guide')
  const reachBox=element('div','reach')
  overlay.append(reachBox,frame,line,...handles,grip,actions,guide,add,bar,badge)
  for (const part of [reachBox,frame,grip,actions,bar,badge,line,add,guide,...handles]) part.hidden=true
  let insertY=0,typing=false,dragging=false,hovered=null,insertAt=null,shownBar='',target=null
  /** Draws the handle and the size again while a size is being changed. @type {(()=>void)|null} */
  let sizing=null
  let insertDoc=editor.state.doc,insertSelection=editor.state.selection

  const at=rect=>{const base=stage.getBoundingClientRect();return {left:rect.left-base.left,top:rect.top-base.top,width:rect.width,height:rect.height,right:rect.right-base.left,bottom:rect.bottom-base.top}}
  /** @param {any} dom @param {{left:number,top:number,width?:number,height?:number}} box */
  const set=(dom,{left,top,width,height})=>{
    dom.style.left=left+'px'
    dom.style.top=top+'px'
    if (width!==undefined) dom.style.width=width+'px'
    if (height!==undefined) dom.style.height=height+'px'
  }

  const points=createPoints(app,overlay,at)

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
      const marks=marksField(app,idNow),marksName=element('label','marks-label'),part=button('part',{text:'Add part',keys:app.keys.text('part'),run:()=>commands.part.run(idNow())})
      const nested=button('partInside',{text:'Nested part',run:()=>commands.partInside.run(idNow())})
      marksName.append(marks,'marks')
      const layout=tool({label:'How the parts are laid out',icon:'parts',menu:true,run:()=>{
        const place=find(editor.state.doc,idNow()),columns=place?.node.lastChild?.attrs.columns||1
        openMenu(layout,[commands.item('twoColumns',idNow()),{title:'Parts'},...[1,2,3,4].map(count=>({label:count===1?'Below each other':`${count} beside each other`,checked:columns===count,run:()=>commands.partColumns.run(idNow(),count)}))],{label:'Parts'})
      }})
      const beside=button('twoColumns',{run:()=>commands.twoColumns.run(idNow())})
      const space=tool({label:'Add answer space',icon:'lines',text:'Space',menu:true,run:()=>openSpacePicker(app,space,{id:idNow()})})
      const choices=tool({label:'Multiple-choice answers',icon:'choices',menu:true,run:()=>openChoicePicker(app,choices)})
      const more=tool({label:'Question settings',icon:'properties',run:()=>app.inspect('selection')})
      const duplicate=button('repeatLayout',{run:()=>commands.repeatLayout.run(idNow())})
      const items=[name,marksName,split(),part,nested,layout,beside,space,choices,duplicate,more]
      return {items,update() {
        const facts=app.facts.questions.get(idNow())
        if (!facts) return
        write(name,`${facts.level===1?'Question':'Part'} ${facts.label.replace(/[.)]$/,'')}`)
        marks.show()
        const sibling=facts.level>1
        write(part,sibling?'Add sibling part':'Add part',sibling?'Add a part after this one':'Add part')
        app.keys.describe(part,'part',sibling?'Add a part after this one':'Add part')
        nested.hidden=!sibling || !commands.partInside.can(idNow())
        layout.hidden=!commands.hasParts(idNow())
        beside.hidden=!layout.hidden
        more.hidden=app.settings.inspector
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
    if (insertDoc!==editor.state.doc || !insertSelection.eq(editor.state.selection)) {
      insertDoc=editor.state.doc
      insertSelection=editor.state.selection
      if (add.getAttribute('aria-expanded')!=='true') hideInsert()
    }
    const working=document.activeElement===view.dom || view.dom.contains(document.activeElement) || overlay.contains(document.activeElement) || app.isTool(document.activeElement) || menuOpen()
    target=dragging || bands.editing() ? null : findTarget()
    const box=target && boxOf(target)
    if (!target || !box || !box.width && !box.height) {
      for (const part of [frame,grip,actions,bar,...sizing ? [] : handles]) part.hidden=true
      points.show(null)
      if (sizing) sizing()
      else showHover()
      return
    }
    const spot=at(box)
    frame.hidden=!target.frame
    if (target.frame) {
      set(frame,{left:spot.left-6,top:spot.top-4,width:spot.width+12,height:spot.height+8})
      frame.classList.toggle('chosen',target.chosen)
    }
    grip.hidden=actions.hidden=!target.frame
    if (target.frame) {
      set(grip,{left:spot.left-26,top:spot.top-2})
      // Right of a part that has another one beside it is the letter of that one, so the button goes under the grip.
      if (target.dom.parentElement?.matches('.beside')) set(actions,{left:spot.left-28,top:spot.top+23})
      else set(actions,{left:spot.right+7,top:spot.top-2})
    }
    // What is inside a question shows which one that is.
    const owner=target.frame ? null : current(editor.state),around=owner && view.nodeDOM(owner.pos)
    frame.classList.toggle('around',Boolean(around))
    if (around instanceof Element) {
      const spot=at(around.getBoundingClientRect())
      frame.hidden=false
      frame.classList.remove('chosen')
      set(frame,{left:spot.left-6,top:spot.top-4,width:spot.width+12,height:spot.height+8})
    }
    points.show(target)
    const resizable=target.kind==='answerSpace' ? ['s'] : target.kind==='diagram' ? ['s','e','se'] : target.kind==='image' ? ['e','se'] : []
    showHandles(target.dom,resizable)
    bar.hidden=typing && target.kind!=='math' || !working || points.dragging
    if (!bar.hidden) {
      showBar(target.kind)
      const viewport=canvas.getBoundingClientRect(),base=stage.getBoundingClientRect(),spot=freeSpot(box,viewport)
      if (spot) set(bar,{left:spot.x-base.left,top:spot.y-base.top})
      else if (!bar.contains(document.activeElement) && !menuOpen()) bar.hidden=true
    }
    showHover()
    if (insertAt===null) showSelectedInsert()
  }
  function showSelectedInsert() {
    if (typing || dragging || menuOpen() || !target?.id || app.pages.snapshot.focused) return
    const main=find(editor.state.doc,app.mainOf(target.id)),dom=main && view.nodeDOM(main.pos)
    const box=dom instanceof Element ? dom.getBoundingClientRect() : null
    const sheet=box && [...$('sheets').children].map(dom=>dom.getBoundingClientRect()).find(sheet=>box.bottom>=sheet.top && box.bottom<=sheet.bottom)
    const viewport=canvas.getBoundingClientRect()
    if (sheet && box.bottom>viewport.top && box.bottom<viewport.bottom-20) positionInsert(main.pos+main.node.nodeSize,box.bottom+3,sheet)
  }
  /** Find room above the selection first, keeping the toolbar clear of the document text. */
  function freeSpot(box,viewport) {
    const height=bar.offsetHeight,width=bar.offsetWidth,first=viewport.top+6,last=viewport.bottom-height-6
    if (box.bottom<viewport.top || box.top>viewport.bottom || last<first || width>canvas.clientWidth-12) return null
    const start=viewport.left+6,end=viewport.left+canvas.clientWidth-width-6
    const clamp=x=>Math.max(start,Math.min(x,end))
    const near=clamp(target.range || target.kind==='math' ? box.left+(box.width-width)/2 : box.left-6)
    const words=[]
    for (const dom of editor.view.dom.querySelectorAll('p,h1,h2,h3,.section,.question-label,.mark,.math-block,.diagram,.picture,.answer-space:not([data-kind=blank]) .piece')) {
      const own=dom.getBoundingClientRect()
      if (!own.height || own.bottom<first || own.top>viewport.bottom) continue
      if (!dom.matches('p,h1,h2,h3,.section')) {words.push(own);continue}
      const range=document.createRange()
      range.selectNodeContents(dom)
      words.push(...[...range.getClientRects()].filter(rect=>rect.width))
    }
    const overlaps=(rect,x,y)=>rect.left<x+width && rect.right>x && rect.top<y+height && rect.bottom>y
    const clear=(x,y)=>!overlaps(box,x,y) && !words.some(rect=>overlaps(rect,x,y))
    const above=box.top-height-(target.frame ? 19 : 9),below=box.bottom+9
    const xs=[near,clamp(box.right-width+6),start,end]
    for (const y of [above,below,first,last]) {
      if (y<first || y>last) continue
      for (const x of xs) if (clear(x,y)) return {x,y}
    }
    // On a crowded page, look beside the selection and along the workspace edges.
    for (const y of [Math.max(first,Math.min(box.top,last)),...words.map(rect=>rect.bottom+4).sort((a,b)=>Math.abs(a-above)-Math.abs(b-above))]) {
      if (y<first || y>last) continue
      for (const x of xs) if (clear(x,y)) return {x,y}
    }
    return null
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

  // What a press would edit -----------------------------------------------------
  const reachAt=event=>reachOf(view.dom,event.target,event.clientX,event.clientY,app.pages.zoom)
  /** @type {Element|null} */
  let lit=null
  const light=dom=>{
    if (lit===dom) return
    lit?.classList.remove('near')
    dom?.classList.add('near')
    lit=dom
  }
  function hideReach() {
    reachBox.hidden=true
    light(null)
    delete view.dom.dataset.reach
  }
  /** Shows what a press here would open: the question or the line, with its number. */
  function showReach(event) {
    if (dragging || typing || event.buttons || event.pointerType==='touch' || menuOpen() || app.equations.open) return hideReach()
    const reach=reachAt(event)
    if (!reach) return hideReach()
    const {kind,question,block}=reach,label=question?.querySelector(':scope > .question-label')||null
    view.dom.dataset.reach=kind
    light(kind==='object' ? null : kind==='mark' ? block : label)
    // A thing that is pressed by itself has an outline of its own. So has the question that is written in already.
    const shown=question||block,now=kind==='words' && (question ? target?.frame && target.dom===question : block.contains(view.domAtPos(editor.state.selection.from).node))
    reachBox.hidden=kind==='object' || kind==='mark' || Boolean(now)
    if (reachBox.hidden) return
    const box=shown.getBoundingClientRect(),sheet=[...$('sheets').children].map(dom=>dom.getBoundingClientRect()).find(sheet=>event.clientY>=sheet.top && event.clientY<=sheet.bottom && event.clientX>=sheet.left && event.clientX<=sheet.right)
    // Of a question on two pages, the page under the pointer.
    const top=Math.max(box.top-4,sheet ? sheet.top+6 : -Infinity),bottom=Math.min(box.bottom+4,sheet ? sheet.bottom-6 : Infinity),spot=at(box)
    set(reachBox,{left:spot.left-6,top:spot.top+top-box.top,width:box.width+12,height:Math.max(0,bottom-top)})
    reachBox.classList.toggle('whole',kind==='label')
  }
  // A press beside the words goes to the words that were shown. On the words themselves the browser finds the letter.
  view.dom.addEventListener('mousedown',event=>{
    hideReach()
    if (event.button || event.shiftKey || event.metaKey || event.ctrlKey) return
    const reach=reachAt(event)
    if (!reach || reach.native || reach.kind==='mark') return
    event.preventDefault()
    event.stopImmediatePropagation()
    app.equations.finish()
    if (reach.kind==='label') selectQuestion(editor,reach.question?.dataset.id)
    else if (reach.block.isConnected) {
      const pos=letterAt(view,reach.block,event.clientX,event.clientY)
      view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(pos))))
      view.focus()
    }
    place()
  },true)

  // Changing a size ------------------------------------------------------------
  const posOf=dom=>{
    let found=null
    editor.state.doc.descendants((node,pos)=>{
      if (found===null && ['answerSpace','diagram','image'].includes(node.type.name) && view.nodeDOM(pos)===dom) found=pos
      return found===null
    })
    return found
  }
  const long=pixels=>inches(pixels,app.settings.unit)
  for (const handle of handles) handle.addEventListener('pointerdown',event=>{
    const found=posOf(handle.target)
    if (event.button || found===null) return
    event.preventDefault()
    event.stopPropagation()
    const {way}=handle.dataset,node=editor.state.doc.nodeAt(found),{attrs}=node,kind=node.type.name,zoom=app.pages.zoom
    const start={width:attrs.width||handle.target.getBoundingClientRect().width/zoom,height:attrs.height},most=handle.target.parentElement.clientWidth
    const names=kind==='answerSpace' ? ['height'] : kind==='image' ? ['width'] : ['width','height'],before=Object.fromEntries(names.map(name=>[name,attrs[name]]))
    /** @type {number|null} */
    let pos=found
    let pointer=event,now=before,scrolled=0,frameAt=0,time=performance.now()

    /** What is being sized, or nothing when it has left the document. */
    const here=()=>{
      const own=pos===null ? null : editor.state.doc.nodeAt(pos)
      return own?.type===node.type ? own : null
    }
    // Something else can change the document during the drag, such as an undo.
    const keepPlace=({transaction})=>{
      if (!transaction.docChanged || pos===null) return
      const to=transaction.mapping.mapResult(pos)
      pos=to.deleted ? null : to.pos
    }
    const write=(change,step)=>{
      const tr=editor.state.tr
      for (const [name,value] of Object.entries(change)) tr.setNodeAttribute(/** @type {number} */(pos),name,value)
      view.dispatch(step ? tr : tr.setMeta('addToHistory',false))
    }
    const same=(a,b)=>names.every(name=>a[name]===b[name])
    /** The size for where the pointer is. It always comes from the size at the press and the way that the pointer and the
     * person's scrolling went since. Nothing that the layout of the pages does can change it. */
    const wanted=()=>{
      const dx=(pointer.clientX-event.clientX)/zoom,dy=(pointer.clientY-event.clientY+scrolled)/zoom,exact=pointer.altKey
      const size=(from,by,unit,least,most)=>Math.abs(by)<(exact ? .5 : unit/2) ? null : Math.max(least,Math.min(most,Math.round((from+by)/(exact ? 1 : unit))*(exact ? 1 : unit)))
      if (kind==='answerSpace') return {height:size(start.height,dy,steps[attrs.kind],steps[attrs.kind],4000)??before.height}
      const width=way==='s' ? null : size(start.width,dx,8,kind==='image'?24:100,most)
      return {width:width??before.width,...(kind==='image' ? {} : {height:(way==='e' ? null : size(start.height,dy,8,65,650))??before.height})}
    }
    const apply=()=>{
      const next=wanted()
      if (same(next,now)) return
      now=next
      write(now,false)
      app.pages.layout()
    }
    /** Moves the page, and says how far it really went. */
    const scroll=by=>{
      const from=canvas.scrollTop
      canvas.scrollTop+=by
      scrolled+=canvas.scrollTop-from
    }
    /** Once for each picture on the screen, however many moves came in. */
    const tick=at=>{
      frameAt=requestAnimationFrame(tick)
      const passed=Math.min(50,Math.max(0,at-time)),view2=canvas.getBoundingClientRect(),went=pointer.clientY-event.clientY
      time=at
      // Near the edge of the window the page moves along, at the same speed whether the pointer moves or not. A handle that
      // was there at the press waits until it is pulled further.
      const past=went>8 ? pointer.clientY-view2.bottom+24 : went<-8 ? pointer.clientY-view2.top-24 : 0
      if (past*went>0) scroll(Math.sign(past)*passed*(.04+Math.min(1,Math.abs(past)/80)*.21))
      if (here()) apply()
    }
    dragging=true
    handle.classList.add('held')
    document.body.dataset.sizing=way
    sizing=()=>{
      const dom=here() && view.nodeDOM(/** @type {number} */(pos))
      if (!(dom instanceof HTMLElement)) {badge.hidden=true;showHandles(null,[]);return}
      showHandles(dom,[way])
      const box=dom.getBoundingClientRect(),base=stage.getBoundingClientRect()
      badge.hidden=same(now,before) && pointer===event
      badge.textContent=kind==='answerSpace' ? spaceSize({...attrs,...now},app.settings.unit) : `${long(box.width/zoom)} × ${long(box.height/zoom)}`
      set(badge,{left:pointer.clientX-base.left+16,top:Math.min(pointer.clientY+14,canvas.getBoundingClientRect().bottom-76)-base.top})
    }
    editor.on('transaction',keepPlace)
    place()
    frameAt=requestAnimationFrame(tick)
    const signal=followPress(event,{
      move:next=>{pointer=next;sizing?.()},
      end:how=>{
        cancelAnimationFrame(frameAt)
        if (how!=='escape' && here()) apply()
        editor.off('transaction',keepPlace)
        dragging=false
        sizing=null
        badge.hidden=true
        handle.classList.remove('held')
        delete document.body.dataset.sizing
        if (here()) {
          const last=now
          // The whole drag is one step for Undo, and none when the size is what it was.
          if (!same(last,before)) write(before,false)
          const {tr}=editor.state
          if (how!=='escape' && !same(last,before)) for (const name of names) tr.setNodeAttribute(/** @type {number} */(pos),name,last[name])
          view.dispatch(tr.setSelection(NodeSelection.create(tr.doc,/** @type {number} */(pos))))
          app.pages.layout()
          view.focus()
        }
        place()
      },
    })
    // The wheel moves the page during a drag, and that counts as a part of the way.
    addEventListener('wheel',wheel=>{
      wheel.preventDefault()
      wheel.stopPropagation()
      if (!wheel.ctrlKey) scroll(wheel.deltaY*(wheel.deltaMode===1 ? 16 : wheel.deltaMode===2 ? canvas.clientHeight : 1))
    },{signal,capture:true,passive:false})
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
    const {clientX:x,clientY:y}=event,dom=view.nodeDOM(find(editor.state.doc,id).pos)
    let moving=false,to=null,scrolling=0
    const end=()=>{
      clearInterval(scrolling)
      dragging=false
      line.hidden=badge.hidden=true
      dom.classList?.remove('dragged')
      document.body.classList.remove('dragging')
    }
    followPress(event,{move:next=>{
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
    },end:how=>{
      end()
      if (!moving) return
      if (how==='up' && to) {
        move(editor,id,to)
        app.pages.layout()
        app.reveal(id)
      }
      place()
    }})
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
    const reach=event.button || event.pointerType==='touch' ? null : reachAt(event)
    if (reach?.kind==='label') drag(reach.question?.dataset.id,event)
  },true)

  // Putting something between two blocks ---------------------------------------
  /** The edge between two blocks that the pointer is near. */
  function edgeNear(event) {
    const {doc}=editor.state,inside=/** @type {any} */(document.elementsFromPoint(event.clientX,event.clientY).find(item=>view.dom.contains(item))?.closest('.question'))
    const found=[]
    const consider=(node,start,dom)=>{
      let before
      node.forEach((child,offset,index)=>{
        const pos=start+offset,box=/** @type {any} */(view.nodeDOM(pos))?.getBoundingClientRect?.()
        if (!box?.height) return
        const gap=before ? box.top-before.bottom : 0
        if (gap>0 && gap<40) found.push({pos,y:before.bottom+gap/2})
        else {
          if (index || dom===null) found.push({pos,y:box.top-2})
          if (before) found.push({pos,y:before.bottom+3})
        }
        // Between parts that are beside or below each other, the end of the one that the pointer is at.
        if (child.type.name==='parts') child.forEach((part,offset)=>{
          const at=pos+1+offset,cell=/** @type {any} */(view.nodeDOM(at))?.getBoundingClientRect?.(),last=part.lastChild
          if (!cell?.height || last.type.name==='parts' || event.clientX<cell.left || event.clientX>cell.right) return
          const end=at+part.nodeSize-1,below=/** @type {any} */(view.nodeDOM(end-last.nodeSize))?.getBoundingClientRect?.()
          if (below) found.push({pos:end,y:below.bottom+3,also:cell.bottom+3})
        })
        before=child.type.name==='parts' ? null : box
        if (before && index===node.childCount-1) found.push({pos:pos+child.nodeSize,y:box.bottom+3})
      })
    }
    if (inside) {
      const place=find(doc,inside.dataset.id)
      if (place) consider(place.node,place.pos+1,inside)
    }
    consider(doc,0,null)
    const near=found.map(item=>({...item,away:Math.min(...[item.y,item.also??item.y].map(y=>Math.abs(y-event.clientY)))})).filter(item=>item.away<9).sort((a,b)=>a.away-b.away)[0]
    return near||null
  }
  function showInsert(event) {
    if (event.target===add || add.contains(event.target) || add.getAttribute('aria-expanded')==='true') return
    if (dragging || typing || event.buttons || menuOpen() || app.equations.open || !(event.target instanceof Node) || !view.dom.contains(event.target)) {
      hideInsert()
      showSelectedInsert()
      return
    }
    const sheet=[...$('sheets').children].map(dom=>dom.getBoundingClientRect()).find(box=>event.clientX>=box.left && event.clientX<=box.right && event.clientY>=box.top && event.clientY<=box.bottom)
    // On the way to the button, left of the words, the place stays.
    if (sheet && insertAt!==null && event.clientX<guide.getBoundingClientRect().left && event.clientX>add.getBoundingClientRect().left-12 && Math.abs(event.clientY-insertY)<18) return
    const near=sheet && edgeNear(event)
    if (!near) {hideInsert();showSelectedInsert();return}
    positionInsert(near.pos,near.y,sheet)
  }
  function positionInsert(pos,y,sheet) {
    insertAt=pos
    add.hidden=guide.hidden=false
    const topLevel=!editor.state.doc.resolve(pos).depth
    addLabel.textContent=topLevel ? 'Question' : 'Insert'
    add.title=topLevel ? 'Add a question here' : 'Insert here'
    add.setAttribute('aria-label',add.title)
    insertY=y
    const base=stage.getBoundingClientRect(),margin=app.page.left*app.pages.zoom,owner=topLevel ? null : /** @type {any} */(view.nodeDOM(editor.state.doc.resolve(pos).before()))
    const content=owner?.querySelector?.(':scope > .question-content')?.getBoundingClientRect()
    const left=(content ? content.left : sheet.left+margin)-base.left,width=content ? content.width : sheet.width-margin-app.page.right*app.pages.zoom,top=y-base.top
    add.classList.toggle('inner',Boolean(content))
    set(guide,{left,top,width})
    // The button is beside the words and never over them: in the margin of the page, or under the number of the question.
    if (content) {set(add,{left:left-3,top:top-6});return}
    const edge=canvas.getBoundingClientRect().left-base.left,end=Math.min(left-4,Math.max(left-30,edge+28))
    add.classList.toggle('tight',end-edge<100)
    const held=!grip.hidden && end>grip.offsetLeft && top+12>grip.offsetTop && top-12<grip.offsetTop+grip.offsetHeight
    set(add,{left:end,top:held ? grip.offsetTop+grip.offsetHeight+2 : top-12})
  }
  const hideInsert=()=>{add.hidden=guide.hidden=true;insertAt=null}
  add.onmousedown=event=>event.preventDefault()
  add.onclick=event=>{
    const pos=insertAt
    openMenu(add,app.insertItems(pos),{label:'Put here',keyboard:!event.detail,closed:hideInsert})
  }

  add.onfocus=()=>{guide.hidden=false}
  canvas.addEventListener('pointermove',event=>{
    if (typing && (event.movementX || event.movementY)) {typing=false;place()}
    const space=/** @type {any} */(event.target).closest?.('.answer-space')
    if (!dragging && !handles.includes(/** @type {any} */(event.target)) && space!==hovered) {hovered=space||null;showHover()}
    showReach(event)
    showInsert(event)
  })
  canvas.addEventListener('pointerleave',()=>{hideReach();if (add.getAttribute('aria-expanded')!=='true' && document.activeElement!==add) {hideInsert();showSelectedInsert()}})
  view.dom.addEventListener('keydown',event=>{
    if (event.key==='Escape') typing=false
    if (event.key.length===1 && !event.metaKey && !event.ctrlKey || ['Backspace','Delete','Enter'].includes(event.key)) {
      typing=true
      hideReach()
      hideInsert()
    }
  },true)
  canvas.addEventListener('scroll',()=>{hideReach();if (add.getAttribute('aria-expanded')!=='true' && document.activeElement!==add) hideInsert();place()},{passive:true})
  addEventListener('resize',place)
  app.on('update',place)
  app.on('settings',()=>requestAnimationFrame(place))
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
  const rooms=element('div','page-rooms')
  overlay.prepend(rooms,notes)
  /** Says why a page has a lot of room left, and what can be done about it. */
  function showNotes() {
    const {moved,overflows,focused}=app.pages.snapshot,{height,bottom}=app.pages.size,zoom=app.pages.zoom
    notes.replaceChildren(...focused ? [] : [...moved.filter(item=>item.left>150 && app.facts.questions.get(item.id)?.level===1).map(item=>{
      const facts=app.facts.questions.get(item.id),note=element('div','page-note'),number=facts.label.replace(/[.)]$/,'')
      note.append(element('span','',`Question ${number} did not fit here. It needs ${long(item.short)} more.`))
      const fit=app.canFit(item.id,item.short) ? tool({label:'Make it fit, with a smaller answer space',text:'Make it fit',run:()=>app.fit(item.id,item.short)}) : null
      const loose=tool({label:'Let it split, so it begins here and goes on after this page',text:'Let it split',run:()=>commands.attrs.run(item.id,{keep:false})})
      note.append(...[fit,loose].filter(Boolean))
      note.dataset.page=item.page
      return note
    }),...overflows.map(item=>{
      const note=element('div','page-note warning')
      note.append(icon('alert'),element('span','',`This is ${long(item.by)} taller than the page, and its end is not printed.`))
      note.dataset.page=item.page
      return note
    })])
    const sheets=[...$('sheets').children]
    rooms.replaceChildren(...focused ? [] : app.pages.snapshot.pages.flatMap(({number,room})=>{
      const box=sheets[number-1]?.getBoundingClientRect()
      if (!box || moved.some(item=>item.page===number) || overflows.some(item=>item.page===number)) return []
      const line=element('div','page-room'),spot=at(box),left=app.page.left*zoom
      line.append(element('span','',long(room)+' left'))
      set(line,{left:spot.left+left,top:spot.top+(height-bottom)*zoom,width:spot.width-left-app.page.right*zoom})
      return [line]
    }))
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
