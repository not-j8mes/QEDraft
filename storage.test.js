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
