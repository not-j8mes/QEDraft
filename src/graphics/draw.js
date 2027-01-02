import {fieldError} from '../ui/dom.js'
import {cleanShape,drawShape,isShape} from './shape.js'

const ns = 'http://www.w3.org/2000/svg'
let engine, loading

export function prepareGraphic(spec) {
  if (spec.kind!=='Function graph' || engine) return null
  return loading ??= import('@cortex-js/compute-engine').then(({ComputeEngine})=>{
    engine=new ComputeEngine()
  }).catch(error=>{
    loading=undefined
    throw error
  })
}
const parseFunction=source=>engine.parse(source.slice(0,180).replace(/(?<![a-zA-Z\\])(sin|cos|tan|log|ln|sqrt|exp)(?=\s*\()/g,'\\$1'))
export const graphicKinds = ['Coordinate plane', 'Blank axes', 'Function graph', 'Graph paper', 'Number line', 'Triangle', 'Circle', 'Rectangle', 'Polygon', 'Angle', 'Arrow', 'Dashed line']
export const graphicDefaults = {
  kind: graphicKinds[0], width: 340, height: 230, xmin: -5, xmax: 5, ymin: -5, ymax: 5,
  step: 1, xLabel: 'x', yLabel: 'y', label: '', dimensions: '', expression: 'x^2', curves: [], points: [], intersections: false, sides: 5, angle: 45,
  vertices: [], edges: [], segments: [],
}
function svgElement(tag, attrs, value) {
  const element = document.createElementNS(ns, tag)
  for (const [name, val] of Object.entries(attrs)) element.setAttribute(name, val)
  if (value !== undefined) element.textContent = value
  return element
}
function validateGraphicBounds(spec) {
  if (typeof spec.expression!=='string' || spec.expression.length>180)
    throw fieldError('Use a function of up to 180 characters.','expression')
  if (!graphicKinds.includes(spec.kind)) throw fieldError('Choose what to draw.','kind')
  const numbers = ['width','height','xmin','xmax','ymin','ymax','step','sides','angle']
  const unusable = numbers.find(key => !Number.isFinite(spec[key]))
  if (unusable) throw fieldError('Enter a number.',unusable)
  if (spec.width < 100 || spec.width > 1200) throw fieldError('Use a width from 1.05 to 12.5 inches.','width')
  if (spec.height < 65 || spec.height > 650) throw fieldError('Use a height from 0.7 to 6.75 inches.','height')
  if (spec.xmin>=spec.xmax) throw fieldError('The largest x value must be greater than the smallest.','xmax')
  if (spec.ymin>=spec.ymax) throw fieldError('The largest y value must be greater than the smallest.','ymax')
  if (spec.step < .000001 ||
      [spec.xmin,spec.xmax,spec.ymin,spec.ymax].some(value=>Math.abs(value)>100000) ||
      (spec.xmax - spec.xmin) / spec.step > 80 || (spec.ymax - spec.ymin) / spec.step > 80)
    throw fieldError('Make the axis numbers go up by more. An axis can have up to 80 steps.','step')
  if (spec.sides < 3 || spec.sides > 12 || !Number.isInteger(spec.sides)) throw fieldError('Use 3 to 12 sides.','sides')
  if (spec.angle < 10 || spec.angle > 170) throw fieldError('Use an angle from 10 to 170 degrees.','angle')
}
export function validateGraphic(spec) {
  validateGraphicBounds(spec)
  if (isShape(spec)) cleanShape(spec)
  if (spec.kind === 'Function graph') {
    const functions=graphFunctions(spec)
    if (!Array.isArray(spec.curves ?? []) || functions.length>6) throw fieldError('Use up to six curves.','curves')
    for (const [index,curve] of functions.entries()) {
      if (!curve || typeof curve.expression!=='string' || !curve.expression.trim() || curve.expression.length>180 || typeof curve.label!=='string' || curve.label.length>40)
        throw fieldError(`Check curve ${index+1}: use a function of up to 180 characters and a short label.`,'curves')
      const expression=parseFunction(curve.expression)
      if (!expression.isValid || expression.symbols.some(symbol=>!['x','Pi','ExponentialE','ImaginaryUnit'].includes(symbol)))
        throw fieldError(`Enter a valid function of x for curve ${index+1}, such as x^2 or sin(x).`,'expression')
    }
    if (!Array.isArray(spec.points ?? []) || (spec.points||[]).length>30) throw fieldError('Use up to 30 labeled points.','points')
    for (const point of spec.points||[]) if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || Math.abs(point.x)>100000 || Math.abs(point.y)>100000 || typeof point.label!=='string' || point.label.length>40)
      throw fieldError('Give each point finite x and y coordinates and a label of up to 40 characters.','points')

  }
}
export function functionSampler(source,min,max) {
  const expression=parseFunction(source)
  return x=>{
    try {
      const {re,im}=expression.subs({x}).N()
      return im===0 && Number.isFinite(re) && re>=min && re<=max ? re : null
    } catch {return null}
  }
}
/** The original expression stays in place so old files keep the same appearance. */
export const graphFunctions=spec=>[{expression:spec.expression,label:'f(x)'},...(Array.isArray(spec.curves) ? spec.curves : [])]
const intersectionCache=new Map()
/** Numerical intersections in the visible window, including isolated tangencies.
 * Sampling cannot guarantee every root of rapidly oscillating functions. */
