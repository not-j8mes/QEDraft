import test from 'node:test'
import assert from 'node:assert/strict'
import {describeHeight,nextHeight,settleHeight} from './answer-space.js'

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
