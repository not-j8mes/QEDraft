// Writing equations where they are on the page. While one is open, a math field is in its place at the same size, and the
// test follows every key. For Undo, the whole visit to an equation is one step.
import {Extension} from '@tiptap/core'
import {closeHistory} from '@tiptap/pm/history'
import {Slice} from '@tiptap/pm/model'
import {NodeSelection,Plugin,PluginKey,Selection} from '@tiptap/pm/state'
import {drawMath} from '../page/views.js'
import {mathShortcuts} from './catalog.js'
import {loadMath,mathRuntime} from './runtime.js'

const key=new PluginKey('equation')
export const isMath=node=>['math','mathBlock'].includes(node?.type.name)
/** Follows the place of the equation that is open through every change to the test. */
export const Equations=Extension.create({
  name:'equations',
  addProseMirrorPlugins:()=>[new Plugin({key,
    state:{init:()=>null,apply(tr,pos) {
      const next=tr.getMeta(key)
      if (next!==undefined) return next
      if (pos===null || !tr.docChanged) return pos
      const found=tr.mapping.mapResult(pos,1)
      return found.deleted ? null : found.pos
    }},
  })],
})

// MathLive draws an empty box as an ordinary letter. This one is as tall as a digit and looks like a box.
function styleSlots(field) {
  const symbol='0\u00a0',root=field.shadowRoot,style=document.createElement('style')
  field.placeholderSymbol=symbol
  style.textContent=`[data-slot] { display: inline-block; inline-size: .5em; block-size: .644em; vertical-align: baseline; overflow: hidden; color: transparent !important; background: transparent;
    opacity: 1; border-radius: .08em; box-shadow: inset 0 0 0 max(1px, .055em) #7c8ba0; }
  [data-slot].ML__selected { box-shadow: inset 0 0 0 max(1px, .075em) #2468b8; }
  .ML__container:has([data-slot].ML__selected):not(:has(.ML__selected[data-atom-id]:not([data-slot]))) { --_selection-background-color: transparent; }`
  root.append(style)
  const observer=new MutationObserver(()=>{
    for (const glyph of root.querySelectorAll('.ML__latex [data-atom-id]:not(:has(*))')) if (glyph.textContent===symbol) glyph.setAttribute('data-slot','')
  })
  observer.observe(root,{childList:true,subtree:true})
  return observer
}
/** What the cursor is at the end of, such as a fraction: how its LaTeX begins, and where it ends. */
function endOf(field) {
  const at=field.position
  field.executeCommand('moveAfterParent')
  const out=field.position
  field.position=at
  if (out===at || field.getValue(at,out,'latex')) return null
  // What is inside it reads the same with and without the place after it.
  let start=at-1
  while (start>=0 && field.getValue(start,out,'latex')===field.getValue(start,at,'latex')) start--
  const latex=start<0 ? '' : field.getValue(start,out,'latex')
  while (start>0 && field.getValue(start,out,'latex')===latex) start--
  return {latex,base:field.getValue(Math.max(0,start),out,'latex'),out}
}
/** An equals sign belongs after a fraction, a root, a power or a small number, and not in it. Under a sum it stays. */
function leaveForSign(field) {
  for (let end=endOf(field);end && (/^(\\[dt]?frac|\\sqrt|\^)/.test(end.latex) || /^_/.test(end.latex) && /^[a-zA-Z]_/.test(end.base));end=endOf(field)) field.position=end.out
}
const emptySlot=String.raw`\placeholder{}`
/** Whether an equation has nothing in it at all. */
const isEmptyMath=latex=>!latex.replaceAll(emptySlot,'').replace(/[{}\s]/g,'')

/**
 * @param {{editor:any,changed:()=>void,failed:(message:string,again:()=>void)=>void,isTool:(target:any)=>boolean}} options
 * `isTool` says whether something belongs to the maths tools, so that using it does not close the equation.
 */
