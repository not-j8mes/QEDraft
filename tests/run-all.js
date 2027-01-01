// Builds the app into a temporary folder and runs every tests/*.browser.js suite against it.
// A fixed build keeps a dev server's cache and mid-test reloads out of the results.
// Usage: npm run test:browser [-- name ...]   QEDRAFT_TEST_JOBS sets how many run at once.
import {spawn} from 'node:child_process'
import {mkdtempSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build,preview} from 'vite'

const root=fileURLToPath(new URL('..',import.meta.url)),ending='.browser.js'
const all=readdirSync(join(root,'tests')).filter(name=>name.endsWith(ending)).map(name=>name.slice(0,-ending.length))
const wanted=process.argv.slice(2),unknown=wanted.filter(name=>!all.includes(name))
if (unknown.length) {
  console.error('Unknown browser suites: '+unknown.join(', '))
  process.exit(1)
}
const suites=wanted.length ? wanted : all,queue=[...suites],failed=[]
const jobs=Math.max(1,Number(process.env.QEDRAFT_TEST_JOBS)||3)
const output=mkdtempSync(join(tmpdir(),'qedraft-tests-')),outDir=join(output,'app')
const run=(name,env)=>new Promise(resolve=>{
  const started=Date.now(),child=spawn(process.execPath,[join('tests',name+ending)],{cwd:root,env,timeout:120_000})
  let log=''
  child.stdout.on('data',data=>{log+=data})
  child.stderr.on('data',data=>{log+=data})
  child.on('close',code=>{
    console.log(`${code===0?'pass':'FAIL'}  ${name}  ${((Date.now()-started)/1000).toFixed(1)}s`)
    if (code!==0) {failed.push(name);console.log(log)}
    resolve()
  })
})
let server
try {
  // The mode only adds the handle that the suites read the test through.
  await build({root,mode:'test',logLevel:'error',build:{outDir,emptyOutDir:true,chunkSizeWarningLimit:10_000}})
  server=await preview({root,logLevel:'error',build:{outDir},preview:{host:'127.0.0.1',port:5190}})
  const env={...process.env,QEDRAFT_TEST_URL:server.resolvedUrls.local[0]}
  await Promise.all(Array.from({length:jobs},async()=>{while (queue.length) await run(queue.shift(),env)}))
} finally {
  try {await server?.close()}
  finally {rmSync(output,{recursive:true,force:true})}
}
console.log(`${suites.length-failed.length} of ${suites.length} browser suites passed.`)
process.exit(failed.length?1:0)
