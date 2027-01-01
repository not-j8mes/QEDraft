// The small toolbar over whatever is selected on the page, and the thin outline around the selected question. It has only
// what is useful for that selection, and it goes when nothing is selected. None of it is part of the page, so it never prints.
import {AlignCenter,AlignLeft,AlignRight,ArrowDown,ArrowUp,Bold,ChevronDown,CopyPlus,Italic,LayoutGrid,ListPlus,MoreHorizontal,Sigma,
  SlidersHorizontal,Subscript,Superscript,Trash2,Underline} from 'lucide'
import {$,element} from './dom.js'
import {bindRoving} from './editor-commands.js'
import {bindMarkInput} from './mark-controls.js'
import {createSpaceControl} from './space-control.js'
import {spaceOf} from './answer-space.js'
import {formatMarks,questionMarks} from './authoring.js'
import {mathTile} from './math-editor.js'
import {quickMath} from './math-catalog.js'

// Free paper around a question, inside its outline.
const room=6

/** @param {any} options */
export function createPageContext({overlay,getEditor,isOn,getKind,getEntry,getName,select,finishEditing,icon,openMenu,spaceMenuFor,fillSpace,changeSpace,
  setMarks,restoreMarks,addPart,layoutMenuFor,duplicate,remove,move,moreFor,settings,removeObject,objectSettings,titleSettings,sectionSettings,removeLine,
  moreMaths,fitOffer,makeItFit}) {
  const {root,viewport}=overlay
  const bar=element('div','page-toolbar'),outlines=element('div','question-outlines')
  bar.id='pageToolbar'
  bar.setAttribute('role','toolbar')
  bar.hidden=outlines.hidden=true
  root.prepend(outlines)
  root.append(bar)
  let kind='',shownId='',typing=false,dismissed=true,level='auto'

  const button=(label,glyph,run,text='')=>{
    const node=element('button','tool')
    node.type='button'
    node.title=label
    node.setAttribute('aria-label',label)
    if (glyph) node.append(icon(glyph,16))
    if (text) node.append(element('span','',text))
    if (run) node.onclick=run
    return node
  }
  const command=(cmd,label,glyph)=>{
    const node=button(label,glyph)
    node.dataset.cmd=cmd
    return node
  }
  const group=(...nodes)=>{
    const node=element('div','tool-set')
    node.append(...nodes)
    return node
  }
  const entry=()=>getEntry(shownId)
  const guarded=run=>()=>{if (entry() && finishEditing('controls')) run(entry())}

  // Question: everything that is about all of it.
  const nameButton=button('Question actions',null,null)
  nameButton.className='tool tool-name'
  nameButton.setAttribute('aria-haspopup','menu')
  nameButton.setAttribute('aria-expanded','false')
  const marksField=element('label','tool-marks'),marks=element('input'),marksUnit=element('span','','marks')
  Object.assign(marks,{type:'number',min:'0',max:'9999',step:'any',id:'toolbarMarks'})
  marksField.append(marks,marksUnit)
  const note=element('div','tool-note')
  const marksControl=bindMarkInput(marks,{getQuestion:()=>entry()?.question,change:setMarks,restore:restoreMarks,place:node=>note.append(node)})
  marks.addEventListener('keydown',event=>{
    if (event.key!=='Enter' || marksControl.wrong) return
    event.preventDefault()
    getEditor().view.focus()
  })
  const described=element('span','sr-only')
  described.id='toolbarQuestion'
  const space=createSpaceControl({
    select:()=>Boolean(entry()) && (select(shownId),true) && finishEditing('controls'),icon,describedBy:described.id,
    openMenu:opener=>openMenu(spaceMenuFor(entry(),()=>fillSpace(shownId)),opener),
    resize:height=>{
      const {question}=entry()
      changeSpace(question,{work:spaceOf(question).work,height},'space:'+question.id)
    },
  })
  const addPartButton=button('Add part',ListPlus,guarded(addPart),'Part')
  const layoutButton=button('Layout of the parts',LayoutGrid,null)
  layoutButton.setAttribute('aria-haspopup','menu')
  layoutButton.setAttribute('aria-expanded','false')
  layoutButton.onclick=guarded(item=>openMenu(layoutMenuFor(item),layoutButton))
  const more=button('More actions',MoreHorizontal,null)
  more.setAttribute('aria-haspopup','menu')
  more.setAttribute('aria-expanded','false')
  nameButton.onclick=guarded(item=>openMenu(moreFor(item),nameButton))
  more.onclick=guarded(item=>openMenu(moreFor(item),more))
  const up=button('Move up',ArrowUp,guarded(item=>move(item,-1))),down=button('Move down',ArrowDown,guarded(item=>move(item,1)))
  const questionTools=[described,group(nameButton,marksField),group(addPartButton,layoutButton,space.host),
    group(button('Make a copy',CopyPlus,guarded(duplicate)),up,down,button('Settings',SlidersHorizontal,guarded(item=>settings(item))),
      button('Delete',Trash2,guarded(remove)),more)]

  // Selected words, and lines of the title.
  const toQuestion=button('Show the tools of the question',null,()=>{level='question';refresh()})
  toQuestion.className='tool tool-name'
  const letters=group(command('bold','Bold',Bold),command('italic','Italic',Italic),command('underline','Underline',Underline))
  const raised=group(command('superscript','Superscript',Superscript),command('subscript','Subscript',Subscript))
  const side=group(command('justifyLeft','Align left',AlignLeft),command('justifyCenter','Centre',AlignCenter),command('justifyRight','Align right',AlignRight))
  const wordTools=[letters,raised,side]
  const titleTools=[letters,side,group(button('Title settings',SlidersHorizontal,()=>titleSettings()),button('Remove this line',Trash2,()=>removeLine()))]
  const sectionTools=[group(button('Section settings',SlidersHorizontal,()=>sectionSettings(),'Section settings'))]
  const removeOne=button('Delete',Trash2,()=>removeObject())
  const objectSlot=element('div','object-tools')
  const objectTools=[objectSlot,group(button('Properties',SlidersHorizontal,()=>objectSettings()),removeOne)]
  // An open equation: what is used most often, then its own steps. The rest is in the maths bar.
  const equationSlot=element('div','equation-slot'),tiles=element('div','tool-set equation-tools')
  const fillTiles=()=>tiles.replaceChildren(...quickMath.slice(0,5).map(item=>{
    const tile=mathTile(item)
    tile.classList.add('tool')
    return tile
  }),button('More symbols',Sigma,()=>moreMaths()))
  const equationTools=[tiles,equationSlot]
  const spaceSet=group()
  const spaceTools=[spaceSet,group(button('Remove this space',Trash2,()=>removeObject()))]

  bar.append(note)
  const fit=element('div','tool-fit')
  fit.setAttribute('role','status')
  fit.hidden=true
  bar.append(fit)
  // Everything stays in the bar, because some of it also belongs to the other way to write. Only what is useful is shown.
  const sets={question:questionTools,words:[toQuestion,...wordTools],title:titleTools,instructions:wordTools,section:sectionTools,
    object:[toQuestion,...objectTools],space:[toQuestion,...spaceTools],equation:equationTools}
  const every=[...new Set([toQuestion,...Object.values(sets).flat()])]
  bar.prepend(...every)
  const fill=next=>{
    if (next==='equation') fillTiles()
    // One space control serves both the question and the space on its own.
    if (next==='space') spaceSet.append(space.host)
    else if (next==='question') questionTools[2].append(space.host)
    for (const node of every) node.hidden=!sets[next].includes(node)
  }
  const nodeOf=id=>id ? $('printEditor').querySelector(`.question[data-question-id="${CSS.escape(id)}"]`) : null
  /** The parts of something that are on paper, one for each page it is on. */
  function onPaper(node,space={x:0,end:0,y:0}) {
    const papers=overlay.sheets()
    return overlay.parts(node).flatMap(box=>papers.map(sheet=>({left:Math.max(box.left-space.x,sheet.left+2),right:Math.min(box.right+space.end,sheet.right-2),
      top:Math.max(box.top-space.y,sheet.top+4),bottom:Math.min(box.bottom+space.y,sheet.bottom-4)}))).filter(part=>part.bottom-part.top>4 && part.right-part.left>4)
  }
  function outline(node,strong) {
    outlines.hidden=!node
    if (!node) return
    const parts=onPaper(node,{x:room+2,end:room,y:room-1})
    outlines.classList.toggle('whole',Boolean(strong))
    while (outlines.children.length<parts.length) outlines.append(element('div','question-outline'))
    while (outlines.children.length>parts.length) outlines.lastChild.remove()
    parts.forEach((part,index)=>Object.assign(/** @type {any} */(outlines.children[index]).style,
      {left:part.left+'px',top:part.top+'px',width:part.right-part.left+'px',height:part.bottom-part.top+'px'}))
  }
  /** Over the selection, or under it where that is out of sight. It stays in sight for as long as the selection does. */
  function put(box) {
    const seen=overlay.visible(),{offsetWidth:width,offsetHeight:height}=bar,gap=room+4
    const left=Math.max(seen.left+8,Math.min(seen.right-width-8,box.left))
    const over=box.top-gap-height,under=box.bottom+gap
    const top=over>=seen.top+4 ? over : under+height<=seen.bottom-4 && box.bottom-box.top<seen.bottom-seen.top-160 ? under : seen.top+6
    bar.style.left=left+'px'
    bar.style.top=top+'px'
    const away=box.bottom<seen.top || box.top>seen.bottom
    bar.classList.toggle('away',away)
  }
  function selectionBox(state) {
    const {view}=getEditor(),{from,to}=state.selection
    const range=document.createRange()
    const start=view.domAtPos(from),end=view.domAtPos(to)
    range.setStart(start.node,start.offset)
    range.setEnd(end.node,end.offset)
    return overlay.measure(range)
  }
  function place(on) {
    if (overlay.dragging) {overlay.fade(bar,false);return}
    const now=on && isOn() && !dismissed ? getKind() : null
    if (!now) {
      bar.hidden=outlines.hidden=true
      kind=''
      return
    }
    const {name,id,node,whole}=now,next=level==='question' && id && name!=='equation' ? 'question' : name
    const question=nodeOf(id)
    outline(question,whole)
    shownId=id||''
    if (next!==kind) {fill(next);kind=next}
    bar.hidden=false
    show(next)
    const typed=typing && !bar.contains(document.activeElement)
    bar.classList.toggle('quiet',typed)
    const box=next==='question' && question ? onPaper(question)[0]||overlay.measure(question)
      : node ? overlay.measure(node) : selectionBox(getEditor().state)
    put(box)
  }
  function show(next) {
    const item=entry()
    bar.setAttribute('aria-label',next==='question' ? getName(shownId)||'Question' : {words:'Selected text',title:'Title',instructions:'Instructions',
      section:'Section',object:'Selected object',space:'Answer space',equation:'Equation'}[next])
    toQuestion.hidden=!item || next==='question' || !sets[next].includes(toQuestion)
    showFit(next==='question' && item)
    if (!item) return
    const {question,items,level:depth}=item,name=getName(shownId)
    described.textContent=name
    toQuestion.textContent=name.replace('Question ','').replace(' part ',' ')
    const label=element('span','',depth===1 ? name : name.replace('Question ','').replace(' part ',' '))
    nameButton.replaceChildren(label,icon(ChevronDown,13))
    nameButton.setAttribute('aria-label',name+' actions')
    if (marks!==document.activeElement) marksControl.sync(question)
    marks.setAttribute('aria-label','Marks for '+name)
    marks.title='Marks. Leave this empty to add up the marks of the parts.'
    marks.placeholder=question.children.length ? formatMarks(questionMarks(question).total) : '–'
    marksUnit.textContent=questionMarks(question).total===1?'mark':'marks'
    addPartButton.disabled=depth>=3
    addPartButton.title=depth===1?'Add part':'Add smaller part'
    addPartButton.setAttribute('aria-label',addPartButton.title)
    layoutButton.hidden=!question.children.length
    const at=items.indexOf(question)
    up.disabled=at===0
    down.disabled=at===items.length-1
    space.show(spaceOf(question))
  }
  // Says that a question does not fit where it is, and does what would help.
  function showFit(item) {
    const offer=item && fitOffer(item.question.id),amount=offer && Math.max(.01,Math.ceil(offer.short/.96)/100)
    const text=!offer ? '' : offer.tall ? `${amount} in too tall for one page.` : `Needs ${amount} in more to fit on page ${offer.page}.`
    fit.hidden=!text
    if (fit.dataset.text===text) return
    fit.dataset.text=text
    fit.replaceChildren(text,' ',...(text?[button('Make it fit',null,()=>makeItFit(shownId),'Make it fit')]:[]))
  }
  bindRoving(bar,{buttons:()=>[...bar.querySelectorAll('button,select')].filter(node=>!node.closest('.equation-draft-actions,.math-popover'))})
  // A press on the toolbar leaves the words selected.
  bar.addEventListener('pointerdown',event=>{if (!(/** @type {any} */(event.target)).closest('input,select')) event.preventDefault()})
  bar.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || event.defaultPrevented) return
    event.preventDefault()
    event.stopPropagation()
    getEditor().view.focus()
  })
  function refresh() {overlay.refresh()}
  // While somebody types, the toolbar is out of the way. It comes back with the pointer.
  const settle=()=>{
    if (!typing) return
    typing=false
    bar.classList.remove('quiet')
  }
  viewport.addEventListener('pointermove',settle,{passive:true})
  viewport.addEventListener('pointerdown',settle,{passive:true})
  overlay.add({name:'context',place})
  return {
    bar,objectSlot,equationSlot,refresh,
    /** The selection moved. @param {boolean} [byKeys] */
    moved(byKeys=false) {
      dismissed=false
      level='auto'
      if (byKeys) typing=true
      refresh()
    },
    typed() {typing=true;bar.classList.add('quiet')},
    dismiss() {dismissed=true;refresh()},
    get dismissed() {return dismissed},
    focusMarks() {
      dismissed=false
      typing=false
      level='question'
      overlay.place()
      marks.focus({preventScroll:true})
      marks.select()
    },
    focusSpace() {
      dismissed=false
      typing=false
      if (getKind()?.name!=='space') level='question'
      overlay.place()
      space.focus()
    },
  }
}
