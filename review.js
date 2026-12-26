import {entries,markIssue} from './authoring.js'

export function emptyPrompt(question) {
  const meaningful=node=>node.type==='text' ? Boolean(node.text?.trim()) :
    ['paragraph','heading','hardBreak','bulletList','orderedList','listItem','blockquote'].includes(node.type)
      ? node.content?.some(meaningful) : true
  return !question.children.length && !question.content.content.some(meaningful)
}
export function testIssues(assessment) {
  const issues=[]
  const labels=new Map()
  for (const {question,label,parent} of entries(assessment)) {
    const reference=parent ? labels.get(parent)+' part '+label.replace(/[.)]$/,'') :
      'Question '+label.replace(/[.)]$/,'')
    labels.set(question,reference)
    const add=(kind,message)=>issues.push({question,reference,kind,message})
    if (emptyPrompt(question)) add('prompt','Enter a prompt.')
    else {
      const issue=markIssue(question)
      if (issue) add('marks',issue)
    }
    const visit=node=>{
      if (node.type.startsWith('equation') && (!node.attrs?.latex?.trim() || /\\placeholder\b/.test(node.attrs.latex)))
        add('equation','An equation has an empty box.')
      node.content?.forEach(visit)
    }
    visit(question.content)
  }
  return issues
}
