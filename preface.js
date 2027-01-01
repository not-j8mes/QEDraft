// The words above the first question: the title block and the instructions. The blocks in `preface` are what
// prints, so they decide. `titleFields` and `titleDesign` hold older copies, which follow them.

/** @typedef {{type:string,attrs?:any,content?:any[],text?:string,marks?:any[]}} Block */

const isInstruction=block=>block.attrs?.qePart==='instructions'
const copy=value=>structuredClone(value)
/** @param {any} block @returns {string} */
const textOf=block=>block.type==='text' ? block.text||'' : block.type==='hardBreak' ? '\n' : block.type==='tabCharacter' ? '\t'
  : (block.content||[]).map(textOf).join('')
export const instructionLine=(text,like)=>({type:'paragraph',attrs:{...like?.attrs,qePart:'instructions'},
  ...(text?{content:[{type:'text',text,...(like?.content?.[0]?.marks?{marks:like.content[0].marks}:{})}]}:{})})
// Text with one look throughout can change its words and keep that look. Anything else would lose something.
const oneRun=block=>block.type==='paragraph' && (block.content||[]).length<=1 && (block.content||[]).every(item=>item.type==='text')
const plainMarks=block=>!(block.content||[]).some(item=>item.marks?.length)
const plainAttrs=block=>Object.entries(block.attrs||{}).every(([key,value])=>key==='qePart' || !value || key==='textAlign'&&value==='left')

/** The instructions as they print now. Old tests can have them only as a line of text.
 * @returns {{blocks:Block[],text:string}} */
export function readInstructions(assessment) {
  const blocks=(assessment.preface||[]).filter(isInstruction)
  return {blocks,text:blocks.length ? blocks.map(textOf).join('\n') : String(assessment.titleFields?.instructions||'')}
}
// The older copies of the instructions. A title design keeps its own, and would otherwise print the old words again.
function syncCopies(assessment,before,after,text) {
  if (assessment.titleFields?.instructions!==undefined) assessment.titleFields.instructions=text
  const kept=assessment.titleDesign?.legacyBlocks
  if (!kept) return
  const old=new Set(before.map(block=>JSON.stringify(block.content||[])))
  const stale=block=>isInstruction(block) || !block.attrs?.qePart && block.content?.length && old.has(JSON.stringify(block.content))
  const at=kept.findIndex(stale)
  const rest=kept.filter(block=>!stale(block))
  rest.splice(at<0?rest.length:kept.slice(0,at).filter(block=>!stale(block)).length,0,...copy(after))
  assessment.titleDesign.legacyBlocks=rest
}
/** The instructions were changed in the preface itself. @param {any} assessment @param {Block[]} before The blocks that were there. */
export function syncInstructions(assessment,before) {
  const {blocks}=readInstructions(assessment)
  syncCopies(assessment,before.filter(isInstruction),blocks,blocks.map(textOf).join('\n'))
}
/** Puts replaced instruction blocks in place, in order, with every older copy.
 * @param {Block[]} next As many blocks as there are now. */
export function replaceInstructionBlocks(assessment,next) {
  const {blocks}=readInstructions(assessment)
  const queue=[...next]
  assessment.preface=assessment.preface.map(block=>isInstruction(block)?queue.shift():block)
  syncCopies(assessment,blocks,next,readInstructions(assessment).text)
}
/** Changes the instructions to this text. Lines that stay the same keep their blocks, with any formatting and equations.
 * Nothing changes when that would drop formatting from another line, unless `flatten` accepts it.
 * @param {any} assessment @param {string} value @param {{flatten?:boolean}} options
 * @returns {{changed:boolean,flattens:boolean}} */
