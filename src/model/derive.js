// Everything about a test that follows from its document: numbers, letters, marks and totals. None of it is saved.
// It reads the document of the editor and the saved one alike.

/** @typedef {{id:string,label:string,path:string,level:number,parent:string|null,section:string|null,index:number,own:number|null,
 *   parts:number|null,marks:number,assigned:boolean,differs:boolean,children:string[]}} QuestionFacts */

export const defaultNumbering=['%1.','%a)','%i)']
const typeOf=node=>typeof node.type==='string' ? node.type : node.type.name
const inside=node=>Array.isArray(node.content) ? node.content : node.content?.content || []

function letters(number) {
  let text=''
  for (let left=number;left>0;left=Math.floor((left-1)/26)) text=String.fromCharCode(97+(left-1)%26)+text
  return text
}
/** @type {[number,string][]} */
const numerals=[[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']]
function roman(number) {
  let text='',left=number
  for (const [value,sign] of numerals) while (left>=value) {text+=sign;left-=value}
  return text
}
/** The number or letter of a question. In a pattern, %1 is a number, %a and %A are letters, and %i and %I are Roman numerals. */
export function label(number,pattern) {
  return pattern.replace(/%([1aAiI])/,(_,kind)=>{
    if (number<1 || kind==='1') return String(number)
    const text=kind==='a'||kind==='A' ? letters(number) : roman(number)
    return kind==='A'||kind==='I' ? text.toUpperCase() : text
  })
}
// Halves and thirds add up to whole marks again.
const tidy=value=>Number(value.toFixed(6))

/** How a number of marks is printed. In a pattern, % is “3 marks” and # is only the number. */
export const marksText=(marks,pattern='[%]')=>pattern.replace(/[%#]/,sign=>sign==='#' ? String(marks) : marks===1 ? '1 mark' : marks+' marks')

/** @param {any} doc @param {{numbering?:string[]}} [style] */
export function derive(doc,{numbering=defaultNumbering}={}) {
  /** @type {Map<string,QuestionFacts>} */
  const questions=new Map(),sections=[]
  const read=(node,level,index,number,parent)=>{
    const {id,marks=null,format=''}=node.attrs
    const own=Number.isFinite(marks) ? marks : null
    const text=label(number,format||numbering[level-1]||defaultNumbering[level-1])
    /** @type {QuestionFacts} */
    const facts={id,label:text,path:parent ? `${parent.path} ${text}` : text,level,parent:parent?.id??null,section:sections.at(-1)?.id??null,index,
      own,parts:null,marks:0,assigned:false,differs:false,children:[]}
    questions.set(id,facts)
    let next=0
    for (const group of inside(node)) if (typeOf(group)==='parts') inside(group).forEach((child,at)=>{
      next=child.attrs.start ?? next+1
      const part=read(child,level+1,at,next,facts)
      facts.children.push(part.id)
      if (part.assigned) facts.parts=tidy((facts.parts??0)+part.marks)
    })
    facts.marks=own ?? facts.parts ?? 0
    facts.assigned=own!==null || facts.parts!==null
    facts.differs=own!==null && facts.parts!==null && own!==facts.parts
    return facts
  }
  let number=0,index=0,total=0
  for (const node of inside(doc)) {
    if (typeOf(node)==='section') {
      sections.push({id:node.attrs.id,marks:0,questions:[]})
      if (node.attrs.restart) number=0
    } else if (typeOf(node)==='question') {
      number=node.attrs.start ?? number+1
      const facts=read(node,1,index++,number,null),section=sections.at(-1)
      total=tidy(total+facts.marks)
      if (section) {
        section.questions.push(facts.id)
        section.marks=tidy(section.marks+facts.marks)
      }
    }
  }
  return {questions,sections,total,count:index}
}
