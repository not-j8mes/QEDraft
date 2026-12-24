import assert from 'node:assert/strict'
import test from 'node:test'
import {assessment,markText} from './model.js'
import {cleanPage} from './storage.js'

function node(name,attrs={},children=[]) {
  return {type:{name},attrs,children}
}
function doc(children) {
  return {
    descendants(callback) {
      function visit(child) {
        callback(child)
        child.children.forEach(visit)
      }
      children.forEach(visit)
    },
  }
}
const question=(level,attrs={},children=[])=>node('question',{level,...attrs},children)
const mark=(value,scope='Add to total')=>node('assessmentMark',{value,scope})

test('question numbering follows document order through columns and supports skips and restarts',()=>{
  const questions=[
    question(1),
    node('columns',{},[question(2),question(2),question(3,{format:'(%I)'})]),
    node('paragraph'),
    question(1,{start:5}),
    question(2),
    question(1,{start:1,format:'Question %1'}),
  ]
  assert.deepEqual(assessment(doc(questions)),{
    labels:['1.','a)','b)','(I)','5.','a)','Question 1'],questionCount:3,total:0,
  })
  questions.unshift(question(1))
  assert.equal(assessment(doc(questions)).labels[1],'2.')
})
test('a question total supersedes its component marks, including nested subquestions',()=>{
  const result=assessment(doc([
    mark(.5),question(1,{},[mark(6,'Question total')]),
    question(2,{},[mark(2)]),question(2,{},[mark(1)]),question(3,{},[mark(3)]),
    question(1),question(2,{},[mark(1.5)]),question(3,{},[mark(2)]),
  ]))
  assert.equal(result.total,10)
})
test('mark formats and page settings retain their printable values',()=>{
  assert.deepEqual([0,1,2,3].map(format=>markText({value:2.5,format})),['[2.5 marks]','[2.5]','(2.5 marks)','/2.5'])
  const page=cleanPage({paper:'A4',orientation:'Landscape',left:41,right:78,tab:36,footer:'Mathematics',numbers:true})
  assert.equal(page.paper,'A4')
  assert.equal(page.orientation,'Landscape')
  assert.equal(page.left,41)
  assert.equal(page.right,78)
  assert.equal(page.footer,'Mathematics')
  assert.equal(page.numbers,true)
})
