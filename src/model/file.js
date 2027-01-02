// A saved test, and reading one that somebody else may have made.
import {defaultNumbering} from './derive.js'
import {cleanShape} from '../graphics/shape.js'
import {deepest,safeImage,schema,spaceKinds} from './schema.js'

export const format='qedraft',version=2
export const papers={Letter:[816,1056],Legal:[816,1344],A4:[793.7,1122.52]}
export const fonts=['Arial','Times New Roman','Calibri','Georgia','Cambria']
const emptyBand=()=>[[],[],[]]
export const defaultPage=()=>({paper:'Letter',landscape:false,top:72,right:72,bottom:72,left:72,header:emptyBand(),footer:emptyBand(),onFirst:true})
export const defaultStyle=()=>({font:'Arial',size:12,numbering:[...defaultNumbering],boldNumbers:false,boldMarks:false,marks:'[%]',markPlace:'right',questionGap:14,partGap:8})
export const newId=()=>crypto.randomUUID()
const paragraph=(text='',attrs={})=>({type:'paragraph',...(Object.keys(attrs).length?{attrs}:{}),...(text?{content:[{type:'text',text}]}:{})})
export const freshQuestion=(...content)=>({type:'question',attrs:{id:newId()},content:content.length?content:[paragraph()]})
export const freshTest=(title='Untitled test')=>clean({title,doc:{type:'doc',content:[
  {type:'row',content:[paragraph('Name: ________________________'),paragraph('Date: __________________',{textAlign:'right'})]},
  {type:'heading',attrs:{level:1,textAlign:'center'}},
  {type:'paragraph',attrs:{textAlign:'right'},content:[{type:'text',text:'Total marks: '},{type:'totalMarks'}]},
  freshQuestion(),
]}})

