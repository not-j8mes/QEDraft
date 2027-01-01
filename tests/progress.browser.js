import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {spaceKinds} from './item-controls.js'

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
      // The text of part b) ends with lines. For students that is its answer space, so its control says so.
      const kinds=['None','None','Lined space']
      assert.deepEqual(await spaceKinds(page),kinds)
      // Looking at the kinds and leaving again changes nothing.
      for (const [index,kind] of kinds.entries()) {
        await page.locator('.space-kind').nth(index).click()
        assert.deepEqual(await page.locator('.numbering-menu [role=menuitemradio]').allTextContents(),['None','One line','Lined space','Room for working','Graph paper','Coordinate plane'])
        assert.equal(await page.getByRole('menuitemradio',{checked:true}).textContent(),kind)
        await page.keyboard.press('Escape')
      }
      assert.deepEqual(await spaceKinds(page),kinds)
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
      await page.locator('#modalBackdrop').waitFor({state:'hidden'})
      await run(page,'deleted')
      await body.getByRole('button',{name:'Restore '+title}).click()
      await body.getByRole('status').filter({hasText:'is back in My tests'}).waitFor()
      await body.getByRole('button',{name:'Open '+title}).click()
      await page.locator('#modalBackdrop').waitFor({state:'hidden'})
      assert.equal(await open(),false)
      assert.equal(await editor(page).textContent(),'Keep me')
      await page.close()
    },
    async()=>{ // A late file read leaves newer writing in place
      const page=await start(),name=page.locator('#docName')
      const file=fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1.qedraft',import.meta.url))
      const source=readFileSync(file)
      await page.evaluate(()=>{
        const text=File.prototype.text
        File.prototype.text=async function () {
          const source=await text.call(this)
          await new Promise(resolve=>{window.finishReading=resolve})
          return source
        }
      })
      await run(page,'import')
      await page.locator('#fileInput').setInputFiles({name:'Late.qedraft',mimeType:'application/json',buffer:source})
      await page.waitForFunction(()=>window.finishReading)
      await run(page,'new')
      await name.fill('Newer test')
      await editor(page).fill('Keep this new text')
      await waitSaved(page)
      await page.evaluate(()=>window.finishReading())
      const open=page.getByRole('button',{name:'Open imported test'})
      await open.waitFor()
      assert.equal(await name.inputValue(),'Newer test')
      assert.equal(await editor(page).textContent(),'Keep this new text')
      await open.click()
      const title=JSON.parse(source).title
      await page.waitForFunction(title=>document.querySelector('#docName').value===title,title)
      assert.deepEqual((await saved(page)).sort(),['Newer test',title].sort())
      await page.close()
    },
    async()=>{ // A deleted template retains its destination on restore
      const page=await start(),body=page.locator('#modalBody')
      await page.locator('#docName').fill('Source')
      await editor(page).fill('Original question')
      await waitSaved(page)
      await run(page,'saveTemplate')
      await page.locator('#modalApply').click()
      await page.locator('#modalBackdrop').waitFor({state:'hidden'})
      const remove=body.getByRole('button',{name:'Delete template “Source template”…'})
      await run(page,'openTemplate')
      await remove.click()
      assert.equal(await page.evaluate(()=>document.activeElement.id),'modalCancel')
      await page.locator('#modalCancel').click()
      await run(page,'openTemplate')
      await remove.click()
      await page.locator('#modalApply').click()
      await page.locator('#modalBackdrop').waitFor({state:'hidden'})
      await page.reload()
      await editor(page).waitFor()
      assert.deepEqual(await saved(page),['Source'])
      await run(page,'deleted')
      await body.getByRole('button',{name:'Restore Source template'}).click()
      await body.getByText('is back in your templates').waitFor()
      await page.locator('#modalApply').click()
      await page.reload()
      await editor(page).waitFor()
      assert.deepEqual((await saved(page)).sort(),['Source','Source template'])
      await run(page,'openTemplate')
      await remove.click()
      await page.locator('#modalApply').click()
      await page.locator('#modalBackdrop').waitFor({state:'hidden'})
      await run(page,'deleted')
      await body.getByRole('button',{name:'Permanently remove…'}).click()
      await page.locator('#modalApply').click()
      await page.locator('#modalBackdrop').waitFor({state:'hidden'})
      await page.reload()
      await editor(page).waitFor()
      assert.deepEqual(await saved(page),['Source'])
      assert.equal(await editor(page).textContent(),'Original question')
      assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).deleted,key),[])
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
