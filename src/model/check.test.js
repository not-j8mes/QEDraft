import assert from 'node:assert/strict'
import test from 'node:test'
import {check} from './check.js'
import {clean,toDoc} from './file.js'

const text=words=>({type:'text',text:words}),p=(...content)=>({type:'paragraph',...(content.length?{content}:{})})
const said=content=>check(toDoc(clean({title:'A',doc:{type:'doc',content}}))).map(item=>item.text)
test('the review says what is missing in the words of a teacher',()=>{
  assert.deepEqual(said([{type:'question',attrs:{marks:2},content:[p(text('Fine'))]}]),[])
  assert.deepEqual(said([
    {type:'question',content:[p(text('No marks'))]},
    {type:'question',attrs:{marks:1},content:[p()]},
    {type:'question',attrs:{marks:5},content:[p(text('Sum')),{type:'parts',content:[{type:'question',attrs:{marks:1},content:[p(text('a'))]},{type:'question',attrs:{marks:2},content:[p(text('b'))]}]}]},
    {type:'question',attrs:{marks:1},content:[p(text('Equation '),{type:'math',attrs:{latex:'x+\\placeholder{}'}})]},
    {type:'section',content:[]},
  ]),['Question 1 has no marks.','Question 2 is empty.','Question 3 has 5 marks, and its parts add up to 3.','Question 4 has an equation with an empty box.','A section has no name.'])
})
test('marks on the question cover its parts',()=>{
  assert.deepEqual(said([{type:'question',attrs:{marks:3},content:[p(text('All')),{type:'parts',content:[{type:'question',content:[p(text('a'))]}]}]}]),[])
})
