// The lines of the title block, and the settings they are drawn from. A line can be changed in Test details, and it can
// be written over on the page. Both change the same settings, so neither loses what the other did.

const prefixes={teacher:'Teacher: ',className:'Class / period: ',time:'Time allowed: '}
const central=['assessmentTitle','subtitle','courseCode','courseName']
const usualTotal='Total marks: {total}'
const textNode=(text,marks)=>({type:'text',text,...(marks?.length?{marks}:{})})
/** The words of a line. A total that follows the questions is written {total}. */
const wordsOf=content=>(content||[]).map(item=>item.type==='text' ? item.text : item.type==='totalMarks' ? '{total}' : item.type==='tabCharacter' ? '\t' : '').join('')
const same=(a,b)=>a.replace(/\s+/g,' ').trim()===b.replace(/\s+/g,' ').trim()

function lineContent(item,totalPattern) {
  const value=String(item.value||'').trim(),marks=[]
  if (item.bold) marks.push({type:'bold'})
  if (item.underline) marks.push({type:'underline'})
  if (+item.size>=6) marks.push({type:'textStyle',attrs:{fontSize:item.size+'pt'}})
  if (item.key!=='marks') {
    const text=(item.plain ? '' : prefixes[item.key]||'')+value
    // Formatting of a few words, or an equation, is kept for as long as the line still says the same.
    return item.rich && same(wordsOf(item.rich),text) ? structuredClone(item.rich) : text ? [textNode(text,marks)] : []
  }
  const pattern=totalPattern?.includes('{total}') ? totalPattern : usualTotal
  if (item.linked && item.rich && same(wordsOf(item.rich),pattern)) return structuredClone(item.rich)
  if (!item.linked) return [textNode(pattern.replaceAll('{total}',()=>value),marks)]
  return pattern.split(/(\{total\})/).filter(Boolean).map(part=>part==='{total}'
    ? {type:'totalMarks',attrs:{size:Number(item.size)||0,bold:item.bold===true,...(item.underline?{underline:true}:{})}} : textNode(part,marks))
}
/** How one setting of the title prints, or null when it does not. */
export function titleNode(item,layout,totalPattern,keepEmpty=false) {
  const value=String(item.value||'').trim()
  if (!item.enabled || !value && !(item.key==='marks' && item.linked) && !keepEmpty) return null
  const auto=layout==='Compact' ? 'left' : item.key==='date' || item.key==='marks' ? 'right' : central.includes(item.key) ? 'center' : 'left'
  // Tests changed before December 2026 can hold an empty alignment, which means the usual place.
  const attrs={textAlign:!item.alignment || item.alignment==='auto' ? auto : item.alignment,qePart:'title'}
  const title=item.key==='assessmentTitle',content=value || item.key==='marks' ? lineContent(item,totalPattern) : []
  return {type:title?'heading':'paragraph',attrs:{...attrs,...(title?{level:1}:{})},...(content.length?{content}:{})}
}
/** Every line of the title in the order it prints, with the settings each one shows.
 * @param {any} design @param {boolean} [keepEmpty] Counts a line whose words are all deleted, while it is still being written.
 * @returns {{keys:string[][],block:any}[]} */
