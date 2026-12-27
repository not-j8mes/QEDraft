import keyStyles from './answer-print.css?inline'
import {element} from './dom.js'
import {prepareGraphic} from './graphics.js'
import {loadMath} from './math-runtime.js'
import {marksText} from './mark-controls.js'
import {pageSizes} from './model.js'

const longestWait=10_000
const margin=.6
export const keyHeading='Teacher answer key'

// The page's own rules for drawing maths, with addresses that also work inside the frame. Nothing else is taken.
function mathRules() {
  const rules=[]
  for (const sheet of document.styleSheets) {
    let found
    try {found=[...sheet.cssRules]} catch {continue}
    const base=sheet.href||document.baseURI
    for (const rule of found) {
      if (rule instanceof CSSFontFaceRule || rule instanceof CSSStyleRule && rule.selectorText.includes('.ML__'))
        rules.push(rule.cssText.replace(/url\("?([^")]+)"?\)/g,(_,address)=>`url("${new URL(address,base).href}")`))
    }
  }
  return rules.join('\n')
}
// Draws an answer the way the app shows it, then keeps only what belongs on paper.
function drawAnswer(content,createViewer) {
  const host=document.createElement('div')
  const viewer=createViewer(host,content)
  try {
    const drawn=/** @type {any} */(viewer.view.dom.cloneNode(true))
    drawn.querySelectorAll('.ProseMirror-separator,.ProseMirror-trailingBreak,.pagination-gap,.pagination-line').forEach(node=>node.remove())
    for (const image of drawn.querySelectorAll('img')) {
      if (image.dataset.remoteSrc || !image.getAttribute('src')) image.replaceWith(element('span','',`[Picture hidden${image.alt?': '+image.alt:''}]`))
    }
    for (const node of drawn.querySelectorAll('*')) {
      for (const {name} of [...node.attributes]) if (/^on|^(contenteditable|draggable|spellcheck|tabindex)$/i.test(name)) node.removeAttribute(name)
    }
    return [...drawn.childNodes]
  } finally {viewer.destroy()}
}
/** @param {{title:string,total:string,rows:any[],createViewer:(host:any,content:any)=>any}} key */
function drawKey({title,total,rows,createViewer}) {
  const table=element('table'),head=element('thead'),body=element('tbody')
  // The heading spans the table, so the widths have to be given apart from it.
  const widths=element('colgroup')
  widths.append(element('col','key-place'),element('col','key-marks'),element('col'))
  const heading=element('tr'),columns=element('tr','key-columns')
  const name=element('th','key-title')
  name.colSpan=3
  const missing=rows.filter(row=>row.state!=='answered').length
  name.append(element('strong','',keyHeading),`${title} · ${marksText(total)}`+(missing?` · ${missing} of ${rows.length} answers missing`:''))
  heading.append(name)
  for (const label of ['Question','Marks','Answer']) {
    const cell=element('th','',label)
    cell.scope='col'
    columns.append(cell)
  }
  head.append(heading,columns)
  for (const row of rows) {
    const line=element('tr'),answer=element('td')
    if (row.state==='missing') answer.append(element('p','key-missing','Answer missing'))
    else {
      if (row.state==='unfinished') answer.append(element('p','key-missing','An equation is not finished'))
      answer.append(...drawAnswer(row.answer,createViewer))
    }
    line.append(element('td','',row.reference),element('td','',row.marked?marksText(row.marks):row.unmarked?'No marks':'Marks needed'),answer)
    body.append(line)
  }
  table.append(widths,head,body)
  return table
}
async function assetsFor(rows) {
  const waiting=[]
  const visit=node=>{
    if (node.type?.startsWith('equation')) waiting.push(loadMath())
    if (node.type==='diagram') waiting.push(prepareGraphic(node.attrs))
    node.content?.forEach(visit)
  }
  for (const row of rows) visit(row.answer)
  await Promise.all(waiting)
}

/**
 * Puts the key in a document of its own, ready to print. The student pages are never touched, and printing them
 * never includes this frame. `finished` runs once after the print window closes.
 * @param {{title:string,total:string,rows:any[],paper:string,orientation:string,font:string,createViewer:any,finished:()=>void}} key
 */
export function prepareKey({paper,orientation,font,finished,...key}) {
  /** @type {any} */
  const frame=element('iframe')
  let over=false,printing=false,timer
  const remove=()=>{
    over=true
    clearTimeout(timer)
    frame.remove()
  }
  const size=[...pageSizes[paper]]
  if (orientation==='Landscape') size.reverse()
  const [width,height]=size
  const build=async()=>{
    await assetsFor(key.rows)
    if (over) return
    frame.title=`${keyHeading} for printing`
    frame.setAttribute('sandbox','allow-same-origin allow-modals')
    frame.setAttribute('aria-hidden','true')
    frame.tabIndex=-1
    // Far off screen, but at its real width so it can be measured.
    frame.style.cssText=`position:fixed;top:0;left:-20000px;border:0;visibility:hidden;width:${width-2*margin*96}px;height:${height}px`
    frame.srcdoc='<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body></body></html>'
    const loaded=new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}))
    document.body.append(frame)
    await loaded
    if (over) return
    /** @type {Document} */
    const page=frame.contentDocument
    page.title=`${key.title} - ${keyHeading}`
    const style=page.createElement('style')
    style.textContent=`${mathRules()}\n${keyStyles}\n@page { size: ${width/96}in ${height/96}in; margin: ${margin}in; }`
    page.head.append(style)
    page.body.style.fontFamily=font
    page.body.append(page.importNode(drawKey(key),true))
    await Promise.all([...page.images].map(image=>image.decode().catch(()=>image.replaceWith(`[Picture missing${image.alt?': '+image.alt:''}]`))))
    // Asking for the size starts the fonts, and the widths below depend on them.
    page.body.getBoundingClientRect()
    await page.fonts.ready
    if (over) return
    for (const math of page.querySelectorAll(':is(.equation-inline,.equation-block) > .ML__latex')) {
      const room=math.closest('td')?.getBoundingClientRect().width-16
      const wide=math.getBoundingClientRect().width
      if (wide>room) /** @type {any} */(math).style.zoom=String(room/wide)
    }
    for (const row of page.querySelectorAll('tbody > tr')) row.classList.toggle('key-long',row.getBoundingClientRect().height>height-2*margin*96-110)
    // Printing the student test also tells this frame about it, and that must not use up the key.
    frame.contentWindow.addEventListener('afterprint',()=>{
      if (!printing) return
      printing=false
      setTimeout(()=>{
        if (over) return
        remove()
        finished()
      })
    })
  }
  const ready=Promise.race([build(),new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error('Preparing the key took too long.')),longestWait)
  })]).then(()=>clearTimeout(timer),error=>{remove();throw error})
  return {ready,remove,print() {
    if (over || printing) return
    printing=true
    try {frame.contentWindow.print()}
    catch (error) {printing=false;throw error}
  }}
}
