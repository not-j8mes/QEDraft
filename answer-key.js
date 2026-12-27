import {formatMarks,questionMarks,totals} from './authoring.js'
import {emptyDoc} from './model.js'
import {equationIssue} from './math-notation.js'
import {indexQuestions} from './question-order.js'

const isEquation=node=>['equationInline','equationBlock'].includes(node.type)
const nodes=doc=>(doc?.content||[]).flatMap(node=>[node,...nodes(node)])
export const answerDoc=question=>question.answer?.content?.length ? question.answer : emptyDoc
// Text, paragraphs, line breaks and equations can be written here. Anything else came from a file and is only shown.
const writable=new Set(['paragraph','text','hardBreak','equationInline','equationBlock'])
export const canWriteAnswer=doc=>nodes(doc).every(({type})=>writable.has(type))
// Something to mark against: words, a finished equation, or any other object a file put there.
const says=node=>node.type==='text' ? Boolean(node.text?.trim()) : isEquation(node) ? Boolean(node.attrs?.latex?.trim())
  : !node.content && !['paragraph','heading','hardBreak','tabCharacter'].includes(node.type)
export const hasAnswer=question=>nodes(question.answer).some(says)
const unfinished=question=>nodes(question.answer).some(node=>isEquation(node) && equationIssue(node.attrs?.latex))

/**
 * The teacher's answers in the order of the test, worked out from it each time and never saved.
 * Every question or part a student answers has a row. One that only holds parts has a row when it has its own answer.
 */
export function buildAnswerKey(assessment) {
  const {rows:positions}=indexQuestions(assessment)
  const rows=positions.filter(({question})=>!question.children.length || hasAnswer(question) || unfinished(question)).map(row=>{
    const {question,id,path,description,sectionName,section}=row
    const {total,assigned}=questionMarks(question)
    return {id,question,section,sectionName,reference:path,description,answer:answerDoc(question),
      marks:formatMarks(total),marked:assigned && !(question.unmarked && !total),unmarked:question.unmarked===true && !total,
      state:unfinished(question) ? 'unfinished' : hasAnswer(question) ? 'answered' : 'missing'}
  })
  return {rows,total:formatMarks(totals(assessment).total),answered:rows.filter(row=>row.state==='answered').length}
}
