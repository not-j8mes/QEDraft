import { Extension, Node, mergeAttributes } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import {renderMath} from './math-runtime.js'
import { stripMathPlaceholders } from './math-notation.js'
import { assessment, markText } from './model.js'
import { drawGraphic, drawWork, graphicDefaults, prepareGraphic, validateGraphic } from './graphics.js'

function storedAttrs(defaults) {
  return Object.fromEntries(Object.entries(defaults).map(([key,value]) => [key,{
    default:value,
    parseHTML:element=>{
      try {
        const parsed=JSON.parse(element.getAttribute('data-'+key.toLowerCase()))
        return typeof parsed===typeof value ? parsed : value
      } catch { return value }
    },
    renderHTML:attrs=>({['data-'+key.toLowerCase()]:JSON.stringify(attrs[key])}),
  }]))
}
function atom(name, className, defaults, inline, render, renderText) {
  return Node.create({
    name, group:inline ? 'inline' : 'block', inline, atom:true, draggable:name==='diagram',
    ...(renderText ? {renderText:({node})=>renderText(node.attrs)} : {}),
    addAttributes:()=>storedAttrs(defaults),
    parseHTML:()=>[{tag:`[data-qe="${name}"]`}],
    renderHTML:({HTMLAttributes})=>[inline ? 'span' : 'div',mergeAttributes(HTMLAttributes,{'data-qe':name,class:className})],
    addNodeView() {
      return ({node})=>{
        const dom=document.createElement(inline ? 'span' : 'div')
        function update(next) {
          if (next.type.name !== name) return false
          dom.className=className
          dom.dataset.qe=name
          for (const [key,value] of Object.entries(next.attrs)) dom.setAttribute('data-'+key.toLowerCase(),JSON.stringify(value))
          render(dom,next.attrs)
          return true
        }
        update(node)
        return {dom,update}
      }
    },
  })
}
function equation(dom,{latex}) {
  if (dom.dataset.renderedLatex === latex) return
  if (typeof latex!=='string' || latex.length>10000) {dom.textContent='Invalid equation';return}
  dom.dataset.renderedLatex=latex
  dom.setAttribute('aria-label', 'Equation: '+latex)
  renderMath(dom,stripMathPlaceholders(latex),{defaultMode:dom.dataset.qe==='equationInline'?'inline-math':'math'},latex)
}
export const EquationInline=atom('equationInline','equation-inline',{latex:''},true,equation,({latex})=>latex)
export const EquationBlock=atom('equationBlock','equation-block',{latex:''},false,equation,({latex})=>latex)
export const AssessmentMark=atom('assessmentMark','mark',{value:1,format:0,align:'Inline',scope:'Add to total',category:''},true,(dom,attrs)=>{
  dom.classList.toggle('mark-right',attrs.align==='Right margin')
  dom.textContent=markText(attrs)
  dom.title=attrs.category
},markText)
export const TotalMarks=atom('totalMarks','total',{value:null},true,(dom,attrs)=>{dom.textContent=attrs.value??0})
export const Diagram=atom('diagram','diagram',{...graphicDefaults,qeId:''},false,(dom,attrs)=>{
  const signature=JSON.stringify(attrs)
  dom.dataset.graphRevision=signature
  dom.style.width=attrs.width+'px'
  const render=()=>{
    if (dom.dataset.graphRevision!==signature) return
    try {
      validateGraphic(attrs)
      dom.replaceChildren(drawGraphic(attrs))
    } catch { dom.textContent='Invalid diagram' }
  }
  const ready=prepareGraphic(attrs)
  if (ready) {
    const placeholder=document.createElement('div')
    placeholder.style.aspectRatio=attrs.width+'/'+attrs.height
    dom.replaceChildren(placeholder)
    ready.then(()=>{
      render()
      dom.dispatchEvent(new Event('asset-ready',{bubbles:true}))
    }).catch(()=>{if (dom.dataset.graphRevision===signature) dom.textContent='Unable to load the graph.'})
  } else render()
})
export const WorkingSpace=atom('workingSpace','working-space',{kind:'Blank',height:96,qeId:''},false,(dom,attrs)=>{
  const height=Math.min(800,Math.max(12,Number(attrs.height)||96))
  dom.style.height=height+'px'
  dom.replaceChildren(drawWork(attrs.kind,height))
})
export const PageBreak=atom('pageBreak','page-break',{},false,dom=>{
  dom.setAttribute('aria-label','Page break')
})
export const TabCharacter=Node.create({
  name:'tabCharacter',inline:true,group:'inline',atom:true,
  parseHTML:()=>[{tag:'span.tab-char'}],
  renderHTML:()=>['span',{class:'tab-char'},'\t'],
  renderText:()=>'\t',
})
export const Question=Node.create({
  name:'question',group:'block',content:'block+',defining:true,
  addAttributes:()=>storedAttrs({level:1,start:0,format:'',qeId:'',grouped:false}),
  parseHTML:()=>[{tag:'div[data-qe=question]',contentElement:'.question-content'}],
  addNodeView() {
    return ({node})=>{
      const dom=document.createElement('div')
      const label=document.createElement('span')
      const contentDOM=document.createElement('div')
      dom.className='question'
      dom.dataset.qe='question'
      label.className='question-label'
      label.contentEditable='false'
      contentDOM.className='question-content'
      dom.append(label,contentDOM)
      function update(next) {
        if (next.type.name!=='question') return false
        dom.dataset.level=next.attrs.level
        dom.dataset.questionId=next.attrs.qeId
        dom.classList.toggle('question-grouped',next.attrs.grouped)
        return true
      }
      update(node)
      return {dom,contentDOM,update,ignoreMutation:mutation=>mutation.type!=='selection' && !contentDOM.contains(mutation.target)}
    }
  },
  renderHTML:({HTMLAttributes,node})=>['div',mergeAttributes(HTMLAttributes,{
    'data-qe':'question',class:'question','data-level':node.attrs.level,
  }),['span',{class:'question-label',contenteditable:'false'}],['div',{class:'question-content'},0]],
})
export const AssessmentGroup=Node.create({
  name:'assessmentGroup',group:'block',content:'block+',
  parseHTML:()=>[{tag:'div.assessment-group'}],
  renderHTML:()=>['div',{class:'assessment-group'},0],
})
export const Columns=Node.create({
  name:'columns',group:'block',content:'block+',defining:true,
  addAttributes:()=>storedAttrs({count:2}),
  parseHTML:()=>[{tag:'div[data-qe=columns]'}],
  renderHTML:({HTMLAttributes,node})=>['div',mergeAttributes(HTMLAttributes,{
    'data-qe':'columns',class:'column-layout',style:`column-count:${node.attrs.count===3 ? 3 : 2}`,
  }),0],
})
export const SubquestionRow=Node.create({
  name:'subquestionRow',group:'block',content:'subquestionCell+',
  addAttributes:()=>storedAttrs({weights:[1],columnGap:20,rowGap:8,alignment:'independent',borders:false,separators:false}),
  parseHTML:()=>[{tag:'div.subquestion-row'}],
  renderHTML:({node,HTMLAttributes})=>{
    const {weights,columnGap,rowGap,alignment}=node.attrs
    const template=(Array.isArray(weights)?weights:[1]).slice(0,4).map(value=>`minmax(0,${Number(value)||1}fr)`).join(' ')
    return ['div',mergeAttributes(HTMLAttributes,{class:'subquestion-row','data-row-alignment':alignment,'data-grid-borders':node.attrs.borders,'data-grid-separators':node.attrs.separators,
      style:`grid-template-columns:${template};column-gap:${Number(columnGap)||0}px;--layout-column-gap:${Number(columnGap)||0}px;--layout-columns:${Array.isArray(weights)?weights.length:1};margin-bottom:${Number(rowGap)||0}px`}),0]
  },
})
export const SubquestionCell=Node.create({
  name:'subquestionCell',content:'block+',
  addAttributes:()=>storedAttrs({start:0,span:1,fraction:1}),
  parseHTML:()=>[{tag:'div.subquestion-cell'}],
  renderHTML:({node,HTMLAttributes})=>{
    const {start,span,fraction}=node.attrs
    return ['div',mergeAttributes(HTMLAttributes,{class:'subquestion-cell',
      style:`grid-column:${Number(start)+1} / span ${Number(span)||1};--column-fraction:${Number(fraction)||1};--layout-span:${Number(span)||1}`}),0]
  },
})
export const layoutKey=new PluginKey('qe-page-layout')
export const PageLayout=Extension.create({
  name:'qePageLayout',
  addProseMirrorPlugins() {
    return [new Plugin({
      key:layoutKey,
      state:{
        init:()=>DecorationSet.empty,
        apply(tr,old) {
          const layout=tr.getMeta(layoutKey)
          if (!layout) return tr.docChanged ? DecorationSet.empty : old
          const {gaps,wide}=layout
          const decorations=wide.map(({from,to})=>Decoration.node(from,to,{class:'pagination-wide'}))
          for (const {pos,height,kind,columns} of gaps) {
            decorations.push(Decoration.widget(pos,()=>{
              const gap=document.createElement(kind==='row' ? 'tr' : kind==='line' ? 'span' : 'div')
              gap.className='pagination-gap pagination-'+kind
              gap.dataset.position=pos
              gap.style.height=height+'px'
              if (kind==='row') {
                const cell=document.createElement('td')
                cell.colSpan=columns
                gap.append(cell)
              }
              gap.contentEditable='false'
              gap.setAttribute('aria-hidden','true')
              return gap
            },{side:-1,key:`gap-${pos}-${height}-${kind}-${columns||0}`}))
          }
          return DecorationSet.create(tr.doc,decorations)
        },
      },
      props:{decorations:state=>layoutKey.getState(state)},
    })]
  },
})
export const ParagraphFormatting=Extension.create({
  name:'qeParagraphFormatting',
  addGlobalAttributes() {
    const style=(prop,min,max,unit='')=>({
      default:null,
      parseHTML:el=>parseFloat(el.style[prop]) || null,
      renderHTML:attrs=>{
        const value=attrs[prop]
        return value!==null && Number.isFinite(value) ? {style:`${prop.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}:${Math.max(min,Math.min(max,value))}${unit}`} : {}
      },
    })
    return [{types:['paragraph','heading'],attributes:{
      lineHeight:style('lineHeight',.8,4),
      marginTop:style('marginTop',0,96,'px'),
      marginBottom:style('marginBottom',0,96,'px'),
      marginLeft:style('marginLeft',0,480,'px'),
      qePart:{default:null,parseHTML:el=>el.dataset.assessmentPart||null,renderHTML:attrs=>attrs.qePart ? {'data-assessment-part':attrs.qePart} : {}},
      keepWithNext:{default:false,parseHTML:el=>el.hasAttribute('data-keep'),renderHTML:attrs=>attrs.keepWithNext ? {'data-keep':''} : {}},
    }}]
  },
})
export const AssessmentDisplay=Extension.create({
  name:'qeAssessmentDisplay',
  addProseMirrorPlugins() {
    return [new Plugin({
      view(view) {
        function update(next,previous) {
          if (previous?.doc===next.state.doc) return
          const stats=assessment(next.state.doc)
          next.dom.querySelectorAll('.question-label').forEach((label,index)=>{label.textContent=stats.labels[index] || ''})
          next.dom.querySelectorAll('.total').forEach(total=>{
            if (total.dataset.value==='null') total.textContent=stats.total
          })
        }
        update(view)
        return {update}
      },
    })]
  },
})
