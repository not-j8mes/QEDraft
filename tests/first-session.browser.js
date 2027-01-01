import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {chooseSpace,setPartMarks} from './item-controls.js'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const key='qedraft.library.v1'
const waitSaved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const editor=page=>page.locator('#editor .ProseMirror')
const visibleHints=field=>field.evaluate(node=>[node,...node.querySelectorAll('p')]
  .map(item=>getComputedStyle(item,'::before').content)
  .filter(content=>content!=='none'&&content!=='normal'))
const command=async(page,action)=>{
  await page.locator('#fileBtn').click()
  await page.locator('.menu-wrap.open [data-action="'+action+'"]').click()
}
async function createQuiz(page) {
  const first=editor(page)
  await first.waitFor()
  assert(await first.evaluate(node=>node===document.activeElement))
  assert.deepEqual(await visibleHints(first),['"Type your first question here."'])
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null)
  assert.equal(await page.locator('#previewToggle').getAttribute('aria-expanded'),'false')
  await first.fill('What is 6 × 7?')
  assert.deepEqual(await visibleHints(first),[])
  await page.locator('#questionMarks').fill('2')
  await chooseSpace(page,'One line')
  await page.locator('#addQuestion').click()
  await page.locator('#addQuestion').click()
  await first.fill('Show how you worked it out')
  await page.locator('#questionMarks').fill('3')
  await chooseSpace(page,'Room for working')
  assert.equal(await page.locator('#questionStatus').textContent(),'2 questions')
  assert.equal(await page.locator('#marksStatus').textContent(),'5 marks')
  await page.locator('#startTitle').click()
  await page.locator('#modalBody [name=title]').fill('Friday quiz')
  await page.locator('#modalApply').click()
  await waitSaved(page)
  assert.equal(await first.textContent(),'Show how you worked it out')
}
try {
  for (const width of [360,768,1024,1366]) {
    const page=await browser.newPage({viewport:{width,height:860}})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto(origin)
    await createQuiz(page)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.match(await page.locator('#reviewSummary').textContent(),/1 page · 5 marks.*This test is ready to print/)
    assert.match(await page.locator('#sheets').textContent(),/Name:.*Friday quiz.*Total marks: 5/)
    await page.evaluate(()=>{window.print=()=>window.qedraftPrinted=true})
    // A test with nothing to check goes straight to the print window, with the instructions already on screen.
    assert.match(await page.locator('#printInstructions').innerText(),/choose Save as PDF/)
    if (!await page.locator('#reviewPdf').isVisible()) await page.locator('#reviewMore').click()
    await page.locator('#reviewPdf').click()
    await page.waitForFunction(()=>window.qedraftPrinted)
    assert.equal(await page.locator('#modalBackdrop').evaluate(node=>node.open),false)
    await page.locator('#backToWriting').click()
    await page.reload()
    assert.equal(await page.locator('#docName').inputValue(),'Friday quiz')
    assert.equal(await page.locator('#marksStatus').textContent(),'5 marks')
    await command(page,'new')
    assert.deepEqual(await visibleHints(editor(page)),['"Type your first question here."'])
    assert.deepEqual(errors,[])
    await page.close()
  }
  const page=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true})
  await page.goto(origin)
  await editor(page).fill('Shared directions')
  for (const [prompt,label,marks] of [['First part','a)','2'],['Second part','b)','3']]) {
    await page.locator('#subquestionQuick').click()
    await editor(page).fill(prompt)
    await setPartMarks(page,label,marks)
  }
  assert.equal(await page.locator('#marksStatus').textContent(),'5 marks')
  await page.locator('.outline-select').first().click()
  await page.locator('#questionActions').click()
  await page.getByRole('menuitem',{name:'Make a copy',exact:true}).click()
  assert.equal(await page.locator('#marksStatus').textContent(),'10 marks')
  await page.locator('#questionActions').click()
  await page.getByRole('menuitem',{name:'Delete question…',exact:true}).click()
  await page.locator('#modalApply').click()
  assert.equal(await page.locator('#marksStatus').textContent(),'5 marks')
  await page.locator('.toolbar [data-cmd=undo]').click()
  assert.equal(await page.locator('#marksStatus').textContent(),'10 marks')
  await waitSaved(page)

  await command(page,'import')
  await page.locator('#fileInput').setInputFiles({name:'wrong.pdf',mimeType:'application/pdf',buffer:Buffer.from('wrong file')})
  await page.getByText('Choose the file ending in .qedraft',{exact:false}).waitFor()
  assert.equal(await page.locator('#marksStatus').textContent(),'10 marks')
  const title=await page.locator('#docName').inputValue()
  const backupEvent=page.waitForEvent('download')
  await page.locator('#saveState').click()
  await page.locator('#modalBody').getByRole('button',{name:'Save a copy to this computer'}).click()
  const originalBackup=await backupEvent
  await page.locator('#modalApply').click()
  await command(page,'import')
  await page.locator('#fileInput').setInputFiles({
    name:originalBackup.suggestedFilename(),mimeType:'application/json',
    buffer:readFileSync(await originalBackup.path()),
  })
  await page.waitForFunction(({key,title})=>JSON.parse(localStorage.getItem(key)).documents.filter(item=>item.title===title).length===2,{key,title})
  await command(page,'delete')
  await page.locator('#modalApply').click()
  await command(page,'deleted')
  await page.getByRole('button',{name:'Restore '+title,exact:true}).click()
  // The Open button appears after the asynchronous library write succeeds.
  await page.getByRole('button',{name:'Open '+title,exact:true}).waitFor()
  await page.locator('#modalApply').click()
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).documents.length,key),2)
  const original=await page.evaluate(key=>localStorage.getItem(key),key)
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}})
  await editor(page).fill('Unsaved work')
  await page.getByText('storage is full, so your latest changes aren’t saved.',{exact:false}).waitFor()
  await command(page,'new')
  assert.equal(await editor(page).textContent(),'Unsaved work')
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),original)
  const backup=page.waitForEvent('download')
  await page.locator('#saveProblem [data-action=export]').click()
  assert((await backup).suggestedFilename().endsWith('.qedraft'))
  await page.addInitScript(key=>localStorage.setItem(key,'{damaged'),key)
  await page.reload()
  await page.getByText('Saved tests could not be read.',{exact:false}).waitFor()
  await editor(page).fill('Draft during recovery')
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='error')
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),'{damaged')
  for (const source of ['MCR3U Trigonometry Part 1','MCR3U Trigonometry Part 1 - linked labels']) {
    const fixture=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true})
    await fixture.goto(origin)
    await command(fixture,'import')
    await fixture.locator('#fileInput').setInputFiles(fileURLToPath(new URL('../output/pdf/'+source+'.qedraft',import.meta.url)))
    await fixture.waitForFunction(()=>document.querySelectorAll('.outline-row').length>10)
    await fixture.locator('#printBtn').click()
    await fixture.locator('#reviewPrint:enabled').waitFor()
    const read=()=>fixture.locator('#printRoot').evaluate(root=>({
      text:root.textContent,
      pages:root.children.length,
      images:root.querySelectorAll('img[src]').length,
      equations:root.querySelectorAll('[data-qe^=equation]').length,
      tables:root.querySelectorAll('table').length,
      working:root.querySelectorAll('.working-space').length,
    }))
    const baseline=await read()
    const pending=fixture.waitForEvent('download')
    await fixture.locator('.review-more [data-action=export]').click()
    const backup=await pending
    await fixture.locator('#backToWriting').click()
    await command(fixture,'import')
    await fixture.locator('#fileInput').setInputFiles({
      name:backup.suggestedFilename(),mimeType:'application/json',buffer:readFileSync(await backup.path()),
    })
    await fixture.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).documents.length===2,key)
    await fixture.locator('#printBtn').click()
    await fixture.locator('#reviewPrint:enabled').waitFor()
    assert.deepEqual(await read(),baseline,source)
    await fixture.close()
  }
  // The printed page, not the controls, gets most of the screen in review.
  for (const [width,height] of [[375,740],[1366,800]]) {
    const page=await browser.newPage({viewport:{width,height}})
    await page.goto(origin)
    await command(page,'sample')
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    await page.waitForFunction(()=>{
      const area=document.querySelector('#pdfPreview .workspace').getBoundingClientRect()
      const sheet=document.querySelector('#sheets .sheet').getBoundingClientRect()
      return Math.min(area.bottom,sheet.bottom)-Math.max(area.top,sheet.top)>=innerHeight/2
    })
    const print=await page.locator('#reviewPrint').boundingBox()
    assert(print.y>=0 && print.y+print.height<=height && print.x+print.width<=width)
    if (width===375) {
      await page.locator('#reviewMore').click()
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('#reviewPdf').isVisible(),false)
      assert.equal(await page.locator('#reviewPrint').isVisible(),true)
    }
    await page.close()
  }
  console.log('First session, four widths, part marks, document undo, save recovery, and both fixture round trips passed.')
} finally {
  await browser.close()
}
