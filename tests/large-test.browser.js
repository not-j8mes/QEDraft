import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

// A test of 100 questions: typing must stay local to the question being written. The times are printed, not checked,
// because they depend on the computer.
const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const doc=text=>({type:'doc',content:[{type:'paragraph',...(text?{content:[{type:'text',text}]}:{})}]})
const large={format:'qedraft',version:1,title:'Large test',page:{},doc:doc(''),assessment:{preface:[],sections:[{title:'',
  questions:Array.from({length:100},(_,index)=>({content:doc(`Question number ${index+1} asks for a value.`),answer:doc(''),scheme:doc(''),
    children:[],marks:5,work:'Lined',height:96}))}]}}
const linked=readFileSync(fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1 - linked labels.qedraft',import.meta.url)))
const letters='abcdefghijklmnopqrst'
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const start=async(name,buffer)=>{
  const page=await browser.newPage({viewport:{width:1366,height:860}})
  page.setDefaultTimeout(15_000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles({name,mimeType:'application/json',buffer})
  await page.waitForFunction(()=>document.querySelectorAll('.outline-row').length>10)
  // Equations in the list show a sign until the maths has loaded.
  await page.waitForFunction(()=>[...document.querySelectorAll('.outline-equation')].every(node=>node.firstElementChild))
  await saved(page)
  return page
}
// Types into the first question while watching what is drawn again.
async function type(page) {
  await page.evaluate(()=>{
    const list=document.querySelector('#outlineItems')
    const own=list.querySelector('[aria-current=true]')
    const seen=window.seen={rows:0,layouts:0,most:0,times:[],kept:[...list.querySelectorAll('.outline-row')],editor:document.querySelector('#editor .ProseMirror')}
    let frame=null,inFrame=0
    seen.outline=new MutationObserver(changes=>{for (const {target} of changes) if (!own.contains(target)) seen.rows++})
    seen.outline.observe(list,{childList:true,subtree:true})
    // The pages are built again in one go each time the layout runs.
    seen.pages=new MutationObserver(()=>{
      seen.layouts++
      // This clock stands still within a frame.
      const now=document.timeline.currentTime
      inFrame=now===frame?inFrame+1:1
      frame=now
      seen.most=Math.max(seen.most,inFrame)
    })
    seen.pages.observe(document.querySelector('#sheets'),{childList:true})
    seen.input=()=>{const start=performance.now();requestAnimationFrame(()=>seen.times.push(performance.now()-start))}
    document.addEventListener('beforeinput',seen.input,true)
  })
  await page.locator('#editor .ProseMirror').click()
  // The end of the question, not of the line, which wraps in a narrow panel.
  await page.keyboard.press(process.platform==='darwin'?'Meta+ArrowDown':'Control+End')
  await page.keyboard.type(letters,{delay:65})
  await saved(page)
  return page.evaluate(()=>{
    const {seen}=window
    seen.outline.disconnect()
    seen.pages.disconnect()
    document.removeEventListener('beforeinput',seen.input,true)
    const rows=[...document.querySelectorAll('#outlineItems .outline-row')]
    return {rows:seen.rows,layouts:seen.layouts,most:seen.most,times:seen.times,
      sameRows:rows.length===seen.kept.length && rows.every((row,index)=>row===seen.kept[index]),
      sameEditor:document.querySelector('#editor .ProseMirror')===seen.editor,label:rows[0].textContent}
  })
}
const report=(name,times)=>{
  const sorted=[...times].sort((a,b)=>a-b)
  const at=share=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*share))].toFixed(1)
  console.log(`${name}: input to next frame p50 ${at(.5)} ms, p95 ${at(.95)} ms (${sorted.length} keys)`)
}
const check=(result,name)=>{
  assert.equal(result.rows,0,`${name}: nothing outside the typed question's row is drawn again`)
  assert(result.sameRows,`${name}: every row keeps its element`)
  assert(result.sameEditor,`${name}: the editor keeps its element`)
  assert(result.most<=1,`${name}: at most one layout in a frame`)
  assert(result.layouts<=letters.length+2,`${name}: ${result.layouts} layouts for ${letters.length} keys`)
  assert.equal(result.times.length,letters.length)
}
try {
  const page=await start('Large.qedraft',Buffer.from(JSON.stringify(large)))
  assert.equal(await page.locator('.outline-row').count(),100)
  const closed=await type(page)
  check(closed,'Printed page closed')
  assert.match(closed.label,new RegExp('Question number 1 asks for a value\\.'+letters))
  await page.locator('#previewToggle').click()
  await page.waitForFunction(()=>document.querySelectorAll('#sheets .sheet').length>10)
  const open=await type(page)
  check(open,'Printed page open')
  const typed='Question number 1 asks for a value.'+letters+letters
  assert.equal(await page.locator('#editor .ProseMirror').textContent(),typed)
  assert((await page.locator('#printEditor').textContent()).includes(typed))
  assert.equal(await page.locator('#marksStatus').textContent(),'500 marks')
  // One undo step for each run of typing, and the outline follows it.
  await page.keyboard.press('ControlOrMeta+z')
  await page.waitForFunction(text=>document.querySelector('.outline-select').title.startsWith(text) && !document.querySelector('.outline-select').title.includes('tabc'),'Question number 1')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await saved(page)
  await page.reload()
  await page.locator('#editor .ProseMirror').waitFor()
  assert.equal(await page.locator('.outline-row').count(),100)
  assert.equal(await page.locator('#marksStatus').textContent(),'500 marks')
  assert.equal(await page.locator('#editor .ProseMirror').textContent(),typed)
  await page.evaluate(()=>{window.print=()=>{dispatchEvent(new Event('beforeprint'));window.paper=document.querySelector('#printRoot').cloneNode(true);dispatchEvent(new Event('afterprint'))}})
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').click()
  await page.waitForFunction(()=>window.paper || document.querySelector('dialog[open]'))
  if (await page.locator('dialog[open]').count()) await page.locator('#modalApply').click()
  await page.waitForFunction(()=>window.paper)
  const paper=await page.evaluate(()=>({marks:[...window.paper.querySelectorAll('.mark')].map(node=>parseFloat(node.textContent.replace(/[^\d.]/g,''))),text:window.paper.textContent}))
  assert.equal(paper.marks.length,100)
  assert.equal(paper.marks.reduce((sum,value)=>sum+value,0),500)
  assert(paper.text.includes(typed))
  for (let number=1;number<=100;number++) assert(paper.text.includes(`Question number ${number} asks`),`question ${number} is on paper`)
  await page.close()

  const real=await start('Linked.qedraft',linked)
  const own=await type(real)
  check(own,'Linked test')
  await real.close()
  assert.deepEqual(problems,[])
  report('100 questions, printed page closed',closed.times)
  report('100 questions, printed page open',open.times)
  report('Linked test',own.times)
  console.log('Large test: local typing, one layout for each frame, marks and paper passed.')
} finally {
  await browser.close()
}
