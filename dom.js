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
// An error that belongs to one field, given as the input or its name.
export const fieldError=(message,field)=>Object.assign(new Error(message),{field})
let errorCount=0
// Marks a field as wrong and puts the reason below it. No message clears both.
export function markField(input,message='') {
  const place=input.closest('.choice-row')||input.closest('label')||input
  const shown=place.nextElementSibling?.classList.contains('field-error')?place.nextElementSibling:null
  if (!message) {
    shown?.remove()
    input.removeAttribute('aria-invalid')
    input.removeAttribute('aria-describedby')
    return
  }
  const note=shown||element('p','field-error')
  note.id ||= 'fieldError'+ ++errorCount
  note.textContent=message
  if (!shown) place.after(note)
  input.setAttribute('aria-invalid','true')
  input.setAttribute('aria-describedby',note.id)
  return note
}
// Fields that save as you type: explain a rejected value on leaving it, and clear that once it is right.
export function explainInvalid(host) {
  host.addEventListener('input',event=>{if (event.target.validity?.valid) markField(event.target)})
  host.addEventListener('change',event=>{
    if (event.target.validity && !event.target.validity.valid) markField(event.target,event.target.validationMessage)
  })
}
export const fields=(definitions,grid=false)=>{
  const content=element('div',grid?'form-grid':'dialog-fields')
  content.append(...definitions.map(control))
  return content
}
export const field=(key,label,value,options)=>({key,label,value,options})
/** @type {(key:string,label:string,value:any,min?:number,max?:number,step?:number|'any')=>any} */
export const num=(key,label,value,min,max,step=1)=>({key,label,value,type:'number',min,max,step})