export function titleBlocks(design,keepEmpty=false) {
  const printable=design.items.map(item=>({item,block:titleNode(item,design.layout,design.totalPattern,keepEmpty)})).filter(({block})=>block)
  const find=key=>printable.find(({item})=>item.key===key)
  const course=find('courseCode'),heading=find('assessmentTitle')
  let joined=false
  if (course && heading && design.courseWithTitle) {
    heading.block.content=[...course.block.content||[],textNode('  ·  '),...heading.block.content||[]]
    printable.splice(printable.indexOf(course),1)
    joined=true
  }
  const lines=[]
  for (let index=0;index<printable.length;index++) {
    const {item,block}=printable[index],next=printable[index+1]
    const keys=item.key==='assessmentTitle' && joined ? ['courseCode','assessmentTitle'] : [item.key]
    if (design.studentDateSameRow!==false && design.layout!=='Stacked' && item.key==='student' && next?.item.key==='date') {
      lines.push({keys:[['student'],['date']],block:{type:'columns',attrs:{count:2,titleRow:true,letterWidth:true},content:[block,next.block]}})
      index++
    } else lines.push({keys:[keys],block})
  }
  return lines
}
const isLine=block=>block.attrs?.qePart==='title' || block.type==='columns' && block.attrs?.titleRow===true
/** The settings that a line of the title shows, or null when nobody can say. */
function keysAt(design,preface,first,child) {
  const count=preface.filter(isLine).length,nth=preface.slice(0,first).filter(isLine).length
  for (const keepEmpty of [false,true]) {
    const lines=titleBlocks(design,keepEmpty)
    if (lines.length===count) return lines[nth].keys[Math.max(0,child)]||null
  }
  return null
}
const markOf=(node,type)=>node.marks?.find(mark=>mark.type===type)
/** What the words of a line look like, when all of them look the same. */
function looksOf(content) {
  const words=content.filter(item=>item.type==='text' && item.text.trim())
  const size=node=>markOf(node,'textStyle')?.attrs?.fontSize||''
  const look=node=>JSON.stringify([Boolean(markOf(node,'bold')),Boolean(markOf(node,'underline')),size(node)])
  const known=(node)=>(node.marks||[]).every(mark=>['bold','underline'].includes(mark.type) ||
    mark.type==='textStyle' && Object.entries(mark.attrs||{}).every(([key,value])=>key==='fontSize' ? !value || /^[\d.]{1,3}pt$/.test(value) : !value))
  if (!words.length || content.some(item=>!['text','totalMarks'].includes(item.type)) || !words.every(known) || new Set(words.map(look)).size>1) return null
  return {bold:Boolean(markOf(words[0],'bold')),underline:Boolean(markOf(words[0],'underline')),size:size(words[0]).replace('pt','')}
}
function setLine(design,key,content) {
  const item=design.items.find(entry=>entry.key===key)
  if (!item) return
  const words=wordsOf(content),looks=looksOf(content),prefix=prefixes[key]
  delete item.rich
  if (looks) Object.assign(item,looks)
  else if (content.length) item.rich=structuredClone(content)
  if (!item.underline) delete item.underline
  if (key==='marks') {
    item.linked=words.includes('{total}')
    design.totalPattern=item.linked ? words.slice(0,80) : '{total}'
    item.value=item.linked ? item.value : words.trim()
    return
  }
  delete item.plain
  if (prefix && words.startsWith(prefix)) item.value=words.slice(prefix.length).trim()
  else {
    item.value=words.trim()
    if (prefix) item.plain=true
  }
}
/**
 * Changes one line of the title where it prints, and the settings it is drawn from.
 * @param {any} data The test. @param {{first:number,child:number}} place @param {any[]} content @param {string} [alignment]
 */
export function writeTitleLine(data,{first,child},content,alignment) {
  const row=data.preface[first],block=child<0 ? row : row.content[child],design=data.titleDesign
  const keys=design && !design.legacyPreface ? keysAt(design,data.preface,first,child) : null
  if (content.length) block.content=content
  else delete block.content
  const moved=alignment!==undefined && alignment!==block.attrs?.textAlign
  if (moved) block.attrs={...block.attrs,textAlign:alignment}
  data.titleFields ||= {}
  if (!keys) {
    // Lines nobody has settings for are only what they say. Settings drawn from older words would bring those back.
    if (design?.legacyPreface) delete data.titleDesign
    if (block.type==='heading') data.titleFields.assessmentTitle=wordsOf(content).trim()
    return
  }
  const words=wordsOf(content),middle=words.indexOf('  ·  ')
  if (keys.length===2 && middle<0) {
    design.courseWithTitle=false
    design.items.find(({key})=>key==='courseCode').enabled=false
    setLine(design,'assessmentTitle',content)
  } else if (keys.length===2) {
    setLine(design,'courseCode',[textNode(words.slice(0,middle))])
    setLine(design,'assessmentTitle',[textNode(words.slice(middle+5),content[0]?.marks)])
  } else setLine(design,keys[0],content)
  for (const key of keys) {
    const item=design.items.find(entry=>entry.key===key)
    if (moved) item.alignment=alignment||'auto'
    data.titleFields[key]=item.enabled ? item.value : ''
  }
}
/** Takes away lines that were left empty. @returns {boolean} Whether there were any. */
export function dropEmptyLines(data) {
  const design=data.titleDesign
  const emptied=(data.preface||[]).some(block=>isLine(block) && (block.type==='columns' ? block.content.some(cell=>!cell.content?.length) : !block.content?.length))
  if (!emptied) return false
  if (design && !design.legacyPreface) for (const item of design.items)
    if (item.enabled && !String(item.value||'').trim() && !(item.key==='marks' && item.linked)) item.enabled=false
  data.preface=data.preface.filter(block=>!isLine(block) || block.type==='columns' || block.content?.length)
  return true
}
