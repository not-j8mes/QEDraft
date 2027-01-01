import assert from 'node:assert/strict'
import test from 'node:test'
import {findMatches} from './find.js'
import {schema} from './model/schema.js'

const doc=schema.nodeFromJSON({type:'doc',content:[{type:'question',content:[{type:'paragraph',content:[
  {type:'text',text:'Find the '},{type:'math',attrs:{latex:'x'}},{type:'text',text:' and The '},{type:'text',marks:[{type:'bold'}],text:'v'},{type:'text',text:'alue (a+b)'}]}]}]})
const words=query=>findMatches(doc,query).map(({from,to})=>doc.textBetween(from,to))
test('words are found whatever their capitals, across bold, and beside equations',()=>{
  assert.deepEqual(words('the'),['the','The'])
  assert.deepEqual(words('value'),['value'])
  assert.deepEqual(words(''),[])
})
test('signs are only signs',()=>{
  assert.deepEqual(words('(a+b)'),['(a+b)'])
  assert.deepEqual(words('.'),[])
})
