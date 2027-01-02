// Any file with a test in it, read as lines that the questions are then found in.
import {tableOf} from '../edit/recognize.js'
import {pictureSource} from '../images.js'
import {defaultPage,fonts,freshTest,papers} from '../model/file.js'
import {arrange} from './arrange.js'
import {isDoc,readDoc} from './doc.js'
import {readDocx,widthOf} from './docx.js'
import {readPdf} from './pdf.js'

export const readable='.docx,.doc,.pdf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const limit=60_000_000

/** Plain words of an old document as the rows that the other readers give. @returns {import('./arrange.js').Reading} */
function plainRows({text,missed}) {
  const rows=[],size=12,wide=540
  let y=0
  for (const line of text.split('\n')) {
    const segs=[]
    let x=0
    for (const [piece] of line.replace(/\$/g,'\\$').matchAll(/\t| {4,}|(?:(?! {4,})[^\t])+/g)) {
      const w=widthOf(piece,size)
      if (piece.trim()) segs.push({x,w,text:piece.trim()})
      x=piece==='\t' ? (Math.floor((x+1)/36)+1)*36 : x+w
    }
    const height=14.6*Math.max(1,Math.ceil((segs.length===1 ? segs[0].w : 1)/wide-.15))
    if (segs.length) rows.push({top:y,bottom:y+height,page:0,segs})
    y+=height
  }
  return {rows,end:y,wide,missed:missed?['object']:[],size,font:'',page:null}
}
/** @param {File} file @param {{progress?:(page:number,count:number)=>void}} [options] */
export async function readTestFile(file,{progress}={}) {
  if (file.size>limit) throw new Error('This file is too large to read. The most is 60 MB.')
  const bytes=new Uint8Array(await file.arrayBuffer()),starts=text=>[...text].every((letter,index)=>bytes[index]===letter.charCodeAt(0))
  // What is inside counts, because files are often named wrongly.
  const kind=starts('PK') ? 'docx' : isDoc(bytes) ? 'doc' : new TextDecoder('latin1').decode(bytes.subarray(0,1024)).includes('%PDF-') ? 'pdf' : ''
  if (!kind) throw new Error(bytes.length ? 'This is not a Word document or a PDF. Choose a .docx, .doc or .pdf file.' : 'This file is empty.')
  /** @type {any} */
  const reading=kind==='docx' ? readDocx(bytes) : kind==='doc' ? plainRows(readDoc(bytes)) : await readPdf(bytes,progress)
  await settle(reading)
  const lines=arrange(reading.rows,reading.end),name=file.name.replace(/(?:\.(?:docx?|pdf))+$/i,'').trim()
  return {...reading,kind,name,lines,said:saidTotal([...reading.over||[],...lines]),make:(nodes,title)=>testOf({...reading,name},nodes,title)}
}

/** Pictures and tables in the form that a test keeps them in. */
async function settle(reading) {
  const drawn={at:0,canvas:null}
  for (const row of reading.rows) for (const seg of row.segs) {
    const {block}=seg
    if (block?.type==='table') seg.block=tableOf(block.rows)
    else if (block?.type==='image' || block?.type==='crop') {
      try {
        const blob=block.blob||await cut(reading,block,drawn)
        seg.block={type:'image',attrs:{src:await pictureSource(blob),alt:'',...block.attrs}}
      } catch {
        // One picture that cannot be read does not keep the rest of the test out.
        seg.block=undefined
        row.note='A picture here could not be read.'
      }
    }
  }
}
/** A part of a page of a PDF as a picture that is sharp on paper. */
async function cut(reading,{page,box},drawn) {
  const scale=3
  if (drawn.at!==page) Object.assign(drawn,{at:page,canvas:await reading.draw(page,scale)})
  const canvas=document.createElement('canvas'),x=Math.max(0,box.x-2),y=Math.max(0,box.y-2)
  canvas.width=Math.round(Math.min(drawn.canvas.width-x*scale,(box.w+4)*scale))
  canvas.height=Math.round(Math.min(drawn.canvas.height-y*scale,(box.h+4)*scale))
  canvas.getContext('2d').drawImage(drawn.canvas,x*scale,y*scale,canvas.width,canvas.height,0,0,canvas.width,canvas.height)
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('The picture could not be made.')),'image/png'))
}
/** The marks that the test says it is out of. @param {{text:string}[]} lines */
export function saidTotal(lines) {
  for (const {text} of lines.slice(0,14)) {
    if (/^(?:question\s*|q|[A-Z])?\d{1,2}\s*[.)]/i.test(text)) break
    const found=/(?:^|\s|_)\/\s*(\d{1,3})\s*(?:marks?)?\s*$|(?:total|score|marks)(?:\s*marks)?\s*[:=]?\s*(?:_+\s*)?\/?\s*(\d{1,3})\b|(?:^|[—–•|]|\s{3,})\s*(\d{1,3})\s*(?:marks|points|pts)\.?\s*$/i.exec(text)
    if (found) return Number(found[1]??found[2]??found[3])
  }
  return null
}
/** A test of its own around what was found, on the same paper as the file. @param {any} reading @param {any[]} nodes @param {string} title */
export function testOf(reading,nodes,title) {
  const name=(title||reading.name||'Untitled test').slice(0,200),test=freshTest(name),{page}=reading
  const content=test.doc.content.filter(node=>node.type!=='question').map(node=>node.type==='heading' ? {...node,content:[{type:'text',text:name}]} : node)
  const style={...test.style,size:Math.max(9,Math.min(16,Math.round(reading.size*2)/2)),font:fonts.find(font=>font===reading.font)||(/times|serif$|garamond|book|roman/i.test(reading.font||'') && !/sans/i.test(reading.font) ? 'Times New Roman' : /cambria/i.test(reading.font||'') ? 'Cambria' : /aptos|calibri|carlito/i.test(reading.font||'') ? 'Calibri' : 'Arial')}
  const setup=defaultPage()
  if (page) {
    const landscape=page.width>page.height,[w,h]=[page.width,page.height].map(value=>value*4/3).sort((a,b)=>a-b)
    const off=([wide,tall])=>Math.abs(wide-w)+Math.abs(tall-h)
    Object.assign(setup,{landscape,paper:Object.keys(papers).sort((a,b)=>off(papers[a])-off(papers[b]))[0],header:page.header,footer:page.footer,onFirst:page.onFirst})
    for (const edge of ['top','right','bottom','left']) setup[edge]=Math.max(36,Math.min(144,page[edge]))
  }
  return {title:name,page:setup,style,doc:{type:'doc',content:[...content,...nodes]}}
}
