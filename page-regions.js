// The printed page is one document made from many pieces of a test: title lines, instructions, section names and the
// words of every question. A region is one of those pieces on the page. Writing on the page only ever changes what is
// inside regions, and this file turns what was written back into the piece it came from.

/**
 * @typedef {{kind:'title'|'words'|'section'|'prompt',id:string|null,from:number,to:number,first:number,count:number,child:number}} Region
 * `id` is the question or section. `first` and `count` are blocks of the preface, and `child` a cell of a title row.
 */

const isMarkLine=node=>node.type.name==='paragraph' && node.attrs.qePart==='mark'
const isTitle=block=>block.attrs?.qePart==='title' || block.type==='columns' && block.attrs?.titleRow===true

/** Every region of the page, in reading order. The page has to show this version of the test.
 * @param {any} doc @param {any} data @returns {Region[]} */
export function readRegions(doc,data) {
  /** @type {Region[]} */
  const regions=[]
  let index=0,pos=0
  const take=()=>{
    const node=doc.maybeChild(index++),at=pos
    pos+=node?.nodeSize||0
    return {node,at}
  }
  const inside=(kind,at,node,more={})=>regions.push({kind,id:null,from:at+1,to:at+1+node.content.size,first:0,count:1,child:-1,...more})
  const preface=data.preface||[]
  for (let first=0;first<preface.length;) {
    if (isTitle(preface[first])) {
      const {node,at}=take()
      if (!node) return regions
      if (node.isTextblock) inside('title',at,node,{first})
      else node.forEach((cell,offset,child)=>{if (cell.isTextblock) inside('title',at+1+offset,cell,{first,child})})
      first++
      continue
    }
    const from=pos
    let count=0
    while (first+count<preface.length && !isTitle(preface[first+count])) {
      if (!take().node) return regions
      count++
    }
    regions.push({kind:'words',id:null,from,to:pos,first,count,child:-1})
    first+=count
  }
  const visit=(node,at)=>{
    const id=node.attrs.qeId
    let offset=0,at0=0
    const child=()=>node.maybeChild(offset)
    const skip=()=>{at0+=child().nodeSize;offset++}
    while (child() && isMarkLine(child())) skip()
    const start=at0,model=questions.get(id)
    if (model && !node.attrs.grouped) {
      const size=Math.max(1,model.content.content.length)
      for (let taken=0;taken<size && child();taken++) skip()
      regions.push({kind:'prompt',id,from:at+1+start,to:at+1+at0,first:0,count:size,child:-1})
    }
    for (;child();skip()) if (child().type.name==='subquestionRow') {
      const row=child(),rowAt=at+1+at0
      row.forEach((cell,cellOffset)=>cell.forEach((part,partOffset)=>{
        if (part.type.name==='question') visit(part,rowAt+1+cellOffset+1+partOffset)
      }))
    }
  }
  const questions=new Map()
  const collect=question=>{questions.set(question.id,question);question.children.forEach(collect)}
  for (const section of data.sections) section.questions.forEach(collect)
  for (const section of data.sections) {
    const heading=doc.maybeChild(index)
    if (heading?.type.name==='heading' && heading.attrs.level===2 && heading.attrs.keepWithNext && !heading.attrs.qePart) {
      const {node,at}=take()
      inside('section',at,node,{id:section.id})
    }
    for (let left=section.questions.length;left && doc.maybeChild(index);) {
      const {node,at}=take()
      if (node.type.name!=='question') continue
      visit(node,at)
      left--
    }
  }
  return regions
}
const holds=(region,pos)=>pos>=region.from && pos<=region.to
/** The region around a place on the page. @param {Region[]} regions @param {number} pos */
export const regionAt=(regions,pos)=>regions.find(region=>holds(region,pos))||null
/** The nearest region, going forward first when `direction` is 1. */
export function regionNear(regions,pos,direction=1) {
  const inside=regionAt(regions,pos)
  if (inside) return inside
  const after=regions.find(({from})=>from>pos),before=regions.findLast(({to})=>to<pos)
  return (direction>0 ? after||before : before||after)||null
}

