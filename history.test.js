import test from 'node:test'
import assert from 'node:assert/strict'
import {createHistory} from './history.js'

function setup() {
  const view={content:'',selection:'q1',cursor:0}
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
  assert.deepEqual(restored.at(-1),{content:'hello',selection:'q1',cursor:2})
  history.step(document,'redo')
  assert.deepEqual(restored.at(-1),{content:'heXllo',selection:'q1',cursor:3})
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
  assert.deepEqual(restored.at(-1),{content:'a',selection:'q2',cursor:null})
})
