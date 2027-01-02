// What the keys do between questions, the hints in empty places, and what comes in with a paste.
import {Extension} from '@tiptap/core'
import {DOMSerializer} from '@tiptap/pm/model'
import {NodeSelection,Plugin,PluginKey,Selection} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {newId} from '../model/file.js'
import {safeImage} from '../model/schema.js'
import {isMath} from '../math/equations.js'
import {addQuestion,current,hasParts,indent,isBlank,outdent,remove,selectedNode,selectQuestion} from './structure.js'

const key=new PluginKey('writing')
/** Before print, nothing looks as if it is being worked on. */
export const setQuiet=(editor,quiet)=>editor.view.dispatch(editor.state.tr.setMeta(key,{quiet}).setMeta('addToHistory',false))
const hintOf=(node,parent,index,own)=>{
  const type=node.type.name,holder=parent.type.name
  if (type==='section') return 'Name of this section'
  if (type==='heading') return node.attrs.level===1 ? 'Title of the test' : 'Heading'
  if (holder==='question' && !index) {
    if (parent.childCount===1 || parent.content.content.slice(1).every(child=>child.type.name==='answerSpace')) return own>1 ? 'Type this part' : 'Type the question'
    if (hasParts(parent) && parent.childCount===2) return 'Words before the parts, if there are any'
  }
  return ''
}
function decorate(state,quiet) {
  const shown=[],place=quiet ? null : current(state)
  if (place) shown.push(Decoration.node(place.pos,place.pos+place.node.nodeSize,{class:'working'}))
  if (!quiet) state.doc.descendants((node,pos,parent,index)=>{
    if (!node.isTextblock) return true
    if (node.content.size) return false
    let level=0
    for (let at=state.doc.resolve(pos),depth=at.depth;depth>0;depth--) if (at.node(depth).type.name==='question') level++
    const hint=hintOf(node,parent,index,level)
    if (hint) shown.push(Decoration.node(pos,pos+node.nodeSize,{'data-hint':hint}))
    return false
  })
  return DecorationSet.create(state.doc,shown)
}
/** Every question keeps a name of its own, also after a paste. */
function freshIds(tr) {
  const seen=new Set()
  tr.doc.descendants((node,pos)=>{
    if (!['question','section'].includes(node.type.name)) return !node.isTextblock
    if (!node.attrs.id || seen.has(node.attrs.id)) tr.setNodeAttribute(pos,'id',newId())
    else seen.add(node.attrs.id)
    return true
  })
}
const unnamed='Untitled test'
const titleOf=doc=>{
  for (const node of doc.content.content) {
    if (node.type.name==='question') break
    if (node.type.name==='heading' && node.attrs.level===1) return node.textContent.trim().slice(0,200)
  }
  return ''
}
/** The name of the test is its title on the page, until it gets a name of its own. */
function followTitle(tr,before) {
  const was=titleOf(before.doc),now=titleOf(tr.doc),{title}=before.doc.attrs
  if (was!==now && tr.doc.attrs.title===title && [unnamed,was].includes(title) && (now||unnamed)!==title) tr.setDocAttribute('title',now||unnamed)
}
// What is copied here says so, and is pasted again exactly as it was.
const ours='data-qedraft'
class Copied extends DOMSerializer {
  serializeFragment(fragment,options,target) {
    const made=super.serializeFragment(fragment,options,target)
    if (!target) /** @type {any} */(made).firstElementChild?.setAttribute(ours,'')
    return made
  }
}
// What is pasted from a website or another program keeps its bold, lists and tables, and takes the look of the test.
const kept=['font-weight','font-style','text-decoration','text-decoration-line','text-align','vertical-align']
function tidyHTML(html,dropped) {
  if (html.includes(ours)) return html
  const page=new DOMParser().parseFromString(html,'text/html')
  for (const dom of page.querySelectorAll('[style]')) {
    const {style}=/** @type {HTMLElement} */(dom)
    for (const name of [...style]) if (!kept.includes(name)) style.removeProperty(name)
  }
  for (const dom of page.querySelectorAll('mark,font,style,script,meta,link')) if (dom.matches('mark,font')) dom.replaceWith(...dom.childNodes);else dom.remove()
  const away=[...page.querySelectorAll('img')].filter(image=>!safeImage(image.getAttribute('src')))
  for (const image of away) image.remove()
  if (away.length) dropped(away.length)
  return page.body.innerHTML
}
/** The question whose first line the cursor is at the start of. */
function atStart(state) {
  const {$from,empty}=state.selection,place=current(state)
  return place && empty && $from.depth && !$from.parentOffset && $from.before()===place.pos+1 ? place : null
}
const inside=(state,...names)=>{
  const {$from}=state.selection
  for (let depth=$from.depth;depth>0;depth--) if (names.includes($from.node(depth).type.name)) return true
  return false
}

