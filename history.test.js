import test from 'node:test'
import assert from 'node:assert/strict'
import {createHistory,packTest,unpackTest} from './history.js'

function setup() {
  const view={content:'',pictures:[],selection:'q1',cursor:0}
  const restored=[]
  const document={}
  const history=createHistory(()=>({...view}),snapshot=>{restored.push(snapshot);Object.assign(view,snapshot)})
  history.open(document)
  const edit=changes=>{Object.assign(view,changes);history.record(document)}
  return {view,restored,document,history,edit}
}
test('undo restores where the cursor was before the edit',()=>{
  const {document,history,edit,restored}=setup()
  edit({content:'hello',cursor:5})
  history.cursor(document,'q1',2)
  edit({content:'heXllo',cursor:3})
  history.step(document,'undo')
  assert.deepEqual(restored.at(-1),{content:'hello',pictures:[],selection:'q1',cursor:2})
  history.step(document,'redo')
  assert.deepEqual(restored.at(-1),{content:'heXllo',pictures:[],selection:'q1',cursor:3})
})
test('a cursor from another question is never attached to this one',()=>{
  const {document,history,edit,restored}=setup()
  edit({content:'a',cursor:1})
  history.cursor(document,'q2',9)
  edit({content:'ab',cursor:2})
  history.step(document,'undo')
  assert.equal(restored.at(-1).cursor,1)
})
test('selecting another question drops the previous cursor',()=>{
  const {view,document,history,edit,restored}=setup()
  edit({content:'a',cursor:7})
  view.selection='q2'
  history.selection(document,'q2')
  edit({content:'ab',cursor:1})
  history.step(document,'undo')
  assert.deepEqual(restored.at(-1),{content:'a',pictures:[],selection:'q2',cursor:null})
})
test('a cursor in another text of the question is remembered with its place',()=>{
  const {document,history,edit,restored}=setup()
  edit({content:'a',cursor:1})
  history.cursor(document,'q1',4,'answer')
  edit({content:'ab',cursor:2})
  history.step(document,'undo')
  assert.deepEqual(restored.at(-1),{content:'a',pictures:[],selection:'q1',cursor:4,channel:'answer'})
  history.cursor(document,'q1',1)
  edit({content:'abc'})
  history.step(document,'undo')
  assert.equal('channel' in restored.at(-1),false)
})
const steps=(history,document)=>{
  let count=0
  while (history.step(document,'undo')) count++
  return count
}
test('undo keeps fifty steps in a test with a very large picture',()=>{
  const picture='data:image/png;base64,'+'A'.repeat(6_000_000)
  const value=text=>({title:'Test',assessment:{content:[{type:'text',text},{type:'image',attrs:{src:picture,alt:'Photo'}}]}})
  const {document,history,edit,view}=setup()
  edit(packTest(value('Start')))
  for (let step=1;step<=60;step++) edit(packTest(value('Step '+step)))
  assert(view.content.length<200)
  assert.equal(steps(history,document),50)
  assert.deepEqual(unpackTest(view),value('Step 10'))
})
test('changing only a picture is a step, and old pictures still have a limit',()=>{
  const {document,history,edit,view}=setup()
  const value=index=>({content:[{type:'image',attrs:{src:index+'A'.repeat(1_000_000)}}]})
  for (let step=1;step<=30;step++) edit(packTest(value(step)))
  const kept=steps(history,document)
  assert(kept>=10 && kept<=12,`${kept} steps`)
  assert.deepEqual(unpackTest(view),value(30-kept))
})
test('a packed test comes back exactly',()=>{
  const value={src:'one',list:[{src:null},{src:7},{src:''},{attrs:{src:'one',href:'src'}}],text:'src'}
  assert.deepEqual(unpackTest(packTest(value)),value)
})
test('typing marks is one step however long it takes, and putting them back leaves none',t=>{
  t.mock.timers.enable({apis:['Date']})
  const {document,history,view}=setup()
  const type=(content,group)=>{Object.assign(view,{content});history.record(document,group);t.mock.timers.tick(5000)}
  type('1','marks:q1:1')
  type('12','marks:q1:1')
  type('3','marks:q1:2')
  type('34','marks:q1:2')
  type('12','marks:q1:2')
  assert.equal(view.content,'12')
  assert.equal(steps(history,document),1)
  assert.equal(view.content,'')
})
