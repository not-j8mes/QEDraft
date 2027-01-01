import { Extension } from '@tiptap/core'
import { Fragment } from '@tiptap/pm/model'
import { Plugin, TextSelection } from '@tiptap/pm/state'
import { canSplit } from '@tiptap/pm/transform'

export const ListContinuations=Extension.create({
  name:'listContinuations',
  addGlobalAttributes() {
    return [{types:['orderedList'],attributes:{
      qeContinue:{
        default:false,
        parseHTML:element=>element.hasAttribute('data-qe-continue'),
        renderHTML:attrs=>attrs.qeContinue ? {'data-qe-continue':''} : {},
      },
    }}]
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction(transactions,oldState,state) {
        if (!transactions.some(tr=>tr.docChanged)) return null
        const tr=state.tr
        function visit(parent,start) {
          const ends=new Map()
          parent.forEach((node,offset)=>{
            const pos=start+offset
            if (node.type.name==='orderedList') {
              const style=node.attrs.type || '1'
              const number=node.attrs.qeContinue ? ends.get(style) ?? 1 : node.attrs.start
              if (number!==node.attrs.start) tr.setNodeMarkup(pos,undefined,{...node.attrs,start:number})
              ends.set(style,number+node.childCount)
            }
            if (!node.isLeaf) visit(node,pos+1)
          })
        }
        visit(state.doc,0)
        return tr.docChanged ? tr : null
      },
    })]
  },
})

export function numberingTarget($pos) {
  for (let depth=$pos.depth;depth>0;depth--) {
    const node=$pos.node(depth)
    // On the printed page the questions of the test are around the words. Their numbers belong to the test.
    if (node.type.name==='question' && node.attrs.qeId) return null
    if (node.type.name==='question')
      return {node,pos:$pos.before(depth),depth}
    if (node.type.name==='orderedList')
      return {node,pos:$pos.before(depth),depth,index:$pos.index(depth)}
  }
  return null
}
function parts(node,index) {
  const children=[]
  node.forEach(child=>children.push(child))
  return [children.slice(0,index),children.slice(index)]
}
function listWith(node,children,attrs=node.attrs) {
  return node.type.create(attrs,Fragment.fromArray(children))
}
export function setNumbering(editor,target,start,format) {
  const {node,pos,index}=target
  const tr=editor.state.tr
  if (node.type.name==='question') {
    tr.setNodeMarkup(pos,undefined,{...node.attrs,start,...(format===undefined?{}:{format})})
  } else {
    const attrs={...node.attrs,start:start||1,qeContinue:start===0}
    if (index>0 && index<node.childCount) {
      const [before,after]=parts(node,index)
      const left=listWith(node,before)
      const right=listWith(node,after,attrs)
      tr.replaceWith(pos,pos+node.nodeSize,[left,right])
      tr.setSelection(TextSelection.near(tr.doc.resolve(pos+left.nodeSize+2)))
    } else {
      tr.setNodeMarkup(pos,undefined,attrs)
    }
  }
  editor.view.dispatch(tr.scrollIntoView())
  return true
}
export function enterNumberedParagraph(editor) {
  const {selection}=editor.state
  if (!(selection instanceof TextSelection) || !selection.$from.sameParent(selection.$to)) return false
  const {$from}=selection
  const target=numberingTarget($from)
  if (!target || $from.parent.type.name!=='paragraph') return false
  const {node,pos,depth,index}=target
  const tr=editor.state.tr
  if (node.type.name==='orderedList') {
    const item=$from.node(depth+1)
    if (!selection.empty || $from.depth!==depth+2 || $from.parent.content.size || item.childCount!==1) return false
    const [before,after]=parts(node,index)
    after.shift()
    const left=before.length ? listWith(node,before) : null
    const right=after.length ? listWith(node,after,left ? {...node.attrs,qeContinue:true} : node.attrs) : null
    const replacement=Fragment.fromArray([left,$from.parent,right].filter(Boolean))
    const parent=$from.node(depth-1)
    const listIndex=$from.index(depth-1)
    if (!parent.canReplace(listIndex,listIndex+1,replacement)) return false
    tr.replaceWith(pos,pos+node.nodeSize,replacement)
    tr.setSelection(TextSelection.create(tr.doc,pos+(left?.nodeSize||0)+1))
  } else {
    if ($from.depth!==depth+1) return false
    if (selection.empty && !$from.parent.content.size) {
      const [before,after]=parts(node,$from.index(depth))
      after.shift()
      const left=before.length ? node.copy(Fragment.fromArray(before)) : null
      const right=after.length ? node.type.create(left ? {...node.attrs,start:0} : node.attrs,Fragment.fromArray(after)) : null
      const replacement=Fragment.fromArray([left,$from.parent,right].filter(Boolean))
      const parent=$from.node(depth-1)
      const questionIndex=$from.index(depth-1)
      if (!parent.canReplace(questionIndex,questionIndex+1,replacement)) return false
      tr.replaceWith(pos,pos+node.nodeSize,replacement)
      tr.setSelection(TextSelection.create(tr.doc,pos+(left?.nodeSize||0)+1))
    } else {
      const marks=editor.state.storedMarks || $from.marks()
      tr.deleteSelection()
      const split=tr.selection.from
      const continuation=[{type:node.type,attrs:{...node.attrs,start:0}},{type:$from.parent.type,attrs:$from.parent.attrs}]
      if (!canSplit(tr.doc,split,2,continuation)) return false
      tr.split(split,2,continuation)
      tr.ensureMarks(marks)
    }
  }
  editor.view.dispatch(tr.scrollIntoView())
  return true
}

export function breakAfterNumberedParagraph(editor) {
  const {selection}=editor.state
  if (!(selection instanceof TextSelection) || !selection.empty) return false
  const {$from}=selection
  const target=numberingTarget($from)
  if (!target || $from.parentOffset!==$from.parent.content.size) return false
  const {node,pos,depth,index}=target
  let left=node,right=null
  if (node.type.name==='orderedList') {
    if ($from.depth!==depth+2 || $from.index(depth+1)!==$from.node(depth+1).childCount-1) return false
    const [before,after]=parts(node,index+1)
    left=listWith(node,before)
    if (after.length) right=listWith(node,after,{...node.attrs,qeContinue:true})
  } else if ($from.depth!==depth+1 || $from.index(depth)!==node.childCount-1) return false
  const {pageBreak,paragraph}=editor.schema.nodes
  const page=pageBreak.create()
  const replacement=Fragment.fromArray([left,page,paragraph.create(),right].filter(Boolean))
  const parent=$from.node(depth-1)
  const childIndex=$from.index(depth-1)
  if (!parent.canReplace(childIndex,childIndex+1,replacement)) return false
  const tr=editor.state.tr.replaceWith(pos,pos+node.nodeSize,replacement)
  tr.setSelection(TextSelection.create(tr.doc,pos+left.nodeSize+page.nodeSize+1))
  editor.view.dispatch(tr.scrollIntoView())
  editor.view.focus()
  return true
}
