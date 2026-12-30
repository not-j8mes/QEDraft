import {$,element} from './dom.js'

// A press that moves less than this is a click.
const still=3
// Holding the pointer this close to the top or bottom scrolls the page.
const scrollZone=28

/**
 * The layer over the printed page that holds its tools. It lies beside the page and never inside it, because everything
 * inside the page is copied to paper.
 * @param {{isEditing:()=>boolean,finishEditing:(reason:string)=>boolean}} options
 */
export function createPageOverlay({isEditing,finishEditing}) {
  const viewport=$('printEditor').closest('.workspace')
  const root=element('div','page-tools')
  root.id='pageTools'
  viewport.append(root)
  /** @type {{place:(on:boolean)=>void,changed?:()=>void,hover?:(event:PointerEvent|null)=>void}[]} */
  const tools=[]
  let frame=0,dragging=false,swallow=false,stop=()=>{}

  // Measured from the top left of everything that scrolls, so a tool stays in its place while the page scrolls.
  function origin() {
    const box=viewport.getBoundingClientRect()
    return {x:box.left+viewport.clientLeft-viewport.scrollLeft,y:box.top+viewport.clientTop-viewport.scrollTop}
  }
  function measure(node) {
    const {x,y}=origin(),box=node.getBoundingClientRect()
    return {left:box.left-x,right:box.right-x,top:box.top-y,bottom:box.bottom-y}
  }
  function point(event) {
    const {x,y}=origin()
    return {x:event.clientX-x,y:event.clientY-y}
  }
  function placeAll() {
    cancelAnimationFrame(frame)
    frame=0
    const on=isEditing()
    for (const tool of tools) tool.place(on)
  }
  /** Something moved the page. Every tool forgets what it measured and finds its place again. */
  function refresh() {
    for (const tool of tools) tool.changed?.()
    if (dragging) placeAll()
    else frame ||= requestAnimationFrame(placeAll)
  }
  // Letting go also makes a click, which would open whatever is under the pointer.
  function skipClick() {
    swallow=true
    setTimeout(()=>{swallow=false})
  }
  /**
   * Follows a press until it is let go. `begin` runs once the pointer has really moved, and can refuse. `move` gets the
   * distance in screen pixels, with what the page scrolled. Escape, a lost pointer or any other command ends in `cancel`.
   * @param {PointerEvent} event
   * @param {{handle:any,begin:()=>boolean,move:(by:{dx:number,dy:number,x:number,y:number,exact:boolean})=>void,drop:()=>void,cancel:()=>void}} job
   */
  function follow(event,{handle,begin,move,drop,cancel}) {
    if (event.button || dragging || !isEditing()) return
    const from={x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop}
    const pointer={x:from.x,y:from.y,exact:event.altKey}
    const listeners=new AbortController(),{signal}=listeners
    let begun=false,tick=0
    const own=next=>next.pointerId===event.pointerId
    const read=next=>{pointer.x=next.clientX;pointer.y=next.clientY;pointer.exact=next.altKey}
    const end=()=>{
      listeners.abort()
      cancelAnimationFrame(tick)
      viewport.classList.remove('page-dragging')
      dragging=false
      stop=()=>{}
    }
    const abandon=()=>{
      const started=begun
      end()
      if (!started) return
      // The button is still down after Escape, so the click from letting go is still to come.
      const later=new AbortController()
      document.addEventListener('pointerup',()=>{later.abort();skipClick()},{signal:later.signal,capture:true})
      document.addEventListener('pointerdown',()=>later.abort(),{signal:later.signal,capture:true})
      cancel()
    }
    const send=()=>move({...pointer,dx:pointer.x-from.x+viewport.scrollLeft-from.left,dy:pointer.y-from.y+viewport.scrollTop-from.top})
    // Once a frame is enough, and laying out a long test takes most of one.
    const step=()=>{
      tick=0
      const {top,bottom}=viewport.getBoundingClientRect(),before=viewport.scrollTop
      const past=Math.max(0,pointer.y-bottom+scrollZone)+Math.min(0,pointer.y-top-scrollZone)
      if (past) viewport.scrollTop+=Math.max(-14,Math.min(14,past/2))
      send()
      if (viewport.scrollTop!==before) tick=requestAnimationFrame(step)
    }
    document.addEventListener('pointermove',next=>{
      if (!own(next)) return
      read(next)
      if (!begun) {
        if (Math.hypot(pointer.x-from.x,pointer.y-from.y)<=still) return
        // Closing an open equation cancels any drag, so this one only counts as started afterwards.
        if (!isEditing() || !finishEditing('page') || !begin()) {end();return}
        begun=dragging=true
        stop=abandon
        handle.setPointerCapture(event.pointerId)
        viewport.classList.add('page-dragging')
      }
      tick ||= requestAnimationFrame(step)
    },{signal})
    document.addEventListener('pointerup',next=>{
      if (!own(next)) return
      if (!begun) {end();return}
      read(next)
      send()
      end()
      skipClick()
      drop()
    },{signal})
    document.addEventListener('pointercancel',next=>{if (own(next)) abandon()},{signal})
    // A finger is first held by whatever it landed on, such as the icon, and that one losing it is not the end.
    handle.addEventListener('lostpointercapture',next=>{if (next.target===handle && own(next)) abandon()},{signal})
    document.addEventListener('keydown',key=>{
      if (key.key!=='Escape' || !begun) return
      key.preventDefault()
      key.stopPropagation()
      abandon()
    },{signal,capture:true})
  }
  viewport.addEventListener('click',event=>{
    if (!swallow) return
    event.preventDefault()
    event.stopPropagation()
  },true)
  viewport.addEventListener('pointermove',event=>{
    if (dragging || event.pointerType==='touch' || root.contains(event.target)) return
    const seen=isEditing()?event:null
    for (const tool of tools) tool.hover?.(seen)
  })
  viewport.addEventListener('pointerleave',()=>{if (!dragging) for (const tool of tools) tool.hover?.(null)})
  new ResizeObserver(refresh).observe(viewport)
  // The tools are gone while the page is closed, in Clean view and in Review. Afterwards they find their places again.
  new MutationObserver(refresh).observe($('pdfPreview'),{attributeFilter:['class','inert']})
  return {
    viewport,root,measure,point,refresh,follow,place:placeAll,
    add(tool) {tools.push(tool)},
    /** Puts back whatever is being dragged. */
    cancel:()=>stop(),
    get dragging() {return dragging},
  }
}
