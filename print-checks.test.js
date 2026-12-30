import assert from 'node:assert/strict'
import test from 'node:test'
import {freshQuestion,freshSection} from './authoring.js'
import {pageOf,printChecks} from './print-checks.js'

const text=value=>({type:'doc',content:[{type:'paragraph',content:value?[{type:'text',text:value}]:[]}]})
const equation=latex=>({type:'equationInline',attrs:{latex}})
const question=(id,more={})=>({...freshQuestion(),id,content:text(id),marks:1,...more})
const make=(...questions)=>({sections:[{...freshSection(''),questions}],preface:[],numbering:'%1.'})
const page=(number,questions,more={})=>({page:number,start:0,questions,continues:[],splitRows:[],...more})
const snapshot=(pages,fits=[])=>({revision:1,currentPage:1,pageCount:pages.length,pages,fits})
const say=records=>records.map(({reference,page,message})=>[reference,page,message].join(' | '))

test('a finished test has nothing to check',()=>{
  assert.deepEqual(printChecks({assessment:make(question('A')),snapshot:snapshot([page(1,['A'])])}),[])
})
test('an empty test asks for a question',()=>{
  const [record,...rest]=printChecks({assessment:make()})
  assert.equal(record.kind,'empty')
  assert.equal(record.target,null)
  assert.deepEqual(rest,[])
})
test('problems follow the pages, then the order of the questions',()=>{
  const assessment=make(question('A',{marks:null}),question('B'),question('C',{content:text('')}))
  const records=printChecks({assessment,
    snapshot:snapshot([page(1,['A','B']),page(2,['B','C'],{continues:['B']})],[{page:2,questionId:'B',percent:72,occurrence:1}]),
    assets:[{type:'picture',questionId:'B',occurrence:0},{type:'hidden',questionId:null,occurrence:0}],
    edges:[{page:2,side:'right',questionId:'C'}]})
  assert.deepEqual(say(records),[
    'Title or instructions | 1 | A picture from another website is hidden.',
    'Question 1 | 1 | Has no marks yet.',
    'Question 2 | 1 | A picture could not be loaded.',
    'Question 2 | 2 | An equation is reduced to 72% to fit. Put it on its own line, or in a wider column.',
    'Question 2 | 2 | Continues on page 2.',
    'Question 3 | 2 | Nothing is written yet.',
    'Question 3 | 2 | Something reaches past the right margin.',
  ])
  assert.deepEqual(records.map(({severity})=>severity),['warning','warning','warning','warning','suggestion','warning','warning'])
  assert.deepEqual(records[3].target,{questionId:'B',field:'equation',occurrence:1})
})
test('a slightly smaller equation is only a suggestion',()=>{
  const [record]=printChecks({assessment:make(question('A')),snapshot:snapshot([page(1,['A'])],[{page:1,questionId:'A',percent:80,occurrence:0}])})
  assert.equal(record.severity,'suggestion')
  assert.equal(record.message,'An equation is reduced to 80% to fit.')
})
test('the same place is listed once, and separate places are kept',()=>{
  const content={type:'doc',content:[{type:'paragraph',content:[equation('\\frac{1}{}'),equation('x'),equation('\\frac{}{2}')]}]}
  const assessment=make(question('A',{content}))
  const records=printChecks({assessment})
  assert.deepEqual(records.map(({target})=>target.occurrence),[0,2])
  const twice={type:'picture',questionId:'A',occurrence:3}
  assert.deepEqual(say(printChecks({assessment:make(question('A')),assets:[twice,twice]})),['Question 1 |  | A picture could not be loaded.'])
  assert.deepEqual(say(printChecks({assessment:make(question('A')),assets:[twice,{...twice,occurrence:4}]})),['Question 1 |  | 2 pictures could not be loaded.'])
  const edge={page:1,side:'right',questionId:'A'}
  assert.equal(printChecks({assessment:make(question('A')),edges:[edge,edge,{...edge,side:'left'},{...edge,page:2}]}).length,3)
})
test('a split row is named once, instead of its whole question',()=>{
  const assessment=make(question('A',{marks:null,children:[question('A1',{children:[question('A1a')]}),question('A2')]}))
  const pages=[page(1,['A','A1','A1a','A2']),page(2,['A','A1','A1a'],{continues:['A','A1','A1a'],splitRows:['A1']})]
  assert.deepEqual(say(printChecks({assessment,snapshot:snapshot(pages)})),['Question 1 part a | 2 | Parts placed side by side continue on page 2.'])
  pages[1].splitRows=[]
  assert.deepEqual(say(printChecks({assessment,snapshot:snapshot(pages)})),['Question 1 | 2 | Continues on page 2.'])
})
test('the page of a question is the first one that shows it',()=>{
  const pages=snapshot([page(1,['A']),page(2,['A','B'])])
  assert.equal(pageOf(pages,'A'),1)
  assert.equal(pageOf(pages,'B'),2)
  assert.equal(pageOf(pages,'C'),null)
  assert.equal(pageOf(null,'A'),null)
})
