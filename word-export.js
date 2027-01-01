import {
  AlignmentType, BorderStyle, BuilderElement, Document, Footer, Header, HeadingLevel, ImageRun,
  LevelFormat, Math as WordMath, MathFraction, MathLimitLower, MathLimitUpper, MathRadical, MathRun,
  MathSubScript, MathSubSuperScript, MathSuperScript, Packer, PageBreak,
  PageNumber, PageOrientation, Paragraph, Tab, Table, TableCell, TableRow, TextRun,
  VerticalAlign, WidthType, XmlComponent,
} from 'docx'
import {loadMath} from './math-runtime.js'
import {stripMathPlaceholders} from './math-notation.js'
import {drawGraphic,drawWork,prepareGraphic,validateGraphic} from './graphics.js'
import {assessment,markText,pageSizes} from './model.js'
import {runningSettings} from './running.js'
import {isRemote} from './storage.js'
import {cleanDividerColor} from './subquestion-layout.js'

const twips=pixels=>Math.round(pixels*15)
const wordTab=()=>new TextRun({children:[new Tab()]})
const alignment={left:AlignmentType.LEFT,center:AlignmentType.CENTER,right:AlignmentType.RIGHT,justify:AlignmentType.JUSTIFIED}
const noBorder={style:BorderStyle.NONE}
const borderless={top:noBorder,bottom:noBorder,left:noBorder,right:noBorder,insideHorizontal:noBorder,insideVertical:noBorder}
const transparentMargins={top:0,bottom:0,left:0,right:0}

