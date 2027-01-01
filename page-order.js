// What is on each printed page, and how whole pages are added, moved and taken away. A page is not kept anywhere: it is
// what the main questions fill. So a page is changed by moving its questions, and by saying which ones start a new page.
import {formatMarks,freshQuestion,questionMarks} from './authoring.js'
import {indexQuestions} from './question-order.js'

const plural=(count,word)=>`${formatMarks(count)} ${word}${count===1?'':'s'}`

/**
 * One entry for each page: its main questions in short, and the marks of everything that begins on it.
 * @param {any} assessment @param {{page:number,questions:string[],continues:string[]}[]} pages
 * @returns {{page:number,names:string[],label:string,marks:number}[]}
 */
export function describePages(assessment,pages) {
  const {byId}=indexQuestions(assessment)
  return pages.map(({page,questions,continues})=>{
    const rows=questions.map(id=>byId.get(id)).filter(Boolean),carried=new Set(continues)
    const roots=rows.filter(row=>row.level===1)
    let marks=0
    const add=row=>{
      // Marks given to a whole question count where it begins. Otherwise each part brings its own.
      const {total,calculated}=questionMarks(row.question),begins=!carried.has(row.id)
      if (!row.question.children.length || total!==calculated) {if (begins) marks+=total}
      else row.question.children.forEach(child=>{if (questions.includes(child.id)) add(byId.get(child.id))})
    }
    roots.forEach(add)
    const names=roots.map(row=>row.local.replace('Question ','')+(carried.has(row.id)?' (continued)':''))
    const label=!names.length ? 'No questions' : names.length===1 ? 'Question '+names[0]
      : names.length===2 ? `Questions ${names[0]} and ${names[1]}` : `Questions ${names[0]} to ${names.at(-1)}`
    return {page,names,label,marks}
  })
}
export const pageMarks=({marks})=>plural(marks,'mark')

const rootsOf=assessment=>assessment.sections.flatMap(section=>section.questions.map(question=>({section,question})))
/**
 * The pages that can be handled on their own. Pages that a question goes on over belong together.
 * @returns {{pages:number[],roots:{section:any,question:any}[]}[]}
 */
export function pageUnits(assessment,pages) {
  const roots=new Map(rootsOf(assessment).map(root=>[root.question.id,root]))
  const units=[]
  for (const {page,questions,continues} of pages) {
    const starting=questions.filter(id=>roots.has(id) && !continues.includes(id)).map(id=>roots.get(id))
    if (units.length && (questions.some(id=>roots.has(id) && continues.includes(id)) || !starting.length)) {
      units.at(-1).pages.push(page)
      units.at(-1).roots.push(...starting)
    } else units.push({pages:[page],roots:starting})
  }
  return units
}
export const unitOf=(units,page)=>units.findIndex(unit=>unit.pages.includes(page))
// Keeps every page starting where it starts now, whatever happens to the ones before it.
function holdStarts(units) {
  units.forEach(({roots},index)=>{if (index && roots.length) roots[0].question.breakBefore=true})
}
/** Puts the main questions back into their sections, in a new order. */
function rebuild(assessment,roots) {
  for (const section of assessment.sections) section.questions=[]
  for (const {section,question} of roots) section.questions.push(question)
}
/**
 * Moves a page, with any that belong to it, before or after another one.
 * Its questions join the section that they come to. @returns {boolean} Whether anything moved.
 */
export function movePage(assessment,pages,from,to,side='before') {
  const units=pageUnits(assessment,pages),source=unitOf(units,from),target=unitOf(units,to)
  if (source<0 || target<0 || source===target) return false
  const index=side==='after' ? target+1 : target
  if (index===source || index===source+1) return false
  holdStarts(units)
  const [moved]=units.splice(source,1)
  const at=index>source ? index-1 : index
  units.splice(at,0,moved)
  // A page that moves between two sections belongs to the one it was put beside.
  const beside=side==='after' ? units[at-1]?.roots.at(-1) : units[at+1]?.roots[0]
  const order=assessment.sections,whole=moved.roots.map(root=>order.indexOf(root.section))
  const before=units.slice(0,at).flatMap(unit=>unit.roots).at(-1),after=units.slice(at+1).flatMap(unit=>unit.roots)[0]
  const fits=(!before || order.indexOf(before.section)<=Math.min(...whole)) && (!after || order.indexOf(after.section)>=Math.max(...whole))
  const roots=units.flatMap(unit=>unit.roots.map(root=>unit===moved && !fits && beside ? {...root,section:beside.section} : root))
  const starts=units.map(unit=>unit.roots[0]).filter(Boolean)
  starts.forEach((root,position)=>{root.question.breakBefore=position>0})
  rebuild(assessment,roots)
  return true
}
/** Adds a page after this one, with an empty question to write in. @returns {any} That question. */
export function addPage(assessment,pages,after) {
  const units=pageUnits(assessment,pages),at=unitOf(units,after),question=freshQuestion()
  const unit=units[at],before=units.slice(0,at+1).flatMap(({roots})=>roots).at(-1)
  const section=before?.section||assessment.sections[0]
  const next=units[at+1]?.roots[0]
  if (next) next.question.breakBefore=true
  question.breakBefore=Boolean(before && unit)
  section.questions.splice(before?section.questions.indexOf(before.question)+1:0,0,question)
  return question
}
/** Deletes the questions of a page and of those that belong to it. @returns {any[]} The questions that are gone. */
export function removePage(assessment,pages,page) {
  const units=pageUnits(assessment,pages),at=unitOf(units,page)
  if (at<0) return []
  holdStarts(units)
  const gone=new Set(units[at].roots.map(({question})=>question))
  const first=units.filter((_,index)=>index!==at).flatMap(({roots})=>roots)[0]
  if (first) first.question.breakBefore=false
  for (const section of assessment.sections) section.questions=section.questions.filter(question=>!gone.has(question))
  return [...gone]
}
