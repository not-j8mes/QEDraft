import { Editor, getSchema, Node } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TextStyleKit } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import { DOMSerializer } from '@tiptap/pm/model'

export const runningKeys=['header','footer','firstHeader','firstFooter']
export const runningPositions=['Left','Centre','Right']
const alignment=['left','center','right']
const PageNumber=Node.create({
  name:'pageNumber',inline:true,group:'inline',atom:true,
  parseHTML:()=>[{tag:'span[data-page-number]'}],
  renderHTML:()=>['span',{'data-page-number':'',contenteditable:'false'},'Page number'],
})
const RunningField=Node.create({
  name:'runningField',inline:true,group:'inline',atom:true,
  addAttributes:()=>({kind:{default:'title',parseHTML:node=>node.dataset.runningField,renderHTML:attrs=>({'data-running-field':attrs.kind})}}),
  parseHTML:()=>[{tag:'span[data-running-field]'}],
  renderHTML:({HTMLAttributes,node})=>['span',{...HTMLAttributes,contenteditable:'false'},node.attrs.kind==='course'?'Course code':'Test title'],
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
export function cleanRunning(raw) {
  if (!raw || typeof raw!=='object') return null
  const distance=(value,fallback)=>Number.isFinite(value) ? Math.max(0,Math.min(192,value)) : fallback
  return {
    differentFirst:raw.differentFirst===true,
    headerDistance:distance(raw.headerDistance,36),
    footerDistance:distance(raw.footerDistance,36),
    ...Object.fromEntries(runningKeys.map(key=>[key,runningPositions.map((_,index)=>normalized(raw[key]?.[index]))])),
  }
}
export function runningSettings(page) {
  if (page.running) return page.running
  return {
    differentFirst:false,headerDistance:36,footerDistance:36,
    header:[textDoc(page.header),blank,blank],
    footer:[textDoc(page.footer),blank,page.numbers?numberDoc:blank],
    firstHeader:[blank,blank,blank],firstFooter:[blank,blank,blank],
  }
}
function withNumber(cells,enabled) {
  const clean=cells.map(cell=>({
    ...cell,content:cell.content.map(p=>({...p,content:p.content?.filter(part=>part.type!=='pageNumber')})),
  }))
  if (enabled) {
    const right=clean[2].content.at(-1)
    if (!right || !right.content?.length) clean[2]=numberDoc
    else right.content=[...right.content,{type:'text',text:' '},{type:'pageNumber'}]
  }
  return clean
}
export function toggleNumbers(page) {
  const running=runningSettings(page)
  const hasNumber=running.footer.some(cell=>cell.content.some(p=>p.content?.some(part=>part.type==='pageNumber')))
  return {...running,footer:withNumber(running.footer,!hasNumber),firstFooter:withNumber(running.firstFooter,!hasNumber)}
}
export function runningRegion(running,region,pageNumber,fields={}) {
  const key=pageNumber===1 && running.differentFirst ? (region==='header'?'firstHeader':'firstFooter') : region
  const cells=running[key]
  const result=document.createElement('div')
  result.className='running '+region
  result.style.setProperty('--edge-distance',running[region+'Distance']+'px')
  result.style.gridTemplateColumns=cells.map(cell=>cell.content.every(p=>!p.content?.length) ? '0fr' : '1fr').join(' ')
  cells.forEach((cell,index)=>{
    const slot=document.createElement('div')
    slot.className='running-slot'
    slot.style.textAlign=alignment[index]
    const doc=schema.nodeFromJSON(cell)
    slot.append(serializer.serializeFragment(doc.content))
    slot.querySelectorAll('[data-page-number]').forEach(number=>{number.textContent=String(pageNumber)})
    slot.querySelectorAll('[data-running-field]').forEach(token=>{token.textContent=fields[token.dataset.runningField]||''})
    result.append(slot)
  })
  if (cells.every(cell=>cell.content.every(p=>!p.content?.length))) result.hidden=true
  return result
}
export function createRunningEditor(host,content,label,onFocus) {
  const editor=new Editor({
    element:host,extensions:extensions(),content,
    editorProps:{attributes:{role:'textbox','aria-multiline':'true','aria-label':label}},
    onFocus,
  })
  return editor
}
