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
  // Beside the number of the question under the pointer, and beside that of the selected one.
  const cue=element('div','question-cue'),chosen=element('div','question-chosen')
  grip.dataset.tool='question'
  grip.id='questionGrip'
  grip.type='button'
  grip.title='Drag to move. Click for actions.'
  grip.setAttribute('aria-haspopup','menu')
  grip.setAttribute('aria-expanded','false')
  grip.append(icon(GripVertical,16))
  label.setAttribute('aria-hidden','true')
  line.append(label)
  grip.hidden=line.hidden=lifted.hidden=cue.hidden=chosen.hidden=true
  root.append(cue,chosen,lifted,line,grip)

  let shown=null,gap=null
  const nodeOf=id=>id ? $('printEditor').querySelector(`.question[data-question-id="${CSS.escape(id)}"]`) : null
  const numberOf=node=>overlay.measure(node.querySelector(':scope > .question-label'))
  // Beside the number when nothing is there. Otherwise in the nearest margin of the page, on the same line.
  function gripPlace(number) {
    const size={width:grip.offsetWidth,height:grip.offsetHeight},top=(number.top+number.bottom-size.height)/2
    const [start,end]=overlay.margins(number),bar=root.querySelector('.space-bar:not([hidden])')
    const margins=[start-size.width-4,end+4].sort((a,b)=>Math.abs(a-number.left)-Math.abs(b-number.left))
    const free=overlay.clear([number.left-size.width-4,...margins].map(left=>({left,top})),size,bar?[overlay.measure(bar)]:[])
    return {left:free?.left??Math.max(overlay.visible().left,number.left-size.width-4),crowded:!free,middle:top+size.height/2}
  }
  function beside(item,node) {
    overlay.fade(item,Boolean(node))
    if (!node) return
    const number=numberOf(node)
    Object.assign(item.style,{left:number.left-5+'px',top:number.top+'px',width:number.right-number.left+8+'px',height:number.bottom-number.top+'px'})
  }
  function place(on,target) {
    if (overlay.dragging) return
    const active=target?.tool==='question' ? target.id : null
    const selected=on ? nodeOf(getSelected()) : null
    const node=on ? nodeOf(active) || selected : null
    beside(cue,on ? nodeOf(active) : null)
    cue.classList.toggle('chosen',active===getSelected())
    // One thing is marked at a time, so a space or a picture that is in use takes the place of its question.
    const other=[target,overlay.chosen].some(item=>item && item.tool!=='question')
    beside(chosen,active===getSelected() || other ? null : selected)
    chosen.classList.toggle('dim',Boolean(active))
    shown=node?.dataset.questionId||null
    grip.hidden=!node
    gap=null
    if (!node) return
    grip.setAttribute('aria-label',`Move or change ${getName(shown)}`)
    if (overlay.rest(grip,!active)) return
    const number=numberOf(node),{left,crowded,middle}=gripPlace(number),right=left+grip.offsetWidth
    // With no room anywhere, the same actions are in the menu of the question. The keyboard can still bring the grip out.
    grip.classList.toggle('crowded',crowded)
    grip.style.left=left+'px'
    grip.style.top=middle+'px'
    if (active && !crowded) gap={left:Math.min(right,number.left),right:Math.max(left,number.right),top:number.top-4,bottom:number.bottom+4}
  }
  /** Every place this question could go: before or after each question on its own level. */
  function placesFor(id) {
    const {level}=getEntry(id),places=[],own=nodeOf(id)
    for (const node of $('printEditor').querySelectorAll(`.question[data-level="${level}"]`)) {
      if (node===own || !node.dataset.questionId) continue
      const boxes=overlay.parts(node),{question,section,parent}=getEntry(node.dataset.questionId)
      // Parts printed side by side are ordered from left to right.
      const beside=node.closest('.subquestion-row')?.children.length>1
      for (const side of /** @type {const} */ (['before','after'])) {
        const move={id,sectionId:section.id,parentId:parent?.id??null,anchorId:question.id,side}
        if (previewMove(move).reason) continue
        const box=side==='before' ? boxes[0] : boxes.at(-1)
        const at=side==='before' ? (beside?box.left-4:box.top-4) : (beside?box.right+4:box.bottom+4)
        places.push({move,...(beside?{left:at,right:at,top:box.top,bottom:box.bottom}:{left:box.left,right:box.right,top:at,bottom:at})})
      }
    }
    return places
  }
  const away=({left,right,top,bottom},x,y)=>Math.hypot(Math.max(left-x,0,x-right),Math.max(top-y,0,y-bottom))
  function follow(event,id) {
    let places=[],target=null
    const reset=()=>{grip.classList.remove('dragging');line.hidden=lifted.hidden=true;overlay.refresh()}
    overlay.follow(event,{
      tool:'question',handle:grip,
      begin() {
        places=placesFor(id)
        if (!places.length) return false
        grip.classList.add('dragging')
        const [box]=overlay.parts(nodeOf(id))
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
  }
  grip.addEventListener('pointerdown',event=>{if (shown) follow(event,shown)})
  // The number of a question moves it too. A finger scrolls the page there, and has the grip.
  const numberAt=event=>event.button || event.pointerType==='touch' ? null : event.target.closest('.question-label')
  $('printEditor').addEventListener('pointerdown',event=>{
    const id=numberAt(event)?.closest('.question[data-question-id]')?.dataset.questionId
    if (id && getEntry(id)) follow(event,id)
  })
  // Otherwise the browser selects the words that the drag goes over.
  $('printEditor').addEventListener('mousedown',event=>{if (numberAt(event)) event.preventDefault()},true)
  grip.onclick=()=>{
    const entry=shown && getEntry(shown)
    if (entry) openMenu(actionsFor(entry),grip)
  }
  const targetOf=(id,zone)=>({tool:'question',id,key:id,zone,rank:3})
  overlay.add({
    name:'question',place,
    has:target=>Boolean(nodeOf(target.id)),
    own:()=>shown && targetOf(getSelected()&&nodeOf(getSelected())?getSelected():shown,'focus'),
    control:(over,target)=>grip.contains(over) && shown ? (target?.id===shown && target.tool==='question' ? target : targetOf(shown,'words')) : null,
    // The way from the number to the grip can lead over another question.
    bridge:({x,y},over)=>Boolean(gap) && x>=gap.left && x<=gap.right && y>=gap.top && y<=gap.bottom &&
      (!over.closest('.mark,.question-label') || over.closest('.question')===nodeOf(shown)),
    hit(at,over) {
      const id=/** @type {any} */(over.closest('.question[data-question-id]'))?.dataset.questionId
      return id ? targetOf(id,'words') : null
    },
  })
}
