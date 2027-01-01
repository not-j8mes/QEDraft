// Finds what is on the printed page in the test it was made from.

function nodesOf(content,type,found=[]) {
  for (const node of content||[]) {
    if (node.type===type) found.push(node)
    nodesOf(node.content,type,found)
  }
  return found
}
export const blocksOf=(doc,type)=>nodesOf(doc.content,type)
/** The settings of the numbered picture, diagram or working space in a prompt. */
export const blockAt=(doc,type,index)=>nodesOf(doc.content,type)[index]?.attrs||null
/** The same prompt with that one changed. The original is left alone. */
export function changeBlock(doc,type,index,attrs) {
  const next=structuredClone(doc)
  const node=nodesOf(next.content,type)[index]
  if (node) node.attrs={...node.attrs,...attrs}
  return next
}
/** The same prompt without that one. Wherever it stood alone, an empty line takes its place, so there is still
 * somewhere to write. */
export function removeBlock(doc,type,index) {
  const next=structuredClone(doc),gone=nodesOf(next.content,type)[index]
  const visit=parent=>{
    if (!parent.content) return
    if (parent.content.includes(gone)) parent.content=parent.content.length>1 ? parent.content.filter(node=>node!==gone) : [{type:'paragraph'}]
    else parent.content.forEach(visit)
  }
  visit(next)
  return next
}
/**
 * Where a place on the printed page is in the prompt it was made from. The page adds marks to a prompt, and puts an
 * equation that stands alone inside a paragraph. Everything else has the same length on both sides.
 * @param {any} page The document of the printed page.
 * @param {number} pos
 * @param {string} id The question that was pressed.
 * @param {any} prompt The document in the writing panel.
 * @returns {number|null}
 */
export function placeInPrompt(page,pos,id,prompt) {
  const at=page.resolve(pos)
  let depth=at.depth
  while (depth && at.node(depth).attrs.qeId!==id) depth--
  if (!depth || at.node(depth).type.name!=='question') return null
  const question=at.node(depth),index=at.index(depth)
  const added=node=>node.attrs.qePart==='mark'
  let block=0,start=0
  for (let before=0;before<Math.min(index,question.childCount);before++) if (!added(question.child(before))) block++
  if (index>=question.childCount || added(question.child(index)) || block>=prompt.childCount) return null
  for (let before=0;before<block;before++) start+=prompt.child(before).nodeSize
  const from=question.child(index),to=prompt.child(block)
  // Each document has its own schema, so only the names can be compared.
  if (at.depth===depth || from.type.name!==to.type.name) return start
  let offset=pos-at.start(depth+1)
  // Marks at the right margin are the first thing in the line. Marks at the end come after everything that was typed.
  if (from.firstChild?.type.name==='assessmentMark') offset=Math.max(0,offset-1)
  return start+1+Math.min(offset,to.content.size)
}
