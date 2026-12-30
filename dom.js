// Every page element has its own kind of properties, so these are left unchecked.
/** @type {(id:string)=>any} */
export const $=id=>document.getElementById(id)
export const option=(text,value=text)=>new Option(text,value)
// Shows a value in a list, adding it when a saved test uses one the list does not offer.
export function showOption(select,value,text=value) {
  if (![...select.options].some(item=>item.value===value)) select.append(option(text,value))
  select.value=value
}
export function downloadFile(data,name) {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(data instanceof Blob ? data : new Blob([data],{type:'application/json'}))
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
export const fileName=(title,ending)=>(title.replace(/[^\p{L}\p{N}._ -]/gu,'_') || 'Test')+ending
/** @type {(tag:string,className?:string,text?:any)=>any} */
export const element=(tag,className,text)=>{
  const node=document.createElement(tag)
  if (className) node.className=className
  if (text!==undefined) node.textContent=text
  return node
}
/** @param {{key?:string,label?:string,value?:any,type?:string,options?:any[],min?:any,max?:any,step?:any,placeholder?:string}} definition */
export function control({key,label,value,type='text',options,min,max,step,placeholder}) {
  const input=element(options ? 'select' : type==='textarea' ? 'textarea' : 'input')
  input.name=key
  if (options) input.append(...options.map(item=>Array.isArray(item) ? option(...item) : option(item)))
  if (!options && type!=='textarea') input.type=type
  if (type==='checkbox') input.checked=Boolean(value)
  else input.value=value ?? ''
  if (min!==undefined) input.min=min
  if (max!==undefined) input.max=max
  if (step!==undefined) input.step=step
  if (placeholder) input.placeholder=placeholder
  const wrapper=element('label')
  wrapper.append(document.createTextNode(label),input)
  return wrapper
}
// The app's own errors are plain `Error`s, written for teachers. Any other kind comes from the browser or from a
// mistake in the code. Those go to the console, and the teacher gets `fallback`.
/** @param {any} error */
export function plainMessage(error,fallback='Something went wrong. Try again.') {
  if (error?.constructor===Error && error.message) return error.message
  console.error(error)
  return fallback
}
// An error that belongs to one field, given as the input or its name.
export const fieldError=(message,field)=>Object.assign(new Error(message),{field})
let errorCount=0
// A field can be described by several notes, so an error adds and removes only its own.
function describe(input,id,add) {
  const ids=(input.getAttribute('aria-describedby')||'').split(/\s+/).filter(value=>value && value!==id)
  if (add) ids.unshift(id)
  if (ids.length) input.setAttribute('aria-describedby',ids.join(' '))
  else input.removeAttribute('aria-describedby')
}
// Marks a field as wrong and puts the reason below it. No message clears both.
export function markField(input,message='') {
  const place=input.closest('.choice-row')||input.closest('label')||input
  const shown=place.nextElementSibling?.classList.contains('field-error')?place.nextElementSibling:null
  if (!message) {
    if (shown) describe(input,shown.id,false)
    shown?.remove()
    input.removeAttribute('aria-invalid')
    return
  }
  const note=shown||element('p','field-error')
  note.id ||= 'fieldError'+ ++errorCount
  note.textContent=message
  if (!shown) place.after(note)
  input.setAttribute('aria-invalid','true')
  describe(input,note.id,true)
  return note
}
// Fields that save as you type: explain a rejected value on leaving it, and clear that once it is right.
// Calling it again for the same host changes nothing. The result stops listening.
const explained=new WeakMap()
export function explainInvalid(host) {
  if (explained.has(host)) return explained.get(host)
  const input=event=>{if (event.target.validity?.valid) markField(event.target)}
  const change=event=>{
    if (event.target.validity && !event.target.validity.valid) markField(event.target,event.target.validationMessage)
  }
  host.addEventListener('input',input)
  host.addEventListener('change',change)
  const dispose=()=>{
    host.removeEventListener('input',input)
    host.removeEventListener('change',change)
    explained.delete(host)
  }
  explained.set(host,dispose)
  return dispose
}
/** @param {{label:string,icon?:Element,variant?:'primary'|'secondary'|'icon'|'destructive'|'',onClick?:(event:MouseEvent)=>void}} options */
export function actionButton({label,icon,variant='',onClick}) {
  const button=element('button',variant==='icon'?'icon-button':variant)
  button.type='button'
  if (variant==='icon') {
    button.setAttribute('aria-label',label)
    button.title=label
  } else button.textContent=label
  if (icon) button.prepend(icon)
  if (onClick) button.onclick=onClick
  return button
}
// A button that shows and hides a panel. Escape inside the panel closes it and returns to the button.
/** @type {(trigger:any,panel:any,options?:{open?:boolean,onChange?:(open:boolean)=>void})=>any} */
export const bindDisclosure=(trigger,panel,{open=!panel.hidden,onChange}={})=>{
  let shown=open
  const show=(value,notify=true)=>{
    shown=value
    panel.hidden=!value
    trigger.setAttribute('aria-expanded',value)
    if (notify) onChange?.(value)
  }
  const click=()=>show(!shown)
  const key=event=>{
    if (event.key!=='Escape' || event.defaultPrevented || !shown) return
    event.preventDefault()
    event.stopPropagation()
    show(false)
    trigger.focus()
  }
  if (panel.id) trigger.setAttribute('aria-controls',panel.id)
  trigger.addEventListener('click',click)
  panel.addEventListener('keydown',key)
  show(open,false)
  return Object.assign(()=>{
    trigger.removeEventListener('click',click)
    panel.removeEventListener('keydown',key)
  },{show})
}
export const fields=(definitions,grid=false)=>{
  const content=element('div',grid?'form-grid':'dialog-fields')
  content.append(...definitions.map(control))
  return content
}
export const field=(key,label,value,options)=>({key,label,value,options})
/** @type {(key:string,label:string,value:any,min?:number,max?:number,step?:number|'any')=>any} */
export const num=(key,label,value,min,max,step=1)=>({key,label,value,type:'number',min,max,step})
/** Runs when a list's value changes. On Windows and Linux the arrow keys change a closed list one step at a time,
 * so `stepping` says the teacher is still going through it and focus must stay there.
 * @param {HTMLSelectElement} select @param {(value:string,stepping:boolean)=>void} run @param {{signal?:AbortSignal}} [options] */
export function onListChange(select,run,options) {
  let stepping=false
  // The browser makes the change straight after the key event, before any timer.
  const key=event=>{
    if (['Enter',' ','Tab','Escape'].includes(event.key)) return
    stepping=true
    setTimeout(()=>{stepping=false})
  }
  select.addEventListener('keydown',key,options)
  select.addEventListener('keypress',key,options)
  select.addEventListener('change',()=>run(select.value,stepping),options)
}
