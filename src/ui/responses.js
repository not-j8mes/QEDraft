// Shared visual response controls for the page, insertion menu and properties.
import {element} from './dom.js'
import {choice,tool} from './parts.js'
import {closeMenu,openPanel} from './menu.js'
import {spaceNames} from '../commands.js'

/** @param {any} app @param {{id?:string,at?:number|null}} [options] */
export function spacePicker(app,{id='',at=null}={}) {
  const host=element('div','response-picker'),cards=element('div','response-cards'),size=element('label','response-size'),input=element('input'),unit=element('span'),preview=element('div','response-preview')
  host.setAttribute('aria-label','Answer space')
  let kind='lines'
  input.type='number'
  input.required=true
  input.min='1'
  input.max='100'
  input.value='4'
  input.step='1'
  input.setAttribute('aria-label','Line count')
  size.append(unit,input)
  const buttons=[]
  const draw=()=>{
    for (const [name,button] of buttons) button.setAttribute('aria-pressed',String(name===kind))
    unit.textContent=kind==='lines' ? 'Lines' : 'Height (inches)'
    input.setAttribute('aria-label',kind==='lines' ? 'Line count' : 'Height in inches')
    input.min=kind==='lines' ? '1' : '0.25'
    input.max=kind==='lines' ? '100' : '40'
    input.step=kind==='lines' ? '1' : '0.25'
    preview.dataset.kind=kind
    const count=Math.max(1,Math.min(100,Number(input.value)||4))
    preview.style.backgroundSize=kind==='lines' ? `100% ${100/count}%` : ''
    preview.setAttribute('aria-label',kind==='lines' ? `${count} lines preview` : `${spaceNames[kind]} preview`)
  }
  for (const [name,label] of Object.entries(spaceNames)) {
    const button=tool({label,text:true,run:()=>{
      if (name===kind) return
      kind=name
      input.value=kind==='lines' ? '4' : kind==='grid'||kind==='axes' ? '2.5' : '1'
      draw()
    }})
    const sample=element('span','response-sample')
    sample.dataset.kind=name
    sample.setAttribute('aria-hidden','true')
    button.prepend(sample)
    cards.append(button)
    buttons.push([name,button])
  }
  cards.setAttribute('role','group')
  cards.setAttribute('aria-label','Kind of answer space')
  input.oninput=draw
  const insert=tool({label:'Add answer space',text:true,className:'primary',run:()=>{
    if (!input.reportValidity()) return
    const value=Number(input.value),height=kind==='lines' ? value*24 : Math.round(value*96)
    closeMenu()
    app.commands.at(at,()=>app.commands.space.run(kind,id,height))
  }})
  host.append(cards,preview,size,insert)
  draw()
  return host
}
export const openSpacePicker=(app,anchor,options={})=>openPanel(anchor,spacePicker(app,options),{focus:true})

/** Printable choices use the existing lettered list, so columns remain editable. */
export function choicePicker(app,{at=null}={}) {
  const host=element('div','response-picker'),sample=element('div','choice-preview')
  host.setAttribute('aria-label','Multiple-choice answers')
  let kind='letters',columns=1
  const draw=()=>{
    sample.style.gridTemplateColumns=`repeat(${columns},1fr)`
    sample.replaceChildren(...(kind==='letters' ? ['A. ______','B. ______','C. ______','D. ______'] : ['A. True','B. False']).map(text=>element('span','',text)))
    layouts.show(columns)
    kinds.show(kind)
  }
  const kinds=choice('Choice layout',[{value:'letters',label:'Lettered choices'},{value:'trueFalse',label:'True / false'}],value=>{kind=value;draw()})
  const layouts=choice('Choice columns',[1,2,4].map(value=>({value,label:`${value} column${value===1?'':'s'}`})),value=>{columns=value;draw()})
  const insert=tool({label:'Add choices',text:true,className:'primary',run:()=>{
    closeMenu()
    app.commands.at(at,()=>app.commands.choices.run(columns,kind))
  }})
  host.append(kinds,sample,layouts,insert)
  draw()
  return host
}
export const openChoicePicker=(app,anchor)=>openPanel(anchor,choicePicker(app),{focus:true})
