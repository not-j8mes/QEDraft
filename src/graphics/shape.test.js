import assert from 'node:assert/strict'
import test from 'node:test'
import {graphicDefaults} from './draw.js'
import {cornersOf,drawShape,endAt,heightFrom,heightOf,labelsOf,rightTriangle,snapEnd,usualCorners,withEdge,withVertex} from './shape.js'

const triangle={...graphicDefaults,kind:'Triangle',width:220,height:150}
const draw=spec=>{const found=[];drawShape(spec,(tag,attrs,text)=>found.push({tag,attrs,text}));return found}

test('a figure with nothing on it is drawn as it always was',()=>{
  const r=Math.min(220*.34,150*.34),points=[0,1,2].map(i=>{const angle=-Math.PI/2+i*Math.PI*2/3;return `${110+r*Math.cos(angle)},${75+r*Math.sin(angle)}`}).join(' ')
  assert.deepEqual(draw(triangle),[{tag:'polygon',attrs:{points,stroke:'#000','stroke-width':1.4,fill:'none'},text:undefined}])
  assert.equal(draw({...triangle,kind:'Rectangle'})[0].tag,'rect')
  assert.equal(draw({...triangle,kind:'Polygon',sides:7})[0].attrs.points.split(' ').length,7)
})
test('moving one corner leaves the others, and keeps its place when the size changes',()=>{
  const moved={...triangle,...withVertex(triangle,2,{x:.5,y:.9})}
  assert.deepEqual(cornersOf(moved).slice(0,2),usualCorners(triangle).slice(0,2))
  assert.deepEqual(cornersOf({...moved,width:440})[2],{x:220,y:135})
})
test('the height meets the side across from it at a right angle',()=>{
  const spec={...triangle,...withVertex(triangle,0,{x:.4,y:.1})},line=heightFrom(spec,0),a=endAt(spec,line.from),b=endAt(spec,line.to),[,c,d]=cornersOf(spec)
  assert.ok(Math.abs((b.x-a.x)*(d.x-c.x)+(b.y-a.y)*(d.y-c.y))<1e-6)
  assert.equal(line.right && line.dashed,true)
  const drawn=draw({...spec,segments:[line]})
  assert.equal(drawn.find(item=>'data-segment' in item.attrs).attrs['stroke-dasharray'],'6 4')
  assert.equal(drawn.filter(item=>item.attrs['data-angle']==='right').length,1)
  assert.deepEqual(heightOf({...triangle,...rightTriangle(triangle)}).from,{v:1},'not along a side')
})
test('the end of a line holds on to a corner or a side that is near',()=>{
  const [a,b]=cornersOf(triangle)
  assert.deepEqual(snapEnd(triangle,{x:a.x+3,y:a.y-2}),{v:0})
  const middle=snapEnd(triangle,{x:(a.x+b.x)/2+2,y:(a.y+b.y)/2})
  assert.ok('e' in middle && middle.e===0 && Math.abs(middle.t-.5)<.05)
  assert.deepEqual(Object.keys(snapEnd(triangle,{x:110,y:75})),['x','y'])
})
test('labels stand outside the figure and always inside the drawing',()=>{
  let spec=triangle
  for (const [i,label] of ['A','B','C'].entries()) spec={...spec,...withVertex(spec,i,{label,mark:'arc',angle:'60°'}),...withEdge(spec,i,{label:'a long label here'})}
  const found=labelsOf(spec)
  assert.equal(found.length,9)
  assert.ok(found.find(item=>item.key==='v0').y<cornersOf(spec)[0].y)
  for (const moved of [spec,{...spec,...withVertex(spec,0,{dx:900,dy:-900})}]) for (const {x,y,text,anchor} of labelsOf(moved)) {
    const long=text.length*6.2,left=anchor==='start' ? x : anchor==='end' ? x-long : x-long/2
    assert.ok(left>=0 && left+long<=220 && y>=10 && y<=150,text)
  }
  assert.equal(draw(spec).filter(item=>item.attrs['data-angle']==='arc').length,3)
  assert.equal(draw({...triangle,...rightTriangle(triangle)}).filter(item=>item.attrs['data-angle']==='right').length,1)
  assert.equal(draw({...triangle,...withEdge(triangle,1,{dashed:true})}).filter(item=>item.attrs['stroke-dasharray']).length,1)
})
