import test from 'node:test'
import assert from 'node:assert/strict'
import {Schema} from '@tiptap/pm/model'
import {findMatches,replaceMatches,searchTest} from './find.js'

const schema=new Schema({nodes:{
  doc:{content:'block+'},paragraph:{group:'block',content:'inline*',attrs:{qePart:{default:null}}},
  text:{group:'inline'},equationInline:{group:'inline',inline:true,atom:true},
},marks:{bold:{}}})
const text=(value,marks)=>({type:'text',text:value,...(marks?{marks}:{})})
const paragraph=(content,attrs)=>({type:'paragraph',...(attrs?{attrs}:{}),content})
const doc=(...content)=>({type:'doc',content})
const question=(id,content,children=[])=>({id,content,children})
const words=node=>node.text||(node.content||[]).map(words).join('')
const sample=()=>({
  preface:[paragraph([text('Friday quiz')],{qePart:'title'}),paragraph([text('Show each triangle.')],{qePart:'instructions'})],
  sections:[{title:'',questions:[
    question('q1',doc(paragraph([text('Draw a triangle.')])),[question('q1a',doc(paragraph([text('Name the Triangle and the other triangle.')])))]),
    question('q2',doc(paragraph([text('Solve '),{type:'equationInline'},text(' for a tri'),text('angle',[{type:'bold'}])]))),
  ]}],
})

test('finds text across the whole test and names where each match is',()=>{
  const matches=searchTest(sample(),schema,'triangle')
  assert.deepEqual(matches.map(match=>match.label),
    ['Instructions','Question 1','Question 1 part a','Question 1 part a','Question 2'])
  assert.equal(matches[2].text,'Triangle')
  assert.equal(matches[4].text,'triangle')
})
test('treats the search as plain text and ignores an empty search',()=>{
  assert.equal(findMatches(schema.nodeFromJSON(doc(paragraph([text('a.b a+b axb')]))),'a.b').length,1)
  assert.equal(searchTest(sample(),schema,'').length,0)
})
test('replaces every match without touching the title, equations or other text',()=>{
  const assessment=sample()
  const changed=replaceMatches(assessment,searchTest(assessment,schema,'triangle'),'square')
  assert.deepEqual(changed.map(item=>item.id),['q1','q1a','q2'])
  assert.equal(words(assessment.preface[0]),'Friday quiz')
  assert.equal(words(assessment.preface[1]),'Show each square.')
  assert.equal(assessment.preface[1].attrs.qePart,'instructions')
  const [first,second]=assessment.sections[0].questions
  assert.equal(words(first.content),'Draw a square.')
  assert.equal(words(first.children[0].content),'Name the square and the other square.')
  assert.equal(words(second.content),'Solve  for a square')
  assert.equal(second.content.content[0].content[1].type,'equationInline')
})
test('replacing in the instructions updates the older copy of them too',()=>{
  const assessment={...sample(),titleFields:{assessmentTitle:'Friday quiz',instructions:'Show each triangle.'}}
  const [instructions]=searchTest(assessment,schema,'triangle')
  assert.deepEqual(replaceMatches(assessment,[instructions],'square'),[])
  assert.equal(words(assessment.preface[1]),'Show each square.')
  assert.deepEqual(assessment.titleFields,{assessmentTitle:'Friday quiz',instructions:'Show each square.'})
})
test('replaces one match and leaves the others',()=>{
  const assessment=sample()
  const matches=searchTest(assessment,schema,'triangle')
  replaceMatches(assessment,[matches[3]],'')
  assert.equal(words(assessment.sections[0].questions[0].children[0].content),'Name the Triangle and the other .')
  assert.equal(searchTest(assessment,schema,'triangle').length,4)
})
