import {coveredParts,entries,markIssue} from './authoring.js'
import {coverTotal} from './cover-total.js'
import {equationIssue} from './math-notation.js'
import {indexQuestions,numberIssues} from './question-order.js'

export function emptyPrompt(question) {
  const meaningful=node=>node.type==='text' ? Boolean(node.text?.trim()) :
    ['pageBreak','workingSpace','tabCharacter','hardBreak'].includes(node.type) ? false :
    ['paragraph','heading','codeBlock','bulletList','orderedList','listItem','blockquote','columns','subquestionRow','subquestionCell'].includes(node.type)
      ? node.content?.some(meaningful) : true
  return !question.children.length && !question.content.content.some(meaningful)
}
// Names each question and part the way a teacher would, such as "Question 2 part a".
export function questionReferences(assessment) {
  return new Map(indexQuestions(assessment).rows.map(({question,path})=>[question,path]))
}
const equations=node=>node.type.startsWith('equation') ? [node] : (node.content||[]).flatMap(equations)
// Says which equation it is, counting from the first in the same prompt, so it can be opened again.
const equationIssues=node=>equations(node).flatMap((item,occurrence)=>{
  const issue=equationIssue(item.attrs?.latex)
  return issue ? [{occurrence,message:['empty','incomplete'].includes(issue)
    ? 'An equation has an empty box.' : 'An equation is not finished. Open it and check its LaTeX.'}] : []
})
/**
 * Everything a teacher should look at before printing. An issue about one question names it;
 * the others say which part of Test details to open, or that a question is needed.
 * @returns {{question?:any,setup?:string,reference:string,kind:string,message:string,occurrence?:number,canContinue?:boolean,canLink?:boolean}[]}
 */
export function testIssues(assessment,index=indexQuestions(assessment)) {
  const issues=[]
  for (const [index,node] of (assessment.preface||[]).entries()) for (const {message,occurrence} of equationIssues(node))
    issues.push({setup:node.attrs?.qePart==='instructions'?'instructions':'title',reference:'Title or instructions',kind:'equation',message,
      occurrence:index*100+occurrence})
  const cover=coverTotal(assessment)
  if (cover) issues.push({setup:'title',reference:'Title',kind:'total',canLink:Boolean(cover.link),
    message:`It says ${cover.stated} marks, but the questions add up to ${cover.total}.`})
  const positions=index.rows
  if (!positions.length) issues.push({reference:'Test',kind:'empty',message:'Add a question before printing.'})
  const covered=coveredParts(assessment)
  const repeated=new Map(numberIssues(assessment,positions).map(item=>[item.question,item]))
  for (const {question,path:reference} of positions) {
    const add=(kind,message)=>issues.push({question,reference,kind,message})
    if (emptyPrompt(question)) add('prompt','Nothing is written yet.')
    else {
      const issue=markIssue(question,covered.has(question))
      if (issue) add('marks',issue)
    }
    for (const {message,occurrence} of equationIssues(question.content)) issues.push({question,reference,kind:'equation',message,occurrence})
    const number=repeated.get(question)
    if (number) issues.push({question,reference,kind:'number',message:`The number ${number.label} is used twice.`,canContinue:number.canContinue})
  }
  return issues
}
// An imported test can have its material above the first question, and that still prints.
export function canPrint(assessment) {
  return entries(assessment).length>0 ||
    (assessment.preface||[]).some(node=>!node.attrs?.titleRow && !['title','instructions'].includes(node.attrs?.qePart))
}
