// What a test is made of. This one document is what is saved, what is written in and what prints.
import {Extension,Node,getSchema} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import {TableKit} from '@tiptap/extension-table'
import TextAlign from '@tiptap/extension-text-align'
import {TextStyleKit} from '@tiptap/extension-text-style'
import {graphicDefaults} from '../graphics/draw.js'

export const deepest=3
export const spaceKinds=['blank','lines','grid','axes']
// Attributes go through the clipboard as JSON, and one that is not what it should be becomes the usual one.
const attributes=defaults=>Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,{
  default:value,
  parseHTML:element=>{
    try {
      const read=JSON.parse(element.getAttribute('data-'+key.toLowerCase()))
      return value===null || typeof read===typeof value ? read : value
    } catch {return value}
  },
  renderHTML:attrs=>({['data-'+key.toLowerCase()]:JSON.stringify(attrs[key])}),
}]))
/** @param {string} name @param {Record<string,any>} defaults @param {Record<string,any>} [spec] */
function define(name,defaults,{hole=true,tag='div',className='',...spec}={}) {
  return Node.create({
    name,addAttributes:()=>attributes(defaults),
    parseHTML:()=>[{tag:`${tag}[data-node=${name}]`}],
    renderHTML:({HTMLAttributes})=>[tag,{...HTMLAttributes,'data-node':name,...(className?{class:className}:{})},...(hole?[0]:[])],
    ...spec,
  })
}
const atom=(name,defaults,spec={})=>define(name,defaults,{hole:false,atom:true,group:'block',...spec})
const inline=(name,defaults,spec={})=>atom(name,defaults,{tag:'span',group:'inline',inline:true,...spec})

export const nodes={
  // Its name, page setup and style are on the document itself, so Undo takes back a change to those as well.
  Test:Node.create({name:'doc',topNode:true,content:'(block | main)+',addAttributes:()=>({title:{default:''},page:{default:null},style:{default:null}})}),
  // The name of a part of the test. It goes on until the next one.
  Section:define('section',{id:'',restart:false},{className:'section',group:'main',content:'inline*',marks:'',defining:true}),
  // Words, equations, graphs and answer spaces in any order, and then the parts.
  Question:define('question',{id:'',marks:null,category:'',start:null,format:'',keep:true,newPage:false},
    {group:'main',content:'block+ parts?',defining:true,isolating:true}),
  Parts:define('parts',{columns:1,gap:20,rowGap:null,lines:false},{content:'question+',isolating:true}),
  // Things on one line of the title, such as a name on the left and a date on the right.
  Row:define('row',{},{group:'block',content:'paragraph{2,3}',isolating:true,className:'title-row'}),
  AnswerSpace:atom('answerSpace',{kind:'lines',height:96},{draggable:true}),
  Diagram:atom('diagram',{...graphicDefaults,align:'left'},{draggable:true}),
  MathBlock:atom('mathBlock',{latex:''}),
  PageBreak:atom('pageBreak',{}),
  Math:inline('math',{latex:''},{renderText:({node})=>node.attrs.latex}),
  AnswerBlank:inline('answerBlank',{},{renderText:()=>'____'}),
  TotalMarks:inline('totalMarks',{}),
}
const spacing={lineHeight:null,before:null,after:null,indent:0,keepWithNext:false}
const looks={lineHeight:value=>`line-height: ${value}`,before:value=>`margin-top: ${value}px`,after:value=>`margin-bottom: ${value}px`,indent:value=>value ? `padding-left: ${value*1.5}em` : ''}
const Spacing=Extension.create({
  name:'spacing',
  addGlobalAttributes:()=>[{types:['paragraph','heading'],attributes:Object.fromEntries(Object.entries(attributes(spacing)).map(([key,rule])=>[key,{
    ...rule,
    // Only what differs from the usual is written down, so the page stays light.
    renderHTML:attrs=>attrs[key]===spacing[key] ? {} : {...rule.renderHTML(attrs),...(looks[key]?{style:looks[key](attrs[key])}:{})},
  }]))}],
})
// Choices for an answer are a lettered list, and its columns say how many of them go beside each other.
const Columns=Extension.create({
  name:'listColumns',
  addGlobalAttributes:()=>[{types:['orderedList','bulletList'],attributes:attributes({columns:1})}],
})
// A picture is always kept inside the test. One on a website could change, disappear or tell that website who opened it.
export const safeImage=source=>typeof source==='string' && /^data:image\/(png|jpeg|gif|webp|avif|bmp);base64,[a-z0-9+/=]+$/i.test(source)
export const Picture=Image.extend({
  addAttributes() {return {...this.parent?.(),...attributes({width:null,align:'left'})}},
  parseHTML:()=>[{tag:'img[src]',getAttrs:dom=>safeImage(dom.getAttribute('src')) ? null : false}],
})
/** @param {{[name:string]:any}} [drawn] The same nodes with the way they are drawn on the page. */
export const extensions=(drawn={})=>[
  StarterKit.configure({document:false,link:false,blockquote:false,code:false,codeBlock:false,horizontalRule:false,trailingNode:false,
    heading:{levels:[1,2,3]}}),
  TextStyleKit,Highlight.configure({multicolor:true}),Subscript,Superscript,TextAlign.configure({types:['paragraph','heading']}),
  TableKit.configure({table:{resizable:true}}),Spacing,Columns,drawn.Picture||Picture,...Object.entries(nodes).map(([name,node])=>drawn[name]||node),
]
export const schema=getSchema(extensions())
