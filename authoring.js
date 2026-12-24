import {cellFraction,planSubquestions} from './subquestion-layout.js'
import {categories,emptyDoc,numberLabel} from './model.js'
import {graphicDefaults} from './graphics.js'

const copy=value=>structuredClone(value)
export const freshQuestion=(content=emptyDoc)=>({
  id:crypto.randomUUID(),content:copy(content),children:[],marks:null,category:'',markFormat:0,markPlacement:'right',markOverride:false,allocations:[],
  work:'None',height:96,columns:1,keep:true,breakBefore:false,answer:copy(emptyDoc),scheme:copy(emptyDoc),
})
export const freshSection=(title='')=>({id:crypto.randomUUID(),title,questions:[]})
export function cloneQuestion(question) {
  const clone=migrateQuestionMarks({...copy(question),id:crypto.randomUUID(),children:[]})
  clone.children=question.children.map(cloneQuestion)
  return clone
}
const paragraph=(text='',attrs={})=>({type:'paragraph',attrs,...(text?{content:[{type:'text',text}]}:{})})
const printable=node=>node.type==='text' ? Boolean(node.text?.trim()) :
  ['paragraph','heading','hardBreak'].includes(node.type) ? Boolean(node.content?.some(printable)) : true
const meaningful=doc=>doc?.content?.some(printable)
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
  question.markOverride ??= question.markFormat!==0 || question.markPlacement!=='right'
  question.content={...question.content,content:remove(question.content.content)}
  if (!question.content.content.length) question.content=copy(emptyDoc)
  const explicit=legacy.filter(mark=>mark.scope==='Question total').at(-1)
  for (const mark of legacy) if (mark.scope!=='Question total') {
    question.allocations.push({value:Math.max(0,Number(mark.value)||0),category:mark.category||''})
  }
  if (explicit) {
    if (question.marks===null) question.marks=Math.max(0,Number(explicit.value)||0)
    if (!question.category && explicit.category) question.category=explicit.category
  }
  if (legacy.length && !question.markOverride) {
    const label=explicit||legacy.at(-1)
    question.markFormat=label.format||0
    question.markPlacement=label.align==='Right margin'?'right':'end'
    question.markOverride=true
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
    const visit=(items,parent=null,level=1)=>{
      counters[level-1]=level===1 ? counters[0] : 0
      for (const question of items) {
        const n=question.start||++counters[level-1]
        counters[level-1]=n
        const label=numberLabel(n,level,question.format||(level===1?data.numbering:''))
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
export function questionMarks(question) {
  const subtotal=result()
  for (const allocation of question.allocations||[])
    add(subtotal,result(allocation.value,allocation.category||question.category))
  for (const child of question.children) add(subtotal,questionMarks(child))
  if (question.marks===null) return subtotal
  const total=question.marks
  if (question.category) return result(total,question.category)
  const allocated=Object.values(subtotal.categories).reduce((a,b)=>a+b,0)
  const adjusted=result(total)
  for (const name of categories.slice(1)) adjusted.categories[name]=allocateCategory(total,subtotal.categories[name],allocated)
  return adjusted
}
function allocateCategory(total,value,allocated) { return allocated>total ? value*total/allocated : value }
export function totals(data) {
  const all=result(),sections=new Map()
  for (const section of data.sections) {
    const subtotal=section.questions.reduce((sum,question)=>add(sum,questionMarks(question)),result())
    sections.set(section.id,subtotal)
    add(all,subtotal)
  }
  return {...all,sections}
}
function appendMark(blocks,value,format,placement) {
  const last=blocks.at(-1)
  const atEnd=placement!=='line' && ['paragraph','heading'].includes(last?.type)
  const mark={type:'assessmentMark',attrs:{value,format,align:atEnd&&placement==='right'?'Right margin':'Inline'}}
  if (atEnd) {
    const content=last.content ||= []
    if (placement==='end' && content.length) content.push({type:'text',text:' '})
    content.push(mark)
  } else blocks.push({type:'paragraph',attrs:{textAlign:placement==='right'?'right':'left'},content:[mark]})
}
export function composeAssessment(data,mode='student') {
  const blocks=copy(data.preface)
  visitNodes(blocks,node=>{
    if (node.type==='paragraph'||node.type==='heading') node.attrs={qePart:'title',...node.attrs}
  })
  if (mode!=='student') blocks.unshift({type:'heading',attrs:{level:1},content:[{type:'text',text:mode==='answer'?'Teacher answer key':'Detailed marking scheme'}]})
  const rules=cleanMarkDisplay(data.markDisplay)
  const render=(question,level,skipBreak=false)=>{
    const rule=rules[level-1]
    const format=question.markOverride?question.markFormat:rule.format
    const placement=question.markOverride?question.markPlacement:rule.placement
    const total=Number(questionMarks(question).total.toFixed(6))
    const showMark=rule.enabled && format!==5 && (question.marks!==null||question.allocations.length||total>0)
    const grouped=question.children.length>0&&!meaningful(question.content)
    const children=grouped?[]:copy(question.content.content)
    const own=[]
    const layout=planSubquestions(question,data.subquestionDefaults)
    const breakBefore=!skipBreak&&question.breakBefore || Boolean(grouped&&layout.rows[0]?.breakBefore)
    const childLayout=layout.rows.flatMap((row,index)=>{
      const items=row.cells.map(({question:child,start,span})=>({
        type:'subquestionCell',attrs:{start,span,fraction:cellFraction(layout.weights,start,span)},
        content:render(child,level+1,true),
      }))
      const attrs={weights:layout.weights,columnGap:layout.columnGap,rowGap:index===layout.rows.length-1?0:layout.rowGap,alignment:layout.alignment}
      return [...(row.breakBefore&&!(grouped&&index===0)?[{type:'pageBreak'}]:[]),
        {type:'subquestionRow',attrs,content:items}]
    })
    if (grouped) children.push(...childLayout)
    if (!children.length) children.push(paragraph())
    if (showMark) appendMark(children,total,format,placement)
    own.push({type:'question',attrs:{level,start:question.start||0,format:question.format||(level===1?data.numbering:''),qeId:question.id,grouped},content:children})
    if (mode==='student') {
      if (question.work==='Coordinate plane') own.push({type:'diagram',attrs:{...graphicDefaults,qeId:question.id,height:Math.max(65,Math.min(650,question.height))}})
      else if (question.work!=='None') own.push({type:'workingSpace',attrs:{kind:question.work,height:question.height,qeId:question.id}})
    } else {
      for (const [label,doc] of [['Solution',question.answer],['Marking scheme',mode==='scheme'?question.scheme:null]]) {
        if (meaningful(doc)) own.push(paragraph(label,{keepWithNext:true}),...copy(doc.content))
      }
    }
    if (!grouped) own.push(...childLayout)
    const body=question.keep && own.length>1 ? [{type:'assessmentGroup',content:own}] : own
    return breakBefore ? [{type:'pageBreak'},...body] : body
  }
  for (const section of data.sections) {
    if (section.title) blocks.push({type:'heading',attrs:{level:2,keepWithNext:true},content:[{type:'text',text:section.title}]})
    for (const question of section.questions) blocks.push(...render(question,1))
  }
  const total=Number(totals(data).total.toFixed(6))
  visitNodes(blocks,node=>{if (node.type==='totalMarks') node.attrs={value:total}})
  return {type:'doc',content:blocks.length?blocks:[paragraph()]}
}
