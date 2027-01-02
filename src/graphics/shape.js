// Triangles, rectangles and polygons: where their corners are, and the names, measurements and marks on them.
// Places are parts of the width and height, so a figure keeps its look when its size changes. Labels that were moved keep
// how far they are from their usual place. Nothing here needs a page, so it can be tested by itself.

export const shapeKinds=['Triangle','Rectangle','Polygon']
export const isShape=spec=>shapeKinds.includes(spec.kind)
export const angleMarks=['','arc','right']
const most={vertices:12,edges:12,segments:12}
const pad=2

/** @typedef {{x:number,y:number}} Point */
/** @typedef {{v:number}|{e:number,t:number}|Point} End Where a line inside a figure stops: at a corner, along a side, or anywhere. */

const between=(value,low,high)=>Math.max(low,Math.min(high,value))
const blankVertex={x:null,y:null,label:'',mark:'',angle:'',dx:0,dy:0,ax:0,ay:0},blankEdge={label:'',dashed:false,dx:0,dy:0}
const blankSegment={label:'',name:'',dashed:true,right:false,dx:0,dy:0}
export const sidesOf=spec=>spec.kind==='Triangle' ? 3 : spec.kind==='Rectangle' ? 4 : spec.sides

/** The corners before any of them is moved, in the units of the drawing. @returns {Point[]} */
export function usualCorners(spec) {
  const {width:w,height:h}=spec
  if (spec.kind==='Rectangle') return [{x:w*.22,y:h*.24},{x:w*.78,y:h*.24},{x:w*.78,y:h*.76},{x:w*.22,y:h*.76}]
  const r=Math.min(w*.34,h*.34),sides=sidesOf(spec)
  return Array.from({length:sides},(_,i)=>{
    const angle=-Math.PI/2+i*Math.PI*2/sides
    return {x:w/2+r*Math.cos(angle),y:h/2+r*Math.sin(angle)}
  })
}
/** @returns {Point[]} */
export const cornersOf=spec=>usualCorners(spec).map((usual,i)=>{
  const own=spec.vertices?.[i]
  return own && Number.isFinite(own.x) && Number.isFinite(own.y) ? {x:own.x*spec.width,y:own.y*spec.height} : usual
})
export const vertexOf=(spec,i)=>({...blankVertex,...spec.vertices?.[i]})
export const edgeOf=(spec,i)=>({...blankEdge,...spec.edges?.[i]})
/** The same list with one item changed, and with every item before it. */
function put(list,make,i,change) {
  const next=Array.from({length:Math.max(list.length,i+1)},(_,at)=>({...make,...list[at]}))
  next[i]={...next[i],...change}
  return next
}
export const withVertex=(spec,i,change)=>({vertices:put(spec.vertices||[],blankVertex,i,change)})
export const withEdge=(spec,i,change)=>({edges:put(spec.edges||[],blankEdge,i,change)})
export const withSegment=(spec,i,change)=>({segments:(spec.segments||[]).map((item,at)=>at===i ? {...item,...change} : item)})
/** The place of an end of a line. @returns {Point} */
export function endAt(spec,end,corners=cornersOf(spec)) {
  const count=corners.length
  if ('v' in end) return corners[end.v%count]
  if ('e' in end) {
    const a=corners[end.e%count],b=corners[(end.e+1)%count]
    return {x:a.x+(b.x-a.x)*end.t,y:a.y+(b.y-a.y)*end.t}
  }
  return {x:end.x*spec.width,y:end.y*spec.height}
}
/** How far along a side the place nearest to a point is, and how far away that is. */
function along(point,a,b) {
  const length=(b.x-a.x)**2+(b.y-a.y)**2||1,t=between(((point.x-a.x)*(b.x-a.x)+(point.y-a.y)*(b.y-a.y))/length,0,1)
  return {t,away:Math.hypot(point.x-a.x-(b.x-a.x)*t,point.y-a.y-(b.y-a.y)*t)}
}
/** Ends a line at a corner or a side that is near, and otherwise where it was put. @returns {End} */
export function snapEnd(spec,point,reach=9) {
  const corners=cornersOf(spec),corner=corners.findIndex(item=>Math.hypot(item.x-point.x,item.y-point.y)<=reach)
  if (corner>=0) return {v:corner}
  const near=corners.map((a,e)=>({e,...along(point,a,corners[(e+1)%corners.length])})).sort((a,b)=>a.away-b.away)[0]
  return near.away<=reach ? {e:near.e,t:near.t} : {x:between(point.x/spec.width,0,1),y:between(point.y/spec.height,0,1)}
}
/** The height of a triangle, from the first corner that has one inside it. In a right triangle that is the right angle. */
export const heightOf=spec=>[0,1,2].map(corner=>heightFrom(spec,corner)).find(line=>line.right)||heightFrom(spec,0)
/** A dashed line from a corner straight to the side across from it. */
export function heightFrom(spec,corner=0) {
  const corners=cornersOf(spec),count=corners.length,e=(corner+Math.floor(count/2))%count
  const {t}=along(corners[corner%count],corners[e],corners[(e+1)%count])
  return {...blankSegment,from:{v:corner%count},to:{e,t},right:t>.02 && t<.98}
}
export const rightTriangle=spec=>({vertices:[[.2,.16,''],[.2,.82,'right'],[.82,.82,'']].map(([x,y,mark],i)=>({...vertexOf(spec,i),x,y,mark,dx:0,dy:0,ax:0,ay:0}))})

