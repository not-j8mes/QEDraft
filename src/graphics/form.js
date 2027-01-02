// The fields that describe a graph or a diagram, in its properties.
import {element,field,fields,num,plainMessage} from '../ui/dom.js'
import {tool} from '../ui/parts.js'
import {graphicKinds,prepareGraphic,validateGraphic} from './draw.js'
import {edgeOf,heightFrom,heightOf,isShape,rightTriangle,sidesOf,vertexOf,withEdge,withSegment,withVertex} from './shape.js'

const limits={width:[100,1200],height:[65,650]}
/**
 * @param {any} spec @param {{unit?:'in'|'cm',changed?:(data:any,options?:{separate?:boolean})=>void}} [options]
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
  const extras=element('section','graph-extras'),curveRows=element('div','graph-rows'),pointRows=element('div','graph-rows')
  const intersections=fields([{key:'intersections',label:'Show intersections',type:'checkbox',value:spec.intersections===true}])
  const note=element('p','quiet-note','Intersections are approximate within the visible window. Very close or rapidly repeating intersections may be missed. Coincident curves have no isolated intersection. Up to 50 intersections are shown, with coordinates rounded to three decimals.')
  const addCurve=tool({label:'Add curve',icon:'plus',text:true,className:'outlined',run:()=>{
    makeCurve({expression:'x',label:`Curve ${curveRows.childElementCount+2}`})
    update(true)
    curveRows.lastElementChild.querySelector('input')?.focus()
  }})
  const addPoint=tool({label:'Add labeled point',icon:'plus',text:true,className:'outlined',run:()=>{
    makePoint({x:0,y:0,label:`P${pointRows.childElementCount+1}`})
    update(true)
    pointRows.lastElementChild.querySelector('input')?.focus()
  }})
  function makeRow(host,definitions) {
    const row=element('div','graph-entry'),inputs=fields(definitions)
    const remove=tool({label:host===curveRows?'Remove curve':'Remove point',icon:'trash',run:()=>{row.remove();update(true)}})
    row.append(inputs,remove)
    host.append(row)
  }
  function makeCurve(curve) {
    makeRow(curveRows,[{...field('curveExpression','Additional function of x',curve.expression),placeholder:'x^2 or sin(x)'},field('curveLabel','Curve label',curve.label)])
  }
  function makePoint(point) {
    makeRow(pointRows,[field('pointLabel','Point label',point.label),num('pointX','Point x',point.x,-100000,100000,'any'),num('pointY','Point y',point.y,-100000,100000,'any')])
  }
  for (const curve of spec.curves||[]) makeCurve(curve)
  for (const point of spec.points||[]) makePoint(point)
  extras.append(element('h3','','Additional curves'),curveRows,addCurve,element('h3','','Labeled points'),pointRows,addPoint,intersections,note)
  const figure=createFigure()
  group.append(main,extras,figure.host,looks,problem)
  // A wrong value in the closed section has to be seen before it can be put right.
  group.addEventListener('invalid',event=>{
    const closed=event.target.closest('details:not([open])')
    if (closed) closed.open=true
  },true)
  function read() {
    const data={...spec}
    for (const input of [...main.querySelectorAll('input,select'),...looks.querySelectorAll('input,select')])
      data[input.name]=input.type==='number' ? Number(input.value) : input.value.slice(0,180)
    for (const [key,value] of Object.entries(exact))
      data[key]=group.querySelector(`[name=${key}]`).value===value ? spec[key] : Math.max(limits[key][0],Math.min(limits[key][1],data[key]/scale))
    data.curves=[...curveRows.children].map(row=>({expression:row.querySelector('[name=curveExpression]').value,label:row.querySelector('[name=curveLabel]').value}))
    data.points=[...pointRows.children].map(row=>({x:row.querySelector('[name=pointX]').valueAsNumber,y:row.querySelector('[name=pointY]').valueAsNumber,label:row.querySelector('[name=pointLabel]').value}))
    data.intersections=intersections.querySelector('input').checked
    return Object.assign(data,figure.shape)
  }
  /** The corners, sides and inside lines of a triangle, a rectangle or a polygon. */
  function createFigure() {
    const host=element('section','graph-extras figure-extras'),corners=element('div','graph-rows'),sides=element('div','graph-rows'),lines=element('div','graph-rows')
    /** @type {any} */
    let shape={vertices:spec.vertices||[],edges:spec.edges||[],segments:spec.segments||[]},drawn=''
    const now=()=>({...read(),...shape})
    const change=next=>{Object.assign(shape,next);drawn='';update(true)}
    const button=(label,name,run)=>tool({label,icon:name,text:true,className:'outlined',run})
    const names=button('Name the corners A, B, C','text',()=>{
      let spec=now()
      for (let i=0;i<sidesOf(spec);i++) spec={...spec,...withVertex(spec,i,{label:String.fromCharCode(65+i)})}
      change({vertices:spec.vertices})
    })
    const right=button('Make it a right triangle','triangle',()=>change({...rightTriangle(now()),segments:[]}))
    const height=button('Add the height','height',()=>change({segments:[...shape.segments,heightOf(now())]}))
    const line=button('Add a dashed line','minus',()=>{
      const count=sidesOf(now())
      change({segments:[...shape.segments,{...heightFrom(now()),right:false,to:count%2 ? {e:Math.floor(count/2),t:.5} : {v:count/2}}]})
    })
    /** One row of fields. Each field says what it changes. */
    const row=(title,definitions,remove)=>{
      const made=element('div','graph-entry'),inputs=fields(definitions.map(({key,label,value,options,type})=>({key,label,value,options,type})),true)
      definitions.forEach(({focus,write,type},i)=>{
        const input=inputs.querySelectorAll('input,select')[i]
        if (focus) input.dataset.figure=focus
        if (type==='checkbox') input.parentElement.classList.add('check')
        if (input.type==='text') input.maxLength=40
        // Before the whole form reads its fields.
        input.addEventListener('input',()=>Object.assign(shape,write(input.type==='checkbox' ? input.checked : input.value)))
      })
      made.setAttribute('role','group')
      made.setAttribute('aria-label',title)
      const words=element('div')
      words.append(element('b','field-name',title),inputs)
      made.append(words)
      if (remove) made.append(remove)
      return made
    }
    /** @param {any} data */
    function show(data) {
      host.hidden=!isShape(data)
      if (host.hidden) return
      const count=sidesOf(data),key=data.kind+count
      right.hidden=height.hidden=data.kind!=='Triangle'
      height.disabled=line.disabled=shape.segments.length>=12
      const name=i=>vertexOf(data,i%count).label||String(i%count+1)
      if (drawn===key) {
        [...sides.children].forEach((made,i)=>{made.querySelector('b').textContent=`Side ${name(i)} to ${name(i+1)}`})
        return
      }
      drawn=key
      corners.replaceChildren(...Array.from({length:count},(_,i)=>{
        const own=vertexOf(data,i),write=field=>value=>withVertex(now(),i,{[field]:value})
        return row(`Corner ${i+1}`,[{key:'cornerLabel',label:'Name',value:own.label,type:'text',focus:'v'+i,write:write('label')},
          {key:'cornerMark',label:'Angle mark',value:own.mark,options:[['None',''],['Arc','arc'],['Right angle','right']],write:write('mark')},
          {key:'cornerAngle',label:'Angle label',value:own.angle,type:'text',focus:'a'+i,write:write('angle')}])
      }))
      sides.replaceChildren(...Array.from({length:count},(_,i)=>{
        const own=edgeOf(data,i)
        return row(`Side ${name(i)} to ${name(i+1)}`,[{key:'sideLabel',label:'Label or length',value:own.label,type:'text',focus:'e'+i,write:value=>withEdge(now(),i,{label:value})},
          {key:'sideLine',label:'Line',value:own.dashed?'dashed':'solid',options:[['Solid','solid'],['Dashed','dashed']],write:value=>withEdge(now(),i,{dashed:value==='dashed'})}])
      }))
      lines.replaceChildren(...shape.segments.map((own,i)=>{
        const write=field=>value=>withSegment(now(),i,{[field]:value})
        return row(`Line ${i+1}`,[{key:'lineLabel',label:'Label or length',value:own.label,type:'text',focus:'s'+i,write:write('label')},
          {key:'lineName',label:'Name of its end',value:own.name,type:'text',write:write('name')},
          {key:'lineDashed',label:'Dashed',value:own.dashed,type:'checkbox',write:write('dashed')},
          {key:'lineRight',label:'Right angle at its end',value:own.right,type:'checkbox',write:write('right')}],
        tool({label:`Remove line ${i+1}`,icon:'trash',run:()=>change({segments:shape.segments.filter((_,at)=>at!==i)})}))
      }))
    }
    host.append(element('p','quiet-note','Drag the corners, labels and ends of lines on the page. Press one to change its words here.'),
      names,right,element('h3','','Corners and angles'),corners,element('h3','','Sides'),sides,element('h3','','Lines inside'),lines,height,line)
    return {host,show,get shape() {return shape},
      /** Another number of corners begins with every corner at its usual place. */
      reset() {
        shape={vertices:shape.vertices.map(item=>({...item,x:null,y:null,dx:0,dy:0,ax:0,ay:0})),edges:shape.edges.map(item=>({...item,dx:0,dy:0})),segments:[]}
        drawn=''
      }}
  }
  let revision=0
  function update(event) {
    const current=++revision
    if (['kind','sides'].includes(event?.target?.name)) figure.reset()
    const data=read()
    figure.show(data)
    extras.hidden=data.kind!=='Function graph'
    addCurve.disabled=curveRows.childElementCount>=5
    addPoint.disabled=pointRows.childElementCount>=30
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
        if (event) changed?.(data,{separate:event===true})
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
