// What is worth a look before a test is printed. Nothing here stops anyone from printing.
import {equationIssue} from '../math/notation.js'
import {derive} from './derive.js'

const empty=node=>node.isTextblock && !node.content.size
const plain=label=>label.replace(/[.)]$/,'')
/** @param {any} doc The document of the editor. @param {{id:string|null,pos?:number,page:number}[]} [overflows] What is taller than its page.
 * @returns {{id:string,pos:number,text:string}[]} In the order of the test. */
export function check(doc,overflows=[]) {
  const {questions}=derive(doc,doc.attrs.style||{}),found=[]
  const name=id=>{
    const facts=questions.get(id)
    if (!facts) return 'The test'
    let top=facts
    while (top.parent) top=questions.get(top.parent)
    return top===facts ? 'Question '+plain(facts.label) : `Question ${plain(top.label)}, part ${facts.path.split(' ').slice(1).map(plain).join(' ')}`
  }
  const covered=facts=>facts.own!==null || Boolean(facts.parent && covered(questions.get(facts.parent)))
  const add=(id,pos,text)=>{if (!found.some(item=>item.id===id && item.text===text)) found.push({id,pos,text})}
  const visit=(node,pos,id)=>{
    const type=node.type.name
    if (type==='question') {
      id=node.attrs.id
      const facts=questions.get(id),parts=node.lastChild.type.name==='parts',blank=node.childCount===(parts?2:1) && empty(node.firstChild)
      if (blank && !parts) add(id,pos,`${name(id)} is empty.`)
      else if (facts && !facts.children.length && !covered(facts)) add(id,pos,`${name(id)} has no marks.`)
      if (facts?.differs) add(id,pos,`${name(id)} has ${facts.own} marks, and its parts add up to ${facts.parts}.`)
    }
    if (type==='section' && !node.content.size) add(node.attrs.id,pos,'A section has no name.')
    if (type==='heading' && node.attrs.level===1 && !node.content.size) add('',pos,'The title is empty.')
    if (type==='math' || type==='mathBlock') {
      const issue=equationIssue(node.attrs.latex)
      if (issue==='empty') add(id,pos,`${name(id)} has an empty equation.`)
      else if (issue) add(id,pos,`${name(id)} has an equation ${issue==='incomplete' ? 'with an empty box' : 'that is not finished'}.`)
    }
    if (type==='orderedList' && node.attrs.type==='A') {
      let bare=0
      node.forEach(item=>{if (item.childCount===1 && empty(item.firstChild)) bare++})
      if (bare) add(id,pos,`${name(id)} has ${bare===1 ? 'an answer' : bare+' answers'} with nothing in ${bare===1?'it':'them'}.`)
    }
    if (!node.isTextblock || node.content.size) node.forEach((child,offset)=>visit(child,pos+1+offset,id))
  }
  doc.forEach((node,pos)=>visit(node,pos,''))
  for (const item of overflows) add(item.id||'',item.pos??0,`${name(item.id)} has something that is taller than the page, so its end is not printed.`)
  return found
}
