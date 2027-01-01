import {$,element} from './dom.js'
import {bindMarkInput} from './mark-controls.js'

/**
 * Changes marks where they are printed. Enter keeps them, Escape puts the old ones back, and Tab goes on to the next question.
 * @param {any} options
 */
export function createPageMarks({overlay,getEntry,getName,getOrder,select,change,restore}) {
  let open=null
  const questionOf=id=>$('printEditor').querySelector(`.question[data-question-id="${CSS.escape(id)}"]`)
  const markOf=node=>[...node.querySelectorAll('.mark')].find(mark=>mark.closest('.question')===node)
  function close(toPage=false) {
    if (!open) return
    const {box,control}=open
    open=null
    control.dispose()
    box.remove()
    if (toPage) overlay.viewport.focus({preventScroll:true})
  }
  function place(on) {
    if (!open) return
    const node=on ? questionOf(open.id) : null
    if (!node) {close();return}
    const mark=markOf(node),line=overlay.measure(mark||node.querySelector(':scope > .question-label'))
    // Marks that are not set yet go where they usually print.
    const right=mark && !mark.classList.contains('mark-right') ? Math.max(line.right,line.left+open.box.offsetWidth) : overlay.parts(node)[0].right
    open.box.style.left=Math.max(4,right-open.box.offsetWidth)+'px'
    open.box.style.top=(line.top+line.bottom)/2+'px'
  }
  function edit(id) {
    if (open?.id===id) {open.input.focus();return}
    close()
    const entry=getEntry(id)
    if (!entry || !questionOf(id)) return
    select(id)
    const box=element('div','page-marks'),input=element('input')
    Object.assign(input,{type:'number',min:'0',max:'9999',step:'any',id:'pageMarks'})
    input.setAttribute('aria-label',`Marks for ${getName(id)}`)
    box.append(input,element('span','','marks'))
    overlay.root.append(box)
    const control=bindMarkInput(input,{
      getQuestion:()=>getEntry(id)?.question,change,restore,place:note=>box.append(note),
      leave:keyboard=>{if (open?.input===input) close(keyboard)},
    })
    open={id,box,input,control}
    control.sync(entry.question)
    input.addEventListener('keydown',event=>{
      if (event.key!=='Tab' || control.wrong) return
      const order=getOrder(),next=order[order.indexOf(id)+(event.shiftKey?-1:1)]
      if (!next) return
      event.preventDefault()
      edit(next)
    })
    overlay.place()
    input.focus({preventScroll:true})
    input.select()
    box.scrollIntoView({block:'nearest'})
  }
  overlay.add({place})
  return {edit}
}
