import {formatMarks,totals} from './authoring.js'

// A line whose only job is to state the total, such as "/64 marks" or "Total marks: 64".
const statements=[/^([\s_]*\/\s*)(\d+(?:\.\d+)?)\s*marks\s*$/i,/^(\s*total\s+marks\s*:[\s_]*\/?\s*)(\d+(?:\.\d+)?)(?:\s*marks)?\s*$/i]
const plainText=node=>node.type==='text' ? node.text : node.type==='tabCharacter' ? '\t' : null
// A saved title design can hold the same line with its details in another order, or with empty ones left out.
const plain=(key,value)=>value && typeof value==='object' && !Array.isArray(value)
  ? Object.fromEntries(Object.entries(value).filter(([,item])=>item!=null).sort(([left],[right])=>left<right?-1:1)) : value
const sameContent=(left,right)=>JSON.stringify(left.content,plain)===JSON.stringify(right.content,plain)

// How the linked number looks in place of the typed one, or null when it could not look the same.
function numberStyle(marks=[]) {
  const style={size:0,bold:false}
  for (const {type,attrs} of marks) {
    if (type==='bold') {style.bold=true;continue}
    const set=Object.entries(attrs||{}).filter(([,value])=>value!=null && value!=='')
    if (type!=='textStyle' || set.some(([key,value])=>key!=='fontSize' || !/^\d+(\.\d+)?pt$/.test(value))) return null
    if (set.length) style.size=parseFloat(set[0][1])
  }
  return style
}
// Reads one paragraph. Anything besides plain text, including a total that is already linked, is left alone.
function readLine(block) {
  const texts=(block.content||[]).map(plainText)
  if (texts.includes(null)) return null
  const text=texts.join('')
  const match=statements.map(pattern=>text.match(pattern)).find(Boolean)
  if (!match) return null
  const from=match[1].length,to=from+match[2].length
  let start=0
  const run=texts.findIndex(part=>{
    if (from>=start && to<=start+part.length) return true
    start+=part.length
    return false
  })
  return {block,text,from,to,value:Number(match[2]),run,offset:from-start,style:run<0?null:numberStyle(block.content[run].marks)}
}
function coverLines(preface) {
  const lines=[]
  const visit=(nodes,path=[])=>(nodes||[]).forEach((node,index)=>{
    if (node.attrs?.qePart==='instructions') return
    const line=node.type==='paragraph' && readLine(node)
    if (line) lines.push({...line,path:[...path,index]})
    else if (!['paragraph','heading'].includes(node.type)) visit(node.content,[...path,index])
  })
  visit(preface)
  return lines
}
function linkedBlock({block,run,offset,from,to,style}) {
  const {text,...rest}=block.content[run]
  const pieces=[text.slice(0,offset),text.slice(offset+to-from)].map(part=>part?[{...rest,text:part}]:[])
  return {...block,content:[...block.content.slice(0,run),...pieces[0],{type:'totalMarks',attrs:{...style}},...pieces[1],...block.content.slice(run+1)]}
}
// The title settings can rebuild the cover, so they have to describe the same line. Null means they do not.
function linkedDesign(design,line) {
  if (!design) return undefined
  const item=design.items?.find(({key})=>key==='marks')
  if (!item?.enabled || item.linked) return null
  const linked={...design,totalPattern:line.text.slice(0,line.from)+'{total}'+line.text.slice(line.to),
    items:design.items.map(other=>other===item?{...item,linked:true}:other)}
  if (design.legacyPreface) {
    const blocks=(design.legacyBlocks||[]).filter(block=>sameContent(block,line.block))
    return blocks.length===1 ? {...linked,legacyBlocks:design.legacyBlocks.map(block=>block===blocks[0]?linkedBlock({...line,block}):block)} : null
  }
  const pattern=design.totalPattern?.includes('{total}') ? design.totalPattern : 'Total marks: {total}'
  return pattern.replaceAll('{total}',()=>String(item.value||'').trim())===line.text ? linked : null
}
/**
 * A typed total on the cover that no longer matches the questions. `link` is there only when the number can be
 * replaced without changing how the line looks or losing it to a later title change. Nothing is changed here.
 * @returns {{stated:number,total:number,line:string,link:null|{after:string,preface:any[],titleDesign:any}}|null}
 */
export function coverTotal(assessment) {
  const total=formatMarks(totals(assessment).total)
  const lines=coverLines(assessment.preface)
  const line=lines.find(({value})=>formatMarks(value)!==total)
  if (!line) return null
  const {value,text,from,to,path,style}=line
  const titleDesign=lines.length===1 && style ? linkedDesign(assessment.titleDesign,line) : null
  /** @type {(nodes:any[],path:any[])=>any[]} */
  const replace=(nodes,[index,...rest])=>nodes.map((node,place)=>place!==index ? node :
    rest.length ? {...node,content:replace(node.content,rest)} : linkedBlock(line))
  return {stated:value,total,line:text,link:titleDesign===null ? null :
    {after:text.slice(0,from)+total+text.slice(to),preface:replace(assessment.preface,path),titleDesign}}
}
// The line of a cover that already has a linked total, with a place for the number.
export function linkedPattern(preface) {
  const texts=(preface||[]).filter(node=>node.content?.some(part=>part.type==='totalMarks'))
    .map(node=>node.content.map(part=>part.type==='totalMarks'?'{total}':plainText(part)??'').join(''))
  return texts[0]||''
}