function mathElement(name,children) {
  // @ts-expect-error The library marks this as abstract, but it writes any tag.
  const result=new XmlComponent('m:'+name)
  for (const child of children) result.addChildElement(child)
  return result
}
function mathParts(node) {
  const parts=[...node.children].map(mathParts)
  const [first,second,third]=parts
  const children=()=>parts.flat()
  switch (node.localName) {
    case 'mi': case 'mn': case 'mo': case 'mtext': case 'ms':
      return [new MathRun(node.textContent.replace(/[\u2061-\u2064]/g,''))]
    case 'mfrac': return [new MathFraction({numerator:first||[],denominator:second||[]})]
    case 'msqrt': return [new MathRadical({children:children()})]
    case 'mroot': return [new MathRadical({children:first||[],degree:second||[]})]
    case 'msup':
      return [new MathSuperScript({children:first||[],superScript:second||[]})]
    case 'msub':
      return [new MathSubScript({children:first||[],subScript:second||[]})]
    case 'mover': {
      const accent=node.children[1]?.textContent
      if (accent && /^[→←↔¯ˉ~˜^ˆ¨˙]$/u.test(accent)) {
        const character=new BuilderElement({name:'m:chr',attributes:{value:{key:'m:val',value:accent}}})
        return [mathElement('acc',[mathElement('accPr',[character]),mathElement('e',first||[])])]
      }
      return [new MathLimitUpper({children:first||[],limit:second||[]})]
    }
    case 'munder': return [new MathLimitLower({children:first||[],limit:second||[]})]
    case 'munderover': return [new MathLimitUpper({children:[new MathLimitLower({children:first||[],limit:second||[]})],limit:third||[]})]
    case 'msubsup':
      return [new MathSubSuperScript({children:first||[],subScript:second||[],superScript:third||[]})]
    case 'mtable': return [mathElement('m',[...node.children].map(row=>
      mathElement('mr',[...row.children].map(cell=>mathElement('e',mathParts(cell)))),
    ))]
    case 'annotation': case 'annotation-xml': return []
    default: return children().length?children():node.textContent?[new MathRun(node.textContent)]:[]
  }
}
function equation(value,convertLatexToMathMl) {
  const latex=stripMathPlaceholders(value)
  try {
    const parser=new DOMParser()
    const source=parser.parseFromString('<math>'+convertLatexToMathMl(latex)+'</math>','application/xml')
    if (source.documentElement.localName!=='math') throw new Error('Invalid MathML.')
    const parts=mathParts(source.documentElement)
    if (parts.length) return new WordMath({children:parts})
  } catch {
    // Unsupported notation remains available as editable source text.
  }
  return new TextRun(latex)
}
function rgb(value) {
  if (!value) return undefined
  const style=document.createElement('span').style
  style.color=value
  const encoded=style.color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/)
  return encoded ? encoded.slice(1).map(channel=>Number(channel).toString(16).padStart(2,'0')).join('').toUpperCase() : undefined
}
function formatRun(node) {
  const properties={}
  for (const mark of node.marks||[]) {
    const attrs=mark.attrs||{}
    switch (mark.type) {
      case 'bold': properties.bold=true;break
      case 'italic': properties.italics=true;break
      case 'strike': properties.strike=true;break
      case 'underline': properties.underline={};break
      case 'superscript': properties.superScript=true;break
      case 'subscript': properties.subScript=true;break
      case 'code': properties.font='Consolas';break
      case 'highlight': properties.shading={fill:rgb(attrs.color)||'FFF1A6'};break
      case 'textStyle': {
        const size=parseFloat(attrs.fontSize)
        if (size>0) properties.size=Math.round(size*(String(attrs.fontSize).endsWith('px')?1.5:2))
        if (attrs.fontFamily) properties.font=attrs.fontFamily.split(',')[0].replace(/['"]/g,'')
        const color=rgb(attrs.color)
        if (color) properties.color=color
        break
      }
    }
  }
  return properties
}
async function png(source,width,height) {
  const image=new Image()
  image.src=source
  await image.decode()
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(width*2))
  canvas.height=Math.max(1,Math.round(height*2))
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if (!blob) throw new Error('A picture could not be converted.')
  return new Uint8Array(await blob.arrayBuffer())
}
async function graphic(svg,width,height,displayWidth,label) {
  svg.setAttribute('width',width)
  svg.setAttribute('height',height)
  const source=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}))
  try {
    const data=await png(source,width,height)
    return new ImageRun({type:'png',data,transformation:{width:displayWidth,height:height*displayWidth/width},altText:{title:label,description:label,name:label}})
  } finally {URL.revokeObjectURL(source)}
}
function tableCell(children,options={}) {
  return new TableCell({children:children.length?children:[new Paragraph('')],...options})
}
function layoutTable(cells,width) {
  const widths=cells.map((_,index)=>Math.round(width*(index+1)/cells.length)-Math.round(width*index/cells.length))
  return new Table({
    width:{size:width,type:WidthType.DXA},columnWidths:widths,borders:borderless,margins:transparentMargins,
    rows:[new TableRow({children:cells.map((children,index)=>tableCell(children,{width:{size:widths[index],type:WidthType.DXA},verticalAlign:VerticalAlign.TOP}))})],
  })
}
export async function wordEquationFallbacks(doc) {
  const equations=[]
  doc.descendants((node,pos)=>{
    if (!['equationInline','equationBlock'].includes(node.type.name)) return
    const inside=doc.resolve(pos)
    let id
    for (let depth=inside.depth;depth>0;depth--) {
      const parent=inside.node(depth)
      if (parent.type.name==='question') {id=parent.attrs.qeId;break}
    }
    equations.push({id,latex:node.attrs.latex})
  })
  if (!equations.length) return new Set()
  const {convertLatexToMathMl}=await loadMath()
  return new Set(equations.filter(({latex})=>equation(latex,convertLatexToMathMl) instanceof TextRun).map(({id})=>id))
}
export async function exportWordFile({doc,title,page,font='Arial',size=12,margins,boldNumbers=false,boldMarks=false,fields={},picturesBlocked=false,leaveOut=()=>{}}) {
  let hasEquations=false
  doc.descendants(node=>{if (node.type.name==='equationInline'||node.type.name==='equationBlock') hasEquations=true})
  const convertLatexToMathMl=hasEquations ? (await loadMath()).convertLatexToMathMl : null
  const data=doc.toJSON()
  const {labels,total}=assessment(doc)
  const running=runningSettings(page)
  const [short,long]=pageSizes[page.paper]
  const landscape=page.orientation==='Landscape'
  const bodyWidth=(landscape?long:short)-page.left-page.right
  const numbering=[]
  let questionIndex=0
  function inline(nodes,context={}) {
    return (nodes||[]).flatMap(node=>{
      const attrs=node.attrs||{}
      switch (node.type) {
        case 'text': return [new TextRun({children:node.text.split(/(\t)/).filter(Boolean).map(piece=>piece==='\t'?new Tab():piece),size:context.runSize,font:context.runFont,...formatRun(node)})]
        case 'equationInline': return [equation(attrs.latex,convertLatexToMathMl)]
        case 'assessmentMark': return [
          ...(attrs.align==='Right margin'&&context.markAtRight?[wordTab()]:[]),
          new TextRun({text:markText(attrs),bold:boldMarks||undefined}),
        ]
        case 'totalMarks': return [new TextRun({text:String(attrs.value??total),size:attrs.size?attrs.size*2:undefined,bold:attrs.bold,...(attrs.underline?{underline:{}}:{})})]
        // A tab with a line under it reaches the right edge, wherever the words end.
        case 'answerBlank': return [node===context.edgeBlank?wordTab():new TextRun('_'.repeat(16))]
        case 'hardBreak': return [new TextRun({break:1})]
        case 'tabCharacter': return [wordTab()]
        case 'runningField': return [new TextRun({text:fields[attrs.kind]||'',size:context.runSize,font:context.runFont,...formatRun(node)})]
        case 'pageNumber': return [new TextRun({size:context.runSize,font:context.runFont,...formatRun(node),children:attrs.format==='total'?['Page ',PageNumber.CURRENT,' of ',PageNumber.TOTAL_PAGES]:[PageNumber.CURRENT]})]
        default: return inline(node.content,context)
      }
    })
  }
  function paragraph(node,context={},extra={}) {
    const attrs=node.attrs||{}
    const hasRightMark=node.content?.some(item=>item.type==='assessmentMark'&&item.attrs?.align==='Right margin')
    const {label,depth=0,width=bodyWidth,list}=context
    const indent=depth*24+(attrs.marginLeft||0)
    const stops=[]
    if (label) stops.push({type:'left',position:twips(indent+24)})
    if (hasRightMark) stops.push({type:'right',position:twips(Math.max(20,width))})
    const content=node.content||[]
    const edgeBlank=!hasRightMark && content.findLast(item=>item.type!=='text'||item.text.trim())
    const toEdge=edgeBlank && edgeBlank.type==='answerBlank'
    if (toEdge) stops.push({type:'right',position:twips(Math.max(20,width)),leader:'underscore'})
    const isRightMark=item=>item.type==='assessmentMark'&&item.attrs?.align==='Right margin'
    const ordered=hasRightMark?[...content.filter(item=>!isRightMark(item)),...content.filter(isRightMark)]:content
    const children=inline(ordered,{markAtRight:hasRightMark,runSize:context.runSize,runFont:context.runFont,edgeBlank:toEdge?edgeBlank:undefined})
    if (label) children.unshift(new TextRun({text:label,bold:boldNumbers||undefined}),wordTab())
    return new Paragraph({
      children,
      heading:node.type==='heading'?HeadingLevel['HEADING_'+Math.min(6,attrs.level||1)]:undefined,
      alignment:alignment[attrs.textAlign]||context.alignment,
      indent:indent||label?{left:twips(indent+(label?24:0)),hanging:label?360:undefined}:undefined,
      spacing:{before:twips(attrs.marginTop||0),after:twips(attrs.marginBottom??5),line:Math.round((attrs.lineHeight||1.25)*240)},
      tabStops:stops,
      keepNext:attrs.keepWithNext||node.type==='heading',
      numbering:list,
      ...extra,
    })
  }
  async function render(nodes,context={width:bodyWidth}) {
    const blocks=[]
    let pendingLabel=context.label
    for (const node of nodes||[]) {
      const attrs=node.attrs||{}
      /** @type {any} */
      const next={...context,label:pendingLabel}
      if (pendingLabel && !['paragraph','heading','codeBlock','question','assessmentGroup','subquestionRow'].includes(node.type)) {
        blocks.push(paragraph({},next,{keepNext:true}))
        next.label=undefined
      }
      pendingLabel=undefined
      switch (node.type) {
        case 'paragraph': case 'heading': blocks.push(paragraph(node,next));break
        case 'codeBlock': {
          const code=(node.content||[]).map(item=>item.text||'').join('')
          const content=code.split(/\r?\n/).flatMap((text,index)=>[
            ...(index?[{type:'hardBreak'}]:[]),
            ...(text?[{type:'text',text}]:[]),
          ])
          blocks.push(paragraph({...node,content},next))
          break
        }
        case 'question': {
          const label=[next.label,labels[questionIndex++]].filter(Boolean).join(' ')
          blocks.push(...await render(node.content,{...next,depth:next.label?next.depth:Math.max(0,(attrs.level||1)-1),label}))
          break
        }
        case 'assessmentGroup': blocks.push(...await render(node.content,next));break
        case 'pageBreak': blocks.push(new Paragraph({children:[new PageBreak()]}));break
        case 'equationBlock': blocks.push(new Paragraph({alignment:AlignmentType.CENTER,children:[equation(attrs.latex,convertLatexToMathMl)]}));break
        case 'columns': {
          const count=Math.min(attrs.count===3?3:2,node.content.length)
          const cells=[]
          let offset=0
          for (let index=0;index<count;index++) {
            const length=Math.ceil((node.content.length-offset)/(count-index))
            cells.push(await render(node.content.slice(offset,offset+length),{...next,label:undefined,width:context.width/count-12}))
            offset+=length
          }
          if (cells.length) blocks.push(layoutTable(cells,twips(context.width)))
          break
        }
        case 'subquestionRow': {
          const weights=attrs.weights
          const sum=weights.reduce((total,weight)=>total+weight,0)
          const tracks=weights.map(weight=>context.width*weight/sum)
          const cells=[]
          let used=0
          for (const cell of node.content) {
            const {start,span}=cell.attrs
            const segments=tracks.slice(start,start+span)
            const width=segments.reduce((total,segment)=>total+segment,0)
            const left=start>0?attrs.columnGap/2:0
            const right=start+span<tracks.length?attrs.columnGap/2:0
            const content=await render(cell.content,{...next,label:used===0?next.label:undefined,width:Math.max(30,width-left-right)})
            cells.push(tableCell(content,{columnSpan:span,width:{type:WidthType.DXA,size:twips(width)},
              verticalAlign:VerticalAlign.TOP,margins:{...transparentMargins,left:twips(left),right:twips(right)}}))
            used+=span
          }
          for (const width of tracks.slice(used)) cells.push(tableCell([],{width:{type:WidthType.DXA,size:twips(width)}}))
          blocks.push(new Table({width:{type:WidthType.DXA,size:twips(context.width)},columnWidths:tracks.map(twips),borders:attrs.borders ? undefined : attrs.separators ? {...borderless,insideVertical:{style:BorderStyle.SINGLE,size:Math.max(1,Math.round((attrs.dividerWeight||1)*6)),color:cleanDividerColor(attrs.dividerColor).replace('#','').toUpperCase()}} : borderless,
            rows:[new TableRow({children:cells})]}))
          if (attrs.rowGap) blocks.push(new Paragraph({spacing:{line:twips(attrs.rowGap),lineRule:'exact',after:0}}))
          break
        }
        case 'table': {
          const rows=[]
          for (const row of node.content||[]) {
            const cellCount=row.content.reduce((sum,cell)=>sum+(cell.attrs?.colspan||1),0)
            const children=[]
            for (const cell of row.content) {
              const columnSpan=cell.attrs?.colspan||1
              const width=context.width/cellCount*columnSpan
              children.push(tableCell(await render(cell.content,{...next,width:width-12}),{
                columnSpan,rowSpan:cell.attrs?.rowspan||1,width:{size:twips(width),type:WidthType.DXA},
                shading:cell.type==='tableHeader'?{fill:'EEEEEE'}:undefined,
              }))
            }
            rows.push(new TableRow({children,...(row.attrs?.height>0?{height:{value:twips(row.attrs.height),rule:'atLeast'}}:{}),tableHeader:row.content.every(cell=>cell.type==='tableHeader')}))
          }
          if (rows.length) blocks.push(new Table({width:{size:twips(context.width),type:WidthType.DXA},rows}))
          break
        }
        case 'orderedList': case 'bulletList': {
          const reference='list-'+numbering.length
          const formats={'1':LevelFormat.DECIMAL,a:LevelFormat.LOWER_LETTER,A:LevelFormat.UPPER_LETTER,i:LevelFormat.LOWER_ROMAN,I:LevelFormat.UPPER_ROMAN}
          const bullet=node.type==='bulletList'
          numbering.push({reference,levels:[{
            level:0,start:attrs.start||1,format:bullet?LevelFormat.BULLET:formats[attrs.type]||LevelFormat.DECIMAL,
            text:bullet?'•':'%1.',style:{paragraph:{indent:{left:360,hanging:260}}},
          }]})
          for (const item of node.content||[]) {
            const [first,...rest]=item.content||[]
            blocks.push(paragraph(first||{},{...next,list:{reference,level:0}}))
            blocks.push(...await render(rest,next))
          }
          break
        }
        case 'workingSpace': {
          const height=Math.min(800,Math.max(12,Number(attrs.height)||96))
          if (attrs.kind==='Blank') blocks.push(new Paragraph({spacing:{after:0,line:twips(height),lineRule:'exact'}}))
          else {
            const width=Math.max(40,Math.round(context.width))
            blocks.push(new Paragraph({children:[await graphic(drawWork(attrs.kind,height),width,height,width,attrs.kind)]}))
          }
          break
        }
        case 'diagram': {
          const width=Math.min(context.width,attrs.width)
          await prepareGraphic(attrs)
          validateGraphic(attrs)
          const drawing=await graphic(drawGraphic(attrs),attrs.width,attrs.height,width,attrs.label||attrs.kind)
          blocks.push(new Paragraph({children:[drawing]}))
          break
        }
        case 'image': {
          const remote=isRemote(attrs.src)
          const controller=remote && !picturesBlocked ? new AbortController() : null
          const timeout=controller ? setTimeout(()=>controller.abort(),10_000) : null
          let url
          try {
            if (remote && picturesBlocked) throw new Error('Pictures are hidden.')
            const source=await fetch(attrs.src,{signal:controller?.signal})
            if (!source.ok) throw new Error('A picture could not be loaded for the Word file.')
            url=URL.createObjectURL(await source.blob())
            if (timeout!==null) clearTimeout(timeout)
            const image=new Image()
            image.src=url
            await image.decode()
            const width=Math.min(context.width,attrs.width||image.naturalWidth)
            const height=width*image.naturalHeight/image.naturalWidth
            const drawing=new ImageRun({type:'png',data:await png(url,width,height),transformation:{width,height},
              altText:{title:attrs.alt||'Image',description:attrs.alt||'',name:attrs.alt||'Image'}})
            blocks.push(new Paragraph({alignment:alignment[attrs.position?.toLowerCase()],children:[drawing]}))
          } catch (error) {
            if (!remote) throw error
            leaveOut()
            blocks.push(new Paragraph({alignment:alignment[attrs.position?.toLowerCase()],
              children:[new TextRun({text:`[Picture left out${attrs.alt?': '+attrs.alt:''}]`,italics:true})]}))
          } finally {
            if (timeout!==null) clearTimeout(timeout)
            if (url) URL.revokeObjectURL(url)
          }
          break
        }
        case 'horizontalRule':
          blocks.push(new Paragraph({border:{bottom:{style:BorderStyle.SINGLE,size:4,color:'808080'}}}));break
        default:
          if (node.content?.length) blocks.push(...await render(node.content,next))
      }
    }
    return blocks
  }
  const region=key=>{
    const positions=[AlignmentType.LEFT,AlignmentType.CENTER,AlignmentType.RIGHT]
    const cells=running[key].map((cell,index)=>cell.content.map(node=>paragraph(node,{alignment:positions[index],runSize:Math.round((running.size||9)*2),runFont:running.font==='test'?undefined:running.font},{spacing:{after:0}})))
    const activeCells=cells.filter((_,index)=>running[key][index].content.some(node=>node.content?.length))
    const blocks=!activeCells.length?[new Paragraph('')]:activeCells.length===1?activeCells[0]:[layoutTable(activeCells,twips(bodyWidth))]
    const header=key.toLowerCase().includes('header')
    const line=key.startsWith('first')?key+'Divider':header?'headerDivider':'footerDivider'
    if (running[line]??running[header?'headerDivider':'footerDivider']) {
      const rule=new Paragraph({border:{[header?'bottom':'top']:{style:BorderStyle.SINGLE,size:4,color:'888888'}},spacing:{before:0,after:0}})
      if (header) blocks.push(rule)
      else blocks.unshift(rule)
    }
    return blocks
  }
  const children=await render(data.content)
  const document=new Document({
    title,
    styles:{default:{
      document:{run:{font,size:Math.round(size*2)}},
      ...Object.fromEntries([2,1.5,1.17,1,1,.85].map((scale,index)=>[
        'heading'+(index+1),{run:{font,size:Math.round(size*scale*2),color:'000000',bold:true}},
      ])),
    }},
    numbering:{config:numbering},
    sections:[{
      properties:{
        titlePage:running.differentFirst,
        page:{
          size:{width:twips(short),height:twips(long),orientation:landscape?PageOrientation.LANDSCAPE:PageOrientation.PORTRAIT},
          margin:{left:twips(page.left),right:twips(page.right),top:twips(margins.top),bottom:twips(margins.bottom),
            header:twips(running.headerDistance),footer:twips(running.footerDistance)},
        },
      },
      headers:{default:new Header({children:region('header')}),...(running.differentFirst?{first:new Header({children:region('firstHeader')})}:{})},
      footers:{default:new Footer({children:region('footer')}),...(running.differentFirst?{first:new Footer({children:region('firstFooter')})}:{})},
      children,
    }],
  })
  return Packer.toBlob(document)
}
