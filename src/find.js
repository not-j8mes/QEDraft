// Finding words in the test and replacing them, where they are on the page.
import {Extension} from '@tiptap/core'
import {Plugin,PluginKey,TextSelection} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'

const key=new PluginKey('found')
const none={query:'',at:0,matches:[],shown:DecorationSet.empty}
/** Every place in the test with these words. Capitals make no difference. @returns {{from:number,to:number}[]} */
export function findMatches(doc,query) {
  const found=[]
  if (!query) return found
  const expression=new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,String.raw`\$&`),'giu')
  doc.descendants((node,pos)=>{
    if (!node.isTextblock) return true
    // Equations and other things in a sentence hold one place each, so positions stay right around them.
    const words=node.textBetween(0,node.content.size,'','\uFFFC')
    for (const match of words.matchAll(expression)) found.push({from:pos+1+match.index,to:pos+1+match.index+match[0].length})
    return false
  })
  return found
}
function look(doc,query,at) {
  const matches=findMatches(doc,query),now=matches.length ? (at+matches.length)%matches.length : 0
  return {query,at:now,matches,shown:DecorationSet.create(doc,matches.map(({from,to},index)=>Decoration.inline(from,to,{class:index===now?'found now':'found'})))}
}
export const Found=Extension.create({
  name:'found',
  addProseMirrorPlugins:()=>[new Plugin({key,
    state:{init:()=>none,apply(tr,old) {
      const next=tr.getMeta(key)
      if (next) return next.query ? look(tr.doc,next.query,next.at) : none
      return tr.docChanged && old.query ? look(tr.doc,old.query,old.at) : old
    }},
    props:{decorations:state=>key.getState(state).shown},
  })],
})
export const foundIn=state=>key.getState(state)
/** Looks for words. `at` says which of them is the one to go to. */
export const lookFor=(editor,query,at=0)=>{editor.view.dispatch(editor.state.tr.setMeta(key,{query,at}).setMeta('addToHistory',false))}
/** The first match after the cursor. */
export function nearest(editor,query) {
  const {from}=editor.state.selection,index=findMatches(editor.state.doc,query).findIndex(match=>match.from>=from)
  return Math.max(0,index)
}
export function replaceOne(editor,words) {
  const {matches,at,query}=foundIn(editor.state),match=matches[at]
  if (!match) return false
  const {tr,schema,doc}=editor.state
  if (words) tr.replaceWith(match.from,match.to,schema.text(words,doc.resolve(match.from).marksAcross(doc.resolve(match.to))||[]))
  else tr.delete(match.from,match.to)
  editor.view.dispatch(tr.setMeta(key,{query,at}))
  return true
}
/** Replaces all of them in one step. @returns {number} How many. */
export function replaceAll(editor,words) {
  const {matches,query}=foundIn(editor.state),{tr,schema,doc}=editor.state
  for (const {from,to} of [...matches].reverse()) {
    if (words) tr.replaceWith(from,to,schema.text(words,doc.resolve(from).marksAcross(doc.resolve(to))||[]))
    else tr.delete(from,to)
  }
  if (matches.length) editor.view.dispatch(tr.setMeta(key,{query,at:0}))
  return matches.length
}
export function goToMatch(editor) {
  const {matches,at}=foundIn(editor.state),match=matches[at]
  if (match) editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc,match.from,match.to)).setMeta('addToHistory',false))
  return match
}
