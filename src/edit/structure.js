// Everything that changes which questions a test has, where they are and what belongs to them. Each of these is one step
// for Undo.
import {Fragment} from '@tiptap/pm/model'
import {closeHistory} from '@tiptap/pm/history'
import {NodeSelection,Selection} from '@tiptap/pm/state'
import {newId} from '../model/file.js'
import {deepest} from '../model/schema.js'

/** @typedef {{node:any,pos:number,level:number,parent:any,index:number}} Place */
/** Where a question or a section is. @returns {Place|null} */
export function find(doc,id) {
  let found=null
  doc.descendants((node,pos,parent,index)=>{
    if (found) return false
    if (['question','section'].includes(node.type.name) && node.attrs.id===id) found={node,pos,parent,index,level:levelAt(doc,pos)+1}
    return !node.isTextblock
  })
  return found
}
function levelAt(doc,pos) {
  const at=doc.resolve(pos)
  let level=0
  for (let depth=1;depth<=at.depth;depth++) if (at.node(depth).type.name==='question') level++
  return level
}
/** The question that the cursor or the selection is in. @returns {Place|null} */
export function current(state) {
  const {selection,doc}=state
  if (selection instanceof NodeSelection && selection.node.type.name==='question') return find(doc,selection.node.attrs.id)
  const at=selection.$from
  for (let depth=at.sharedDepth(selection.to);depth>0;depth--) if (at.node(depth).type.name==='question') return find(doc,at.node(depth).attrs.id)
  return null
}
/** The thing that is selected by itself, such as a graph. */
export const selectedNode=state=>state.selection instanceof NodeSelection ? state.selection.node : null
const isQuestion=node=>node?.type.name==='question'
const depthOf=node=>{
  let most=0
  node.forEach(child=>{if (child.type.name==='parts') child.forEach(part=>{most=Math.max(most,depthOf(part))})})
  return most+1
}
const partsOf=node=>node.lastChild?.type.name==='parts' ? node.lastChild : null
export const hasParts=node=>Boolean(partsOf(node))
/** Nothing was written in it and it has no marks. */
export const isBlank=node=>node.attrs.marks===null && node.childCount===1 && node.firstChild.isTextblock && !node.firstChild.content.size
const make=(schema,content)=>schema.nodes.question.create({id:newId()},content||schema.nodes.paragraph.create())
/** The same question again, with names of its own. */
export function copyOf(node) {
  const content=[]
  node.content.forEach(child=>content.push(child.isTextblock || child.isLeaf ? child : copyOf(child)))
  return node.type.create('id' in node.attrs ? {...node.attrs,id:newId()} : node.attrs,Fragment.from(content),node.marks)
}
const write=(tr,pos)=>tr.setSelection(Selection.near(tr.doc.resolve(pos),1)).scrollIntoView()
/** Takes a question out. When it was the last part, the group it was in goes too. */
function cut(tr,{pos,node}) {
  const at=tr.doc.resolve(pos)
  if (at.parent.type.name==='parts' && at.parent.childCount===1) tr.delete(at.before(),at.after())
  else tr.delete(pos,pos+node.nodeSize)
}
const run=(editor,change)=>{
  const {state,view}=editor,tr=state.tr
  if (change(tr,state)===false) return false
  view.dispatch(tr)
  return true
}

