import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const key='qedraft.library.v1'
const problems=[]
const start=async()=>{
  const page=await browser.newPage({viewport:{width:1366,height:860},acceptDownloads:true})
  page.on('pageerror',error=>problems.push(error.message))
  // Keeps everything a notice, the Print button or the review heading ever said.
  await page.addInitScript(()=>{
    window.said=[]
    addEventListener('DOMContentLoaded',()=>new MutationObserver(()=>{
      for (const id of ['appNotice','reviewPrint','reviewProgress','reviewSummaryHeading']) {
        const text=document.getElementById(id)?.textContent
        if (text && !window.said.includes(text)) window.said.push(text)
      }
    }).observe(document.documentElement,{subtree:true,childList:true,characterData:true}))
  })
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const run=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key))?.documents.map(item=>item.title)||[],key)
const waitSaved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const editor=page=>page.locator('#editor .ProseMirror')
try {
  await Promise.all([
    async()=>{ // The sample is saved only once it is changed
      const page=await start(),name=page.locator('#docName')
      await run(page,'sample')
      await run(page,'sample')
      assert.equal(await name.inputValue(),'Functions and trigonometry')
      assert.match(await page.locator('#saveState').textContent(),/Example, not saved/)
      // The printed pages are drawn in the frame after a change.
      await page.waitForFunction(()=>document.querySelector('#sheets').textContent.includes('Functions and trigonometry'))
      // Part b) has lines in its text, so its answer space is not described as empty.
      assert.deepEqual((await page.locator('.part-answer-space').allTextContents()).slice(1,3),['Add answer space','Answer space · In the text'])
      await page.locator('.part-answer-space:visible').nth(1).click()
      assert.equal(await page.locator('#propertyFields [name=work] option:checked').textContent(),'In the text')
      await page.locator('.part-answer-space:visible').first().click()
      assert.equal(await page.locator('#propertyFields [name=work] option:checked').textContent(),'None')
      await run(page,'new')
      assert.match(await name.inputValue(),/^Untitled test/)
      assert.deepEqual(await saved(page),[])
      await run(page,'sample')
      await editor(page).pressSequentially('A')
      await waitSaved(page)
      assert.deepEqual(await saved(page),['Functions and trigonometry'])
      await run(page,'sample')
      assert.deepEqual(await saved(page),['Functions and trigonometry'])
      await editor(page).pressSequentially('B')
      await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).documents.length===2,key)
      assert.deepEqual(await saved(page),['Functions and trigonometry','Functions and trigonometry 2'])
      await page.reload()
      assert.equal(await name.inputValue(),'Functions and trigonometry 2')
      await page.close()
    },
    async()=>{ // Empty lists offer a next step
      const page=await start(),body=page.locator('#modalBody'),open=()=>page.locator('#modalBackdrop').evaluate(node=>node.open)
      await run(page,'open')
      assert.match(await body.textContent(),/No saved tests yet/)
      assert.equal(await body.locator('input[type=search]').isVisible(),false)
      await body.getByRole('button',{name:'Start writing'}).click()
      assert.equal(await open(),false)
      await run(page,'openTemplate')
      assert.match(await body.textContent(),/No templates yet/)
      await page.locator('#modalClose').click()
      await run(page,'deleted')
      assert.match(await body.textContent(),/Nothing here/)
      await page.locator('#modalClose').click()
      await editor(page).fill('Keep me')
      await waitSaved(page)
      const title=await page.locator('#docName').inputValue()
      await run(page,'open')
      await body.locator('input[type=search]').fill('zzz')
      assert.match(await body.textContent(),/No tests match “zzz”/)
      await body.getByRole('button',{name:'Clear search'}).click()
      assert.equal(await body.locator('.test-library-row').count(),1)
      await page.locator('#modalClose').click()
      await run(page,'delete')
      await page.locator('#modalApply').click()
      await run(page,'deleted')
      await body.getByRole('button',{name:'Restore '+title}).click()
      assert.match(await body.textContent(),/is back in My tests/)
      await body.getByRole('button',{name:'Open '+title}).click()
      assert.equal(await open(),false)
      assert.equal(await editor(page).textContent(),'Keep me')
      await page.close()
    },
    async()=>{ // Slow work says what is happening until it ends
      const page=await start(),notice=page.locator('#appNotice'),said=()=>page.evaluate(()=>window.said.splice(0).join(' | '))
      await page.locator('#fileInput').evaluate(node=>node.click=()=>{})
      await run(page,'import')
      const file=fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1.qedraft',import.meta.url))
      await page.locator('#fileInput').setInputFiles({name:'Trig.qedraft',mimeType:'application/json',buffer:readFileSync(file)})
      await page.waitForFunction(()=>document.querySelectorAll('.outline-row').length>10)
      assert.match(await said(),/Opening “Trig\.qedraft”…/)
      assert.equal(await notice.textContent(),'')
      await page.locator('#printBtn').click()
      await page.locator('#reviewPrint:enabled').waitFor()
      const review=await said()
      assert.match(review,/Preparing the printed pages…/)
      assert.match(review,/Checks before printing · Checking…/)
      assert.equal(await page.locator('#reviewPrint').textContent(),'Print')
      assert.doesNotMatch(await page.locator('#reviewSummaryHeading').textContent(),/Checking/)
      await page.locator('#backToWriting').click()
      // A slow download keeps its message longer than an ordinary notice lasts.
      await run(page,'new')
      let release
      const held=new Promise(resolve=>{release=resolve})
      await page.route(/word-export/,async route=>{await held;await route.continue()})
      await run(page,'exportWord')
      await notice.getByText('Making the Word document…').waitFor()
      await page.waitForTimeout(5500)
      assert.equal(await notice.textContent(),'Making the Word document…')
      const download=page.waitForEvent('download')
      release()
      await download
      await notice.getByText('Word document saved').waitFor()
      await page.close()
    },
  ].map(check=>check()))
  assert.deepEqual(problems,[])
  console.log('Sample, empty list and progress checks passed.')
} finally {
  await browser.close()
}