export const Writing=Extension.create({
  name:'writing',
  // Before the keys of the lists and the tables.
  priority:1000,
  addOptions:()=>({addPicture:(_file,_pos)=>{},droppedPictures:_count=>{},openMath:(_pos,_options)=>{},pageBreak:()=>true,editMarks:_id=>{},pasted:_event=>{}}),
  addKeyboardShortcuts() {
    const editor=/** @type {any} */(this.editor)
    const go=(pos,bias)=>{
      editor.view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(pos),bias)).scrollIntoView())
      return true
    }
    return {
      Enter:()=>{
        const {state}=editor,{selection}=state,node=selectedNode(state)
        if (isMath(node)) {this.options.openMath(selection.from,{});return true}
        if (node?.type.name==='question') return go(selection.from+2,1)
        if (!selection.empty) return false
        const {$from}=selection,line=$from.parent
        if (line.type.name==='section') {
          const after=$from.after(),next=state.doc.nodeAt(after)
          if (next?.type.name==='question') return go(after+1,1)
          const {tr,schema}=state
          tr.insert(after,schema.nodes.question.create({id:newId()},schema.nodes.paragraph.create()))
          editor.view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(after+1),1)).scrollIntoView())
          return true
        }
        const place=current(state)
        if (!place || $from.depth<1 || $from.node($from.depth-1)!==place.node || !line.isTextblock || line.content.size) return false
        const {id}=place.node.attrs
        // A second Enter on an empty line goes on to the next question, or out of the parts when this one is empty.
        if (isBlank(place.node)) {
          if (place.level>1) outdent(editor,id)
          return true
        }
        const index=$from.index($from.depth-1),last=place.node.childCount-(hasParts(place.node)?2:1)
        if (index!==last || !index) return false
        editor.view.dispatch(state.tr.delete($from.before(),$from.after()))
        if (hasParts(place.node)) return go($from.before()+2,1)
        addQuestion(editor,{after:id})
        return true
      },
      'Mod-Enter':()=>this.options.pageBreak(),
      Tab:()=>{
        const {state}=editor
        if (inside(state,'table')) return false
        if (inside(state,'listItem') && editor.commands.sinkListItem('listItem')) return true
        const place=atStart(state)
        if (place) {indent(editor,place.node.attrs.id);return true}
        if (!state.selection.$from.parent.isTextblock || selectedNode(state)) return false
        return editor.commands.insertContent('\t')
      },
      'Shift-Tab':()=>{
        const {state}=editor
        if (inside(state,'table')) return false
        if (inside(state,'listItem') && editor.commands.liftListItem('listItem')) return true
        const place=current(state)
        if (place && place.level>1) outdent(editor,place.node.attrs.id)
        return true
      },
      Backspace:()=>{
        const {state}=editor,node=selectedNode(state)
        if (node?.type.name==='question') return remove(editor,node.attrs.id)
        const place=atStart(state)
        if (place) {
          if (isBlank(place.node)) return remove(editor,place.node.attrs.id)
          // Words stay in their question. The cursor goes to the end of the one before.
          return place.pos>0 ? go(place.pos,-1) : true
        }
        const {$from,empty}=state.selection
        if (!empty || $from.parentOffset || $from.depth!==1) return false
        const before=state.doc.resolve($from.before()).nodeBefore
        if (!['question','section','row','table'].includes(before?.type.name)) return false
        if (!$from.parent.content.size && $from.parent.type.name==='paragraph') editor.view.dispatch(state.tr.delete($from.before(),$from.after()))
        return go($from.before(),-1)
      },
      Delete:()=>{
        const {state}=editor,node=selectedNode(state)
        if (node?.type.name==='question') return remove(editor,node.attrs.id)
        const {$from,empty}=state.selection
        if (!empty || $from.parentOffset<$from.parent.content.size || $from.depth<1) return false
        const next=state.doc.resolve($from.after()).nodeAfter
        // At the end of its words, Delete does not reach into the next question.
        if (next) return ['question','parts','section','row','table'].includes(next.type.name)
        return Boolean(current(state))
      },
      Escape:()=>{
        const place=current(editor.state)
        return place && !selectedNode(editor.state) ? selectQuestion(editor,place.node.attrs.id) : false
      },
    }
  },
  addProseMirrorPlugins() {
    const {options}=this
    return [new Plugin({key,
      state:{init:()=>({quiet:false}),apply:(tr,old)=>tr.getMeta(key)||old},
      appendTransaction(transactions,before,state) {
        if (!transactions.some(tr=>tr.docChanged)) return null
        const {tr}=state
        freshIds(tr)
        followTitle(tr,before)
        return tr.docChanged ? tr : null
      },
      props:{
        decorations:state=>decorate(state,key.getState(state).quiet),
        clipboardSerializer:new Copied(DOMSerializer.nodesFromSchema(this.editor.schema),DOMSerializer.marksFromSchema(this.editor.schema)),
        transformPastedHTML:html=>tidyHTML(html,options.droppedPictures),
        handlePaste(_,event) {
          // Before the lists, which take words with numbers for themselves.
          options.pasted(event)
          const files=[...event.clipboardData?.files||[]].filter(file=>file.type.startsWith('image/'))
          // Word puts a picture of the words beside the words themselves.
          if (!files.length || event.clipboardData?.getData('text/plain').trim()) return false
          for (const file of files) options.addPicture(file,null)
          return true
        },
        handleDrop(view,event) {
          const files=[...event.dataTransfer?.files||[]].filter(file=>file.type.startsWith('image/'))
          if (!files.length) return false
          event.preventDefault()
          const at=view.posAtCoords({left:event.clientX,top:event.clientY})
          for (const file of files) options.addPicture(file,at?.pos??null)
          return true
        },
        handleClickOn(_,__,node,pos,event,direct) {
          if (!direct || !isMath(node) || event.shiftKey || event.metaKey || event.ctrlKey) return false
          options.openMath(pos,{point:{x:event.clientX,y:event.clientY}})
          return true
        },
        // A press on a number selects its question, and a press on marks changes them.
        handleDOMEvents:{
          mousedown(view,event) {
            const label=/** @type {HTMLElement} */(event.target).closest?.('.question-label,.mark')
            if (!label || event.button) return false
            event.preventDefault()
            if (label.matches('.mark')) {options.editMarks(/** @type {any} */(label.closest('.question')).dataset.id);return true}
            view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc,view.posAtDOM(label.parentElement,0)-1)))
            view.focus()
            return true
          },
        },
      },
    })]
  },
})
