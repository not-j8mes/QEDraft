import { Extension, Node, mergeAttributes } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import {Table,TableRow} from '@tiptap/extension-table'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import {renderMath} from './math-runtime.js'
import { stripMathPlaceholders } from './math-notation.js'
import { assessment, markText } from './model.js'
import { drawGraphic, drawWork, graphicDefaults, prepareGraphic, validateGraphic } from './graphics.js'
import {cleanDividerColor} from './subquestion-layout.js'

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
function equation(dom,{latex,display}) {
  if (dom.dataset.renderedLatex === JSON.stringify([latex,display])) return
  if (typeof latex!=='string' || latex.length>10000) {dom.textContent='Invalid equation';return}
  dom.dataset.renderedLatex=JSON.stringify([latex,display])
  const printableLatex=stripMathPlaceholders(latex)
  dom.setAttribute('aria-label', 'Equation: '+printableLatex)
  renderMath(dom,printableLatex,{defaultMode:dom.dataset.qe==='equationInline'&&!display?'inline-math':'math'},printableLatex)
}
export const EquationInline=atom('equationInline','equation-inline',{latex:'',display:false},true,equation,({latex})=>latex)
export const EquationBlock=atom('equationBlock','equation-block',{latex:''},false,equation,({latex})=>latex)
export const AssessmentMark=atom('assessmentMark','mark',{value:1,format:0,align:'Inline',scope:'Add to total',category:''},true,(dom,attrs)=>{
  dom.classList.toggle('mark-right',attrs.align==='Right margin')
  dom.textContent=markText(attrs)
  dom.title=attrs.category
},markText)
export const TotalMarks=atom('totalMarks','total',{value:null,size:0,bold:false,underline:false},true,(dom,attrs)=>{
  dom.textContent=attrs.value??0
  dom.style.fontSize=attrs.size>0?attrs.size+'pt':''
  dom.style.fontWeight=attrs.bold?'bold':''
  dom.style.textDecoration=attrs.underline?'underline':''
})
export const Diagram=atom('diagram','diagram',{...graphicDefaults,qeId:'',position:'Left'},false,(dom,attrs)=>{
  dom.dataset.graphicAlignment=attrs.position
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
// A line to write on inside a sentence. After the last word it goes on to the edge of the page.
export const AnswerBlank=atom('answerBlank','answer-blank',{},true,dom=>{dom.setAttribute('aria-label','Line to write on')},()=>'____')
const nothingAfter=(parent,index)=>{
  for (let i=index+1;i<parent.childCount;i++) {
    const node=parent.child(i)
    if (node.type.name==='hardBreak') return true
    if (!node.isText || node.text.trim()) return false
  }
  return true
}
function longBlanks(doc) {
  const found=[]
  doc.descendants((node,pos,parent,index)=>{
    if (node.type.name==='answerBlank' && nothingAfter(parent,index)) found.push(Decoration.node(pos,pos+node.nodeSize,{'data-to-edge':''}))
  })
  return DecorationSet.create(doc,found)
}
export const AnswerBlanks=Extension.create({
  name:'answerBlanks',
  addProseMirrorPlugins() {
    const key=new PluginKey('answerBlanks')
    return [new Plugin({
      key,
      state:{init:(_,{doc})=>longBlanks(doc),apply:(tr,old)=>tr.docChanged ? longBlanks(tr.doc) : old},
      props:{decorations:state=>key.getState(state)},
    })]
  },
})
// Tables made before December 2026 keep the width they had.
export const TestTable=Table.extend({
  addAttributes() {
    return {...this.parent?.(),fullWidth:{default:false,parseHTML:element=>element.hasAttribute('data-full-width'),
      renderHTML:({fullWidth})=>fullWidth?{'data-full-width':''}:{}}}
  },
})
export const TestTableRow=TableRow.extend({
  addAttributes() {
    return {...this.parent?.(),height:{default:null,parseHTML:element=>parseFloat(element.style.height)||null,
      renderHTML:({height})=>Number.isFinite(height)&&height>0?{style:`height:${Math.min(600,height)}px`}:{}}}
  },
})
export const PageBreak=atom('pageBreak','page-break',{},false,dom=>{
  dom.setAttribute('role','separator')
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
  addAttributes:()=>storedAttrs({level:1,start:0,format:'',qeId:'',grouped:false,keep:true}),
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
  addAttributes:()=>storedAttrs({count:2,titleRow:false}),
  parseHTML:()=>[{tag:'div[data-qe=columns]'}],
  renderHTML:({HTMLAttributes,node})=>['div',mergeAttributes(HTMLAttributes,{
    'data-qe':'columns',class:node.attrs.titleRow?'column-layout title-fields':'column-layout',style:`column-count:${node.attrs.count===3 ? 3 : 2}`,
  }),0],
})
export const SubquestionRow=Node.create({
  name:'subquestionRow',group:'block',content:'subquestionCell+',
  addAttributes:()=>storedAttrs({weights:[1],columnGap:20,rowGap:8,alignment:'independent',borders:false,separators:false,dividerWeight:1,dividerColor:'#000000'}),
  parseHTML:()=>[{tag:'div.subquestion-row'}],
  renderHTML:({node,HTMLAttributes})=>{
    const {weights,columnGap,rowGap,alignment}=node.attrs
    const template=(Array.isArray(weights)?weights:[1]).slice(0,4).map(value=>`minmax(0,${Number(value)||1}fr)`).join(' ')
    return ['div',mergeAttributes(HTMLAttributes,{class:'subquestion-row','data-row-alignment':alignment,'data-grid-borders':node.attrs.borders,'data-grid-separators':node.attrs.separators,
      style:`grid-template-columns:${template};column-gap:${Number(columnGap)||0}px;--layout-column-gap:${Number(columnGap)||0}px;--layout-columns:${Array.isArray(weights)?weights.length:1};--divider-weight:${Number(node.attrs.dividerWeight)||1}px;--divider-color:${cleanDividerColor(node.attrs.dividerColor)};margin-bottom:${Number(rowGap)||0}px`}),0]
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
          // The pages are laid out again in the same frame. Until then everything stays where it was, or the window would
          // move to where the cursor is without the space between the pages.
          if (!layout) return tr.docChanged ? old.map(tr.mapping,tr.doc) : old
          const {gaps,wide,shifts=[]}=layout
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
          // With two pages side by side, what is on a page is drawn beside or above where it is in the text.
          for (const {kind,from,to,x,y,clip} of shifts) {
            const style=`--shift-x:${x}px;--shift-y:${y}px`+(clip ? `;--shown:${clip}px` : '')
            decorations.push(kind==='line' ? Decoration.inline(from,to,{class:'page-shift shift-line',style})
              : Decoration.node(from,to,{class:kind==='block'?'page-shift':kind==='work'?'page-shift shift-work':'shift-'+kind,style}))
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
