// Reads the questions of a test out of pasted words: numbers, parts, choices, marks and maths. What it finds is a plain list
// that is shown for review before any of it goes into the test, so a guess that is wrong can be put right.
import {newId} from '../model/file.js'
import {symbolLatex} from './symbols.js'

/** @typedef {'title'|'skip'|'words'|'section'|'question'|'part'|'subpart'|'choice'|'more'} Kind */
/** `words` has its maths between dollar signs. @typedef {{kind:Kind,words:string,marks:number|null,lines:number,note:string,beside?:boolean,blocks?:any[],page?:number,format?:string,start?:number}} Item */

// Maths in a sentence ------------------------------------------------------------
const functions='arcsin|arccos|arctan|sin|cos|tan|sec|csc|cot|log|ln|lim|sqrt'
/** The letter of a variable can touch the name of a function, but “cost” and “tank” are words. */
const alone='(?![a-w]|[a-z]{2})'
const notMath=new Set('is it in of on or to as at be by do if an am we he me my no so up us go hi ok vs cm mm km kg mg ml dl ft hr yd lb oz pm st nd rd th'.split(' '))
const rates=/^(m|km|cm|mm|ft|mi|kg|g|l|mol)\/(s|h|hr|min|m|l|cm|kg|mol)(\^?[23]|[²³])?$/i
const allowed=/^(?:[A-Za-z0-9.+\-−*/=<>≤≥≠≈±×÷·√∛()[\]|∘²³¹⁰⁴-⁹⁺⁻ⁿᵃᵇᵈᵉᵏᵐᵗˣʸ₀-₉αβγδθλμπρσφωΔΣΩ°∞'′%]|[\^_](?:\{[^{}]*\})?)+$/
const tex=/^[^\s$]*\\[a-zA-Z]+[^\s$]*$/
const inked=/[\^√∛∘²³¹⁰⁴-⁹ⁿᵃᵇᵈᵉᵏᵐᵗˣʸ₀-₉≤≥≠≈±×÷∞πθαβγδλμρσφωΔΣΩ°]|sqrt|<=|>=|\\[a-zA-Z]+/
function mathy(token) {
  if (tex.test(token)) return true
  if (!allowed.test(token) || rates.test(token) || /^\d+\/\d+\/\d+$/.test(token) || /^[-*.'′|]{2,}$/.test(token)) return false
  if (/__/.test(token)) return false
  return !(token.replace(new RegExp(`(?<![A-Za-z])(?:${functions})(?:${alone}|(?=[xyz](?:${functions})))|(?<=(?:${functions})[a-z])(?:${functions})${alone}`,'g'),' ').match(/[A-Za-z]{2,}/g)||[]).some(word=>word.length>2 || notMath.has(word.toLowerCase()) || /[A-Z]/.test(word))
}
const operator=/^(?:[+\-−*/=<>≤≥≠≈±×÷·∘]|<=|>=)$/
const isMaths=run=>{
  if (/^a\(n\)$/i.test(run) || /^(?:T\s*\/\s*F|Y\s*\/\s*N)$/.test(run)) return false
  return inked.test(run) || /\S\s*[=<>]\s*\S/.test(run) || /[A-Za-z0-9)\]]\s*[+*/]\s*[A-Za-z0-9([]/.test(run) || /[A-Za-z0-9)]\s+[-−]\s+[A-Za-z0-9(]/.test(run) ||
    /(^|[^A-Za-z])\d*[a-z]\)?[-−]\d/.test(run) || /\d[xyzn](?![A-Za-z])/.test(run) || /^-?[A-Za-z]\([A-Za-z0-9]\)$/.test(run) || new RegExp(`(?<![A-Za-z])(?:${functions})${alone}[\\s_^]*[(A-Za-z0-9]`).test(run)
}
const count=(text,sign)=>text.split(sign).length-1

/** Text that was typed as maths, as LaTeX. */
export function toLatex(source) {
  let text=source.replace(/[−–]/g,'-').trim()
  const group='\\{(?:[^{}]|\\{[^{}]*\\})*\\}'
  if (!/\\[a-zA-Z]/.test(text)) {
    const small=(signs,plain)=>found=>[...found].map(sign=>plain[signs.indexOf(sign)]).join('')
    const up=small('⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿᵃᵇᵈᵉᵏᵐᵗˣʸ','0123456789+-nabdekmtxy'),down=small('₀₁₂₃₄₅₆₇₈₉','0123456789')
    text=text.replace(/[⁰¹²³⁴-⁹⁺⁻ⁿᵃᵇᵈᵉᵏᵐᵗˣʸ]+/g,found=>`^{${up(found)}}`).replace(/[₀-₉]+/g,found=>`_{${down(found)}}`)
      .replace(/([\^_])\(([^()]*)\)/g,'$1{$2}').replace(/([\^_])(-?(?:\d+(?:\.\d+)?|[A-Za-zθπ]))/g,'$1{$2}')
      .replace(/(√|∛|sqrt)\s*(\((?:[^()]|\([^()]*\))*\)|\d+(?:\.\d+)?|[A-Za-z])/g,(_,sign,of)=>`\\sqrt${sign==='∛'?'[3]':''}{${of.startsWith('(') ? of.slice(1,-1) : of}}`)
    const piece=`(?:\\\\sqrt(?:\\[3\\])?${group}|[A-Za-z0-9.πθαβ]|[\\^_]${group})`,atom=`(?:${piece}*\\((?:[^()]|\\([^()]*\\))*\\)(?:\\^${group})?|${piece}+)`
    const bare=part=>/^\((?:[^()]|\([^()]*\))*\)$/.test(part) ? part.slice(1,-1) : part
    text=text.replace(new RegExp(`(${atom})\\s*/\\s*(${atom})`,'g'),(_,a,b)=>`\\frac{${bare(a)}}{${bare(b)}}`)
      .replace(new RegExp(`(?<![A-Za-z\\\\])(${functions.replace('|sqrt','')})${alone}`,'g'),'\\$1 ').replace(/%/g,'\\%').replace(/\*/g,'×')
  }
  return text.replace(/<=/g,'≤').replace(/>=/g,'≥').replace(/[^ -~]/g,sign=>symbolLatex[sign] ? symbolLatex[sign]+' ' : sign).replace(/\s+/g,' ').replace(/ (?=[}^_)])/g,'').trim()
}

const written=/\\\$|\$\$([^$]+)\$\$|\\\[(.+?)\\\]|\\\((.+?)\\\)|\$(?=\S)((?:[^$\\\n]|\\[^\n])+?)(?<=\S)\$(?!\d)/g
/** Words with maths between dollar signs, in pieces. A price is not maths. @returns {{text?:string,latex?:string}[]} */
export function pieces(words) {
  const found=[]
  let from=0
  const plain=text=>{if (text) found.at(-1)?.text!==undefined ? found.at(-1).text+=text : found.push({text})}
  for (const match of words.matchAll(written)) {
    plain(words.slice(from,match.index))
    const latex=(match[1]??match[2]??match[3]??match[4])?.trim()
    if (latex) found.push({latex})
    else plain(match[0]==='\\$' ? '$' : match[0])
    from=match.index+match[0].length
  }
  plain(words.slice(from))
  return found
}
/** The opposite of `pieces`. Dollar signs of the words themselves are only marked when they could be taken for maths. */
function write(list) {
  const join=safe=>list.map(({text,latex})=>latex===undefined ? safe ? text.replace(/\$/g,'\\$') : text : `$${latex}$`).join(''),simple=join(false)
  return JSON.stringify(pieces(simple))===JSON.stringify(list) ? simple : join(true)
}
const reaching=/(?:^|(?<=\s))(?:\S+\s+)*?\S*$/
/** Joins what was typed right beside an equation to it, such as the “y =” before a fraction. */
function joinUp(list) {
  const joins=text=>/[+\-−*/=<>≤≥≠≈±×÷·(]\s*$/.test(text) || /[A-Za-z0-9)\]]$/.test(text),goesOn=text=>/^\s*[+\-−*/=<>≤≥≠≈±×÷·]|^\s?\((?![A-Za-z]{2})/.test(text) || /^(?:[\^_()\]]|[A-Za-z0-9])/.test(text)
  const out=[...list.map(item=>({...item}))]
  out.forEach((item,index)=>{
    if (item.latex===undefined) return
    const before=out[index-1],after=out[index+1]
    if (before?.text && !before.text.endsWith('\n') && reaching.test(before.text) && joins(before.text)) {
      const tokens=before.text.split(/(\s+)/)
      let at=tokens.length
      while (at>0 && (!tokens[at-1].trim() && !/\n| {3,}|\t/.test(tokens[at-1]) || mathy(tokens[at-1]) && !/^[a-z]\)$/.test(tokens[at-1]))) at--
      while (at<tokens.length && !tokens[at].trim()) at++
      const taken=tokens.slice(at).join('')
      if (taken && !/^\(?[A-Za-z0-9]{1,2}\)?\s+$/.test(taken)) {before.text=tokens.slice(0,at).join('');item.latex=toLatex(taken)+' '+item.latex}
    }
    if (after?.text && goesOn(after.text)) {
      const tokens=after.text.split(/(\s+)/)
      let at=0
      while (at<tokens.length && (!tokens[at].trim() && !/\n| {3,}|\t/.test(tokens[at]) || mathy(tokens[at].replace(/[.,;:?!]+$/,'')))) {at++;if (/[.,;:?!]$/.test(tokens[at-1])) break}
      while (at && !tokens[at-1].trim()) at--
      let taken=tokens.slice(0,at).join('')
      // A bracket that was opened in the words also closes there.
      for (let cut;count(item.latex+taken,')')>count(item.latex+taken,'(') && (cut=taken.lastIndexOf(')'))>=0;) {tokens.splice(0,at,taken.slice(0,cut),taken.slice(cut));at=1;taken=taken.slice(0,cut)}
      const end=/[.,;:?!]*$/.exec(taken)[0],words=taken.slice(0,taken.length-end.length)
      if (words) {after.text=end+tokens.slice(at).join('');item.latex+=' '+toLatex(words)}
    }
  })
  return out.filter(item=>item.latex!==undefined || item.text)
}
/** Puts dollar signs around what looks like maths in a line of words. */
function markLine(line) {
  const tokens=line.split(/(\s+)/),out=[]
  let run=[]
  const flush=()=>{
    if (!run.length) return
    let before='',after=''
    const take=run
    run=[]
    // A minus at the very start belongs to what follows it.
    while (take.length && (operator.test(take[0].trim()) && !(/^[-−]$/.test(take[0]) && take.length>2 && !out.some(item=>item.text?.trim())) || !take[0].trim())) before+=take.shift()
    while (take.length && (operator.test(take.at(-1).trim()) || !take.at(-1).trim())) after=take.pop()+after
    let words=take.join('')
    while (words.startsWith('(') && count(words,'(')>count(words,')')) {before+='(';words=words.slice(1)}
    while (words.endsWith(')') && count(words,')')>count(words,'(')) {after=')'+after;words=words.slice(0,-1)}
    const sound=count(words,'(')===count(words,')') && count(words,'{')===count(words,'}')
    out.push({text:before},words && sound && isMaths(words) ? {latex:toLatex(words)} : {text:words},{text:after})
  }
  for (let at=0;at<tokens.length;at+=2) {
    const token=tokens[at],gap=tokens[at+1]||'',core=token.replace(/[.,;:?!]+$/,''),tail=token.slice(core.length)
    if (!core || !mathy(core)) {flush();out.push({text:token+gap});continue}
    const last=run.findLast(item=>item.trim())
    // Two numbers or letters with nothing between them are not one expression: “x = 3 y = 4”.
    if (last && /[A-Za-z0-9)°²³]$/.test(last) && /^[A-Za-z0-9(√]/.test(core) && !new RegExp(`^-?(?:${functions})`).test(core) && !new RegExp(`(?:${functions})(?:\\^\\S+|[²³])?$`).test(last) && !last.includes('\\') && !core.includes('\\')) {
      const space=run.at(-1).trim() ? '' : run.pop()
      flush()
      out.push({text:space})
    }
    const ended=Boolean(tail) || /\t| {3,}/.test(gap)
    run.push(core)
    if (ended) {flush();out.push({text:tail+gap})}
    else if (gap) run.push(gap)
  }
  flush()
  return out
}
/** @param {string} words @param {{joined?:boolean}} [options] `joined` when its equations were read from a file. */
export function markMaths(words,{joined=false}={}) {
  const list=[]
  const add=item=>{
    if (item.latex!==undefined) list.push(item)
    else if (item.text) list.at(-1)?.text!==undefined ? list.at(-1).text+=item.text : list.push({text:item.text})
  }
  for (const item of joined ? joinUp(pieces(words)) : pieces(words)) {
    if (item.latex!==undefined) add(item)
    else item.text.split('\n').forEach((line,index)=>{if (index) add({text:'\n'});for (const found of markLine(line)) add(found)})
  }
  return write(list)
}