const unit=(from,to)=>{const long=Math.hypot(to.x-from.x,to.y-from.y)||1;return {x:(to.x-from.x)/long,y:(to.y-from.y)/long}}
const middle=points=>({x:points.reduce((sum,p)=>sum+p.x,0)/points.length,y:points.reduce((sum,p)=>sum+p.y,0)/points.length})

/**
 * @typedef {{key:string,text:string,x:number,y:number,anchor:'start'|'middle'|'end',list:'vertices'|'edges'|'segments',index:number,fields:[string,string]|null}} Label
 * `fields` are where its own place is kept. The name of a point goes with the point, so it has none.
 */
/** Everything that is written on a figure, and where. @returns {Label[]} */
export function labelsOf(spec) {
  const corners=cornersOf(spec),center=middle(corners),count=corners.length,found=[]
  const add=(key,text,x,y,way,list,index,fields,own=[0,0])=>{
    if (!text) return
    const anchor=way>.4 ? 'start' : way<-.4 ? 'end' : 'middle',long=text.length*6.2
    const left=anchor==='start' ? pad : anchor==='end' ? long+pad : long/2+pad,right=anchor==='end' ? pad : anchor==='start' ? long+pad : long/2+pad
    // What is written stays inside the drawing, or it would be cut off on paper.
    found.push({key,text,anchor,list,index,fields,x:between(x+own[0],left,Math.max(left,spec.width-right)),y:between(y+own[1]+4,11,spec.height-3)})
  }
  corners.forEach((corner,i)=>{
    const own=vertexOf(spec,i),out=unit(center,corner)
    add('v'+i,own.label,corner.x+out.x*12,corner.y+out.y*12,0,'vertices',i,['dx','dy'],[own.dx,own.dy])
    if (own.angle) {
      const a=unit(corner,corners[(i+count-1)%count]),b=unit(corner,corners[(i+1)%count]),half=Math.acos(between(a.x*b.x+a.y*b.y,-1,1))/2
      const into=unit({x:0,y:0},half>1.55 ? {x:-out.x,y:-out.y} : {x:a.x+b.x,y:a.y+b.y}),far=between(10/Math.sin(Math.max(half,.05)),own.mark ? 29 : 17,48)
      add('a'+i,own.angle,corner.x+into.x*far,corner.y+into.y*far,0,'vertices',i,['ax','ay'],[own.ax,own.ay])
    }
    const side=edgeOf(spec,i),next=corners[(i+1)%count],mid=middle([corner,next]),way=unit(corner,next)
    let normal={x:way.y,y:-way.x}
    if ((mid.x-center.x)*normal.x+(mid.y-center.y)*normal.y<0) normal={x:-normal.x,y:-normal.y}
    add('e'+i,side.label,mid.x+normal.x*(Math.abs(normal.x)>.4 ? 7 : 11),mid.y+normal.y*11,normal.x,'edges',i,['dx','dy'],[side.dx,side.dy])
  })
  ;(spec.segments||[]).forEach((item,i)=>{
    const a=endAt(spec,item.from,corners),b=endAt(spec,item.to,corners),mid=middle([a,b]),way=unit(a,b),out=unit(a,b)
    add('s'+i,item.label,mid.x+Math.abs(way.y)*7,mid.y-Math.abs(way.x)*10,Math.abs(way.y),'segments',i,['dx','dy'],[item.dx||0,item.dy||0])
    add('n'+i,item.name,b.x+out.x*12,b.y+out.y*12,0,'segments',i,null)
  })
  return found
}

