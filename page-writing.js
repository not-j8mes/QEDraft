// Writing on the printed page itself. The page is one document, and this file keeps every change inside the words of a
// question, the title, the instructions or a section name. What was written then goes back into the test.
import {Extension} from '@tiptap/core'
import {Fragment,Slice} from '@tiptap/pm/model'
import {NodeSelection,Plugin,PluginKey,Selection,TextSelection} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {changedRegions,readRegion,readRegions,regionAt,regionNear,selectionToPage,selectionToPrompt,wordsWithParts} from './page-regions.js'
import {syncInstructions} from './preface.js'
import {dropEmptyLines,writeTitleLine} from './title-lines.js'

/** @typedef {import('./page-regions.js').Region} Region */
// Everything in some words except the letters. Empty ones show help, and the question list shows what is in them.
const shapeOf=blocks=>{
  const found=[]
  const visit=node=>{
    if (!node.content && node.type!=='text') found.push(node.type)
    node.content?.forEach(visit)
  }
  blocks.forEach(visit)
  return found.join()
}
/** Marks a change that the test itself made to its page. */
export const fromTest='qedraftPage'
const key=new PluginKey('pageWriting')
const isMark=node=>node?.type.name==='assessmentMark'
const isEndMark=node=>isMark(node) && node.attrs.align==='Inline'
const empty=region=>region.from===region.to
// What a title or a section name can hold.
const oneLine=region=>region?.kind==='title' || region?.kind==='section'

/**
 * @param {{getEditor:()=>any,getData:()=>any,isOn:()=>boolean,stored:(change:{kind:string,id:string|null,group:string|null,sameShape:boolean})=>void,
 *   backspace:(id:string,space:boolean)=>boolean,leaveLine:(region:Region)=>void,refused:(kind:string|null)=>void,placeholder:(region:Region)=>string}} options
 */