/** Puts a question after the one with this id, or at the end. @returns {string} The id of the new one. */
export function addQuestion(editor,{after='',content=null,node=null,before=false}={}) {
  let id=''
  run(editor,(tr,{doc,schema})=>{
    const next=node ? copyOf(node) : make(schema,content),place=after ? find(doc,after) : null
    id=next.attrs.id
    let pos=doc.content.size
    if (place) pos=before ? place.pos : place.pos+place.node.nodeSize
    if (place?.level>1 && place.level-1+depthOf(next)>deepest) return false
    tr.insert(pos,next)
    write(tr,pos+1)
  })
  return id
}
/** Inserts a bank selection in the chosen order, as one isolated undo step. */
export function addQuestions(editor,nodes,{after=''}={}) {
  if (!nodes.length || nodes.some(node=>node.type.name!=='question')) return []
  const {state,view}=editor,place=after ? find(state.doc,after) : null
  if (place && place.level!==1) return []
  const copies=nodes.map(copyOf),pos=place ? place.pos+place.node.nodeSize : state.doc.content.size
  const tr=closeHistory(state.tr).insert(pos,Fragment.from(copies))
  // Continue at the end of the final inserted prompt, never in the previous question.
  const last=pos+copies.slice(0,-1).reduce((sum,node)=>sum+node.nodeSize,0)
  write(tr,last+1+copies.at(-1).firstChild.content.size+1)
  view.dispatch(tr)
  view.dispatch(closeHistory(editor.state.tr))
  return copies.map(node=>node.attrs.id)
}
/** Puts reviewed questions, sections and words into the test as one step. A question that nothing was written in gives its
 * place to them, and an empty title gets the one that came with them. @returns {string[]} The new main questions. */
export function insertTest(editor,nodes,{after='',title=''}={}) {
  if (!nodes.length) return []
  const {state,view}=editor,tr=closeHistory(state.tr)
  let place=after ? find(state.doc,after) : null
  if (!place) state.doc.forEach((node,pos)=>{if (isQuestion(node) && isBlank(node) && pos+node.nodeSize===state.doc.content.size) place=find(state.doc,node.attrs.id)})
  const from=place ? isBlank(place.node) ? place.pos : place.pos+place.node.nodeSize : state.doc.content.size
  tr.replaceWith(from,place ? place.pos+place.node.nodeSize : from,nodes)
  const ids=nodes.filter(isQuestion).map(node=>node.attrs.id),first=ids.length ? find(tr.doc,ids[0]).pos+1 : from+1
  tr.setSelection(Selection.near(tr.doc.resolve(first),1))
  if (title) {
    let at=-1
    tr.doc.forEach((node,pos)=>{if (at<0 && node.type.name==='heading' && node.attrs.level===1 && !node.content.size) at=pos})
    if (at>=0) tr.insertText(title.slice(0,200),at+1)
  }
  view.dispatch(tr.scrollIntoView())
  view.dispatch(closeHistory(editor.state.tr))
  return ids
}
/** Keeps response structure and sizing, while clearing all question content and marks. */
export function layoutOf(node) {
  if (node.type.name==='answerSpace') return node
  if (node.isTextblock) return node.type.create(node.attrs)
  const content=[]
  node.forEach(child=>{const empty=layoutOf(child);if (empty) content.push(empty)})
  if (node.type.name==='question') {
    if (!content.length || !content[0].isTextblock) content.unshift(node.type.schema.nodes.paragraph.create())
    return node.type.create({...node.attrs,id:newId(),marks:null,start:null,category:'',newPage:false},content)
  }
  if (['parts','orderedList','bulletList','listItem','table','tableRow','tableCell','tableHeader','row'].includes(node.type.name))
    return node.type.create(node.attrs,content.length ? content : node.type.schema.nodes.paragraph.create())
  return null
}
/** Reuses a question's layout, and leaves the cursor in its first empty prompt. */
export function repeatLayout(editor,id) {
  const place=find(editor.state.doc,id)
  if (!place || place.node.type.name!=='question') return ''
  const next=layoutOf(place.node),pos=place.pos+place.node.nodeSize
  const tr=closeHistory(editor.state.tr).insert(pos,next)
  write(tr,pos+1)
  editor.view.dispatch(tr)
  editor.view.dispatch(closeHistory(editor.state.tr))
  return next.attrs.id
}
/** The main question that the cursor is in or after, so a new one goes after it. */
export function mainQuestion(state) {
  const at=state.selection.$from
  if (at.depth && at.node(1).type.name==='question') return at.node(1).attrs.id
  if (selectedNode(state)?.type.name==='question' && !at.depth) return selectedNode(state).attrs.id
  return ''
}
/** Adds a part at the end of a question. */
export function addPart(editor,id,content=null) {
  let added=''
  run(editor,(tr,{doc,schema})=>{
    const place=find(doc,id)
    if (!place || place.level>=deepest) return false
    const part=make(schema,content),group=partsOf(place.node),end=place.pos+place.node.nodeSize-1
    added=part.attrs.id
    if (group) {
      tr.insert(end-1,part)
      write(tr,end)
    } else {
      tr.insert(end,schema.nodes.parts.create(null,part))
      write(tr,end+2)
    }
  })
  return added
}
/** A new part or question after the one that the cursor is in. */
export function addNext(editor) {
  const place=current(editor.state)
  return addQuestion(editor,{after:place?.node.attrs.id||mainQuestion(editor.state)})
}
export function duplicate(editor,id) {
  const place=find(editor.state.doc,id)
  if (!place) return ''
  editor.view.dispatch(closeHistory(editor.state.tr))
  const added=addQuestion(editor,{after:id,node:place.node})
  editor.view.dispatch(closeHistory(editor.state.tr))
  return added
}
export function remove(editor,id) {
  return run(editor,(tr,{doc})=>{
    const place=find(doc,id)
    if (!place) return false
    cut(tr,place)
    if (!tr.doc.childCount) tr.insert(0,doc.type.schema.nodes.paragraph.create())
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(place.pos,tr.doc.content.size)),-1)).scrollIntoView()
  })
}
/** Whether a question can go to a place without its parts getting too deep or going into itself. */
export function canMove(doc,id,{target,where}) {
  const from=find(doc,id),to=find(doc,target)
  if (!from || !to || id===target) return false
  if (to.pos>from.pos && to.pos<from.pos+from.node.nodeSize) return false
  if (from.node.type.name==='section') return to.level===1 && where!=='inside'
  if (to.node.type.name==='section') return where!=='inside' && from.level>=1
  const level=where==='inside' ? to.level : to.level-1
  return level+depthOf(from.node)<=deepest
}
/** @param {{target:string,where:'before'|'after'|'inside'}} to */
export function move(editor,id,to) {
  if (!canMove(editor.state.doc,id,to)) return false
  return run(editor,(tr,{doc,schema})=>{
    const {node,pos}=find(doc,id)
    const keep=editor.state.selection.from>pos && editor.state.selection.from<pos+node.nodeSize ? editor.state.selection.from-pos : 1
    cut(tr,{node,pos})
    const place=find(tr.doc,to.target)
    let at=to.where==='before' ? place.pos : place.pos+place.node.nodeSize
    if (to.where==='inside') {
      const group=partsOf(place.node)
      at=place.pos+place.node.nodeSize-(group ? 2 : 1)
      if (group) tr.insert(at,node)
      else {
        tr.insert(at,schema.nodes.parts.create(null,node))
        at++
      }
    } else tr.insert(at,node)
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(at+keep,tr.doc.content.size)),1)).scrollIntoView()
  })
}
/** One place up or down among the questions or parts beside it. Past the first or last part, it goes into the question
 * before or after. */
