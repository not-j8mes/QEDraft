import assert from 'node:assert/strict'
import test from 'node:test'
import {drawGraphic,functionSampler,graphicDefaults,prepareGraphic} from './graphics.js'

test('function graphs sample only finite real values in range',async()=>{
  await prepareGraphic({kind:'Function graph'})
  const sqrt=functionSampler('\\sqrt{x}',-5,5)
  assert.deepEqual([-4,0,4,36].map(sqrt),[null,0,2,null])
  const reciprocal=functionSampler('1/x',-5,5)
  assert.deepEqual([-2,-1,0,1,2].map(reciprocal),[-.5,-1,null,1,.5])
})

test('a discontinuity starts a new SVG subpath',()=>{
  const original=globalThis.document
  globalThis.document={createElementNS(namespace,tag){
    return {tag,attrs:{},children:[],setAttribute(key,value){this.attrs[key]=value},appendChild(child){
      this.children.push(child)
      return child
    }}
  }}
  try {
    const graph=drawGraphic({...graphicDefaults,kind:'Function graph',expression:'1/x'})
    const path=graph.children.at(-1).attrs.d
    assert.equal(path.match(/M/g).length,2)
    assert.match(path,/^M[^M]+L[^M]+M.+L/)
  } finally {globalThis.document=original}
})