const near=value=>Number(value.toFixed(2))
/** The two short lines of a right angle between two directions. */
const square=(at,a,b,size=10)=>`M ${near(at.x+a.x*size)} ${near(at.y+a.y*size)} L ${near(at.x+(a.x+b.x)*size)} ${near(at.y+(a.y+b.y)*size)} L ${near(at.x+b.x*size)} ${near(at.y+b.y*size)}`
/** Draws a figure. @param {any} spec @param {(tag:string,attrs:any,text?:string)=>any} add */
export function drawShape(spec,add) {
  const corners=cornersOf(spec),count=corners.length,ink={stroke:'#000','stroke-width':1.4,fill:'none'},dash='6 4'
  if (corners.some((_,i)=>edgeOf(spec,i).dashed)) corners.forEach((a,i)=>{
    const b=corners[(i+1)%count]
    add('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,...ink,'stroke-linecap':'round',...(edgeOf(spec,i).dashed ? {'stroke-dasharray':dash,'data-dashed':i} : {})})
  })
  else if (spec.kind==='Rectangle' && !spec.vertices?.length) add('rect',{x:corners[0].x,y:corners[0].y,width:spec.width*.56,height:spec.height*.52,...ink})
  else add('polygon',{points:corners.map(({x,y})=>`${x},${y}`).join(' '),...ink})
  for (const item of spec.segments||[]) {
    const a=endAt(spec,item.from,corners),b=endAt(spec,item.to,corners)
    add('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,...ink,'stroke-width':1.2,'data-segment':'',...(item.dashed ? {'stroke-dasharray':dash} : {})})
    if (item.right && 'e' in item.to) {
      // On the side of the foot that has more room.
      const c=corners[item.to.e%count],d=corners[(item.to.e+1)%count]
      add('path',{d:square(b,unit(b,a),unit(b,item.to.t>.5 ? c : d),8),...ink,'stroke-width':1.1,'data-angle':'right'})
    }
  }
  corners.forEach((corner,i)=>{
    const {mark}=vertexOf(spec,i)
    if (!mark) return
    const before=corners[(i+count-1)%count],after=corners[(i+1)%count],a=unit(corner,before),b=unit(corner,after)
    const room=Math.min(Math.hypot(before.x-corner.x,before.y-corner.y),Math.hypot(after.x-corner.x,after.y-corner.y))*.45
    if (mark==='right') {add('path',{d:square(corner,a,b,Math.min(11,room)),...ink,'stroke-width':1.1,'data-angle':'right'});return}
    const r=near(Math.min(18,room)),sweep=a.x*b.y-a.y*b.x>0 ? 1 : 0
    add('path',{d:`M ${near(corner.x+a.x*r)} ${near(corner.y+a.y*r)} A ${r} ${r} 0 0 ${sweep} ${near(corner.x+b.x*r)} ${near(corner.y+b.y*r)}`,...ink,'stroke-width':1.1,'data-angle':'arc'})
  })
  for (const {key,text,x,y,anchor} of labelsOf(spec))
    add('text',{x:near(x),y:near(y),'text-anchor':anchor,'font-size':12,'font-family':'Arial','paint-order':'stroke',stroke:'#fff','stroke-width':3,'stroke-linejoin':'round','data-label':key},text)
}

const plain=value=>value && typeof value==='object' && !Array.isArray(value)
/** Reads what a figure has on it. Throws when it cannot be drawn. */
export function cleanShape({vertices=[],edges=[],segments=[]}) {
  const fail=()=>{throw new Error('This diagram has invalid labels or lines.')}
  for (const [name,list] of Object.entries({vertices,edges,segments})) if (!Array.isArray(list) || list.length>most[name] || !list.every(plain)) fail()
  const words=value=>value===undefined ? '' : typeof value==='string' && value.length<=40 ? value : fail()
  const number=(value,low,high)=>Number.isFinite(value) ? between(value,low,high) : fail()
  const shift=value=>value===undefined ? 0 : number(value,-1200,1200)
  const place=value=>value===undefined || value===null ? null : number(value,0,1)
  const whole=value=>Number.isInteger(value) && value>=0 && value<12 ? value : fail()
  /** @returns {End} */
  const end=value=>!plain(value) ? fail() : 'v' in value ? {v:whole(value.v)} : 'e' in value ? {e:whole(value.e),t:number(value.t,0,1)} : {x:number(value.x,0,1),y:number(value.y,0,1)}
  return {
    vertices:vertices.map(item=>({x:place(item.x),y:place(item.y),label:words(item.label),mark:angleMarks.includes(item.mark) ? item.mark : '',angle:words(item.angle),dx:shift(item.dx),dy:shift(item.dy),ax:shift(item.ax),ay:shift(item.ay)})),
    edges:edges.map(item=>({label:words(item.label),dashed:item.dashed===true,dx:shift(item.dx),dy:shift(item.dy)})),
    segments:segments.map(item=>({label:words(item.label),name:words(item.name),dashed:item.dashed!==false,right:item.right===true,dx:shift(item.dx),dy:shift(item.dy),from:end(item.from),to:end(item.to)})),
  }
}