// Marks --------------------------------------------------------------------------
const unit='(?:marks?|mks?|points?|pts?)\\.?',amount='(\\d{1,3}(?:\\.\\d+)?)'
const endings=[
  new RegExp(`\\s*[\\[(]\\s*/?\\s*${amount}\\s*(?:${unit}|m)\\s*[\\])]\\s*$`,'i'),
  new RegExp(`(?:^|\\s+)\\[\\s*/?\\s*${amount}\\s*\\]\\s*$`),
  new RegExp(`(?:^|\\s+)_*\\s*/\\s*${amount}\\s*${unit}\\s*$`,'i'),
  new RegExp(`(?:^|_+\\s*|\\t\\s*|\\s{2,}|(?<=[.?!:])\\s+)/\\s*${amount}\\s*$`),
  new RegExp(`(?:^|\\s+)[-–—]?\\s*${amount}\\s*marks?\\.?\\s*$`,'i'),
  new RegExp(`(?:^|\\t\\s*|\\s{2,}|(?<=[.?!:])\\s+)\\(\\s*/?\\s*${amount}\\s*\\)\\s*$`),
]
const beginning=new RegExp(`^(?:\\[\\s*${amount}\\s*(?:${unit})?\\s*\\]|\\(\\s*${amount}\\s*${unit}\\s*\\))\\s*`,'i')
const one=new RegExp(`^${amount}\\s*(?:${unit}|m)?$`,'i'),whole=new RegExp(`^${amount}\\s*(?:${unit}|m)(?![a-z])`,'i')
/** Marks that are shared out in the same brackets: “[6 marks - a) 3, b) 3]”, “(2m, 3m = 5 marks)” or “(3 marks each)”. */
function sharedMarks(line) {
  const close=/[\])]\s*$/.exec(line)
  for (let at=close ? line.length : -1;at>=0;at=at ? line.lastIndexOf(close[0][0]===']' ? '[' : '(',at-1) : -1) {
    if (at===line.length) continue
    const inside=line.slice(at+1,close.index).trim(),text=line.slice(0,at).trimEnd(),sum=/^(.*?)\s*=\s*(.*)$/.exec(inside),first=sum ? sum[1] : inside
    if (inside.length>90) break
    const total=Number((sum ? one.exec(sum[2]) : whole.exec(inside))?.[1]??NaN),each=new RegExp(`(?:^|\\s)${amount}\\s*(?:${unit}|m)?\\s*each$`,'i').exec(first)
    if (each) return {text,marks:/^[\d.]+\s*(?:m|marks?)?\s*each$/i.test(first) && !sum ? null : total>=0 ? total : null,each:Number(each[1])}
    const named=[...inside.matchAll(/\b[a-z]\)\s*(\d+(?:\.\d+)?)/gi)].map(found=>Number(found[1]))
    if (named.length>1 && total>=0) return {text,marks:total,share:named}
    const list=first.split(/\s*[,+]\s*/).map(item=>one.exec(item)?.[1])
    if (list.length>1 && list.every(Boolean) && whole.test(first)) return {text,marks:list.reduce((all,value)=>all+Number(value),0),share:list.map(Number)}
  }
  return null
}
/** Takes the marks off a line. `each` and `share` are for the parts that follow. @returns {{text:string,marks:number|null,each?:number,share?:number[]}} */
export function takeMarks(line) {
  const shared=sharedMarks(line)
  if (shared) return shared
  for (const pattern of endings) {
    const found=pattern.exec(line)
    if (found) return {text:line.slice(0,found.index).trimEnd(),marks:Number(found[1])}
  }
  const found=beginning.exec(line)
  return found ? {text:line.slice(found[0].length),marks:Number(found[1]??found[2])} : {text:line,marks:null}
}

