// The small pieces that the bars are made of.
import {element} from './dom.js'
import {icon} from './icons.js'

// Somebody who tells the computer what to press says the words that are on the button, so those are always in its name.
const nameOf=(label,text)=>label.toLowerCase().includes(text.toLowerCase()) ? label : `${text}, ${label}`
/** Changes the words on a button. */
export function write(button,text,label=button.dataset.label) {
  const shown=button.querySelector('.tool-text')
  if (shown.textContent===String(text) && button.dataset.label===label) return
  button.dataset.label=button.title=label
  shown.textContent=String(text)
  button.setAttribute('aria-label',nameOf(label,String(text)))
}
/** A button with a picture on it, and its name when there is room for that.
 * @param {{label:string,icon?:string,text?:string|boolean,run?:(event:MouseEvent)=>void,menu?:boolean,className?:string,keys?:string,describe?:string}} options */
export function tool({label,icon:name,text=false,run,menu=false,className='',keys='',describe=''}) {
  const button=element('button','tool '+className)
  button.type='button'
  if (name) button.append(icon(name))
  if (text) button.append(element('span','tool-text',text===true ? label : text))
  button.dataset.label=describe||label
  button.setAttribute('aria-label',nameOf(describe||label,typeof text==='string' ? text : ''))
  button.title=(describe||label)+(keys ? ` (${keys})` : '')
  if (menu) {
    const arrow=icon('chevron-down')
    arrow.classList.add('arrow')
    button.append(arrow)
    button.setAttribute('aria-haspopup','menu')
    button.setAttribute('aria-expanded','false')
  }
  // The words on the page keep the cursor while a tool is used.
  button.addEventListener('pointerdown',event=>{if (event.pointerType==='mouse') event.preventDefault()})
  button.addEventListener('mousedown',event=>event.preventDefault())
  if (run) button.onclick=run
  return button
}
export function group(label,...items) {
  const host=element('div','tool-group')
  host.setAttribute('role','group')
  host.setAttribute('aria-label',label)
  host.append(...items.flat().filter(Boolean))
  return host
}
/** Two or more choices of which one is on. @param {string} label @param {{value:any,label:string,icon?:string,text?:boolean|string}[]} options @param {(value:any)=>void} pick */
export function choice(label,options,pick,className='') {
  const host=element('div','choice '+className)
  host.setAttribute('role','group')
  host.setAttribute('aria-label',label)
  const buttons=options.map(item=>{
    const button=tool({...item,text:item.text??!item.icon,run:()=>pick(item.value)})
    host.append(button)
    return button
  })
  return Object.assign(host,{show:value=>options.forEach((item,index)=>buttons[index].setAttribute('aria-pressed',String(item.value===value)))})
}
/** Sets the pressed look only when it changes, because assistive technology reads every change. */
export const press=(button,on)=>{if (button.getAttribute('aria-pressed')!==String(Boolean(on))) button.setAttribute('aria-pressed',String(Boolean(on)))}
export const enable=(button,on)=>{if (button.disabled===Boolean(on)) button.disabled=!on}
