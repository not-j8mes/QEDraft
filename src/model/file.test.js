import assert from 'node:assert/strict'
import test from 'node:test'
import {derive} from './derive.js'
import {clean,freshQuestion,freshTest,readFile,writeFile} from './file.js'
import {schema} from './schema.js'

const text=value=>({type:'paragraph',content:[{type:'text',text:value}]})
const part=(...content)=>({type:'parts',content})
const file=(...content)=>JSON.stringify({format:'qedraft',version:2,title:'Unit 3',doc:{type:'doc',content}})

test('a new test can be read by the editor and has one question',()=>{
  const fresh=freshTest()
  schema.nodeFromJSON(fresh.doc).check()
  assert.equal(derive(fresh.doc,fresh.style).count,1)
})
test('a test comes back from its file as it was',()=>{
  const first=readFile(file(text('Show your work.'),{...freshQuestion(text('Solve'),{type:'mathBlock',attrs:{latex:'x^2=4'}},
    {type:'answerSpace',attrs:{kind:'grid',height:200}},part(freshQuestion(text('a')))),attrs:{id:'one',marks:3}}))
  const kept=({title,page,style,doc})=>({title,page,style,doc})
  assert.deepEqual(kept(readFile(writeFile(first))),kept(first))
  assert.equal(first.doc.content[1].attrs.marks,3)
})
test('the same document works for the editor and for the numbers',()=>{
  const {doc}=readFile(file(freshQuestion(text('One'),part(freshQuestion(text('a')),freshQuestion(text('b'))))))
  const paths=source=>[...derive(source).questions.values()].map(({path})=>path)
  assert.deepEqual(paths(schema.nodeFromJSON(doc)),['1.','1. a)','1. b)'])
  assert.deepEqual(paths(doc),paths(schema.nodeFromJSON(doc)))
})
test('values out of range are put right, and two questions never share an id',()=>{
  const copy=()=>({...freshQuestion(text('x'),{type:'answerSpace',attrs:{kind:'sand',height:-4}}),attrs:{id:'same',marks:-2}})
  const {doc,style}=clean({doc:{type:'doc',content:[copy(),copy()]},style:{size:900,numbering:['no pattern']}})
  const [one,two]=doc.content
  assert.notEqual(one.attrs.id,two.attrs.id)
  assert.deepEqual([one.attrs.marks,{...one.content[1].attrs},style.size,style.numbering[0]],[0,{kind:'lines',height:16},36,'%1.'])
})
test('a file that could do harm or cannot be read is refused',()=>{
  const deep=level=>freshQuestion(text('x'),...(level?[part(deep(level-1))]:[]))
  assert.doesNotThrow(()=>readFile(file(deep(2))))
  assert.throws(()=>readFile(file(deep(3))),/too deep/)
  assert.throws(()=>readFile(file({type:'image',attrs:{src:'javascript:alert(1)'}})),/picture/)
  assert.throws(()=>readFile(file({type:'paragraph',content:[{type:'text',text:'x',marks:[{type:'textStyle',attrs:{color:'red;background:url(x)'}}]}]})),/formatting/)
  assert.throws(()=>readFile(file({type:'script'})))
  assert.throws(()=>readFile(file(part(freshQuestion()))),undefined,'parts need a question')
  assert.throws(()=>readFile('{'),/not a QEDraft file/)
  assert.throws(()=>readFile('{"format":"qedraft","version":1}'),/earlier version/)
})

test('graph curves, points and intersection settings round trip and old graphs keep their expression',()=>{
  const graph=attrs=>({type:'diagram',attrs:{kind:'Function graph',expression:'x^2',...attrs}})
  const old=readFile(file(freshQuestion(text('Graph'),graph({}))))
  const attrs=old.doc.content[0].content[1].attrs
  assert.equal(attrs.expression,'x^2')
  assert.deepEqual(attrs.curves,[])
  assert.deepEqual(attrs.points,[])
  assert.equal(attrs.intersections,false)
  const richer=readFile(file(freshQuestion(text('Graph'),graph({curves:[{expression:'x+1',label:'g(x)'}],points:[{x:1,y:2,label:'A'}],intersections:true}))))
  assert.deepEqual(readFile(writeFile(richer)).doc,richer.doc)
  for (const bad of [{curves:[null]},{curves:Array(6).fill({expression:'x',label:'g'})},{points:[{x:'bad',y:0,label:'A'}]},{points:[{x:0,y:0,label:'x'.repeat(41)}]}])
    assert.throws(()=>readFile(file(freshQuestion(text('Graph'),graph(bad)))),/invalid/)
})

test('labels and lines of a figure round trip, and older figures stay as they were',()=>{
  const figure=attrs=>({type:'diagram',attrs:{kind:'Triangle',...attrs}})
  const old=readFile(file(freshQuestion(text('T'),figure({})))).doc.content[0].content[1].attrs
  assert.deepEqual([old.vertices,old.edges,old.segments],[[],[],[]])
  const rich=readFile(file(freshQuestion(text('T'),figure({vertices:[{x:.2,y:.1,label:'A',mark:'right',angle:'90°'}],edges:[{label:'5 cm',dashed:true}],segments:[{from:{v:0},to:{e:1,t:.5},label:'h',right:true}]}))))
  assert.deepEqual(readFile(writeFile(rich)).doc,rich.doc)
  for (const bad of [{vertices:[null]},{vertices:'x'},{edges:[{label:4}]},{segments:[{from:{v:0}}]},{segments:[{from:{v:-1},to:{v:1}}]},{vertices:Array(13).fill({})},{edges:[{label:'x'.repeat(41)}]}])
    assert.throws(()=>readFile(file(freshQuestion(text('T'),figure(bad)))),/invalid/)
})
