export const $=id=>document.getElementById(id)
export const labelWith=(label,element)=>{
  const wrapper=document.createElement('label')
  wrapper.append(document.createTextNode(label),element)
  return wrapper
}
export const option=(text,value=text)=>new Option(text,value)
export const element=(tag,className,text)=>{
  const node=document.createElement(tag)
  if (className) node.className=className
  if (text!==undefined) node.textContent=text
  return node
}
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
  return labelWith(label,input)
}
export const fields=(definitions,grid=false)=>{
  const content=element('div',grid?'form-grid':'dialog-fields')
  content.append(...definitions.map(control))
  return content
}
export const field=(key,label,value,options)=>({key,label,value,options})
export const num=(key,label,value,min,max,step=1)=>({key,label,value,type:'number',min,max,step})