export function step(editor,id,direction) {
  const {doc}=editor.state,place=find(doc,id)
  if (!place) return false
  const beside=place.parent.maybeChild(place.index+direction)
  if (beside && (isQuestion(beside) || beside.type.name==='section')) return move(editor,id,{target:beside.attrs.id,where:direction<0?'before':'after'})
  if (beside && place.level===1) return run(editor,tr=>{
    // Past words or a page break that are between two questions.
    const at=direction<0 ? place.pos-beside.nodeSize : place.pos+beside.nodeSize
    tr.delete(place.pos,place.pos+place.node.nodeSize).insert(at,place.node)
    write(tr,at+1)
  })
  return false
}
export function canStep(state,id,direction) {
  const place=find(state.doc,id)
  return Boolean(place?.parent.maybeChild(place.index+direction))
}
/** Makes a question a part of the one before it. */
export function indent(editor,id) {
  const place=find(editor.state.doc,id),before=place?.parent.maybeChild(place.index-1)
  return isQuestion(before) ? move(editor,id,{target:before.attrs.id,where:'inside'}) : false
}
/** Makes a part a question of its own, after the one that it was in. */
export function outdent(editor,id) {
  const {doc}=editor.state,place=find(doc,id)
  if (!place || place.level<2) return false
  const at=doc.resolve(place.pos)
  return move(editor,id,{target:at.node(at.depth-1).attrs.id,where:'after'})
}
export const setAttrs=(editor,id,attrs)=>run(editor,(tr,{doc})=>{
  const place=find(doc,id)
  if (!place || Object.entries(attrs).every(([name,value])=>place.node.attrs[name]===value)) return false
  for (const [name,value] of Object.entries(attrs)) tr.setNodeAttribute(place.pos,name,value)
})
/** How the parts of a question are laid out. */
export const setParts=(editor,id,attrs)=>run(editor,(tr,{doc})=>{
  const place=find(doc,id),group=place && partsOf(place.node)
  if (!group) return false
  tr.setNodeMarkup(place.pos+place.node.nodeSize-1-group.nodeSize,undefined,{...group.attrs,...attrs})
})
/** Two columns of parts with room for an answer under each of them, in one step. A question with no parts gets two. Room
 * and choices that a part already has stay, and the new room is like the first that is there.
 * @returns {string} The part to write in. */
