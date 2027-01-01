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
export function createPageResize({overlay,getPaginator,getZoom,getEntry,draw,saveContent}) {
  const {root}=overlay
  const frame=element('div','object-frame chosen'),hovered=element('div','object-frame')
  const handle=element('div','object-handle')
  handle.id='objectHandle'
  handle.dataset.tool='object'
  // The same setting has a field in the writing panel, so assistive technology is not told about this one.
  handle.setAttribute('aria-hidden','true')
  frame.hidden=hovered.hidden=handle.hidden=true
  root.append(hovered,frame,handle)

  let shown=null,drag=null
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
  const keyOf=target=>`${target.type}:${target.id}:${target.index}`
  function objectOf(key) {
    const [type,...rest]=key.split(':'),index=Number(rest.pop())
    return {type,id:rest.join(':'),index}
  }
  const isFlipped=node=>node.dataset.position==='Right' || node.dataset.graphicAlignment==='Right'
  function place(on,active) {
    if (overlay.dragging && !drag) return
    const picked=on && !drag && overlay.chosen?.tool==='object' ? overlay.chosen : null
    const target=on ? drag || (active?.tool==='object' ? objectOf(active.key) : picked && objectOf(picked.key)) : null
    const node=target && nodeOf(target),mine=Boolean(target && picked) && keyOf(target)===picked.key
    shown=target
    outline(frame,picked && nodeOf(objectOf(picked.key)))
    outline(hovered,mine ? null : node)
    hovered.classList.toggle('dragging',Boolean(drag))
    overlay.fade(handle,Boolean(node))
    if (!node) return
    const box=overlay.measure(node)
    // On the right of the page the free corner is the left one.
    const flipped=isFlipped(node)
    handle.classList.toggle('flipped',flipped)
    handle.classList.toggle('chosen',mine)
    handle.classList.toggle('at-edge',Boolean(drag) || active?.zone==='corner')
    handle.style.left=(flipped?box.left:box.right)+'px'
    handle.style.top=box.bottom+'px'
  }
  function outline(item,node) {
    overlay.fade(item,Boolean(node))
    if (!node) return
    const box=overlay.measure(node)
    Object.assign(item.style,{left:box.left+'px',top:box.top+'px',width:box.right-box.left+'px',height:box.bottom-box.top+'px'})
  }
  handle.addEventListener('pointerdown',event=>{
    event.preventDefault()
    const target=shown
    if (!target) return
    let question,original,shape,most,factor,fit,wanted
    const least=limits[target.type][0]
    const change=width=>changeBlock(question.content,target.type,target.index,target.type==='image'
      ? {width} : {width,height:Math.max(65,Math.min(650,Math.round(width*shape)))})
    const reset=()=>{drag=null}
    overlay.follow(event,{
      tool:'object',handle,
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
        return true
      },
      move({dx,x,y}) {
        wanted=Math.max(least,Math.min(most,Math.round(original+dx*factor/getZoom())))
        const {away}=fit.draw(wanted)
        overlay.refresh()
        const at=overlay.point({clientX:x,clientY:y}),node=nodeOf(target)
        overlay.readout(`${inches(wanted)} in wide`+(away?' · '+away:''),{x:at.x,y:node?overlay.measure(node).bottom:at.y})
      },
      drop() {
        reset()
        if (wanted===original) draw(null)
        else {
          saveContent(question,change(wanted))
          overlay.choose(aim(target,'corner'))
        }
      },
      cancel() {reset();draw(null)},
    })
  })
  const aim=(object,zone)=>({tool:'object',id:object.id,key:keyOf(object),zone,rank:zone==='corner'?0:2,pick:true})
  overlay.add({
    name:'object',place,
    has:target=>Boolean(nodeOf(objectOf(target.key))),
    control:over=>handle.contains(over) && shown ? aim(shown,'corner') : null,
    hit({x,y},over) {
      const node=/** @type {any} */(over.closest(`${pictures},${diagrams}`)),object=targetOf(node)
      if (!object) return null
      const box=overlay.measure(node),corner=Math.abs(x-(isFlipped(node)?box.left:box.right))<=12 && box.bottom-y<=12
      return aim(object,corner?'corner':'inside')
    },
  })
}
