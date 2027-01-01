import {Extension} from '@tiptap/core'
import {NodeSelection,Plugin,PluginKey,Selection} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {closeHistory} from '@tiptap/pm/history'
import {loadMath,mathRuntime,renderMath} from './math-runtime.js'
import {mathShortcuts,quickMath,searchMath,structureGroups,symbolGroups} from './math-catalog.js'
import {equationIssue,equationLimit,stripMathPlaceholders} from './math-notation.js'

function styleMathPlaceholders(math) {
  // MathLive 0.111 renders placeholder atoms as ordinary glyph spans without a
  // placeholder class. A digit gives fences and radicals normal character height.
  // The nonbreaking space identifies the slot without confusing it with a typed 0.
  const symbol='0\u00a0'
  math.placeholderSymbol=symbol
  const root=math.shadowRoot
  const style=document.createElement('style')
  style.textContent=`
    [data-math-slot] {
      display: inline-block;
      inline-size: .5em;
      block-size: .644em;
      vertical-align: baseline;
      overflow: hidden;
      padding: 0;
      color: transparent !important;
      background: transparent;
      opacity: 1;
      border-radius: .08em;
      box-shadow: inset 0 0 0 max(1px, .055em) var(--text-secondary, #636366);
    }
    .ML__container:has([data-math-slot].ML__selected):not(:has(.ML__selected[data-atom-id]:not([data-math-slot]))) {
      --_selection-background-color: transparent;
    }
    [data-math-slot].ML__selected {
      box-shadow: inset 0 0 0 max(1px, .055em) var(--text-primary, #1d1d1f);
    }
  `
  root.append(style)
  // Each render replaces the glyph spans. Keep their atom IDs and hit targets.
  const observer=new MutationObserver(()=>{
    for (const glyph of root.querySelectorAll('.ML__latex [data-atom-id]:not(:has(*))')) {
      if (glyph.textContent===symbol) glyph.setAttribute('data-math-slot','')
    }
  })
  observer.observe(root,{childList:true,subtree:true})
  return observer
}

const draftKey=new PluginKey('equationDraft')
const equationTypes=['equationInline','equationBlock']
const historyKey='qedraft.math.symbols'
/** @type {(id:string)=>any} */
const get=id=>document.getElementById(id)
const mathArea='.math-commands,.math-popover,.inline-equation-editor,.equation-draft-actions,.math-bar,.equation-tools,.ML__keyboard'
const problems={
  empty:'Type an equation, or choose Cancel.',
  incomplete:'Fill each equation box, or choose Cancel.',
  unbalanced:'A { or } is missing from the LaTeX. Add it, or choose Cancel.',
  long:'Use an expression under 10,000 characters, or choose Cancel.',
}
const isEquation=node=>equationTypes.includes(node?.type.name)
// On the printed page an equation on a line of its own can share that line with the marks.
const kindOf=node=>node.attrs.display ? 'equationBlock' : node.type.name
const isMark=node=>node.type.name==='assessmentMark'
/** Whether an equation is on the same line of the page as the marks of its question, or can only go there. */
function sharesLine(doc,range,type) {
  const line=doc.resolve(range.from).parent
  if (range.existing) return doc.nodeAt(range.from)?.attrs.display===true
  let marks=0,others=0
  line.forEach(node=>{if (isMark(node)) marks++;else if (!node.isText || node.text.trim()) others++})
  return type==='equationBlock' && line.isTextblock && marks>0 && !others
}

export const InlineEquationEditor=Extension.create({
  name:'inlineEquationEditor',
  addProseMirrorPlugins() {
    return [new Plugin({
      key:draftKey,
      state:{
        init:()=>null,
        apply(transaction,draft) {
          const next=transaction.getMeta(draftKey)
          if (next!==undefined) return next
          if (!draft || !transaction.docChanged) return draft
          const from=transaction.mapping.map(draft.from,1)
          return {...draft,from,to:draft.from===draft.to ? from : transaction.mapping.map(draft.to,-1)}
        },
      },
      props:{
        decorations(state) {
          const draft=draftKey.getState(state)
          if (!draft) return null
          const decorations=[Decoration.widget(draft.from,draft.widget,{
            key:'active-equation',side:-1,marks:draft.marks,ignoreSelection:true,stopEvent:()=>true,
          })]
          if (draft.existing) decorations.push(Decoration.node(draft.from,draft.to,{class:'equation-being-edited'}))
          return DecorationSet.create(state.doc,decorations)
        },
      },
    })]
  },
})

