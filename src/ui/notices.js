// Short messages at the bottom of the window, and problems that stay until they are closed.
import {$,element} from './dom.js'

/** @param {any} app */
export function createNotices(app) {
  const host=$('notices'),problems=$('errors')
  let timer=0
  const button=(label,run)=>{
    const made=element('button','notice-action',label)
    made.type='button'
    made.onclick=run
    return made
  }
  const clear=()=>{clearTimeout(timer);host.replaceChildren()}
  // A window that is open is in front of everything else, so the message goes into it.
  const stage=part=>{
    const open=[...document.querySelectorAll('dialog[open]')].at(-1)||$('app')
    if (part.parentElement!==open) open.append(part)
  }
  app.notify=(message,action)=>{
    clear()
    stage(host)
    const note=element('div','notice')
    note.append(element('span','',message))
    if (action) note.append(button(action.label,()=>{clear();action.run()}))
    host.append(note)
    timer=window.setTimeout(clear,action ? 9000 : 5000)
  }
  app.fail=(message,again)=>{
    stage(problems)
    const note=element('div','notice problem')
    note.append(element('span','',message))
    if (again) note.append(button('Try again',()=>{problems.replaceChildren();again()}))
    note.append(button('Close',()=>problems.replaceChildren()))
    problems.replaceChildren(note)
  }
}
