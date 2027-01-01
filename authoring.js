import {cellFraction,cleanSubquestionCell,planSubquestions} from './subquestion-layout.js'
import {categories,emptyDoc,numberLabel} from './model.js'
import {graphicDefaults} from './graphics.js'

const copy=value=>structuredClone(value)
const questionDefaults={
  marks:null,category:'',markFormat:0,markPlacement:'right',markOverride:false,
  work:'None',height:96,columns:1,keep:true,breakBefore:false,
}
/** @type {(content?:any)=>any} */
export const freshQuestion=(content=emptyDoc)=>({
  id:crypto.randomUUID(),content:copy(content),children:[],...questionDefaults,allocations:[],
  answer:copy(emptyDoc),scheme:copy(emptyDoc),
})
// Details a question may lack, and what leaving them out means.
const optionalDefaults={start:0,format:'',unmarked:false,subquestionLayout:null,acceptedMarks:null}
const isBlank=doc=>doc?.type==='doc' && doc.content?.length===1 && doc.content[0].type==='paragraph' &&
  !doc.content[0].content?.length && Object.values(doc.content[0].attrs||{}).every(value=>value==null || value===false)
// A question exactly as it was created, so removing or replacing it loses nothing.
// Anything else, including private answers and details this version does not know, must be kept.
export function isPristineQuestion(question) {
  const {content,answer,scheme,children,allocations,subquestionCell,...details}=question
  const defaults={...questionDefaults,...optionalDefaults,id:question.id}
  const {span,newRow}=cleanSubquestionCell(subquestionCell)
  return isBlank(content) && [answer,scheme].every(doc=>doc===undefined || isBlank(doc)) &&
    !children?.length && !allocations?.length && span===1 && !newRow &&
    Object.entries(details).every(([key,value])=>value==null || value===defaults[key])
}
export const freshSection=(title='')=>({id:crypto.randomUUID(),title,questions:[]})
export function cloneQuestion(question) {
  const clone=migrateQuestionMarks(copy({...question,id:crypto.randomUUID(),children:[]}))
  clone.children=question.children.map(cloneQuestion)
  return clone
}
// Marks as shown and printed: enough places for any fraction of a mark, without the noise of adding decimals.
export const formatMarks=value=>Number(value.toFixed(6))
const paragraph=(text='',attrs={})=>({type:'paragraph',attrs,...(text?{content:[{type:'text',text}]}:{})})
const printable=node=>node.type==='text' ? Boolean(node.text?.trim()) :
  ['paragraph','heading','hardBreak'].includes(node.type) ? Boolean(node.content?.some(printable)) : true