const plain={section:['text'],title:['text','totalMarks','equationInline','tabCharacter','answerBlank']}
const fits=(region,doc,from,to)=>{
  if (to<from || to>doc.content.size) return false
  const $from=doc.resolve(from),$to=doc.resolve(to)
  if (!$from.sameParent($to)) return false
  const allowed=plain[region.kind]
  if (!allowed) return !$from.parent.inlineContent
  let right=$from.parent.isTextblock
  doc.nodesBetween(from,to,(node,pos)=>{if (pos>=from && !allowed.includes(node.type.name)) right=false})
  return right
}
/**
 * The regions a change is about, each with its new place, or null when something outside them would change too.
 * @param {any} before @param {any} after @param {Region[]} regions @param {any} mapping @param {number} near Where the cursor was.
 * @returns {{region:Region,from:number,to:number}[]|null}
 */
export function changedRegions(before,after,regions,mapping,near) {
  const start=before.content.findDiffStart(after.content)
  if (start===null) return []
  const {a:end}=before.content.findDiffEnd(after.content),grown=after.content.size-before.content.size
  // Equal letters on both sides of an edit leave its place open, so more than one region can be right.
  const possible=regions.filter(region=>start>=region.from && end<=region.to && fits(region,after,region.from,region.to+grown))
  const region=possible.find(item=>holds(item,near))||possible[0]
  if (region) return [{region,from:region.from,to:region.to+grown}]
  const moved=regions.map(item=>({region:item,from:mapping.map(item.from,-1),to:mapping.map(item.to,1)}))
  let old=0,now=0
  for (const item of [...moved,null]) {
    const [oldEnd,nowEnd]=item ? [item.region.from,item.from] : [before.content.size,after.content.size]
    if (nowEnd<now || !before.slice(old,oldEnd).eq(after.slice(now,nowEnd)) || item && !fits(item.region,after,item.from,item.to)) return null
    if (item) {old=item.region.to;now=item.to}
  }
  return moved.filter(({region:item,from,to})=>!before.slice(item.from,item.to).eq(after.slice(from,to)))
}

const blank=()=>({type:'paragraph'})
// Marks are printed in the words of a question but belong to its settings. The space before the ones at the end came with them.
function withoutMarks(content) {
  const at=content.findIndex(item=>item.type==='assessmentMark')
  if (at<0) return content
  const rest=content.filter(item=>item.type!=='assessmentMark'),last=rest[at-1]
  if (content[at].attrs.align!=='Inline' || at<rest.length || last?.type!=='text' || !last.text.endsWith(' ')) return rest
  const text=last.text.slice(0,-1)
  return [...rest.slice(0,-1),...(text?[{...last,text}]:[])]
}
const empty=item=>item.type==='text' && !item.text.trim()
function cleanBlock(node) {
  if (node.type==='totalMarks') return {...node,attrs:{...node.attrs,value:null}}
  if (['workingSpace','diagram'].includes(node.type) && node.attrs.qeId) return {...node,attrs:{...node.attrs,qeId:''}}
  if (!node.content) return node
  const content=withoutMarks(node.content).map(cleanBlock),next={...node,content}
  if (!content.length) delete next.content
  if (!['marked-equation','display-equation','mark'].includes(node.attrs?.qePart)) return next
  next.attrs={...node.attrs,qePart:null}
  return next
}
// An equation on a line of its own shares that line with its marks. Words typed beside it get a line of their own.
function splitDisplay(node) {
  if (node.attrs?.qePart!=='display-equation') return [cleanBlock(node)]
  const content=withoutMarks(node.content||[]),at=content.findIndex(item=>item.type==='equationInline' && item.attrs.display)
  if (at<0) return [cleanBlock(node)]
  const line=items=>items.length && !items.every(empty) ? [cleanBlock({type:'paragraph',content:items})] : []
  return [...line(content.slice(0,at)),{type:'equationBlock',attrs:{latex:content[at].attrs.latex}},...line(content.slice(at+1))]
}
/** What a region says, the way the test keeps it: blocks for the words of a question or the preface, and the content of
 * one line for a title or a section name.
 * @param {any} doc @param {string} kind @param {number} from @param {number} to @returns {any[]} */
