import test from 'node:test'
import assert from 'node:assert/strict'
import {addPage,describePages,movePage,pageUnits,removePage} from './page-order.js'

const question=(id,marks=2,children=[],rest={})=>({id,content:{type:'doc',content:[{type:'paragraph'}]},children,marks,...rest})
const build=()=>({numbering:'%1.',partNumbering:[],sections:[
  {id:'A',title:'',questions:[question('1'),question('2',null,[question('2a',1),question('2b',3)]),question('3')]},
  {id:'B',title:'Part B',questions:[question('4'),question('5')]}]})
// 2 goes on over page 2, and 4 is alone on page 3.
const pages=[{page:1,questions:['1','2','2a'],continues:[]},{page:2,questions:['2','2b','3'],continues:['2']},
  {page:3,questions:['4'],continues:[]},{page:4,questions:['5'],continues:[]}]
const order=data=>data.sections.map(section=>section.questions.map(({id})=>id).join(''))
const starts=data=>data.sections.flatMap(({questions})=>questions).filter(({breakBefore})=>breakBefore).map(({id})=>id)

test('a page lists its questions, and the marks of what begins on it',()=>{
  const list=describePages(build(),pages)
  assert.deepEqual(list.map(({marks})=>marks),[3,5,2,2])
  assert.deepEqual(list.map(({label})=>label),['Questions 1 and 2','Questions 2 (continued) and 3','Question 4','Question 5'])
})
test('marks given to a whole question count once, where it begins',()=>{
  const data=build()
  data.sections[0].questions[1].marks=10
  assert.deepEqual(describePages(data,pages).map(({marks})=>marks),[12,2,2,2])
})
test('pages that share a question belong together',()=>{
  assert.deepEqual(pageUnits(build(),pages).map(unit=>[unit.pages.join(''),unit.roots.map(({question})=>question.id).join('')]),[['12','123'],['3','4'],['4','5']])
})
test('moving a page keeps where every other page starts',()=>{
  const data=build()
  assert.equal(movePage(data,pages,4,3),true)
  assert.deepEqual([order(data),starts(data)],[['123','54'],['5','4']])
})
test('a page that moves into another section joins it, and the first page has no break before it',()=>{
  const data=build()
  movePage(data,pages,3,1)
  assert.deepEqual([order(data),starts(data)],[['4123','5'],['1','5']])
})
test('moving a page to where it is changes nothing',()=>{
  const data=build(),before=JSON.stringify(data)
  assert.equal(movePage(data,pages,3,4),false)
  assert.equal(movePage(data,pages,2,1),false)
  assert.equal(JSON.stringify(data),before)
})
test('a new page comes after this one and holds one empty question',()=>{
  const data=build(),added=addPage(data,pages,1)
  assert.equal(data.sections[0].questions[3],added)
  assert.equal(added.breakBefore,true)
  assert.equal(data.sections[1].questions[0].breakBefore,true)
  const empty={numbering:'%1.',partNumbering:[],sections:[{id:'A',title:'',questions:[]}]}
  assert.equal(addPage(empty,[{page:1,questions:[],continues:[]}],1).breakBefore,false)
})
test('a page is removed with its questions, and the rest stay on their pages',()=>{
  const data=build()
  assert.deepEqual(removePage(data,pages,1).map(({id})=>id),['1','2','3'])
  assert.deepEqual([order(data),starts(data)],[['','45'],['5']])
})
