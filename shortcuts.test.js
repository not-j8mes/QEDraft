import test from 'node:test'
import assert from 'node:assert/strict'
import {ariaKeys,createShortcuts,keyText,matchesKeys} from './shortcuts.js'

const press=(key,modifiers={})=>({key,keyCode:key.length===1?key.toUpperCase().charCodeAt(0):0,ctrlKey:false,metaKey:false,altKey:false,shiftKey:false,...modifiers})

test('names keys the way each computer does',()=>{
  assert.equal(keyText('Mod-Alt-e',true),'⌘⌥E')
  assert.equal(keyText('Mod-Alt-e',false),'Ctrl+Alt+E')
  assert.equal(keyText('Mod-Enter',true),'⌘ Enter')
  assert.equal(keyText('Alt-Shift-ArrowUp',false),'Alt+Shift+↑')
  assert.equal(ariaKeys('Mod-Shift-z',true),'Meta+Shift+Z')
  assert.equal(ariaKeys('Mod-Shift-z',false),'Control+Shift+Z')
})
test('uses Command on a Mac and Control elsewhere, with no other keys held',()=>{
  assert.equal(matchesKeys(press('f',{metaKey:true}),'Mod-f',true),true)
  assert.equal(matchesKeys(press('f',{ctrlKey:true}),'Mod-f',true),false)
  assert.equal(matchesKeys(press('f',{ctrlKey:true}),'Mod-f',false),true)
  assert.equal(matchesKeys(press('F',{ctrlKey:true,shiftKey:true}),'Mod-f',false),false)
  assert.equal(matchesKeys(press('f',{ctrlKey:true,altKey:true}),'Mod-f',false),false)
  // Browser zoom is never taken.
  for (const key of ['+','-','0','=']) assert.equal(createShortcuts({},{mac:true}).match(press(key,{metaKey:true}),['test','prompt']),null)
})
test('finds the letter under a symbol typed with Option',()=>{
  assert.equal(matchesKeys({...press('œ',{metaKey:true,altKey:true}),keyCode:81},'Mod-Alt-q',true),true)
  assert.equal(matchesKeys({...press('q',{ctrlKey:true,altKey:true}),keyCode:81},'Mod-Alt-q',false),true)
})
test('leaves AltGr characters and composed text alone',()=>{
  const altGraph={ctrlKey:true,altKey:true,getModifierState:name=>name==='AltGraph'}
  assert.equal(matchesKeys({...press('q'),...altGraph},'Mod-Alt-q',false),false)
  // Windows can report AltGr as Control and Alt, and then the key is the character it typed.
  assert.equal(matchesKeys({...press('@',{ctrlKey:true,altKey:true}),keyCode:81},'Mod-Alt-q',false),false)
  assert.equal(matchesKeys({...press('s',{metaKey:true}),isComposing:true},'Mod-s',true),false)
  assert.equal(matchesKeys({...press('s',{metaKey:true}),keyCode:229},'Mod-s',true),false)
})
test('matches only the scopes that apply, and never a key another control handles',()=>{
  const keys=createShortcuts({},{mac:false})
  const up=press('ArrowUp',{altKey:true,shiftKey:true})
  assert.equal(keys.match(up,['outline']).id,'moveUp')
  assert.equal(keys.match(up,['test','prompt']),null)
  assert.equal(keys.match(press('Enter'),['marks','outline','math']),null)
  assert.equal(keys.match(press('y',{ctrlKey:true}),['test']).id,'redo')
})
test('no two commands in one place share a key, and every command has a name',()=>{
  const {list}=createShortcuts({},{mac:false})
  const seen=new Set()
  for (const {id,label,keys,scope} of list) {
    assert(label,id)
    for (const key of keys) {
      // Commands for the whole test also work in a prompt and in Marks.
      for (const place of scope==='test'?['prompt','marks','outline','test']:[scope]) {
        assert(!seen.has(place+key),`${key} is used twice in ${place}`)
        seen.add(place+key)
      }
    }
  }
  assert.equal(new Set(list.map(({id})=>id)).size,list.length)
})
test('runs the command it was given and says whether it can',()=>{
  const ran=[]
  let allowed=true
  const keys=createShortcuts({undo:()=>{ran.push('undo')},redo:()=>false},{mac:true,enabled:id=>id!=='undo'||allowed})
  const map=keys.keymap(['undo','redo'])
  assert.deepEqual(Object.keys(map),['Mod-z','Mod-Shift-z','Mod-y'])
  assert.equal(map['Mod-z'](),true)
  assert.equal(map['Mod-y'](),false)
  assert.deepEqual(ran,['undo'])
  const undo=keys.list.find(({id})=>id==='undo')
  assert.equal(undo.enabled,true)
  allowed=false
  assert.equal(undo.enabled,false)
  assert.equal(keys.list.find(({id})=>id==='print').enabled,false)
})