// Numbers and letters ------------------------------------------------------------
const romans=['i','ii','iii','iv','v','vi','vii','viii','ix','x','xi','xii']
const marker=/^\(?([a-z]|[A-H]|[ivx]{1,4})[.)](?:\s+|$)/
const numbered=/^(?:(?:question|q)\s*\.?\s*(\d{1,3})\b\s*[.):–-]?(?:\s+|$)|(\d{1,3})\s*[.)](?:\s+|$)|(\d{1,3})\t\s*(?=\S)|\((\d{1,3})\)\s+)/i
/** Numbers with a letter before them, such as A1. or B(ii), and Roman numbers. They keep their look. */
const roman=text=>/^(?=[IVX])(?:X{0,2})(?:IX|IV|V?I{0,3})$/.test(text) ? [...text].map(sign=>({I:1,V:5,X:10})[sign]).reduce((sum,value,index,all)=>sum+(value<all[index+1] ? -value : value),0) : 0
/** @param {string} line @param {{style:string,group:string,n:number}|null} last The number before this one, when it was of this kind. */
function labelled(line,last,begun) {
  const lettered=/^([A-Z])(\d{1,2})[.):]\s+/.exec(line)||/^([A-Z])\(([ivx]{1,4}|\d{1,2})\)\s*/.exec(line),capital=/^([IVX]{1,5})[.)]\s+/.exec(line)
  if (lettered) {
    const [all,group,sign]=lettered,small=/[ivx]/.test(sign),n=small ? roman(sign.toUpperCase()) : Number(sign),style=all.includes('(') ? small ? '%L(%i)' : '%L(%1)' : `%L%1${all.trim().slice(-1)}`
    if (last ? last.group===group ? n===last.n+1 : n===1 : !begun && n===1) return {style,group,n,length:all.length,format:style.replace('%L',group)}
  }
  const n=capital && roman(capital[1])
  if (n && (last?.group==='' ? n===last.n+1 : !begun && n===1)) return {style:'I',group:'',n,length:capital[0].length,format:'%I'+capital[0].trim().slice(-1)}
  return null
}
/** Two or more parts or choices on one line, each on its own. */
function apart(line) {
  const first=marker.exec(line)
  if (!first) return [line]
  const name=first[1],roman=name==='i',found=[]
  let from=0,at=roman ? 0 : name.charCodeAt(0)
  if (name.length>1) return [line]
  for (;;) {
    const next=roman ? romans[++at] : String.fromCharCode(++at),match=next && new RegExp(`\\s\\(?${next}[.)]\\s+\\S`).exec(line.slice(from+2))
    if (!match) break
    const cut=from+2+match.index+1
    found.push(line.slice(from,cut).trim())
    from=cut
  }
  return [...found,line.slice(from).trim()]
}
const heading=/^(?:part|section|task)\s+(?:[A-Z]|\d+|[IVX]+)\b(?!\))/i
const formLine=/\b(?:name|date|class|teacher|student|participant|period|block|score|marks)\b\s*[:_]|total\s*(?:marks)?\s*[:/]|^\s*_*\s*\/\s*\d+\s*(?:marks)?\s*$|^page\s+\d+/i
const tidy=source=>source.replace(/\r\n?/g,'\n').replace(/[\u{1d400}-\u{1d7ff}]/gu,sign=>sign.normalize('NFKC')).replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g,' ').replace(/[\u200b-\u200f\u2060\ufeff]/g,'')

