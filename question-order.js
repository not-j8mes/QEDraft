import {entries} from './authoring.js'

// Where every question sits and what it is called. Nothing here is kept between changes: build it again
// after one, because an import, undo or move replaces the lists it points to.

// "a)" reads better as "a", but the brackets in "(i)" belong together.
export const shortLabel=label=>/^[^([]*[.)]$/.test(label) ? label.slice(0,-1) : label
export const mainSection='Main section'
// Two sections can share a name, so their order tells them apart.
export function sectionNames(assessment) {
  const names=assessment.sections.map(section=>section.title?.trim()||mainSection)
  const counts=new Map()
  for (const name of names) counts.set(name,(counts.get(name)||0)+1)
  return new Map(assessment.sections.map((section,index)=>[section,
    counts.get(names[index])>1 ? `${names[index]} (section ${index+1})` : names[index]]))
}
// One section without a name is not worth mentioning.
export const hasSections=assessment=>assessment.sections.length>1 || Boolean(assessment.sections[0]?.title?.trim())
/**
 * One row for each question in reading order.
 * `heading` names it within its section, `path` within the test, and `description` is never the same for two.
 */
export function indexQuestions(assessment) {
  const sections=sectionNames(assessment)
  const simple=!hasSections(assessment)
  const byQuestion=new Map(),byId=new Map(),siblings=new Map()
  const rows=entries(assessment).map(entry=>{
    const above=byQuestion.get(entry.parent)
    const name=shortLabel(entry.label)
    const local=above ? `${above.local} part ${name}` : 'Question '+name
    const sectionName=sections.get(entry.section)
    const index=siblings.get(entry.items)||0
    siblings.set(entry.items,index+1)
    /** @type {any} */
    const row={...entry,id:entry.question.id,index,above:above||null,local,sectionName,
      heading:above ? `${above.heading}, part ${name}` : 'Question '+name,
      path:simple ? local : `${sectionName}, ${local}`}
    row.root=above?above.root:row
    byQuestion.set(entry.question,row)
    byId.set(row.id,row)
    return row
  })
  const uses=new Map()
  for (const {path} of rows) uses.set(path,(uses.get(path)||0)+1)
  for (const row of rows) {
    const position=item=>(item.above?position(item.above)+', ':'')+`${item.index+1} of ${item.items.length}`
    row.description=uses.get(row.path)>1 ? `${row.path}, item ${position(row)}` : row.path
  }
  return {rows,sections,byId,byQuestion}
}

const depth=question=>1+Math.max(0,...question.children.map(depth))
const holds=(question,id)=>question.children.some(child=>child.id===id || holds(child,id))
/**
 * Checks a move without making it. A null parent means the main questions of a section, and no anchor means the end.
 * @param {any} assessment
 * @param {{id:string,sectionId?:string|null,parentId?:string|null,anchorId?:string|null,side?:'before'|'after'}} move
 * @returns {{reason:string}|{reason:'',changed:boolean,levelChanged:boolean,source:any,destination:any[],index:number}}
 */
export function planMove(assessment,{id,sectionId=null,parentId=null,anchorId=null,side='before'}) {
  const positions=entries(assessment)
  const find=wanted=>positions.find(item=>item.question.id===wanted)
  const source=find(id)
  if (!source) return {reason:'missing'}
  if (anchorId===id) return {reason:'self'}
  const parent=parentId ? find(parentId) : null
  if (parentId && !parent) return {reason:'missing'}
  if (parentId===id || holds(source.question,parentId)) return {reason:'cycle'}
  const section=sectionId ? assessment.sections.find(item=>item.id===sectionId) : parent?.section
  if (!section) return {reason:'missing'}
  if (parent && parent.section!==section) return {reason:'section'}
  const level=(parent?.level||0)+1
  if (level-1+depth(source.question)>3) return {reason:'depth'}
  const destination=parent ? parent.question.children : section.questions
  const others=destination.filter(question=>question.id!==id)
  const anchor=anchorId ? others.findIndex(question=>question.id===anchorId) : others.length
  if (anchor<0) return {reason:'anchor'}
  const index=anchorId && side==='after' ? anchor+1 : anchor
  return {reason:'',changed:destination!==source.items || destination[index]?.id!==id,
    levelChanged:level!==source.level,source,destination,index}
}
// Moves a question with everything in it. It returns the same answer as planMove, and a refused move changes nothing.
export function moveInAssessment(assessment,move) {
  const plan=planMove(assessment,move)
  if (plan.reason || !('changed' in plan) || !plan.changed) return plan
  plan.source.items.splice(plan.source.items.indexOf(plan.source.question),1)
  plan.destination.splice(plan.index,0,plan.source.question)
  return plan
}
// The same test with its own lists, so an arrangement can be tried without touching the real one.
export function outlineCopy(assessment) {
  const shell=question=>({...question,children:question.children.map(shell)})
  return {...assessment,sections:assessment.sections.map(section=>({...section,questions:section.questions.map(shell)}))}
}
// What a question would be called after a move.
export function pathAfter(assessment,move) {
  const copy=outlineCopy(assessment)
  return moveInAssessment(copy,move).reason ? '' : indexQuestions(copy).byId.get(move.id).path
}

// Main questions are counted together until a section restarts. The parts of each question are counted apart.
function duplicateLabels(assessment,positions=entries(assessment)) {
  const scopes=new Map()
  let run=0
  for (const section of assessment.sections) if (section.restartNumbering) scopes.set(section,++run)
    else scopes.set(section,run)
  const seen=new Set(),repeated=[]
  for (const {question,parent,section,label} of positions) {
    const key=JSON.stringify([parent?.id??scopes.get(section),label])
    if (label && seen.has(key)) repeated.push({question,label})
    seen.add(key)
  }
  return repeated
}
/**
 * Labels that appear twice where a student would expect different ones. `canContinue` is true only when
 * clearing the start number of that one question is enough to put it right.
 * @returns {{question:any,label:string,canContinue:boolean}[]}
 */
export function numberIssues(assessment,positions=entries(assessment)) {
  const repeated=duplicateLabels(assessment,positions)
  return repeated.map(({question,label})=>{
    let canContinue=false
    if (question.start) {
      const copy=outlineCopy(assessment)
      entries(copy).find(item=>item.question.id===question.id).question.start=0
      const left=duplicateLabels(copy)
      canContinue=left.length<repeated.length && !left.some(item=>item.question.id===question.id)
    }
    return {question,label,canContinue}
  })
}
