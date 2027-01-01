// The room students get to write in: which kinds there are, how large each can print, and the sizes a drag stops at.
import {blockAt,blocksOf,changeBlock,removeBlock} from './page-map.js'

/** Label, saved name and starting height of each kind. */
/** @type {[string,string,number][]} */
export const answerSpaces=[
  ['None','None',96],['One line','Answer line',28],['Lined space','Lined',96],
  ['Room for working','Blank',144],['Graph paper','Graph paper',144],['Coordinate plane','Coordinate plane',144],
]
// How small and how tall each kind can print. A saved height outside this prints at the nearest one.
export const spaceLimits=work=>work==='Coordinate plane'?[65,650]:[16,768]
export const printedHeight=({work,height})=>{
  const [least,most]=spaceLimits(work)
  return Math.max(least,Math.min(most,height))
}
export const inches=pixels=>+(pixels/96).toFixed(2)
// Whole lines and whole squares look right on paper. Other kinds move in eighths of an inch.
export const spaceStep=work=>work==='Lined'?24:work==='Graph paper'?16:12
/** The height a drag asks for, at a size worth printing. Nearly closed means no space at all.
 * @param {string} work @param {number} height @param {boolean} [exact] Skips the steps, not the limits. */
export function settleHeight(work,height,exact=false) {
  const [least,most]=spaceLimits(work)
  if (height<least/2) return 0
  const step=exact?1:spaceStep(work)
  return Math.min(most,Math.max(Math.ceil(least/step)*step,Math.round(height/step)*step))
}
/** One step up or down from the keyboard. */
export function nextHeight(work,height,direction) {
  const step=spaceStep(work)
  const next=(direction>0?Math.floor(height/step)+1:Math.ceil(height/step)-1)*step
  if (next<spaceLimits(work)[0]) return direction>0?settleHeight(work,spaceLimits(work)[0]):0
  return settleHeight(work,next)
}
// The lines are 24 pixels apart and the first one is 23 down.
const lineGap=24
export const lines=height=>Math.max(0,Math.ceil((height-23)/lineGap))
export const linesHeight=count=>count*lineGap
/** What one press of less or more space gives: a line, two squares, or a quarter of an inch. A single line moves by
 * half of that. It stops at the limits, because taking space away altogether is choosing None.
 * @param {string} work @param {number} height @param {number} direction */
export function pressHeight(work,height,direction) {
  if (work==='Lined') return Math.max(lineGap,settleHeight(work,nextHeight(work,height,direction)||lineGap))
  if (work==='Graph paper') return printedHeight({work,height:settleHeight(work,height+direction*2*spaceStep(work))})
  return printedHeight({work,height:height+direction*(work==='Answer line'?12:24)})
}
/** The height another kind starts with. It keeps the size already chosen. A single line, or none, has a size of its own.
 * @param {{work:string,height:number}} from @param {string} work */
export function startingHeight(from,work) {
  const starting=answerSpaces.find(([,key])=>key===work)[2]
  const keeps=![from.work,work].some(kind=>['None','Answer line'].includes(kind))
  return keeps && settleHeight(work,from.height) || starting
}
const isBlank=node=>node.type==='paragraph' && !node.content?.length
// The number of the space that the text ends with, or -1. An empty line after it is only a place for the cursor.
function closingSpace(doc) {
  const last=(doc.content||[]).findLast(node=>!isBlank(node))
  return last?.type==='workingSpace' ? blocksOf(doc,'workingSpace').length-1 : -1
}
/** The space of a question. Lines or graph paper can also be placed in its text. When the text ends with some, students
 * see no difference, so the same control is for it. `index` is its number in the text, or -1.
 * @param {any} question @returns {{work:string,height:number,index:number}} */
export function spaceOf(question) {
  if (question.work!=='None') return {work:question.work,height:printedHeight(question),index:-1}
  const index=closingSpace(question.content)
  if (index<0) return {work:'None',height:0,index}
  const {kind,height}=blockAt(question.content,'workingSpace',index),work=kind||'Blank'
  return {work,height:printedHeight({work,height:Number(height)||96}),index}
}
/** What changes in the question to give it this space. A space in the text stays there, unless the new kind cannot.
 * @param {any} question @param {{work:string,height:number}} space
 * @returns {{work?:string,height?:number,content?:any}} */
export function withSpace(question,{work,height}) {
  const {index}=spaceOf(question)
  if (index<0) return {work,height}
  if (!['None','Coordinate plane'].includes(work)) return {content:changeBlock(question.content,'workingSpace',index,{kind:work,height})}
  return {work,height,content:removeBlock(question.content,'workingSpace',index)}
}
export function describeHeight(work,height) {
  if (work==='None' || !height) return 'No answer space'
  const size=inches(height)+' in'
  return work==='Lined' ? `${lines(height)} ${lines(height)===1?'line':'lines'} · ${size}` : size
}
