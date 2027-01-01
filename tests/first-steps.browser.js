// Somebody's first test: nothing looks wrong before they have begun, three steps say what to do, and what a small
// test does not need yet, such as sections and moving between questions, stays out of sight.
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
  return page
}
const act=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const visible=(page,selector)=>page.locator(selector).isVisible()
const done=page=>page.locator('#firstSteps li').evaluateAll(steps=>steps.map(step=>step.classList.contains('done')))
const rows=page=>page.locator('.outline-row').evaluateAll(nodes=>nodes.map(node=>[node.querySelector('.outline-label').textContent,node.querySelector('small').textContent]))
const notice=(page,text)=>page.locator('#appNotice').getByText(text,{exact:false}).waitFor()

const checks=[
  async()=>{ // The first screen has no warning, no zeros to put right and nothing that only a longer test needs
    const page=await start()
    assert.deepEqual(await rows(page),[['Empty question','']])
    assert.equal(await page.locator('.mark-warning:visible').count(),0)
    for (const selector of ['#propertyTotal','#checkStatus','.outline-section','#questionNavigation','#locateQuestion','#outlineSearch']) assert.equal(await visible(page,selector),false,selector)
    assert.equal(await page.locator('#questionTrail').textContent(),'')
    assert.equal(await page.locator('body').getByText('Main section').count(),0)
    assert.equal(await page.evaluate(()=>localStorage.getItem('qedraft.library.v1')),null,'looking saves nothing')
    // Marks are asked for once there is a question to give them to.
    await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
    await page.locator('#questionMarks').focus()
    assert.equal(await page.locator('#propertyTotal').textContent(),'No marks yet')
    await page.context().close()
  },
  async()=>{ // The steps tick themselves off, survive a reload, and go for good with the second question
    const page=await start()
    assert.deepEqual(await done(page),[false,false,false])
    await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
    assert.deepEqual(await done(page),[true,false,false])
    await page.locator('#questionMarks').fill('2')
    assert.deepEqual(await done(page),[true,true,false])
    assert.match(await page.locator('#firstSteps li').first().innerText(),/^Done\./,'a screen reader hears it too')
    await saved(page)
    await page.reload()
    await page.locator('#firstSteps').waitFor()
    assert.deepEqual(await done(page),[true,true,false])
    await page.locator('#addQuestion').click()
    assert.equal(await visible(page,'#firstSteps'),false)
    assert.equal(await visible(page,'#questionNavigation'),true)
    await act(page,'new')
    await page.locator('#questionStatus').getByText('1 question',{exact:true}).waitFor()
    assert.equal(await visible(page,'#firstSteps'),false)
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await visible(page,'#firstSteps'),false)
    await page.context().close()
  },
  async()=>{ // They can be hidden, and Review & print ends them as well. The example changes nothing
    const page=await start()
    await act(page,'sample')
    assert.equal(await visible(page,'#firstSteps'),false)
    await act(page,'new')
    assert.equal(await visible(page,'#firstSteps'),true)
    await page.locator('#hideSteps').click()
    assert.equal(await visible(page,'#firstSteps'),false)
    assert(await page.evaluate(()=>Boolean(document.activeElement.closest('#editor'))),'writing goes on')
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await visible(page,'#firstSteps'),false)
    await page.context().close()
    const other=await start()
    await other.locator('#editor .ProseMirror').fill('What is 6 × 7?')
    await other.locator('#printBtn').click()
    await other.locator('#reviewPrint:enabled').waitFor()
    await other.locator('#backToWriting').click()
    await act(other,'new')
    // The test that was open is saved before the new, empty one takes its place.
    await other.waitForFunction(()=>!document.querySelector('#editor .ProseMirror')?.textContent)
    assert.equal(await visible(other,'#firstSteps'),false)
    await other.context().close()
  },
  async()=>{ // Teachers who already have tests are not told how to begin
    const page=await start()
    for (const text of ['ONE','TWO']) {
      await page.locator('#editor .ProseMirror').fill(text)
      await saved(page)
      await act(page,'new')
    }
    await page.evaluate(()=>localStorage.removeItem('qedraft.preferences.v1'))
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    await act(page,'new')
    assert.equal(await visible(page,'#firstSteps'),false)
    await page.context().close()
  },
  async()=>{ // Section names appear with the second section, and a closed section can never hide the only questions
    const page=await start()
    await page.locator('#editor .ProseMirror').fill('ALPHA')
    await page.locator('.outline-create .menu-trigger').click()
    await page.locator('#addSection').click()
    await page.locator('#modalBody [name=name]').fill('Part B')
    await page.locator('#modalApply').click()
    assert.deepEqual(await page.locator('.outline-section .section-name').allTextContents(),['Main section','Part B'])
    assert.equal(await page.locator('#questionTrail').textContent(),'Main section')
    await page.locator('.outline-section .section-toggle').first().click()
    assert.deepEqual(await rows(page),[])
    await page.locator('.toolbar [data-cmd=undo]').click()
    assert.equal(await page.locator('.outline-section').count(),0)
    assert.deepEqual((await rows(page)).map(([label])=>label),['ALPHA'])
    assert.equal(await page.locator('#questionTrail').textContent(),'')
    await page.context().close()
  },
  ...[[1366,768],[390,844]].map(([width,height])=>async()=>{ // Add in the list of questions adds a question, and writing goes on there
    const page=await start({viewport:{width,height}})
    await page.locator('#editor .ProseMirror').fill('ALPHA')
    const list=async()=>{if (width<951) await page.locator('[data-workspace-panel=outline]').click()}
    await list()
    const add=page.locator('.outline-create').getByRole('button',{name:'Add',exact:true})
    await add.click()
    await page.locator('#addPlainQuestion').click()
    await page.keyboard.type('BRAVO')
    await page.locator('#subquestionQuick').click()
    await page.keyboard.type('CHARLIE')
    await page.locator('#addQuestion').click()
    await page.keyboard.type('DELTA')
    await list()
    assert.deepEqual((await rows(page)).map(([label])=>label),['ALPHA','BRAVO','CHARLIE','DELTA'])
    // With the search beside it the button still says what it does.
    assert.equal(await visible(page,'#outlineSearch'),true)
    assert.equal(await add.locator('.more-label').isVisible(),true)
    await page.context().close()
  }),
  async()=>{ // A part offers its marks instead of asking for them
    const page=await start()
    await page.locator('#editor .ProseMirror').fill('ALPHA')
    await page.locator('#subquestionQuick').click()
    await page.keyboard.type('BRAVO')
    const marks=page.getByRole('button',{name:'Add marks for part a)',exact:true})
    assert.equal(await marks.textContent(),'Add marks')
    await marks.click()
    await page.keyboard.type('3')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('.part-marks:visible').textContent(),'3 marks')
    // Saving a question says where it went.
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Save to question bank…'}).click()
    await page.locator('#modalApply').click()
    await notice(page,'You can find it under Question bank.')
    // The menu in the heading is for the whole question. The part has a menu of its own.
    await page.locator('.active-part .part-actions').click()
    await page.getByRole('menuitem',{name:'Delete part…'}).click()
    assert.equal(await page.locator('#modalBody').innerText(),'Question 1 part a, “BRAVO”, will be deleted. You can undo this.')
    await page.context().close()
  },
  async()=>{ // Settings and Help have their words wherever there is room, and Help is in the settings menu on a phone
    const page=await start()
    await page.locator('#docName').fill('Grade 10 mathematics: functions, trigonometry and exact values')
    for (const [width,size] of [641,768,860,861,951,999,1000,1024,1199,1200,1440].flatMap(width=>[[width,''],[width,'largest']])) {
      await page.setViewportSize({width,height:768})
      await page.evaluate(value=>{if (value) document.documentElement.dataset.textSize=value;else delete document.documentElement.dataset.textSize},size)
      assert.equal(await visible(page,'#helpButton'),true,`Help at ${width} ${size}`)
      assert.equal(await visible(page,'.settings-help-label'),width<=860 || width>=1000,`Settings at ${width} ${size}`)
      assert((await page.locator('#docName').boundingBox()).width>=72,`the name of the test at ${width} ${size}`)
      assert.equal(await page.evaluate(()=>{
        const bar=document.querySelector('.topbar').getBoundingClientRect()
        return [...document.querySelectorAll('.top-actions button')].filter(node=>node.checkVisibility()).every(node=>node.getBoundingClientRect().right<=bar.right && node.getBoundingClientRect().left>=bar.left)
      }),true,`${width} ${size} fits`)
    }
    await page.evaluate(()=>{delete document.documentElement.dataset.textSize})
    await page.setViewportSize({width:390,height:844})
    assert.equal(await visible(page,'#helpButton'),false)
    await page.locator('#appSettings').click()
    await page.locator('#guideButton').click()
    assert.equal(await page.getByRole('heading',{name:'Using QEDraft'}).isVisible(),true)
    await page.context().close()
  },
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:3},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('A first test begins calmly, with three steps that go away for good.')
} finally {
  await browser.close()
}
