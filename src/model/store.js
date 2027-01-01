// Where tests, saved questions and templates are kept: a small database in this browser. Nothing is sent anywhere.
import {derive} from './derive.js'

const name='qedraft-tests',journal='qedraft-unsaved'
/** A test that was deleted can be put back for this many days. */
export const daysKept=30
const wait=request=>new Promise((resolve,reject)=>{
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
})
let opening
const open=()=>opening??=new Promise((resolve,reject)=>{
  const request=indexedDB.open(name,1)
  request.onupgradeneeded=()=>{for (const store of ['tests','bank','templates']) request.result.createObjectStore(store,{keyPath:'id'})}
  request.onsuccess=()=>{
    request.result.onclose=()=>{opening=undefined}
    resolve(request.result)
  }
  request.onerror=()=>{opening=undefined;reject(request.error)}
})
/** @param {string} store @param {'readonly'|'readwrite'} mode @param {(store:IDBObjectStore)=>any} work */
async function using(store,mode,work) {
  const database=await open(),change=database.transaction(store,mode)
  const done=new Promise((resolve,reject)=>{
    change.oncomplete=()=>resolve(undefined)
    change.onerror=change.onabort=()=>reject(change.error||new Error('The change was not saved.'))
  })
  const result=await work(change.objectStore(store))
  await done
  return result
}
const all=store=>using(store,'readonly',held=>wait(held.getAll()))
const put=(store,value)=>using(store,'readwrite',held=>wait(held.put(value)))
const drop=(store,id)=>using(store,'readwrite',held=>wait(held.delete(id)))

/** Another window changed the same test first. */
export class Changed extends Error {}
/** @typedef {{id:string,title:string,updated:number,revision:number,questions:number,marks:number,deleted:number|null,test:any}} Saved */
/** Saves a test. It only takes the place of the version this window knows. @returns {Promise<number>} The new revision. */
export function saveTest(test,known) {
  const {count,total}=derive(test.doc,test.style)
  return using('tests','readwrite',async held=>{
    const old=await wait(held.get(test.id))
    if (old && old.revision!==known) throw new Changed()
    const revision=(old?.revision||0)+1
    await wait(held.put({id:test.id,title:test.title,updated:test.updated,revision,questions:count,marks:total,deleted:null,test}))
    return revision
  })
}
/** @returns {Promise<Saved|undefined>} */
export const readTest=id=>using('tests','readonly',held=>wait(held.get(id)))
/** The tests, the latest first. @returns {Promise<Saved[]>} */
export async function listTests() {
  const found=await all('tests'),old=Date.now()-daysKept*864e5
  for (const item of found) if (item.deleted && item.deleted<old) await drop('tests',item.id)
  return found.filter(item=>!item.deleted || item.deleted>=old).sort((a,b)=>b.updated-a.updated)
}
export async function changeTest(id,change) {
  return using('tests','readwrite',async held=>{
    const old=await wait(held.get(id))
    if (old) await wait(held.put({...change(old),revision:old.revision+1}))
  })
}
export const eraseTest=id=>drop('tests',id)
export const listBank=async()=>(await all('bank')).sort((a,b)=>b.added-a.added)
export const saveToBank=item=>put('bank',item)
export const removeFromBank=id=>drop('bank',id)
export const listTemplates=async()=>(await all('templates')).sort((a,b)=>a.title.localeCompare(b.title))
export const saveTemplate=item=>put('templates',item)
export const removeTemplate=id=>drop('templates',id)

// The window can close before the database is done. What was not saved yet is then kept here until the next visit.
export function keepUnsaved(test,revision) {
  try {localStorage.setItem(journal,JSON.stringify({test,revision}))} catch {}
}
export const clearUnsaved=()=>{try {localStorage.removeItem(journal)} catch {}}
export function takeUnsaved() {
  try {return JSON.parse(localStorage.getItem(journal)||'null')} catch {return null}
}

const preferences='qedraft-settings'
export const defaults={theme:'system',textSize:'normal',unit:'in',sidebar:true,sidebarWidth:248,sidebarTab:'pages',inspector:false,mathbar:false,zoom:'width',across:1,spelling:true,last:''}
export function readSettings() {
  try {return {...defaults,...JSON.parse(localStorage.getItem(preferences)||'{}')}} catch {return {...defaults}}
}
export const writeSettings=settings=>{try {localStorage.setItem(preferences,JSON.stringify(settings))} catch {}}
