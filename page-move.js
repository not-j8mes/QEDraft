import {GripVertical} from 'lucide'
import {$,element} from './dom.js'

/**
 * The grip beside each question on the printed page. Dragging it moves the question, and a click opens its actions.
 * A line shows where it will go. Only places on the same level are offered, so a drag never turns a question into a part.
 * @param {any} options
 */
export function createPageMove({overlay,getSelected,getEntry,getName,previewMove,moveQuestion,nameAfter,openMenu,actionsFor,icon}) {
  const {root}=overlay
  const grip=element('button','question-grip')
  const line=element('div','move-line')
  const label=element('span','move-name')
  const lifted=element('div','move-lifted')
  grip.id='questionGrip'
  grip.type='button'
  grip.title='Drag to move. Click for actions.'
  grip.setAttribute('aria-haspopup','menu')
  grip.setAttribute('aria-expanded','false')
  grip.append(icon(GripVertical,16))
  label.setAttribute('aria-hidden','true')
  line.append(label)
  grip.hidden=line.hidden=lifted.hidden=true
  root.append(lifted,line,grip)

  let hovered=null,shown=null,drag=null
  const nodeOf=id=>id ? $('printEditor').querySelector(`.question[data-question-id="${CSS.escape(id)}"]`) : null
  function place(on) {
    const node=on ? nodeOf(drag?.id) || nodeOf(hovered) || nodeOf(getSelected()) : null
    shown=node?.dataset.questionId||null
    grip.hidden=!node
    if (!node) return
    grip.classList.toggle('resting',shown!==hovered && !drag)
    grip.setAttribute('aria-label',`Move or change ${getName(shown)}`)
    if (drag) return
    const number=overlay.measure(node.querySelector(':scope > .question-label'))
    grip.style.left=Math.max(0,number.left-grip.offsetWidth-2)+'px'
    grip.style.top=(number.top+number.bottom)/2+'px'
  }
  /** Every place this question could go: before or after each question on its own level. */
  function placesFor(id) {
    const {level}=getEntry(id),places=[],own=nodeOf(id)
    for (const node of $('printEditor').querySelectorAll(`.question[data-level="${level}"]`)) {
      if (node===own || !node.dataset.questionId) continue
      const box=overlay.measure(node),{question,section,parent}=getEntry(node.dataset.questionId)
      // Parts printed side by side are ordered from left to right.
      const beside=node.closest('.subquestion-row')?.children.length>1
      for (const side of /** @type {const} */ (['before','after'])) {
        const move={id,sectionId:section.id,parentId:parent?.id??null,anchorId:question.id,side}
        if (previewMove(move).reason) continue
        const at=side==='before' ? (beside?box.left-4:box.top-4) : (beside?box.right+4:box.bottom+4)
        places.push({move,...(beside?{left:at,right:at,top:box.top,bottom:box.bottom}:{left:box.left,right:box.right,top:at,bottom:at})})
      }
    }
    return places
  }
  const away=({left,right,top,bottom},x,y)=>Math.hypot(Math.max(left-x,0,x-right),Math.max(top-y,0,y-bottom))
  grip.addEventListener('pointerdown',event=>{
    const id=shown
    if (!id) return
    let places=[],target=null
    const reset=()=>{drag=null;line.hidden=lifted.hidden=true;overlay.refresh()}
    overlay.follow(event,{
      handle:grip,
      begin() {
        places=placesFor(id)
        if (!places.length) return false
        drag={id}
        const box=overlay.measure(nodeOf(id))
        Object.assign(lifted.style,{left:box.left+'px',top:box.top+'px',width:box.right-box.left+'px',height:box.bottom-box.top+'px'})
        lifted.hidden=false
        return true
      },
      move(pointer) {
        const {x,y}=overlay.point({clientX:pointer.x,clientY:pointer.y})
        grip.style.left=x-grip.offsetWidth/2+'px'
        grip.style.top=y+'px'
        const best=places.reduce((near,item)=>away(item,x,y)<away(near,x,y)?item:near)
        if (best===target) return
        target=best
        line.hidden=false
        Object.assign(line.style,{left:best.left+'px',top:best.top+'px',width:Math.max(2,best.right-best.left)+'px',height:Math.max(2,best.bottom-best.top)+'px'})
        label.textContent='Becomes '+nameAfter(best.move)
      },
      drop() {
        reset()
        if (target) moveQuestion(target.move)
      },
      cancel:reset,
    })
  })
  grip.onclick=()=>{
    const entry=shown && getEntry(shown)
    if (entry) openMenu(actionsFor(entry),grip)
  }
  overlay.add({
    place,
    hover(event) {
      // The grip stays at the last question, so the pointer can cross the margin to reach it.
      const next=event ? event.target.closest?.('.question[data-question-id]')?.dataset.questionId || hovered : null
      if (next===hovered) return
      hovered=next
      overlay.place()
    },
  })
}
