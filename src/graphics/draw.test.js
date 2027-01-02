import assert from 'node:assert/strict'
import test from 'node:test'
import {drawGraphic,functionSampler,graphicDefaults,prepareGraphic} from './draw.js'

test('function graphs sample only finite real values in range',async()=>{
  await prepareGraphic({kind:'Function graph'})
  const sqrt=functionSampler('\\sqrt{x}',-5,5)
  assert.deepEqual([-4,0,4,36].map(sqrt),[null,0,2,null])
  const reciprocal=functionSampler('1/x',-5,5)
  assert.deepEqual([-2,-1,0,1,2].map(reciprocal),[-.5,-1,null,1,.5])
})

test('redrawing a function respects breaks, dimensions, bounds and expression changes',async()=>{
  await prepareGraphic({kind:'Function graph'})
  const original=globalThis.document
  globalThis.document={createElementNS(namespace,tag){
    return {tag,attrs:{},children:[],setAttribute(key,value){this.attrs[key]=value},appendChild(child){
      this.children.push(child)
      return child
    }}
  }}
  try {
    const curve=overrides=>drawGraphic({...graphicDefaults,kind:'Function graph',expression:'1/x',...overrides}).children.at(-1).attrs.d
    const path=curve({})
    assert.notEqual(curve({width:500}),path)
    assert.equal(curve({expression:'x'}).match(/M/g).length,1)
    assert.equal(curve({ymin:0}).match(/M/g).length,1)
    assert.equal(curve({xmin:1}).match(/M/g).length,1)
    assert.equal(curve({}),path)
    assert.equal(path.match(/M/g).length,2)
    assert.match(path,/^M[^M]+L[^M]+M.+L/)
    const rich=drawGraphic({...graphicDefaults,kind:'Function graph',expression:'x^2',curves:[{expression:'1',label:'g(x)'}],points:[{x:2,y:4,label:'A'}],intersections:true})
    const drawn=rich.children.filter(child=>'data-curve' in child.attrs)
    assert.equal(drawn.length,2)
    assert.equal(drawn[1].attrs['stroke-dasharray'],'8 4')
    assert.equal(rich.children.filter(child=>'data-point' in child.attrs).length,3)
  } finally {globalThis.document=original}
})

test('intersections find crossings and tangencies, exclude poles and coincident intervals',async()=>{
  const {graphIntersections}=await import('./draw.js')
  await prepareGraphic({kind:'Function graph'})
  const spec={...graphicDefaults,kind:'Function graph',expression:'x^2',curves:[{expression:'1',label:'g(x)'}]}
  const roots=graphIntersections(spec)
  assert.equal(roots.length,2)
  assert.ok(Math.abs(roots[0].x+1)<1e-6 && Math.abs(roots[1].x-1)<1e-6)
  const tangent=graphIntersections({...spec,expression:'(x-0.137)^2',curves:[{expression:'0',label:'Axis'}]})
  assert.equal(tangent.length,1)
  assert.ok(Math.abs(tangent[0].x-.137)<1e-5)
  assert.deepEqual(graphIntersections({...spec,expression:'1/(x-0.137)',curves:[{expression:'0',label:'Axis'}]}),[])
  assert.deepEqual(graphIntersections({...spec,expression:'x',curves:[{expression:'x',label:'Same'}]}),[])
  assert.deepEqual(graphIntersections({...spec,ymax:.5}),[])
})
