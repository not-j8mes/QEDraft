// Finishing a test: what to check comes before the copies, a saved file says where it is, pictures come in sizes,
// and nothing in a dialog looks more important than it is.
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
  await page.locator('#editor .ProseMirror').waitFor()
  await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
  return page
}
const act=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const review=async page=>{
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
}
const top=(page,selector)=>page.locator(selector).evaluate(node=>node.getBoundingClientRect().top)
const where='Look in your Downloads folder. To open it again, choose My tests, then Open a saved copy.'

const checks=[
  async()=>{ // Print, what it asks, what to check, and only then the copies. No button breaks over two lines
    const page=await start()
    await review(page)
    const order=await Promise.all(['#reviewPrint','#printInstructions','#reviewSummaryHeading','.review-copies h3','#reviewPdf'].map(selector=>top(page,selector)))
    assert.deepEqual(order,[...order].sort((a,b)=>a-b))
    for (const id of ['backToWriting','reviewPrint']) {
      const [height,line]=await page.locator('#'+id).evaluate(node=>{
        const range=document.createRange()
        range.selectNodeContents(node)
        return [range.getBoundingClientRect().height,parseFloat(getComputedStyle(node).fontSize)]
      })
      assert(height<line*2,`${id} is one line, ${height}`)
    }
    // The first thing to check is on the screen without scrolling.
    const fix=await page.locator('.review-row').first().boundingBox()
    assert(fix.y+fix.height<768)
    assert.deepEqual(await page.locator('.review-more .menu-pop > button').allTextContents(),['PDF…','Word document','QEDraft file'])
    // Outside Review the copies are only in the menu at the top.
    await page.locator('#backToWriting').click()
    await page.locator('#previewToggle').click()
    assert.equal(await page.locator('.review-copies').isVisible(),false)
    await page.context().close()
  },
  async()=>{ // A phone keeps the three buttons on one line, and the copies are a menu
    const page=await start({viewport:{width:375,height:740},hasTouch:true})
    await review(page)
    const tops=await Promise.all(['#backToWriting','#reviewPrint','#reviewMore'].map(selector=>top(page,selector)))
    assert.equal(new Set(tops.map(Math.round)).size,1,tops.join())
    assert.equal(await page.locator('.review-copies h3').isVisible(),false)
    await page.locator('#reviewMore').click()
    assert.equal(await page.locator('#reviewPdf').isVisible(),true)
    await page.context().close()
  },
  async()=>{ // A saved file says where to look and how to open it, also inside a dialog
    const page=await start()
    let pending=page.waitForEvent('download')
    await act(page,'export')
    assert.match((await pending).suggestedFilename(),/\.qedraft$/)
    await page.locator('#appNotice').getByText(where,{exact:false}).waitFor()
    await page.locator('#saveState').click()
    pending=page.waitForEvent('download')
    await page.locator('#modalBody').getByRole('button',{name:'Save a copy to this computer'}).click()
    await pending
    await page.locator('#modalBody').getByText(where,{exact:false}).waitFor()
    await page.context().close()
  },
  async()=>{ // Pictures come in four sizes. Any other width is shown as it is, and the exact one is in the options
    const page=await start()
    const editor=page.locator('#editor .ProseMirror'),image=editor.locator('img'),tools=page.locator('#selectionTools')
    const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l94AAAAASUVORK5CYII=','base64')
    await page.evaluate(()=>document.querySelector('[data-action=image]').click())
    await page.locator('#fileInput').setInputFiles({name:'dot.png',mimeType:'image/png',buffer:pixel})
    await image.click()
    const size=tools.getByLabel('Size'),chosen=()=>size.evaluate(list=>list.selectedOptions[0].text)
    assert.deepEqual(await size.locator('option').allTextContents(),['Small','Medium','Large','Full width'])
    assert.equal(await chosen(),'Medium')
    for (const [name,width] of [['Small','160'],['Large','480'],['Full width','672']]) {
      await size.selectOption(name)
      assert.equal(await image.getAttribute('width'),width)
    }
    await tools.getByRole('button',{name:'Picture options…'}).click()
    assert.equal(await page.locator('#modalBody [name=width]').inputValue(),'7')
    await page.locator('#modalBody [name=width]').fill('2.5')
    await page.locator('#modalApply').click()
    assert.equal(await image.getAttribute('width'),'240')
    assert.equal(await chosen(),'2.5 inches')
    await size.selectOption('Medium')
    assert.deepEqual(await size.locator('option').allTextContents(),['Small','Medium','Large','Full width'],'the old width is not kept as a choice')
    // The widest follows the paper.
    await page.evaluate(()=>document.querySelector('.setup-navigation [data-assessment-editor=layout]').click())
    await page.locator('[name=orientation]').selectOption('Landscape')
    await page.locator('#backToQuestion').click()
    await image.click()
    await size.selectOption('Full width')
    assert.equal(await image.getAttribute('width'),'912')
    await page.context().close()
  },
  async()=>{ // Finding words changes nothing by itself. The main button only closes
    const page=await start()
    await act(page,'find')
    assert.equal(await page.locator('#modalApply').textContent(),'Done')
    assert.equal(await page.locator('#modalCancel').isVisible(),false)
    await page.locator('[name=find]').fill('What')
    await page.locator('[name=replace]').fill('Which')
    await page.locator('#modalApply').click()
    assert.equal(await page.locator('#editor .ProseMirror').textContent(),'What is 6 × 7?')
    assert.equal(await page.evaluate(()=>getSelection().toString()),'What')
    await page.context().close()
  },
  async()=>{ // LaTeX is there for those who look for it, and not in the way of the others
    const page=await start()
    await page.locator('#startEquation').click()
    await page.locator('#editor math-field').waitFor()
    assert.equal(await page.locator('#equationSource').isVisible(),false)
    await page.getByRole('button',{name:'Equation options',exact:true}).click()
    await page.locator('#equationSource').click()
    const source=page.getByRole('textbox',{name:'LaTeX expression'})
    await source.fill(String.raw`\frac{1}{2}`)
    await page.locator('#equationDone').click()
    assert.equal(await page.locator('#editor .equation-inline').count(),1)
    await act(page,'latex')
    assert.equal(await source.isVisible(),true)
    await page.locator('#equationCancel').click()
    await page.context().close()
  },
]
try {
  await Promise.all(checks.map(check=>check()))
  assert.deepEqual(problems,[])
  console.log(`${checks.length} checks of reviewing and saving passed.`)
} finally {
  await browser.close()
}
