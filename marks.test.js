import assert from 'node:assert/strict'
import test from 'node:test'
import {composeAssessment,freshQuestion,freshSection,normalizeAssessmentMarks,questionMarks} from './authoring.js'

const text=value=>({type:'text',text:value})
const mark=(value,scope,category='')=>({type:'assessmentMark',attrs:{value,scope,category,format:1}})
const doc=(...content)=>({type:'doc',content:[{type:'paragraph',content}]})
const dataFor=question=>({sections:[{...freshSection(),questions:[question]}],preface:[],numbering:'%1.'})

test('legacy allocations migrate once and preserve parent overrides and categories',()=>{
  const question=freshQuestion(doc(text('Stem'),mark(6,'Question total','Thinking')))
  question.children.push(freshQuestion(doc(text('Part'),mark(3,'Add to total','Application'))))
  const data=dataFor(question)
  normalizeAssessmentMarks(data)
  normalizeAssessmentMarks(data)
  assert.deepEqual(question.content,doc(text('Stem')))
  assert.deepEqual(question.children[0].content,doc(text('Part')))
  assert.equal(question.children[0].allocations.length,1)
  assert.equal(questionMarks(question).total,6)
  assert.equal(questionMarks(question).categories.Thinking,6)
  assert.equal(questionMarks(question.children[0]).categories.Application,3)
})

test('empty parent stays structural and display settings leave marks and source content intact',()=>{
  const question=freshQuestion()
  const child=freshQuestion(doc(text('Part')))
  child.marks=3
  question.children.push(child)
  const data=dataFor(question)
  data.markDisplay=[{enabled:false},{format:1,placement:'end'}]
  const print=composeAssessment(data)
  const stem=print.content[0]
  assert.equal(stem.attrs.grouped,true)
  assert.equal(stem.content.length,1)
  assert.equal(stem.content[0].type,'subquestionRow')
  assert.equal(stem.content[0].content[0].content[0].content[0].content.at(-1).attrs.format,1)
  assert.equal(questionMarks(question).total,3)
  assert.deepEqual(child.content,doc(text('Part')))
})