export function graphIntersections(spec) {
  const functions=graphFunctions(spec),{xmin,xmax,ymin,ymax}=spec
  const key=JSON.stringify([functions.map(curve=>curve.expression),xmin,xmax,ymin,ymax])
  if (intersectionCache.has(key)) return intersectionCache.get(key)
  const samples=functions.map(curve=>functionSampler(curve.expression,-Infinity,Infinity)),count=360
  const xs=Array.from({length:count+1},(_,i)=>xmin+(xmax-xmin)*i/count)
  const values=samples.map(sample=>xs.map(sample)),found=[],tolerance=(ymax-ymin)*1e-7
  for (let a=0;a<samples.length;a++) for (let b=a+1;b<samples.length;b++) {
    const diff=x=>{const y=samples[a](x),z=samples[b](x);return y===null||z===null ? null : y-z}
    const ds=values[a].map((y,i)=>y===null||values[b][i]===null ? null : y-values[b][i])
    const accept=x=>{
      const y=samples[a](x),z=samples[b](x)
      if (y===null || z===null || Math.abs(y-z)>tolerance || y<ymin || y>ymax || found.some(p=>Math.abs(p.x-x)<(xmax-xmin)*1e-5 && Math.abs(p.y-y)<(ymax-ymin)*1e-5)) return
      if (found.length<50) found.push({x,y})
    }
    for (let i=0;i<count;i++) {
      if (ds[i]===null || ds[i+1]===null) continue
      // Coincident intervals have no isolated intersection to label.
      if (Math.abs(ds[i])<tolerance && Math.abs(ds[i+1])<tolerance) continue
      if (ds[i]===0) accept(xs[i])
      if (i===count-1 && ds[i+1]===0) accept(xs[i+1])
      if (ds[i]*ds[i+1]<0) {
        let lo=xs[i],hi=xs[i+1],low=ds[i]
        for (let n=0;n<45;n++) {
          const mid=(lo+hi)/2,value=diff(mid)
          if (value===null) break
          if (low*value<=0) hi=mid
          else {lo=mid;low=value}
        }
        accept((lo+hi)/2)
      }
      // A tangent touches zero without a sign change. Minimize |f-g| locally.
      if (i>0 && ds[i-1]!==null && Math.abs(ds[i])<Math.abs(ds[i-1]) && Math.abs(ds[i])<Math.abs(ds[i+1])) {
        let lo=xs[i-1],hi=xs[i+1]
        for (let n=0;n<55;n++) {
          const c=lo+(hi-lo)/3,d=hi-(hi-lo)/3,fc=diff(c),fd=diff(d)
          if (fc===null || fd===null) break
          if (Math.abs(fc)<Math.abs(fd)) hi=d
          else lo=c
        }
        accept((lo+hi)/2)
      }
    }
  }
  found.sort((a,b)=>a.x-b.x||a.y-b.y)
  if (intersectionCache.size>=16) intersectionCache.delete(intersectionCache.keys().next().value)
  intersectionCache.set(key,found)
  return found
}
// The editor, print preview and Word export can draw the same curve at different sizes.
// Cache only numerical samples so every drawing gets its own SVG and coordinate transform.
const curves=new Map()
function curvePoints({expression,xmin,xmax,ymin,ymax}) {
  const key=JSON.stringify([expression,xmin,xmax,ymin,ymax])
  if (curves.has(key)) return curves.get(key)
  const sample=functionSampler(expression,ymin,ymax)
  const points=Array.from({length:181},(_,i)=>{
    const x=xmin+(xmax-xmin)*i/180
    return [x,sample(x)]
  })
  if (curves.size>=16) curves.delete(curves.keys().next().value)
  curves.set(key,points)
  return points
}
export function drawGraphic(spec) {
  const {kind,width:w,height:h,xmin,xmax,ymin,ymax,step} = spec
  const box = svgElement('svg', {viewBox: `0 0 ${w} ${h}`, role:'img','aria-label':spec.label || kind})
  const add = (tag, attrs, value) => box.appendChild(svgElement(tag, attrs, value))
  const line = (x1,y1,x2,y2,attrs = {}) => add('line',{x1,y1,x2,y2,stroke:'#000','stroke-width':1.15,...attrs})
  const label = (x,y,value,attrs = {}) => add('text',{x,y,'text-anchor':'middle','font-size':11,'font-family':'Arial',...attrs},value)
  const path = (d, attrs = {}) => add('path',{d,stroke:'#000',fill:'none','stroke-width':1.4,...attrs})
  const arrow = (x,y,direction) => {
    const dx = Math.cos(direction), dy = Math.sin(direction)
    path(`M ${x - 8*dx + 4*dy} ${y - 8*dy - 4*dx} L ${x} ${y} L ${x - 8*dx - 4*dy} ${y - 8*dy + 4*dx}`)
  }
  if (['Coordinate plane','Function graph','Graph paper','Number line'].includes(kind)) {
    const left = 29, right = w - 22, top = 17, bottom = h - 24
    const X = x => left + (x - xmin)/(xmax - xmin)*(right-left)
    const Y = y => bottom - (y - ymin)/(ymax-ymin)*(bottom-top)
    const axisX = Math.min(right,Math.max(left,X(0)))
    const axisY = kind === 'Number line' ? h/2 : Math.min(bottom,Math.max(top,Y(0)))
    const gridStyle = {stroke:'#838383','stroke-width':.55}
    const showLabels = kind !== 'Graph paper'
    const tickText = value => String(Number(value.toPrecision(6)))
    // With no room for every number, every second, fifth or tenth one is shown, and so on.
    const spacing = (length,low,high,room) => {
      for (let scale=1;;scale*=10) for (const every of [1,2,5]) if (length*step*every*scale/(high-low)>=room) return every*scale
    }
    const widest = Math.max(...[xmin,xmax].map(value=>tickText(Math.trunc(value/step)*step).length))
    const everyX = spacing(right-left,xmin,xmax,Math.max(20,widest*6.2+6)), everyY = spacing(bottom-top,ymin,ymax,14)
    for (let i=Math.ceil(xmin/step);i<=Math.floor(xmax/step) && i-Math.ceil(xmin/step)<=80;i++) {
      const value = i*step, x = X(value)
      if (kind !== 'Number line') line(x,top,x,bottom,gridStyle)
      if (showLabels) {
        line(x,axisY-3,x,axisY+3)
        if ((i !== 0 || kind === 'Number line') && i%everyX === 0) label(x,axisY+14,tickText(value))
      }
    }
    if (kind !== 'Number line') {
      for (let i=Math.ceil(ymin/step);i<=Math.floor(ymax/step) && i-Math.ceil(ymin/step)<=80;i++) {
        const value=i*step, y=Y(value)
        line(left,y,right,y,gridStyle)
        if (showLabels) {
          line(axisX-3,y,axisX+3,y)
          if (i && i%everyY === 0) label(axisX-6,y+4,tickText(value),{'text-anchor':'end'})
        }
      }
      if (showLabels) {
        line(axisX,top,axisX,bottom)
        arrow(axisX,top,-Math.PI/2)
        label(axisX+10,top+3,spec.yLabel)
      }
    }
    if (showLabels) {
      line(left,axisY,right,axisY)
      arrow(right,axisY,0)
      if (kind === 'Number line') arrow(left,axisY,Math.PI)
      label(right+10,axisY+4,spec.xLabel)
    }
    if (kind === 'Function graph') {
      const functions=graphFunctions(spec),dashes=['','8 4','2 4','10 3 2 3','5 3','12 4']
      functions.forEach((curve,index)=>{
        let d='',previous=null
        for (const [x,y] of curvePoints({...spec,expression:curve.expression})) {
          if (y===null) {previous=null;continue}
          d+=`${previous===null || Math.abs(y-previous)>(ymax-ymin)*.45 ? 'M' : 'L'}${X(x).toFixed(2)} ${Y(y).toFixed(2)} `
          previous=y
        }
        const attrs={'stroke-width':1.8,'data-curve':index}
        if (dashes[index]) attrs['stroke-dasharray']=dashes[index]
        path(d,attrs)
      })
      const point=(p,name,intersection=false)=>{
        if (p.x<xmin || p.x>xmax || p.y<ymin || p.y>ymax) return
        const x=X(p.x),y=Y(p.y)
        add('circle',{cx:x,cy:y,r:3,fill:intersection?'white':'black',stroke:'black','data-point':name})
        label(Math.max(left+4,Math.min(right-4,x+(x>right-70 ? -7 : 7))),Math.max(top+11,Math.min(bottom-2,y-7)),name,{'text-anchor':x>right-70?'end':'start','font-size':10})
      }
      for (const p of spec.points||[]) point(p,p.label)
      if (spec.intersections && functions.length>1) graphIntersections(spec).forEach((p,index)=>point(p,`I${index+1} (${Number(p.x.toFixed(3))}, ${Number(p.y.toFixed(3))})`,true))
      if (functions.length>1) functions.forEach((curve,index)=>{
        const y=top+12+index*14
        line(left+5,y-4,left+25,y-4,{'stroke-width':1.8,'stroke-dasharray':dashes[index]})
        label(left+30,y,curve.label||`Curve ${index+1}`,{'text-anchor':'start','font-size':10,'paint-order':'stroke',stroke:'white','stroke-width':3})
      })
    }
  } else if (kind === 'Blank axes') {
    // Only the two lines, for students to draw on. They use the whole box, less the room for their names.
    const right=w-(spec.xLabel?16:3), top=(spec.label?18:3)+(spec.yLabel?12:0), bottom=h-(spec.dimensions?18:3)
    const cx=w/2, cy=(top+bottom)/2
    line(3,cy,right,cy)
    line(cx,top,cx,bottom)
    arrow(right,cy,0)
    arrow(3,cy,Math.PI)
    arrow(cx,top,-Math.PI/2)
    arrow(cx,bottom,Math.PI/2)
    if (spec.xLabel) label(right+8,cy+4,spec.xLabel)
    if (spec.yLabel) label(cx,top-4,spec.yLabel)
  } else {
    const cx=w/2, cy=h/2, r=Math.min(w*.34,h*.34)
    if (kind === 'Circle') add('circle',{cx,cy,r,fill:'none',stroke:'#000','stroke-width':1.4})
    if (isShape(spec)) drawShape(spec,add)
    if (kind === 'Arrow' || kind === 'Dashed line') {
      line(w*.19,cy,w*.81,cy,kind === 'Dashed line' ? {'stroke-dasharray':'7 5'} : {})
      if (kind === 'Arrow') arrow(w*.81,cy,0)
    }
    if (kind === 'Angle') {
      const angle = spec.angle / 180 * Math.PI
      const vx = cx-r*.25, vy = cy+r*.45, length = r*1.2
      path(`M ${vx+length*Math.cos(angle)} ${vy-length*Math.sin(angle)} L ${vx} ${vy} H ${vx+length}`)
      path(`M ${vx+r*.36} ${vy} A ${r*.36} ${r*.36} 0 0 0 ${vx+r*.36*Math.cos(angle)} ${vy-r*.36*Math.sin(angle)}`)
      label(vx+r*.58*Math.cos(angle/2),vy-r*.58*Math.sin(angle/2),`${spec.angle}°`)
    }
  }
  if (spec.label) label(w/2,13,spec.label)
  if (spec.dimensions) label(w/2,h-5,spec.dimensions)
  return box
}
export function drawWork(kind,height) {
  const work = svgElement('svg',{height,width:'100%','aria-hidden':'true'})
  if (kind === 'Blank') return work
  if (kind === 'Lined' || kind === 'Answer line') {
    for (let y=kind === 'Answer line' ? height-3 : 23;y<height;y+=24)
      work.append(svgElement('line',{x1:0,x2:'100%',y1:y,y2:y,stroke:'#666','stroke-width':.75}))
  } else {
    const id = 'work-grid-' + Math.random().toString(36).slice(2)
    const pattern = svgElement('pattern',{id,width:16,height:16,patternUnits:'userSpaceOnUse'})
    pattern.append(svgElement('path',{d:'M16 0H0V16',fill:'none',stroke:'#777','stroke-width':.8}))
    work.append(pattern,svgElement('rect',{width:'100%',height:'100%',fill:`url(#${id})`}))
  }
  return work
}
