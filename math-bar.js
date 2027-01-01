// The maths bar along the bottom of the window. It shows one kind of symbol or formula at a time, and pressing one puts
// it where the cursor is. It is opened and closed with its button, and stays as it was left.
import {X} from 'lucide'
import {$,element} from './dom.js'
import {bindRoving} from './editor-commands.js'
import {mathTile} from './math-editor.js'
import {quickMath,structureGroups,symbolGroups} from './math-catalog.js'
import {loadMath,mathRuntime} from './math-runtime.js'

const symbol=(group,...names)=>symbolGroups[group].filter(({label})=>names.includes(label))
const all=name=>[...symbolGroups[name]||[],...structureGroups[name]||[]]
/** What the tabs show. What is used most in a mathematics test comes first. @type {[string,any[]][]} */
const tabs=[
  ['Common',[...quickMath,structureGroups.Algebra.find(({label})=>label==='Indexed root'),
    ...symbol('Operators','Multiply','Divide','Plus or minus'),...symbol('Relations and inequalities','Not equal','Less than or equal','Greater than or equal'),
    ...symbol('Greek letters','Pi','Theta'),...symbol('Trigonometric notation','Degree sign'),...symbol('Calculus','Infinity')]],
  ['Greek',all('Greek letters')],['Operators',all('Operators')],['Inequalities',[...all('Relations and inequalities'),...all('Inequalities')]],
  ['Algebra',[...all('Algebra'),...all('Logarithms'),...all('Systems of equations'),...all('Piecewise functions')]],
  ['Trigonometry',[...all('Trigonometric notation'),...all('Trigonometry')]],['Geometry',all('Geometry')],['Sets',[...all('Sets'),...all('Sets and intervals')]],
  ['Calculus',all('Calculus')],['Matrices',all('Matrices and vectors')],['Logic',all('Other symbols')],
]

/** @param {{icon:(icon:any,size?:number)=>any,remember:(changes:any)=>void,preferences:any,changed:()=>void,listen:(host:any)=>void}} options */
export function createMathBar({icon,remember,preferences,changed,listen}) {
  const host=$('mathBar'),toggle=$('mathBarToggle')
  const kinds=element('div','math-bar-tabs'),tiles=element('div','math-bar-tiles'),close=element('button','math-bar-close')
  kinds.setAttribute('role','tablist')
  kinds.setAttribute('aria-label','Kinds of symbols')
  tiles.setAttribute('role','tabpanel')
  tiles.id='mathBarTiles'
  close.type='button'
  close.title='Hide the maths bar'
  close.setAttribute('aria-label','Hide the maths bar')
  close.append(icon(X,15))
  let shown='Common'
  const buttons=tabs.map(([name])=>{
    const button=element('button','',name)
    button.type='button'
    button.setAttribute('role','tab')
    button.setAttribute('aria-controls',tiles.id)
    button.onclick=()=>show(name)
    return button
  })
  kinds.append(...buttons)
  host.append(kinds,tiles,close)
  function show(name) {
    shown=name
    buttons.forEach(button=>button.setAttribute('aria-selected',String(button.textContent===name)))
    tiles.replaceChildren(...(tabs.find(([tab])=>tab===name)?.[1]||[]).filter(Boolean).map(mathTile))
    tiles.setAttribute('aria-label',name)
    tiles.scrollLeft=0
  }
  function setOpen(open) {
    host.hidden=!open
    toggle.setAttribute('aria-expanded',String(open))
    if (!open) return
    show(shown)
    // The notation is drawn properly once the equations can be.
    if (!mathRuntime) loadMath().then(()=>{if (!host.hidden) show(shown)}).catch(()=>{})
  }
  function change(open) {
    if (open===!host.hidden) return
    setOpen(open)
    remember({mathBar:open})
    changed()
  }
  toggle.onclick=()=>change(host.hidden)
  close.onclick=()=>{
    change(false)
    toggle.focus({preventScroll:true})
  }
  listen(host)
  bindRoving(kinds)
  bindRoving(tiles)
  return {
    /** The bar belongs to the pages. Writing one question at a time has its own buttons. */
    arrange:onPages=>setOpen(onPages && preferences.mathBar===true),
    open() {
      change(true)
      const input=document.activeElement
      if (!input?.closest('.inline-equation-editor')) buttons[tabs.findIndex(([name])=>name===shown)].focus()
    },
  }
}
