// Menus and the small panels that open from a button. One is open at a time, and Escape or a press elsewhere closes it.
import {element} from './dom.js'
import {icon} from './icons.js'

/** @typedef {{label?:string,icon?:string,keys?:string,hint?:string,checked?:boolean,disabled?:boolean,danger?:boolean,line?:boolean,title?:string,run?:()=>void,sub?:Item[],node?:Node}} Item */
/** @type {{panel:HTMLElement,anchor:any,close:(focus?:boolean)=>void}|null} */
let shown=null
export const closeMenu=(focus=false)=>shown?.close(focus)
export const menuOpen=()=>Boolean(shown)

function place(panel,anchor,side) {
  const at=anchor instanceof Element ? anchor.getBoundingClientRect() : anchor,box=panel.getBoundingClientRect(),edge=8
  const right=at.right??at.left,below=innerHeight-(at.bottom??at.top)-edge,above=at.top-edge
  let left=side==='end' ? right-box.width : at.left,top=(at.bottom??at.top)+4
  if (box.height>below && above>below) top=Math.max(edge,at.top-4-Math.min(box.height,above))
  panel.style.maxHeight=Math.max(160,top>at.top ? below-4 : above-4)+'px'
  panel.style.left=Math.max(edge,Math.min(left,innerWidth-box.width-edge))+'px'
  panel.style.top=top+'px'
}
/** Opens a panel from a button. The same button closes it again.
 * @param {any} anchor An element, or a place on the screen. @param {HTMLElement} panel
 * @param {{side?:'start'|'end',focus?:boolean,closed?:()=>void,keep?:(target:any)=>boolean}} [options] */
export function openPanel(anchor,panel,{side='start',focus=false,closed,keep=()=>false}={}) {
  const same=shown?.anchor===anchor && anchor instanceof Element
  shown?.close()
  if (same) return null
  const before=document.activeElement,listening=new AbortController(),{signal}=listening
  panel.classList.add('popover')
  // An open dialog is in front of everything that is not in it.
  ;([...document.querySelectorAll('dialog[open]')].at(-1)||document.body).append(panel)
  place(panel,anchor,side)
  const close=(back=false)=>{
    if (shown?.panel!==panel) return
    shown=null
    listening.abort()
    const held=panel.contains(document.activeElement)
    panel.remove()
    if (anchor instanceof Element) anchor.setAttribute('aria-expanded','false')
    if (back || held) (/** @type {HTMLElement} */(before)?.isConnected ? /** @type {HTMLElement} */(before) : anchor instanceof HTMLElement ? anchor : null)?.focus({preventScroll:true})
    closed?.()
  }
  shown={panel,anchor,close}
  if (anchor instanceof Element) anchor.setAttribute('aria-expanded','true')
  document.addEventListener('pointerdown',event=>{
    const target=/** @type {any} */(event.target)
    if (!panel.contains(target) && !(anchor instanceof Element && anchor.contains(target)) && !keep(target)) close()
  },{capture:true,signal})
  document.addEventListener('keydown',event=>{
    if (event.key!=='Escape') return
    event.preventDefault()
    event.stopPropagation()
    close(true)
  },{capture:true,signal})
  addEventListener('resize',()=>close(),{signal})
  if (focus) /** @type {HTMLElement|null} */(panel.querySelector('[autofocus],button:not(:disabled),input'))?.focus()
  return {close,place:()=>place(panel,anchor,side)}
}
function row(item,close) {
  const button=element('button','menu-item')
  button.type='button'
  button.tabIndex=-1
  button.setAttribute('role',item.checked===undefined ? 'menuitem' : 'menuitemcheckbox')
  if (item.checked!==undefined) button.setAttribute('aria-checked',String(item.checked))
  button.append(item.icon ? icon(item.icon) : element('span','icon'),element('span','menu-label',item.label))
  if (item.hint) button.append(element('span','menu-hint',item.hint))
  if (item.keys) button.append(element('kbd','',item.keys))
  button.disabled=Boolean(item.disabled)
  if (item.danger) button.classList.add('danger')
  if (item.sub) {
    button.append(icon('chevron-right'))
    button.setAttribute('aria-haspopup','menu')
  } else button.onclick=()=>{close(false);item.run?.()}
  return button
}
/** @param {any} anchor @param {Item[]} items @param {{side?:'start'|'end',label?:string,keyboard?:boolean,closed?:()=>void}} [options] */
export function openMenu(anchor,items,{side='start',label='',keyboard=false,closed}={}) {
  const panel=element('div','menu')
  panel.setAttribute('role','menu')
  if (label) panel.setAttribute('aria-label',label)
  let opened=null
  const fill=(list,back)=>{
    const embedded=list.find(item=>item.node)
    panel.setAttribute('role',embedded ? 'dialog' : 'menu')
    if (label) panel.setAttribute('aria-label',embedded?.node instanceof Element ? embedded.node.getAttribute('aria-label')||label : label)
    const rows=list.map(item=>{
      if (item.line) {const line=element('hr');line.setAttribute('role','separator');return line}
      if (item.title) return element('div','menu-title',item.title)
      if (item.node) return item.node
      const button=row(item,()=>opened?.close())
      if (item.sub) button.onclick=()=>{fill(item.sub,()=>fill(items));opened?.place();panel.querySelector('button')?.focus()}
      return button
    })
    if (back) {
      const button=element('button','menu-item menu-back','Back')
      button.type='button'
      button.prepend(icon('chevron-left'))
      button.onclick=()=>{back();opened?.place();panel.querySelector('button')?.focus()}
      rows.unshift(button)
    }
    panel.replaceChildren(...rows)
  }
  fill(items)
  panel.addEventListener('keydown',event=>{
    // Embedded layout pickers keep native fields and Tab navigation.
    if (event.target.closest?.('.response-picker') || event.key==='Tab' && panel.querySelector('.response-picker')) return
    const rows=[...panel.querySelectorAll('button:not(:disabled)')],at=rows.indexOf(document.activeElement)
    const go={ArrowDown:at+1,ArrowUp:at<0?rows.length-1:at-1,Home:0,End:rows.length-1}[event.key]
    if (go!==undefined) {event.preventDefault();rows[(go+rows.length)%rows.length]?.focus()}
    else if (event.key==='Tab') {event.preventDefault();opened?.close(true)}
    else if (event.key.length===1 && !event.metaKey && !event.ctrlKey) {
      const next=[...rows.slice(at+1),...rows.slice(0,at+1)].find(item=>item.textContent.trim().toLowerCase().startsWith(event.key.toLowerCase()))
      next?.focus()
    }
  })
  panel.addEventListener('pointermove',event=>{
    const target=/** @type {any} */(event.target).closest('.menu-item:not(:disabled)')
    if (target && target!==document.activeElement && panel.contains(document.activeElement)) target.focus()
  })
  opened=openPanel(anchor,panel,{side,closed})
  if (opened && keyboard) panel.querySelector('button:not(:disabled)')?.focus()
  return opened
}
