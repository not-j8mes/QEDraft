import assert from 'node:assert/strict'
import test from 'node:test'
import {derive,label,marksText} from './derive.js'

const words={type:'paragraph'}
const question=(id,{parts=[],...attrs}={})=>({type:'question',attrs:{id,...attrs},content:[words,...(parts.length?[{type:'parts',content:parts}]:[])]})
const doc=(...content)=>({type:'doc',content})
const facts=(result,key)=>[...result.questions.values()].map(item=>item[key])

test('numbers, letters and numerals follow a pattern',()=>{
  assert.deepEqual([label(3,'%1.'),label(28,'%a)'),label(2,'%A.'),label(14,'%i)'),label(9,'(%I)')],['3.','ab)','B.','xiv)','(IX)'])
})
test('marks are printed in words or as a number',()=>{
  assert.deepEqual([marksText(1),marksText(2.5),marksText(4,'/#')],['[1 mark]','[2.5 marks]','/4'])
})
test('questions and parts are numbered in the order they are in',()=>{
  const result=derive(doc(question('a'),question('b',{parts:[question('c'),question('d',{parts:[question('e')]})]}),question('f')))
  assert.deepEqual(facts(result,'path'),['1.','2.','2. a)','2. b)','2. b) i)','3.'])
  assert.deepEqual(result.questions.get('b').children,['c','d'])
  assert.deepEqual([result.count,result.questions.get('e').parent,result.questions.get('e').level],[3,'d',3])
})
test('a section can start the numbers again, and a question can start at any number',()=>{
  const section=(id,restart)=>({type:'section',attrs:{id,restart}})
  const result=derive(doc(section('A'),question('a',{marks:2}),section('B',true),question('b',{marks:3}),question('c',{start:7}),question('d')))
  assert.deepEqual(facts(result,'label'),['1.','1.','7.','8.'])
  assert.deepEqual(result.sections.map(({id,marks,questions})=>[id,marks,questions.length]),[['A',2,1],['B',3,3]])
})
test('the marks of the parts add up, unless the question has marks of its own',()=>{
  const result=derive(doc(question('a',{parts:[question('b',{marks:1.1}),question('c',{marks:2.2}),question('d')]}),
    question('e',{marks:5,parts:[question('f',{marks:2})]}),question('g')))
  const read=id=>{const {marks,assigned,differs}=result.questions.get(id);return [marks,assigned,differs]}
  assert.deepEqual(read('a'),[3.3,true,false])
  assert.deepEqual(read('e'),[5,true,true])
  assert.deepEqual(read('g'),[0,false,false])
  assert.equal(result.total,8.3)
})
test('a question worth nothing is not the same as one without marks',()=>{
  const result=derive(doc(question('a',{marks:0}),question('b',{marks:null})))
  assert.deepEqual(facts(result,'assigned'),[true,false])
})
