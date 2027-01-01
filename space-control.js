import {ChevronDown,Minus,Plus} from 'lucide'
import {element,explainInvalid,markField} from './dom.js'
import {answerSpaces,inches,lines,linesHeight,pressHeight,printedHeight,spaceLimits,spaceOf} from './answer-space.js'

/** The menu of the answer space, the same under a question in the writing panel and beside it on the printed page.
 * @param {{question:any,parent:any,items:any[]}} entry
 * @param {{change:(question:any,work:string)=>void,fill:()=>void,share:(from:any,parts:any[])=>void}} actions
 * @returns {[string,()=>void,boolean?,boolean?][]} */
export function spaceMenu({question,parent,items},{change,fill,share}) {
  const {work}=spaceOf(question)
  const alike=parent ? items.filter(part=>!part.children.length) : []
  return [
    ...answerSpaces.map(([label,kind])=>/** @type {[string,()=>void,boolean,boolean]} */(
      [label,()=>change(question,kind),false,work===kind])),
    ['Fill the rest of the page',fill,work==='Answer line'],
    ...(alike.length>1 && alike.includes(question) ? [/** @type {[string,()=>void]} */(
      ['Same space for every part',()=>share(question,alike.filter(part=>part!==question))])] : []),
  ]
}

/**
 * The one control for the room students get to write in, under the question or part that it belongs to. It names the
 * kind, and its size is a number to type or to press up and down: lines for lined space, inches for the rest.
 * @param {{select:()=>boolean,openMenu:(opener:any)=>void,resize:(height:number)=>void,icon:(icon:any,size?:number)=>any,describedBy:string}} options
 */
export function createSpaceControl({select,openMenu,resize,icon,describedBy}) {
  const host=element('div','space-control')
  const kind=element('button','space-kind'),name=element('span')
  const size=element('span','space-measure'),amount=element('label','space-amount'),input=element('input'),unit=element('span')
  let space={work:'None',height:0},shown=''
  kind.type='button'
  kind.setAttribute('aria-haspopup','menu')
  kind.setAttribute('aria-expanded','false')
  kind.setAttribute('aria-describedby',describedBy)
  kind.onclick=()=>{if (select()) openMenu(kind)}
  input.type='number'
  input.setAttribute('aria-describedby',describedBy)
  amount.append(input,unit)
  const lined=()=>space.work==='Lined'
  const value=height=>String(lined()?lines(height):inches(height))
  // Shows the size there is, in place of whatever was typed.
  const reset=()=>{
    input.setCustomValidity('')
    input.value=value(space.height)
    markField(input)
  }
  const press=direction=>{
    if (!select()) return
    const height=pressHeight(space.work,space.height,direction)
    if (height!==space.height) resize(height)
    reset()
  }
  const step=(label,glyph,direction)=>{
    const button=element('button','space-step')
    button.type='button'
    button.title=label
    button.setAttribute('aria-label',label)
    button.setAttribute('aria-describedby',describedBy)
    button.append(icon(glyph,15))
    button.onclick=()=>press(direction)
    return button
  }
  const buttons=element('span','space-steps')
  buttons.append(step('Less space',Minus,-1),step('More space',Plus,1))
  size.append(amount,buttons)
  host.append(kind,size)
  explainInvalid(host)
  input.oninput=()=>{
    input.setCustomValidity('')
    if (!input.validity.valid) input.setCustomValidity(`Enter ${input.min} to ${input.max}.`)
    if (!input.value || !input.validity.valid || input.value===value(space.height) || !select()) return
    // The size shown is rounded, so only a number that was changed counts.
    const typed=Number(input.value)
    resize(lined()?linesHeight(typed):printedHeight({work:space.work,height:Math.round(typed*96)}))
  }
  input.onkeydown=event=>{
    const direction={ArrowUp:1,ArrowDown:-1}[event.key]
    if (!direction || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    press(direction)
  }
  // An empty number is not a size, so leaving it shows the one there is.
  input.onblur=()=>{if (!input.value && !input.validity.badInput) reset()}
  return {
    host,
    /** @param {{work:string,height:number}} next */
    show(next) {
      const none=next.work==='None',label=none ? 'Answer space' : answerSpaces.find(([,key])=>key===next.work)[0]
      space=next
      host.classList.toggle('empty',none)
      size.hidden=none
      if (shown!==label) {
        shown=label
        name.textContent=label
        kind.replaceChildren(...(none?[icon(Plus,15),name]:[name,icon(ChevronDown,14)]))
        kind.setAttribute('aria-label','Answer space: '+(none?'None':label))
        const [least,most]=spaceLimits(next.work)
        input.name=lined()?'lines':'height'
        input.min=String(lined()?1:Math.ceil(least/96*100)/100)
        input.max=String(lined()?lines(most):Math.floor(most/96*100)/100)
        input.step=lined()?'1':'any'
        input.setAttribute('aria-label',lined()?'Number of lines':'Height in inches')
      }
      unit.textContent=!lined() ? 'in' : lines(next.height)===1 ? 'line' : 'lines'
      if (input!==document.activeElement) reset()
    },
    focus() {
      ;(size.hidden?kind:input).focus()
      if (!size.hidden) input.select()
    },
  }
}
