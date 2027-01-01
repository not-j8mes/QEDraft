import test from 'node:test'
import assert from 'node:assert/strict'
import {describeHeight,lines,linesHeight,nextHeight,pressHeight,settleHeight,spaceOf,startingHeight,withSpace} from './answer-space.js'

test('a drag stops at whole lines, whole squares and eighths of an inch',()=>{
  assert.equal(settleHeight('Lined',107),96)
  assert.equal(settleHeight('Lined',109),120)
  assert.equal(settleHeight('Graph paper',150),144)
  assert.equal(settleHeight('Blank',100),96)
})
test('an exact drag keeps the pixel but not a size that cannot print',()=>{
  assert.equal(settleHeight('Blank',101.4,true),101)
  assert.equal(settleHeight('Blank',9000,true),768)
  assert.equal(settleHeight('Blank',10,true),16)
})
test('nearly closed is no space at all',()=>{
  assert.equal(settleHeight('Blank',7),0)
  assert.equal(settleHeight('Lined',-40),0)
  assert.equal(settleHeight('Coordinate plane',30),0)
})
test('every size a drag gives can print',()=>{
  for (const work of ['Lined','Blank','Graph paper','Coordinate plane'])
    for (let height=0;height<1000;height+=7) {
      const settled=settleHeight(work,height)
      const [least,most]=work==='Coordinate plane'?[65,650]:[16,768]
      assert(settled===0 || settled>=least && settled<=most,`${work} ${height} gives ${settled}`)
    }
  // The largest plane is not a whole number of steps, and it can still be reached.
  assert.equal(settleHeight('Coordinate plane',900),650)
})
test('the arrow keys go one step at a time and close the space at the end',()=>{
  assert.equal(nextHeight('Lined',96,1),120)
  assert.equal(nextHeight('Lined',100,1),120)
  assert.equal(nextHeight('Lined',100,-1),96)
  assert.equal(nextHeight('Blank',0,1),24)
  assert.equal(nextHeight('Blank',24,-1),0)
  assert.equal(nextHeight('Coordinate plane',650,1),650)
})
test('a size is described the way a teacher would say it',()=>{
  assert.equal(describeHeight('Lined',96),'4 lines · 1 in')
  assert.equal(describeHeight('Lined',47),'1 line · 0.49 in')
  assert.equal(describeHeight('Blank',144),'1.5 in')
  assert.equal(describeHeight('None',96),'No answer space')
  assert.equal(describeHeight('Blank',0),'No answer space')
})
test('typing a number of lines gives that many',()=>{
  for (const count of [1,2,7,32]) assert.equal(lines(linesHeight(count)),count)
})
test('one press is a line, two squares or a quarter of an inch, and stops where printing does',()=>{
  assert.equal(pressHeight('Lined',96,1),120)
  assert.equal(pressHeight('Lined',180,-1),168)
  assert.equal(pressHeight('Lined',24,-1),24)
  assert.equal(pressHeight('Lined',768,1),768)
  assert.equal(pressHeight('Graph paper',144,1),176)
  assert.equal(pressHeight('Graph paper',16,-1),16)
  assert.equal(pressHeight('Blank',144,-1),120)
  assert.equal(pressHeight('Answer line',28,1),40)
  assert.equal(pressHeight('Coordinate plane',650,1),650)
  assert.equal(pressHeight('Coordinate plane',65,-1),65)
})
test('another kind keeps the size, but one line and no space have a size of their own',()=>{
  assert.equal(startingHeight({work:'Blank',height:200},'Lined'),192)
  assert.equal(startingHeight({work:'Lined',height:240},'Graph paper'),240)
  assert.equal(startingHeight({work:'Blank',height:700},'Coordinate plane'),650)
  assert.equal(startingHeight({work:'Lined',height:240},'Answer line'),28)
  assert.equal(startingHeight({work:'Answer line',height:28},'Lined'),96)
  assert.equal(startingHeight({work:'None',height:0},'Graph paper'),144)
})
const words=text=>({type:'paragraph',content:[{type:'text',text}]})
const space=(kind,height)=>({type:'workingSpace',attrs:{kind,height}})
const ask=(work,height,...content)=>({work,height,content:{type:'doc',content}})
test('a space that ends the text is the space of the question, and one in the middle is not',()=>{
  assert.deepEqual(spaceOf(ask('Lined',96,words('Solve.'))),{work:'Lined',height:96,index:-1})
  assert.deepEqual(spaceOf(ask('None',96,words('Solve.'))),{work:'None',height:0,index:-1})
  assert.deepEqual(spaceOf(ask('None',96,words('Solve.'),space('Graph paper',160),{type:'paragraph'})),{work:'Graph paper',height:160,index:0})
  assert.deepEqual(spaceOf(ask('None',96,space('Lined',72),words('Then'),space('Blank',144))),{work:'Blank',height:144,index:1})
  assert.deepEqual(spaceOf(ask('None',96,space('Lined',72),words('Then explain.'))),{work:'None',height:0,index:-1})
  // With both, the one under the text comes last.
  assert.deepEqual(spaceOf(ask('Lined',96,words('Solve.'),space('Blank',144))),{work:'Lined',height:96,index:-1})
})
test('changing the space of a question leaves everything else in its text',()=>{
  const own=ask('Lined',96,words('Solve.'))
  assert.deepEqual(withSpace(own,{work:'None',height:96}),{work:'None',height:96})
  const placed=ask('None',96,space('Blank',50),words('Then'),space('Lined',72))
  assert.deepEqual(withSpace(placed,{work:'Graph paper',height:80}),{content:{type:'doc',content:[space('Blank',50),words('Then'),space('Graph paper',80)]}})
  const none=withSpace(placed,{work:'None',height:96})
  assert.deepEqual(none,{work:'None',height:96,content:{type:'doc',content:[space('Blank',50),words('Then')]}})
  assert.deepEqual(spaceOf({...placed,...none}),{work:'None',height:0,index:-1})
  // A plane cannot stand in the text, so it takes the place of that space.
  const plane=withSpace(placed,{work:'Coordinate plane',height:144})
  assert.deepEqual([plane.work,plane.height,plane.content.content.length],['Coordinate plane',144,2])
  assert.equal(placed.content.content.length,3,'the old text is left alone')
})
