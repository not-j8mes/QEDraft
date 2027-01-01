// The fields that describe a graph or a diagram, for the dialog that adds one and for the properties of one on the page.
import {element,field,fields,num,plainMessage} from './dom.js'
import {drawGraphic,graphicKinds,prepareGraphic,validateGraphic} from './graphics.js'

const limits={width:[100,1200],height:[65,650]}
/**
 * @param {any} spec @param {{sides:any[],preview?:boolean,changed?:(data:any)=>void}} options
 * `changed` gets every version that can be drawn.
 * @returns {{group:any,read:()=>any}}
 */
export function createGraphicForm(spec,{sides,preview:withPreview=false,changed}) {
  // Sizes are shown rounded. One that is not edited keeps the exact size it had.
  const inches=value=>String(Number((value/96).toFixed(2)))
  const exact={width:inches(spec.width),height:inches(spec.height)}
  const main=fields([
    field('kind','What to draw',spec.kind,graphicKinds),
    {...field('expression','Function of x',spec.expression),placeholder:'x^2 or sin(x)'},
    num('sides','Number of sides',spec.sides,3,12),
    num('angle','Angle (degrees)',spec.angle,10,170),
    num('xmin','x starts at',spec.xmin,-100000,100000,'any'),
    num('xmax','x ends at',spec.xmax,-100000,100000,'any'),
    num('ymin','y starts at',spec.ymin,-100000,100000,'any'),
    num('ymax','y ends at',spec.ymax,-100000,100000,'any'),
    num('step','Axis numbers go up by',spec.step,.000001,100000,'any'),
    field('label','Title above it',spec.label),
  ],true)
  const looks=element('details','graphic-looks')
  looks.append(element('summary','','Size, alignment and labels'),fields([
    num('width','Width (inches)',exact.width,1.04,12.5,'any'),
    num('height','Height (inches)',exact.height,.67,6.78,'any'),
    field('position','Alignment',spec.position||'Left',sides),
    field('xLabel','Horizontal axis label',spec.xLabel),
    field('yLabel','Vertical axis label',spec.yLabel),
    field('dimensions','Caption below it',spec.dimensions),
  ],true))
  looks.open=!withPreview
  const preview=element('div',withPreview?'graphic-preview':'field-hint graphic-problem')
  const group=element('div','dialog-fields')
  if (withPreview) group.append(main,preview,looks)
  else {
    preview.setAttribute('role','status')
    group.append(main,looks,preview)
  }
  // A wrong value in the closed section has to be seen before it can be put right.
  group.addEventListener('invalid',event=>{
    const closed=event.target.closest('details:not([open])')
    if (closed) closed.open=true
  },true)
  function read() {
    const data={...spec}
    for (const input of group.querySelectorAll('input,select'))
      data[input.name]=input.type==='number' ? Number(input.value) : input.value.slice(0,180)
    for (const [key,shown] of Object.entries(exact))
      data[key]=group.querySelector(`[name=${key}]`).value===shown ? spec[key] : Math.max(limits[key][0],Math.min(limits[key][1],data[key]*96))
    return data
  }
  let revision=0
  function update(event) {
    const current=++revision
    const data=read()
    const coordinate=['Coordinate plane','Graph paper','Function graph','Number line'].includes(data.kind)
    const axes=data.kind!=='Graph paper',blank=data.kind==='Blank axes'
    const visible={
      expression:data.kind==='Function graph',xmin:coordinate,xmax:coordinate,
      ymin:coordinate&&data.kind!=='Number line',ymax:coordinate&&data.kind!=='Number line',
      step:coordinate,xLabel:blank||coordinate&&axes,yLabel:blank||coordinate&&axes&&data.kind!=='Number line',
      sides:data.kind==='Polygon',angle:data.kind==='Angle',
    }
    for (const [name,show] of Object.entries(visible)) group.querySelector(`[name="${name}"]`).closest('label').hidden=!show
    const render=()=>{
      if (current!==revision) return
      try {
        validateGraphic(data)
        if (withPreview) preview.replaceChildren(drawGraphic(data))
        else {
          preview.textContent=''
          if (event) changed?.(data)
        }
      } catch (error) {
        // A wrong value left behind in a field this graphic does not use cannot be seen or fixed.
        const hidden=[...group.querySelectorAll('label[hidden] input')]
        if (hidden.some(input=>input.name===error.field) && hidden.some(input=>input.value!==String(spec[input.name]))) {
          for (const input of hidden) input.value=spec[input.name]
          return update(event)
        }
        preview.textContent=plainMessage(error,'This graph could not be drawn.')
      }
    }
    const ready=prepareGraphic(data)
    if (!ready) render()
    else {
      preview.textContent='Loading graph…'
      ready.then(render).catch(()=>{if (current===revision) preview.textContent='Unable to load the graph.'})
    }
  }
  group.addEventListener('input',update)
  update()
  return {group,read}
}
