import {cleanSubquestionCell,cleanSubquestionLayout} from './subquestion-layout.js'
import {cleanMarkDisplay,freshQuestion,freshSection,normalizeAssessmentMarks} from './authoring.js'
import {cleanRunning} from './running.js'
import {cleanPrintStyle,defaultPage,emptyDoc,pageSizes} from './model.js'
const storageKey='qedraft.library.v1'
export function cleanPage(raw) {
  const page={...defaultPage}
  if (!raw || typeof raw!=='object') return page
  if (Object.hasOwn(pageSizes,raw.paper)) page.paper=raw.paper
  if (raw.orientation==='Landscape') page.orientation=raw.orientation
  for (const key of ['header','footer']) if (typeof raw[key]==='string') page[key]=raw[key].slice(0,500)
  page.numbers=raw.numbers===true
  if (raw.running) page.running=cleanRunning(raw.running)
  for (const key of ['top','bottom','left','right','tab'])
    if (Number.isFinite(raw[key])) page[key]=Math.max(12,Math.min(230,raw[key]))
  return page
}
export function createDocument(title='Untitled assessment',doc=emptyDoc,page=defaultPage,template=false) {
  return {id:crypto.randomUUID(),title,doc,page:{...page},template,updated:Date.now()}
}
export function loadLibrary() {
  try {
    const value=JSON.parse(localStorage.getItem(storageKey))
    if (Array.isArray(value?.documents) && value.documents.length) {
      return {...value,documents:value.documents.map(document=>({...document,page:cleanPage(document.page)}))}
    }
  } catch (error) { console.warn('QEDraft could not read the saved library.',error) }
  const document=createDocument()
  return {active:document.id,documents:[document]}
}
export function saveLibrary(library) { localStorage.setItem(storageKey,JSON.stringify(library)) }
export function nativeFile(document) {
  return JSON.stringify({format:'qedraft',version:1,title:document.title,page:document.page,doc:document.doc,assessment:document.assessment},null,2)
}
export function readNative(source,schema) {
  const data=JSON.parse(source)
  if (data.format!=='qedraft' || data.version!==1 || data.doc?.type!=='doc') throw new Error('Choose a QEDraft version 1 document.')
  const content=validateDocument(data.doc,schema)
  const imported=createDocument(String(data.title || 'Imported assessment').slice(0,120),content,cleanPage(data.page))
  if (data.assessment) imported.assessment=normalizeAssessmentMarks(validateAssessment(data.assessment,schema))
  return imported
}
function validateDocument(value,schema) {
  const doc=schema.nodeFromJSON(value)
  if (doc.type!==schema.topNodeType) throw new Error('Invalid document content.')
  doc.check()
  doc.descendants(node=>{
    if (node.type.name==='image' && !safeImage(node.attrs.src)) throw new Error('The document contains an unsupported image.')
    if (node.type.name==='question' && (![1,2,3].includes(node.attrs.level) ||
      !Number.isInteger(node.attrs.start) || node.attrs.start<0 || node.attrs.start>9999 ||
      typeof node.attrs.format!=='string' || node.attrs.format.length>40)) throw new Error('The document contains invalid question numbering.')
    if (node.type.name==='assessmentMark' && (!Number.isFinite(node.attrs.value) || node.attrs.value<0))
      throw new Error('The document contains an invalid mark allocation.')
    if (node.type.name.startsWith('equation') && (typeof node.attrs.latex!=='string' || node.attrs.latex.length>10000))
      throw new Error('The document contains an invalid equation.')
    if (node.type.name==='text') {
      for (const mark of node.marks) {
        if (mark.type.name==='textStyle' && Object.values(mark.attrs).some(value=>value && !/^[a-zA-Z0-9 (),.%#-]{1,100}$/.test(value)))
          throw new Error('The document contains unsupported text formatting.')
        if (mark.type.name==='highlight' && mark.attrs.color && !/^(#[0-9a-f]{3,8}|[a-z]+)$/i.test(mark.attrs.color))
          throw new Error('The document contains an unsupported highlight.')
      }
    }
  })
  return doc.toJSON()
}
function validateAssessment(value,schema) {
  if (!Array.isArray(value.sections)||!value.sections.length||!Array.isArray(value.preface))
    throw new Error('The assessment structure is invalid.')
  const text=(value,limit)=>typeof value==='string'?value.slice(0,limit):''
  const choose=(value,options,fallback)=>options.includes(value)?value:fallback
  const numeric=(value,min,max,fallback)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback
  function readQuestion(raw,level) {
    if (!Array.isArray(raw?.children) || (level===3 && raw.children.length)) throw new Error('Invalid subquestion nesting.')
    const question=freshQuestion(validateDocument(raw.content,schema))
    return {...question,
      children:raw.children.map(child=>readQuestion(child,level+1)),
      answer:validateDocument(raw.answer,schema),scheme:validateDocument(raw.scheme,schema),
      unmarked:raw.unmarked===true,marks:numeric(raw.marks,0,9999,null),category:choose(raw.category,[
        'Knowledge and Understanding','Thinking','Communication','Application',
      ],''),markFormat:choose(raw.markFormat,[0,1,2,3,4,5],0),
      markOverride:raw.markOverride ?? (Boolean(raw.markFormat)||Boolean(raw.markPlacement&&raw.markPlacement!=='right')),
      allocations:Array.isArray(raw.allocations)?raw.allocations.filter(item=>Number.isFinite(item?.value)&&item.value>=0).map(item=>({value:item.value,category:text(item.category,60)})):[],
      markPlacement:choose(raw.markPlacement,['right','end','line'],'right'),
      work:choose(raw.work,['None','Blank','Answer line','Lined','Graph paper','Coordinate plane'],'None'),
      height:numeric(raw.height,16,768,96),columns:choose(raw.columns,[1,2,3,4],1),
      subquestionLayout:raw.subquestionLayout?cleanSubquestionLayout(raw.subquestionLayout):null,
      subquestionCell:cleanSubquestionCell(raw.subquestionCell),
      keep:raw.keep!==false,breakBefore:raw.breakBefore===true,
      start:Math.trunc(numeric(raw.start,0,9999,0)),format:text(raw.format,40),
    }
  }
  return {
    sections:value.sections.map(raw=>{
      if (!Array.isArray(raw?.questions)) throw new Error('The assessment section is invalid.')
      return {...freshSection(text(raw.title,100)),questions:raw.questions.map(question=>readQuestion(question,1))}
    }),
    printStyle:cleanPrintStyle(value.printStyle),
    partNumbering:[1,2].map((_,index)=>text(value.partNumbering?.[index],40)),
    markDisplay:cleanMarkDisplay(value.markDisplay),
    subquestionDefaults:cleanSubquestionLayout(value.subquestionDefaults),
    preface:value.preface.length ? validateDocument({type:'doc',content:value.preface},schema).content : [],
    font:choose(value.font,['Arial','Times New Roman','Calibri','Georgia','Cambria'],'Arial'),
    size:numeric(value.size,6,36,12),numbering:choose(value.numbering,['%1.','%1)','%A.','%I.'],'%1.'),
    titleDesign:Array.isArray(value.titleDesign?.items) ? {
      courseWithTitle:value.titleDesign.courseWithTitle===true,
      totalPattern:text(value.titleDesign.totalPattern,80),
      layout:choose(value.titleDesign.layout,['Classic','Stacked','Compact'],'Classic'),
      items:value.titleDesign.items.filter(item=>item&&['student','date','courseCode','courseName','assessmentTitle','subtitle','className','teacher','marks','time','calculator'].includes(item.key)).slice(0,11).map(item=>({
        key:item.key,value:text(item.value,3500),enabled:item.enabled===true,bold:item.bold===true,linked:item.linked===true,
        alignment:choose(item.alignment,['auto','left','center','right'],'auto'),size:text(item.size,3),
      })),
    } : undefined,
    titleFields:value.titleFields&&typeof value.titleFields==='object'
      ? Object.fromEntries(Object.entries(value.titleFields).slice(0,25).map(([key,item])=>[key,key==='linkMarks'?item===true:text(item,3500)])) : undefined,
  }
}
export function safeImage(source) {
  return typeof source==='string' && (/^data:image\/(png|jpeg|gif|webp|avif|bmp);base64,[a-z0-9+/=]+$/i.test(source) || /^https?:\/\//i.test(source))
}
