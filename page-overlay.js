import {$,element} from './dom.js'

// A press that moves less than this is a click.
const still=3
// Holding the pointer this close to the top or bottom scrolls the page.
const scrollZone=28
// How long a tool stays after the pointer leaves everything, so that a small slip does not lose it.
const slip=100
// How long a tool takes to fade. The style sheet has the same time.
const fading=120
const content='.mark,.question-label,.question-content > :not(.question,.subquestion-row,.pagination-gap)'

/**
 * What the pointer is on, or what the keyboard is working on. There is only ever one, and every tool draws from it.
 * `key` tells the blocks of one question apart, and `zone` the parts of one block.
 * `pick` means that a click selects it.
 * @typedef {{tool:string,id:string,key:string,zone:string,rank:number,pick?:boolean}} Target
 */
/**
 * @typedef {{name:string,place:(on:boolean,target:Target|null)=>void,changed?:()=>void,has?:(target:Target)=>boolean,
 *   hit?:(at:{x:number,y:number},over:Element)=>Target|null,control?:(over:Element,target:Target|null)=>Target|null,
 *   bridge?:(at:{x:number,y:number},over:Element)=>boolean,own?:()=>Target|null}} Tool
 */
/**
 * The layer over the printed page that holds its tools. It lies beside the page and never inside it, because everything
 * inside the page is copied to paper.
 * @param {{isEditing:()=>boolean,finishEditing:(reason:string)=>boolean,getSelected:()=>string|null}} options
 */
