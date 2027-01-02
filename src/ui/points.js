// The places on a selected triangle, rectangle or polygon that can be dragged: its corners, the ends of the lines in it
// and what is written on it. The arrow keys move them as well.
import {NodeSelection} from '@tiptap/pm/state'
import {element} from './dom.js'
import {selectedNode} from '../edit/structure.js'
import {followPress} from './press.js'
import {cornersOf,endAt,isShape,labelsOf,snapEnd,vertexOf,withSegment,withVertex} from '../graphics/shape.js'

const clamp=(value,low,high)=>Math.max(low,Math.min(high,value))
/** @param {any} app @param {HTMLElement} overlay @param {(rect:any)=>any} at Turns a place on the screen into one over the page. */
export function createPoints(app,overlay,at) {
  const {editor}=app,{view}=editor,shown=new Map()
  let dragging=false,dom=null
  const attrsNow=()=>selectedNode(editor.state)?.attrs
  /** Where the drawing is on the screen, and how large one of its units is there. */
  const frameOf=attrs=>{
    const box=dom.querySelector('svg').getBoundingClientRect(),scale=Math.min(box.width/attrs.width,box.height/attrs.height)
    return {scale,left:box.left+(box.width-attrs.width*scale)/2,top:box.top+(box.height-attrs.height*scale)/2}
  }
  /** Everything that can be moved. `move` gives the change for a distance in the units of the drawing. */
  function movable(attrs) {
    const {width,height}=attrs,corners=cornersOf(attrs),found=[]
    const nameOf=i=>vertexOf(attrs,i).label||String(i+1)
    for (const item of labelsOf(attrs)) if (item.fields) {
      const [fx,fy]=item.fields,own=attrs[item.list]?.[item.index]||{}
      found.push({key:item.key,kind:'label',label:`Label ${item.text}`,x:item.x,y:item.y,move:(dx,dy)=>({[item.list]:attrs[item.list].map((old,i)=>i===item.index
        ? {...old,[fx]:(own[fx]||0)+clamp(item.x+dx,0,width)-item.x,[fy]:(own[fy]||0)+clamp(item.y+dy,0,height)-item.y} : old)})})
    }
    corners.forEach(({x,y},i)=>found.push({key:'v'+i,kind:'corner',label:`Corner ${nameOf(i)}`,x,y,
      move:(dx,dy)=>withVertex(attrs,i,{x:clamp((x+dx)/width,0,1),y:clamp((y+dy)/height,0,1)})}))
    ;(attrs.segments||[]).forEach((item,i)=>{
      const ends={from:endAt(attrs,item.from,corners),to:endAt(attrs,item.to,corners)}
      for (const way of ['from','to']) {
        const here=ends[way],other=ends[way==='from'?'to':'from'],long=Math.hypot(other.x-here.x,other.y-here.y)||1
        // At a corner, its handle is a little along the line, so the corner can still be taken.
        const off='v' in item[way] ? Math.min(16,long/3)/long : 0
        found.push({key:`s${i}`,id:way+i,kind:'end',label:`${way==='from'?'Start':'End'} of line ${i+1}`,x:here.x+(other.x-here.x)*off,y:here.y+(other.y-here.y)*off,
          move:(dx,dy,reach)=>withSegment(attrs,i,{[way]:snapEnd(attrs,{x:here.x+dx,y:here.y+dy},reach)})})
      }
    })
    return found
  }
  const idOf=item=>item.kind+(item.id||item.key)
  const write=(change,quiet)=>{
    const {state}=editor,pos=state.selection.from,{tr}=state
    for (const [name,value] of Object.entries(change)) tr.setNodeAttribute(pos,name,value)
    tr.setSelection(NodeSelection.create(tr.doc,pos))
    view.dispatch(quiet ? tr.setMeta('addToHistory',false) : tr)
  }
  function make(id) {
    const handle=element('button','point')
    handle.type='button'
    handle.addEventListener('pointerdown',event=>{
      if (event.button || dragging) return
      event.preventDefault()
      event.stopPropagation()
      // A field of this figure that was typed in lets go, so that it shows what the drag makes.
      view.focus()
      const attrs=attrsNow(),item=attrs && movable(attrs).find(item=>idOf(item)===id)
      if (!item) return
      const {scale}=frameOf(attrs)
      let next=null
      followPress(event,{move:move=>{
        const dx=(move.clientX-event.clientX)/scale,dy=(move.clientY-event.clientY)/scale
        if (!next && Math.hypot(dx,dy)<3) return
        dragging=true
        next=item.move(dx,dy,move.altKey ? 0 : 9)
        write(next,true)
      },end:how=>{
        dragging=false
        if (next) {
          // The whole drag is one step for Undo.
          write(Object.fromEntries(Object.keys(next).map(name=>[name,attrs[name]])),true)
          if (how!=='escape') write(next,false)
        } else if (how==='up') app.emit('figure',item.key)
        app.refresh()
      }})
    })
    handle.addEventListener('keydown',event=>{
      const way={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key],attrs=attrsNow()
      const item=attrs && movable(attrs).find(item=>idOf(item)===id)
      if (!item) return
      if (!way) return
      event.preventDefault()
      event.stopPropagation()
      const by=event.shiftKey ? 12 : 3
      write(item.move(way[0]*by,way[1]*by,0),false)
    })
    // A press of the pointer is handled above, and this is one of a key.
    handle.onclick=event=>{if (!event.detail) app.emit('figure',handle.dataset.key)}
    overlay.append(handle)
    return handle
  }
  function show(target) {
    const attrs=target?.kind==='diagram' ? attrsNow() : null
    dom=attrs && isShape(attrs) && target.dom?.querySelector('svg') ? target.dom : null
    const items=dom ? movable(attrs) : [],wanted=new Set(items.map(idOf))
    for (const [id,handle] of shown) if (!wanted.has(id)) {handle.remove();shown.delete(id)}
    if (!dom) return
    const {scale,left,top}=frameOf(attrs)
    for (const item of items) {
      const id=idOf(item),handle=shown.get(id)||make(id)
      shown.set(id,handle)
      handle.dataset.kind=item.kind
      handle.dataset.key=item.key
      if (handle.dataset.name!==item.label) {
        handle.dataset.name=item.label
        handle.setAttribute('aria-label',item.label)
        handle.title=`${item.label}. Drag to move, press to change.`
      }
      const words=item.kind==='label' && dom.querySelector(`[data-label="${item.key}"]`),box=words ? words.getBoundingClientRect() : {left:left+item.x*scale,top:top+item.y*scale,right:0,bottom:0,width:0,height:0}
      const spot=at(box)
      handle.style.left=spot.left+'px'
      handle.style.top=spot.top+'px'
      handle.style.width=words ? box.width+'px' : ''
      handle.style.height=words ? box.height+'px' : ''
    }
  }
  return {show,get dragging() {return dragging}}
}
