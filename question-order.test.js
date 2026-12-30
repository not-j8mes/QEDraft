import assert from 'node:assert/strict'
import test from 'node:test'
import {cloneQuestion,freshQuestion,freshSection} from './authoring.js'
import {indexQuestions,moveInAssessment,numberIssues,pathAfter,shortLabel} from './question-order.js'
import {questionReferences} from './review.js'

const question=(id,...children)=>({...freshQuestion(),id,children})
const section=(title,...questions)=>({...freshSection(title),id:title||'main',questions})
const make=(...sections)=>({sections,preface:[],numbering:'%1.'})
const sample=()=>make(
  section('Part A',question('A1',question('A1a'),question('A1b',question('A1bi'))),question('A2',question('A2a',question('A2ai')))),
  {...section('Part B',question('B1'),question('B2')),restartNumbering:true})
const ids=items=>items.map(({id,children})=>children.length?[id,ids(children)]:id)
const order=data=>data.sections.map(({questions})=>ids(questions))
const paths=data=>Object.fromEntries(indexQuestions(data).rows.map(({id,path})=>[id,path]))

test('references keep the simple form until a section needs naming',()=>{
  const data=make(section('',question('one',question('a',question('i')))))
  assert.deepEqual(paths(data),{one:'Question 1',a:'Question 1 part a',i:'Question 1 part a part i'})
  assert.deepEqual(indexQuestions(data).rows.map(row=>row.heading),['Question 1','Question 1, part a','Question 1, part a, part i'])
  assert.equal(questionReferences(data).get(data.sections[0].questions[0].children[0]),'Question 1 part a')
  data.partNumbering=['(%a)']
  assert.equal(paths(data).a,'Question 1 part (a)')
  assert.deepEqual(['a)','1.','(i)','[2]','iv'].map(shortLabel),['a','1','(i)','[2]','iv'])
})
test('every ancestor and the section are named, and repeated names stay distinct',()=>{
  const data=sample()
  assert.equal(paths(data).A1bi,'Part A, Question 1 part b part i')
  assert.equal(paths(data).B1,'Part B, Question 1')
  data.sections[1].title='Part A'
  assert.equal(paths(data).B1,'Part A (section 2), Question 1')
  data.sections[1].questions[1].start=1
  const [first,second]=indexQuestions(data).rows.slice(-2)
  assert.equal(first.path,second.path)
  assert.deepEqual([first.description,second.description],
    ['Part A (section 2), Question 1, item 1 of 2','Part A (section 2), Question 1, item 2 of 2'])
})
test('the index points at the lists the test holds now',()=>{
  const data=sample()
  const row=indexQuestions(data).byId.get('A1bi')
  assert.equal(row.root.id,'A1')
  assert.equal(row.above.id,'A1b')
  assert.equal(row.items,data.sections[0].questions[0].children[1].children)
  assert.deepEqual([row.index,row.level],[0,3])
})
test('a move takes the family along and lands before, after or at the end',()=>{
  const data=sample()
  const family=data.sections[0].questions[0]
  assert.equal(pathAfter(data,{id:'A1',sectionId:'Part B',anchorId:'B1',side:'after'}),'Part B, Question 2')
  assert.equal(data.sections[0].questions[0],family)
  assert.equal(moveInAssessment(data,{id:'A1',sectionId:'Part B',anchorId:'B1',side:'after'}).changed,true)
  assert.deepEqual(order(data),[[['A2',[['A2a',['A2ai']]]]],['B1',['A1',['A1a',['A1b',['A1bi']]]],'B2']])
  assert.equal(data.sections[1].questions[1],family)
  moveInAssessment(data,{id:'B1',sectionId:'Part B'})
  moveInAssessment(data,{id:'A1b',parentId:'A1',anchorId:'A1a'})
  assert.deepEqual(order(data)[1],[['A1',[['A1b',['A1bi']],'A1a']],'B2','B1'])
  moveInAssessment(data,{id:'A1bi',sectionId:'Part A',anchorId:'A2',side:'before'})
  assert.deepEqual(order(data)[0],['A1bi',['A2',[['A2a',['A2ai']]]]])
})
test('moving a part recomputes sibling indices and repeated-label descriptions',()=>{
  const data=make(section('Shared',question('one',question('a'),question('b'))),section('Shared',question('two')))
  const [a,b]=data.sections[0].questions[0].children
  a.start=b.start=1
  const descriptions=()=>indexQuestions(data).rows.filter(row=>row.level===2).map(row=>[row.id,row.index,row.description])
  const label='Shared (section 1), Question 1 part a, item 1 of 1, '
  assert.deepEqual(descriptions(),[['a',0,label+'1 of 2'],['b',1,label+'2 of 2']])
  moveInAssessment(data,{id:'b',parentId:'one',anchorId:'a'})
  assert.deepEqual(descriptions(),[['b',0,label+'1 of 2'],['a',1,label+'2 of 2']])
})
test('staying in place is not a change',()=>{
  const data=sample(),before=structuredClone(data)
  for (const move of [
    {id:'B1',sectionId:'Part B',anchorId:'B2',side:'before'},
    {id:'B2',sectionId:'Part B',anchorId:'B1',side:'after'},
    {id:'B2',sectionId:'Part B'},
    {id:'A1bi',parentId:'A1b'},
  ]) assert.equal(moveInAssessment(data,/** @type {any} */ (move)).changed,false)
  assert.deepEqual(data,before)
})
test('a move that cannot be made is refused before anything is removed',()=>{
  const data=sample(),before=structuredClone(data)
  for (const [reason,move] of /** @type {[string,any][]} */ ([
    ['missing',{id:'gone',sectionId:'Part A'}],['missing',{id:'A1',sectionId:'gone'}],['missing',{id:'A1',parentId:'gone'}],
    ['missing',{id:'A1'}],
    ['self',{id:'A1',sectionId:'Part A',anchorId:'A1'}],
    ['cycle',{id:'A1',parentId:'A1'}],['cycle',{id:'A1',parentId:'A1bi'}],
    ['section',{id:'B1',sectionId:'Part B',parentId:'A1'}],
    ['anchor',{id:'B1',sectionId:'Part B',anchorId:'A1'}],
    ['depth',{id:'A1',parentId:'A2'}],['depth',{id:'B1',parentId:'A2ai'}],['depth',{id:'A1b',parentId:'A2a'}],
  ])) assert.equal(moveInAssessment(data,move).reason,reason,JSON.stringify(move))
  assert.deepEqual(data,before)
})
test('repeated numbers are reported within their own list only',()=>{
  const data=sample()
  assert.deepEqual(numberIssues(data),[])
  const copy=cloneQuestion({...data.sections[1].questions[1],start:2})
  data.sections[1].questions.push(copy)
  assert.deepEqual(numberIssues(data).map(({question,label,canContinue})=>[question,label,canContinue]),[[copy,'2.',true]])
  assert.equal(copy.start,2)
  copy.start=0
  assert.deepEqual(numberIssues(data),[])
  copy.format='2.'
  assert.deepEqual(numberIssues(data).map(item=>item.canContinue),[false])
})
test('continuing is offered only when it leaves no other repeat',()=>{
  const data=make(section('',question('x'),{...question('y'),start:1},{...question('z'),start:2}))
  assert.deepEqual(numberIssues(data).map(({question,canContinue})=>[question.id,canContinue]),[['y',false]])
  data.sections[0].questions[2].start=0
  assert.deepEqual(numberIssues(data).map(({question,canContinue})=>[question.id,canContinue]),[['y',true]])
  data.sections.push(section('Next',{...question('w'),start:1}))
  assert(numberIssues(data).some(({question})=>question.id==='w'),'sections that continue share one count')
})
