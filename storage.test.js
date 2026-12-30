import test from 'node:test'
import assert from 'node:assert/strict'
import * as store from './storage.js'
import {freshQuestion,freshSection} from './authoring.js'

const text=value=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:value}]}]})
function fakeStorage(initial={}) {
  const values=new Map(Object.entries(initial))
  return {limit:Infinity,getItem:key=>values.get(key)??null,setItem(key,value){
    if (value.length>this.limit) throw new Error('Full')
    values.set(key,String(value))
  },read:key=>JSON.parse(values.get(key)),remove:key=>values.delete(key),set:(key,value)=>values.set(key,value)}
}
let clock=1000
function testNamed(title,prompt=title) {
  const item=store.createDocument(title,text(prompt))
  const section=freshSection()
  section.questions.push(freshQuestion(text(prompt)))
  item.assessment={sections:[section],preface:[],font:'Arial',size:12,numbering:'%1.'}
  item.updated=clock++
  return item
}
const edit=(item,prompt)=>{item.assessment.sections[0].questions[0].content=text(prompt);item.updated=clock++}
const prompt=item=>item.assessment.sections[0].questions[0].content.content[0].content[0].text
const saved=storage=>storage.read(store.storageKey)

test('preferences move to their own key and fall back to the old place',()=>{
  const storage=fakeStorage()
  assert.deepEqual(store.loadPreferences({preferences:{theme:'dark'}},storage),{theme:'dark'})
  const mine=store.loadPreferences({preferences:{theme:'dark'}},storage)
  const other=store.loadPreferences({preferences:{theme:'dark'}},storage)
  store.savePreferences(mine,{showOutline:false},storage)
  store.savePreferences(other,{theme:'light'},storage)
  assert.deepEqual(storage.read(store.preferencesKey),{theme:'light',showOutline:false})
  assert.equal(storage.getItem(store.storageKey),null)
  store.savePreferences(mine,{showOutline:undefined},storage)
  assert.deepEqual(store.loadPreferences({},storage),{theme:'light'})
})
test('content is stored once, and tests without an assessment keep their document',()=>{
  const storage=fakeStorage()
  const library=store.loadLibrary(storage)
  const current=testNamed('Current','unique prompt')
  const legacy=store.createDocument('Legacy',text('legacy prompt'))
  library.documents.push(current,legacy)
  library.deleted=[testNamed('Gone','deleted prompt')]
  store.saveLibrary(library)
  const raw=storage.getItem(store.storageKey)
  for (const value of ['unique prompt','legacy prompt','deleted prompt']) assert.equal(raw.split(value).length,2,value)
  assert.deepEqual(current.doc,text('unique prompt'))
  assert.deepEqual(store.loadLibrary(storage).documents[1].doc,text('legacy prompt'))
})
test('one unreadable test does not block the others and is never dropped',()=>{
  const good=testNamed('Good')
  const twin={...testNamed('Twin'),id:good.id}
  const broken={id:'x',title:'Broken'}
  const storage=fakeStorage({[store.storageKey]:JSON.stringify({active:good.id,documents:[good,broken,twin],deleted:[null]})})
  const library=store.loadLibrary(storage)
  assert.equal(store.libraryRecovery(library).error,undefined)
  assert.deepEqual(library.documents.map(item=>item.title),['Good','Twin'])
  assert.notEqual(library.documents[0].id,library.documents[1].id)
  assert.deepEqual(library.damaged,[broken,null])
  store.saveLibrary(library)
  assert.deepEqual(saved(storage).damaged,[broken,null])
  assert.deepEqual(store.loadLibrary(storage).damaged,[broken,null])
})
test('a library that cannot be parsed is left alone',()=>{
  const storage=fakeStorage({[store.storageKey]:'{damaged'})
  const library=store.loadLibrary(storage)
  assert.throws(()=>store.saveLibrary(library))
  assert.equal(storage.getItem(store.storageKey),'{damaged')
})
// Two tabs that loaded the same saved tests.
function twoTabs(...titles) {
  const storage=fakeStorage()
  const first=store.loadLibrary(storage)
  first.documents.push(...titles.map(title=>testNamed(title)))
  store.saveLibrary(first)
  return {storage,a:store.loadLibrary(storage),b:store.loadLibrary(storage)}
}
const prompts=storage=>saved(storage).documents.map(prompt).sort()
test('tabs editing different tests both save',()=>{
  const {storage,a,b}=twoTabs('One','Two')
  edit(a.documents[0],'A');store.saveLibrary(a)
  edit(b.documents[1],'B')
  const two=b.documents[1]
  const result=store.saveLibrary(b)
  assert.deepEqual(prompts(storage),['A','B'])
  assert.deepEqual(result.copies,[])
  assert.equal(result.updated.length,1)
  assert(b.documents.includes(two),'the open test must stay the same object')
  store.syncLibrary(a)
  assert.deepEqual(a.documents.map(prompt),['A','B'])
})
test('tabs editing the same test keep both versions, and later edits still save',()=>{
  const {storage,a,b}=twoTabs('Quiz')
  b.active=b.documents[0].id
  const open=b.documents[0],original=open.id
  edit(a.documents[0],'A');store.saveLibrary(a)
  edit(open,'B')
  const result=store.saveLibrary(b)
  assert.deepEqual(result.copies,[open.id])
  assert.equal(b.active,open.id)
  assert.deepEqual(saved(storage).documents.map(item=>[item.title,prompt(item)]),[['Quiz','A'],['Quiz copy','B']])
  assert.equal(saved(storage).documents[0].id,original)
  edit(open,'B later');assert.deepEqual(store.saveLibrary(b).copies,[])
  edit(a.documents[0],'A later');assert.deepEqual(store.saveLibrary(a).copies,[])
  assert.deepEqual(prompts(storage),['A later','B later'])
})
test('an unedited test follows the other tab in place',()=>{
  const {a,b}=twoTabs('Quiz')
  const open=b.documents[0]
  edit(a.documents[0],'A');store.saveLibrary(a)
  assert.deepEqual(store.syncLibrary(b).updated,[open.id])
  assert.equal(b.documents[0],open)
  assert.equal(prompt(open),'A')
  assert.deepEqual(store.syncLibrary(b).updated,[])
})
test('a busy test is held, then updated once released',()=>{
  const {storage,a,b}=twoTabs('Quiz','Other')
  const open=b.documents[0]
  edit(a.documents[0],'A');store.saveLibrary(a)
  assert.deepEqual(store.syncLibrary(b,{hold:open.id}).updated,[])
  assert.equal(prompt(open),'Quiz')
  edit(b.documents[1],'B');store.saveLibrary(b,{hold:open.id})
  assert.deepEqual(prompts(storage),['A','B'],'holding must not write the older version back')
  assert.deepEqual(store.syncLibrary(b).updated,[open.id])
  assert.equal(prompt(open),'A')
})
test('editing a held test keeps both versions',()=>{
  const {storage,a,b}=twoTabs('Quiz')
  edit(a.documents[0],'A');store.saveLibrary(a)
  store.syncLibrary(b,{hold:b.documents[0].id})
  edit(b.documents[0],'B')
  assert.equal(store.saveLibrary(b,{hold:b.documents[0].id}).copies.length,1)
  assert.deepEqual(prompts(storage),['A','B'])
})
test('deleting never discards the other tab\'s edits',()=>{
  const remove=library=>{library.deleted=[...(library.deleted||[]),library.documents.shift()]}
  for (const editorFirst of [true,false]) {
    const {storage,a,b}=twoTabs('Quiz')
    const steps=[()=>{edit(a.documents[0],'A');store.saveLibrary(a)},()=>{remove(b);store.saveLibrary(b)}]
    for (const step of editorFirst?steps:steps.reverse()) step()
    assert.deepEqual(prompts(storage),['A'])
    assert.deepEqual(saved(storage).deleted,[])
  }
  const {storage,a,b}=twoTabs('Quiz')
  remove(a);store.saveLibrary(a)
  assert.equal(store.syncLibrary(b).removed.length,1)
  assert.deepEqual([b.documents.length,b.deleted.length,saved(storage).deleted.length],[0,1,1])
})
test('new tests, permanent removal and saved questions merge',()=>{
  const {storage,a,b}=twoTabs('One','Two')
  a.documents.push(testNamed('From A'));a.questionBank=[{id:'qa',title:'A',question:freshQuestion()}];store.saveLibrary(a)
  b.documents.push(testNamed('From B'));b.questionBank=[{id:'qb',title:'B',question:freshQuestion()}];b.documents.shift();store.saveLibrary(b)
  assert.deepEqual(prompts(storage),['From A','From B','Two'])
  assert.deepEqual(saved(storage).questionBank.map(item=>item.id),['qa','qb'])
  store.syncLibrary(a)
  a.questionBank=a.questionBank.filter(item=>item.id!=='qa');store.saveLibrary(a)
  store.syncLibrary(b)
  assert.deepEqual(b.questionBank.map(item=>item.id),['qb'])
})
test('a failed write loses nothing and can be retried',()=>{
  const {storage,a,b}=twoTabs('One','Two')
  edit(a.documents[0],'A');store.saveLibrary(a)
  edit(b.documents[1],'B')
  storage.limit=10
  assert.throws(()=>store.saveLibrary(b),/Full/)
  assert.deepEqual(prompts(storage),['A','Two'])
  storage.limit=Infinity
  store.saveLibrary(b)
  assert.deepEqual(prompts(storage),['A','B'])
})
test('a conflict found during a failed write is not duplicated on retry',()=>{
  const {storage,a,b}=twoTabs('Quiz')
  edit(a.documents[0],'A');store.saveLibrary(a)
  edit(b.documents[0],'B')
  storage.limit=10
  assert.throws(()=>store.saveLibrary(b),error=>error.merged.copies.length===1)
  storage.limit=Infinity
  assert.deepEqual(store.saveLibrary(b).copies,[])
  assert.deepEqual(saved(storage).documents.map(item=>item.title),['Quiz','Quiz copy'])
})
test('cleared storage does not erase the tests open here',()=>{
  const {storage,a}=twoTabs('Quiz')
  storage.remove(store.storageKey)
  assert.throws(()=>store.syncLibrary(a),/cleared/)
  assert.equal(a.documents.length,1)
  assert.throws(()=>store.saveLibrary(a),/cleared/)
  assert.equal(storage.getItem(store.storageKey),null)
  store.saveLibrary(a,{retry:true})
  assert.deepEqual(prompts(storage),['Quiz'])
})

