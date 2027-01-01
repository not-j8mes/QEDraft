// The interface says things the way a teacher would, a panel is called what its button says, and sizes shown in
// points are saved as exactly the same pixels as before.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {openLayout,openSettings} from './item-controls.js'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async()=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const act=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const stored=async page=>{
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
  return page.evaluate(()=>{
    const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
    return library.documents.find(item=>item.id===library.active).assessment
  })
}
// Words from programming, printing shops and older versions. "LaTeX" stays, for the teachers who type it.
const jargon=/\b(?:backups?|exports?|typography|px|toggle|prompts?|override|tokens?|slots?|unassigned|via print|preferences|workspace|gutter|inline|standalone|reset|widget|metadata|alternative text|reuse|issues?|insert variable|tick increment)\b|\(0 continues\)|\[X|—/i
// Everything on screen that can be read, heard or pointed at. The words of the test itself are left out.
const words=page=>page.evaluate(()=>{
  const own='script,style,.document,#sheets,#printRoot,.pagination-measure,.question-document,.ML__latex,.outline-select,svg'
  const found=[]
  for (const node of document.querySelectorAll('body *')) {
    if (node.closest(own) || !node.checkVisibility({visibilityProperty:true})) continue
    for (const child of node.childNodes) if (child.nodeType===Node.TEXT_NODE && child.data.trim()) found.push(child.data.trim())
    for (const name of ['title','aria-label','placeholder','aria-description']) if (node.getAttribute(name)) found.push(node.getAttribute(name))
  }
  return found
})

const checks=[
  async()=>{ // No screen, menu, dialog or setting uses a word that has to be explained first
    const page=await start()
    const look=async place=>assert.deepEqual([...new Set((await words(page)).filter(text=>jargon.test(text)))],[],place)
    await look('first screen')
    await act(page,'sample')
    await page.locator('#previewToggle').click()
    await look('with the page open')
    for (const menu of ['#fileBtn','#exportBtn','#appSettings','.outline-create .menu-trigger','#questionActions','#insertMenuToggle','#diagramMenuToggle','#moreMath']) {
      await page.locator(menu).click()
      await look(menu)
      await page.keyboard.press('Escape')
    }
    await page.locator('#formatToggle').click()
    await page.locator('.format-more .menu-trigger').click()
    await look('styles')
    await page.keyboard.press('Escape')
    await openSettings(page)
    await look('question settings')
    await page.locator('#subquestionLayout').click()
    await look('arranging the parts')
    await page.keyboard.press('Escape')
    await page.locator('.question-part .ProseMirror').first().click()
    await openSettings(page)
    await look('part settings')
    await page.keyboard.press('Escape')
    for (const opener of ['.space-kind','.part-actions']) {
      await page.locator('.active-part '+opener).click()
      await look(opener)
      await page.keyboard.press('Escape')
    }
    for (const name of await page.locator('[data-assessment-editor]').evaluateAll(nodes=>nodes.map(node=>node.dataset.assessmentEditor))) {
      await page.evaluate(key=>document.querySelector(`[data-assessment-editor="${key}"]`).click(),name)
      await page.locator('#setupContent').evaluate(host=>{for (const part of host.querySelectorAll('details')) part.open=true})
      await look(name)
      const button=await page.evaluate(key=>document.querySelector(`[data-assessment-editor="${key}"]`).textContent,name)
      assert.equal(await page.locator('#setupHeading').textContent(),button,'a panel is called what its button says')
    }
    await page.locator('#backToQuestion').click()
    for (const action of ['open','openTemplate','deleted','choices','table','graph','working','find','font','heading','line','rename','duplicate','delete','saveTemplate']) {
      await act(page,action)
      await page.locator('#modalBackdrop[open]').waitFor()
      await page.locator('#modalBody').evaluate(host=>{for (const part of host.querySelectorAll('details')) part.open=true})
      await look(action)
      await page.keyboard.press('Escape')
    }
    for (const id of ['helpButton','preferencesButton','saveState','addSection','startTitle','openBank']) {
      await page.evaluate(name=>document.getElementById(name).click(),id)
      await look(id)
      if (await page.locator('#modalBackdrop[open]').count()) await page.keyboard.press('Escape')
      else await page.locator('#backToQuestion').click()
    }
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    // On a wide screen these buttons are always in view, without a menu.
    if (await page.locator('#reviewMore').isVisible()) await page.locator('#reviewMore').click()
    await look('review')
    await page.context().close()
  },
  async()=>{ // A PDF is looked for under Save a copy, and found in Review
    const page=await start()
    await page.locator('#editor .ProseMirror').fill('Simplify the fraction.')
    await page.locator('#exportBtn').click()
    await page.locator('.menu-wrap.open').getByRole('button',{name:'PDF…',exact:true}).click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await page.locator('#previewHeading').textContent(),'Review & print')
    assert.match(await page.locator('#printInstructions').textContent(),/choose Save as PDF/)
    await page.context().close()
  },
  async()=>{ // Points on screen, the same pixels in the test
    const page=await start()
    await act(page,'sample')
    await openLayout(page)
    const dialog=page.locator('#modalBody')
    assert.equal(await dialog.getByLabel('Space between columns (pt)').inputValue(),'15')
    assert.equal(await dialog.getByLabel('Space between rows (pt)').inputValue(),'6')
    assert.equal(await dialog.getByLabel('Line thickness (pt)').inputValue(),'0.75')
    await dialog.getByLabel('Space between columns (pt)').fill('18')
    await dialog.getByLabel('Space between columns (pt)').press('Tab')
    let layout=(await stored(page)).sections[0].questions[0].subquestionLayout
    assert.deepEqual([layout.columnGap,layout.rowGap,layout.dividerWeight],[24,8,1])
    await page.keyboard.press('Escape')
    await page.locator('#editor .ProseMirror').click()
    await act(page,'line')
    assert.deepEqual([await dialog.getByLabel('Space above (pt)').inputValue(),await dialog.getByLabel('Space below (pt)').inputValue()],['0','6'])
    await dialog.getByLabel('Space above (pt)').fill('9')
    await page.locator('#modalApply').click()
    const paragraph=(await stored(page)).sections[0].questions[0].content.content[0]
    assert.deepEqual([paragraph.attrs.lineHeight,paragraph.attrs.marginTop,paragraph.attrs.marginBottom],[1.25,12,8])
    await page.context().close()
  },
  async()=>{ // An empty number means the next one, and deleting says what goes and that it can come back
    const page=await start()
    await act(page,'sample')
    await openSettings(page)
    const number=page.getByLabel('Start numbering at',{exact:true})
    assert.equal(await number.inputValue(),'')
    await number.fill('7')
    assert.equal((await stored(page)).sections[0].questions[0].start,7)
    assert.equal(await page.locator('.outline-number').first().textContent(),'7.')
    await number.fill('')
    assert.equal((await stored(page)).sections[0].questions[0].start,0)
    assert.equal(await page.locator('.outline-number').first().textContent(),'1.')
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Delete question…',exact:true}).click()
    assert.equal(await page.locator('#modalBody').textContent(),'Question 1, “Simplify each expression. State any restrictions.”, will be deleted with its 2 parts. You can undo this.')
    await page.context().close()
  },
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:2},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('Plain words on every screen, panels named like their buttons, points saved as the same pixels, and clear deleting passed.')
} finally {
  await browser.close()
}
