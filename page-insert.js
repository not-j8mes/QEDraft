// A small + in the margin of the page, beside the place between two questions or parts that the pointer is near.
// It opens a list of what can go there. Under the first question of an empty test, it is a short list of ways to start.
import {Plus} from 'lucide'
import {$,element} from './dom.js'

// How near to the place between two blocks the pointer has to be, in the words and beside them.
const near=7,beside=16,reachOut=110
/** @typedef {{y:number,left:number,right:number,above:string|null,below:string|null,level:number}} Gap */

/**
 * @param {{overlay:any,isOn:()=>boolean,icon:(icon:any,size?:number)=>any,openMenu:(items:any[],opener:any)=>void,
 *   menuFor:(gap:Gap)=>any[],startsFor:()=>{after:string|null,choices:any[][]}|null}} options
 */
export function createPageInsert({overlay,isOn,icon,openMenu,menuFor,startsFor}) {
  const {root,viewport}=overlay,page=$('printEditor')
  const button=element('button','insert-here'),line=element('div','insert-line'),starts=element('div','page-starts')
  button.type='button'
  button.id='insertHere'
  // The same things are in the toolbar, the sidebar and the menus, which the keyboard can reach.
  button.tabIndex=-1
  button.title='Insert here'
  button.setAttribute('aria-label','Insert here')
  button.setAttribute('aria-haspopup','menu')
  button.setAttribute('aria-expanded','false')
  button.append(icon(Plus,15))
  button.hidden=line.hidden=starts.hidden=true
  root.append(line,starts,button)
  /** @type {Gap[]|null} */
  let gaps=null
  /** @type {Gap|null} */
  let shown=null
  const idOf=node=>node?.dataset.questionId||null
  function find() {
    /** @type {Gap[]} */
    const found=[],papers=overlay.sheets()
    const paperOf=(box,y)=>overlay.paperAt((box.left+box.right)/2,y,papers)
    const first=node=>overlay.parts(node)[0],last=node=>overlay.parts(node).at(-1)
    // Questions in one list, one under the other. Parts beside each other have no place between them.
    const walk=(nodes,level)=>nodes.forEach((node,index)=>{
      const top=first(node),box=last(node),next=nodes[index+1],after=next && first(next),before=nodes[index-1] && last(nodes[index-1])
      const size={left:box.left,right:box.right,level}
      const joined=next && node.nextElementSibling===next && after.top>=box.bottom-2 && paperOf(after,after.top)===paperOf(box,box.bottom)
      const followed=nodes[index-1] && nodes[index-1].nextElementSibling===node && paperOf(top,top.top)===paperOf(before,before.bottom)
      if (!followed) found.push({left:top.left,right:top.right,level,y:top.top-5,above:null,below:idOf(node)})
      if (joined) found.push({...size,y:(box.bottom+after.top)/2,above:idOf(node),below:idOf(next)})
      else if (level===1 || !next) found.push({...size,y:box.bottom+6,above:idOf(node),below:null})
      const parts=[...node.querySelectorAll('.question[data-question-id]')].filter(part=>part.parentElement.closest('.question')===node)
      const stacked=parts.length && parts.every(part=>part.closest('.subquestion-row').children.length===1)
      if (stacked) parts.forEach((part,at)=>{
        const own=last(part),following=parts[at+1] && first(parts[at+1])
        if (following && paperOf(following,following.top)===paperOf(own,own.bottom))
          found.push({left:own.left,right:own.right,level:level+1,y:(own.bottom+following.top)/2,above:idOf(part),below:idOf(parts[at+1])})
      })
    })
    walk([...page.querySelectorAll('.question[data-level="1"]')],1)
    return found.filter(gap=>paperOf(gap,gap.y)>=0)
  }
  function show(gap) {
    if (shown===gap) return
    shown=gap
    button.hidden=!gap
    line.hidden=true
    if (!gap) return
    const papers=overlay.sheets(),paper=papers[overlay.paperAt((gap.left+gap.right)/2,gap.y,papers)],size=button.offsetWidth
    // In the margin, outside the handle of the question.
    const left=Math.max(paper.left+3,Math.min(gap.left-size-4,paper.left+(gap.left-paper.left)*.45-size/2),overlay.visible().left+2)
    button.style.left=left+'px'
    button.style.top=gap.y-size/2+'px'
    Object.assign(line.style,{left:left+size+'px',top:gap.y+'px',width:gap.right-left-size+'px'})
  }
  const busy=()=>button.getAttribute('aria-expanded')==='true'
  function look(event) {
    if (!isOn() || overlay.dragging || event.pointerType==='touch') return show(null)
    if (busy() || button.contains(event.target)) return
    if (root.contains(event.target)) return show(null)
    gaps ??= find()
    const {x,y}=overlay.point(event)
    let best=null
    for (const gap of gaps) {
      const reach=x<gap.left ? beside : near,away=Math.abs(y-gap.y)
      if (x>gap.right+beside || x<gap.left-reachOut || away>reach || best && away>=Math.abs(y-best.y)) continue
      best=gap
    }
    show(best)
  }
  viewport.addEventListener('pointermove',look,{passive:true})
  viewport.addEventListener('pointerleave',()=>{if (!busy()) show(null)})
  document.addEventListener('keydown',event=>{if (!button.contains(/** @type {any} */(event.target)) && !busy()) show(null)},true)
  button.addEventListener('pointerenter',()=>{line.hidden=false})
  button.addEventListener('pointerleave',()=>{if (!busy()) line.hidden=true})
  button.onpointerdown=event=>event.preventDefault()
  button.onclick=()=>{
    if (!shown) return
    line.hidden=false
    openMenu(menuFor(shown),button)
  }
  // Its menu closed. A press on the button also closes any menu, when there is none.
  new MutationObserver(([{oldValue}])=>{if (oldValue==='true' && !busy()) {line.hidden=true;show(null)}})
    .observe(button,{attributeFilter:['aria-expanded'],attributeOldValue:true})
  /** What an empty test offers, under the first question or where it would be. */
  function offer(on) {
    const now=on && isOn() ? startsFor() : null
    starts.hidden=!now
    if (!now) {starts.dataset.choices='';return}
    const names=now.choices.map(([label])=>label).join()
    if (starts.dataset.choices!==names) {
      starts.dataset.choices=names
      starts.replaceChildren(...now.choices.map(([label,run],index)=>{
        const choice=element('button',index || now.after ? '' : 'primary',label)
        choice.type='button'
        choice.onclick=run
        return choice
      }))
    }
    const own=now.after ? page.querySelector(`.question[data-question-id="${CSS.escape(now.after)}"]`) : null
    const last=own||page.querySelector('.ProseMirror')?.lastElementChild,box=overlay.measure(last||page)
    const words=own?.querySelector('.question-content'),left=words ? overlay.measure(words).left : box.left
    starts.style.left=left+'px'
    starts.style.top=(last ? box.bottom : box.top)+22+'px'
  }
  overlay.add({name:'insert',place(on) {
    if (!busy() && (!on || overlay.dragging)) show(null)
    offer(on)
  },changed() {gaps=null}})
  return {hide:()=>show(null)}
}