const meaningful=doc=>doc?.content?.some(printable)
// A question with no directions of its own prints its first part beside its number, and its answer space after the last part.
export const startsWithParts=(question,content=question.content)=>question.children.length>0&&!meaningful(content)
export function cleanMarkDisplay(rules) {
  return Array.from({length:3},(_,index)=>{
    const rule=rules?.[index]
    return {enabled:rule?.enabled!==false,format:[0,1,2,3,4,5].includes(rule?.format)?rule.format:0,
      placement:['end','right','line'].includes(rule?.placement)?rule.placement:'right'}
  })
}
export function migrateQuestionMarks(question) {
  const legacy=[]
  function remove(nodes) {
    return (nodes||[]).flatMap(node=>{
      if (node.type==='assessmentMark') {legacy.push(node.attrs||{});return []}
      return [{...node,...(node.content?{content:remove(node.content)}:{})}]
    })
  }
  question.allocations ||= []
  question.markOverride ??= Boolean(question.markFormat || (question.markPlacement && question.markPlacement!=='right'))
  question.content={...question.content,content:remove(question.content.content)}
  if (!question.content.content.length) question.content=copy(emptyDoc)
  const explicit=legacy.filter(mark=>mark.scope==='Question total').at(-1)
  for (const mark of legacy) if (mark.scope!=='Question total') {
    question.allocations.push({value:Math.max(0,Number(mark.value)||0),category:mark.category||''})
  }
  if (explicit) {
    if (question.marks==null) question.marks=Math.max(0,Number(explicit.value)||0)
    if (!question.category && explicit.category) question.category=explicit.category
  }
  return question
}
export function normalizeAssessmentMarks(data) {
  data.markDisplay=cleanMarkDisplay(data.markDisplay)
  for (const section of data.sections) {
    const visit=question=>{migrateQuestionMarks(question);question.children.forEach(visit)}
    section.questions.forEach(visit)
  }
  return data
}
export function migrateAssessment(doc) {
  const section=freshSection()
  const data={sections:[section],preface:[],font:'Arial',size:12,numbering:'%1.'}
  let parents=[]
  function consume(node) {
    if (node.type==='columns' && node.content?.length && node.content.every(item=>item.type==='question')) {
      const parent=parents[0]
      if (parent) parent.columns=node.attrs?.count||2
      node.content.forEach(item=>consume(item))
      return
    }
    if (node.type==='question') {
      const level=Math.min(3,Math.max(1,node.attrs?.level||1))
      const contents=node.content||[]
      const question=freshQuestion({type:'doc',content:contents.filter(item=>item.type!=='question')})
      if (!question.content.content.length) question.content=copy(emptyDoc)
      question.start=node.attrs?.start||0
      question.format=node.attrs?.format||''
      const parent=parents[level-2] || (level>1 ? parents.filter(Boolean).at(-1) : null)
      ;(parent ? parent.children : section.questions).push(question)
      parents=parents.slice(0,level-1)
      parents[level-1]=question
      contents.filter(item=>item.type==='question').forEach(item=>consume(item))
    } else {
      const last=parents.filter(Boolean).at(-1)
      if (last) last.content.content.push(copy(node))
      else if (node.type!=='paragraph'||node.content?.length) data.preface.push(copy(node))
    }
  }
  for (const block of doc?.content||[]) consume(block)
  if (!section.questions.length) {
    section.questions.push(freshQuestion({type:'doc',content:data.preface.length ? data.preface : copy(emptyDoc.content)}))
    data.preface=[]
  }
  return normalizeAssessmentMarks(data)
}
export function entries(data) {
  const result=[]
  const counters=[0,0,0]
  for (const section of data.sections) {
    if (section.restartNumbering) counters[0]=0
    const visit=(items,parent=null,level=1)=>{
      counters[level-1]=level===1 ? counters[0] : 0
      for (const question of items) {
        const n=question.start||++counters[level-1]
        counters[level-1]=n
        const label=numberLabel(n,level,question.format||(level===1?data.numbering:data.partNumbering?.[level-2]))
        result.push({question,items,parent,level,section,label})
        if (level<3) visit(question.children,question,level+1)
      }
    }
    visit(section.questions)
  }
  return result
}
function visitNodes(content,callback) {
  for (const node of content||[]) {
    callback(node)
    visitNodes(node.content,callback)
  }
}
function result(total=0,category='') {
  return {total,categories:Object.fromEntries(categories.slice(1).map(name=>[name,name===category?total:0]))}
}
function add(target,source) {
  target.total+=source.total
  for (const key of categories.slice(1)) target.categories[key]+=source.categories[key]
  return target
}
// When composing a preview, collect each part's marks during the same traversal as the total.
export function questionMarks(question,marksByQuestion=null) {
  const marks=sumMarks(question,marksByQuestion)
  marksByQuestion?.set(question,marks)
  return marks
}
function sumMarks(question,marksByQuestion) {
  const subtotal=result()
  const allocations=question.children.length?[]:question.allocations||[]
  for (const allocation of allocations)
    add(subtotal,result(allocation.value,allocation.category||question.category))
  let assigned=allocations.length>0
  for (const child of question.children) {
    const childMarks=questionMarks(child,marksByQuestion)
    assigned ||= childMarks.assigned
    add(subtotal,childMarks)
  }
  if (question.marks==null) return {...subtotal,calculated:subtotal.total,manual:false,assigned}
  const total=question.marks
  const metadata={calculated:subtotal.total,manual:true,assigned:true}
  if (question.category) return {...result(total,question.category),...metadata}
  const allocated=Object.values(subtotal.categories).reduce((a,b)=>a+b,0)
  const adjusted=result(total)
  for (const name of categories.slice(1)) adjusted.categories[name]=allocateCategory(total,subtotal.categories[name],allocated)
  return {...adjusted,...metadata}
}
function allocateCategory(total,value,allocated) { return allocated>total ? value*total/allocated : value }
export function totals(data,marksByQuestion=null) {
  const all=result(),sections=new Map()
  for (const section of data.sections) {
    const subtotal=section.questions.reduce((sum,question)=>add(sum,questionMarks(question,marksByQuestion)),result())
    sections.set(section.id,subtotal)
    add(all,subtotal)
  }
  return {...all,sections}
}
export function markSignature(question) {
  const values=item=>[item.marks,item.unmarked===true,(item.allocations||[]).map(mark=>mark.value),item.children.map(values)]
  return JSON.stringify(values(question))
}
const partsHaveMarks=question=>question.children.some(child=>questionMarks(child).assigned)
/** Parts that need no marks of their own, because the teacher has already decided what the whole question is worth. */
export function coveredParts(data) {
  const covered=new Set()
  const visit=(question,above)=>{
    if (above) covered.add(question)
    const settled=above || question.marks>0 && question.children.length>0 &&
      (!partsHaveMarks(question) || question.acceptedMarks===markSignature(question))
    for (const child of question.children) visit(child,settled)
  }
  for (const section of data.sections) for (const question of section.questions) visit(question,false)
  return covered
}
/** What is wrong with the marks of one question. A covered part may have none. */
export function markIssue(question,covered=false) {
  const {total,calculated,manual}=questionMarks(question)
  if (manual && question.children.length && (!total || partsHaveMarks(question)) && Math.abs(total-calculated)>0.000001 && question.acceptedMarks!==markSignature(question))
    return `Says ${formatMarks(total)} marks, but its parts add up to ${formatMarks(calculated)}.`
  if (!total && !covered && !question.children.length && !question.unmarked)
    return manual || question.allocations.length ? 'Is worth 0 marks.' : 'Has no marks yet.'
  return ''
}
function appendMark(blocks,value,format,placement) {
  const isText=block=>['paragraph','heading','equationBlock'].includes(block?.type)
  const index=placement==='right' ? 0 : blocks.length-1
  const target=blocks[index]
  const attach=placement!=='line' && isText(target)
  const mark={type:'assessmentMark',attrs:{value,format,align:placement==='right'&&attach?'Right margin':'Inline'}}
  if (!attach) {
    const line={type:'paragraph',attrs:{textAlign:placement==='right'?'right':'left',qePart:'mark'},content:[mark]}
    if (placement==='right') blocks.unshift(line)
    else blocks.push(line)
    return
  }
  if (target.type==='equationBlock') {
    blocks[index]={type:'paragraph',attrs:{textAlign:'center',qePart:'display-equation'},
      content:[{type:'equationInline',attrs:{...target.attrs,display:true}}]}
  }
  const content=blocks[index].content ||= []
  if (placement==='right') {
    const equationOnly=content.length===1&&content[0].type==='equationInline'
    if (equationOnly && target.type!=='equationBlock')
      target.attrs={...target.attrs,qePart:'marked-equation'}
    content.unshift(mark)
  }
  else {
    if (content.length) content.push({type:'text',text:' '})
    content.push(mark)
  }
}
const nothingOpen=new Set()
/** The document that prints. `open` holds the questions and sections whose first words are being written on the page,
 * so that their empty line has a place there until something is typed.
 * @param {any} data @param {any} [draft] @param {Set<string>} [open] */
