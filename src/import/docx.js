// A Word document as rows of words with a place on the page, for `arrange` to put in reading order.
import {strFromU8,unzipSync} from 'fflate'
import {blank,latexOf} from './omml.js'
import {child,parseXML,valueOf,within} from './xml.js'

const emu=12700,widths={' ':.25,i:.24,l:.24,j:.25,t:.33,f:.31,r:.35,m:.8,w:.72,'.':.25,',':.25,_:.5,M:.86,W:.89}
/** An equation between its marks. Blanks inside it become words, unless that would break it. */
const apart=latex=>{
  const parts=latex.split(blank)
  return parts.some(part=>part.split('{').length!==part.split('}').length || /\\(?:left|begin)/.test(part) && parts.length>1) ? `\\(${parts.join('\\underline{\\qquad\\qquad}')}\\)` : parts.map(part=>/[^\s\d()]/.test(part) ? `\\(${part.trim()}\\)` : part).join(' ____________ ').trim()
}
/** About how wide words are. Word only says what they are, and side-by-side parts are often set apart with spaces. */
export const widthOf=(text,size)=>[...text.replace(/\\(?:frac|sqrt|left|right)|[\\{}^$]/g,'')].reduce((sum,letter)=>sum+(widths[letter]??(/[A-Z]/.test(letter) ? .6 : .5)),0)*size
const roman=number=>[[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']].reduce((text,[value,sign])=>{while (number>=value) {text+=sign;number-=Number(value)}return text},'')
const letter=number=>String.fromCharCode(97+(number-1)%26).repeat(Math.ceil(number/26))
const counted={decimal:String,lowerLetter:letter,upperLetter:number=>letter(number).toUpperCase(),lowerRoman:roman,upperRoman:number=>roman(number).toUpperCase()}
const picture={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',bmp:'image/bmp'}
/** What a file may unpack to, so that a small harmful one cannot fill the memory. */
const most=150_000_000

/** @param {Uint8Array} bytes @returns {import('./arrange.js').Reading} */
export function readDocx(bytes) {
  let files,size=0
  try {files=unzipSync(bytes,{filter:file=>/^(word\/|_rels\/)/.test(file.name) && (size+=file.originalSize)<most})} catch {throw new Error('This Word document is damaged and cannot be read.')}
  const open=name=>files[name] ? parseXML(strFromU8(files[name])) : undefined
  const main=open('word/document.xml')
  if (!main) throw new Error(files['word/document2.xml'] ? 'This kind of Word document cannot be read. Save it again in Word as .docx.' : 'This is not a Word document, or it has a password.')
  const body=child(main,'w:document/w:body'),styles=open('word/styles.xml'),numbers=open('word/numbering.xml')
  const linksOf=name=>new Map(within(open(`word/_rels/${name}.rels`),'Relationship').map(link=>[link.attrs.Id,link.attrs.Target]))
  const links=linksOf('document.xml'),style=new Map(within(styles,'w:style').map(item=>[item.attrs['w:styleId'],item]))
  const usual=child(styles,'w:styles/w:docDefaults/w:rPrDefault/w:rPr'),normal=[...style.values()].find(item=>item.attrs['w:type']==='paragraph' && item.attrs['w:default'])
  const sizes=new Map(),fonts=new Map(),usualSize=Number(valueOf(normal,'w:rPr/w:sz')||valueOf(usual,'w:sz'))/2||11
  const fontOf=at=>child(at,'w:rFonts')?.attrs['w:ascii']
  const usualFont=fontOf(child(normal,'w:rPr'))||fontOf(usual)||(child(usual,'w:rFonts')?.attrs['w:asciiTheme'] ? within(open('word/theme/theme1.xml'),'a:minorFont')[0]?.children.find(item=>item.name==='a:latin')?.attrs.typeface : '')||''

  // Numbers that Word counts itself.
  const lists=new Map(within(numbers,'w:num').map(item=>[item.attrs['w:numId'],valueOf(item,'w:abstractNumId')]))
  const kinds=new Map(within(numbers,'w:abstractNum').map(item=>[item.attrs['w:abstractNumId'],item.children.filter(level=>level.name==='w:lvl')])),counts=new Map()
  function label(paragraph) {
    const own=child(paragraph,'w:pPr/w:numPr')||child(style.get(valueOf(paragraph,'w:pPr/w:pStyle')),'w:pPr/w:numPr'),id=valueOf(own,'w:numId'),level=Number(valueOf(own,'w:ilvl'))||0
    const kind=lists.get(id),levels=kinds.get(kind)
    if (!own || id==='0' || !levels?.[level]) return ''
    const count=counts.get(kind)||counts.set(kind,[]).get(kind)
    count[level]=(count[level]??(Number(valueOf(levels[level],'w:start','1'))||1)-1)+1
    count.length=level+1
    const format=valueOf(levels[level],'w:numFmt')
    return format==='bullet' ? '• ' : format==='none' ? '' : valueOf(levels[level],'w:lvlText').replace(/%(\d)/g,(_,digit)=>{
      const at=Number(digit)-1,way=counted[valueOf(levels[at],'w:numFmt')]||String
      return way(count[at]??(Number(valueOf(levels[at],'w:start','1'))||1))
    })+' '
  }

  const sheet=within(body,'w:sectPr').at(-1),paper=child(sheet,'w:pgSz')?.attrs||{},margin=child(sheet,'w:pgMar')?.attrs||{},inch=value=>Number(value)/20||0
  const wide=Math.max(200,inch(paper['w:w']||12240)-inch(margin['w:left']??1440)-inch(margin['w:right']??1440))
  /** @type {import('./arrange.js').Row[]} */
  const rows=[]
  const missed=new Set()
  let y=0,arrows=[]
  const pictureOf=(id,width)=>{
    const target=(links.get(id)||'').replace(/^\//,'').replace(/^(?!word\/)/,'word/').replace(/\/[^/]+\/\.\.\//,'/'),data=files[target],type=picture[target.split('.').pop().toLowerCase()]
    return data && type ? {type:'image',blob:new Blob([/** @type {any} */(data)],{type}),attrs:{width:Math.round(Math.max(24,Math.min(width,wide)*4/3))}} : null
  }

  /** The words of a paragraph, its pictures and shapes. */
  function readParagraph(paragraph) {
    const shown=[],boxes=[]
    let text=label(paragraph),note='',lineSize=0
    const shape=node=>{
      const extent=within(node,'wp:extent')[0]?.attrs||{},w=Number(extent.cx)/emu||0,h=Number(extent.cy)/emu||0
      const x=Number(within(node,'wp:positionH')[0]?.children.find(item=>item.name==='wp:posOffset')?.text)/emu||0
      const blip=within(node,'a:blip')[0],words=within(node,'w:txbxContent')
      if (blip) {
        const block=pictureOf(blip.attrs['r:embed'],w)
        if (block) shown.push({x:node.children[0]?.name==='wp:anchor' ? x : 0,w,h,block})
        else {note='A picture here could not be read.';missed.add('picture')}
      } else if (words.length) boxes.push(...words)
      else if (within(node,'a:headEnd','a:tailEnd').some(end=>end.attrs.type && end.attrs.type!=='none') && (w<h/8 || h<w/8)) {
        // Two arrows across each other are axes to draw on.
        const other=arrows.findIndex(arrow=>arrow.up!==(h>w) && (h>w ? x>=arrow.x && x<=arrow.x+arrow.w : arrow.x>=x && arrow.x<=x+w))
        if (other<0) arrows.push({x,w,h,up:h>w})
        else {
          const [arrow]=arrows.splice(other,1),across=h>w ? arrow : {x,w},height=Math.max(h,arrow.h)
          shown.push({x:across.x,w:across.w,h:height,block:{type:'answerSpace',attrs:{kind:'axes',height:Math.round(height*4/3)}}})
        }
      } else if (w>20 && h>20) {note='A drawing here was left out.';missed.add('drawing')}
    }
    const visit=(node,raised='')=>{
      for (const item of node.children) switch (item.name) {
        case 'w:pPr': case 'w:del': case 'w:moveFrom': case 'mc:Fallback': case 'w:instrText': case 'w:delText': break
        case 'm:oMath': {
          const latex=latexOf(item)
          // Stray empty equations are common, because Word keeps one where a formula was deleted.
          text+=latex ? apart(latex) : ' '
          break
        }
        case 'w:r': {
          const look=child(item,'w:rPr'),size=Number(valueOf(look,'w:sz'))/2||usualSize,length=item.children.reduce((sum,part)=>sum+(part.name==='w:t' ? part.text.trim().length : 0),0),font=fontOf(look)||usualFont
          if (length) {sizes.set(size,(sizes.get(size)||0)+length);fonts.set(font,(fonts.get(font)||0)+length)}
          lineSize=Math.max(lineSize,size)
          if (!child(look,'w:vanish') || valueOf(look,'w:vanish')==='0') visit(item,valueOf(look,'w:vertAlign'))
          break
        }
        case 'w:t': {
          const words=item.text.replace(/\$/g,'\\$'),small=words.trim()
          text+=!small || raised!=='superscript' && raised!=='subscript' || /^(st|nd|rd|th)$/i.test(small) ? words : raised==='superscript' && /^[o0°]$/.test(small) && /\d\s*$/.test(text) ? '°' : `${raised==='superscript' ? '^' : '_'}(${small})`
          break
        }
        case 'w:tab': if (node.name==='w:r') text+='\t';break
        case 'w:br': case 'w:cr': text+=item.attrs['w:type']==='page' ? '\f' : '\n';break
        case 'w:noBreakHyphen': text+='-';break
        case 'w:sym': {
          const code=parseInt(item.attrs['w:char'],16)&0xff,greek='ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ',low='αβχδεφγηιϕκλμνοπθρστυϖωξψζ'
          text+=/symbol/i.test(item.attrs['w:font']||'') ? code>64 && code<91 ? greek[code-65] : code>96 && code<123 ? low[code-97] : {0xa3:'≤',0xb3:'≥',0xb0:'°',0xb1:'±',0xb4:'×',0xb8:'÷',0xb9:'≠',0xd6:'√',0xa5:'∞',0xd0:'∠',0x2d:'−'}[code]||String.fromCharCode(code) : ''
          break
        }
        case 'w:drawing': shape(item);break
        case 'w:object': note='An equation or object from an older program was left out here.';missed.add('object');break
        case 'w:pict': {
          const image=within(item,'v:imagedata')[0],look=within(item,'v:shape')[0]?.attrs.style||'',w=Number(/width:([\d.]+)pt/.exec(look)?.[1])||200,h=Number(/height:([\d.]+)pt/.exec(look)?.[1])||150,block=image && pictureOf(image.attrs['r:id'],w)
          if (block) shown.push({x:0,w,h,block})
          else boxes.push(...within(item,'w:txbxContent'))
          break
        }
        default: visit(item,raised)
      }
    }
    visit(paragraph)
    return {text,shown,boxes,note,size:lineSize||usualSize}
  }

  /** Puts a line down, in pieces where it has a wide gap. */
  function place(text,size,note,indent,look={}) {
    const tall=size*1.22,segs=[]
    let x=indent,apart=false
    for (const [piece] of text.matchAll(/\\\(.*?\\\)|\\\$|\t|[^\t\\]+|./gs)) {
      if (piece==='\t') {x=(Math.floor((x+1)/36)+1)*36;apart=true;continue}
      for (const [part] of piece.startsWith('\\(') ? [[piece]] : piece.matchAll(/ {4,}|(?:(?! {4,}).)+/gs)) {
        const w=widthOf(part,size)
        if (/^ {4,}$/.test(part)) apart=true
        else if (part.trim() || segs.length) {
          const last=segs.at(-1)
          if (!last || apart) segs.push({x:x+widthOf(/^ */.exec(part)[0],size),w,text:part.trimStart()})
          else {last.text+=part;last.w=x+w-last.x}
          apart=false
        }
        x+=w
      }
    }
    const filled=segs.filter(seg=>seg.text.trim()).map(seg=>({...seg,text:seg.text.trimEnd()})),height=tall*Math.max(1,Math.ceil((filled.length===1 ? filled[0].w : Math.min(x,wide))/wide-.15))
    if (filled.length) rows.push({top:y,bottom:y+height,page:0,segs:filled,...look,...(note?{note}:{})})
    y+=height
  }
  function paragraph(node) {
    const {text,shown,boxes,note,size}=readParagraph(node),spacing=child(node,'w:pPr/w:spacing')?.attrs||{},indent=Math.max(0,inch(child(node,'w:pPr/w:ind')?.attrs['w:left']))
    y+=inch(spacing['w:before'])
    const name=valueOf(style.get(valueOf(node,'w:pPr/w:pStyle')),'w:name')||valueOf(node,'w:pPr/w:pStyle'),look=/^title$/i.test(name) ? {title:true} : /^heading ?[1-4]$/i.test(name) ? {heading:true} : {}
    for (const line of text.split(/\n|\f/)) place(line,size,note,indent,look)
    y+=Math.min(500,inch(spacing['w:after']))
    for (const {x,w,h,block} of shown) {
      rows.push({top:y,bottom:y+h,page:0,segs:[{x,w,text:'',block}]})
      // A picture in the line takes its own room, and one that floats lies over the lines that follow.
      if (block.type==='image' && !x) y+=h
    }
    for (const box of boxes) box.children.forEach(item=>{if (item.name==='w:p') paragraph(item)})
  }
  const cellText=cell=>within(cell,'w:p').map(item=>{const {text,shown}=readParagraph(item);return {text:text.replace(/\s+/g,' ').trim(),shown}})
  function table(node) {
    const lines=node.children.filter(item=>item.name==='w:tr'),heights=lines.map(line=>inch(valueOf(line,'w:trPr/w:trHeight')))
    const grid=lines.map(line=>line.children.filter(item=>item.name==='w:tc')),across=Math.max(0,...grid.map(line=>line.length))
    const cells=grid.map(line=>line.map(cell=>({cell,lines:cellText(cell),span:Number(valueOf(cell,'w:tcPr/w:gridSpan'))||1})))
    const starts=cells.flat().filter(({lines})=>/^(?:\d{1,3}[.)]|\(?[a-h][.)])\s*/.test(lines.find(line=>line.text)?.text||''))
    // A table that only holds questions or parts in their places is not a table of the test.
    if (starts.length>1 || across===1) {
      grid.forEach((line,index)=>{
        const top=y,share=wide/Math.max(1,line.length)
        let low=y+heights[index]
        line.forEach((cell,at)=>{
          const first=rows.length
          y=top
          for (const item of cell.children) if (item.name==='w:p') paragraph(item);else if (item.name==='w:tbl') table(item)
          for (const row of rows.slice(first)) for (const seg of row.segs) seg.x+=at*share
          low=Math.max(low,y)
        })
        y=low
      })
      return
    }
    const block={type:'table',rows:cells.map(line=>line.flatMap(({lines,span})=>[lines.map(item=>item.text).filter(Boolean).join('\n'),...Array(span-1).fill('')]).concat(Array(across).fill('')).slice(0,Math.max(across,...cells.map(row=>row.reduce((sum,cell)=>sum+cell.span,0)))))}
    const tall=cells.reduce((sum,line,index)=>sum+Math.max(heights[index],usualSize*1.3*Math.max(1,...line.map(({lines})=>lines.length))),0)
    rows.push({top:y,bottom:y+tall,page:0,segs:[{x:0,w:wide,text:'',block}]})
    y+=tall
    for (const {lines} of cells.flat()) for (const {shown} of lines) for (const {w,h,block} of shown) if (block.type==='image') {rows.push({top:y,bottom:y+h,page:0,segs:[{x:0,w,text:'',block}]});y+=h}
  }
  const walk=node=>{for (const item of node.children) {
    if (item.name==='w:p') paragraph(item)
    else if (item.name==='w:tbl') table(item)
    else if (['w:sdt','w:sdtContent','w:ins','w:customXml'].includes(item.name)) walk(item)
  }}
  walk(body)
  rows.sort((a,b)=>a.top-b.top)

  /** What is printed above and below every page. */
  const band=kind=>{
    const link=sheet?.children.find(item=>item.name===`w:${kind}Reference` && item.attrs['w:type']!=='first' && item.attrs['w:type']!=='even'),part=link && open('word/'+links.get(link.attrs['r:id']))
    const cells=[[],[],[]]
    for (const line of within(part,'w:p').slice(0,1)) {
      let at={center:1,right:2}[valueOf(line,'w:pPr/w:jc')]||0
      for (const run of within(line,'w:t','w:tab','w:instrText','w:fldSimple')) {
        const field=/\b(PAGE|NUMPAGES)\b/.exec(run.name==='w:instrText' ? run.text : run.attrs['w:instr']||'')?.[1]
        if (run.name==='w:tab' && !run.attrs['w:pos']) at=Math.min(2,at+1)
        else if (field) cells[at].push({field:field==='PAGE' ? 'page' : 'pages'})
        // The number that Word wrote down for a field is not words of its own.
        else if (run.name==='w:t' && run.text.trim() && !(typeof cells[at].at(-1)==='object' && /^\d+$/.test(run.text.trim()))) cells[at].push(run.text)
      }
    }
    return cells
  }
  const commonest=map=>[...map].sort((a,b)=>b[1]-a[1])[0]?.[0],edge=(name,usualEdge)=>Math.round(inch(margin['w:'+name]??usualEdge)*4/3)
  return {
    rows,end:y,wide,missed:[...missed],size:commonest(sizes)||usualSize,font:commonest(fonts)||usualFont,
    page:{width:inch(paper['w:w']||12240),height:inch(paper['w:h']||15840),top:edge('top',1440),right:edge('right',1440),bottom:edge('bottom',1440),left:edge('left',1440),header:band('header'),footer:band('footer'),onFirst:valueOf(sheet,'w:titlePg','none')==='none'},
  }
}
