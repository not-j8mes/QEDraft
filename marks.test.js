import assert from 'node:assert/strict'
import test from 'node:test'
import {composeAssessment,freshQuestion,freshSection,markIssue,normalizeAssessmentMarks,questionMarks,totals} from './authoring.js'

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

test('manual totals are warned about and contribute once to the assessment',()=>{
  const question=freshQuestion()
  const first=freshQuestion(doc(text('First')))
  const second=freshQuestion(doc(text('Second')))
  const third=freshQuestion(doc(text('Third')))
  first.marks=5
  second.marks=3
  third.marks=0
  question.children.push(first,second,third)
  question.allocations.push({value:6,category: 'Thinking'})
  const data=dataFor(question)
  assert.equal(totals(data).total,8)
  assert.equal(markIssue(question),'')
  assert.match(markIssue(third),/Zero marks/)
  third.unmarked=true
  assert.equal(markIssue(third),'')
  question.marks=6
  assert.equal(totals(data).total,6)
  assert.equal(questionMarks(question).calculated,8)
  assert.match(markIssue(question),/6 differs from calculated total 8/)
})

test('legacy presentation does not override the assessment mark settings',()=>{
  const question=freshQuestion(doc(text('Prompt'),mark(3,'Add to total')))
  const data=dataFor(question)
  normalizeAssessmentMarks(data)
  assert.equal(question.markOverride,false)
  const first=composeAssessment(data).content[0].content[0].content[0]
  assert.equal(first.attrs.align,'Right margin')
  assert.equal(first.attrs.format,0)
})

test('end marks follow all prompt paragraphs and inline equations before diagrams, work, and parts',()=>{
  const question=freshQuestion({type:'doc',content:[
    {type:'paragraph',content:[text('First prompt')]},
    {type:'paragraph',content:[text('Next prompt '),{type:'equationInline',attrs:{latex:'x^2'}}]},
    {type:'diagram',attrs:{height:120}},
    {type:'paragraph',content:[text('Caption or later note')]},
  ]})
  question.marks=4
  question.work='Lines'
  const child=freshQuestion(doc(text('Part')))
  child.marks=2
  question.children.push(child)
  const data=dataFor(question)
  data.markDisplay=[{enabled:true,format:1,placement:'end'},{enabled:true,format:1,placement:'end'}]
  const out=composeAssessment(data).content[0]
  assert.deepEqual(out.content.slice(0,2).map(b=>b.type),['paragraph','paragraph'])
  assert.equal(out.content[1].content.at(-1).type,'assessmentMark')
  assert.equal(out.content[2].type,'diagram')
  assert.equal(out.content[3].content[0].text,'Caption or later note')
  assert.equal(out.content[4].type,'workingSpace')
  assert.equal(out.content[5].type,'subquestionRow')
  const childOut=out.content[5].content[0].content[0]
  assert.equal(childOut.type,'question')
  assert.equal(childOut.content[0].content.at(-1).type,'assessmentMark')
})