export function composeAssessment(data,draft,open=nothingOpen) {
  const blocks=copy(data.preface)
  visitNodes(blocks,node=>{
    if (node.type==='paragraph'||node.type==='heading') node.attrs={qePart:'title',...node.attrs}
  })
  const rules=cleanMarkDisplay(data.markDisplay)
  const drafts=Array.isArray(draft)?draft:draft?[draft]:[]
  const marksByQuestion=new Map()
  const assessmentTotal=formatMarks(totals(data,marksByQuestion).total)
  const render=(question,level,skipBreak=false,restart=0)=>{
    const rule=rules[level-1]
    const format=question.markOverride?question.markFormat:rule.format
    const placement=question.markOverride?question.markPlacement:rule.placement
    const marks=marksByQuestion.get(question)
    const total=formatMarks(marks.total)
    const showMark=(question.markOverride||rule.enabled) && format!==5 &&
      (!question.unmarked||total>0) && marks.assigned
    // A draft holds what is being changed right now, such as an open equation or an answer space being dragged.
    const own=drafts.find(item=>item.questionId===question.id)
    const {content,work,height}=own ? {...question,...own} : question
    const grouped=startsWithParts(question,content) && !open.has(question.id)
    const children=grouped?[]:copy(content.content)
    const layout=question.children.length?planSubquestions(question,data.subquestionDefaults):null
    const breakBefore=!skipBreak&&question.breakBefore || Boolean(grouped&&layout?.rows[0]?.breakBefore)
    const stackedGap=!question.subquestionLayout && layout?.columns===1 && data.printStyle?.subquestionGap
    const rowGap=typeof stackedGap==='number'?stackedGap/.75:layout?.rowGap
    const childLayout=layout?.rows.flatMap((row,index)=>{
      const items=row.cells.map(({question:child,start,span})=>({
        type:'subquestionCell',attrs:{start,span,fraction:cellFraction(layout.weights,start,span)},
        content:render(child,level+1,true),
      }))
      const attrs={weights:layout.weights,columnGap:layout.columnGap,rowGap:index===layout.rows.length-1?0:rowGap,alignment:layout.alignment,borders:layout.borders,separators:layout.separators,dividerWeight:layout.dividerWeight,dividerColor:layout.dividerColor}
      return [...(row.breakBefore&&!(grouped&&index===0)?[{type:'pageBreak'}]:[]),
        {type:'subquestionRow',attrs,content:items}]
    }) || []
    const promptBlockCount=children.length
    if (grouped) children.push(...childLayout)
    if (!children.length) children.push(paragraph())
    if (showMark) {
      if (placement==='end') {
        // Only authored prompt blocks participate. Structural content and
        // child parts are appended after the question's prompt mark.
        const source=children.splice(0,promptBlockCount)
        const tail=children.splice(0)
        const structural=source.findIndex(block=>!['paragraph','heading','equationBlock'].includes(block?.type))
        const prompt=structural<0?source:source.slice(0,structural)
        const after=structural<0?[]:source.slice(structural)
        appendMark(prompt,total,format,placement)
        children.push(...prompt,...after,...tail)
      } else appendMark(children,total,format,placement)
    }
    if (work==='Coordinate plane') children.push({type:'diagram',attrs:{...graphicDefaults,qeId:question.id,height:Math.max(65,Math.min(650,height))}})
    else if (work!=='None') children.push({type:'workingSpace',attrs:{kind:work,height,qeId:question.id}})
    if (!grouped) children.push(...childLayout)
    const formatPattern=question.format || (level===1?data.numbering:data.partNumbering?.[level-2]) || ''
    const block={type:'question',attrs:{level,start:question.start||restart,format:formatPattern,qeId:question.id,grouped,keep:question.keep},content:children}
    return breakBefore ? [{type:'pageBreak'},block] : [block]
  }
  for (const section of data.sections) {
    if (section.title || open.has(section.id)) blocks.push({type:'heading',attrs:{level:2,keepWithNext:true},
      ...(section.title?{content:[{type:'text',text:section.title}]}:{})})
    section.questions.forEach((question,index)=>blocks.push(...render(question,1,false,index===0&&section.restartNumbering?1:0)))
  }
  visitNodes(blocks,node=>{if (node.type==='totalMarks') node.attrs={...node.attrs,value:assessmentTotal}})
  return {type:'doc',content:blocks.length?blocks:[paragraph()]}
}