test('malformed library lists leave their original bytes available for recovery',()=>{
  for (const key of ['questionBank','titleTemplates','damaged']) {
    const raw=JSON.stringify({documents:[testNamed('Good')],[key]:{}},null,2)
    const storage=fakeStorage({[store.storageKey]:raw})
    const library=store.loadLibrary(storage)
    assert.equal(store.libraryRecovery(library).raw,raw)
    assert.throws(()=>store.saveLibrary(library,{retry:true}),/Invalid saved test library/)
    assert.equal(storage.getItem(store.storageKey),raw)
  }
})

test('a sync quarantines malformed prompts, question trees and reuse entries intact',()=>{
  const {storage,a}=twoTabs('Good')
  const broken=testNamed('Broken'),repeated=testNamed('Repeated'),deep=testNamed('Deep')
  broken.assessment.sections[0].questions[0].content.content=[null]
  const question=repeated.assessment.sections[0].questions[0]
  question.children.push({...freshQuestion(),id:question.id})
  let part=deep.assessment.sections[0].questions[0]
  for (let level=2;level<=4;level++) {
    const child=freshQuestion()
    part.children.push(child)
    part=child
  }
  const bank={id:'bank',title:'Broken bank',question:{...freshQuestion(),scheme:{type:'doc',content:{}}}}
  const title={id:'title',title:'Broken title',content:[{type:4}]}
  const raw={...saved(storage),documents:[...saved(storage).documents,broken,repeated,deep],
    questionBank:[bank],titleTemplates:[title]}
  storage.set(store.storageKey,JSON.stringify(raw))
  store.syncLibrary(a)
  assert.deepEqual(a.documents.map(item=>item.title),['Good'])
  assert.deepEqual(a.damaged,JSON.parse(JSON.stringify([broken,repeated,deep,title,bank])))
  store.saveLibrary(a)
  assert.deepEqual(saved(storage).damaged,a.damaged)
})

