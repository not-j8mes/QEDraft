import { Editor, getSchema, Node } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TextStyleKit } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import { DOMSerializer } from '@tiptap/pm/model'
import { fonts } from './model.js'

export const runningKeys=['header','footer','firstHeader','firstFooter']
export const runningPositions=['Left','Centre','Right']
const alignment=['left','center','right']
const fieldLabels={course:'Course code',title:'Test title',date:'Date'}
const numberLabel=node=>node.attrs.format==='total'?'Page X of Y':'Page number'
function tokenView(label) {
  return ({node,editor,getPos})=>{
    const dom=document.createElement('span')
    dom.className='running-token'
    dom.contentEditable='false'
    const text=document.createElement('span')
    // Where the words are written on the page itself, it says what will print there.
    text.textContent=editor.options.editorProps.shown?.(node)||label(node)
    const remove=document.createElement('button')
    remove.type='button'
    remove.tabIndex=-1
    remove.className='running-token-remove'
    remove.setAttribute('aria-label','Remove '+label(node))
    remove.textContent='×'
    remove.onpointerdown=event=>event.preventDefault()
    remove.onclick=event=>{
      event.preventDefault()
      const pos=getPos()
      if (typeof pos==='number') editor.chain().focus().deleteRange({from:pos,to:pos+node.nodeSize}).run()
    }
    dom.append(text,remove)
    return {dom,stopEvent:event=>remove.contains(event.target)}
  }
}
const PageNumber=Node.create({
  name:'pageNumber',inline:true,group:'inline',atom:true,
  addAttributes:()=>({format:{default:'number',parseHTML:node=>node.dataset.pageFormat||'number',renderHTML:attrs=>({'data-page-format':attrs.format})}}),
  parseHTML:()=>[{tag:'span[data-page-number]'}],
  renderHTML:({HTMLAttributes,node})=>['span',{...HTMLAttributes,'data-page-number':'',contenteditable:'false'},numberLabel(node)],
  addNodeView:()=>tokenView(numberLabel),
})
const RunningField=Node.create({
  name:'runningField',inline:true,group:'inline',atom:true,
  addAttributes:()=>({kind:{default:'title',parseHTML:node=>node.dataset.runningField,renderHTML:attrs=>({'data-running-field':attrs.kind})}}),
  parseHTML:()=>[{tag:'span[data-running-field]'}],
  renderHTML:({HTMLAttributes,node})=>['span',{...HTMLAttributes,contenteditable:'false'},fieldLabels[node.attrs.kind]||'Test title'],
  addNodeView:()=>tokenView(node=>fieldLabels[node.attrs.kind]||'Test title'),
})
function extensions() {
  return [
    StarterKit.configure({
      blockquote:false, bulletList:false, orderedList:false, listItem:false,
      codeBlock:false, heading:false, horizontalRule:false, link:false, dropcursor:false,
    }),
    TextStyleKit,TextAlign.configure({types:['paragraph']}),PageNumber,RunningField,
  ]
}
const schema=getSchema(extensions())
const serializer=DOMSerializer.fromSchema(schema)
const blank={type:'doc',content:[{type:'paragraph'}]}
const textDoc=value=>value ? {
  type:'doc',content:value.split('\n').map(text=>({type:'paragraph',...(text?{content:[{type:'text',text}]}:{})})),
} : blank
const numberDoc={type:'doc',content:[{type:'paragraph',content:[{type:'pageNumber'}]}]}
function normalized(value) {
  if (!value || value.type!=='doc') return blank
  try {
    const doc=schema.nodeFromJSON(value)
    doc.check()
    if (doc.content.size>3500) return blank
    doc.descendants(node=>{
      if (node.type.name==='paragraph' && ![null,'left','center','right','justify'].includes(node.attrs.textAlign)) throw new Error()
      for (const mark of node.marks) {
        if (mark.type.name==='textStyle' && Object.values(mark.attrs).some(value=>
          value!==null && (typeof value!=='string' || !/^[\w (),.%#-]{1,100}$/.test(value)))) throw new Error()
      }
    })
    return doc.toJSON()
  } catch { return blank }
}
const lineOf={header:'firstHeaderDivider',footer:'firstFooterDivider'}
export function cleanRunning(raw) {
  if (!raw || typeof raw!=='object') return null
  const distance=(value,fallback)=>Number.isFinite(value) ? Math.max(0,Math.min(192,value)) : fallback
  return {
    differentFirst:raw.differentFirst===true,
    headerDistance:distance(raw.headerDistance,36),
    footerDistance:distance(raw.footerDistance,36),
    headerDivider:raw.headerDivider===true,footerDivider:raw.footerDivider===true,
    // Older tests have one choice for every page, so their first page keeps it.
    firstHeaderDivider:(raw.firstHeaderDivider??raw.headerDivider)===true,firstFooterDivider:(raw.firstFooterDivider??raw.footerDivider)===true,
    // The font and size of the words that have none of their own. 'test' follows the questions.
    font:raw.font==='test'||fonts.includes(raw.font)?raw.font:'Arial',
    size:Number.isFinite(raw.size)?Math.max(6,Math.min(36,raw.size)):9,
    pageOverrides:Object.fromEntries(Object.entries(raw.pageOverrides||{}).filter(([key,value])=>/^\d{1,4}$/.test(key)&&value&&typeof value==='object').map(([key,value])=>[key,{
      ...['header','footer'].reduce((out,region)=>{if(['hidden','custom'].includes(value[region]))out[region]=value[region];if(Array.isArray(value[region+'Content']))out[region+'Content']=value[region+'Content'].slice(0,3).map(normalized);return out},{}),
      ...(value.divider==='hidden'||value.divider==='custom'?{divider:value.divider}:{}),
      ...['header','footer'].reduce((out,region)=>{const mode=value[region+'DividerMode'];if(mode==='hidden'||mode==='custom')out[region+'DividerMode']=mode;out[region+'Divider']=value[region+'Divider']===true;return out},{}),
    }])),
    ...Object.fromEntries(runningKeys.map(key=>[key,runningPositions.map((_,index)=>normalized(raw[key]?.[index]))])),
  }
}
export function customRunningCells(values) {
  return [0,1,2].map(index=>{
    const text=String(values[index]||'')
    const content=[]
    const pattern=/\{\{(page|pages|course|title|date)\}\}/ig
    let cursor=0
    for(const match of text.matchAll(pattern)) {
      if(match.index>cursor) content.push({type:'text',text:text.slice(cursor,match.index)})
      content.push(match[1].toLowerCase()==='page'||match[1].toLowerCase()==='pages'?{type:'pageNumber',attrs:{format:match[1].toLowerCase()==='pages'?'total':'number'}}:{type:'runningField',attrs:{kind:match[1].toLowerCase()}})
      cursor=match.index+match[0].length
    }
    if(cursor<text.length)content.push({type:'text',text:text.slice(cursor)})
    return {type:'doc',content:[{type:'paragraph',...(content.length?{content}: {})}]}
  })
}
export function runningSettings(page) {
  if (page.running) return page.running
  return {
    font:page.header||page.footer||page.numbers?'Arial':'test',size:9,firstHeaderDivider:false,firstFooterDivider:false,
    differentFirst:false,headerDistance:36,footerDistance:36,headerDivider:false,footerDivider:false,
    header:[textDoc(page.header),blank,blank],
    footer:[textDoc(page.footer),blank,page.numbers?numberDoc:blank],
    firstHeader:[blank,blank,blank],firstFooter:[blank,blank,blank],
  }
}
export function withNumbers(cells,enabled,format='number') {
  let found=false
  const clean=structuredClone(cells)
  for (const cell of clean) for (const p of cell.content) {
    p.content=(p.content||[]).flatMap(node=>{
      if (node.type!=='pageNumber') return [node]
      found=true
      return enabled?[{...node,attrs:{...node.attrs,format}}]:[]
    })
  }
  if (enabled && !found) {
    const right=clean[2].content.at(-1)
    right.content ||= []
    if (right.content.length) right.content.push({type:'text',text:' '})
    right.content.push({type:'pageNumber',attrs:{format}})
  }
  return clean
}
/** What the words look like that have no font or size of their own. Nothing is said about the usual. */
export const runningStyle=({font='Arial',size=9})=>({
  ...(font==='Arial'?{}:{fontFamily:(font==='test'?'var(--assessment-font, Arial)':font)+', sans-serif'}),
  ...(size===9?{}:{fontSize:size+'pt'}),
})
export function runningRegion(running,region,pageNumber,fields={}) {
  const override=running.pageOverrides?.[pageNumber]
  if (override?.[region]==='hidden') { const hidden=document.createElement('div'); hidden.className='running '+region; hidden.hidden=true; return hidden }
  const key=pageNumber===1 && running.differentFirst ? (region==='header'?'firstHeader':'firstFooter') : region
  const cells=override?.[region]==='custom'&&Array.isArray(override[region+'Content'])?override[region+'Content']:running[key]
  if (key!==region) running={...running,[region+'Divider']:running[lineOf[region]]??running[region+'Divider']}
  const dividerMode=override?.[region+'DividerMode']||override?.divider
  if (dividerMode==='hidden') running={...running,[region+'Divider']:false}
  if (dividerMode==='custom') running={...running,[region+'Divider']:override[region+'Divider']===true}
  const result=document.createElement('div')
  result.className='running '+region
  result.dataset.divider=String(running[region+'Divider']===true)
  Object.assign(result.style,runningStyle(running))
  result.style.setProperty('--edge-distance',running[region+'Distance']+'px')
  const filled=cells.map(cell=>cell.content.some(p=>p.content?.length))
  // Words in the middle are in the middle of the page, also when there are words on one side only.
  result.style.gridTemplateColumns=filled[1] && filled[0]!==filled[2] ? '1fr auto 1fr' : filled.map(has=>has?'1fr':'0fr').join(' ')
  cells.forEach((cell,index)=>{
    const slot=document.createElement('div')
    slot.className='running-slot'
    slot.style.textAlign=alignment[index]
    const doc=schema.nodeFromJSON(cell)
    slot.append(serializer.serializeFragment(doc.content))
    slot.querySelectorAll('[data-page-number]').forEach(number=>{number.textContent=number.dataset.pageFormat==='total'?`Page ${pageNumber} of ${fields.pageCount||1}`:String(pageNumber)})
    slot.querySelectorAll('[data-running-field]').forEach(token=>{token.textContent=fields[token.dataset.runningField]||''})
    result.append(slot)
  })
  if (!running[region+'Divider'] && cells.every(cell=>cell.content.every(p=>!p.content?.length))) result.hidden=true
  return result
}
/** @param {any} host @param {any} content @param {string} label @param {()=>void} [onFocus] @param {(node:any)=>string} [shown] What a page number or a field says on this page. */
export function createRunningEditor(host,content,label,onFocus=()=>{},shown=undefined) {
  const editor=new Editor({
    element:host,extensions:extensions(),content,
    editorProps:/** @type {any} */({attributes:{role:'textbox','aria-multiline':'true','aria-label':label},shown}),
    onFocus,
  })
  return editor
}