/** Finds the questions in pasted words, or in the lines of a file. @param {string|import('../import/arrange.js').Line[]} source @param {{title?:boolean,maths?:boolean}} [options] `title` when the test has none yet. @returns {Item[]} */
export function recognize(source,{title=false,maths=true}={}) {
  /** @type {any[]} */
  const items=[],laid=typeof source!=='string'
  /** @type {any[]} */
  const given=laid ? source.map(line=>({...line,text:tidy(line.text)})) : tidy(source).split('\n').map(text=>({text}))
  /** @type {any} */
  let kind=null
  const flagged=laid && given.some(line=>line.title)
  let page,full=false,wasFull=false,item=null,owner=null,number=0,open=[],choices=0,gap=true,last='',hasTitle=!title
  const begin=(kind,note='')=>{
    item={kind,words:'',marks:null,lines:0,note,...(page?{page}:{})}
    items.push(item)
    if (kind!=='more') owner=item
    last=''
  }
  const put=line=>{
    const inQuestion=owner && ['question','part','subpart','choice'].includes(owner.kind),{text,marks,each,share}=inQuestion && owner.marks===null && !owner.each ? takeMarks(line) : {text:line,marks:null}
    if (marks!==null) owner.marks=marks
    else if (laid && inQuestion) {
      // Marks before a wide gap, and a second answer with marks of its own.
      const chunks=line.split(/(?<=\S)(?= {4,})/),at=owner.marks===null && !owner.each ? chunks.slice(0,-1).findIndex(chunk=>takeMarks(chunk).marks!==null) : -1,more=owner.marks!==null && !owner.each && !owner.share && /marks?\s*[)\]]\s*$/i.test(line) ? takeMarks(line) : null
      if (at>=0) {
        const found=takeMarks(chunks[at])
        owner.marks=found.marks
        return put([...chunks.slice(0,at),found.text,...chunks.slice(at+1)].join(''))
      }
      if (more?.marks) {
        owner.note||=`${owner.marks} and ${more.marks} marks were added together.`
        owner.marks+=more.marks
        return put(more.text)
      }
    }
    if (each || share) Object.assign(owner,{each,share})
    // “(2)  [7]” at the end of the last part is its own marks, and then those of the whole question.
    const inner=laid && marks!==null && ['part','subpart'].includes(owner.kind) && /[)\]]\s*$/.test(text) && takeMarks(text),whole=inner?.marks && items.findLast(one=>one.kind==='question')
    if (whole && whole.marks===null && inner.marks<=marks && !/marks?\s*[)\]]\s*$/i.test(text)) {
      whole.marks=marks
      owner.marks=null
      return put(text)
    }
    // Two answers on one line, each with its marks at the end.
    if (laid && marks!==null && !each && !share && /[([]\s*\d+(?:\.\d+)?\s*marks?\s*[)\]]\s*$/i.test(text)) return put(text)
    if (!text.trim()) return
    // What comes after a picture stays after it.
    if (item.blocks && inQuestion) begin('more')
    // A line that filled its width goes on in the next one. A short one ended there.
    const joined=(last.length>=50 || wasFull) && !/[.?!:]$|_{3,}$/.test(last) && !(laid && / {4,}/.test(last))
    item.words+=(item.words ? joined ? ' ' : '\n' : '')+text.trim()
    last=text.trim()
  }
  /** The part, choice or plain words at the start of a line. @returns {boolean} */
  function belongs(line,beside) {
    const match=marker.exec(line)
    if (!match || !owner || ['title','skip','words','section'].includes(owner.kind)) return false
    const sign=match[1],rest=line.slice(match[0].length)
    const start=(kind,note)=>{begin(kind,note);if (kind==='choice' || laid) item.beside=beside;follow(rest)}
    if (/[A-H]/.test(sign)) {
      if (sign.charCodeAt(0)-64!==choices+1) return false
      choices++
      start('choice','')
      return true
    }
    const ways=[...(sign.length===1 ? [{style:'letter',n:sign.charCodeAt(0)-96}] : []),...(romans.includes(sign) ? [{style:'roman',n:romans.indexOf(sign)+1}] : [])]
    if (!ways.length) return false
    const go=(depth,way,note='')=>{open=[...open.slice(0,depth),way];choices=0;start(depth ? 'subpart' : 'part',note);return true}
    for (let depth=open.length-1;depth>=0;depth--) for (const way of ways) if (open[depth].style===way.style && way.n===open[depth].n+1) return go(depth,way)
    const first=ways.findLast(way=>way.n===1)
    if (first && open.some(level=>level.style===first.style)) return go(open.findIndex(level=>level.style===first.style),first,'The letters begin again here. Is the number of a question missing?')
    if (first && open.length<2) return go(open.length,first)
    const known=open.findIndex(level=>ways.some(way=>way.style===level.style))
    if (known>=0) return go(known,ways.find(way=>way.style===open[known].style),'This letter is out of order.')
    if (open.length) return false
    // The words with the number were part a), and only its letter is missing.
    const question=items.findLast(one=>one.kind==='question')
    if (laid && sign==='b' && question?.marks && question.words) {
      const first={...question,kind:'part',note:'This had no letter. It was made part a) because part b) follows it.'}
      items.splice(items.indexOf(question)+1,0,first)
      Object.assign(question,{words:'',marks:null,lines:0,note:question.note,blocks:undefined})
      return go(0,{style:'letter',n:2})
    }
    return go(0,ways[0],'This letter is out of order.')
  }
  /** What comes after a number or a letter, which can be another letter. */
  function follow(rest) {
    const lines=apart(rest)
    if (lines.length>1 || marker.test(rest) && /^\(?(?:a|i|A)[.)]/.test(rest)) lines.forEach(line=>{if (!belongs(line,lines.length>1)) put(line)})
    else put(rest)
  }
  for (const {text:raw,beside=false,blocks,note:about,page:on,title:isTitle=false,heading:isHeading=false,full:fills=false} of given) {
    wasFull=full
    full=fills
    page=on
    if (blocks) {
      const own=number ? blocks : blocks.filter(block=>block.type!=='answerSpace')
      if (own.length) {
        if (!item || ['title','skip','section'].includes(item.kind)) begin('words')
        item.blocks=[...item.blocks||[],...own]
        if (about) item.note||=about
      }
      gap=true
      continue
    }
    const line=raw.trim().replace(/^(\d{1,3})\s*\(?([a-z])\)\s*/,(all,value,letter)=>Number(value)===number && number ? `${letter}) ` : Number(value)===number+1 || letter==='a' ? `${value}. ${letter}) ` : all)
    if (!line) {gap=true;continue}
    if (/^[\s_.…]+$/.test(line) && /_{5,}|\.{8,}|…{3,}/.test(line)) {
      if (laid && number && item) {
        const last=item.blocks?.at(-1)
        if (last?.attrs?.kind==='lines') last.attrs.height+=24
        else item.blocks=[...item.blocks||[],{type:'answerSpace',attrs:{kind:'lines',height:24}}]
      } else if (owner && number) owner.lines++
      gap=false
      continue
    }
    const found=numbered.exec(line),value=found && Number(found[1]??found[2]??found[3]??found[4])
    const within=/^(\d{1,3})\.(\d{1,2})[.)]?\s+/.exec(line),other=!found && labelled(line,kind,number>0)
    if (other) {
      // The first of another letter begins again at 1.
      number++
      begin('question')
      Object.assign(item,{format:other.format,...(kind && other.n===1 ? {start:1} : {})})
      kind=other
      open=[]
      choices=0
      follow(line.slice(other.length))
    } else if (isTitle && title && !number) {
      hasTitle=true
      begin('title')
      put(line.replace(/\s+\/\s*\d{1,3}\s*(?:marks?)?$/i,''))
    } else if (isHeading && line.length<90 && !found && !marker.test(line)) {
      begin('section')
      put(line)
    } else if (within && number && Number(within[1])===number && Number(within[2])===(open[0]?.style==='number' ? open[0].n : 0)+1) {
      open=[{style:'number',n:Number(within[2])}]
      begin('part')
      follow(line.slice(within[0].length))
    } else if (found && (found[4]===undefined || value===number+1)) {
      const fresh=value===1 && owner?.kind==='section',note=!number || value===number+1 || fresh ? '' : `Number ${value} comes after number ${number}.`
      number=value
      open=[]
      choices=0
      begin('question',note)
      follow(line.slice(found[0].length))
    } else if (heading.test(line) && line.length<90 || gap && number && line.length<60 && /[A-Z]{3}/.test(line) && line===line.toUpperCase() && !/[.?!=]$/.test(line)) {
      begin('section')
      put(line)
    } else {
      const lines=apart(line)
      if (!belongs(lines[0],beside || !laid && lines.length>1)) {
        if (!number) {
          // Beside a title that is known already, “Quiz 5 / 30 marks” is only the total.
          if (formLine.test(line) || flagged && /^.{0,60}\b\d+\s*(?:marks|points|pts)$/i.test(line)) begin('skip')
          else if (!hasTitle && !flagged && line.length<90 && !/[.?!]$/.test(line)) {hasTitle=true;begin('title')}
          else if (laid && title && !flagged && item?.kind==='title' && line.length<90 && !/[.?!:]$/.test(line)) begin('title')
          else if (!item || gap || ['title','skip'].includes(item.kind)) begin('words')
        } else if (owner.kind==='section') {if (gap || item===owner) begin('words')}
        else if (gap && item.words) {if (laid) last='';else begin('more')}
        put(laid && item?.kind==='title' ? line.replace(/\s+\/\s*\d{1,3}\s*(?:marks?)?$/i,'') : line)
      } else for (const other of lines.slice(1)) if (!belongs(other,true)) put(other)
    }
    if (about && item) item.note||=about
    gap=false
  }
  // Nobody writes an answer under plain words, and a little room under choices only kept questions apart.
  if (laid) for (const one of items) {
    const kept=one.blocks?.filter(block=>block.attrs?.kind!=='blank' || !['title','skip','words','section'].includes(one.kind) && (one.kind!=='choice' || block.attrs.height>70))
    if (kept && kept.length<one.blocks.length) one.blocks=kept.length ? kept : undefined
  }
  // “Each question is worth 1 mark.”
  const worth=laid && items.map(one=>/each (?:question|item|problem) is worth (\d+(?:\.\d+)?|one|two) (?:mark|point)/i.exec(one.words)?.[1]).find(Boolean)
  if (worth && !items.some(one=>one.kind==='question' && one.marks!==null)) for (const one of items) if (one.kind==='question') one.marks=({one:1,two:2})[worth.toLowerCase()]??Number(worth)
  // Marks that only the last part has, in the brackets that whole questions have here, are for all of the question.
  if (laid) items.forEach((question,index)=>{
    if (question.kind!=='question' || question.marks!==null || question.each || question.share) return
    const after=items.slice(index+1),until=after.findIndex(other=>['question','section'].includes(other.kind)),parts=(until<0 ? after : after.slice(0,until)).filter(other=>['part','subpart'].includes(other.kind)),last=parts.at(-1)
    if (parts.length<2 || last.marks===null || last.kind!=='part' || parts.slice(0,-1).some(part=>part.marks!==null)) return
    question.marks=last.marks
    last.marks=null
    question.note||='These marks stood after the last part, and were taken to be for the whole question.'
  })
  // Marks that were given once for all parts.
  items.forEach((question,index)=>{
    if (!question.each && !question.share) return
    const after=items.slice(index+1),until=after.findIndex(other=>['question','section'].includes(other.kind)),parts=(until<0 ? after : after.slice(0,until)).filter(other=>other.kind==='part')
    if (question.each || question.share.length===parts.length) parts.forEach((part,at)=>{part.marks??=question.each??question.share[at]})
    else question.note||='Its marks are shared between its parts in a way that could not be followed.'
  })
  return items.filter(item=>item.words || item.marks!==null || item.lines || item.blocks || item.kind!=='more').map(({each,share,...item})=>({...item,words:maths ? markMaths(item.words,{joined:laid}) : write(laid ? pieces(item.words) : [{text:item.words}])}))
}