const number=(value,low,high,fallback)=>Number.isFinite(value) ? Math.max(low,Math.min(high,value)) : fallback
const choice=(value,options,fallback)=>options.includes(value) ? value : fallback
const words=(value,most)=>typeof value==='string' ? value.slice(0,most) : ''
const plain=value=>value && typeof value==='object' && !Array.isArray(value) ? value : {}
const fine=/^[a-zA-Z0-9 (),.%#'"-]{0,100}$/

const cleaners={
  question:attrs=>({id:words(attrs.id,80),marks:number(attrs.marks,0,9999,null),category:words(attrs.category,60),
    start:Number.isFinite(attrs.start)?Math.trunc(number(attrs.start,0,9999,1)):null,format:words(attrs.format,20),keep:attrs.keep!==false,newPage:attrs.newPage===true}),
  parts:attrs=>({columns:Math.trunc(number(attrs.columns,1,4,1)),gap:number(attrs.gap,0,200,20),rowGap:number(attrs.rowGap,0,400,null),lines:attrs.lines===true}),
  section:attrs=>({id:words(attrs.id,80),restart:attrs.restart===true}),
  answerSpace:attrs=>({kind:choice(attrs.kind,spaceKinds,'lines'),height:number(attrs.height,16,4000,96)}),
  math:attrs=>({latex:words(attrs.latex,10_000)}),
  mathBlock:attrs=>({latex:words(attrs.latex,10_000)}),
  image:attrs=>{
    if (!safeImage(attrs.src)) throw new Error('This test has a picture that cannot be used.')
    return {...attrs,width:number(attrs.width,24,1200,null),align:choice(attrs.align,['left','center','right'],'left')}
  },
  diagram:attrs=>{
    if (attrs.curves!==undefined && (!Array.isArray(attrs.curves) || attrs.curves.length>5 || attrs.curves.some(c=>!c || typeof c.expression!=='string' || c.expression.length>180 || typeof c.label!=='string' || c.label.length>40))) throw new Error('This graph has invalid curves.')
    if (attrs.points!==undefined && (!Array.isArray(attrs.points) || attrs.points.length>30 || attrs.points.some(p=>!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || Math.abs(p.x)>100000 || Math.abs(p.y)>100000 || typeof p.label!=='string' || p.label.length>40))) throw new Error('This graph has invalid points.')
    return {...attrs,...cleanShape(attrs),curves:attrs.curves||[],points:attrs.points||[],intersections:attrs.intersections===true,align:choice(attrs.align,['left','center','right'],'left')}
  },
  orderedList:attrs=>({...attrs,type:choice(attrs.type,['1','a','A','i','I'],null),columns:Math.trunc(number(attrs.columns,1,4,1))}),
}
// Numbers and ids are put right. Anything the document cannot have at all is refused by the schema.
function cleanNode(node,seen,level=0) {
  if (!node || typeof node!=='object' || typeof node.type!=='string') throw new Error('This test cannot be read.')
  const deeper=level+(node.type==='question'?1:0)
  if (deeper>deepest) throw new Error('This test has parts inside parts that go too deep.')
  const next={...node},cleaner=cleaners[node.type]
  if (cleaner) next.attrs=cleaner(plain(node.attrs))
  if (node.type==='question' || node.type==='section') {
    if (!next.attrs.id || seen.has(next.attrs.id)) next.attrs.id=newId()
    seen.add(next.attrs.id)
  }
  for (const mark of node.marks||[]) if (Object.values(plain(mark?.attrs)).some(value=>typeof value==='string' && !fine.test(value)))
    throw new Error('This test has text formatting that cannot be used.')
  if (Array.isArray(node.content)) next.content=node.content.map(child=>cleanNode(child,seen,deeper))
  return next
}
export function cleanDoc(raw) {
  const doc=schema.nodeFromJSON(cleanNode(raw,new Set()))
  if (doc.type.name!=='doc') throw new Error('This test cannot be read.')
  doc.check()
  const {type,content}=doc.toJSON()
  return {type,content}
}
/** @returns {any[][]} */
const cleanBand=band=>emptyBand().map((_,index)=>(Array.isArray(band?.[index])?band[index]:[]).flatMap(/** @returns {any[]} */item=>
  typeof item==='string' ? [item.slice(0,300)] : ['page','pages','title','date'].includes(item?.field) ? [{field:item.field}] : []).slice(0,20))
/** Everything a test is, with the usual value for what is missing. Throws when the document cannot be read. */
export function clean(raw) {
  const page=plain(raw?.page),style=plain(raw?.style),usual=defaultStyle(),edge=key=>number(page[key],0,288,72)
  return {
    id:words(raw?.id,80)||newId(),title:words(raw?.title,200).trim()||'Untitled test',updated:number(raw?.updated,0,8.64e15,Date.now()),
    page:{paper:choice(page.paper,Object.keys(papers),'Letter'),landscape:page.landscape===true,
      top:edge('top'),right:edge('right'),bottom:edge('bottom'),left:edge('left'),header:cleanBand(page.header),footer:cleanBand(page.footer),onFirst:page.onFirst!==false},
    style:{font:choice(style.font,fonts,usual.font),size:number(style.size,6,36,usual.size),
      numbering:usual.numbering.map((pattern,index)=>/%[1aAiI]/.test(style.numbering?.[index]||'') ? style.numbering[index].slice(0,20) : pattern),
      boldNumbers:style.boldNumbers===true,boldMarks:style.boldMarks===true,
      marks:/[%#]/.test(style.marks||'') ? style.marks.slice(0,20) : usual.marks,markPlace:choice(style.markPlace,['right','end','line','none'],usual.markPlace),
      questionGap:number(style.questionGap,0,200,usual.questionGap),partGap:number(style.partGap,0,200,usual.partGap)},
    doc:cleanDoc(raw?.doc),
  }
}
/** The document that is written in, which has everything about the test on it. */
export const toDoc=({title,page,style,doc})=>schema.nodeFromJSON({...doc,attrs:{title,page,style}})
/** The same test again, ready to be saved. */
export function fromDoc(doc,id,updated=Date.now()) {
  const {attrs:{title,page,style},type,content}=doc.toJSON()
  return {id,title,updated,page,style,doc:{type,content}}
}
export const writeFile=({title,page,style,doc})=>JSON.stringify({format,version,title,page,style,doc})
export function readFile(source) {
  let raw
  try {raw=JSON.parse(source)} catch {throw new Error('This is not a QEDraft file.')}
  if (raw?.format!==format) throw new Error('This is not a QEDraft file.')
  if (raw.version!==version) throw new Error(raw.version<version ? 'This file is from an earlier version of QEDraft, and this version cannot open it.' : 'This file is from a newer version of QEDraft. Reload the page to get that version.')
  return clean({...raw,id:'',updated:undefined})
}
