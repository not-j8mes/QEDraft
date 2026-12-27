import {Extension} from '@tiptap/core'
import {NodeSelection,Plugin,PluginKey,Selection} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {closeHistory} from '@tiptap/pm/history'
import {loadMath,mathRuntime,renderMath} from './math-runtime.js'
import {mathShortcuts,quickMath,structureGroups,symbolGroups} from './math-catalog.js'
import {stripMathPlaceholders} from './math-notation.js'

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
const get=id=>document.getElementById(id)
const mathArea='.math-commands,.math-popover,.inline-equation-editor,.equation-draft-actions,.ML__keyboard'
const isEquation=node=>equationTypes.includes(node?.type.name)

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

function mathTile(item) {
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

export function createMathEditor({getEditor,getQuestionId,onPreviewChange,showError,clearError}) {
  const commands=document.querySelector('.math-commands')
  const palette=get('mathPalette')
  const categories=get('mathCategories')
  const tiles=get('mathTools')
  const menu=get('equationMenu')
  const options=get('equationOptions')
  const sourceButton=get('equationSource')
  const keyboardButton=get('equationKeyboard')
  const placementButtons=[...menu.querySelectorAll('[data-equation-placement]')]
  const allSymbols=Object.values(symbolGroups).flat()
  const items=new Map([...quickMath,...allSymbols,...Object.values(structureGroups).flat()].map(item=>[item.id,item]))
  const history=readHistory()
  let draft=null, paletteTrigger=null, mode='symbols', group='Favourites', projectionFrame=0, leaving=0, pendingOpen=0

  get('quickMath').replaceChildren(...quickMath.slice(0,3).map(mathTile))
  const onMac=/Mac|iPhone|iPad/.test(navigator.platform)
  const shortcut=onMac?'⌘⌥E':'Ctrl+Alt+E'
  const start=get('startEquation')
  start.title='Type an equation ('+shortcut+')'
  start.setAttribute('aria-keyshortcuts',onMac?'Meta+Alt+E':'Control+Alt+E')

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

  function renderPalette() {
    const compact=paletteTrigger?.dataset.mathPalette!=='more'
    get('mathPaletteModes').hidden=compact
    palette.classList.toggle('math-popover-compact',compact)
    for (const tab of get('mathPaletteModes').querySelectorAll('button')) {
      tab.setAttribute('aria-pressed',tab.dataset.mathMode===mode)
    }
    const groups=mode==='symbols' ? symbolGroups : structureGroups
    const names=mode==='symbols' ? ['Favourites',...Object.keys(groups)] : Object.keys(groups)
    categories.hidden=compact
    categories.replaceChildren(...(compact?[]:names.map(name=>{
      const control=button(name)
      control.dataset.mathGroup=name
      control.setAttribute('aria-pressed',name===group)
      return control
    })))
    const sections=group==='Favourites' ? favourites() : [[group,groups[group]]]
    tiles.replaceChildren(...sections.filter(([,entries])=>entries?.length).map(([title,entries])=>{
      const section=document.createElement('section')
      const heading=document.createElement('h3')
      heading.textContent=title
      const grid=document.createElement('div')
      grid.className='math-tile-grid'
      grid.replaceChildren(...entries.map(mathTile))
      section.append(heading,grid)
      return section
    }))
  }

  function closePopovers() {
    palette.hidden=true
    menu.hidden=true
    paletteTrigger?.setAttribute('aria-expanded','false')
    options.setAttribute('aria-expanded','false')
    paletteTrigger=null
  }

  function focusDraft() {
    if (draft) (draft.source.hidden?draft.math:draft.source).focus()
    else getEditor()?.view.focus()
  }

  function schedulePreview() {
    if (draft) draft.widget.toggleAttribute('data-empty',!draft.math.value)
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

  function result(session) {
    const raw=session.source.hidden ? session.math.value : session.source.value
    const latex=currentLatex(session)
    return {
      type:session.block?'equationBlock':'equationInline',
      latex:!latex || (session.emptyTemplate!==null &&
        (raw===session.emptyTemplate || latex===stripMathPlaceholders(session.emptyTemplate))) ? '' : latex,
    }
  }

  function applyContent(chain,range,{type,latex},updateSelection) {
    if (latex) {
      const node={type,attrs:{latex}}
      if (type==='equationInline' && range.marks?.length) node.marks=range.marks.map(mark=>mark.toJSON())
      return chain.insertContentAt({from:range.from,to:range.to},node,{updateSelection})
    }
    if (range.existing) return chain.deleteRange({from:range.from,to:range.to})
    return chain
  }

  // Preview from a temporary transaction so drafts stay out of saved data and undo history.
  function project() {
    if (!draft) return null
    const range=draftKey.getState(draft.target.state)
    const value=result(draft)
    if (!range || value.latex.length>10000 || (!value.latex && !range.existing)) return null
    let content
    applyContent(draft.target.chain(),range,value,false).command(({tr})=>{
      content=tr.doc.toJSON()
      tr.setMeta('preventDispatch',true)
      return true
    }).run()
    return content ? {questionId:draft.questionId,content} : null
  }

  /** @param {{cancel?:boolean,focus?:boolean,before?:boolean,remove?:boolean,mapPosition?:(mapping:any)=>void}} [options] */
  function finish({cancel=false,focus=false,before=false,remove=false,mapPosition}={}) {
    if (!draft) {
      pendingOpen++
      commands.removeAttribute('aria-busy')
      return true
    }
    const session=draft
    const {target,originalType,originalLatex}=session
    const range=draftKey.getState(target.state)
    const value=result(session)
    if (!cancel && !remove && value.latex.length>10000) {
      showError('Use an expression under 10,000 characters.','equation')
      return false
    }
    clearError('equation')
    if (remove) value.latex=''
    draft=null
    session.slotObserver.disconnect()
    session.controls.remove()
    closePopovers()
    commands.classList.remove('math-active')
    if (window.mathVirtualKeyboard?.visible) window.mathVirtualKeyboard.hide()
    const chain=target.chain().setMeta(draftKey,null)
    if (!cancel && range && (value.latex!==originalLatex || value.type!==originalType)) {
      applyContent(chain,range,value,focus&&!before)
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
    if (focus) target.view.focus()
    schedulePreview()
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
    schedulePreview()
    focusDraft()
  }

  function insertTemplate(item) {
    const {math,source}=draft
    const wasEmpty=!result(draft).latex
    if (!source.hidden) showSource(false)
    math.focus()
    if (!math.insert(item.code,{format:'latex',selectionMode:'placeholder'})) return
    if (wasEmpty && /#[?@]/.test(item.code)) draft.emptyTemplate=math.value
    remember(item)
    schedulePreview()
  }

  function open(item=null,nodeElement=null,point=null) {
    const target=getEditor()
    if (!target || !getQuestionId()) return false
    closePopovers()
    if (!mathRuntime) {
      const request=++pendingOpen
      commands.setAttribute('aria-busy','true')
      const questionId=getQuestionId()
      const selection=target.state.selection
      loadMath().then(()=>{
        if (request!==pendingOpen) return
        commands.removeAttribute('aria-busy')
        clearError('equation')
        if (target===getEditor() && questionId===getQuestionId() &&
            (nodeElement ? nodeElement.isConnected : selection.eq(target.state.selection))) open(item,nodeElement,point)
      }).catch(()=>{
        if (request!==pendingOpen) return
        commands.removeAttribute('aria-busy')
        showError('Unable to load the equation editor. Try again.','equation')
      })
      return true
    }
    if (draft?.target===target && !nodeElement) {
      if (item) insertTemplate(item)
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
    const controls=document.createElement('span')
    controls.className='equation-draft-actions'
    const message=document.createElement('span')
    message.setAttribute('role','status')
    /** @type {[string,()=>void][]} */
    const choices=[
      ['Next box',()=>{math.focus();math.executeCommand('moveToNextPlaceholder')}],
      ['Done',()=>{
        const value=source.hidden?math.value:source.value
        if (!value.trim() || /\\placeholder\b/.test(value)) {
          message.textContent='Fill each equation box, or choose Cancel.'
          focusDraft()
        } else finish({focus:true})
      }],
      ['Cancel',()=>finish({cancel:true,focus:true})],
    ]
    for (const [label,action] of choices) {
      const button=document.createElement('button')
      button.type='button'
      button.textContent=label
      button.onclick=action
      controls.append(button)
    }
    controls.append(message)
    widget.append(math,source)
    commands.append(controls)
    const originalLatex=existing?.attrs.latex||''
    draft={target,questionId:getQuestionId(),widget,math,source,controls,slotObserver,originalLatex,
      originalType:existing?.type.name,originalMath:'',emptyTemplate:null,block:false}
    commands.classList.add('math-active')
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
    setPlacement(existing?.type.name==='equationBlock')
    math.value=originalLatex
    widget.toggleAttribute('data-empty',!math.value)
    draft.originalMath=math.value
    math.focus()
    const session=draft
    queueMicrotask(()=>{
      if (draft===session && document.activeElement===target.view.dom) math.focus()
    })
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
    math.addEventListener('beforeinput',event=>{
      if (event.inputType!=='insertLineBreak') return
      event.preventDefault()
      queueMicrotask(()=>{if (draft===session) finish({focus:true})})
    })
    math.addEventListener('input',schedulePreview)
    source.addEventListener('input',schedulePreview)
    math.addEventListener('move-out',event=>{
      const direction=event.detail.direction
      if (direction!=='forward' && direction!=='backward') return
      event.preventDefault()
      queueMicrotask(()=>{
        if (draft===session) finish({focus:true,before:direction==='backward'})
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
          finish({focus:true})
          return
        }
      }
      const toggle=event.altKey&&(event.ctrlKey||event.metaKey)&&event.code==='KeyE'
      if (!toggle && !['Enter','Escape'].includes(event.key)) return
      if (event.key==='Enter' && event.shiftKey && event.target===source) return
      event.preventDefault()
      event.stopPropagation()
      finish({cancel:event.key==='Escape',focus:true})
    },true)
    widget.addEventListener('keyup',event=>{
      if (enteringFence) {
        enteringFence=false
        showSlotCaret()
      }
      if (event.target!==math || event.shiftKey || event.key!=='Tab' || draft!==session ||
          math.position!==math.lastOffset || /\\placeholder/.test(math.getValue(math.selection,'latex'))) return
      finish({focus:true})
    },true)
    return true
  }

  get('editorCommands').addEventListener('click',event=>{
    const control=event.target.closest('button')
    if (!control) return
    if (control.dataset.math) {
      closePopovers()
      open(items.get(control.dataset.math))
    }
    if (control.dataset.mathPalette) {
      const opening=paletteTrigger!==control
      closePopovers()
      if (!opening) return
      paletteTrigger=control
      control.setAttribute('aria-expanded','true')
      mode='symbols'
      group=control.dataset.mathPalette==='greek'?'Greek letters':
        control.dataset.mathPalette==='operators'?'Operators':'Favourites'
      renderPalette()
      palette.hidden=false
      if (!event.detail) (get('mathPaletteModes').hidden?tiles:palette).querySelector('button')?.focus()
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
      const toolbarBounds=get('editorCommands').getBoundingClientRect()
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
    if (control===keyboardButton) {
      closePopovers()
      if (!draft) return
      showSource(false)
      const keyboard=window.mathVirtualKeyboard
      if (keyboard?.visible) keyboard.hide()
      else keyboard?.show()
    }
    if (control===get('equationRemove')) finish({focus:true,remove:true})
  })

  document.addEventListener('pointerdown',event=>{
    if (event.target.closest('.math-commands button,.math-popover button')) event.preventDefault()
    else if (!event.target.closest(mathArea)) closePopovers()
  })
  get('editorCommands').addEventListener('keydown',event=>{
    if (event.key!=='Escape' || (menu.hidden && palette.hidden)) return
    event.preventDefault()
    const trigger=paletteTrigger||options
    closePopovers()
    if (draft) focusDraft()
    else trigger.focus()
  })

  function commitAfterFocusChange() {
    if (!draft || leaving) return
    const session=draft
    leaving=window.setTimeout(()=>{
      leaving=0
      if (draft===session && !document.activeElement?.closest(mathArea)) finish()
    },0)
  }
  document.addEventListener('focusout',event=>{
    if (event.target.closest?.(mathArea) && !event.relatedTarget?.closest(mathArea)) commitAfterFocusChange()
  },true)
  document.addEventListener('focusin',event=>{
    if (!event.target.closest?.(mathArea)) commitAfterFocusChange()
  },true)

  function runHistory(command) {
    if (!draft?.source.hidden || !['undo','redo'].includes(command)) return false
    draft.math.executeCommand(command)
    draft.math.focus()
    schedulePreview()
    return true
  }

  return {open,finish,project,runHistory}
}