// Into the test --------------------------------------------------------------------
const inline=words=>pieces(words).map(({text,latex})=>latex===undefined ? {type:'text',text} : {type:'math',attrs:{latex}})
const paragraphs=(words,attrs)=>words.split('\n').map(line=>({type:'paragraph',...(attrs?{attrs}:{}),...(line ? {content:inline(line)} : {})}))
/** A table that was read from a file, for the test. @param {string[][]} rows */
export const tableOf=rows=>({type:'table',content:rows.map((row,index)=>({type:'tableRow',content:row.map(words=>({type:index ? 'tableCell' : 'tableHeader',content:paragraphs(words)}))}))})
/** The reviewed list as what goes into a test. `ids` has the question that each line became, if it did.
 * @param {Item[]} items @returns {{nodes:any[],title:string,ids:(string|null)[]}} */
export function build(items) {
  const nodes=[],ids=[],besides=new Map()
  let title=''
  /** The question, the part and the part of a part that are open. @type {any[]} */
  let stack=[]
  const make=(item,level)=>{
    const node={type:'question',attrs:{id:newId(),marks:item.marks,...(item.format?{format:item.format}:{}),...(item.start?{start:item.start}:{})},content:paragraphs(item.words)}
    stack=[...stack.slice(0,level),node]
    if (!level) nodes.push(node)
    else {
      const {content}=stack[level-1]
      if (content.at(-1).type!=='parts') content.push({type:'parts',content:[]})
      content.at(-1).content.push(node)
    }
    return node
  }
  /** Before the parts, because nothing comes after those. */
  const add=(node,...blocks)=>node.content.splice(node.content.at(-1).type==='parts' ? node.content.length-1 : node.content.length,0,...blocks)
  for (const item of items) {
    const top=stack.at(-1)
    let made=null
    if (item.kind==='skip') {ids.push(null);continue}
    if (item.kind==='title') title=[title,item.words.replace(/\s+/g,' ')].filter(Boolean).join(' – ')
    else if (item.kind==='section') {nodes.push({type:'section',attrs:{id:newId()},content:inline(item.words.replace(/\n/g,' '))});stack=[]}
    else if (item.kind==='question') made=make(item,0)
    else if (item.kind==='part') made=make(item,Math.min(1,stack.length))
    else if (item.kind==='subpart') made=make(item,Math.min(2,stack.length))
    else if (!top || item.kind==='words') {nodes.push(...(item.words || !item.blocks ? paragraphs(item.words,{keepWithNext:true}) : []),...(item.blocks||[]));stack=[]}
    else if (item.kind==='more') add(top,...(item.words || !item.blocks ? paragraphs(item.words) : []))
    else {
      const list=top.content.findLast(node=>node.type==='orderedList'),entry={type:'listItem',content:paragraphs(item.words)}
      if (list) list.content.push(entry)
      else add(top,{type:'orderedList',attrs:{type:'A',columns:1},content:[entry]})
      const now=list||top.content.findLast(node=>node.type==='orderedList')
      now.attrs.columns=item.beside && now.content.length<=4 ? now.content.length : 1
    }
    if (item.lines && (made||stack.at(-1))) add(made||stack.at(-1),{type:'answerSpace',attrs:{kind:'lines',height:item.lines*24}})
    if (item.blocks && (made || top && !['words','section','title'].includes(item.kind))) add(made||top,...item.blocks)
    if (made && item.beside!==undefined) besides.set(made,item.beside)
    if (!made && item.marks!==null && top && item.kind!=='section') top.attrs.marks??=item.marks
    ids.push(made?.attrs.id??null)
  }
  // Marks that only say what the parts add up to are worked out again from them.
  const settle=node=>{
    const parts=node.content.at(-1).type==='parts' ? node.content.at(-1).content : []
    const sums=parts.map(settle)
    if (parts.length && sums.every(value=>value!==null) && node.attrs.marks===Number(sums.reduce((sum,value)=>sum+value,0).toFixed(6))) node.attrs.marks=null
    return node.attrs.marks??(parts.length && sums.some(value=>value!==null) ? sums.reduce((sum,value)=>sum+(value||0),0) : null)
  }
  nodes.filter(node=>node.type==='question').forEach(settle)
  // Parts that were beside each other stay that way when all of them were.
  const stand=node=>{
    const last=node.content.at(-1)
    if (last.type!=='parts') return
    last.content.forEach(stand)
    const starts=last.content.flatMap((part,index)=>besides.get(part) ? [] : [index]),across=Math.max(...starts.map((start,index)=>(starts[index+1]??last.content.length)-start))
    if (across>1 && across<=4 && starts.length<=Math.ceil(last.content.length/across)) last.attrs={columns:across}
  }
  nodes.filter(node=>node.type==='question').forEach(stand)
  return {nodes,title,ids}
}
/** Whether pasted words are several questions, and not only a list. */
export const looksLikeTest=source=>{
  const items=recognize(source,{maths:false}),questions=items.filter(item=>item.kind==='question').length
  return questions>=2 && items.some(item=>item.marks!==null || ['part','choice'].includes(item.kind))
}
