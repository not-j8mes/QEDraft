import {actionButton,element} from './dom.js'
import {cleanMarkDisplay,formatMarks,markIssue,questionMarks} from './authoring.js'
import {emptyPrompt} from './review.js'

export const marksText=value=>`${formatMarks(value)} ${value===1?'mark':'marks'}`
const outOfRange='Enter a number from 0 to 9999.'
// A blank means automatic. The browser hides text it cannot read as a number, so it has to say so itself.
/** @returns {{value:number|null,error?:undefined}|{error:string}} */
export function readMarks(text,unreadable=false) {
  if (unreadable) return {error:outOfRange}
  if (!text.trim()) return {value:null}
  const value=Number(text)
  return Number.isFinite(value) && value>=0 && value<=9999 ? {value} : {error:outOfRange}
}
// A file can say No marks and still give the question a score. The score counts until the teacher decides.
export function marksConflict(question) {
  return question.unmarked===true && questionMarks(question).total>0 && (!question.children.length || question.marks>0)
}
// Whether No marks can be chosen, and if not, what to do first.
export function noMarksAdvice(question) {
  if (question.children.length) return 'Choose this in each part instead.'
  if (!questionMarks(question).total) return ''
  return question.marks!=null && !question.allocations?.some(({value})=>value>0)
    ? 'To choose this, clear Marks first.' : 'To choose this, enter 0 in Marks first.'
}
export function marksHidden(assessment,question,level) {
  const rule=cleanMarkDisplay(assessment.markDisplay)[level-1]
  return question.markOverride ? question.markFormat===5 : !rule.enabled || rule.format===5
}
/**
 * Where the score of a question comes from, in as few words as possible. Nothing is said when the field already shows it.
 * @returns {{text:string,warning:boolean,differs:boolean,conflict:boolean}}
 */
export function explainMarks(question,hidden=false) {
  const {total,calculated,manual,assigned}=questionMarks(question)
  const parts=question.children
  const differs=manual && parts.length>0 && formatMarks(total)!==formatMarks(calculated)
  const conflict=marksConflict(question)
  // One part has nothing to add up.
  const sum=values=>values.length>1 ? `${values.join(' + ')} = ${marksText(total)}` : ''
  let text=''
  if (conflict) text=`This counts ${marksText(total)}, but No marks is also chosen.`
  else if (differs && total && !parts.some(part=>questionMarks(part).assigned)) text='For all the parts together'
  else if (differs) text=`You set ${formatMarks(total)}. The parts add up to ${formatMarks(calculated)}.`
  else if (parts.length) {
    if (!manual) text=assigned ? sum(parts.map(part=>{
      const marks=questionMarks(part)
      return marks.assigned || part.unmarked ? formatMarks(marks.total) : '?'
    })) : 'The parts have no marks yet'
  } else if (!total) text=question.unmarked ? 'No marks' : assigned ? 'Worth 0 marks' : emptyPrompt(question) ? '' : 'No marks yet'
  else if (!manual && question.allocations?.length>1) text=sum(question.allocations.map(({value})=>formatMarks(value)))
  if (hidden && assigned && total && !conflict) text+=(text?' · ':'')+'Not printed'
  return {text,warning:conflict || differs && Boolean(markIssue(question)),differs,conflict}
}

let count=0
/**
 * The same rules for every field that takes marks: a good value counts at once, a wrong one changes nothing and says
 * why, and Escape or Revert puts back everything from before the first keystroke.
 * @param {any} input
 * @param {{getQuestion:()=>any,change:(question:any,value:number|null,step:string)=>void,
 *   restore:(question:any,before:any,step:string)=>void,place:(note:any)=>void,describedBy?:string,leave?:(keyboard:boolean)=>void}} options
 */
export function bindMarkInput(input,{getQuestion,change,restore,place,describedBy='',leave}) {
  let session=null,problem=null,owner=null
  const describe=id=>{
    if (id) input.setAttribute('aria-describedby',id)
    else input.removeAttribute('aria-describedby')
  }
  const clear=()=>{
    problem?.remove()
    problem=null
    input.removeAttribute('aria-invalid')
    describe(describedBy)
  }
  const explain=message=>{
    if (problem) return
    problem=element('div','field-error mark-problem')
    const reason=element('span','',message)
    reason.id='markProblem'+ ++count
    reason.setAttribute('role','alert')
    problem.append(reason)
    place(problem)
    input.setAttribute('aria-invalid','true')
    describe(reason.id)
  }
  const show=question=>{input.value=question.marks??''}
  function revert() {
    const question=getQuestion()
    const before=session
    session=null
    clear()
    if (!question) return
    if (before?.id===question.id && before.changed) restore(question,before.values,before.step)
    show(question)
  }
  input.addEventListener('focus',()=>{problem?.querySelector('button')?.remove()})
  input.addEventListener('input',()=>{
    const question=getQuestion()
    if (!question) return
    if (session?.id!==question.id) {
      const {marks,unmarked,acceptedMarks,allocations}=question
      session={id:question.id,changed:false,step:`marks:${question.id}:${++count}`,
        values:structuredClone({marks,unmarked,acceptedMarks,allocations})}
    }
    const read=readMarks(input.value,input.validity.badInput)
    if ('error' in read) return explain(read.error)
    clear()
    session.changed=true
    change(question,read.value,session.step)
  })
  input.addEventListener('keydown',event=>{
    if (event.key==='Enter') {
      event.preventDefault()
      if (!problem) leave?.(true)
    }
    if (event.key!=='Escape' || !session && !problem && !leave) return
    event.preventDefault()
    revert()
    leave?.(true)
  })
  input.addEventListener('blur',()=>{
    if (!problem) {session=null;leave?.(false);return}
    if (!problem.querySelector('button')) problem.append(' ',actionButton({label:'Revert',variant:'secondary',onClick:()=>{
      revert()
      input.focus()
    }}))
  })
  return {
    // Shows the saved value. A wrong one stays to be put right, and typing is left alone unless the value
    // changed some other way, such as undo.
    sync(question) {
      if (owner!==question.id) {session=null;clear();owner=question.id}
      const read=readMarks(input.value,input.validity.badInput)
      const typing=input===document.activeElement && 'value' in read && read.value===question.marks
      if (!problem && !typing) {session=null;show(question)}
      const {total}=questionMarks(question)
      input.placeholder=total ? String(formatMarks(total)) : ''
    },
    get wrong() {return Boolean(problem)},
    dispose:clear,
  }
}
