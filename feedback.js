import {$,element} from './dom.js'

/** What the save button says. The first of these that is true is the one that matters. `state` is about the work
 * that is finished, so an open draft is told apart from it.
 * @param {{error?:string,draft?:string,unsaved?:boolean,transient?:string}} state */
export function describeSave({error,draft,unsaved,transient}) {
  if (error) return {message:error,state:'error'}
  const [message,state]=unsaved ? ['Saving…','saving'] : transient ? [transient,'pending'] : ['Saved in this browser','saved']
  return {message:draft||message,state}
}

/** Everything the app says while it works: the save state, short notices, errors and progress.
 * @param {{getSaveState:()=>Parameters<typeof describeSave>[0],canStep:(direction:'undo'|'redo')=>boolean,dismissed:(task:string)=>void}} options */
export function createFeedback({getSaveState,canStep,dismissed}) {
  let timer,task=0
  /** Reads the flags again and shows them. */
  function refresh() {
    const flags=getSaveState()
    const {message,state}=describeSave(flags)
    const status=$('saveState')
    status.toggleAttribute('data-draft',Boolean(flags.draft) && !flags.error)
    if (status.dataset.state!==state || status.title!==message) {
      status.dataset.state=state
      // Where there is little room, it only says that the test is saved, and not where.
      const [first,rest]=message.split(/(?<=^Saved)(?= )/)
      status.replaceChildren(element('i'),document.createTextNode(' '+first),...(rest?[element('span','save-more',rest)]:[]))
      status.title=message
    }
    for (const direction of /** @type {const} */ (['undo','redo']))
      for (const button of document.querySelectorAll(`#textTools [data-cmd=${direction}], [data-step=${direction}]`)) button.disabled=!canStep(direction)
  }
  function clearNotice() {
    clearTimeout(timer)
    task++
    $('appNotice').replaceChildren()
  }
  // The optional action is {label,run}, with `describe` for a longer spoken name.
  function notify(message,action,duration=action?8000:5000) {
    clearNotice()
    const notice=$('appNotice')
    notice.append(element('span','',message))
    if (action) {
      const button=element('button','notice-action',action.label)
      button.type='button'
      if (action.describe) button.setAttribute('aria-label',action.describe)
      button.onclick=()=>{
        clearNotice()
        action.run()
      }
      notice.append(button)
    }
    timer=setTimeout(clearNotice,duration)
  }
  /** Shows work that takes a while until `done`. Finishing late never clears a newer message.
   * Waiting for `shown` lets the message appear before work that holds up the page.
   * @param {string} message @param {{region?:Element|null,controls?:Iterable<any>}} options */
  function progress(message,{region,controls=[]}={}) {
    clearNotice()
    const own=task
    const held=[...controls].filter(control=>!control.disabled)
    region?.setAttribute('aria-busy','true')
    for (const control of held) control.disabled=true
    $('appNotice').append(element('span','busy-notice',message))
    return {
      shown:new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve))),
      done() {
        region?.removeAttribute('aria-busy')
        for (const control of held.splice(0)) control.disabled=false
        if (own===task) clearNotice()
      },
    }
  }
  // An error stays until the teacher closes it or the same task is tried again.
  function showError(message,name,retry) {
    const host=$('appError')
    const close=element('button','notice-action','Dismiss')
    close.type='button'
    close.onclick=()=>{host.replaceChildren();dismissed(name)}
    host.replaceChildren(element('span','',message))
    if (retry) {
      const again=element('button','notice-action',retry.label)
      again.type='button'
      again.onclick=retry.run
      host.append(again)
    }
    host.append(close)
    host.dataset.task=name
  }
  function clearError(name) {
    if ($('appError').dataset.task===name) $('appError').replaceChildren()
  }
  return {refresh,notify,clearNotice,progress,showError,clearError}
}

/** Marks where something went, briefly. People who ask for less motion see no flash. @param {Element|null|undefined} node @param {string} name */
export function flash(node,name) {
  if (!node || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  node.classList.add(name)
  setTimeout(()=>node.classList.remove(name),200)
}