export function createEquations({editor,changed,failed,isTool}) {
  /** @type {any} */
  let open=null
  let asked=0
  const {view}=editor
  // The field takes the focus a moment after it is there, and the maths can still be loading. What is typed until then is
  // kept for the equation, because on the page it would take the place of it.
  /** @type {string[]|null} */
  let held=null
  view.dom.addEventListener('keydown',event=>{
    if (!held || event.metaKey || event.ctrlKey && !event.altKey || event.isComposing) return
    event.preventDefault()
    event.stopImmediatePropagation()
    held.push(event.key)
  },true)
  const where=()=>key.getState(editor.state)
  // The test follows the equation while it is typed, without a step for Undo for every key.
  const silently=tr=>view.dispatch(tr.setMeta('addToHistory',false).setMeta('equation',true))
  function follow() {
    const pos=where()
    if (!open || pos===null) return
    const latex=open.source ? open.source.value : open.field.value
    if (editor.state.doc.nodeAt(pos)?.attrs.latex!==latex) silently(editor.state.tr.setNodeAttribute(pos,'latex',latex))
    changed()
  }
  /** Closes the equation that is open. @param {{cancel?:boolean,focus?:boolean,before?:boolean,remove?:boolean}} [options] */
  function finish({cancel=false,focus=false,before=false,remove=false}={}) {
    asked++
    held=null
    if (!open) return
    const {dom,field,source,original,slots,sizes,replaced}=open,pos=where()
    const typed=source ? source.value.trim() : field.value
    open=null
    slots.disconnect()
    sizes.disconnect()
    dom.classList.remove('editing')
    dom.replaceChildren()
    if (pos===null) {changed();return}
    const {state}=editor,node=state.doc.nodeAt(pos),gone=remove || isEmptyMath(cancel ? original||'' : typed)
    const latex=cancel ? original : typed
    // First everything goes back to how it was, and then the result is one change.
    const back=state.tr.setMeta(key,null)
    if (original===null) back.replace(pos,pos+1,replaced)
    else back.setNodeAttribute(pos,'latex',original)
    silently(back)
    drawMath(dom,original||'')
    const same=original===null ? gone : !gone && latex===original
    if (!same) {
      const tr=closeHistory(editor.state.tr).setMeta('equation',true)
      const until=original===null ? pos+replaced.size : pos+1
      if (gone) {
        const at=tr.doc.resolve(pos)
        // A line that only held this equation goes with it, unless it is all there is.
        if (node.type.name==='mathBlock') tr.replaceWith(pos,until,state.schema.nodes.paragraph.create())
        else tr.delete(at.pos,until)
      } else if (original===null) tr.replaceWith(pos,until,node.type.create({...node.attrs,latex},null,node.marks))
      else tr.setNodeAttribute(pos,'latex',latex)
      view.dispatch(tr)
      view.dispatch(closeHistory(editor.state.tr))
    }
    if (focus) {
      const end=gone ? pos : before ? pos : pos+(original===null && same ? replaced.size : 1)
      view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(Math.min(end,editor.state.doc.content.size)),before?-1:1)).scrollIntoView())
      view.focus()
    } else if (editor.state.selection instanceof NodeSelection && isMath(editor.state.selection.node)) {
      view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(Math.min(pos+1,editor.state.doc.content.size)),1)))
    }
    changed()
  }
  function start(pos,{original,replaced=Slice.empty,point=null,item=null,asSource=false}) {
    const dom=view.nodeDOM(pos)
    if (!(dom instanceof HTMLElement)) return
    const field=new mathRuntime.MathfieldElement()
    dom.classList.add('editing')
    dom.replaceChildren(field)
    field.defaultMode='math'
    field.menuItems=[]
    field.mathVirtualKeyboardPolicy='manual'
    field.popoverPolicy='off'
    field.environmentPopoverPolicy='off'
    field.smartMode=false
    field.smartFence=true
    field.inlineShortcuts={...field.inlineShortcuts,...mathShortcuts}
    field.setAttribute('aria-label','Equation')
    field.value=original||''
    // The equation takes its room on the page before it is drawn, so the page is measured again when it was.
    const sizes=new ResizeObserver(()=>dom.dispatchEvent(new Event('asset-ready',{bubbles:true})))
    sizes.observe(dom)
    open={dom,field,source:null,original,replaced,slots:styleSlots(field),sizes}
    const session=open
    view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,pos)).setMeta(key,pos).setMeta('addToHistory',false))
    held??=[]
    // MathLive is not done with the focus yet when it says so.
    field.addEventListener('focusin',()=>queueMicrotask(()=>{
      if (open!==session) return
      const keys=held||[],ways={ArrowLeft:'moveToPreviousChar',ArrowRight:'moveToNextChar',Home:'moveToMathfieldStart',End:'moveToMathfieldEnd',Tab:'moveToNextPlaceholder',Backspace:'deleteBackward',Delete:'deleteForward'}
      held=null
      for (const [index,name] of keys.entries()) {
        if (name==='Enter' || name==='Escape') {
          follow()
          finish({cancel:name==='Escape',focus:true})
          const rest=keys.slice(index+1).filter(letter=>letter.length===1).join('')
          if (rest) view.dispatch(editor.state.tr.insertText(rest))
          return
        }
        if ('=<>'.includes(name)) leaveForSign(field)
        if (name.length===1) field.executeCommand(['typedText',name,{simulateKeystroke:true}])
        else if (ways[name] && !(name==='ArrowRight' && field.position===field.lastOffset)) field.executeCommand(ways[name])
      }
      if (keys.length) follow()
    }),{once:true})
    field.focus()
    if (point && original) {
      const offset=field.getOffsetFromPoint(point.x,point.y)
      if (offset>=0) field.position=offset
    }
    let fencing=false,leaping=false
    field.addEventListener('input',()=>follow())
    // An empty box that is gone to shows the cursor in it. Typing then fills it, and Tab goes on to the next one.
    field.addEventListener('selection-change',()=>queueMicrotask(()=>{
      if (open!==session || fencing || field.selectionIsCollapsed) return
      if (field.getValue(field.selection,'latex')===emptySlot) field.position=field.selection.ranges[0][1]
    }))
    field.addEventListener('beforeinput',event=>{
      if (event.inputType!=='insertLineBreak') return
      event.preventDefault()
      queueMicrotask(()=>{if (open===session) finish({focus:true})})
    })
    field.addEventListener('move-out',event=>{
      const {direction}=event.detail
      if (!['forward','backward'].includes(direction)) return
      event.preventDefault()
      queueMicrotask(()=>{if (open===session) finish({focus:true,before:direction==='backward'})})
    })
    dom.addEventListener('keydown',event=>{
      if (open!==session || event.isComposing) return
      const plain=!event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey
      if (event.target===field && ['(','[','{'].includes(event.key) && field.selectionIsCollapsed && field.position>0 &&
          field.getValue(field.position-1,field.position,'latex')===emptySlot) {
        // A bracket takes the place of the empty box that the cursor is in.
        fencing=true
        field.selection={ranges:[[field.position-1,field.position]],direction:'none'}
      }
      if (event.target===field && ['=','<','>'].includes(event.key) && !event.metaKey && !event.ctrlKey && field.selectionIsCollapsed) leaveForSign(field)
      // A digit in an exponent leaves the exponent by itself. An arrow pressed to do the same must not leave the equation.
      if (event.key==='ArrowRight' && plain && leaping) {
        leaping=false
        event.preventDefault()
        event.stopPropagation()
        return
      }
      leaping=plain && /^\d$/.test(event.key) && /\^\{\s*(\\placeholder\{\})?\s*\}$/.test(field.value)
      const ends=event.target===field && plain && ['ArrowRight','Tab'].includes(event.key) && field.selectionIsCollapsed && field.position===field.lastOffset
      if (!ends && event.key!=='Escape' && !(event.key==='Enter' && !event.shiftKey)) return
      event.preventDefault()
      event.stopPropagation()
      finish({cancel:event.key==='Escape',focus:true})
    },true)
    dom.addEventListener('keyup',()=>{fencing=false},true)
    dom.addEventListener('focusout',event=>{
      const next=/** @type {any} */(event.relatedTarget)
      if (open!==session || dom.contains(next)) return
      // The focus moves through nothing for a moment when a tool is used or the window is left.
      setTimeout(()=>{
        if (open!==session || dom.contains(document.activeElement) || isTool(document.activeElement) || !document.hasFocus()) return
        finish()
      })
    })
    if (item) insert(item)
    if (asSource) showSource(true)
    changed()
  }
  /** Waits for the maths to load, which it does only once. */
  function ready(then) {
    if (mathRuntime) {then();return}
    const request=++asked
    held=[]
    loadMath().then(()=>{if (request===asked) then()}).catch(()=>{held=null;failed('The equation editor could not load.',()=>ready(then))})
  }
  function openAt(pos,options={}) {
    ready(()=>{
      if (open && where()===pos) {open.field.focus();return}
      let target=pos
      if (open) {
        // Closing the one that is open can move this one.
        const dom=view.nodeDOM(pos)
        finish()
        editor.state.doc.descendants((node,at)=>{if (isMath(node) && view.nodeDOM(at)===dom) target=at})
      }
      const node=editor.state.doc.nodeAt(target)
      if (isMath(node)) start(target,{original:node.attrs.latex,...options})
    })
  }
  /** Starts a new equation where the cursor is. Words that are selected become the start of it.
   * @param {{item?:any,block?:boolean,asSource?:boolean}} [options] */
  function add({item=null,block=false,asSource=false}={}) {
    if (open) {
      if (item) insert(item)
      else open.field.focus()
      return
    }
    ready(()=>{
      const {state}=editor,{selection,schema}=state
      if (selection instanceof NodeSelection && isMath(selection.node)) {openAt(selection.from,{item,asSource});return}
      let {from,to}=selection
      if (!selection.$from.parent.inlineContent || !selection.$from.sameParent(selection.$to)) {
        const near=Selection.near(state.doc.resolve(to),1)
        if (!near.$from.parent.inlineContent) return
        from=to=near.from
      }
      const at=state.doc.resolve(from)
      if (!at.parent.type.contentMatch.matchType(schema.nodes.math)) return
      const words=state.doc.textBetween(from,to,' ')
      const tr=state.tr
      if (block && !at.parent.content.size && at.depth && at.node(at.depth-1).canReplaceWith(at.index(at.depth-1),at.indexAfter(at.depth-1),schema.nodes.mathBlock)) {
        const start=at.before(),replaced=state.doc.slice(start,at.after())
        tr.replaceWith(start,at.after(),schema.nodes.mathBlock.create())
        silently(tr)
        begin(start,replaced)
        return
      }
      const replaced=state.doc.slice(from,to)
      tr.replaceWith(from,to,schema.nodes.math.create(null,null,state.storedMarks||at.marks()))
      silently(tr)
      begin(from,replaced)
      function begin(pos,slice) {
        start(pos,{original:null,replaced:slice,asSource})
        if (words) {
          open.field.insert(words,{format:'ascii-math'})
          if (item) open.field.select()
          follow()
        }
        if (item) insert(item)
      }
    })
  }
  /** Puts a symbol or a template into the equation that is open, or into a new one. */
  function insert(item) {
    if (!open) {
      const {selection}=editor.state
      if (item.symbol && selection.$from.parent.inlineContent && !(selection instanceof NodeSelection)) {
        // A symbol in a sentence is finished at once, so the next words are words.
        view.dispatch(closeHistory(editor.state.tr))
        editor.chain().focus().insertContent(item.text||{type:'math',attrs:{latex:item.code.trim()}}).run()
        view.dispatch(closeHistory(editor.state.tr))
      } else add({item})
      return
    }
    if (open.source) showSource(false)
    open.field.focus()
    open.field.insert(item.code,{format:'latex',selectionMode:'placeholder'})
    follow()
  }
  /** Shows the LaTeX of the equation that is open, for people who would rather type that. */
  function showSource(show) {
    if (!open || Boolean(open.source)===show) return
    const {dom,field}=open
    if (show) {
      const source=document.createElement('textarea')
      source.className='math-source'
      source.setAttribute('aria-label','LaTeX')
      source.maxLength=10_000
      source.rows=1
      source.value=field.value
      source.addEventListener('input',()=>{source.style.height='auto';source.style.height=source.scrollHeight+'px';follow()})
      open.source=source
      field.hidden=true
      dom.append(source)
      held=null
      source.focus()
    } else {
      field.value=open.source.value
      open.source.remove()
      open.source=null
      field.hidden=false
      field.focus()
    }
    changed()
  }
  /** Moves an equation between its sentence and a line of its own. */
  function setBlock(block) {
    if (open) finish()
    const {state}=editor,{selection,schema}=state
    let pos=selection.from
    let node=selection instanceof NodeSelection ? selection.node : null
    if (!isMath(node)) {
      const before=selection.$from.nodeBefore
      if (!isMath(before)) return
      node=before
      pos-=before.nodeSize
    }
    if ((node.type.name==='mathBlock')===block) return
    const tr=state.tr,{latex}=node.attrs
    if (!block) tr.replaceWith(pos,pos+1,schema.nodes.paragraph.create(null,schema.nodes.math.create({latex})))
    else {
      const at=state.doc.resolve(pos),line=at.parent,offset=at.parentOffset
      const before=line.cut(0,offset),after=line.cut(offset+1),pieces=[]
      if (before.content.size) pieces.push(before)
      pieces.push(schema.nodes.mathBlock.create({latex}))
      if (after.textContent.trim() || after.childCount>1) pieces.push(after)
      const holder=at.node(at.depth-1),index=at.index(at.depth-1)
      if (!holder.canReplaceWith(index,index+1,schema.nodes.mathBlock)) return
      tr.replaceWith(at.before(),at.after(),pieces)
      pos=at.before()+(before.content.size ? before.nodeSize : 0)
    }
    const at=block ? pos : pos+1
    tr.setSelection(NodeSelection.create(tr.doc,at))
    view.dispatch(tr)
  }
  return {
    openAt,add,insert,finish,showSource,setBlock,
    get open() {return Boolean(open)},
    get source() {return Boolean(open?.source)},
    get field() {return open?.field||null},
    get block() {return Boolean(open?.dom.matches('.math-block'))},
    next() {if (open) {open.field.focus();open.field.executeCommand('moveToNextPlaceholder')}},
    /** Undo and redo inside the equation that is open. @param {'undo'|'redo'} direction */
    step(direction) {
      if (!open || open.source) return false
      open.field.executeCommand(direction)
      follow()
      return true
    },
    /** @param {'undo'|'redo'} direction */
    canStep:direction=>open && !open.source ? direction==='undo' ? open.field.canUndo() : open.field.canRedo() : undefined,
    keyboard() {
      const keyboard=/** @type {any} */(window).mathVirtualKeyboard
      if (!keyboard) return
      if (keyboard.visible) keyboard.hide()
      else keyboard.show()
    },
  }
}
