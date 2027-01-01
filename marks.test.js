import assert from 'node:assert/strict'
import test from 'node:test'
import {explainMarks,marksConflict,marksHidden,noMarksAdvice,readMarks} from './mark-controls.js'
import {composeAssessment,coveredParts,freshQuestion,freshSection,markIssue,markSignature,normalizeAssessmentMarks,questionMarks,totals} from './authoring.js'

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
  assert.match(markIssue(third),/0 marks/)
  third.unmarked=true
  assert.equal(markIssue(third),'')
  question.marks=6
  assert.equal(totals(data).total,6)
  assert.equal(questionMarks(question).calculated,8)
  assert.match(markIssue(question),/6 marks, but its parts add up to 8/)
})

test('a total the teacher has settled covers the parts without marks',()=>{
  const parent=freshQuestion(doc(text('Stem'))),first=freshQuestion(doc(text('a'))),second=freshQuestion(doc(text('b')))
  parent.children.push(first,second)
  const issues=()=>{
    const covered=coveredParts(dataFor(parent))
    return [parent,first,second].map(question=>markIssue(question,covered.has(question)))
  }
  assert.deepEqual(issues(),['','Has no marks yet.','Has no marks yet.'])
  parent.marks=3
  assert.deepEqual(issues(),['','',''])
  first.marks=2
  assert.deepEqual(issues(),['Says 3 marks, but its parts add up to 2.','','Has no marks yet.'])
  parent.acceptedMarks=markSignature(parent)
  assert.deepEqual(issues(),['','',''])
  // Anything that changes the marks asks again.
  first.marks=4
  assert.match(issues()[0],/add up to 4/)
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

test('a diagram-first or grouped prompt receives one parent mark before its structure',()=>{
  for (const blocks of [[{type:'diagram',attrs:{height:120}}],[]]) {
    const question=freshQuestion({type:'doc',content:blocks})
    question.marks=3
    question.children.push(freshQuestion(doc(text('Part'))))
    const data=dataFor(question)
    data.markDisplay=[{enabled:true,format:1,placement:'end'}]
    const before=structuredClone(data)
    const out=composeAssessment(data),parent=out.content[0]
    assert.equal(parent.content[0].content.filter(node=>node.type==='assessmentMark').length,1)
    assert.equal(parent.content[1].type,blocks.length?'diagram':'subquestionRow')
    assert.deepEqual(composeAssessment(data),out)
    assert.deepEqual(data,before)
  }
})

test('marks accept blank and 0 to 9999, and nothing else',()=>{
  for (const [text,value] of /** @type {[string,number|null][]} */ ([['',null],['0',0],['0.125',.125],['9999',9999]])) assert.deepEqual(readMarks(text),{value})
  for (const text of ['-1','10000','abc','Infinity']) assert.match(readMarks(text).error||'',/0 to 9999/)
  assert.match(readMarks('',true).error||'',/0 to 9999/)
})
test('a total says where it comes from, and a score with No marks is a conflict',()=>{
  const parent=freshQuestion(doc(text('Stem'))),first=freshQuestion(doc(text('a'))),second=freshQuestion(doc(text('b')))
  parent.children.push(first,second)
  const say=(question,hidden=false)=>explainMarks(question,hidden).text
  assert.equal(say(parent),'The parts have no marks yet')
  first.marks=2
  assert.equal(say(parent),'2 + ? = 2 marks')
  second.marks=.1+.2
  assert.equal(say(parent),'2 + 0.3 = 2.3 marks')
  parent.marks=6
  assert.deepEqual(explainMarks(parent),{text:'You set 6. The parts add up to 2.3.',warning:true,differs:true,conflict:false})
  assert.equal(say(first),'')
  assert.equal(say(first,true),'Not printed')
  assert.equal(noMarksAdvice(parent),'Choose this in each part instead.')
  first.unmarked=true
  assert(marksConflict(first))
  assert.equal(questionMarks(first).total,2)
  first.marks=null
  assert.equal(say(first),'No marks')
  assert.equal(noMarksAdvice(first),'')
  first.allocations=[{value:3,category:'Thinking'},{value:1,category:''}]
  assert.match(say(first),/^This counts 4 marks/)
  first.unmarked=false
  assert.equal(say(first),'3 + 1 = 4 marks')
  assert.equal(noMarksAdvice(first),'To choose this, enter 0 in Marks first.')
  const data=dataFor(parent)
  data.markDisplay=[{enabled:true},{enabled:false}]
  assert.deepEqual([marksHidden(data,parent,1),marksHidden(data,first,2)],[false,true])
})