export function createPageOverlay({isEditing,finishEditing,getSelected}) {
  const viewport=$('printEditor').closest('.workspace')
  const root=element('div','page-tools')
  root.id='pageTools'
  viewport.append(root)
  const readout=element('span','space-size')
  readout.setAttribute('aria-hidden','true')
  readout.hidden=true
  root.append(readout)
  /** @type {Tool[]} */
  const tools=[]
  /** @type {Target|null} */
  let target=null
  // What a click, a drag or the keyboard chose. It stays until something else is chosen, and is the only thing marked.
  /** @type {Target|null} */
  let chosen=null
  /** @type {{clientX:number,clientY:number}|null} Where the mouse is over the page. A finger leaves nothing behind. */
  let mouse=null
  // `keyed` is on while the keyboard works on a tool. `pressed` is where the last press was, or null after a key.
  let keyed=false
  /** @type {any} */
  let pressed=null
  /** @type {any} */
  let leaving=0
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
  const spread=()=>viewport.firstElementChild.classList.contains('spread')
  /** Where something is on each page that it is on, from the first to the last. With pages side by side, what is on two
   * of them has no box of its own: the text in it is drawn where its page is. */
  function parts(node) {
    const box=measure(node)
    if (!spread() || node.closest('.page-shift')) return [box]
    const shifted=[...node.querySelectorAll('.page-shift')]
    if (!shifted.length) return [box]
    const papers=sheets(),found=new Map()
    for (const own of shifted.map(measure)) {
      const at=paperAt((own.left+own.right)/2,Math.min(own.bottom,own.top+2),papers)
      if (at<0) continue
      const all=found.get(at)
      found.set(at,all ? {...all,top:Math.min(all.top,own.top),bottom:Math.max(all.bottom,own.bottom)}
        : {left:papers[at].left+box.left-papers[0].left,right:papers[at].left+box.right-papers[0].left,top:own.top,bottom:own.bottom})
    }
    return found.size ? [...found].sort(([a],[b])=>a-b).map(([,part])=>part) : [box]
  }
  const sheets=()=>[...$('sheets').children].map(measure)
  /** Which page a place is on, or -1. */
  const paperAt=(x,y,papers=sheets())=>papers.findIndex(box=>x>=box.left-2 && x<=box.right+2 && y>=box.top-2 && y<=box.bottom+2)
  function point(event) {
    const {x,y}=origin()
    return {x:event.clientX-x,y:event.clientY-y}
  }
  const visible=()=>({left:viewport.scrollLeft,right:viewport.scrollLeft+viewport.clientWidth,
    top:viewport.scrollTop,bottom:viewport.scrollTop+viewport.clientHeight})
  const lessMotion=matchMedia('(prefers-reduced-motion: reduce)'),hovers=matchMedia('(hover: hover)')
  const timers=new WeakMap()
  /** Shows something at once and lets it fade in, or lets it fade out where it is. */
  function fade(node,on) {
    if (on) {
      clearTimeout(timers.get(node))
      node.classList.remove('off')
      node.hidden=false
    } else if (!node.hidden && !node.classList.contains('off')) {
      node.classList.add('off')
      if (lessMotion.matches) node.hidden=true
      else timers.set(node,setTimeout(()=>{node.hidden=true},fading))
    }
  }
  /** The same for a tool that the keyboard can reach, which is never quite gone.
   * @returns {boolean} Whether it is still fading, and has to stay where it is. */
  function rest(node,resting) {
    const was=node.classList.contains('resting')
    node.classList.toggle('resting',resting)
    if (!resting) {
      clearTimeout(timers.get(node))
      timers.delete(node)
    } else if (!was && hovers.matches && !lessMotion.matches) {
      timers.set(node,setTimeout(()=>{timers.delete(node);frame ||= requestAnimationFrame(placeAll)},fading))
    }
    return resting && timers.has(node)
  }
  // Everything printed that a tool could cover.
  /** @type {{left:number,right:number,top:number,bottom:number}[]|null} */
  let printed=null
  const boxes=()=>printed ??= [...$('printEditor').querySelectorAll(content)].map(measure).filter(box=>box.right>box.left)
  /** The first of these places that is in sight and covers nothing. */
  const clear=(places,{width,height},also=[])=>{
    const seen=visible(),taken=[...boxes(),...also]
    return places.find(({left,top})=>left>=seen.left && left+width<=seen.right && !taken.some(box=>
      box.left<left+width && box.right>left && box.top<top+height && box.bottom>top))
  }
  // The words themselves, because a line of text has a lot of free paper beside it.
  function words() {
    const range=document.createRange()
    return [...$('printEditor').querySelectorAll(content)].flatMap(node=>{
      if (!node.matches('p,h1,h2,h3')) return [measure(node)]
      return [...node.childNodes].map(child=>{
        range.selectNode(child)
        return measure(range)
      })
    })
  }
  /** The place that covers the least, and the first of those that are as good. */
  function least(places,{width,height}) {
    const taken=words(),cover=({left,top})=>taken.reduce((sum,box)=>sum+
      Math.max(0,Math.min(box.right,left+width)-Math.max(box.left,left))*Math.max(0,Math.min(box.bottom,top+height)-Math.max(box.top,top)),0)
    return places.map(place=>({place,covered:cover(place)})).reduce((best,next)=>next.covered<best.covered?next:best).place
  }
  /** Where the margins of the page begin: left of everything printed, and right of it. */
  const margins=({left,top})=>{
    const papers=spread() ? sheets() : [],at=papers.length ? papers[paperAt(left,top,papers)] : null
    const near=at ? boxes().filter(box=>box.left>=at.left-2 && box.right<=at.right+2) : boxes()
    return [Math.min(...near.map(box=>box.left)),Math.max(...near.map(box=>box.right))]
  }
  function placeTools() {
    const on=isEditing()
    for (const tool of tools) tool.place(on,target)
  }
  function placeAll() {
    cancelAnimationFrame(frame)
    frame=0
    if (!dragging) {
      const there=item=>tools.find(tool=>tool.name===item.tool)?.has?.(item)
      if (target && (!isEditing() || !there(target))) target=null
      if (chosen && (chosen.id!==getSelected() || !there(chosen))) chosen=null
      look()
    }
    placeTools()
  }
  const same=(a,b)=>a===b || Boolean(a && b) && ['tool','id','key','zone'].every(name=>a[name]===b[name])
  function stay() {
    clearTimeout(leaving)
    leaving=0
  }
  const beneath=({clientX,clientY})=>document.elementsFromPoint(clientX,clientY).find(node=>!root.contains(node))||null
  /** @returns {Target|null} */
  function find(event) {
    let over=document.elementFromPoint(event.clientX,event.clientY)
    // A wide edge lies over the page. What it covers still decides where it can be taken.
    if (over?.closest('[data-through]')) over=beneath(event)
    if (!over || !viewport.contains(over)) return null
    if (root.contains(over)) return tools.map(tool=>tool.control?.(over,target)).find(Boolean)||null
    const at=point(event)
    if (target && tools.some(tool=>tool.name===target?.tool && tool.bridge?.(at,over))) return target
    return hit(at,over)
  }
  function hit(at,over) {
    /** @type {Target|null} */
    let next=null
    for (const tool of tools) {
      const found=tool.hit?.(at,over)
      if (found && (!next || found.rank<next.rank)) next=found
    }
    return next
  }
  /** Finds what the mouse is on. A tool in use from the keyboard, or with its menu open, is not taken away.
   * @returns {boolean} Whether it is something else than before. */
  function look() {
    if (dragging || keyed || root.querySelector('[aria-expanded="true"]')) {stay();return false}
    if (!isEditing()) {stay();const had=target;target=null;return Boolean(had)}
    if (!mouse) return false
    const next=find(mouse)
    viewport.classList.toggle('on-edge',next?.zone==='edge')
    if (next) {
      stay()
      if (same(next,target)) return false
      target=next
      return true
    }
    if (target) leaving ||= setTimeout(leave,slip)
    return false
  }
  function leave() {
    stay()
    if (dragging || keyed || !target) return
    target=null
    placeTools()
  }
  /** Shows a tool that was tapped, or that the keyboard has come to. */
  function show(next) {
    stay()
    target=next
    placeTools()
  }
  /** Selects one thing on the page, or nothing. */
  function choose(next) {
    chosen=next
    frame ||= requestAnimationFrame(placeAll)
  }
  /** Something moved the page. Every tool forgets what it measured and finds its place again. */
  function refresh() {
    printed=null
    for (const tool of tools) tool.changed?.()
    if (dragging) placeAll()
    else frame ||= requestAnimationFrame(placeAll)
  }
  // Letting go also makes a click, which would open whatever is under the pointer.
  function skipClick() {
    swallow=true
    setTimeout(()=>{swallow=false})
  }
  /** The one label for a size. It is beside the pointer, above the edge or below it, and always in sight.
   * @param {string} text @param {{x:number,y:number,above?:boolean,aside?:number}} at */
  function measureOut(text,{x,y,above=true,aside=14}) {
    readout.textContent=text
    readout.hidden=false
    const {offsetWidth:width,offsetHeight:height}=readout,seen=visible()
    const left=x+aside+width>seen.right-4 ? x-aside-width : x+aside
    const over=y-8-height,under=y+8
    const top=above ? (over<seen.top+4?under:over) : (under+height>seen.bottom-4?over:under)
    readout.style.left=Math.max(seen.left+4,Math.min(seen.right-width-4,left))+'px'
    readout.style.top=top+'px'
  }
  const hideReadout=()=>{readout.hidden=true}
  /**
   * Follows a press until it is let go. `begin` runs once the pointer has really moved, and can refuse. `move` gets the
   * distance in screen pixels, with what the page scrolled. Escape, a lost pointer or any other command ends in `cancel`.
   * @param {PointerEvent} event
   * @param {{tool:string,handle:any,begin:()=>boolean,move:(by:{dx:number,dy:number,x:number,y:number,exact:boolean})=>void,drop:()=>void,cancel:()=>void}} job
   */
  function follow(event,{tool,handle,begin,move,drop,cancel}) {
    if (event.button || dragging || !isEditing()) return
    const from={x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop}
    const pointer={x:from.x,y:from.y,exact:event.altKey}
    const listeners=new AbortController(),{signal}=listeners
    let begun=false,tick=0
    const own=next=>next.pointerId===event.pointerId
    const read=next=>{
      if (next.pointerType!=='touch') mouse={clientX:next.clientX,clientY:next.clientY}
      pointer.x=next.clientX
      pointer.y=next.clientY
      pointer.exact=next.altKey
    }
    const end=()=>{
      listeners.abort()
      cancelAnimationFrame(tick)
      viewport.classList.remove('page-dragging')
      delete root.dataset.drag
      hideReadout()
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
        stay()
        root.dataset.drag=tool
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
    if (swallow) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const over=/** @type {Element} */(event.target)
    if (!isEditing() || root.contains(over)) return
    const next=hit(point(event),over)
    choose(next?.pick ? next : null)
  },true)
  viewport.addEventListener('pointermove',event=>{
    if (dragging || event.pointerType==='touch') return
    mouse={clientX:event.clientX,clientY:event.clientY}
    if (look()) placeTools()
  })
  viewport.addEventListener('pointerleave',event=>{
    if (event.pointerType==='touch') return
    mouse=null
    if (dragging) return
    viewport.classList.remove('on-edge')
    if (target && !root.querySelector('[aria-expanded="true"]')) leaving ||= setTimeout(leave,slip)
  })
  // The page can move under a mouse that stays where it is.
  viewport.addEventListener('scroll',()=>{if (!dragging) frame ||= requestAnimationFrame(placeAll)},{passive:true})
  document.addEventListener('pointerdown',event=>{
    pressed=event.target
    if (dragging) return
    if (chosen && !pressed.closest?.('#pdfPreview,.numbering-menu')) choose(null)
    if (keyed) {
      keyed=false
      root.classList.remove('keyed')
      if (look()) placeTools()
    }
    if (event.pointerType==='touch' && !root.contains(pressed)) {mouse=null;leave()}
  },true)
  document.addEventListener('keydown',event=>{
    if (event.metaKey || event.ctrlKey || event.key==='Escape' && dragging) return
    pressed=null
    if (event.key==='Escape' && chosen && !root.querySelector('[aria-expanded="true"]')) choose(null)
    if (['Alt','Shift','Escape'].includes(event.key) || dragging) return
    if (root.contains(document.activeElement)) hold(document.activeElement)
  },true)
  // The keyboard brings a tool out. Focus that only comes back after a press does not: the pointer is already elsewhere.
  // It then works on what is selected, wherever the mouse was left.
  function hold(control) {
    const name=control.closest('[data-tool]')?.dataset.tool,own=tools.find(tool=>tool.name===name)?.own?.()
    if (!own || keyed && target?.tool===name) return
    keyed=true
    root.classList.add('keyed')
    viewport.classList.remove('on-edge')
    if (own.pick) chosen=own
    show(own)
  }
  root.addEventListener('focusin',event=>{
    const byPress=pressed?.closest?.('.page-tools,.numbering-menu,#printEditor')
    if (!byPress && !dragging) hold(event.target)
  })
  root.addEventListener('focusout',event=>{
    if (!keyed || root.contains(/** @type {any} */(event.relatedTarget)) || root.querySelector('[aria-expanded="true"]')) return
    keyed=false
    root.classList.remove('keyed')
    target=chosen=null
    refresh()
  })
  // A menu that closes lets the pointer choose again.
  // One that was closed already is closed again by every press, and that is no reason to take a tool from under it.
  new MutationObserver(list=>{if (list.some(({target,oldValue})=>/** @type {any} */(target).getAttribute('aria-expanded')!==oldValue)) refresh()})
    .observe(root,{subtree:true,attributeOldValue:true,attributeFilter:['aria-expanded']})
  new ResizeObserver(refresh).observe(viewport)
  // The tools are gone while the page is closed, in Clean view and in Review. Afterwards they find their places again.
  new MutationObserver(refresh).observe($('pdfPreview'),{attributeFilter:['class','inert']})
  return {
    viewport,root,measure,parts,sheets,paperAt,point,visible,refresh,follow,show,choose,fade,rest,clear,least,margins,beneath,place:placeAll,readout:measureOut,hideReadout,
    add(tool) {tools.push(tool)},
    /** Puts back whatever is being dragged. */
    cancel:()=>stop(),
    get dragging() {return dragging},
    get chosen() {return chosen},
    /** Whether the keyboard is working on one of the tools. */
    get keyed() {return keyed},
  }
}
