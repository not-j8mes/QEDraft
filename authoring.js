import {categories,emptyDoc,numberLabel} from './model.js'
import {graphicDefaults} from './graphics.js'

const copy=value=>structuredClone(value)
export const freshQuestion=(content=emptyDoc)=>({
  id:crypto.randomUUID(),content:copy(content),children:[],marks:null,category:'',markFormat:0,markPlacement:'right',
  work:'None',height:96,columns:1,keep:true,breakBefore:false,answer:copy(emptyDoc),scheme:copy(emptyDoc),
})
export const freshSection=(title='')=>({id:crypto.randomUUID(),title,questions:[]})
export function cloneQuestion(question) {
  return {...copy(question),id:crypto.randomUUID(),children:question.children.map(cloneQuestion)}
}
const paragraph=(text='',attrs={})=>({type:'paragraph',attrs,...(text?{content:[{type:'text',text}]}:{})})
const meaningful=doc=>doc?.content?.some(node=>node.type!=='paragraph'||node.content?.length)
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
  return data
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
  let override=null
  visitNodes(question.content.content,node=>{
    if (node.type!=='assessmentMark') return
    const attrs=node.attrs||{}
    if (attrs.scope==='Question total') override=attrs
    else add(subtotal,result(Number(attrs.value)||0,attrs.category||question.category))
  })
  for (const child of question.children) add(subtotal,questionMarks(child))
  if (question.marks===null && !override) return subtotal
  const total=question.marks ?? (Number(override.value)||0)
  const category=question.category || override?.category
  if (category) return result(total,category)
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
function markNode(question) {
  return {type:'assessmentMark',attrs:{value:question.marks,format:question.markFormat,
    align:question.markPlacement==='right'?'Right margin':'Inline',scope:'Question total',category:question.category}}
}
export function composeAssessment(data,mode='student') {
  const blocks=copy(data.preface)
  visitNodes(blocks,node=>{
    if (node.type==='paragraph'||node.type==='heading') node.attrs={qePart:'title',...node.attrs}
  })
  if (mode!=='student') blocks.unshift({type:'heading',attrs:{level:1},content:[{type:'text',text:mode==='answer'?'Teacher answer key':'Detailed marking scheme'}]})
  const render=(question,level)=>{
    let children=copy(question.content.content)
    if (!children.length) children=[paragraph()]
    if (question.marks!==null) {
      const mark=markNode(question)
      const last=children.at(-1)
      if (question.markPlacement!=='line' && last.type==='paragraph') (last.content ||= []).push(mark)
      else children.push({type:'paragraph',attrs:{textAlign:question.markPlacement==='right'?'right':'left'},content:[mark]})
    }
    const stem={type:'question',attrs:{level,start:question.start||0,format:question.format||(level===1?data.numbering:''),qeId:question.id},content:children}
    const own=[stem]
    if (mode==='student') {
      if (question.work==='Coordinate plane') own.push({type:'diagram',attrs:{...graphicDefaults,qeId:question.id,height:Math.max(65,Math.min(650,question.height))}})
      else if (question.work!=='None') own.push({type:'workingSpace',attrs:{kind:question.work,height:question.height,qeId:question.id}})
    } else {
      for (const [label,doc] of [['Solution',question.answer],['Marking scheme',mode==='scheme'?question.scheme:null]]) {
        if (meaningful(doc)) own.push(paragraph(label,{keepWithNext:true}),...copy(doc.content))
      }
    }
    const sub=question.children.flatMap(child=>render(child,level+1))
    if (sub.length) own.push(...(question.columns>1 && !question.children.some(child=>child.breakBefore)
      ? [{type:'columns',attrs:{count:question.columns},content:sub}] : sub))
    const body=question.keep && own.length>1 ? [{type:'assessmentGroup',content:own}] : own
    return question.breakBefore ? [{type:'pageBreak'},...body] : body
  }
  for (const section of data.sections) {
    if (section.title) blocks.push({type:'heading',attrs:{level:2,keepWithNext:true},content:[{type:'text',text:section.title}]})
    for (const question of section.questions) blocks.push(...render(question,1))
  }
  const total=Number(totals(data).total.toFixed(6))
  visitNodes(blocks,node=>{if (node.type==='totalMarks') node.attrs={value:total}})
  return {type:'doc',content:blocks.length?blocks:[paragraph()]}
}
