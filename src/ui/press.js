// Follows one press of the pointer from start to end. Every drag in the window goes through here, so that there is only ever
// one of them, and so that none can go on after the button is up.

/** How a press ended. `up` is a release, `escape` is the key, and `lost` is a release that the window was never told of.
 * @typedef {'up'|'escape'|'lost'} Ending */
/** @type {((how:Ending)=>void)|null} */
let active=null

/** Ends the drag that is going on, if any, such as before another test is opened. */
export const endPress=()=>active?.('lost')

/** Listens on the window and not on what was pressed, because that can be hidden, moved or drawn again during the drag.
 * @param {PointerEvent} event The press. @param {{move:(event:PointerEvent)=>void,end:(how:Ending)=>void}} work
 * @returns {AbortSignal} Ends with the press, for other listeners that belong to it. */
export function followPress(event,{move,end}) {
  active?.('lost')
  const listening=new AbortController(),{signal}=listening,{pointerId}=event
  const finish=/** @param {Ending} how */how=>{
    if (signal.aborted) return
    listening.abort()
    active=null
    end(how)
  }
  active=finish
  const own=work=>next=>{if (next.pointerId===pointerId) work(next)}
  const options={signal,capture:true}
  addEventListener('pointermove',own(next=>{
    // A move without the button means that the release went missing, such as outside the window.
    if (next.buttons&1) move(next)
    else finish('lost')
  }),options)
  addEventListener('pointerup',own(()=>finish('up')),options)
  addEventListener('pointercancel',own(()=>finish('lost')),options)
  addEventListener('pointerdown',own(()=>finish('lost')),options)
  addEventListener('blur',next=>{if (next.target===window) finish('lost')},options)
  addEventListener('keydown',key=>{
    if (key.key!=='Escape') return
    key.preventDefault()
    key.stopPropagation()
    finish('escape')
  },options)
  return signal
}