export function writeInstructions(assessment,value,{flatten=false}={}) {
  const {blocks,text}=readInstructions(assessment)
  if (value===text && (blocks.length || !value)) return {changed:false,flattens:false}
  const lines=value.trim() ? value.trim().split('\n') : []
  // An equation has no words here, so the space beside one at the end of a line does not count as a change.
  const same=(block,line)=>block && line!==undefined && textOf(block).trimEnd()===line.trimEnd()
  let start=0,end=0
  while (same(blocks[start],lines[start])) start++
  while (end<Math.min(blocks.length,lines.length)-start && same(blocks.at(-1-end),lines.at(-1-end))) end++
  const old=blocks.slice(start,blocks.length-end),written=lines.slice(start,lines.length-end)
  const paired=old.length===written.length
  // Removing a line whole is plain to see. Rewriting one is where formatting would quietly go.
  const flattens=written.length>0 && old.some(block=>paired ? !oneRun(block) : !oneRun(block)||!plainMarks(block)||!plainAttrs(block))
  if (flattens && !flatten) return {changed:false,flattens:true}
  const fresh=written.map((line,index)=>instructionLine(line,paired&&oneRun(old[index])?old[index]:null))
  const next=[...blocks.slice(0,start),...fresh,...blocks.slice(blocks.length-end)]
  // The new lines go where the old ones were, or beside the lines that stayed.
  const removed=new Set(old)
  const preface=assessment.preface||[]
  const anchor=old[0]||blocks[start]
  const at=anchor ? preface.indexOf(anchor) : blocks.length ? preface.lastIndexOf(blocks.at(-1))+1 : preface.length
  assessment.preface=[...preface.slice(0,at),...fresh,...preface.slice(at).filter(block=>!removed.has(block))]
  assessment.titleFields ||= {}
  assessment.titleFields.instructions=value
  syncCopies(assessment,blocks,next,value)
  return {changed:true,flattens}
}

// Blocks a title design draws are marked. Paired ones sit in a row of their own.
const isTitleBlock=block=>block.attrs?.qePart==='title' || block.type==='columns' && block.attrs?.titleRow===true
/** Lines on the cover that the design did not make and does not know, in order. */
export const extraBlocks=preface=>(preface||[]).filter(block=>!isInstruction(block) && !isTitleBlock(block))
/** Whether a design still describes this cover. A backup keeps the design but not the hand-made cover it came with,
 * and drawing the title from it would then replace or repeat lines the teacher wrote. */
export function designFits(design,preface) {
  if (!design || design.legacyPreface) return Boolean(design)
  const item=design.items.find(({key})=>key==='assessmentTitle')
  const title=item?.enabled ? String(item.value||'').trim() : ''
  if (!title) return true
  const drawn=(preface||[]).some(block=>block.type==='heading' && block.attrs?.qePart==='title' && textOf(block).includes(title))
  return drawn || !extraBlocks(preface).length
}
/** Forgets a design that no longer describes the cover. */
export function dropStaleDesign(assessment) {
  if (!assessment.titleDesign || designFits(assessment.titleDesign,assessment.preface)) return false
  delete assessment.titleDesign
  return true
}

/** What the title block and the instructions say, for showing before one replaces the other. */
export function describeCover(preface) {
  // The total is worked out when it prints, so it is shown as a gap.
  const shown=block=>block.type==='totalMarks' ? '…' : block.content ? block.content.map(shown).join('') : textOf(block)
  const words=blocks=>blocks.map(block=>shown(block).replace(/\s+/g,' ').trim()).filter(Boolean)
  return {title:words(preface.filter(block=>!isInstruction(block))).join(' · '),
    instructions:words(preface.filter(isInstruction)).join(' ')}
}
/** The cover a saved heading would leave. One saved without instructions leaves the current ones alone. */
export function headingPreview(assessment,template) {
  const {blocks}=readInstructions(assessment)
  return template.content.some(isInstruction) ? copy(template.content) : [...copy(template.content),...copy(blocks)]
}
/** Uses a saved heading in place of the one on this test, with every setting that describes it.
 * @param {any} assessment @param {{content:Block[],design?:any}} template */
export function applyHeadingTemplate(assessment,template) {
  const kept=readInstructions(assessment).text
  assessment.preface=headingPreview(assessment,template)
  const {blocks,text}=readInstructions(assessment)
  const design=template.design && !template.design.legacyPreface && designFits(template.design,template.content) ? copy(template.design) : null
  if (design) {
    delete design.legacyBlocks
    assessment.titleDesign=design
  } else delete assessment.titleDesign
  const heading=assessment.preface.find(block=>block.type==='heading' && !isInstruction(block))
  assessment.titleFields={
    ...(design ? Object.fromEntries(design.items.map(item=>[item.key,item.enabled?item.value:''])) : {assessmentTitle:heading?textOf(heading).trim():''}),
    instructions:blocks.length?text:kept,
  }
}

/** A name nothing else has: the same one with a number after it. */
export function copyName(title,names) {
  let copyOf=title
  for (let number=2;names.includes(copyOf);number++) copyOf=`${title} ${number}`
  return copyOf
}
