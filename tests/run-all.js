// Builds the app into a temporary folder and runs every tests/*.browser.js suite against it.
// A fixed build keeps a dev server's cache and mid-test reloads out of the results.
// Suites named document-* write on the pages. The others write one question at a time, in the Question Editor.
// Usage: npm run test:browser [-- name ...]   QEDRAFT_TEST_JOBS sets how many run at once.
import {spawn} from 'node:child_process'
import {mkdtempSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build,preview} from 'vite'

const root=fileURLToPath(new URL('..',import.meta.url))
const wanted=new Set(process.argv.slice(2))
const discovered=readdirSync(join(root,'tests')).filter(name=>name.endsWith('.browser.js'))
const names=new Set(discovered.map(name=>name.replace('.browser.js','')))
const unknown=[...wanted].filter(name=>!names.has(name))
if (unknown.length) {
  console.error('Unknown browser suites: '+unknown.join(', '))
  process.exit(1)
}
const suites=discovered.filter(name=>!wanted.size||wanted.has(name.replace('.browser.js','')))
if (!suites.length) throw new Error('No matching browser suites.')
const jobs=Math.max(1,Number(process.env.QEDRAFT_TEST_JOBS)||4)
const output=mkdtempSync(join(tmpdir(),'qedraft-tests-'))
const outDir=join(output,'app')
let server,env
const failed=[]
const run=name=>new Promise(resolve=>{
  const started=Date.now()
  const address=name.startsWith('document-') ? env.QEDRAFT_TEST_URL : env.QEDRAFT_TEST_URL+'?view=question'
  const child=spawn(process.execPath,[join('tests',name)],{cwd:root,env:{...env,QEDRAFT_TEST_URL:address},timeout:120_000})
  let log=''
  child.stdout.on('data',data=>{log+=data})
  child.stderr.on('data',data=>{log+=data})
  child.on('close',code=>{
    console.log(`${code===0?'pass':'FAIL'}  ${name}  ${((Date.now()-started)/1000).toFixed(1)}s`)
    if (code!==0) {failed.push(name);console.log(log)}
    resolve()
  })
})
const queue=[...suites]
try {
  await build({root,logLevel:'error',build:{outDir,emptyOutDir:true,chunkSizeWarningLimit:10_000}})
  server=await preview({root,logLevel:'error',build:{outDir},preview:{host:'127.0.0.1',port:5190}})
  env={...process.env,QEDRAFT_TEST_URL:server.resolvedUrls.local[0],QEDRAFT_OUTPUT:process.env.QEDRAFT_OUTPUT||output}
  await Promise.all(Array.from({length:jobs},async()=>{while (queue.length) await run(queue.shift())}))
} finally {
  try {await server?.close()}
  finally {rmSync(output,{recursive:true,force:true})}
}
console.log(`${suites.length-failed.length} of ${suites.length} browser suites passed.`)
process.exit(failed.length?1:0)
