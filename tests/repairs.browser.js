// Things that were wrong on screen in December 2026: empty lists, a small page in Review, a covered close button,
// "1 questions", and an error message meant for programmers.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
  return page
}
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const stored=page=>saved(page).then(()=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return library.documents.find(item=>item.id===library.active).assessment
}))
const review=async page=>{
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
}
const view=page=>page.evaluate(()=>({
  zoom:parseInt(document.querySelector('#zoomValue').textContent),
  whole:document.querySelector('#fitPage').getAttribute('aria-pressed')==='true',
}))
const openTitle=async page=>{
  await page.locator('#assessmentSettings').click()
  await page.locator('#setupPanel [name=titleLayout]').waitFor()
}

const checks=[
  async()=>{ // Every list in the title settings shows a choice, and changing one thing there changes nothing else
    const page=await start()
    await openTitle(page)
    await page.getByLabel('Date',{exact:true}).check()
    const before=await stored(page)
    assert.deepEqual(await page.locator('#setupPanel select').evaluateAll(lists=>lists.filter(list=>list.selectedIndex<0).map(list=>list.name)),[])
    const row=page.locator('[name=studentDateSameRow]')
    await row.uncheck()
    await row.check()
    const after=await stored(page)
    assert.deepEqual(after.titleDesign,before.titleDesign)
    assert.deepEqual(after.preface,before.preface)
    await page.context().close()
  },
  async()=>{ // A test that saved the empty choice prints its date where dates belong
    const page=await start()
    await openTitle(page)
    await page.getByLabel('Date',{exact:true}).check()
    const good=(await stored(page)).preface
    await page.evaluate(()=>{
      const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
      for (const item of library.documents[0].assessment.titleDesign.items) if (['student','date'].includes(item.key)) item.alignment=''
      localStorage.setItem('qedraft.library.v1',JSON.stringify(library))
    })
    await page.reload()
    await openTitle(page)
    await page.locator('[name=studentDateSameRow]').uncheck()
    await page.locator('[name=studentDateSameRow]').check()
    assert.deepEqual((await stored(page)).preface,good)
    await page.context().close()
  },
  async()=>{ // Review uses its room, whatever size the page had beside the writing
    const page=await start()
    await review(page)
    const alone=await view(page)
    assert.equal(alone.whole,true)
    await page.locator('#backToWriting').click()
    await page.locator('#previewToggle').click()
    const beside=await view(page)
    await review(page)
    assert.deepEqual(await view(page),alone)
    await page.locator('#backToWriting').click()
    assert.deepEqual(await view(page),beside)
    // A size the teacher chose stays.
    await page.locator('#zoomPlus').click()
    const chosen=await view(page)
    await review(page)
    assert.deepEqual(await view(page),chosen)
    await page.context().close()
  },
  async()=>{ // Nothing lies over the button that closes Review
    const page=await start()
    await review(page)
    for (const width of [901,1024,1200,1440]) {
      await page.setViewportSize({width,height:768})
      const covered=await page.evaluate(()=>{
        const close=document.querySelector('#closePreview').getBoundingClientRect()
        return [...document.querySelectorAll('#pdfPreview button,#pdfPreview input,#pdfPreview select')].filter(node=>node.id!=='closePreview' && node.checkVisibility()).filter(node=>{
          const box=node.getBoundingClientRect()
          return box.right>close.left+1 && box.left<close.right-1 && box.bottom>close.top+1 && box.top<close.bottom-1
        }).map(node=>node.id)
      })
      assert.deepEqual(covered,[],`${width}`)
    }
    await page.context().close()
  },
  async()=>{ // My tests counts in plain English and says which test is open
    const page=await start()
    await saved(page)
    await page.evaluate(()=>document.querySelector('[data-action=duplicate]').click())
    if (await page.locator('#modalBackdrop').isVisible()) await page.locator('#modalApply').click()
    await page.evaluate(()=>document.querySelector('[data-action=open]').click())
    const rows=page.locator('.test-library-row')
    assert.equal(await rows.count(),2)
    assert.match(await rows.first().innerText(),/· 1 question · 0 marks/)
    assert.equal(await page.locator('.test-open-now').count(),1)
    assert.doesNotMatch(await rows.first().innerText(),/Continue/)
    await page.context().close()
  },
  async()=>{ // A mistake in the code is told in words for teachers
    const page=await start()
    await page.locator('#fileInput').setInputFiles({name:'dot.png',mimeType:'image/png',
      buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64')})
    const notice=page.locator('#appError')
    await notice.getByRole('button',{name:'Dismiss'}).waitFor()
    assert.match(await notice.innerText(),/could not be opened\. Try again\./)
    await page.context().close()
  },
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:3},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('Title lists, the size of the page in Review, its close button, counts and error messages passed.')
} finally {
  await browser.close()
}
