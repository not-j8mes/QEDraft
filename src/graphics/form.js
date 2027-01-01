// The fields that describe a graph or a diagram, in its properties.
import {element,field,fields,num,plainMessage} from '../ui/dom.js'
import {graphicKinds,prepareGraphic,validateGraphic} from './draw.js'

const limits={width:[100,1200],height:[65,650]}
/**
 * @param {any} spec @param {{unit?:'in'|'cm',changed?:(data:any)=>void}} [options]
 * `changed` gets every version that can be drawn.
 * @returns {{group:any,read:()=>any}}
 */
export function createGraphicForm(spec,{unit='in',changed}={}) {
  // Sizes are shown rounded. One that is not edited keeps the exact size it had.
  const scale=unit==='cm' ? 2.54/96 : 1/96,shown=value=>String(Number((value*scale).toFixed(2))),name=unit==='cm' ? 'cm' : 'in'
  const exact={width:shown(spec.width),height:shown(spec.height)}
  const size=(key,label)=>num(key,`${label} (${name})`,exact[key],Math.ceil(limits[key][0]*scale*100)/100,Math.floor(limits[key][1]*scale*100)/100,'any')
  const main=fields([
    field('kind','What to draw',spec.kind,graphicKinds),
    {...field('expression','Function of x',spec.expression),placeholder:'x^2 or sin(x)'},
    num('sides','Number of sides',spec.sides,3,12),
    num('angle','Angle (degrees)',spec.angle,10,170),
    num('xmin','x starts at',spec.xmin,-100000,100000,'any'),
    num('xmax','x ends at',spec.xmax,-100000,100000,'any'),
    num('ymin','y starts at',spec.ymin,-100000,100000,'any'),
    num('ymax','y ends at',spec.ymax,-100000,100000,'any'),
    num('step','Count by',spec.step,.000001,100000,'any'),
    field('label','Title above it',spec.label),
  ],true)
  const looks=element('details','graphic-looks')
  looks.append(element('summary','','Size, alignment and labels'),fields([
    size('width','Width'),
    size('height','Height'),
    field('align','Alignment',spec.align||'left',[['Left','left'],['Center','center'],['Right','right']]),
    field('xLabel','Horizontal axis label',spec.xLabel),
    field('yLabel','Vertical axis label',spec.yLabel),
    field('dimensions','Caption below it',spec.dimensions),
  ],true))
  looks.open=true
  const problem=element('div','field-hint graphic-problem')
  const group=element('div','dialog-fields')
  problem.setAttribute('role','status')
  group.append(main,looks,problem)
  // A wrong value in the closed section has to be seen before it can be put right.
  group.addEventListener('invalid',event=>{
    const closed=event.target.closest('details:not([open])')
    if (closed) closed.open=true
  },true)
  function read() {
    const data={...spec}
    for (const input of group.querySelectorAll('input,select'))
      data[input.name]=input.type==='number' ? Number(input.value) : input.value.slice(0,180)
    for (const [key,value] of Object.entries(exact))
      data[key]=group.querySelector(`[name=${key}]`).value===value ? spec[key] : Math.max(limits[key][0],Math.min(limits[key][1],data[key]/scale))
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
        problem.textContent=''
        if (event) changed?.(data)
      } catch (error) {
        // A wrong value left behind in a field this graphic does not use cannot be seen or fixed.
        const hidden=[...group.querySelectorAll('label[hidden] input')]
        if (hidden.some(input=>input.name===error.field) && hidden.some(input=>input.value!==String(spec[input.name]))) {
          for (const input of hidden) input.value=spec[input.name]
          return update(event)
        }
        problem.textContent=plainMessage(error,'This graph could not be drawn.')
      }
    }
    const ready=prepareGraphic(data)
    if (!ready) render()
    else {
      problem.textContent='Loading the graph…'
      ready.then(render).catch(()=>{if (current===revision) problem.textContent='The graph could not be loaded.'})
    }
  }
  group.addEventListener('input',update)
  update()
  return {group,read}
}