test('same-millisecond edits conflict by revision and retries keep exactly two tests',()=>{
  const {storage,a,b}=twoTabs('Quiz')
  const [left]=a.documents,[right]=b.documents
  b.active=right.id
  const timestamp=left.updated
  edit(left,'Left');left.updated=timestamp;left.revision='left'
  store.saveLibrary(a)
  edit(right,'Right');right.updated=timestamp;right.revision='right'
  assert.deepEqual(store.saveLibrary(b).copies,[right.id])
  assert.equal(b.active,right.id)
  assert.deepEqual(store.saveLibrary(b).copies,[])
  assert.deepEqual(prompts(storage),['Left','Right'])
  assert.equal(JSON.parse(store.nativeFile(right)).revision,undefined)
})

test('a revision syncs even when a legacy timestamp stays the same',()=>{
  const {storage,a,b}=twoTabs('Quiz')
  const [left]=a.documents
  const timestamp=left.updated
  edit(left,'Changed');left.updated=timestamp;left.revision='changed'
  store.saveLibrary(a)
  assert.equal(prompt(saved(storage).documents[0]),'Changed')
  assert.deepEqual(store.syncLibrary(b).updated,[left.id])
  assert.equal(prompt(b.documents[0]),'Changed')
})

test('compact native backups retain rich prompts and fall back to a single content copy',async()=>{
  const {getSchema}=await import('@tiptap/core')
  const {default:StarterKit}=await import('@tiptap/starter-kit')
  const schema=getSchema([StarterKit])
  const content=Array.from({length:160},(_,index)=>({
    type:'text',text:'class ',marks:[{type:index%2?'italic':'bold'}],
  }))
  const item=testNamed('Class test')
  item.assessment.sections[0].questions=Array.from({length:160},()=>freshQuestion({type:'doc',content:[{type:'paragraph',content}]}))
  const backup=store.nativeFile(item)
  assert.equal(store.nativeTooLarge(backup),false)
  const imported=store.readNative(backup,schema)
  assert.deepEqual(imported.assessment.sections[0].questions.at(-1).content.content[0].content.at(-1),content.at(-1))
  const oversized=text('é'.repeat(6_000_000))
  item.doc=oversized
  const fallback=store.nativeFile(item)
  assert.equal(store.nativeTooLarge(fallback),false)
  assert.deepEqual(JSON.parse(fallback).doc.content,[{type:'paragraph'}])
  const legacy=store.nativeFile({...item,assessment:undefined})
  assert.equal(store.nativeTooLarge(legacy),true)
  assert.equal(JSON.parse(legacy).doc.content[0].content[0].text.length,6_000_000)
  assert.throws(()=>store.readNative(legacy,schema),/exceeds 12 MB/)
  assert.equal(store.nativeTooLarge('é'.repeat(6_000_000)),false)
})
