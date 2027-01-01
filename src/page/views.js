// How the document is drawn on the page. Numbers, letters, marks and totals are beside the words and never among them.
import {Extension} from '@tiptap/core'
import {Plugin,PluginKey} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {drawGraphic,drawWork,graphicDefaults,prepareGraphic,validateGraphic} from '../graphics/draw.js'
import {renderMath} from '../math/runtime.js'
import {stripMathPlaceholders} from '../math/notation.js'
import {derive,marksText} from '../model/derive.js'
import {defaultStyle} from '../model/file.js'
import {Picture,nodes} from '../model/schema.js'

const element=(tag,className,text='')=>{
  const node=document.createElement(tag)
  node.className=className
  node.textContent=text
  return node
}
/** A node that is drawn from its attributes and that nothing is typed into. */
const drawn=(node,tag,className,draw)=>node.extend({addNodeView:()=>({node:first})=>{
  const dom=element(tag,className)
  dom.contentEditable='false'
  draw(dom,first.attrs)
  return {dom,ignoreMutation:()=>true,stopEvent:()=>dom.classList.contains('editing'),update(next) {
    if (next.type!==first.type) return false
    if (!next.hasMarkup(first.type,first.attrs,first.marks)) {first=next;draw(dom,next.attrs)}
    return true
  }}
}})
/** Draws an equation. A box that nothing was typed into yet takes the room of a digit, and only shows on the screen. */
export function drawMath(dom,latex) {
  const shown=stripMathPlaceholders(latex.replace(/\\placeholder(?:\[[^\]]*\])*\s*\{\s*\}/g,String.raw`\class{slot}{\phantom{0}}`))
  dom.dataset.latex=latex
  dom.setAttribute('aria-label','Equation: '+stripMathPlaceholders(latex))
  // Fractions in a sentence are as large as on a line of their own, so that they can be read.
  renderMath(dom,String.raw`\displaystyle `+shown,{defaultMode:'math'},stripMathPlaceholders(latex))
}
// While an equation is typed into, the equation editor is in its place and keeps itself up to date.
const math=(dom,{latex})=>{if (!dom.classList.contains('editing')) drawMath(dom,latex)}
function graphic(dom,attrs) {
  const show=()=>{
    try {validateGraphic(attrs);dom.replaceChildren(drawGraphic(attrs))}
    catch {dom.textContent='This graph cannot be drawn.'}
  }
  dom.style.width=attrs.width+'px'
  dom.dataset.align=attrs.align||'left'
  const ready=prepareGraphic(attrs)
  if (!ready) {show();return}
  const room=element('div','')
  room.style.aspectRatio=attrs.width+'/'+attrs.height
  dom.replaceChildren(room)
  ready.then(()=>{
    if (!room.isConnected) return
    show()
    dom.dispatchEvent(new Event('asset-ready',{bubbles:true}))
  }).catch(()=>{dom.textContent='This graph could not be loaded.'})
}
const works={blank:'Blank',lines:'Lined',grid:'Graph paper'}
/** The axes that students draw on, as wide as they look right for their height. */
function axes(height) {
  const drawn=Math.max(65,Math.min(650,height)),most=drawn<230 ? 5 : 10
  const art=drawGraphic({...graphicDefaults,height:drawn,width:Math.min(620,Math.max(160,Math.round(drawn*1.2))),xmin:-most,xmax:most,ymin:-most,ymax:most})
  art.style.height=height+'px'
  art.style.width='auto'
  return art
}
// A space that is taller than its page goes on at the top of the next one, in a piece of its own.
const AnswerSpace=nodes.AnswerSpace.extend({addNodeView:()=>({node,decorations})=>{
  const dom=element('div','answer-space')
  let shown=''
  dom.contentEditable='false'
  const update=(latest,around)=>{
    if (latest.type!==node.type) return false
    const {kind,height}=latest.attrs
    let pieces=around.find(item=>item.spec.pieces)?.spec.pieces||[]
    if (Math.abs(pieces.reduce((sum,piece)=>sum+piece.height,0)-height)>.5) pieces=[{height}]
    const key=JSON.stringify([kind,height,pieces])
    if (key===shown) return true
    shown=key
    dom.dataset.kind=kind
    dom.replaceChildren(...pieces.flatMap(({height,gap=0,next=0,dx=0,dy=0})=>{
      const piece=element('div','piece')
      piece.style.height=height+'px'
      if (dx || dy) {
        piece.classList.add('shift')
        piece.style.setProperty('--dx',dx+'px')
        piece.style.setProperty('--dy',dy+'px')
      }
      piece.append(kind==='axes' ? axes(height) : drawWork(works[kind],height))
      if (!gap) return [piece]
      const room=element('div','gap')
      room.style.height=gap+'px'
      room.dataset.page=String(next)
      return [piece,room]
    }))
    return true
  }
  update(node,decorations)
  return {dom,update,ignoreMutation:()=>true}
}})
function picture(dom,{src,alt,width,align}) {
  let image=dom.firstChild
  if (!image) {
    dom.append(image=document.createElement('img'))
    image.draggable=false
  }
  if (image.getAttribute('src')!==src) image.src=src
  image.alt=alt||''
  dom.style.width=width ? width+'px' : ''
  dom.dataset.align=align
}
const Question=nodes.Question.extend({addNodeView:()=>({node,decorations})=>{
  const dom=element('section','question'),label=element('span','question-label'),mark=element('span','mark'),contentDOM=element('div','question-content')
  for (const part of [label,mark]) part.contentEditable='false'
  dom.append(label,mark,contentDOM)
  function update(next,around) {
    if (next.type!==node.type) return false
    const facts=around.find(item=>item.spec.label)?.spec||{}
    dom.dataset.id=next.attrs.id
    dom.dataset.level=facts.level||1
    dom.classList.toggle('bare',Boolean(facts.bare))
    label.textContent=facts.label||''
    mark.textContent=facts.marks||''
    mark.hidden=!facts.marks
    return true
  }
  update(node,decorations)
  return {dom,contentDOM,update,ignoreMutation:change=>change.type!=='selection' && !contentDOM.contains(change.target)}
}})
const Parts=nodes.Parts.extend({addNodeView:()=>({node})=>{
  const dom=element('div','parts')
  const update=next=>{
    if (next.type!==node.type) return false
    const {columns,gap,rowGap,lines}=next.attrs
    dom.style.setProperty('--columns',columns)
    dom.style.columnGap=gap+'px'
    dom.style.rowGap=rowGap===null ? '' : rowGap+'px'
    dom.classList.toggle('beside',columns>1)
    dom.classList.toggle('ruled',lines)
    return true
  }
  update(node)
  return {dom,contentDOM:dom,update}
}})
export const views={Question,Parts,
  Math:drawn(nodes.Math,'span','math',math),MathBlock:drawn(nodes.MathBlock,'div','math-block',math),
  Diagram:drawn(nodes.Diagram,'div','diagram',graphic),Picture:drawn(Picture,'div','picture',picture),AnswerSpace,
  AnswerBlank:drawn(nodes.AnswerBlank,'span','answer-blank',()=>{}),
  PageBreak:drawn(nodes.PageBreak,'div','page-break',dom=>dom.replaceChildren(element('span','','Page break'))),
  TotalMarks:nodes.TotalMarks.extend({addNodeView:()=>({node,decorations})=>{
    const dom=element('span','total')
    const update=(next,around)=>{
      if (next.type!==node.type) return false
      dom.textContent=String(around.find(item=>item.spec.total!==undefined)?.spec.total??0)
      return true
    }
    update(node,decorations)
    return {dom,update,ignoreMutation:()=>true}
  }}),
}

