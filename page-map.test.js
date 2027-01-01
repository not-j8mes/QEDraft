import test from 'node:test'
import assert from 'node:assert/strict'
import {Schema} from '@tiptap/pm/model'
import {blockAt,blocksOf,changeBlock,placeInPrompt,removeBlock} from './page-map.js'

const nodes={text:{group:'inline'},paragraph:{group:'block',content:'inline*',attrs:{qePart:{default:null},qeId:{default:null}}},
  assessmentMark:{group:'inline',inline:true,atom:true,attrs:{qeId:{default:null}}}}
// The page and the writing panel never share a schema, so the test does not either.
const page=new Schema({nodes:{doc:{content:'question+'},question:{content:'(block|question)+',attrs:{qeId:{default:null}}},...nodes}})
const writing=new Schema({nodes:{doc:{content:'block+'},...nodes}})
const words=(schema,text,...before)=>schema.node('paragraph',null,[...before,schema.text(text)])
const prompt=writing.node('doc',null,[words(writing,'Find x.'),words(writing,'Show your work.')])
const onPage=(...content)=>page.node('doc',null,[page.node('question',{qeId:'q'},content)])
const find=(doc,text)=>{
  let found
  doc.descendants((node,pos)=>{if (node.isText && node.text.includes(text)) found=pos+node.text.indexOf(text)})
  return found
}
const letters=(doc,at)=>doc.textBetween(at,at+4)

test('a letter on the page is the same letter in the prompt',()=>{
  const doc=onPage(words(page,'Find x.'),words(page,'Show your work.'))
  for (const text of ['Find','x.','Show','work']) {
    const at=placeInPrompt(doc,find(doc,text),'q',prompt)
    assert.equal(letters(prompt,at).slice(0,text.length),text)
  }
})
test('marks in the line do not move the cursor',()=>{
  const doc=onPage(words(page,'Find x.',page.node('assessmentMark')),words(page,'Show your work.'))
  assert.equal(letters(prompt,placeInPrompt(doc,find(doc,'Find'),'q',prompt)),'Find')
})
test('a line that only holds marks is skipped',()=>{
  const doc=onPage(words(page,'Find x.'),page.node('paragraph',{qePart:'mark'},[page.node('assessmentMark')]),words(page,'Show your work.'))
  assert.equal(letters(prompt,placeInPrompt(doc,find(doc,'work'),'q',prompt)),'work')
})
test('a place outside the prompt has no match',()=>{
  const doc=onPage(words(page,'Find x.'),words(page,'Show your work.'),words(page,'Answer space'))
  assert.equal(placeInPrompt(doc,find(doc,'Answer'),'q',prompt),null)
  assert.equal(placeInPrompt(doc,find(doc,'Find'),'another',prompt),null)
})
test('one picture of several is read and changed, and the old prompt is left alone',()=>{
  const image=width=>({type:'image',attrs:{src:'a',width}})
  const doc={type:'doc',content:[image(100),{type:'columns',content:[image(200)]}]}
  assert.equal(blockAt(doc,'image',1).width,200)
  assert.equal(blockAt(doc,'image',2),null)
  const next=changeBlock(doc,'image',1,{width:250})
  assert.deepEqual(blockAt(next,'image',1),{src:'a',width:250})
  assert.equal(blockAt(doc,'image',1).width,200)
  assert.equal(blockAt(next,'image',0).width,100)
})
test('one of several blocks is taken out, wherever it stands, and an empty place stays a place to write',()=>{
  const space=height=>({type:'workingSpace',attrs:{height}}),line={type:'paragraph',content:[{type:'text',text:'Solve.'}]}
  const doc={type:'doc',content:[line,{type:'columns',content:[{type:'column',content:[space(1)]},{type:'column',content:[line,space(2)]}]},space(3)]}
  const heights=value=>blocksOf(value,'workingSpace').map(node=>node.attrs.height)
  assert.deepEqual(heights(removeBlock(doc,'workingSpace',2)),[1,2])
  assert.deepEqual(heights(removeBlock(doc,'workingSpace',1)),[1,3])
  const first=removeBlock(doc,'workingSpace',0)
  assert.deepEqual(first.content[1].content[0].content,[{type:'paragraph'}])
  assert.deepEqual(heights(doc),[1,2,3])
  assert.deepEqual(removeBlock({type:'doc',content:[space(1)]},'workingSpace',0),{type:'doc',content:[{type:'paragraph'}]})
})
