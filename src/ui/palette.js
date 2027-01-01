// The maths symbols and templates: in the panel under the toolbar and in the bar at the bottom.
import {element} from './dom.js'
import {icon} from './icons.js'
import {quickMath,searchMath,structureGroups,symbolGroups} from '../math/catalog.js'
import {mathRuntime,loadMath,renderMath} from '../math/runtime.js'

const memory='qedraft-symbols',signs={fraction:'½',power:'xⁿ',sqrt:'√',subscript:'xₙ',brackets:'( )',absolute:'|x|'}
function used() {
  try {return JSON.parse(localStorage.getItem(memory)||'[]')} catch {return []}
}
const all=[...quickMath,...Object.values(structureGroups).flat(),...Object.values(symbolGroups).flat()]
function remember(item) {
  const next=[item.id,...used().filter(id=>id!==item.id)].slice(0,16)
  try {localStorage.setItem(memory,JSON.stringify(next))} catch {}
}
/** A button with a piece of maths on it. */
export function mathTile(item,pick) {
  const button=element('button','tool math-tile'),face=element('span','math-face')
  button.type='button'
  button.title=item.label
  button.dataset.math=item.id
  button.setAttribute('aria-label',item.label)
  face.setAttribute('aria-hidden','true')
  const latex=item.preview||item.code.replace(/#[?@]/g,'\\square ')
  const draw=()=>renderMath(face,latex,{defaultMode:'inline-math'},signs[item.id])
  if (!mathRuntime && signs[item.id]) {
    face.textContent=signs[item.id]
    loadMath().then(draw).catch(()=>{})
  } else draw()
  button.append(face)
  button.addEventListener('mousedown',event=>event.preventDefault())
  button.onclick=()=>{remember(item);pick(item)}
  return button
}
const pagesOf=()=>{
  const recent=used().map(id=>all.find(item=>item.id===id)).filter(Boolean)
  const common=['Operators','Relations and inequalities','Greek letters'].flatMap(name=>symbolGroups[name])
  return {
    Common:[...(recent.length?[['Used last',recent]]:[]),['Templates',quickMath],['Symbols',common.slice(0,24)]],
    ...Object.fromEntries(Object.entries({
      Algebra:['Algebra','Logarithms','Inequalities','Systems of equations','Piecewise functions'],Trigonometry:['Trigonometry'],Calculus:['Calculus'],
      'Matrices and sets':['Matrices and vectors','Sets and intervals'],
    }).map(([name,groups])=>[name,groups.map(title=>[title,structureGroups[title]])])),
    Symbols:Object.entries(symbolGroups),
  }
}
/** @param {any} app @param {{only?:any[],start?:string,wide?:boolean}} options */
export function createPalette(app,{only,start='Common',wide=false}) {
  const host=element('div','palette'+(wide?' palette-wide':'')),body=element('div','palette-body')
  const pick=item=>app.equations.insert(item)
  const section=([title,items])=>{
    const part=element('section'),grid=element('div','math-tiles')
    grid.append(...items.map(item=>mathTile(item,pick)))
    part.append(element('h3','',title),grid)
    return part
  }
  if (only) {
    const grid=element('div','math-tiles')
    grid.append(...only.map(item=>mathTile(item,pick)))
    host.classList.add('palette-small')
    host.append(grid)
    return {host,focus:()=>/** @type {any} */(grid.firstElementChild)?.focus()}
  }
  const pages=pagesOf(),tabs=element('div','palette-tabs'),search=element('input','search')
  let now=pages[start] ? start : 'Common'
  search.type='search'
  search.placeholder='Find a symbol'
  search.setAttribute('aria-label','Find a symbol')
  function show() {
    const query=search.value.trim()
    for (const tab of tabs.children) tab.setAttribute('aria-pressed',String(!query && tab.textContent===now))
    if (!query) {body.replaceChildren(...pages[now].map(section));return}
    const found=searchMath(query)
    body.replaceChildren(found.length ? section(['Found',found]) : element('p','quiet-note',`Nothing matches “${query}”.`))
  }
  tabs.append(...Object.keys(pages).map(name=>{
    const tab=element('button','tab',name)
    tab.type='button'
    tab.addEventListener('mousedown',event=>event.preventDefault())
    tab.onclick=()=>{now=name;search.value='';show()}
    return tab
  }))
  search.oninput=show
  search.onkeydown=event=>{
    if (event.key==='Enter') {event.preventDefault();body.querySelector('button')?.click()}
  }
  const top=element('div','palette-top'),find=element('label','search-box')
  find.append(icon('search'),search)
  top.append(tabs,find)
  host.append(top,body)
  show()
  return {host,focus:()=>search.focus()}
}
/** The bar at the bottom of the window, for writing a lot of maths. @param {any} app @param {HTMLElement} host */
export function createMathbar(app,host) {
  let built=false
  const update=()=>{
    host.hidden=!app.settings.mathbar
    if (host.hidden || built) return
    built=true
    const {host:panel}=createPalette(app,{wide:true})
    const actions=element('div','mathbar-actions')
    const button=(label,name,run)=>{
      const made=element('button','tool')
      made.type='button'
      made.append(icon(name),element('span','tool-text',label))
      made.addEventListener('mousedown',event=>event.preventDefault())
      made.onclick=run
      return made
    }
    const close=button('Close','close',()=>app.toggle('mathbar'))
    close.querySelector('.tool-text').remove()
    close.setAttribute('aria-label','Close the maths bar')
    actions.append(button('New equation','sigma',()=>app.equations.add()),button('On its own line','lines',()=>app.equations.add({block:true})),
      button('Keyboard','keyboard',()=>{if (!app.equations.open) app.equations.add();setTimeout(()=>app.equations.keyboard(),60)}),close)
    host.append(panel,actions)
  }
  app.on('settings',update)
  update()
}