function button(label) {
  const control=document.createElement('button')
  control.type='button'
  control.textContent=label
  return control
}

export function mathTile(item) {
  const control=button('')
  control.dataset.math=item.id
  control.title=item.label
  control.setAttribute('aria-label',item.label)
  const notation=document.createElement('span')
  notation.setAttribute('aria-hidden','true')
  const fallback={fraction:'½',power:'xⁿ',sqrt:'√',subscript:'xₙ',brackets:'( )',absolute:'|x|'}[item.id]
  const latex=item.preview||item.code.replace(/#[?@]/g,'\\square ')
  if (!mathRuntime && fallback) notation.textContent=fallback
  else renderMath(notation,latex,{defaultMode:'inline-math'})
  control.append(notation)
  return control
}

function readHistory() {
  try {
    const value=JSON.parse(localStorage.getItem(historyKey))
    return value && typeof value==='object' && !Array.isArray(value) ? value : {}
  } catch { return {} }
}

// `reveal` brings the writing panel into view, and `onUnchanged` runs when an equation closes without an edit.
// `prepare` makes sure there is a place to write before a new equation or symbol is added.
export function createMathEditor({getEditor,getQuestionId,prepare=()=>true,onPreviewChange,showError,clearError,reveal,onUnchanged,shortcuts}) {
  const commands=document.querySelector('.math-commands')
  const palette=get('mathPalette')
  const categories=get('mathCategories')
  const tiles=get('mathTools')
  const menu=get('equationMenu')
  const options=get('equationOptions')
  const sourceButton=get('equationSource')
  const keyboardButton=get('equationKeyboard')
  const actions=get('equationActions')
  const status=get('equationStatus')
  const problem=get('equationProblem')
  const resume=get('equationResume')
  const search=get('mathSearch')
  const placementButtons=[...menu.querySelectorAll('[data-equation-placement]')]
  const allSymbols=Object.values(symbolGroups).flat()
  const items=new Map([...quickMath,...allSymbols,...Object.values(structureGroups).flat()].map(item=>[item.id,item]))
  const history=readHistory()
  let draft=null, paletteTrigger=null, mode='symbols', group='Favourites', projectionFrame=0, leaving=0, returning=0, pendingOpen=0

  get('quickMath').replaceChildren(...quickMath.slice(0,3).map(mathTile))
  const start=get('startEquation')
  shortcuts.describe(start,'equation','Type an equation')
  const startLabel=start.textContent
  function setLoading(loading) {
    start.textContent=loading?'Loading…':startLabel
    if (loading) commands.setAttribute('aria-busy','true')
    else commands.removeAttribute('aria-busy')
  }

  function remember(item) {
    if (!item.symbol) return
    history[item.id]={count:(history[item.id]?.count||0)+1,last:Date.now()}
    try { localStorage.setItem(historyKey,JSON.stringify(history)) } catch {}
  }

  function favourites() {
    const used=allSymbols.filter(item=>history[item.id]?.count)
    const recent=[...used].sort((a,b)=>history[b.id].last-history[a.id].last).slice(0,8)
    const frequent=[...used].sort((a,b)=>history[b.id].count-history[a.id].count).slice(0,8)
    return [['Recent',recent],['Frequently used',frequent.length?frequent:[
      symbolGroups.Operators[2],symbolGroups.Operators[5],symbolGroups['Greek letters'][5],
      symbolGroups['Greek letters'][8],symbolGroups['Relations and inequalities'][4],
      symbolGroups['Relations and inequalities'][5],symbolGroups.Calculus[0],
    ]]]
  }

  function tileSection([title,entries]) {
    const section=document.createElement('section')
    const heading=document.createElement('h3')
    heading.textContent=title
    const grid=document.createElement('div')
    grid.className='math-tile-grid'
    grid.replaceChildren(...entries.map(mathTile))
    section.append(heading,grid)
    return section
  }
  // Templates that are already on the toolbar are not shown twice.
  function commonTemplates() {
    const shown=get('quickMath').checkVisibility()
    return ['Templates',shown?quickMath.slice(3):quickMath]
  }

  function renderPalette() {
    const searching=Boolean(search.value.trim())
    get('mathPaletteModes').hidden=searching
    categories.hidden=searching
    if (searching) {
      const found=searchMath(search.value)
      if (found.length) tiles.replaceChildren(tileSection(['Results',found]))
      else {
        const message=document.createElement('p')
        message.textContent=`Nothing matches “${search.value.trim()}”.`
        const clear=button('Clear')
        clear.onclick=()=>{search.value='';renderPalette();search.focus()}
        tiles.replaceChildren(message,clear)
      }
      return
    }
    for (const tab of get('mathPaletteModes').querySelectorAll('button')) {
      tab.setAttribute('aria-pressed',tab.dataset.mathMode===mode)
    }
    const groups=mode==='symbols' ? symbolGroups : structureGroups
    const names=mode==='symbols' ? ['Favourites',...Object.keys(groups)] : Object.keys(groups)
    categories.replaceChildren(...names.map(name=>{
      const control=button(name)
      control.dataset.mathGroup=name
      control.setAttribute('aria-pressed',name===group)
      return control
    }))
    const sections=group==='Favourites' ? [commonTemplates(),...favourites()] : [[group,groups[group]]]
    tiles.replaceChildren(...sections.filter(([,entries])=>entries?.length).map(tileSection))
  }

  function closePopovers() {
    palette.hidden=true
    menu.hidden=true
    paletteTrigger?.setAttribute('aria-expanded','false')
    options.setAttribute('aria-expanded','false')
    paletteTrigger=null
  }

  // Searching for a symbol takes the focus away, so go back to the box it was in.
  function focusDraft() {
    if (!draft) {getEditor()?.view.focus();return}
    const {math,source,place}=draft
    if (!source.hidden) {source.focus();return}
    const away=document.activeElement!==math
    if (away) returning=performance.now()
    math.focus()
    if (away && place) math.selection=place
  }

  function schedulePreview() {
    if (draft) {
      draft.widget.toggleAttribute('data-empty',!draft.math.value)
      const message=hasPendingChanges()?'Equation not yet saved':!draft.originalType && draft.emptyTemplate===null && !rawValue(draft) ? 'Type words such as theta or sqrt, or 5/12' : ''
      if (status.textContent!==message) status.textContent=message
    }
    if (!projectionFrame) projectionFrame=requestAnimationFrame(()=>{
      projectionFrame=0
      onPreviewChange()
    })
  }

  function currentLatex(session) {
    if (!session.source.hidden) return stripMathPlaceholders(session.source.value).trim()
    return session.math.value===session.originalMath
      ? stripMathPlaceholders(session.originalLatex)
      : session.math.getValue('latex-without-placeholders').trim()
  }

  const rawValue=session=>session.source.hidden ? session.math.value : session.source.value
  // A template nothing has been typed into, or an empty new equation.
  function isUntouched(session) {
    const raw=rawValue(session)
    return !session.originalType && (!raw.trim() || (session.emptyTemplate!==null &&
      (raw===session.emptyTemplate || currentLatex(session)===stripMathPlaceholders(session.emptyTemplate))))
  }

  function result(session) {
    return {
      type:session.block?'equationBlock':'equationInline',
      latex:isUntouched(session) ? '' : currentLatex(session),
    }
  }

  const hasDraft=()=>Boolean(draft)
  function hasPendingChanges() {
    if (!draft) return false
    if (!draft.originalType) return !isUntouched(draft)
    const {type,latex}=result(draft)
    return type!==draft.originalType || latex!==stripMathPlaceholders(draft.originalLatex)
  }

  // Keeps an equation that cannot be saved yet, and says why. Leaving by mouse or Tab is still
  // allowed; anything that would lose the equation waits until it is finished or cancelled.
  function keepOpen(issue,reason) {
    const message=issue==='empty' && draft.originalType
      ? 'This equation is empty. Type it again, choose Cancel to keep the original, or remove it in Equation options.'
      : problems[issue]
    if (problem.textContent!==message) problem.textContent=message
    draft.problemValue=rawValue(draft)
    draft.widget.classList.add('equation-unfinished')
    if (reason==='blur') {resume.hidden=false;return}
    const inside=draft.widget.contains(document.activeElement)
    resume.hidden=inside||reason==='done'
    if (inside) return
    reveal()
    if (reason==='done') focusDraft()
    else resume.focus()
  }
  function clearProblem() {
    problem.textContent=''
    resume.hidden=true
    draft?.widget.classList.remove('equation-unfinished')
  }

  function applyContent(chain,range,{type,latex},updateSelection,doc) {
    if (latex) {
      const shared=sharesLine(doc,range,type),block=type==='equationBlock'
      const node=shared ? {type:'equationInline',attrs:{latex,display:block}} : {type,attrs:{latex}}
      if (!block && range.marks?.length) node.marks=range.marks.map(mark=>mark.toJSON())
      chain.insertContentAt({from:range.from,to:range.to},node,{updateSelection})
      return shared ? chain.command(({tr})=>{
        const line=tr.doc.resolve(tr.mapping.map(range.from,-1))
        tr.setNodeMarkup(line.before(),undefined,{...line.parent.attrs,...(block?{textAlign:'center',qePart:'display-equation'}:{textAlign:'left',qePart:null})})
        return true
      }) : chain
    }
    if (range.existing) return chain.deleteRange({from:range.from,to:range.to})
    return chain
  }

  // Preview from a temporary transaction so drafts stay out of saved data and undo history.
  function project() {
    if (!draft) return null
    const range=draftKey.getState(draft.target.state)
    const value=result(draft)
    if (!range || value.latex.length>equationLimit || (!value.latex && !range.existing)) return null
    let content
    applyContent(draft.target.chain(),range,value,false,draft.target.state.doc).command(({tr})=>{
      content=tr.doc.toJSON()
      tr.setMeta('preventDispatch',true)
      return true
    }).run()
    return content ? {questionId:draft.questionId,content} : null
  }

  // Every way out of an equation comes through here. Returns false when the equation has to stay open,
  // and then nothing has changed.
  /** @param {{reason?:string,cancel?:boolean,focus?:boolean,before?:boolean,remove?:boolean,mapPosition?:(mapping:any)=>void}} [options] */
  function finish({reason='leave',cancel=false,focus=false,before=false,remove=false,mapPosition}={}) {
    if (!draft) {
      pendingOpen++
      setLoading(false)
      return true
    }
    const session=draft
    if (!cancel && !remove) session.takeEarly()
    const {target,originalType,originalLatex}=session
    const range=draftKey.getState(target.state)
    const value=result(session)
    if (!cancel && !remove) {
      const issue=equationIssue(rawValue(session))
      const changed=hasPendingChanges()
      if (issue && (changed || reason==='done')) {
        keepOpen(issue,reason)
        return false
      }
      // Looking at an unfinished equation from an older file leaves it as it was.
      if (issue && originalType) value.latex=originalLatex
    }
    clearError('equation')
    clearProblem()
    if (remove) value.latex=''
    draft=null
    session.slotObserver.disconnect()
    closePopovers()
    actions.hidden=true
    status.textContent=''
    get('editorCommands').classList.remove('math-active')
    if (window.mathVirtualKeyboard?.visible) window.mathVirtualKeyboard.hide()
    const chain=target.chain().setMeta(draftKey,null)
    if (!cancel && range && (value.latex!==originalLatex || value.type!==originalType)) {
      applyContent(chain,range,value,focus&&!before,target.state.doc)
    } else if (focus && range?.existing) {
      chain.command(({tr})=>{
        tr.setSelection(Selection.near(tr.doc.resolve(range.to),1))
        return true
      })
    }
    if (focus && before && range) chain.command(({tr})=>{
      tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(range.from,-1)),-1))
      return true
    })
    // Keep accepting an equation separate from adjacent prose in the undo history.
    let changed=false
    chain.command(({tr})=>{
      changed=tr.docChanged
      if (changed) closeHistory(tr).setMeta('qedraftEquation',true)
      mapPosition?.(tr.mapping)
      return true
    }).run()
    if (changed) target.view.dispatch(closeHistory(target.state.tr))
    // Selecting it again in its own step also draws it as selected again.
    if (cancel && session.wasSelected && range) target.view.dispatch(target.state.tr.setSelection(NodeSelection.create(target.state.doc,range.from)))
    if (focus) target.view.focus()
    schedulePreview()
    if (!changed) onUnchanged()
    return true
  }

  function setPlacement(block) {
    if (!draft) return
    draft.block=block
    draft.widget.classList.toggle('equation-draft-block',block)
    for (const control of placementButtons) {
      control.setAttribute('aria-pressed',(control.dataset.equationPlacement==='block')===block)
    }
    schedulePreview()
  }

  function showSource(show) {
    if (!draft) return
    const {math,source}=draft
    if (show===source.hidden) {
      if (show) source.value=currentLatex(draft)
      else math.value=source.value
      math.hidden=show
      source.hidden=!show
    }
    sourceButton.setAttribute('aria-pressed',show)
    get('equationNext').disabled=show
    schedulePreview()
    focusDraft()
  }

  function insertTemplate(item) {
    const {math,source}=draft
    const wasEmpty=!result(draft).latex
    if (!source.hidden) showSource(false)
    focusDraft()
    if (!math.insert(item.code,{format:'latex',selectionMode:'placeholder'})) return
    if (wasEmpty && /#[?@]/.test(item.code)) draft.emptyTemplate=math.value
    remember(item)
    schedulePreview()
  }

  // A symbol picked while writing a sentence is finished at once, so the next words are words and not mathematics.
  function insertSymbol(item) {
    if (!prepare()) return false
    const target=getEditor()
    const {selection}=target.state
    if (selection instanceof NodeSelection || !selection.$from.sameParent(selection.$to) || !selection.$from.parent.inlineContent ||
        selection.$from.parent.type.spec.code) return false
    const content=item.text || {type:'equationInline',attrs:{latex:item.code.trim()}}
    target.view.dispatch(closeHistory(target.state.tr))
    const done=target.chain().focus().insertContent(content).command(({tr})=>{
      tr.setMeta('qedraftEquation',true)
      return true
    }).run()
    if (!done) return false
    remember(item)
    target.view.dispatch(closeHistory(target.state.tr))
    schedulePreview()
    return true
  }

  function open(item=null,nodeElement=null,point=null,asSource=false) {
    if (!nodeElement && !draft && !prepare()) return false
    const target=getEditor()
    if (!target || !getQuestionId()) return false
    closePopovers()
    if (!mathRuntime) {
      const request=++pendingOpen
      setLoading(true)
      clearError('equation')
      const questionId=getQuestionId()
      const selection=target.state.selection
      const sameTarget=()=>target===getEditor() && questionId===getQuestionId() &&
        (nodeElement ? nodeElement.isConnected : selection.eq(target.state.selection))
      const again=()=>{
        if (sameTarget()) open(item,nodeElement,point,asSource)
        else showError('Return to the question, then choose Equation again.','equation')
      }
      loadMath().then(()=>{
        if (request!==pendingOpen) return
        setLoading(false)
        if (sameTarget()) again()
      }).catch(()=>{
        if (request!==pendingOpen) return
        setLoading(false)
        showError('The equation editor could not load.','equation',{label:'Try again',run:again})
      })
      return true
    }
    if (draft?.target===target && !nodeElement) {
      if (item) insertTemplate(item)
      else if (asSource) showSource(true)
      else focusDraft()
      return true
    }
    const clickedPosition=()=>{
      if (!nodeElement) return null
      let position=null
      target.state.doc.descendants((node,pos)=>{
        if (position===null && isEquation(node) && target.view.nodeDOM(pos)===nodeElement) position=pos
        return position===null
      })
      return position
    }
    let previousPosition=clickedPosition()
    const mapPosition=previousPosition!==null && draft?.target===target
      ? mapping=>{previousPosition=mapping.map(previousPosition,1)} : undefined
    if (!finish({mapPosition})) return false
    const {selection,doc}=target.state
    let {from,to}=selection
    let existing=selection instanceof NodeSelection && isEquation(selection.node) ? selection.node : null
    if (nodeElement) {
      const position=clickedPosition() ?? previousPosition
      if (position===null) return false
      existing=doc.nodeAt(position)
      if (!isEquation(existing)) return false
      from=position
      to=position+existing.nodeSize
      target.view.dispatch(target.state.tr.setSelection(NodeSelection.create(target.state.doc,from)))
    }
    const widget=document.createElement('span')
    widget.className='inline-equation-editor'
    const math=new mathRuntime.MathfieldElement()
    const slotObserver=styleMathPlaceholders(math)
    math.setAttribute('aria-label','Equation editor')
    math.mathVirtualKeyboardPolicy='manual'
    const source=document.createElement('textarea')
    source.setAttribute('aria-label','LaTeX expression')
    source.rows=2
    source.maxLength=10000
    source.hidden=true
    widget.append(math,source)
    const originalLatex=existing?.attrs.latex||''
    draft={target,questionId:getQuestionId(),widget,math,source,slotObserver,originalLatex,
      originalType:existing&&kindOf(existing),originalMath:'',emptyTemplate:null,block:false,
      wasSelected:Boolean(existing)&&!nodeElement,place:null,problemValue:null,takeEarly:()=>{}}
    get('editorCommands').classList.add('math-active')
    actions.hidden=false
    get('equationNext').disabled=false
    sourceButton.setAttribute('aria-pressed','false')
    keyboardButton.setAttribute('aria-pressed','false')
    target.commands.setMeta(draftKey,{from,to,existing:Boolean(existing),marks:existing?.marks,widget})
    // Static MathLive markup lays out saved equations in display style, including inline nodes.
    math.defaultMode='math'
    math.menuItems=[]
    math.popoverPolicy='off'
    math.environmentPopoverPolicy='off'
    math.smartMode=false
    math.smartFence=true
    math.inlineShortcuts={...math.inlineShortcuts,...mathShortcuts}
    setPlacement(Boolean(existing) && kindOf(existing)==='equationBlock')
    math.value=originalLatex
    widget.toggleAttribute('data-empty',!math.value)
    draft.originalMath=math.value
    math.focus()
    const session=draft
    queueMicrotask(()=>{
      if (draft===session && document.activeElement===target.view.dom) math.focus()
    })
    // The equation takes a moment to accept the focus. Text typed before that belongs in it, not in the prompt.
    const opened=performance.now()
    let early=''
    const arrived=new AbortController()
    target.view.dom.addEventListener('keydown',event=>{
      if (draft!==session || performance.now()-opened>1000) {arrived.abort();return}
      if (event.key.length>1 || event.isComposing || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      event.stopImmediatePropagation()
      early+=event.key
    },{capture:true,signal:arrived.signal})
    math.addEventListener('focusin',()=>{
      arrived.abort()
      session.takeEarly()
    },{once:true})
    // Also asked for when the equation is finished before it ever had the focus.
    session.takeEarly=()=>{
      const typed=early
      early=''
      if (typed) math.executeCommand(['typedText',typed,{simulateKeystroke:true}])
    }
    if (point && existing) {
      const offset=math.getOffsetFromPoint(point.x,point.y)
      if (offset>=0) math.position=offset
    } else if (item?.code.includes('#@')) {
      const selected=doc.textBetween(from,to,' ')
      if (existing) math.select()
      else if (selected && doc.resolve(from).sameParent(doc.resolve(to))) {
        math.insert(selected,{format:'ascii-math'})
        math.select()
      }
      math.resetUndo()
    }
    // MathLive selects an empty slot by default. Collapsing to its end shows the
    // native caret and lets typing replace the placeholder and Tab skip the slot.
    const emptyPlaceholder=String.raw`\placeholder{}`
    let enteringFence=false
    function showSlotCaret() {
      if (draft!==session || enteringFence || math.selectionIsCollapsed) return
      if (math.getValue(math.selection,'latex')===emptyPlaceholder) {
        const [[,end]]=math.selection.ranges
        math.position=end
      }
    }
    math.addEventListener('selection-change',()=>queueMicrotask(showSlotCaret))
    if (item) insertTemplate(item)
    if (asSource) {
      const selected=existing?'':doc.textBetween(from,to,' ')
      showSource(true)
      if (selected && doc.resolve(from).sameParent(doc.resolve(to))) source.value=selected
      schedulePreview()
    }
    math.addEventListener('focusout',()=>{session.place=math.selection})
    math.addEventListener('beforeinput',event=>{
      if (event.inputType!=='insertLineBreak') return
      event.preventDefault()
      queueMicrotask(()=>{if (draft===session) finish({reason:'enter',focus:true})})
    })
    for (const input of [math,source]) input.addEventListener('input',()=>{
      // MathLive reports typing late, so the message stays until the equation differs from the one it is about.
      if (rawValue(session)!==session.problemValue) clearProblem()
      schedulePreview()
    })
    widget.addEventListener('focusin',()=>{resume.hidden=true;returning=0})
    math.addEventListener('move-out',event=>{
      const direction=event.detail.direction
      if (direction!=='forward' && direction!=='backward') return
      event.preventDefault()
      queueMicrotask(()=>{
        if (draft===session) finish({reason:'arrow',focus:true,before:direction==='backward'})
      })
    })
    widget.addEventListener('keydown',event=>{
      if (event.isComposing || event.target.closest?.('button')) return
      // Smart fences need the empty atom selected when replacing it.
      if (event.target===math && ['(','[','{'].includes(event.key) && math.selectionIsCollapsed &&
          math.position>0 && math.getValue(math.position-1,math.position,'latex')===emptyPlaceholder) {
        enteringFence=true
        math.selection={ranges:[[math.position-1,math.position]],direction:'none'}
      }
      if (event.target===math && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
        const atEnd=()=>math.selectionIsCollapsed && math.position===math.lastOffset
        if (atEnd() && ['ArrowRight','Tab'].includes(event.key)) {
          event.preventDefault()
          event.stopPropagation()
          finish({reason:'enter',focus:true})
          return
        }
      }
      const toggle=shortcuts.match(event,['prompt'])?.id==='equation'
      if (!toggle && !['Enter','Escape'].includes(event.key)) return
      if (event.key==='Enter' && event.shiftKey && event.target===source) return
      event.preventDefault()
      event.stopPropagation()
      finish({reason:'enter',cancel:event.key==='Escape',focus:true})
    },true)
    widget.addEventListener('keyup',event=>{
      if (enteringFence) {
        enteringFence=false
        showSlotCaret()
      }
      if (event.target!==math || event.shiftKey || event.key!=='Tab' || draft!==session ||
          math.position!==math.lastOffset || /\\placeholder/.test(math.getValue(math.selection,'latex'))) return
      finish({reason:'enter',focus:true})
    },true)
    return true
  }

  // The same buttons can be over the writing panel, in the maths bar or beside the equation on the page.
  function press(event) {
    const control=event.target.closest('button')
    if (!control) return
    if (control.dataset.math) {
      // Leave the search field before it is hidden, or the focus is lost and the equation closes.
      if (palette.contains(document.activeElement)) focusDraft()
      closePopovers()
      const item=items.get(control.dataset.math)
      pendingOpen++
      setLoading(false)
      if (draft || !item.symbol || !getQuestionId() || !insertSymbol(item)) open(item)
    }
    if (control.dataset.mathPalette) {
      const opening=paletteTrigger!==control
      closePopovers()
      if (!opening) return
      paletteTrigger=control
      control.setAttribute('aria-expanded','true')
      mode='symbols'
      group='Favourites'
      search.value=''
      renderPalette()
      palette.hidden=false
      // A tap leaves the keyboard closed, and an open equation keeps its cursor.
      if (!event.detail || (!draft && matchMedia('(pointer: fine)').matches)) search.focus()
    }
    if (control.dataset.mathMode) {
      mode=control.dataset.mathMode
      group=mode==='symbols'?'Favourites':'Algebra'
      renderPalette()
    }
    if (control.dataset.mathGroup) {
      group=control.dataset.mathGroup
      renderPalette()
      if (!event.detail) categories.querySelector('[aria-pressed="true"]')?.focus()
    }
    if (control===options) {
      const opening=menu.hidden
      closePopovers()
      if (!opening) return
      menu.hidden=false
      const toolbarBounds=(menu.offsetParent||get('editorCommands')).getBoundingClientRect()
      const anchor=options.getBoundingClientRect()
      const menuWidth=menu.getBoundingClientRect().width
      menu.style.insetInlineStart=Math.max(4,Math.min(anchor.left-toolbarBounds.left,toolbarBounds.width-menuWidth-6))+'px'
      menu.style.insetBlockStart=(anchor.bottom-toolbarBounds.top+4)+'px'
      options.setAttribute('aria-expanded','true')
      get('equationRemove').hidden=!draft?.originalType
      keyboardButton.setAttribute('aria-pressed',Boolean(window.mathVirtualKeyboard?.visible))
      if (!event.detail) menu.querySelector('button')?.focus()
    }
    if (control.dataset.equationPlacement) {
      setPlacement(control.dataset.equationPlacement==='block')
      closePopovers()
      focusDraft()
    }
    if (control===sourceButton) {
      closePopovers()
      showSource(draft?.source.hidden)
    }
    if (control===get('equationNext') && draft) {
      draft.math.focus()
      draft.math.executeCommand('moveToNextPlaceholder')
    }
    if (control===get('equationDone')) finish({reason:'done',focus:true})
    if (control===get('equationCancel')) finish({cancel:true,focus:true})
    if (control===resume) focusDraft()
    if (control===keyboardButton) {
      closePopovers()
      if (!draft) return
      showSource(false)
      const keyboard=window.mathVirtualKeyboard
      if (keyboard?.visible) keyboard.hide()
      else keyboard?.show()
    }
    if (control===get('equationRemove')) finish({focus:true,remove:true})
  }
  function escape(event) {
    if (event.key!=='Escape' || (menu.hidden && palette.hidden)) return
    event.preventDefault()
    const trigger=paletteTrigger||options
    if (draft) focusDraft()
    else trigger.focus()
    closePopovers()
  }
  /** Lets the maths buttons in another part of the window work too. */
  function listen(host) {
    host.addEventListener('click',press)
    host.addEventListener('keydown',escape)
  }
  listen(get('editorCommands'))

  document.addEventListener('pointerdown',event=>{
    if (event.target.closest('.math-commands button,.math-popover button,.equation-draft-actions button,.math-bar button,.equation-tools button')) event.preventDefault()
    else if (!event.target.closest(mathArea)) closePopovers()
  })
  search.addEventListener('input',renderPalette)
  search.addEventListener('keydown',event=>{
    if (event.key!=='Enter' || event.isComposing) return
    event.preventDefault()
    if (search.value.trim()) tiles.querySelector('[data-math]')?.click()
  })

  function commitAfterFocusChange() {
    if (!draft || leaving) return
    const session=draft
    const check=()=>{
      leaving=0
      if (draft!==session || document.activeElement?.closest(mathArea)) return
      // MathLive takes the focus back a moment after it is asked to. Until then nothing has it.
      if (document.activeElement===document.body && performance.now()-returning<500) {
        session.math.focus()
        leaving=window.setTimeout(check,30)
      } else finish({reason:'blur'})
    }
    leaving=window.setTimeout(check,0)
  }
  document.addEventListener('focusout',event=>{
    if (event.target.closest?.(mathArea) && !event.relatedTarget?.closest(mathArea)) commitAfterFocusChange()
  },true)
  document.addEventListener('focusin',event=>{
    if (event.target.closest?.(mathArea)) return
    returning=0
    commitAfterFocusChange()
  },true)

  function runHistory(command) {
    if (!draft?.source.hidden || !['undo','redo'].includes(command)) return false
    draft.math.executeCommand(command)
    draft.math.focus()
    schedulePreview()
    return true
  }

  /** Whether the open equation has a step to take back, or nothing when the test's own history applies.
   * @param {'undo'|'redo'} direction @returns {boolean|undefined} */
  function canStep(direction) {
    if (!draft?.source.hidden) return undefined
    return direction==='undo' ? draft.math.canUndo() : draft.math.canRedo()
  }

  return {open,finish,project,runHistory,canStep,hasDraft,hasPendingChanges,listen}
}
