// Adding, moving and deleting whole pages. A page is what begins on it, and page breaks keep it a page of its own.
import {Selection} from '@tiptap/pm/state'
import {newId} from '../model/file.js'

/** The blocks of the test that begin on each page. */
function blocksOf(app) {
  const {doc}=app.editor.state,pages=app.pages.snapshot.pages.map(()=>[])
  doc.forEach((node,pos)=>{pages[app.pages.pageOf(pos)-1]?.push({node,pos})})
  // A break at the end of a page is what starts the next one, and nothing more.
  return pages
}
const isBreak=block=>block?.node.type.name==='pageBreak'
function rebuild(app,pages,keep) {
  const {state,view}=app.editor,{pageBreak,question,paragraph}=state.schema.nodes,nodes=[],starts=[]
  let pos=0
  const filled=pages.filter(page=>page.blocks.some(block=>!isBreak(block)))
  filled.forEach((page,index)=>{
    const blocks=page.blocks.filter(block=>!isBreak(block)).map(block=>block.node)
    starts.push(pos)
    for (const node of blocks) {nodes.push(node);pos+=node.nodeSize}
    if (index<filled.length-1 && (page.fixed || filled[index+1].fixed || page.blocks.some(isBreak))) {
      const node=pageBreak.create()
      nodes.push(node)
      pos+=node.nodeSize
    }
  })
  if (!nodes.length) nodes.push(question.create({id:newId()},paragraph.create()))
  const tr=state.tr.replaceWith(0,state.doc.content.size,nodes)
  const at=starts[filled.findIndex(page=>page===keep)]??Math.min(pos,tr.doc.content.size)
  tr.setSelection(Selection.near(tr.doc.resolve(Math.min(at,tr.doc.content.size)),1))
  view.dispatch(tr)
  app.pages.layout()
  app.pages.goTo(app.pages.pageOf(Math.min(at+1,app.editor.state.doc.content.size)))
}
const read=app=>blocksOf(app).map(blocks=>({blocks,fixed:false}))
/** @param {any} app @param {number} from @param {number} to Where it should be, both counted from 1. */
export function movePage(app,from,to) {
  const pages=read(app),[page]=pages.splice(from-1,1)
  if (!page || from===to) return
  page.fixed=true
  pages.splice(to-1,0,page)
  // The name of the test and what is above its first question stay at the top, unless they have a page of their own.
  const began=[page,...pages].find(item=>item.blocks[0]?.pos===0),first=began?.blocks.findIndex(block=>['question','section'].includes(block.node.type.name))
  if (began && began!==pages[0] && first>0) pages[0].blocks.unshift(...began.blocks.splice(0,first))
  rebuild(app,pages,page)
}
export function deletePage(app,number) {
  const pages=read(app),[page]=pages.splice(number-1,1)
  if (!page) return 0
  rebuild(app,pages,pages[Math.min(number-1,pages.length-1)])
  return page.blocks.filter(block=>block.node.type.name==='question').length
}
/** A new page with an empty question on it, after this one. */
export function addPage(app,number) {
  const pages=read(app),{question,paragraph}=app.editor.schema.nodes
  const page={blocks:[{node:question.create({id:newId()},paragraph.create()),pos:0}],fixed:true}
  pages.splice(number,0,page)
  rebuild(app,pages,page)
  app.focus()
}

/** Moves a whole question to the beginning of another page, after its title and instructions if present. */
export function moveQuestionToPage(app,id,number) {
  app.equations.finish()
  const pages=read(app),target=pages[number-1]
  const source=pages.find(page=>page.blocks.some(({node})=>node.type.name==='question' && node.attrs.id===id))
  if (!source || !target || source===target) return
  const index=source.blocks.findIndex(({node})=>node.attrs.id===id)
  const [question]=source.blocks.splice(index,1)
  const first=target.blocks.findIndex(({node})=>node.type.name==='question' || node.type.name==='pageBreak')
  const node=question.node
  const placed=node.attrs.newPage ? {...question,node:node.type.create({...node.attrs,newPage:false},node.content)} : question
  target.blocks.splice(first<0 ? target.blocks.length : first,0,placed)
  target.fixed=true
  rebuild(app,pages,target)
  app.goTo(id)
}