const key=new PluginKey('facts')
const blank=node=>node.isTextblock && !node.content.size
/** Where the words of a question end, which is where marks go that follow them. */
function endOfWords(node,pos) {
  let end=null
  node.forEach((child,offset)=>{if (child.isTextblock && child.content.size) end=pos+1+offset+child.nodeSize-1})
  return end
}
function read(doc) {
  const style=doc.attrs.style||defaultStyle()
  const facts=derive(doc,style),found=[]
  doc.descendants((node,pos)=>{
    if (node.type.name==='totalMarks') found.push(Decoration.node(pos,pos+node.nodeSize,{},{total:facts.total}))
    if (node.type.name!=='question') return !node.isTextblock || node.content.size>0
    const own=facts.questions.get(node.attrs.id)
    if (!own) return true
    const text=own.assigned && style.markPlace!=='none' ? marksText(own.marks,style.marks) : '',after=['end','line'].includes(style.markPlace) ? endOfWords(node,pos) : null
    // With no words of its own, the first part goes beside the number.
    const bare=node.childCount===2 && node.lastChild.type.name==='parts' && blank(node.firstChild) && !text
    found.push(Decoration.node(pos,pos+node.nodeSize,{},{label:own.label,level:own.level,bare,marks:after===null?text:''}))
    if (text && after!==null) found.push(Decoration.widget(after,()=>element('span','mark '+(style.markPlace==='end'?'after':'below'),(style.markPlace==='end'?' ':'')+text),{side:1,key:style.markPlace+text,ignoreSelection:true}))
    return true
  })
  return {...facts,shown:DecorationSet.create(doc,found)}
}
/** The numbers, marks and totals of the test that is open. They are worked out again after every change. */
export const Facts=Extension.create({
  name:'facts',
  addProseMirrorPlugins:()=>[new Plugin({key,
    state:{init:(_,{doc})=>read(doc),apply:(tr,old)=>tr.docChanged ? read(tr.doc) : old},
    props:{decorations:state=>key.getState(state).shown},
  })],
})
export const factsOf=state=>key.getState(state)
