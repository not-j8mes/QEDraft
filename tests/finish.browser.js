// The finish: the app has an icon and a name, undo is a word where there is room, and the main buttons look alike.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const history=page=>page.locator('.history-tools .insert-label').evaluateAll(labels=>labels.map(label=>label.checkVisibility()))

const checks=[
  async()=>{ // The tab has an icon, and it is a picture
    const page=await start()
    const address=await page.locator('link[rel=icon]').evaluate(link=>link.href)
    const icon=await page.request.get(address)
    assert.equal(icon.status(),200)
    assert.match(icon.headers()['content-type'],/svg/)
    assert(await page.evaluate(src=>new Promise(done=>{const image=new Image();image.onload=()=>done(image.naturalWidth>0);image.onerror=()=>done(false);image.src=src}),address))
    // The tab still has the name of the test, which is also the name of a PDF.
    assert.equal(await page.title(),await page.locator('#docName').inputValue())
    await page.context().close()
  },
  async()=>{ // The whole name shows where the bar has room, and the name of a test always keeps its place
    const page=await start()
    const whole=()=>page.locator('.brand-rest').isVisible()
    await page.locator('#docName').fill('Grade 10 mathematics: functions, trigonometry and exact values')
    for (const [width,size,expected] of [[1440,'',true],[1280,'',true],[1279,'',false],[1366,'largest',false],[1440,'largest',true],[390,'',false]]) {
      await page.setViewportSize({width,height:800})
      await page.evaluate(value=>{if (value) document.documentElement.dataset.textSize=value;else delete document.documentElement.dataset.textSize},size)
      assert.equal(await whole(),expected,`${width} ${size}`)
      const [name,actions,bar]=await Promise.all(['#docName','.top-actions','.topbar'].map(selector=>page.locator(selector).boundingBox()))
      assert(name.width>=72,`the name has ${name.width} at ${width} ${size}`)
      if (width>860) assert(name.x+name.width<=actions.x,`nothing overlaps at ${width} ${size}`)
      assert(actions.x+actions.width<=bar.x+bar.width+1)
    }
    assert.equal(await page.getByRole('heading',{name:'QEDraft',exact:true}).count(),1)
    await page.context().close()
  },
  async()=>{ // Undo and redo are words on a wide panel and pictures on a narrow one, with one name for both
    const page=await start()
    assert.deepEqual(await history(page),[true,true])
    const undo=page.locator('#textTools').getByRole('button',{name:'Undo',exact:true})
    await page.locator('#editor .ProseMirror').click()
    await page.keyboard.type('What is 6 × 7?')
    await undo.click()
    assert.equal(await page.locator('#editor .ProseMirror').textContent(),'')
    await page.locator('#textTools').getByRole('button',{name:'Redo',exact:true}).click()
    assert.equal(await page.locator('#editor .ProseMirror').textContent(),'What is 6 × 7?')
    await page.locator('#previewToggle').click()
    assert.deepEqual(await history(page),[false,false])
    assert.equal(await undo.locator('svg').isVisible(),true)
    await page.context().close()
  },
  async()=>{ // Every main button has the same shape and colour
    const page=await start()
    const look=selector=>page.locator(selector).evaluate(node=>{
      const {borderTopLeftRadius,backgroundColor,backgroundImage,color}=getComputedStyle(node)
      return [borderTopLeftRadius,backgroundColor,backgroundImage,color].join(' ')
    })
    const shape=await look('#addQuestion')
    await page.locator('#startEquation').click()
    await page.locator('#editor math-field').waitFor()
    assert.equal(await look('#equationDone'),shape)
    await page.locator('#equationCancel').click()
    await page.evaluate(()=>document.querySelector('#assessmentSettings').click())
    assert.equal(await look('#backToQuestion'),shape)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await look('#reviewPrint'),shape)
    await page.context().close()
  },
]
try {
  await Promise.all(checks.map(check=>check()))
  assert.deepEqual(problems,[])
  console.log(`${checks.length} checks of the finish passed.`)
} finally {
  await browser.close()
}
