import {
  AlignmentType, BorderStyle, BuilderElement, Document, Footer, Header, HeadingLevel, ImageRun,
  LevelFormat, Math as WordMath, MathFraction, MathLimitLower, MathLimitUpper, MathRadical, MathRun,
  MathSubScript, MathSubSuperScript, MathSuperScript, Packer, PageBreak,
  PageNumber, PageOrientation, Paragraph, Tab, Table, TableCell, TableRow, TextRun,
  VerticalAlign, WidthType, XmlComponent,
} from 'docx'
import {loadMath} from './math/runtime.js'
import {stripMathPlaceholders} from './math/notation.js'
import {drawGraphic,drawWork,graphicDefaults,prepareGraphic,validateGraphic} from './graphics/draw.js'
import {derive,marksText} from './model/derive.js'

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
const edge=36
/** Makes a Word document of a test. Word breaks its lines and pages itself, so the pages can differ from the printed ones.
 * @param {any} test @param {{width:number,height:number,top:number,bottom:number}} size The paper and the margins that the pages have. */
export async function exportWord(test,size) {
  const {title,page,style}=test,{questions,total}=derive(test.doc,style),source=JSON.stringify(test.doc)
  const convertLatexToMathMl=/"math(Block)?"/.test(source) ? (await loadMath()).convertLatexToMathMl : null
  const bodyWidth=size.width-page.left-page.right,numbering=[],points=style.size*4/3,labelRoom=Math.round(points*2.35)
  function inline(nodes) {
    return (nodes||[]).flatMap(node=>{
      switch (node.type) {
        case 'text': return [new TextRun({children:node.text.split(/(\t)/).filter(Boolean).map(piece=>piece==='\t'?new Tab():piece),...formatRun(node)})]
        case 'math': return [equation(node.attrs.latex,convertLatexToMathMl)]
        case 'totalMarks': return [new TextRun({text:String(total),...formatRun(node)})]
        case 'answerBlank': return [new TextRun('_'.repeat(16))]
        case 'hardBreak': return [new TextRun({break:1})]
        default: return inline(node.content)
      }
    })
  }
  /** @param {any} node @param {any} context `label` and `marks` go on this line, and only on the first one of a question. */
  function paragraph(node,context,extra={}) {
    const attrs=node.attrs||{},{label='',marks='',left=0,width=bodyWidth,list}=context,stops=[],children=inline(node.content)
    const indent=left+(attrs.indent||0)*points*1.5
    if (label) {
      stops.push({type:'left',position:twips(indent)})
      children.unshift(new TextRun({text:label,bold:style.boldNumbers||undefined}),wordTab())
    }
    if (marks) {
      const text=new TextRun({text:marks,bold:style.boldMarks||undefined})
      if (style.markPlace==='right') {
        stops.push({type:'right',position:twips(left+width)})
        children.push(wordTab(),text)
      } else children.push(new TextRun(' '),text)
    }
    const heading=node.type==='heading',section=node.type==='section'
    return new Paragraph({
      children,heading:heading ? HeadingLevel['HEADING_'+Math.min(6,attrs.level||1)] : section ? HeadingLevel.HEADING_2 : undefined,
      alignment:alignment[attrs.textAlign]||context.alignment,
      indent:indent ? {left:twips(indent),hanging:label ? twips(labelRoom) : undefined} : undefined,
      spacing:{before:twips(attrs.before||(section?6:0)),after:twips(attrs.after??8),line:Math.round((attrs.lineHeight||1.25)*240)},
      tabStops:stops,keepNext:attrs.keepWithNext||heading||section,numbering:list,...extra,
    })
  }
  const rows=(node,count)=>{
    const found=[]
    for (let at=0;at<node.content.length;at+=count) found.push(node.content.slice(at,at+count))
    return found
  }
  async function question(node,context) {
    const facts=questions.get(node.attrs.id)||{label:'',marks:0,assigned:false},left=(context.left||0)+labelRoom,width=context.width-labelRoom
    const words=[...node.content],first=words[0],bare=words.length===2 && words[1].type==='parts' && !first.content?.length
    const marks=facts.assigned && style.markPlace!=='none' ? marksText(facts.marks,style.marks) : ''
    const own={...context,left,width,label:facts.label,marks}
    if (node.attrs.newPage) own.break=true
    // With no words of its own, its number is on the line of the first part.
    if (bare && words[1].attrs.columns<2 && !marks) {
      const parts=words[1].content,blocks=await question(parts[0],{...context,before:(context.before||'')+facts.label+' '})
      for (const part of parts.slice(1)) blocks.push(...await question(part,{...context,left,width}))
      return blocks
    }
    own.label=(context.before||'')+own.label
    return render(words,own)
  }
  async function render(nodes,context) {
    const blocks=[]
    let {label='',marks=''}=context
    for (const node of nodes||[]) {
      const attrs=node.attrs||{},next={...context,label,marks},words=['paragraph','heading','section'].includes(node.type)
      // A graph or a list has no room for the number, so that gets a line of its own.
      if ((label || marks) && !words && !['question','parts'].includes(node.type)) blocks.push(paragraph({},next,{keepNext:true}))
      if (node.type!=='question') label=marks=''
      const inside={...context,label:'',marks:''}
      switch (node.type) {
        case 'paragraph': case 'heading': case 'section': blocks.push(paragraph(node,next,context.break && !blocks.length ? {pageBreakBefore:true} : {}));break
        case 'row': blocks.push(layoutTable(await Promise.all(node.content.map(item=>render([item],{...inside,width:context.width/node.content.length}))),twips(context.width)));break
        case 'question': blocks.push(...await question(node,{left:context.left||0,width:context.width}),new Paragraph({spacing:{line:twips(Math.max(1,context.part ? style.partGap : style.questionGap)),lineRule:'exact',after:0}}));break
        case 'parts': {
          if (next.label) blocks.push(paragraph({},next,{keepNext:true}))
          if (attrs.columns<2) {
            blocks.push(...await render(node.content,{left:context.left,width:context.width,part:true}))
            break
          }
          const wide=context.width/attrs.columns,made=[]
          for (const group of rows(node,attrs.columns)) {
            const cells=[]
            for (const part of group) cells.push(tableCell(await question(part,{left:0,width:wide-attrs.gap}),{width:{type:WidthType.DXA,size:twips(wide)},verticalAlign:VerticalAlign.TOP,margins:{...transparentMargins,right:twips(attrs.gap)}}))
            while (cells.length<attrs.columns) cells.push(tableCell([],{width:{type:WidthType.DXA,size:twips(wide)}}))
            made.push(new TableRow({children:cells,cantSplit:true}))
          }
          blocks.push(new Table({width:{type:WidthType.DXA,size:twips(context.width)},indent:{size:twips(context.left||0),type:WidthType.DXA},columnWidths:Array(attrs.columns).fill(twips(wide)),borders:attrs.lines ? undefined : borderless,rows:made}))
          break
        }
        case 'pageBreak': blocks.push(new Paragraph({children:[new PageBreak()]}));break
        case 'mathBlock': blocks.push(new Paragraph({alignment:AlignmentType.CENTER,children:[equation(attrs.latex,convertLatexToMathMl)]}));break
        case 'table': {
          const made=[]
          for (const row of node.content||[]) {
            const count=row.content.reduce((sum,cell)=>sum+(cell.attrs?.colspan||1),0),children=[]
            for (const cell of row.content) {
              const columnSpan=cell.attrs?.colspan||1,given=cell.attrs?.colwidth,width=given?.every(Boolean) ? given.reduce((sum,value)=>sum+value,0) : context.width/count*columnSpan
              children.push(tableCell(await render(cell.content,{width:width-12}),{columnSpan,rowSpan:cell.attrs?.rowspan||1,width:{size:twips(width),type:WidthType.DXA},shading:cell.type==='tableHeader' ? {fill:'EEEEEE'} : undefined}))
            }
            made.push(new TableRow({children,tableHeader:row.content.every(cell=>cell.type==='tableHeader')}))
          }
          if (made.length) blocks.push(new Table({width:{size:twips(context.width),type:WidthType.DXA},indent:{size:twips(context.left||0),type:WidthType.DXA},rows:made}))
          break
        }
        case 'orderedList': case 'bulletList': {
          const reference='list-'+numbering.length,bullet=node.type==='bulletList',left=(context.left||0)+24
          const formats={'1':LevelFormat.DECIMAL,a:LevelFormat.LOWER_LETTER,A:LevelFormat.UPPER_LETTER,i:LevelFormat.LOWER_ROMAN,I:LevelFormat.UPPER_ROMAN}
          numbering.push({reference,levels:[{level:0,start:attrs.start||1,format:bullet ? LevelFormat.BULLET : formats[attrs.type]||LevelFormat.DECIMAL,text:bullet?'•':'%1.',style:{paragraph:{indent:{left:twips(left),hanging:twips(20)}}}}]})
          for (const item of node.content||[]) {
            const [first,...rest]=item.content||[]
            blocks.push(paragraph(first||{},{list:{reference,level:0},width:context.width}))
            blocks.push(...await render(rest,{...inside,left}))
          }
          break
        }
        case 'answerSpace': {
          const height=Math.min(900,attrs.height),width=Math.max(40,Math.round(context.width)),indent={left:twips(context.left||0)}
          if (attrs.kind==='blank') blocks.push(new Paragraph({spacing:{after:0,line:twips(height),lineRule:'exact'}}))
          else if (attrs.kind==='axes') {
            const drawn=Math.min(650,Math.max(65,height)),wide=Math.min(width,Math.round(drawn*1.2)),most=drawn<230?5:10
            blocks.push(new Paragraph({indent,children:[await graphic(drawGraphic({...graphicDefaults,width:wide,height:drawn,xmin:-most,xmax:most,ymin:-most,ymax:most}),wide,drawn,wide,'Axes')]}))
          } else blocks.push(new Paragraph({indent,children:[await graphic(drawWork(attrs.kind==='lines'?'Lined':'Graph paper',height),width,height,width,attrs.kind==='lines'?'Lines to write on':'Graph paper')]}))
          break
        }
        case 'diagram': {
          const width=Math.min(context.width,attrs.width)
          await prepareGraphic(attrs)
          validateGraphic(attrs)
          blocks.push(new Paragraph({indent:attrs.align==='left' ? {left:twips(context.left||0)} : undefined,alignment:alignment[attrs.align],children:[await graphic(drawGraphic(attrs),attrs.width,attrs.height,width,attrs.label||attrs.kind)]}))
          break
        }
        case 'image': {
          const image=new Image()
          image.src=attrs.src
          await image.decode()
          const width=Math.min(context.width,attrs.width||image.naturalWidth),height=width*image.naturalHeight/image.naturalWidth,name=attrs.alt||'Picture'
          blocks.push(new Paragraph({indent:attrs.align==='left' ? {left:twips(context.left||0)} : undefined,alignment:alignment[attrs.align],
            children:[new ImageRun({type:'png',data:await png(attrs.src,width,height),transformation:{width,height},altText:{title:name,description:attrs.alt||'',name}})]}))
          break
        }
        default: if (node.content?.length) blocks.push(...await render(node.content,next))
      }
    }
    return blocks
  }
  const field=item=>typeof item==='string' ? new TextRun({text:item,size:18}) : item.field==='page' ? new TextRun({children:[PageNumber.CURRENT],size:18}) :
    item.field==='pages' ? new TextRun({children:[PageNumber.TOTAL_PAGES],size:18}) :
    new TextRun({text:item.field==='title' ? title : new Date().toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'}),size:18})
  const band=which=>page[which].some(cell=>cell.length) ? [new Paragraph({spacing:{after:0},tabStops:[{type:'center',position:twips(bodyWidth/2)},{type:'right',position:twips(bodyWidth)}],
    children:page[which].flatMap((cell,index)=>[...(index?[wordTab()]:[]),...cell.map(field)])})] : [new Paragraph('')]
  const none={first:new Header({children:[new Paragraph('')]})},children=await render(test.doc.content,{width:bodyWidth})
  const [short,long]=page.landscape ? [size.height,size.width] : [size.width,size.height]
  return Packer.toBlob(new Document({
    title,numbering:{config:numbering},
    styles:{default:{document:{run:{font:style.font,size:Math.round(style.size*2)}},
      ...Object.fromEntries([1.7,1.25,1.08].map((scale,index)=>['heading'+(index+1),{run:{font:style.font,size:Math.round(style.size*scale*2),color:'000000',bold:true}}]))}},
    sections:[{
      properties:{titlePage:!page.onFirst,page:{
        size:{width:twips(short),height:twips(long),orientation:page.landscape?PageOrientation.LANDSCAPE:PageOrientation.PORTRAIT},
        margin:{left:twips(page.left),right:twips(page.right),top:twips(size.top),bottom:twips(size.bottom),header:twips(edge),footer:twips(edge)},
      }},
      headers:{default:new Header({children:band('header')}),...(page.onFirst?{}:none)},
      footers:{default:new Footer({children:band('footer')}),...(page.onFirst?{}:{first:new Footer({children:[new Paragraph('')]})})},
      children:children.length ? children : [new Paragraph('')],
    }],
  }))
}
