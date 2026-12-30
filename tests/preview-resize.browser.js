// The printed page follows the width of its panel, and never grows past the zoom that was picked.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const linked=fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1 - linked labels.qedraft',import.meta.url))
const problems=[]
const frames=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done)))))
const start=async()=>{
  const context=await browser.newContext({viewport:{width:1728,height:960},reducedMotion:'reduce'})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles(linked)
  await page.waitForFunction(()=>document.querySelectorAll('.outline-row').length===23 && document.querySelectorAll('#sheets .sheet').length===6)
  await page.locator('#previewToggle').click()
  await frames(page)
  return page
}
const look=page=>page.evaluate(()=>{
  const viewport=document.querySelector('#pdfPreview .workspace'),{left,top}=viewport.getBoundingClientRect()
  const sheet=document.querySelector('#sheets .sheet').getBoundingClientRect()
  const question=document.querySelectorAll('#printEditor .question')[12].getBoundingClientRect()
  return {panel:viewport.clientWidth,percent:document.querySelector('#zoomValue').textContent,slider:document.querySelector('#zoomSlider').value,
    drawn:Math.round(sheet.width/816*100),left:sheet.left-left,right:left+viewport.clientWidth-sheet.right,scroll:viewport.scrollTop,
    line:(question.top-top)/(sheet.width/816),pressed:['fitPreview','fitPage'].filter(id=>document.getElementById(id).ariaPressed==='true')}
})
const pick=async(page,zoom)=>{await page.locator('#zoomSlider').fill(String(zoom));await frames(page)}
const scrollTo=async(page,top)=>{await page.evaluate(top=>{document.querySelector('#pdfPreview .workspace').scrollTop=top},top);await frames(page)}
// Holds the divider and returns a function that moves it, so that the page can be looked at before it is let go.
const hold=async page=>{
  const box=await page.locator('.panel-resize[data-panel=editor]').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  return async by=>{await page.mouse.move(x+by,y,{steps:6});await frames(page);return look(page)}
}
const whole=(at,name)=>{
  assert(at.left>=12 && at.right>=12,`${name}: the whole width shows, ${JSON.stringify(at)}`)
  assert.equal(at.percent,at.slider+'%',name)
  assert.equal(at.drawn+'%',at.percent,`${name}: the number is the size that is drawn`)
}

const checks=[
  async()=>{ // A picked zoom is the largest the page gets
    const page=await start()
    await pick(page,59)
    await scrollTo(page,2400)
    const before=await look(page)
    whole(before,'picked')
    const move=await hold(page)
    for (const by of [90,150,190]) {
      const at=await move(by)
      whole(at,`held at ${by}`)
      assert(at.drawn<59 && at.right<15,`${by}: as large as fits, ${JSON.stringify(at)}`)
      assert(Math.abs(at.line-before.line)<6,`${by}: the same line stays at the top, ${at.line} ${before.line}`)
      assert.deepEqual(at.pressed,[])
    }
    const wide=await move(-150)
    assert.equal(wide.percent,'59%')
    assert.equal(wide.scroll,before.scroll)
    await move(150)
    await page.mouse.up()
    await frames(page)
    const left=await look(page)
    whole(left,'let go')
    // The next change starts from what is shown.
    await page.locator('#zoomMinus').click()
    await frames(page)
    assert.equal((await look(page)).drawn,left.drawn-10)
    await page.context().close()
  },
  async()=>{ // Zoomed in on purpose, it stays that way until the panel is wide enough to show all of it
    const page=await start()
    await pick(page,75)
    const move=await hold(page)
    for (const by of [60,150]) assert.equal((await move(by)).percent,'75%')
    whole(await move(-220),'wide enough')
    const at=await move(100)
    whole(at,'narrow again')
    assert(at.drawn<75)
    await page.mouse.up()
    await page.context().close()
  },
  async()=>{ // Fit width follows a drag as it happens, and is still pressed
    const page=await start()
    await scrollTo(page,2400)
    const before=await look(page),move=await hold(page)
    for (const by of [-120,140]) {
      const at=await move(by)
      whole(at,`fitted at ${by}`)
      assert(at.right<15)
      assert(Math.abs(at.line-before.line)<6)
      assert.deepEqual(at.pressed,['fitPreview'])
    }
    await page.mouse.up()
    await frames(page)
    // Letting go lays the pages out again, and the size is where everything else looks for it.
    const drawn=await look(page)
    const sizes=await page.evaluate(()=>[document.documentElement,document.querySelector('#pdfPreview .workspace')].map(node=>node.style.getPropertyValue('--zoom')))
    assert(Math.abs(Number(sizes[0])*100-drawn.drawn)<=.5,sizes[0])
    assert.equal(sizes[1],'')
    await page.context().close()
  },
  async()=>{ // The keys, the window and the sidebar change the width too
    const page=await start()
    await pick(page,59)
    await page.locator('.panel-resize[data-panel=editor]').focus()
    for (let press=0;press<8;press++) await page.keyboard.press('ArrowRight')
    await frames(page)
    const narrow=await look(page)
    whole(narrow,'keys')
    assert(narrow.drawn<59)
    for (let press=0;press<8;press++) await page.keyboard.press('ArrowLeft')
    await frames(page)
    assert.equal((await look(page)).percent,'59%')
    for (const width of [1200,390]) {
      await page.setViewportSize({width,height:844})
      await frames(page)
      const at=await look(page)
      whole(at,`window ${width}`)
      assert(at.drawn<59)
    }
    await page.setViewportSize({width:1728,height:960})
    await frames(page)
    assert.equal((await look(page)).percent,'59%')
    await page.context().close()
  },
  async()=>{ // Closing the page, the full screen and Review give back the picked zoom, or as much of it as fits
    const page=await start()
    await pick(page,59)
    await scrollTo(page,1800)
    const before=await look(page)
    const move=await hold(page)
    await move(150)
    await page.mouse.up()
    await frames(page)
    const narrow=await look(page)
    const same=async name=>{
      await frames(page)
      const at=await look(page)
      assert.equal(at.percent,narrow.percent,name)
      assert(Math.abs(at.scroll-narrow.scroll)<2,`${name}: ${at.scroll} ${narrow.scroll}`)
    }
    await page.locator('#previewToggle').click()
    await page.locator('#previewToggle').click()
    await same('opened again')
    await page.mouse.move(700,500)
    await page.locator('#expandPreview').click()
    await frames(page)
    await pick(page,120)
    await page.locator('#expandPreview').click()
    await page.waitForFunction(()=>!document.querySelector('.preview-expanded'))
    await same('back from full screen')
    await page.locator('#printBtn').click()
    await page.locator('#backToWriting').click()
    await same('back from Review')
    // A window made narrower while the page was closed still shows all of it.
    await page.locator('#previewToggle').click()
    await page.setViewportSize({width:1100,height:960})
    await page.locator('#previewToggle').click()
    await frames(page)
    whole(await look(page),'opened in a narrower window')
    await page.setViewportSize({width:1728,height:960})
    await frames(page)
    const again=await hold(page)
    assert.equal((await again(-200)).percent,before.percent)
    await page.mouse.up()
    await page.context().close()
  },
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:3},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('The printed page shrinks and grows with its panel, up to the zoom that was picked.')
} finally {
  await browser.close()
}
