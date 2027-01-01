import assert from 'node:assert/strict'
import test from 'node:test'
import {EditorState,NodeSelection,TextSelection} from '@tiptap/pm/state'
import {derive} from '../model/derive.js'
import {cleanDoc} from '../model/file.js'
import {deepest,schema} from '../model/schema.js'
import {addNext,addPart,addQuestion,canMove,canStep,current,duplicate,find,indent,insertBlock,move,outdent,plainMath,remove,setAttrs,setParts,step,wordsOf} from './structure.js'

const p=text=>({type:'paragraph',...(text?{content:[{type:'text',text}]}:{})})
const q=(id,...rest)=>({type:'question',attrs:{id,marks:rest.some(item=>item.type==='parts')?null:1},content:[p(id),...rest]})
const parts=(...content)=>({type:'parts',content})
/** As much of an editor as these functions use. */
function editorOf(content) {
  const editor=/** @type {any} */({state:EditorState.create({doc:schema.nodeFromJSON(cleanDoc({type:'doc',content}))})})
  editor.view={dispatch:tr=>{editor.state=editor.state.apply(tr)},focus() {}}
  return editor
}
/** The questions as lines, with the numbers they have now. */
const read=editor=>{
  const {questions}=derive(editor.state.doc),lines=[]
  editor.state.doc.descendants(node=>{if (node.type.name==='question') lines.push('  '.repeat(questions.get(node.attrs.id).level-1)+questions.get(node.attrs.id).label+' '+wordsOf(node))})
  return lines
}
const start=()=>editorOf([q('A'),q('B',parts(q('Ba'),q('Bb',parts(q('Bb1'))))),q('C')])
const cursorAt=(editor,id)=>{const {pos}=find(editor.state.doc,id);editor.state=editor.state.apply(editor.state.tr.setSelection(TextSelection.create(editor.state.doc,pos+2)))}

test('questions and parts are added after the one they belong to',()=>{
  const editor=start()
  cursorAt(editor,'A')
  addNext(editor)
  assert.deepEqual(read(editor),['1. A','2. ','3. B','  a) Ba','  b) Bb','    i) Bb1','4. C'])
  addPart(editor,'C')
  assert.deepEqual(read(editor).slice(-2),['4. C','  a) '])
  assert.equal(addPart(editor,'Bb1'),'',`there are ${deepest} levels and no more`)
  cursorAt(editor,'Ba')
  addNext(editor)
  assert.deepEqual(read(editor).slice(2,6),['3. B','  a) Ba','  b) ','  c) Bb'])
})
test('a question from the bank keeps what is in it and gets names of its own',()=>{
  const editor=start(),node=find(editor.state.doc,'B').node
  const id=addQuestion(editor,{after:'A',node})
  assert.notEqual(id,'B')
  assert.deepEqual(read(editor).slice(1,5),['2. B','  a) Ba','  b) Bb','    i) Bb1'])
  assert.equal(new Set(derive(editor.state.doc).questions.keys()).size,10)
})
test('moving keeps the levels and never puts a question into itself',()=>{
  const editor=start(),{doc}=editor.state
  assert.equal(Boolean(canMove(doc,'B',{target:'Ba',where:'after'})),false)
  assert.equal(Boolean(canMove(doc,'B',{target:'A',where:'inside'})),false,'its parts would be too deep')
  assert.equal(Boolean(canMove(doc,'Bb',{target:'A',where:'inside'})),true)
  move(editor,'C',{target:'A',where:'before'})
  assert.deepEqual(read(editor).slice(0,2),['1. C','2. A'])
  move(editor,'Bb1',{target:'A',where:'inside'})
  assert.deepEqual(read(editor),['1. C','2. A','  a) Bb1','3. B','  a) Ba','  b) Bb'])
  assert.equal(find(editor.state.doc,'Bb').node.childCount,1,'the empty group of parts is gone')
})
test('one step up or down, in and out',()=>{
  const editor=start()
  assert.equal(canStep(editor.state,'A',-1),false)
  step(editor,'C',-1)
  assert.deepEqual(read(editor).map(line=>line.trim().slice(3)),['A','C','B','Ba','Bb','Bb1'].map(name=>name))
  indent(editor,'C')
  assert.deepEqual(read(editor).slice(0,2),['1. A','  a) C'])
  outdent(editor,'C')
  assert.deepEqual(read(editor).slice(0,2),['1. A','2. C'])
  outdent(editor,'Ba')
  assert.ok(read(editor).some(line=>/^\d\. Ba/.test(line)))
})
test('a part cannot be lost by deleting, and the last question leaves a place to write',()=>{
  const editor=editorOf([q('A')])
  remove(editor,'A')
  editor.state.doc.check()
  assert.ok(editor.state.doc.childCount>=1)
})
test('a block goes where it is allowed to be',()=>{
  const editor=start()
  cursorAt(editor,'A')
  insertBlock(editor,{type:'answerSpace',attrs:{kind:'lines',height:96}})
  assert.deepEqual(find(editor.state.doc,'A').node.content.content.map(node=>node.type.name),['paragraph','answerSpace'])
  const at=find(editor.state.doc,'B').pos
  insertBlock(editor,{type:'pageBreak'},{at})
  assert.equal(editor.state.doc.child(1).type.name,'pageBreak')
})
test('a thousand changes in any order leave a test that can be read',()=>{
  // The same numbers every time, so a failure can be looked at again.
  let seed=7
  const random=most=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*most)}
  const editor=start(),ids=()=>[...derive(editor.state.doc).questions.keys()],any=()=>{const all=ids();return all[random(all.length)]||''}
  const changes=[()=>addQuestion(editor,{after:random(3)?any():''}),()=>addPart(editor,any()),()=>{const id=any(),to={target:any(),where:['before','after','inside'][random(3)]};if (canMove(editor.state.doc,id,to)) move(editor,id,to)},
    ()=>step(editor,any(),random(2)?1:-1),()=>indent(editor,any()),()=>outdent(editor,any()),()=>duplicate(editor,any()),()=>remove(editor,any()),()=>remove(editor,any()),()=>setAttrs(editor,any(),{marks:random(9)}),()=>setParts(editor,any(),{columns:1+random(4)}),
    ()=>{const place=find(editor.state.doc,any());if (place) {editor.state=editor.state.apply(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,place.pos)))}},()=>insertBlock(editor,{type:'pageBreak'}),()=>addNext(editor)]
  for (let count=0;count<1000;count++) {
    changes[random(changes.length)]()
    const {doc}=editor.state,facts=derive(doc)
    doc.check()
    let found=0
    doc.descendants(node=>{if (node.type.name==='question') found++})
    assert.equal(facts.questions.size,found,'every question has a name of its own')
    assert.ok([...facts.questions.values()].every(item=>item.level<=deepest))
    assert.ok(facts.questions.size<400)
  }
  current(editor.state)
})
test('equations are readable in a line of words',()=>{
  const cases={[String.raw`\frac{\sqrt{48}}{\sqrt{3}}+\frac{1}{\frac12+\frac13}`]:'√48/√3+1/(1/2+1/3)',[String.raw`\sin^2\theta+\cos^2\theta=1`]:'sin²θ+cos²θ=1',
    [String.raw`f(x)=\frac12\left(x-2\right)^2-3`]:'f(x)=1/2(x-2)²-3',[String.raw`x\leq 4`]:'x≤4',[String.raw`0^\circ<\theta`]:'0°<θ',[String.raw`\placeholder{}+1`]:'□+1'}
  for (const [latex,words] of Object.entries(cases)) assert.equal(plainMath(latex),words)
})