export function readRegion(doc,kind,from,to) {
  const nodes=[]
  const $from=doc.resolve(from)
  let at=$from.start()
  $from.parent.forEach(node=>{
    const end=at+node.nodeSize
    if (end>from && at<to) nodes.push(node.isText ? node.cut(Math.max(0,from-at),Math.min(node.text.length,to-at)).toJSON() : node.toJSON())
    at=end
  })
  if (kind==='title' || kind==='section') return nodes.map(cleanBlock)
  const blocks=nodes.flatMap(splitDisplay)
  return blocks.length ? blocks : kind==='prompt' ? [blank()] : []
}
/** The preface keeps what its lines are for. A new line among the instructions is one of them.
 * @param {any[]} blocks @param {any[]} old The blocks that were there. */
export function wordsWithParts(blocks,old) {
  const instructions=old.some(block=>block.attrs?.qePart==='instructions')
  const known=new Set(old.filter(block=>block.attrs?.qePart!=='instructions').map(block=>JSON.stringify(block.content||[])))
  const untag=node=>node.content ? {...node,content:node.content.map(item=>{
    const next=untag(item)
    return item.attrs?.qePart==='title' ? {...next,attrs:{...next.attrs,qePart:null}} : next
  })} : node
  return blocks.map(untag).map(block=>{
    if (!['paragraph','heading'].includes(block.type) || block.attrs?.qePart==='instructions') return block
    const mine=instructions && block.type==='paragraph' && !known.has(JSON.stringify(block.content||[]))
    return {...block,attrs:{...block.attrs,qePart:mine?'instructions':null}}
  })
}

// Where one block of a prompt is on the page, and how places in it compare. Marks at the right margin come first in
// their line, and an equation on a line of its own is a paragraph there.
function blocksOnPage(doc,region,prompt) {
  const found=[],$from=doc.resolve(region.from)
  let at=region.from,start=0
  for (let index=$from.index(),block=0;block<prompt.childCount && index<$from.parent.childCount;index++,block++) {
    const node=$from.parent.child(index),own=prompt.child(block)
    found.push({node,at,own,start,marks:node.firstChild?.type.name==='assessmentMark' && !own.isLeaf ? 1 : 0,
      display:own.type.name==='equationBlock' && node.type.name==='paragraph'})
    at+=node.nodeSize
    start+=own.nodeSize
  }
  return found
}
const displayAt=({node,at})=>{
  let inside=at+1
  for (let index=0;index<node.childCount && node.child(index).type.name!=='equationInline';index++) inside+=node.child(index).nodeSize
  return inside
}
/** A place in the words of a question, on the page. @returns {number} */
export function toPage(doc,region,prompt,pos) {
  for (const block of blocksOnPage(doc,region,prompt)) {
    const {at,own,start,marks,display}=block
    if (pos>start+own.nodeSize || pos===start+own.nodeSize && !display && !own.isLeaf) continue
    if (display) return displayAt(block)+(pos>start?1:0)
    const offset=pos-start
    return at+offset+(offset>0 ? marks : 0)
  }
  return region.to
}
/** A place on the page, in the words of its question. @returns {number} */
export function toPrompt(doc,region,prompt,pos) {
  for (const block of blocksOnPage(doc,region,prompt)) {
    const {node,at,own,start,marks,display}=block
    if (pos>=at+node.nodeSize) continue
    if (display) return start+(pos>displayAt(block)?1:0)
    const offset=Math.max(0,pos-at)
    return start+Math.min(own.nodeSize-(own.isLeaf?0:1),offset>marks ? offset-marks : Math.min(offset,1))
  }
  return prompt.content.size
}
const moved=(selection,move)=>Object.fromEntries(Object.entries(selection).map(([key,value])=>[key,typeof value==='number'?move(value):value]))
/** A saved selection moved between the page and the words of its question. */
export const selectionToPage=(selection,doc,region,prompt)=>moved(selection,pos=>toPage(doc,region,prompt,pos))
export const selectionToPrompt=(selection,doc,region,prompt)=>moved(selection,pos=>toPrompt(doc,region,prompt,pos))
