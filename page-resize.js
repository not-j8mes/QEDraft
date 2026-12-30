import {MoveDiagonal2} from 'lucide'
import {$,element} from './dom.js'
import {inches} from './answer-space.js'
import {createFit} from './page-fit.js'
import {blockAt,changeBlock} from './page-map.js'

const pictures='img:not(.ProseMirror-separator)'
// A drawn plane that is the answer space belongs to the arrow, so only diagrams from the text are resized here.
const diagrams='.diagram[data-qeid=\'""\']'
const limits={image:[24,1200],diagram:[100,1200]}

/**
 * A handle on the corner of the picture or diagram under the pointer. It keeps the shape, and draws each size on the page.
 * @param {any} options
 */
export function createPageResize({overlay,getPaginator,getZoom,getEntry,draw,saveContent,icon}) {
  const {root}=overlay
  const frame=element('div','object-frame')
  const handle=element('div','object-handle')
  const size=element('span','space-size')
  handle.id='objectHandle'
  handle.title='Drag to resize'
  handle.append(icon(MoveDiagonal2,14))
  // The same setting has a field in the writing panel, so assistive technology is not told about this one.
  handle.setAttribute('aria-hidden','true')
  size.hidden=frame.hidden=handle.hidden=true
  handle.append(size)
  root.append(frame,handle)

  let hovered=null,drag=null
  const typeOf=node=>node.matches('img')?'image':'diagram'
  const selectorOf=type=>type==='image'?pictures:diagrams
  const own=(question,type)=>[...question.querySelectorAll(selectorOf(type))].filter(node=>node.closest('.question')===question)
  // Redrawing the page can replace the element, so it is found again by its place in the question.
  function nodeOf({id,type,index}) {
    const question=$('printEditor').querySelector(`.question[data-question-id="${CSS.escape(id)}"]`)
    return question ? own(question,type)[index]||null : null
  }
  function targetOf(node) {
    const question=node?.closest('.question[data-question-id]')
    if (!question) return null
    const type=typeOf(node)
    return {id:question.dataset.questionId,type,index:own(question,type).indexOf(node)}
  }
  const same=(a,b)=>a===b || Boolean(a && b) && a.id===b.id && a.type===b.type && a.index===b.index
  function place(on) {
    const target=on ? drag||hovered : null
    const node=target && nodeOf(target)
    frame.hidden=handle.hidden=!node
    if (!node) return
    const box=overlay.measure(node)
    // On the right of the page the free corner is the left one.
    const flipped=node.dataset.position==='Right' || node.dataset.graphicAlignment==='Right'
    handle.classList.toggle('flipped',flipped)
    handle.style.left=(flipped?box.left:box.right)+'px'
    handle.style.top=box.bottom+'px'
    Object.assign(frame.style,{left:box.left+'px',top:box.top+'px',width:box.right-box.left+'px',height:box.bottom-box.top+'px'})
  }
  handle.addEventListener('pointerdown',event=>{
    event.preventDefault()
    const target=hovered
    if (!target) return
    let question,original,shape,most,factor,fit,wanted
    const least=limits[target.type][0]
    const change=width=>changeBlock(question.content,target.type,target.index,target.type==='image'
      ? {width} : {width,height:Math.max(65,Math.min(650,Math.round(width*shape)))})
    const reset=()=>{drag=null;size.hidden=true}
    overlay.follow(event,{
      handle,
      begin() {
        const node=nodeOf(target)
        question=getEntry(target.id)?.question
        const attrs=question && blockAt(question.content,target.type,target.index)
        if (!node || !attrs) return false
        const box=overlay.measure(node),room=overlay.measure(node.parentElement)
        // The size on the page, which a narrow column can hold below the saved one.
        original=wanted=Math.round((box.right-box.left)/getZoom())
        shape=target.type==='diagram' ? attrs.height/attrs.width : 1
        most=Math.max(least,Math.min(limits[target.type][1],Math.floor((room.right-room.left)/getZoom())))
        const position=attrs.position||'Left'
        factor=position==='Right'?-1:position==='Center'?2:1
        fit=createFit({id:target.id,original,getSnapshot:()=>getPaginator().getSnapshot(),
          draw:width=>draw(width===original?null:{questionId:target.id,content:change(width)})})
        drag=target
        size.hidden=false
        return true
      },
      move({dx}) {
        wanted=Math.max(least,Math.min(most,Math.round(original+dx*factor/getZoom())))
        const {away}=fit.draw(wanted)
        size.textContent=`${inches(wanted)} in wide`+(away?' · '+away:'')
        overlay.refresh()
      },
      drop() {
        reset()
        if (wanted===original) draw(null)
        else saveContent(question,change(wanted))
      },
      cancel() {reset();draw(null)},
    })
  })
  overlay.add({
    place,
    hover(event) {
      const node=event?.target.closest?.(`${pictures},${diagrams}`)
      const next=node ? targetOf(node) : null
      if (same(next,hovered)) return
      hovered=next
      overlay.place()
    },
  })
}
