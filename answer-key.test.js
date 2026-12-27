import assert from 'node:assert/strict'
import test from 'node:test'
import {answerDoc,buildAnswerKey,canWriteAnswer,hasAnswer} from './answer-key.js'
import {cloneQuestion,composeAssessment,freshQuestion,freshSection} from './authoring.js'
import {moveInAssessment} from './question-order.js'

const doc=(...content)=>({type:'doc',content})
const paragraph=(...content)=>({type:'paragraph',content})
const text=value=>({type:'text',text:value})
const equation=latex=>({type:'equationInline',attrs:{latex}})
const question=(id,marks,answer,...children)=>({...freshQuestion(doc(paragraph(text(id)))),id,marks,children,...(answer?{answer}:{})})
const make=()=>({preface:[],numbering:'%1.',sections:[
  {...freshSection('Part A'),questions:[
    question('one',null,null,question('a',2,doc(paragraph(text('PRIVATE42'),equation('\\frac{1}{2}')))),question('b',3)),
    question('two',4,doc(paragraph(equation('x^2'))),question('two a',4))]},
  {...freshSection('Part B'),restartNumbering:true,questions:[question('three',null,doc(paragraph(equation('\\frac{1}{}')))),
    {...question('four',null),unmarked:true}]}]})
const summary=data=>buildAnswerKey(data).rows.map(({reference,marks,state})=>[reference,marks,state])

test('every place to answer has a row, and scores are never added twice',()=>{
  const data=make()
  assert.deepEqual(summary(data),[
    ['Part A, Question 1 part a',2,'answered'],['Part A, Question 1 part b',3,'missing'],
    ['Part A, Question 2',4,'answered'],['Part A, Question 2 part a',4,'missing'],
    ['Part B, Question 1',0,'unfinished'],['Part B, Question 2',0,'missing'],
  ])
  const key=buildAnswerKey(data)
  assert.equal(key.total,9)
  assert.equal(key.answered,2)
  assert.deepEqual(key.rows.map(row=>[row.marked,row.unmarked]),[[true,false],[true,false],[true,false],[true,false],[false,false],[false,true]])
  assert.equal(key.rows[0].answer,data.sections[0].questions[0].children[0].answer)
})
test('answers stay with their question, not its number',()=>{
  const data=make()
  moveInAssessment(data,{id:'a',sectionId:'x'})
  moveInAssessment(data,{id:'one',sectionId:data.sections[1].id})
  const moved=buildAnswerKey(data).rows.find(row=>row.id==='a')
  assert.equal(moved.reference,'Part B, Question 3 part a')
  assert.match(JSON.stringify(moved.answer),/PRIVATE42/)
  const copy=cloneQuestion(data.sections[1].questions.at(-1))
  data.sections[1].questions.push(copy)
  copy.children[0].answer.content[0].content[0].text='CHANGED'
  const answers=buildAnswerKey(data).rows.filter(row=>row.state==='answered').map(row=>JSON.stringify(row.answer))
  assert.equal(answers.filter(answer=>answer.includes('PRIVATE42')).length,1)
  assert.equal(answers.filter(answer=>answer.includes('CHANGED')).length,1)
  assert.equal(new Set(buildAnswerKey(data).rows.map(row=>row.reference)).size,buildAnswerKey(data).rows.length)
})
test('building the list changes nothing and stays out of the student test',()=>{
  const data=make(),before=structuredClone(data)
  buildAnswerKey(data)
  assert.deepEqual(data,before)
  assert.doesNotMatch(JSON.stringify(composeAssessment(data)),/PRIVATE42/)
})
test('only plain writing and equations can be edited',()=>{
  assert(canWriteAnswer(answerDoc({})))
  assert(canWriteAnswer(doc(paragraph(text('x'),{type:'hardBreak'},equation('y')),{type:'equationBlock',attrs:{latex:'z'}})))
  for (const node of [{type:'image',attrs:{src:'x'}},{type:'bulletList',content:[{type:'listItem',content:[paragraph(text('x'))]}]},{type:'heading',content:[text('x')]}]) {
    assert.equal(canWriteAnswer(doc(paragraph(),node)),false,node.type)
    assert.equal(hasAnswer({answer:doc(node)}),true,node.type)
  }
  for (const answer of [undefined,doc(paragraph()),doc(paragraph(text('  '))),doc(paragraph(equation('')))]) assert.equal(hasAnswer({answer}),false)
})
