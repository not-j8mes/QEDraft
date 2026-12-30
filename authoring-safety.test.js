import test from 'node:test'
import assert from 'node:assert/strict'
import {freshQuestion,isPristineQuestion} from './authoring.js'
import {canPrint,emptyPrompt,testIssues} from './review.js'

const doc=(...content)=>({type:'doc',content})
const text=value=>({type:'paragraph',content:[{type:'text',text:value}]})
const changed=changes=>({...freshQuestion(),...changes})

test('a new question, and the same question after loading, holds nothing to lose',()=>{
  assert(isPristineQuestion(freshQuestion()))
  assert(isPristineQuestion(changed({start:0,format:'',unmarked:false,subquestionLayout:null,acceptedMarks:undefined,
    subquestionCell:{span:1,newRow:false}})))
  const attrs={textAlign:null,marginLeft:null,qePart:null,keepWithNext:false}
  assert(isPristineQuestion(changed({content:doc({type:'paragraph',attrs})})))
  const older=freshQuestion()
  delete older.allocations
  delete older.markOverride
  assert(isPristineQuestion(older))
})
test('checking a question neither changes it nor makes new IDs',()=>{
  const question=freshQuestion(),before=JSON.stringify(question)
  isPristineQuestion(question)
  assert.equal(JSON.stringify(question),before)
})
test('anything a teacher or a saved file added is kept',()=>{
  const kept={
    answer:doc(text('PRIVATE42')),scheme:doc(text('SCHEME42')),
    'spaces in the prompt':{content:doc(text(' '))},'two paragraphs':{content:doc({type:'paragraph'},{type:'paragraph'})},
    heading:{content:doc({type:'heading',attrs:{level:1}})},indent:{content:doc({type:'paragraph',attrs:{marginLeft:24}})},
    'an empty list':{content:doc({type:'bulletList',content:[{type:'listItem',content:[{type:'paragraph'}]}]})},
    marks:{marks:3},'zero marks':{marks:0},unmarked:{unmarked:true},category:{category:'Thinking'},
    allocation:{allocations:[{value:1,category:''}]},accepted:{acceptedMarks:'[3]'},
    work:{work:'Lined'},height:{height:120},columns:{columns:2},layout:{subquestionLayout:{preset:'two'}},
    width:{subquestionCell:{span:2,newRow:false}},'new row':{subquestionCell:{span:1,newRow:true}},
    start:{start:4},format:{format:'%a)'},'page break':{breakBefore:true},'may split':{keep:false},
    'marks style':{markOverride:true},'marks format':{markFormat:2},'marks place':{markPlacement:'end'},
    part:{children:[freshQuestion()]},'unknown detail':{difficulty:'hard'},
  }
  for (const [name,value] of Object.entries(kept)) {
    const question=changed(value.type==='doc'?{[name]:value}:value)
    assert.equal(isPristineQuestion(question),false,name)
  }
})
test('a protected blank still counts as missing its prompt',()=>{
  assert(emptyPrompt(changed({scheme:doc(text('SCHEME42'))})))
})

const assessment=(questions,preface=[])=>({preface,sections:[{id:'s',title:'',questions}],numbering:'%1.'})
const equation=latex=>({type:'paragraph',content:[{type:'equationInline',attrs:{latex}}]})
test('a test with no questions, or an unfinished equation above them, is reported',()=>{
  const [none]=testIssues(assessment([]))
  assert.equal(none.kind,'empty')
  assert.equal(none.question,undefined)
  const question=freshQuestion(doc(text('Solve')))
  question.marks=1
  assert.deepEqual(testIssues(assessment([question])),[])
  const [title]=testIssues(assessment([question],[equation('\\frac{1}{}')]))
  assert.deepEqual([title.kind,title.setup,title.question],['equation','title',undefined])
  const [instructions]=testIssues(assessment([question],[{...equation('x^{}'),attrs:{qePart:'instructions'}}]))
  assert.equal(instructions.setup,'instructions')
})
test('private answers never appear in the list of things to check',()=>{
  const question=freshQuestion(doc(text('Solve')))
  question.marks=1
  question.answer=doc(equation('\\frac{PRIVATE42}{}'))
  question.scheme=doc(equation('SCHEME42^{}'))
  assert.deepEqual(testIssues(assessment([question])),[])
})
test('a title alone does not print, but material from an older file does',()=>{
  const title={type:'paragraph',attrs:{qePart:'title'}}
  assert.equal(canPrint(assessment([],[title,{type:'columns',attrs:{titleRow:true},content:[title,title]}])),false)
  assert.equal(canPrint(assessment([],[text('An older worksheet')])),true)
  assert.equal(canPrint(assessment([freshQuestion()])),true)
})

test('layout alone leaves the student prompt empty',()=>{
  const layout=[
    {type:'pageBreak'},{type:'workingSpace'},
    {type:'paragraph',content:[{type:'tabCharacter'},{type:'hardBreak'}]},text('   '),
    {type:'codeBlock',content:[{type:'text',text:'  \n\t'}]},
  ]
  const questions=layout.map(block=>changed({content:doc(block),marks:2,answer:doc(text('Private'))}))
  const image=changed({content:doc({type:'image'})})
  const parent=changed({children:[changed({content:doc(text('Part'))})]})
  const issues=testIssues({sections:[{questions:[...questions,image,parent]}],preface:[],numbering:'%1.'})
  assert.deepEqual(issues.filter(item=>item.kind==='prompt').map(item=>item.question),questions)
})
