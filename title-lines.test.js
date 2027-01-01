import test from 'node:test'
import assert from 'node:assert/strict'
import {dropEmptyLines,titleBlocks,titleNode,writeTitleLine} from './title-lines.js'

const item=(key,value,rest={})=>({key,value,enabled:true,bold:false,linked:false,alignment:'auto',size:'',...rest})
const design=(...items)=>({layout:'Classic',studentDateSameRow:true,items})
const draw=settings=>({titleDesign:settings,titleFields:{},preface:titleBlocks(settings).map(({block})=>block)})
const text=(words,...marks)=>({type:'text',text:words,...(marks.length?{marks}:{})})
const bold={type:'bold'}
// What is on the page is always what the settings would draw again.
const agrees=data=>assert.deepEqual(titleBlocks(data.titleDesign).map(({block})=>block),data.preface)
const setting=(data,key)=>data.titleDesign.items.find(entry=>entry.key===key)

test('words written over a title line become its setting',()=>{
  const data=draw(design(item('student','Name: ____'),item('date','Date: ____'),item('assessmentTitle','Quiz',{bold:true}),item('teacher','Ms Lee')))
  writeTitleLine(data,{first:1,child:-1},[text('Unit 3 test',bold)])
  writeTitleLine(data,{first:0,child:1},[text('Date: May 4')])
  writeTitleLine(data,{first:2,child:-1},[text('Teacher: Mx Ray')])
  assert.equal(setting(data,'assessmentTitle').value,'Unit 3 test')
  assert.equal(data.titleFields.assessmentTitle,'Unit 3 test')
  assert.equal(setting(data,'date').value,'Date: May 4')
  assert.equal(setting(data,'teacher').value,'Mx Ray')
  agrees(data)
})
test('the words before a name can be replaced too',()=>{
  const data=draw(design(item('teacher','Ms Lee')))
  writeTitleLine(data,{first:0,child:-1},[text('Instructor: Lee')])
  assert.deepEqual([setting(data,'teacher').value,setting(data,'teacher').plain],['Instructor: Lee',true])
  agrees(data)
})
test('one look for a whole line is a setting, and other formatting is kept with the words',()=>{
  const data=draw(design(item('assessmentTitle','Unit test')))
  writeTitleLine(data,{first:0,child:-1},[text('Unit test',{type:'underline'},{type:'textStyle',attrs:{fontSize:'18pt'}})])
  assert.deepEqual([setting(data,'assessmentTitle').underline,setting(data,'assessmentTitle').size],[true,'18'])
  agrees(data)
  const mixed=[text('Unit '),text('3',{type:'italic'})]
  writeTitleLine(data,{first:0,child:-1},mixed)
  assert.deepEqual(data.preface[0].content,mixed)
  agrees(data)
  setting(data,'assessmentTitle').value='Another'
  assert.equal(titleNode(setting(data,'assessmentTitle'),'Classic').content[0].text,'Another')
})
test('a total keeps following the questions until its number is deleted',()=>{
  const data=draw(design(item('marks','',{linked:true})))
  const total=data.preface[0].content[1]
  writeTitleLine(data,{first:0,child:-1},[text('Out of '),total])
  assert.equal(data.titleDesign.totalPattern,'Out of {total}')
  agrees(data)
  writeTitleLine(data,{first:0,child:-1},[text('Out of 20')])
  assert.deepEqual([setting(data,'marks').linked,setting(data,'marks').value],[false,'Out of 20'])
  agrees(data)
})
test('a line can be emptied and written again, and goes when it is left empty',()=>{
  const data=draw(design(item('student','Name: ____'),item('assessmentTitle','Quiz'),item('subtitle','Chapter 1')))
  writeTitleLine(data,{first:1,child:-1},[])
  writeTitleLine(data,{first:1,child:-1},[text('T')])
  assert.equal(setting(data,'assessmentTitle').value,'T')
  assert.equal(setting(data,'subtitle').value,'Chapter 1')
  writeTitleLine(data,{first:1,child:-1},[])
  assert.equal(dropEmptyLines(data),true)
  assert.equal(setting(data,'assessmentTitle').enabled,false)
  agrees(data)
  assert.equal(dropEmptyLines(data),false)
})
test('a course code on the line of the title keeps its own setting',()=>{
  const data=draw({...design(item('courseCode','MCR3U'),item('assessmentTitle','Quiz')),courseWithTitle:true})
  writeTitleLine(data,{first:0,child:-1},[text('MCR3U  ·  Final')])
  assert.deepEqual([setting(data,'courseCode').value,setting(data,'assessmentTitle').value],['MCR3U','Final'])
  writeTitleLine(data,{first:0,child:-1},[text('Only a title')])
  assert.equal(setting(data,'courseCode').enabled,false)
  agrees(data)
})
test('moving a line to another side is remembered',()=>{
  const data=draw(design(item('assessmentTitle','Quiz')))
  writeTitleLine(data,{first:0,child:-1},[text('Quiz')],'left')
  assert.equal(setting(data,'assessmentTitle').alignment,'left')
  agrees(data)
})
test('lines from an older test are only what they say',()=>{
  const data={preface:[{type:'heading',attrs:{level:1,qePart:'title'},content:[text('Old')]}],titleFields:{assessmentTitle:'Old'}}
  writeTitleLine(data,{first:0,child:-1},[text('New')])
  assert.equal(data.titleFields.assessmentTitle,'New')
  assert.equal(data.preface[0].content[0].text,'New')
})