export function twoColumns(editor,id,space={kind:'blank',height:144}) {
  const {state,view}=editor,{schema}=state
  let place=find(state.doc,id)
  // In a part that has none of its own, this is about the parts beside it.
  if (place?.level>1 && !partsOf(place.node)) place=find(state.doc,state.doc.resolve(place.pos).node(-1).attrs.id)
  if (!place || place.node.type.name!=='question' || place.level>=deepest) return ''
  const group=partsOf(place.node),old=group ? group.content.content : [make(schema),make(schema)]
  const answered=node=>{
    let found=null
    node.descendants(child=>{
      if (!found && (child.type.name==='answerSpace' || child.type.name==='orderedList' && child.attrs.type==='A')) found=child
      return !found
    })
    return found
  }
  const like=old.map(answered).find(node=>node?.type.name==='answerSpace'),room=()=>schema.nodes.answerSpace.create(like?.attrs||space)
  const parts=old.map(part=>answered(part) || partsOf(part) ? part : part.copy(part.content.addToEnd(room())))
  const end=place.pos+place.node.nodeSize-1,next=schema.nodes.parts.create({...group?.attrs,columns:2},parts)
  const tr=closeHistory(state.tr).replaceWith(end-(group?.nodeSize||0),end,next)
  const first=parts.find(part=>part.attrs.id===id) || parts.find(part=>!part.firstChild.content.size) || parts[0],at=find(tr.doc,first.attrs.id)
  tr.setSelection(Selection.near(tr.doc.resolve(at.pos+1+at.node.firstChild.nodeSize-1),-1)).scrollIntoView()
  view.dispatch(tr)
  view.dispatch(closeHistory(editor.state.tr))
  return first.attrs.id
}
/** Changes the thing that is selected and keeps it selected. */
export const setSelected=(editor,attrs)=>run(editor,(tr,{selection})=>{
  if (!(selection instanceof NodeSelection)) return false
  tr.setNodeMarkup(selection.from,undefined,{...selection.node.attrs,...attrs})
  tr.setSelection(NodeSelection.create(tr.doc,selection.from))
})
/** Puts a block where the cursor is: below the line that is written on, or in its place when that is empty. */
export function insertBlock(editor,json,{select=true,at=null}={}) {
  return run(editor,(tr,{doc,schema,selection})=>{
    const node=schema.nodeFromJSON(json)
    let pos=at
    if (pos===null) {
      const from=selection.$from
      let depth=selection instanceof NodeSelection ? from.depth : from.depth-1
      while (depth>=0 && !from.node(depth).canReplaceWith(from.indexAfter(depth),from.indexAfter(depth),node.type)) depth--
      if (depth<0) return false
      const holder=depth<from.depth ? from.node(depth+1) : null
      if (holder?.isTextblock && !holder.content.size && from.node(depth).childCount>1 && from.index(depth)) {
        // Nothing was written on this line, so it does not stay as an empty one above.
        pos=from.before(depth+1)
        tr.replaceWith(pos,from.after(depth+1),node)
        if (select && NodeSelection.isSelectable(node)) tr.setSelection(NodeSelection.create(tr.doc,pos))
        tr.scrollIntoView()
        return
      }
      pos=selection instanceof NodeSelection ? selection.to : from.after(depth+1)
    }
    const place=doc.resolve(pos)
    if (!place.parent.canReplaceWith(place.index(),place.index(),node.type)) return false
    tr.insert(pos,node)
    if (select && NodeSelection.isSelectable(node) && !node.isTextblock && node.isAtom) tr.setSelection(NodeSelection.create(tr.doc,pos))
    else tr.setSelection(Selection.near(tr.doc.resolve(pos+1),1))
    tr.scrollIntoView()
  })
}
/** Adds an answer space at the end of a question, before its parts. */
export function addSpace(editor,id,attrs={}) {
  const place=find(editor.state.doc,id)
  if (!place) return false
  const group=partsOf(place.node)
  return insertBlock(editor,{type:'answerSpace',attrs},{at:place.pos+place.node.nodeSize-1-(group?.nodeSize||0)})
}
/** Goes to the words of a question. */
export function writeIn(editor,id,end=false) {
  const place=find(editor.state.doc,id)
  if (!place) return false
  const at=end ? Selection.near(editor.state.doc.resolve(place.pos+1+place.node.firstChild.nodeSize-1),-1) : Selection.near(editor.state.doc.resolve(place.pos+1),1)
  editor.view.dispatch(editor.state.tr.setSelection(at))
  editor.view.focus()
  return true
}
/** Selects a question whole, so that it can be copied, moved or deleted. */
export function selectQuestion(editor,id) {
  const place=find(editor.state.doc,id)
  if (!place) return false
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,place.pos)))
  editor.view.focus()
  return true
}
/** The first line of a question as plain words, for lists. */
export function wordsOf(node) {
  const parts=[]
  node.descendants(child=>{
    if (child.type.name==='parts') return false
    if (child.isText) parts.push(child.text)
    else if (['math','mathBlock'].includes(child.type.name)) parts.push(child.attrs.latex ? ` ${plainMath(child.attrs.latex)} ` : '')
    else if (child.type.name==='answerBlank') parts.push(' ___ ')
    else if (child.isBlock) parts.push(' ')
    return true
  })
  return parts.join('').replace(/\s+/g,' ').replace(/ ([.,;:?!])/g,'$1').trim()
}
/** An equation as it would be read in a line of text. */
export function plainMath(latex) {
  const names={times:'×',cdot:'·',div:'÷',pm:'±',le:'≤',ge:'≥',ne:'≠',leq:'≤',geq:'≥',neq:'≠',pi:'π',theta:'θ',alpha:'α',beta:'β',infty:'∞',circ:'°',approx:'≈',to:'→',Delta:'Δ'}
  const alone=part=>/^(\w+|√\w+|√\([^()]*\))$/.test(part.trim()) ? part.trim() : `(${part.trim()})`
  let text=latex.replace(/\\placeholder(\[[^\]]*\])*\{\s*\}/g,'□').replace(/\\[dt]?frac\s*(\d)\s*(\d)/g,'$1/$2').replace(/\\(left|right|,|;|!|displaystyle)(?![a-zA-Z])/g,'')
    .replace(/\^\{\s*([23])\s*\}|\^([23])/g,(_,a,b)=>(a||b)==='2' ? '²' : '³').replace(/\^\{?\\circ\}?/g,'°')
  // From the inside out, because a fraction can have a root or another fraction in it.
  for (let before='';before!==text;) {
    before=text
    text=text.replace(/\\(?:mathrm|text|operatorname|mathbf)\{([^{}]*)\}/g,'$1').replace(/\\sqrt\{([^{}]*)\}/g,(_,a)=>'√'+(/^\w+$/.test(a) ? a : `(${a})`))
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,(_,a,b)=>`${alone(a)}/${alone(b)}`).replace(/([_^])\{([^{}\\]{1,3})\}/g,'$1$2')
  }
  return text.replace(/\\([a-zA-Z]+)\s?/g,(_,name)=>names[name]||name+' ').replace(/[{}\\]/g,'').replace(/ ([²³])/g,'$1').replace(/\s+/g,' ').trim()
}
