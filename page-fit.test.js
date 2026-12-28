import test from 'node:test'
import assert from 'node:assert/strict'
import {createFit,describeMove,pagesOf} from './page-fit.js'

// A page with `room` for this question. With `split`, a larger one continues on the next page. Otherwise it moves there.
function setup({room,original=96,grain=1,split=false}) {
  const drawn=[]
  let size=original
  const getSnapshot=()=>({pages:size<=room ? [{page:1,questions:['q']},{page:2,questions:['other']}]
    : [{page:1,questions:split?['q']:[]},{page:2,questions:['q','other']}]})
  return {drawn,fit:createFit({id:'q',original,grain,getSnapshot,draw:value=>{size=value;drawn.push(value)}})}
}
test('sizes that fit are drawn as asked',()=>{
  const {fit,drawn}=setup({room:300})
  assert.deepEqual(fit.draw(120),{drawn:120,away:''})
  assert.deepEqual(fit.draw(60),{drawn:60,away:''})
  assert.deepEqual(drawn,[120,60])
})
test('a size that would leave the page stops at the largest one that stays',()=>{
  const {fit}=setup({room:300})
  assert.deepEqual(fit.draw(500),{drawn:300,away:'moves to page 2'})
  assert.deepEqual(fit.draw(300),{drawn:300,away:''})
  assert.deepEqual(fit.draw(200),{drawn:200,away:''})
})
test('the limit is a whole number of lines',()=>{
  const {fit}=setup({room:300,grain:24})
  assert.equal(fit.draw(480).drawn,288)
})
test('the limit is looked for only once',()=>{
  const {fit,drawn}=setup({room:300})
  fit.draw(500)
  const looked=drawn.length
  for (const size of [510,540,600]) assert.equal(fit.draw(size).drawn,300)
  assert.equal(drawn.length,looked)
})
test('a question that can split says where it continues',()=>{
  const {fit}=setup({room:300,split:true})
  assert.equal(fit.draw(500).away,'continues on page 2')
})
test('a smaller size that would bring the question to an earlier page is held back too',()=>{
  let size=400
  const getSnapshot=()=>({pages:size<250 ? [{page:1,questions:['q']}] : [{page:1,questions:['other']},{page:2,questions:['q']}]})
  const fit=createFit({id:'q',original:400,getSnapshot,draw:value=>{size=value}})
  assert.deepEqual(fit.draw(100),{drawn:250,away:'moves to page 1'})
})
test('pages are read from the first one to the last one with the question on it',()=>{
  const pages=[{page:1,questions:['a']},{page:2,questions:['a','b']},{page:3,questions:['b']}]
  assert.deepEqual(pagesOf({pages},'a'),[1,2])
  assert.deepEqual(pagesOf({pages},'b'),[2,3])
  assert.equal(describeMove([1,2],[1,1]),'moves to page 1')
})
