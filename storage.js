import {validateGraphicBounds} from './graphics.js'
import {cleanSubquestionCell,cleanSubquestionLayout} from './subquestion-layout.js'
import {cleanMarkDisplay,freshQuestion,freshSection,normalizeAssessmentMarks} from './authoring.js'
import {cleanRunning} from './running.js'
import {cleanPrintStyle,defaultPage,emptyDoc,fonts,pageSizes,titleSpecs} from './model.js'
export const storageKey='qedraft.library.v1'
export const preferencesKey='qedraft.preferences.v1'
const settings=value=>value && typeof value==='object' && !Array.isArray(value) ? value : null
function readPreferences(storage) {
  try {return settings(JSON.parse(storage.getItem(preferencesKey)))} catch {return null}
}
// Workspace choices have their own key, so changing one never touches saved tests.
// Older versions kept them inside the library.
export function loadPreferences(library,storage) {
  try {storage ||= globalThis.localStorage} catch {return settings(library.preferences) || {}}
  return readPreferences(storage) || settings(library.preferences) || {}
}
export function savePreferences(preferences,changes,storage) {
  Object.assign(preferences,changes)
  try {
    storage ||= globalThis.localStorage
    // Start from what is stored, so a choice made in another tab is kept.
    storage.setItem(preferencesKey,JSON.stringify({...preferences,...readPreferences(storage),...changes}))
  } catch {}
}
export function cleanPage(raw) {
  /** @type {any} */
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
export function createDocument(title='Untitled test',doc=emptyDoc,page=defaultPage,template=false) {
  return {id:crypto.randomUUID(),title,doc,page:{...page},template,updated:Date.now()}
}
const named=item=>typeof item?.id==='string' && typeof item.title==='string'
const readableNodes=nodes=>Array.isArray(nodes) && nodes.every(readableNode)
function readableNode(node) {
  return typeof node?.type==='string' &&
    (node.type!=='text' || (typeof node.text==='string' && node.text.length>0)) &&
    (node.marks===undefined || (Array.isArray(node.marks) && node.marks.every(mark=>typeof mark?.type==='string'))) &&
    (node.content===undefined || readableNodes(node.content))
}
const readableDoc=doc=>doc?.type==='doc' && readableNode(doc)
function readableQuestion(question,seen,level=1) {
  if (level>3 || typeof question?.id!=='string' || seen.has(question.id) ||
      !readableDoc(question.content) || !Array.isArray(question.content.content) ||
      !Array.isArray(question.children) ||
      ['answer','scheme'].some(key=>question[key]!==undefined && !readableDoc(question[key]))) return false
  seen.add(question.id)
  return question.children.every(child=>readableQuestion(child,seen,level+1))
}
function readableTest(item) {
  if (!named(item) || !readableDoc(item.doc)) return false
  if (!item.assessment) return true
  const {preface,sections}=item.assessment
  const seen=new Set()
  return readableNodes(preface) && Array.isArray(sections) && sections.length>0 &&
    sections.every(section=>Array.isArray(section?.questions) &&
      (section.title==null || typeof section.title==='string') && section.questions.every(question=>readableQuestion(question,seen)))
}
const libraryReads=new WeakMap()
// Tests that cannot be read are set aside untouched, so they never block the others.
function readLibrary(raw) {
  const value=JSON.parse(raw)
  if (!Array.isArray(value?.documents) || ['deleted','damaged',...lists].some(key=>value[key]!==undefined && !Array.isArray(value[key])))
    throw new Error('Invalid saved test library.')
  const damaged=Array.isArray(value.damaged)?[...value.damaged]:[]
  const seen=new Set()
  const readable=items=>items.flatMap(item=>{
    if (!readableTest(item)) {damaged.push(item);return []}
    const id=seen.has(item.id)?crypto.randomUUID():item.id
    seen.add(id)
    return [{...item,id,page:cleanPage(item.page)}]
  })
  const library={...value,documents:readable(value.documents)}
  if (value.deleted) library.deleted=readable(value.deleted)
  for (const key of lists) if (value[key]) library[key]=value[key].filter(item=>{
    const valid=named(item) && (key==='titleTemplates' ? readableNodes(item.content) : readableQuestion(item.question,new Set()))
    if (!valid) damaged.push(item)
    return valid
  })
  if (damaged.length) library.damaged=damaged
  return library
}
export function loadLibrary(storage) {
  let raw=null, library, error
  try {
    storage ||= globalThis.localStorage
    raw=storage.getItem(storageKey)
    if (raw!==null) library=readLibrary(raw)
  } catch (failure) { error=failure }
  library ||= {active:null,documents:[]}
  libraryReads.set(library,{storage,raw,error,base:snapshot(library),held:false})
  return library
}
export function libraryRecovery(library) {
  return libraryReads.get(library)
}
// The printed document is rebuilt from the assessment whenever a test opens, so storing
// it too would only keep a second copy of every picture. Tests from before assessments
// existed have nothing else to rebuild from and keep theirs.
const storedTest=item=>item.assessment ? {...item,doc:emptyDoc} : item
function storedLibrary(library) {
  return JSON.stringify({...library,documents:library.documents.map(storedTest),
    ...(library.deleted?{deleted:library.deleted.map(storedTest)}:{})})
}
const lists=['titleTemplates','questionBank']
const listKey=item=>item?.id ?? JSON.stringify(item)
function indexTests(library) {
  const index=new Map()
  for (const place of ['documents','deleted'])
    for (const item of library[place]||[]) index.set(item.id,{place,version:typeof item.revision==='string' && item.revision ? item.revision : item.updated,item})
  return index
}
// What both tabs last agreed on: where each test was and when it was last edited.
function snapshot(library) {
  return {
    tests:new Map([...indexTests(library)].map(([id,{place,version}])=>[id,{place,version}])),
    lists:Object.fromEntries(lists.map(key=>[key,new Map((library[key]||[]).map(item=>[listKey(item),JSON.stringify(item)]))])),
  }
}
const sameTest=(a,b)=>a?.place===b?.place && a?.version===b?.version
function overwrite(target,source) {
  for (const key of Object.keys(target)) delete target[key]
  return Object.assign(target,source)
}
// Combine this tab's library with the one another tab stored. Tests are compared one at a
// time. Objects already in memory are updated in place, because the editor holds on to them.
// `hold` names a test that is busy on screen: it is left as it is here until it is released.
function mergeLibrary(library,read,theirs,hold) {
  const result={updated:[],removed:[],copies:[]}
  const mine=indexTests(library),other=indexTests(theirs)
  const merged={documents:[],deleted:[]},stored={documents:[],deleted:[]}
  const base=snapshot(theirs)
  const keep=(entry,storedEntry=entry)=>{
    if (entry) merged[entry.place].push(entry.item)
    if (storedEntry) stored[storedEntry.place].push(storedEntry.item)
  }
  read.held=false
  for (const id of new Set([...other.keys(),...mine.keys()])) {
    const ours=mine.get(id),their=other.get(id),before=read.base.tests.get(id)
    if (sameTest(their,before)) {keep(ours);continue}
    if (sameTest(ours,before)) {
      if (ours && id===hold) {
        read.held=true
        if (before) base.tests.set(id,before)
        else base.tests.delete(id)
        keep(ours,their)
        continue
      }
      if (ours && their) {
        if (ours.version!==their.version) result.updated.push(id)
        overwrite(ours.item,their.item)
      }
      if (ours?.place==='documents' && their?.place!=='documents') result.removed.push(id)
      keep(their && {...their,item:ours?.item||their.item})
      continue
    }
    const editedHere=ours && ours.version!==before?.version
    const editedThere=their && their.version!==before?.version
    if (editedHere && editedThere && ours.version!==their.version) {
      // Both tabs changed the same test, so keep both. The one here becomes a new test.
      keep(their)
      ours.item.id=crypto.randomUUID()
      ours.item.title=ours.item.title.slice(0,115)+' copy'
      if (library.active===id) library.active=ours.item.id
      result.copies.push(ours.item.id)
      keep(ours)
    } else keep(editedHere || (ours && !editedThere) ? ours : their)
  }
  library.documents=merged.documents
  if (merged.deleted.length || library.deleted || theirs.deleted) library.deleted=merged.deleted
  for (const key of lists) {
    if (!library[key] && !theirs[key]) continue
    const ours=new Map((library[key]||[]).map(item=>[listKey(item),item]))
    const their=new Map((theirs[key]||[]).map(item=>[listKey(item),item]))
    library[key]=[...new Set([...their.keys(),...ours.keys()])].flatMap(id=>{
      const here=ours.get(id),there=their.get(id),before=read.base.lists[key].get(id)
      const text=item=>item && JSON.stringify(item)
      if (text(here)!==before) return here ? [here] : there && text(there)!==before ? [there] : []
      if (here && there) return [overwrite(here,there)]
      return there ? [there] : []
    })
  }
  const damaged=[...(theirs.damaged||[])]
  const copies=new Map()
  for (const item of damaged) {
    const key=JSON.stringify(item)
    copies.set(key,(copies.get(key)||0)+1)
  }
  for (const item of library.damaged||[]) {
    const key=JSON.stringify(item)
    const remaining=copies.get(key)||0
    if (remaining) copies.set(key,remaining-1)
    else damaged.push(item)
  }
  if (damaged.length) library.damaged=damaged
  read.base=base
  return {result,stored}
}
export function markLibraryCleared(library) {
  libraryReads.get(library).cleared=true
}
function checkCleared(read,current,retry=false) {
  if (current===null && read.raw!==null) read.cleared=true
  if (read.cleared && !retry) throw new Error('Saved tests were cleared.')
}
export function savedDocument(library,id) {
  const {raw}=libraryReads.get(library)
  return raw!==null && JSON.parse(raw).documents.some(item=>item?.id===id && !item.template)
}
export function withLibraryLock(commit) {
  const locks=globalThis.navigator?.locks
  if (!locks) return Promise.resolve(commit())
  return locks.request(storageKey,async()=>{
    // Storage notifications and lock grants can reach different renderers on different turns.
    await new Promise(resolve=>setTimeout(resolve,20))
    const result=commit()
    if (result) await new Promise(resolve=>setTimeout(resolve,20))
    return result
  })
}
// Bring in what other tabs saved, without writing anything.
/** @param {any} library @param {{hold?:string}} [options] */
export function syncLibrary(library,{hold}={}) {
  const read=libraryReads.get(library)
  if (read.error) throw read.error
  const current=read.storage.getItem(storageKey)
  checkCleared(read,current)
  if (current===null || (current===read.raw && !read.held)) return {updated:[],removed:[],copies:[]}
  const {result}=mergeLibrary(library,read,readLibrary(current),hold)
  read.raw=current
  return result
}
/** @param {any} library @param {{hold?:string,retry?:boolean}} [options] */
export function saveLibrary(library,{hold,retry=false}={}) {
  const read=libraryReads.get(library)
  if (read.error) throw read.error
  const current=read.storage.getItem(storageKey)
  checkCleared(read,current,retry)
  let result={updated:[],removed:[],copies:[]}, stored=library
  if (current!==null && (current!==read.raw || read.held)) {
    const merge=mergeLibrary(library,read,readLibrary(current),hold)
    result=merge.result
    stored={...library,...merge.stored}
    if (!library.deleted) delete stored.deleted
    read.raw=current
  }
  const raw=storedLibrary(stored)
  try {if (raw!==current) read.storage.setItem(storageKey,raw)}
  catch (error) {error.merged=result;throw error}
  read.raw=raw
  read.cleared=false
  const base=snapshot(stored)
  if (read.held) {
    const before=read.base.tests.get(hold)
    if (before) base.tests.set(hold,before)
    else base.tests.delete(hold)
  }
  read.base=base
  return result
}
// Browsers do not say how much room is left, only whether something fits, so try it and take it away again.
export function hasRoom(library,characters) {
  const {storage}=libraryReads.get(library), key='qedraft.room'
  try {storage.setItem(key,' '.repeat(characters));return true}
  catch {return false}
  finally {try {storage.removeItem(key)} catch {}}
}
export const isFull=error=>['QuotaExceededError','NS_ERROR_DOM_QUOTA_REACHED'].includes(error?.name)
export const nativeLimit=12_000_000
const byteLength=source=>new TextEncoder().encode(source).byteLength
export const nativeTooLarge=source=>byteLength(source)>nativeLimit
export function nativeFile(document) {
  const data={format:'qedraft',version:1,title:document.title,page:document.page,doc:document.doc,assessment:document.assessment}
  const source=JSON.stringify(data)
  return document.assessment && nativeTooLarge(source) ? JSON.stringify({...data,doc:emptyDoc}) : source
}
export function readNative(source,schema) {
  if (nativeTooLarge(source)) throw new Error('This QEDraft file exceeds 12 MB.')
  const data=JSON.parse(source)
  if (data.format!=='qedraft' || data.version!==1 || data.doc?.type!=='doc') throw new Error('Choose a QEDraft version 1 test.')
  const content=validateDocument(data.doc,schema)
  const imported=createDocument(String(data.title || 'Opened test').slice(0,120),content,cleanPage(data.page))
  if (data.assessment) imported.assessment=normalizeAssessmentMarks(validateAssessment(data.assessment,schema))
  // Loading a picture tells its website that the file was opened, so ask first. This stays with
  // the test in this browser and is never written to a file.
  if (hasRemotePictures(imported.assessment||content)) imported.picturesBlocked=true
  return imported
}
function validateDocument(value,schema) {
  if (!readableDoc(value)) throw new Error('The test content is invalid.')
  const doc=schema.nodeFromJSON(value)
  if (doc.type!==schema.topNodeType) throw new Error('The test content is invalid.')
  doc.check()
  doc.descendants(node=>{
    if (node.type.name==='image' && !safeImage(node.attrs.src)) throw new Error('The test contains an unsupported picture.')
    if (node.type.name==='question' && (![1,2,3].includes(node.attrs.level) ||
      !Number.isInteger(node.attrs.start) || node.attrs.start<0 || node.attrs.start>9999 ||
      typeof node.attrs.format!=='string' || node.attrs.format.length>40)) throw new Error('The test contains invalid question numbering.')
    if (node.type.name==='assessmentMark' && (!Number.isFinite(node.attrs.value) || node.attrs.value<0))
      throw new Error('The test contains an invalid mark allocation.')
    if (node.type.name.startsWith('equation') && (typeof node.attrs.latex!=='string' || node.attrs.latex.length>10000))
      throw new Error('The test contains an invalid equation.')
    if (node.type.name==='diagram') validateGraphicBounds(node.attrs)
    if (node.type.name==='workingSpace') {
      const {height,qeId,kind}=node.attrs
      // Older version 1 files could contain short, unattached blank spaces.
      if (!qeId && kind==='Blank' && Number.isInteger(height) && height>0 && height<12) node.attrs={...node.attrs,height:12}
      else if (!Number.isFinite(height) || height<12 || height>800)
        throw new Error('The test contains an invalid answer space.')
    }
    if (node.type.name==='subquestionRow') {
      const {weights}=node.attrs
      if (!Array.isArray(weights) || weights.length<1 || weights.length>4 ||
          !weights.every(weight=>Number.isFinite(weight) && weight>0) ||
          !Number.isFinite(weights.reduce((sum,weight)=>sum+weight,0))) throw new Error('Invalid part widths.')
      node.forEach(cell=>{
        const {start,span}=cell.attrs
        if (!Number.isInteger(start) || !Number.isInteger(span) || start<0 || span<1 || start+span>weights.length)
          throw new Error('Invalid part span.')
      })
    }
    if (node.type.name==='table') {
      let rowIndex=0
      node.forEach(row=>{
        row.forEach(cell=>{
          const {rowspan,colspan}=cell.attrs
          if (![rowspan,colspan].every(span=>Number.isInteger(span) && span>=1 && span<=1000) ||
              rowspan>node.childCount-rowIndex) throw new Error('Invalid table span.')
        })
        rowIndex++
      })
    }
    for (const mark of node.marks) {
      const invalid=(value,pattern)=>value!=null && (typeof value!=='string' || (value!=='' && !pattern.test(value)))
      if (mark.type.name==='textStyle' && Object.values(mark.attrs).some(value=>invalid(value,/^[a-zA-Z0-9 (),.%#-]{1,100}$/)))
        throw new Error('The test contains unsupported text formatting.')
      if (mark.type.name==='highlight' && invalid(mark.attrs.color,/^(#[0-9a-f]{3,8}|[a-z]+)$/i))
        throw new Error('The test contains an unsupported highlight.')
    }
  })
  return doc.toJSON()
}
function validateAssessment(value,schema) {
  if (!Array.isArray(value.sections)||!value.sections.length||!Array.isArray(value.preface))
    throw new Error('The test structure is invalid.')
  const text=(value,limit)=>typeof value==='string'?value.slice(0,limit):''
  const choose=(value,options,fallback)=>options.includes(value)?value:fallback
  const numeric=(value,min,max,fallback)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback
  function readQuestion(raw,level) {
    if (!Array.isArray(raw?.children) || (level===3 && raw.children.length)) throw new Error('Invalid subquestion nesting.')
    const question=freshQuestion(validateDocument(raw.content,schema))
    return {...question,
      children:raw.children.map(child=>readQuestion(child,level+1)),
      answer:validateDocument(raw.answer,schema),scheme:validateDocument(raw.scheme,schema),
      acceptedMarks:typeof raw.acceptedMarks==='string'?raw.acceptedMarks.slice(0,10000):undefined,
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
  const printStyle=cleanPrintStyle(value.printStyle)
  if (!Number.isFinite(value.printStyle?.subquestionGap)) delete printStyle.subquestionGap
  return {
    sections:value.sections.map(raw=>{
      if (!Array.isArray(raw?.questions)) throw new Error('The test section is invalid.')
      return {...freshSection(text(raw.title,100)),restartNumbering:raw.restartNumbering===true,questions:raw.questions.map(question=>readQuestion(question,1))}
    }),
    printStyle,
    partNumbering:[1,2].map((_,index)=>text(value.partNumbering?.[index],40)),
    markDisplay:cleanMarkDisplay(value.markDisplay),
    subquestionDefaults:cleanSubquestionLayout(value.subquestionDefaults),
    preface:value.preface.length ? validateDocument({type:'doc',content:value.preface},schema).content : [],
    font:choose(value.font,fonts,'Arial'),
    size:numeric(value.size,6,36,12),numbering:choose(value.numbering,['%1.','%1)','%A.','%I.'],'%1.'),
    ...(value.boldNumbers===true?{boldNumbers:true}:{}),...(value.boldMarks===true?{boldMarks:true}:{}),
    titleDesign:Array.isArray(value.titleDesign?.items) ? {
      courseWithTitle:value.titleDesign.courseWithTitle===true,
      totalPattern:text(value.titleDesign.totalPattern,80),
      studentDateSameRow:value.titleDesign.studentDateSameRow!==false,
      layout:choose(value.titleDesign.layout,['Classic','Stacked','Compact'],'Classic'),
      items:value.titleDesign.items.filter(item=>item&&titleSpecs.some(([key])=>key===item.key)).slice(0,titleSpecs.length).map(item=>({
        key:item.key,value:text(item.value,3500),enabled:item.enabled===true,bold:item.bold===true,...(item.underline===true?{underline:true}:{}),linked:item.linked===true,
        ...(item.plain===true?{plain:true}:{}),...(Array.isArray(item.rich)?{rich:validateDocument({type:'doc',content:[{type:'paragraph',content:item.rich}]},schema).content[0].content||[]}:{}),
        alignment:choose(item.alignment,['auto','left','center','right'],'auto'),size:text(item.size,3),
      })),
    } : undefined,
    titleFields:value.titleFields&&typeof value.titleFields==='object'
      ? Object.fromEntries(Object.entries(value.titleFields).slice(0,25).map(([key,item])=>[key,typeof item==='boolean'?item:text(item,3500)])) : undefined,
  }
}
export const isRemote=source=>/^https?:/i.test(source||'')
export function hasRemotePictures(content) {
  if (!content || typeof content!=='object') return false
  return content.type==='image' && isRemote(content.attrs?.src) || Object.values(content).some(hasRemotePictures)
}
export function safeImage(source) {
  return typeof source==='string' && (/^data:image\/(png|jpeg|gif|webp|avif|bmp);base64,[a-z0-9+/=]+$/i.test(source) || /^https?:\/\//i.test(source))
}
