import test from 'node:test'
import assert from 'node:assert/strict'
import {printedTitle,unnamed} from './test-name.js'

const heading=(text,attrs={})=>({type:'heading',attrs,content:[{type:'text',text}]})
test('reads the printed title from a designed title block',()=>{
  const design=item=>({titleDesign:{items:[{key:'student',value:'Name:',enabled:true},{key:'assessmentTitle',...item}]},preface:[heading('Old')]})
  assert.equal(printedTitle(design({value:' Friday quiz ',enabled:true})),'Friday quiz')
  assert.equal(printedTitle(design({value:'Friday quiz',enabled:false})),'')
})
test('reads the printed title of older tests from their heading',()=>{
  assert.equal(printedTitle({preface:[{type:'paragraph'},heading('Unit 3')]}),'Unit 3')
  assert.equal(printedTitle({preface:[heading('Part A',{qePart:'instructions'})]}),'')
  assert.equal(printedTitle({titleFields:{assessmentTitle:'Unit 4'}}),'Unit 4')
})
test('does not guess when an older test has hand-typed title lines',()=>{
  const line=(text,attrs={})=>({type:'paragraph',attrs,content:[{type:'text',text}]})
  assert.equal(printedTitle({preface:[line('Unit Test'),line('Part 1')]}),null)
  assert.equal(printedTitle({preface:[line('Show your work.',{qePart:'instructions'})]}),'')
  assert.equal(printedTitle({preface:[]}),'')
})
test('knows which names were never chosen by the teacher',()=>{
  assert.equal(unnamed('Untitled test · Dec 26'),true)
  assert.equal(unnamed('Untitled assessment'),true)
  assert.equal(unnamed('Friday quiz'),false)
})