export function createPageWriting({getEditor,getData,isOn,stored,backspace,leaveLine,refused,placeholder}) {
  // What every version of the page is made of. It is read when the page shows the test, and carried along while typing.
  /** @type {WeakMap<any,{regions:Region[],dirty:Region[]}>} */
  const versions=new WeakMap()
  /** Questions and sections whose first words are being written. Until then they have nothing that prints. */
  const open=new Set()
  const versionOf=doc=>{
    let version=versions.get(doc)
    if (!version) versions.set(doc,version={regions:readRegions(doc,getData()),dirty:[]})
    return version
  }
  const regions=()=>{
    const editor=getEditor()
    return editor ? versionOf(editor.state.doc).regions : []
  }
  /** The page shows the test as it is now. */
  function synced() {
    const {doc}=getEditor().state
    versions.set(doc,{regions:readRegions(doc,getData()),dirty:[]})
  }
  function allowed(tr,state) {
    if (!tr.docChanged || tr.getMeta(fromTest) || !isOn()) return true
    const known=versionOf(state.doc),changed=changedRegions(state.doc,tr.doc,known.regions,tr.mapping,state.selection.from)
    if (!changed) {
      // Letters and deletions that go nowhere are clear by themselves. A command that does nothing is not.
      if (tr.steps.some(step=>step.slice?.size>1 || step.toJSON().stepType!=='replace')) refused(regionAt(known.regions,state.selection.from)?.kind||null)
      return false
    }
    const now=new Map(changed.map(item=>[item.region,item]))
    let grown=0
    const next=[],dirty=new Set(known.dirty.map(region=>known.regions.indexOf(region)))
    known.regions.forEach((region,index)=>{
      const item=now.get(region),place=item ? {from:item.from,to:item.to} : {from:region.from+grown,to:region.to+grown}
      grown=place.to-region.to
      next.push({...region,...place})
      if (item) dirty.add(index)
    })
    versions.set(tr.doc,{regions:next,dirty:[...dirty].map(index=>next[index])})
    return true
  }
  const questionsById=()=>{
    const found=new Map()
    const visit=question=>{found.set(question.id,question);question.children.forEach(visit)}
    getData().sections.forEach(section=>section.questions.forEach(visit))
    return found
  }
  /** Puts what was written back into the test. @returns {{dirty:Region[],sameShape:boolean}} What changed. */
  function store() {
    const {doc}=getEditor().state,{dirty}=versionOf(doc),data=getData()
    let sameShape=true
    const byId=questionsById()
    // From the last to the first, so that lines taken out of the preface do not move the ones still to come.
    for (const region of [...dirty].sort((a,b)=>b.from-a.from)) {
      const {kind,id,first,count,from,to}=region,content=readRegion(doc,kind,from,to)
      if (kind==='prompt') {
        const question=byId.get(id)
        sameShape&&=shapeOf(question.content.content)===shapeOf(content)
        question.content={type:'doc',content}
      }
      else if (kind==='title') writeTitleLine(data,region,content)
      else if (kind==='section') data.sections.find(section=>section.id===id).title=content.map(item=>item.text||'').join('').slice(0,100)
      else {
        const before=data.preface.slice(first,first+count)
        data.preface.splice(first,count,...wordsWithParts(content,before))
        syncInstructions(data,before)
      }
    }
    return {dirty,sameShape}
  }
  /** The piece of the test the cursor is in. @returns {Region|null} */
  function here() {
    const editor=getEditor()
    if (!editor) return null
    const {selection}=editor.state
    if (selection instanceof NodeSelection && selection.node.attrs.qeId) return null
    return regionAt(regions(),selection.from)
  }
  /** The question the cursor is in, or that owns the selected space. @returns {string|null} */
  function questionHere() {
    const {selection}=getEditor().state
    if (selection instanceof NodeSelection && selection.node.attrs.qeId) return selection.node.attrs.qeId
    const region=regionAt(regions(),selection.from)
    return region?.kind==='prompt' ? region.id : null
  }
  const promptOf=id=>regions().find(region=>region.kind==='prompt' && region.id===id)||null
  const promptDoc=question=>getEditor().schema.nodeFromJSON(question.content)
  /** Where the cursor is, in the words of its question. */
  function cursorIn(question) {
    const editor=getEditor(),region=question && promptOf(question.id)
    if (!region || regionAt(regions(),editor.state.selection.from)!==region || editor.state.selection.to>region.to) return null
    return selectionToPrompt(editor.state.selection.toJSON(),editor.state.doc,region,promptDoc(question))
  }
  /** Moves the cursor to a place in the words of a question, or to their end. */
  function setCursor(question,cursor=null,scroll=false) {
    const editor=getEditor(),region=promptOf(question.id)
    if (!region) return false
    const {doc,tr}=editor.state
    let selection=null
    if (cursor) try {selection=Selection.fromJSON(doc,selectionToPage(cursor,doc,region,promptDoc(question)))} catch {}
    tr.setSelection(selection&&selection.from>=region.from&&selection.to<=region.to ? selection : endOf(doc,region))
    editor.view.dispatch(scroll ? tr.scrollIntoView() : tr)
    return true
  }
  /** Selects everything in the prompt, as numbers in it. */
  const pagePlace=(question,pos)=>{
    const editor=getEditor(),region=promptOf(question.id)
    return region ? selectionToPage({at:pos},editor.state.doc,region,promptDoc(question)).at : null
  }
  // The last place to type in a region: before the marks at the end.
  function endOf(doc,region) {
    const near=Selection.near(doc.resolve(region.to),-1)
    return settle(doc,near,-1)||near
  }
  const startOf=(doc,region)=>{
    const near=Selection.near(doc.resolve(region.from),1)
    return settle(doc,near,1)||near
  }
  // Marks are not words. The cursor never rests before the ones at the margin or after the ones at the end.
  function pastMarks($pos) {
    const {nodeAfter,nodeBefore}=$pos
    if (isMark(nodeAfter) && !isEndMark(nodeAfter) && !$pos.parentOffset) return $pos.pos+1
    if (!isEndMark(nodeBefore)) return $pos.pos
    const at=$pos.pos-nodeBefore.nodeSize,before=$pos.doc.resolve(at).nodeBefore
    return before?.isText && before.text.endsWith(' ') ? at-1 : at
  }
  /** The nearest place where something can be written, or null when this is one. */
  function settle(doc,selection,direction) {
    if (!(selection instanceof TextSelection)) return null
    const list=versionOf(doc).regions
    if (selection.empty) {
      const inside=regionAt(list,selection.from)
      if (!inside) {
        const near=regionNear(list,selection.from,direction)
        return near ? direction<0 ? endOf(doc,near) : startOf(doc,near) : null
      }
      const pos=pastMarks(selection.$from)
      return pos===selection.from ? null : TextSelection.create(doc,pos)
    }
    return null
  }
  const where=(doc,list,pos)=>{
    const region=regionAt(list,pos)
    if (!region) return null
    return {region,first:startOf(doc,region).from,last:endOf(doc,region).from}
  }
  /** The regions a selection reaches into, each with the part that is selected. */
  function selectedParts(state) {
    const {from,to}=state.selection
    return versionOf(state.doc).regions.filter(region=>region.from<to && region.to>from)
      .map(region=>({region,from:Math.max(from,region.from),to:Math.min(to,region.to)}))
  }
  /** Deletes the words in a selection that goes over more than one piece of the page, and leaves the pieces. */
  function deleteAcross(view,text='') {
    const {state}=view,parts=selectedParts(state)
    if (parts.length<2) return false
    const tr=state.tr
    for (const {region,from,to} of parts.toReversed()) {
      const whole=from===region.from && to===region.to
      if (region.kind==='prompt' && whole) tr.replaceWith(from,to,state.schema.nodes.paragraph.create())
      else tr.delete(from,to)
    }
    const start=parts[0].from
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(tr.mapping.map(start,-1)+(parts[0].from===parts[0].region.from && parts[0].region.kind==='prompt'?1:0),tr.doc.content.size))))
    if (text) tr.insertText(text)
    view.dispatch(tr.scrollIntoView())
    return true
  }
  function step(view,direction) {
    const {state}=view,{regions:list}=versionOf(state.doc),{$head}=state.selection
    const now=regionAt(list,$head.pos)
    if (!now) return false
    const next=list[list.indexOf(now)+direction]
    if (next) view.dispatch(state.tr.setSelection(direction<0?endOf(state.doc,next):startOf(state.doc,next)).scrollIntoView())
    return true
  }
  function onKey(view,event) {
    if (!isOn() || event.isComposing) return false
    const {state}=view,{selection,doc}=state,{regions:list}=versionOf(doc)
    const plain=!event.metaKey && !event.ctrlKey && !event.altKey
    if (selection instanceof NodeSelection && selection.node.attrs.qeId) {
      if (['Backspace','Delete'].includes(event.key)) return backspace(selection.node.attrs.qeId,true)
      // Typing would replace it. The words of its question are the nearest place for them.
      if (plain && (event.key.length===1 || event.key==='Enter')) {
        const region=promptOf(selection.node.attrs.qeId)
        if (region) view.dispatch(state.tr.setSelection(endOf(doc,region)).scrollIntoView())
        return !region || event.key==='Enter'
      }
      return false
    }
    if (selection.empty && selection instanceof TextSelection) {
      const at=where(doc,list,selection.from)
      if (!at) return false
      const {region,first,last}=at
      if (event.key==='Backspace' && selection.from<=first) {
        // A list or a table at the start still has steps of its own.
        if (!oneLine(region) && selection.$from.depth!==doc.resolve(region.from).depth+1) return false
        if (region.kind==='prompt' && backspace(region.id,false)) return true
        if (!oneLine(region)) return view.state.doc.resolve(region.from).nodeAfter?.type.name==='paragraph'
        return true
      }
      if (event.key==='Delete' && selection.from>=last) return true
      if (!event.shiftKey && plain && event.key==='ArrowLeft' && selection.from<=first) return step(view,-1)
      if (!event.shiftKey && plain && event.key==='ArrowRight' && selection.from>=last) return step(view,1)
      if (event.key==='Enter' && oneLine(region)) {leaveLine(region);return true}
    } else {
      if (['Backspace','Delete'].includes(event.key) && selectedParts(state).length>1) return deleteAcross(view)
      const region=regionAt(list,selection.from)
      if (event.key==='Enter' && oneLine(region)) {leaveLine(region);return true}
    }
    if ((event.metaKey||event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase()==='a') {
      const at=where(doc,list,selection.from)
      if (!at || selection.from<=at.first && selection.to>=at.last) return false
      view.dispatch(state.tr.setSelection(TextSelection.between(doc.resolve(at.first),doc.resolve(at.last))))
      return true
    }
    return false
  }
  // Copied questions bring their words, and not the numbers, marks and answer spaces that the page drew around them.
  function pastedWords(slice) {
    const clean=fragment=>{
      const children=[]
      fragment.forEach(node=>{
        const {name}=node.type
        if (name==='assessmentMark' || ['workingSpace','diagram'].includes(name) && node.attrs.qeId) return
        if (name==='question' && node.attrs.qeId || name==='subquestionRow' || name==='subquestionCell' || node.attrs.titleRow) {
          clean(node.content).forEach(child=>children.push(child))
          return
        }
        if (node.isLeaf) {children.push(node);return}
        const attrs=node.attrs.qePart ? {...node.attrs,qePart:null} : node.attrs
        children.push(node.type.create(attrs,clean(node.content),node.marks))
      })
      return Fragment.fromArray(children)
    }
    return clean(slice.content)
  }
  /** Words on their way into a title or a section name are one line of text. */
  function pasteLine(view,slice) {
    const region=regionAt(versionOf(view.state.doc).regions,view.state.selection.from)
    if (!oneLine(region)) return false
    const text=slice.content.textBetween(0,slice.content.size,' ',' ').replace(/\s+/g,' ').trim()
    if (text) view.dispatch(view.state.tr.insertText(text).scrollIntoView())
    return true
  }
  /** The line that an empty piece of the page waits in, or null when there is something in it. */
  function blankLine(doc,region) {
    const line=region.kind==='title' || region.kind==='section' ? doc.resolve(region.from).parent : doc.resolve(region.from).nodeAfter
    if (!line?.isTextblock || region.count>1 && region.kind!=='title') return null
    let blank=true
    line.forEach(node=>{if (!isMark(node) && !(node.isText && !node.text.trim())) blank=false})
    if (!blank) return null
    const from=line===doc.resolve(region.from).parent ? doc.resolve(region.from).before() : region.from
    return {from,to:from+line.nodeSize}
  }
  // An equation that shares its line with marks is laid out with them. A browser has no place for a cursor beside it, and
  // takes the first line of the page instead. Here the cursor of such a line is found, drawn and written at by the app.
  const besideEquation=$pos=>['marked-equation','display-equation'].includes($pos.parent.attrs.qePart) &&
    [$pos.nodeBefore,$pos.nodeAfter].some(node=>node?.type.name==='equationInline')
  function caretBox(view,pos) {
    const $pos=view.state.doc.resolve(pos)
    if (!besideEquation($pos)) return view.coordsAtPos(pos)
    const after=$pos.nodeBefore?.type.name==='equationInline'
    const box=view.nodeDOM(after ? pos-$pos.nodeBefore.nodeSize : pos)?.getBoundingClientRect()
    return box ? {left:after?box.right:box.left,right:after?box.right:box.left,top:box.top,bottom:box.bottom} : view.coordsAtPos(pos)
  }
  const outside=(box,x,y,tall=1)=>Math.max(box.left-x,0,x-box.right)+tall*Math.max(box.top-y,0,y-box.bottom)
  /** The place to write that is nearest to a point on the screen. @returns {number|null} */
  function nearestTo(view,left,y) {
    const {doc}=view.state,page=view.dom.getBoundingClientRect()
    // From the margin of the paper, what counts is which line is beside it and not how far to the right that one begins.
    const x=Math.max(page.left,Math.min(page.right,left))
    let best=null
    for (const {from,to} of versionOf(doc).regions) doc.nodesBetween(from,Math.max(to,from+1),(node,pos)=>{
      if (!node.isTextblock) return true
      const dom=view.nodeDOM(pos),away=dom instanceof Element ? outside(dom.getBoundingClientRect(),x,y,3) : Infinity
      if (!best || away<best.away) best={away,from:Math.max(from,pos+1),to:Math.min(to,pos+1+node.content.size)}
      return false
    })
    if (!best) return null
    let found=null,least=Infinity
    for (let pos=best.from;pos<=best.to;pos++) {
      const at=pastMarks(doc.resolve(pos)),cost=outside(caretBox(view,at),x,y,4)
      if (cost<least) {found=at;least=cost}
    }
    return found
  }
  const ownPress='.mark,.working-space,.diagram,.equation-inline,.equation-block,img:not(.ProseMirror-separator),table,[contenteditable=false]'
  /** A press in the blank space of the page goes to the nearest place to write, and a drag from there selects. */
  function onPress(view,event) {
    if (!isOn() || event.button || event.detail>1 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.target.closest(ownPress)) return false
    const line=event.target.closest('p,h1,h2,h3')
    if (line && view.dom.contains(line) && getComputedStyle(line).display!=='flex') return false
    const from=nearestTo(view,event.clientX,event.clientY)
    if (from===null) return false
    event.preventDefault()
    const select=to=>{
      const {doc,tr}=view.state
      if (from<=doc.content.size && to<=doc.content.size) view.dispatch(tr.setSelection(from===to?TextSelection.create(doc,from):TextSelection.between(doc.resolve(from),doc.resolve(to))))
    }
    view.focus()
    select(from)
    const before=view.state.doc,stop=new AbortController(),{signal}=stop
    addEventListener('pointermove',move=>{
      if (!move.buttons || view.isDestroyed || view.state.doc!==before) return stop.abort()
      if (Math.hypot(move.clientX-event.clientX,move.clientY-event.clientY)<4) return
      const to=nearestTo(view,move.clientX,move.clientY)
      if (to!==null) select(to)
    },{signal})
    for (const name of ['pointercancel','blur']) addEventListener(name,()=>stop.abort(),{signal})
    // When the button comes up, a browser takes its own place again. Focusing puts the cursor back where it was sent.
    addEventListener('mouseup',()=>{stop.abort();if (!view.isDestroyed) returnCursor(view)},{signal})
    return true
  }
  /** Puts the browser's cursor where the cursor of the page is. Beside a word it goes into the word. */
  function returnCursor(view) {
    const {selection}=view.state
    view.focus()
    if (!(selection instanceof TextSelection) || !selection.empty || !selection.$from.nodeAfter?.isText || selection.$from.nodeBefore?.isText) return
    const {node,offset}=view.domAtPos(selection.from,1)
    if (node.nodeType===Node.TEXT_NODE) getSelection().collapse(node,offset)
  }
  /** Whether the cursor is beside an equation, a number of marks or something else that is no text. Before a key is read or a
   * letter arrives, a browser moves such a cursor to another line, and often to the first one of the page. */
  function atEdge(view) {
    const {selection}=view.state
    if (!isOn() || !(selection instanceof TextSelection) || !selection.empty) return false
    return [selection.$from.nodeBefore,selection.$from.nodeAfter].some(node=>node && !node.isText)
  }
  function write(view,text) {
    const {from}=view.state.selection,insert=()=>view.state.tr.insertText(text)
    if (!view.someProp('handleTextInput',handle=>handle(view,from,from,text,insert))) view.dispatch(insert().scrollIntoView())
  }
  function onInput(view,event) {
    if (!['insertText','insertReplacementText'].includes(event.inputType) || event.isComposing || !atEdge(view)) return false
    const text=event.data??event.dataTransfer?.getData('text/plain')
    if (!text) return false
    event.preventDefault()
    write(view,text)
    return true
  }
  function onEdgeKey(view,event) {
    if (event.isComposing || !atEdge(view)) return false
    returnCursor(view)
    const {tr,selection:{$from,from}}=view.state
    if (event.key==='Dead' || event.keyCode===229) {
      // Accents and other writing systems compose a letter in the page itself, which needs some text to be in.
      if (!besideEquation($from)) return false
      tr.insertText(' ',from)
      if ($from.nodeBefore?.type.name!=='equationInline') tr.setSelection(TextSelection.create(tr.doc,from))
      view.dispatch(tr)
      return false
    }
    if ([...event.key].length!==1 || event.ctrlKey || event.metaKey || event.altKey && /[ -~]/.test(event.key)) return false
    event.preventDefault()
    write(view,event.key)
    return true
  }
  function drawnCaret({doc,selection}) {
    const {$from,from}=selection
    if (!selection.empty || !(selection instanceof TextSelection) || !besideEquation($from)) return []
    const after=$from.nodeBefore?.type.name==='equationInline',start=after?from-$from.nodeBefore.nodeSize:from
    return [Decoration.node(start,start+doc.nodeAt(start).nodeSize,{class:after?'caret-after':'caret-before'})]
  }
  // Help in the empty places. It is drawn on the screen and is not a part of the page.
  function helps(state) {
    if (!isOn()) return null
    const found=[]
    for (const region of versionOf(state.doc).regions) {
      const line=blankLine(state.doc,region)
      if (line) found.push(Decoration.node(line.from,line.to,{class:'page-blank','data-placeholder':placeholder(region)}))
    }
    found.push(...drawnCaret(state))
    return found.length ? DecorationSet.create(state.doc,found) : null
  }
  const extension=Extension.create({
    name:'pageWriting',
    priority:1100,
    addProseMirrorPlugins() {
      return [new Plugin({
        key,
        filterTransaction:allowed,
        appendTransaction(transactions,old,state) {
          if (!isOn() || transactions.some(tr=>tr.getMeta(fromTest))) return null
          const next=settle(state.doc,state.selection,Math.sign(state.selection.from-old.selection.from)||1)
          return next ? state.tr.setSelection(next) : null
        },
        props:{
          decorations:helps,
          handleKeyDown:onKey,
          handleDOMEvents:{mousedown:onPress,beforeinput:onInput,keydown:onEdgeKey},
          handleScrollToSelection:view=>isOn() && besideEquation(view.state.selection.$head),
          handleTextInput:(view,from,to,text)=>isOn() && !view.state.selection.empty && deleteAcross(view,text),
        },
      })]
    },
  })
  /** What follows every change that was typed, pasted or chosen on the page. */
  function changed(transaction) {
    const {dirty,sameShape}=store()
    if (!dirty.length) return
    const region=dirty.length===1 ? dirty[0] : null
    const step=transaction.getMeta('qedraftEquation')||transaction.getMeta('pointer')||transaction.getMeta('paste')||
      transaction.steps.some(item=>item.toJSON().stepType!=='replace')
    const given=transaction.getMeta('qedraftGroup')
    stored({kind:region?.kind||'several',id:region?.id||null,
      group:given ? `${given}:${region?.id||''}` : !region||step ? null : `typing:${region.id||region.kind+':'+region.first+':'+region.child}`,sameShape})
  }
  /** Lines that were opened to be written in, or emptied, go when the cursor has left them.
   * @returns {'test'|'page'|null} What is different now, if anything. */
  function tidy(leaving=false) {
    const now=leaving ? null : here(),data=getData()
    /** @type {'test'|'page'|null} */
    let again=null
    for (const id of open) if (now?.id!==id) {open.delete(id);again='page'}
    if (now?.kind!=='title' && dropEmptyLines(data)) again='test'
    if (now?.kind!=='words' && data.preface.length) {
      const lines=data.preface.filter(block=>block.attrs?.qePart==='instructions')
      if (lines.length && lines.every(block=>!block.content?.length)) {
        data.preface=data.preface.filter(block=>!lines.includes(block))
        syncInstructions(data,lines)
        again='test'
      }
    }
    return again
  }
  /** Changes the side a title line is on. @returns {boolean} */
  function alignTitle(value) {
    const region=here()
    if (region?.kind!=='title') return false
    const {doc}=getEditor().state
    writeTitleLine(getData(),region,readRegion(doc,'title',region.from,region.to),value)
    stored({kind:'title',id:null,group:null,sameShape:false})
    return true
  }
  return {
    /** A press on the paper beside the words: its margins are not a part of the editor. */
    press:event=>onPress(getEditor().view,event),
    extension,open,regions,synced,here,questionHere,promptOf,cursorIn,setCursor,pagePlace,pastedWords,pasteLine,changed,tidy,alignTitle,
    /** Puts the cursor at the start or end of a piece of the page. @param {Region|null} region @param {boolean} [atStart] */
    enter(region,atStart=false) {
      if (!region) return false
      const {state,view}=getEditor()
      view.dispatch(state.tr.setSelection(atStart?startOf(state.doc,region):endOf(state.doc,region)).scrollIntoView())
      view.focus()
      return true
    },
    isEmpty:region=>!region || empty(region) || !getEditor().state.doc.textBetween(region.from,region.to,'','x').trim(),
  }
}
/** A slice that can be pasted after its content was changed. */
export function reopened(content,slice) {
  const most=Slice.maxOpen(content)
  return new Slice(content,Math.min(slice.openStart,most.openStart),Math.min(slice.openEnd,most.openEnd))
}
