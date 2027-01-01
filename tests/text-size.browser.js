// The interface is large enough to read, Text size makes all of it larger, and neither one touches the printed page.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {openLayout,openSettings} from './item-controls.js'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const linked=fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1 - linked labels.qedraft',import.meta.url))
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const choose=async(page,size)=>{
  await page.locator('#appSettings').click()
  await page.locator('.text-size').getByRole('button',{name:size,exact:true}).click()
  await page.keyboard.press('Escape')
}
const act=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
// Words of the interface below 14 pixels. What prints, and maths, has sizes of its own.
const small=page=>page.evaluate(()=>{
  const found=new Set()
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const {data,parentElement:host}=walker.currentNode
    if (!data.trim() || !host.checkVisibility() || host.closest('script,style,.document,#sheets,#printRoot,.pagination-measure,.question-document,.ML__latex,.outline-equation-unit,.running-zones,.running-mini-body,.graphic-preview,svg,.sr-only')) continue
    if (parseFloat(getComputedStyle(host).fontSize)<14) found.add(data.trim().slice(0,40)+' '+getComputedStyle(host).fontSize)
  }
  return [...found]
})
// Controls in a bar that leave it, or cover each other.
const crowded=page=>page.evaluate(()=>{
  const found=[]
  if (document.documentElement.scrollWidth>innerWidth+1) found.push('the page scrolls sideways')
  for (const bar of document.querySelectorAll('.topbar,.sidebar-switch,.outline-tools,.outline-bottom,#questionPanel > .panel-heading,.editor-command-bar,.writing-actions,.preview-heading,.preview-controls,.review-actions,.statusbar')) {
    if (!bar.checkVisibility({visibilityProperty:true})) continue
    const edge=bar.getBoundingClientRect()
    const shown=[...bar.querySelectorAll('button,input,select,h2')].filter(node=>node.checkVisibility({visibilityProperty:true}) && !node.closest('.menu-pop,.math-popover'))
    for (const node of shown) {
      const box=node.getBoundingClientRect(),name=node.id||node.textContent.trim()
      if (box.right>edge.right+1 || box.left<edge.left-1) found.push(`${name} leaves ${bar.className}`)
      for (const other of shown) {
        if (other===node || other.contains(node) || node.contains(other)) continue
        const next=other.getBoundingClientRect()
        if (box.left<next.right-1 && next.left<box.right-1 && box.top<next.bottom-1 && next.top<box.bottom-1) found.push(`${name} covers ${other.id||other.textContent.trim()}`)
      }
    }
  }
  return found
})

const checks=[
  async()=>{ // Nothing in the interface is smaller than 14 pixels
    const page=await start()
    const look=async place=>assert.deepEqual(await small(page),[],place)
    await look('first screen')
    await act(page,'sample')
    await page.locator('#previewToggle').click()
    await look('with the page open')
    for (const menu of ['#fileBtn','#exportBtn','#appSettings']) {
      await page.locator(menu).click()
      await look(menu)
      await page.keyboard.press('Escape')
    }
    for (const button of await page.locator('[data-assessment-editor]').evaluateAll(nodes=>nodes.map(node=>node.dataset.assessmentEditor))) {
      await page.evaluate(name=>document.querySelector(`[data-assessment-editor="${name}"]`).click(),button)
      await look(button)
    }
    await page.locator('#backToQuestion').click()
    for (const action of ['open','openTemplate','deleted','choices','table','graph','working','find','line','rename']) {
      await act(page,action)
      await page.locator('#modalBackdrop[open]').waitFor()
      await look(action)
      await page.keyboard.press('Escape')
    }
    await openSettings(page)
    await look('question settings')
    await openLayout(page)
    await look('part layout')
    await page.keyboard.press('Escape')
    await page.evaluate(()=>document.querySelector('#guideButton').click())
    await look('help')
    await page.keyboard.press('Escape')
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    await look('review')
    await page.context().close()
  },
  async()=>{ // A choice works at once, stays after a reload, and is there before anything is drawn
    const page=await start()
    const size=()=>page.evaluate(()=>[getComputedStyle(document.documentElement).fontSize,getComputedStyle(document.querySelector('#addQuestion')).fontSize])
    assert.deepEqual(await size(),['16px','16px'])
    await choose(page,'Largest')
    assert.deepEqual(await size(),['20px','20px'])
    await page.context().addInitScript(()=>addEventListener('DOMContentLoaded',()=>{window.early=document.documentElement.dataset.textSize}))
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await page.evaluate(()=>window.early),'largest')
    assert.deepEqual(await size(),['20px','20px'])
    assert.equal(await page.locator('.text-size [aria-pressed=true]').textContent(),'Largest')
    await choose(page,'Standard')
    assert.deepEqual(await size(),['16px','16px'])
    await page.context().close()
  },
  async()=>{ // Paper is the same at every size, to the pixel
    const page=await start()
    await act(page,'import')
    await page.locator('#fileInput').setInputFiles(linked)
    await page.waitForFunction(()=>document.querySelectorAll('.outline-row').length===23)
    const paper=async()=>{
      await page.locator('#printBtn').click()
      await page.locator('#reviewPrint:enabled').waitFor()
      // Read at one zoom, because the space for the page does change with the text around it.
      await page.locator('#zoomSlider').evaluate(node=>{node.value='100';node.dispatchEvent(new Event('input'))})
      const read=await page.evaluate(()=>{
        const sheets=[...document.querySelectorAll('#sheets .sheet')]
        return sheets.map(sheet=>{
          const from=sheet.getBoundingClientRect()
          return [...sheet.querySelectorAll('p,h1,.mark,.ML__latex,img,svg,.running')].filter(node=>node.getClientRects().length).map(node=>{
            const box=node.getBoundingClientRect()
            return [node.textContent.slice(0,12),box.left-from.left,box.top-from.top,box.width,box.height].map(value=>typeof value==='number'?Math.round(value*10)/10:value).join(' ')
          })
        })
      })
      await page.locator('#backToWriting').click()
      return read
    }
    const usual=await paper()
    assert(usual.length===6 && usual.flat().length>60,`${usual.length} pages, ${usual.flat().length} pieces`)
    for (const size of ['Large','Largest']) {
      await choose(page,size)
      assert.deepEqual(await paper(),usual,size)
    }
    await page.context().close()
  },
  ...[[1366,768],[1200,768],[1024,768]].map(([width,height])=>async()=>{ // Everything still has its place in a laptop's window
    const page=await start({viewport:{width,height}})
    await act(page,'sample')
    for (const size of ['Standard','Large','Largest']) {
      await choose(page,size)
      assert.deepEqual(await crowded(page),[],`${width} ${size}`)
      await page.locator('#previewToggle').click()
      assert.deepEqual(await crowded(page),[],`${width} ${size} with the page open`)
      await page.locator('#printBtn').click()
      await page.locator('#reviewPrint:enabled').waitFor()
      assert.deepEqual(await crowded(page),[],`${width} ${size} in review`)
      await page.locator('#backToWriting').click()
      await page.locator('#previewToggle').click()
    }
    await page.context().close()
  }),
  ...[390,360,320].map(width=>async()=>{ // And on a phone, where a bar that is too long becomes two
    const page=await start({viewport:{width,height:800}})
    await act(page,'sample')
    for (const size of ['Standard','Large','Largest']) {
      await choose(page,size)
      assert.deepEqual(await crowded(page),[],`${width} ${size}`)
    }
    await page.context().close()
  }),
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:3},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('Type is 14 pixels or more everywhere, Text size works and is kept, paper stays the same, and nothing is crowded.')
} finally {
  await browser.close()
}
