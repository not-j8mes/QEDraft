// The one button that opens and closes the printed page, and the movement between the two.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const linked=fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1 - linked labels.qedraft',import.meta.url))
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles(linked)
  await page.waitForFunction(()=>document.querySelectorAll('.outline-row').length===23 && document.querySelectorAll('#sheets .sheet').length===6)
  return page
}
const settled=page=>page.waitForFunction(()=>!document.querySelector('[data-moving]'))
const state=page=>page.evaluate(()=>{
  const toggle=document.querySelector('#previewToggle')
  return {
    open:document.querySelector('#assessmentWorkspace').dataset.preview==='shown',
    full:Boolean(document.querySelector('.preview-expanded')),
    focused:document.activeElement===toggle,
    expanded:toggle.getAttribute('aria-expanded'),tooltip:toggle.title,name:toggle.getAttribute('aria-label'),controls:toggle.getAttribute('aria-controls'),
  }
})
const toggled=open=>({open,full:false,focused:true,expanded:String(open),tooltip:open?'Hide preview':'Show preview',name:'Preview',controls:'pdfPreview'})
const place=page=>page.evaluate(()=>({page:document.querySelector('#previewPage').value,zoom:document.querySelector('#zoomValue').textContent,
  top:Math.round(document.querySelector('#pdfPreview .workspace').scrollTop)}))
const pick=(page,row)=>page.locator('.outline-row .outline-select').nth(row).click()

const checks=[
  async()=>{ // Two clicks in one place, on the icon or on the word, undo each other. So do two keys.
    const page=await start()
    for (const x of [1331,1285]) for (const pause of [350,60]) {
      await page.mouse.move(x,96)
      await page.mouse.down()
      await page.mouse.up()
      assert.deepEqual(await state(page),toggled(true),`${x} opens`)
      await page.waitForTimeout(pause)
      await page.mouse.down()
      await page.mouse.up()
      assert.deepEqual(await state(page),toggled(false),`${x} closes after ${pause} ms`)
      await settled(page)
    }
    for (const [key,open] of [['Enter',true],['Space',false],['Enter',true]]) {
      await page.keyboard.press(key)
      assert.deepEqual(await state(page),toggled(open),key)
    }
    await settled(page)
    // A pointer that has moved reaches the button that took the word's place.
    await page.keyboard.press('Enter')
    await settled(page)
    await page.mouse.click(1285,96)
    await settled(page)
    await page.mouse.move(1290,130,{steps:3})
    await page.locator('#expandPreview').click()
    assert.equal((await state(page)).full,true)
    await page.context().close()
  },
  async()=>{ // It looks like the button that hides the sidebar
    const page=await start({reducedMotion:'reduce'})
    await page.locator('#previewToggle').click()
    const look=id=>page.locator(id).evaluate(node=>{
      const style=getComputedStyle(node),icon=node.querySelector('svg')
      return [node.offsetWidth,node.offsetHeight,icon.getBoundingClientRect().width,getComputedStyle(icon).strokeWidth,
        style.color,style.backgroundColor,style.boxShadow,style.borderRadius,style.outline,style.outlineOffset]
    })
    for (const [name,act] of [['at rest',()=>page.locator('body').click({position:{x:2,y:2}})],['hovered',id=>page.locator(id).hover()],
      ['focused',async id=>{await page.mouse.move(5,5);await page.locator(id).focus();await page.keyboard.press('Shift')}]]) {
      const seen=[]
      for (const id of ['#closeOutline','#previewToggle']) {
        await act(id)
        seen.push(await look(id))
      }
      assert.deepEqual(seen[1],seen[0],name)
    }
    await page.context().close()
  },
  async()=>{ // Open or closed is remembered, and a new visit starts there without moving
    const page=await start()
    await page.addInitScript(()=>new MutationObserver(()=>{window.moved ||= Boolean(document.querySelector('[data-moving]'))})
      .observe(document,{subtree:true,childList:true,attributes:true}))
    for (const open of [true,false]) {
      await page.locator('#previewToggle').click()
      await settled(page)
      await page.reload()
      await page.locator('#editor .ProseMirror').waitFor()
      assert.equal((await state(page)).open,open)
      assert(!await page.evaluate(()=>window.moved))
    }
    await page.context().close()
  },
  async()=>{ // Opening again shows the same page, at the same size and place
    const page=await start()
    await page.locator('#previewToggle').click()
    await settled(page)
    for (const zoomed of [false,true]) {
      if (zoomed) await page.locator('#zoomPlus').click()
      await page.locator('#previewPage').selectOption('4')
      await page.evaluate(()=>{document.querySelector('#pdfPreview .workspace').scrollTop+=137})
      await page.waitForFunction(()=>document.querySelector('#previewPage').value==='4')
      const before=await place(page)
      for (let turn=0;turn<2;turn++) {
        await page.locator('#previewToggle').click()
        await settled(page)
      }
      await page.waitForFunction(top=>Math.abs(document.querySelector('#pdfPreview .workspace').scrollTop-top)<2,before.top)
      assert.deepEqual(await place(page),before)
    }
    await page.context().close()
  },
  async()=>{ // Show on page opens the page at the question, wherever the page was left and whatever the window did since
    const page=await start()
    const top=()=>page.evaluate(()=>{
      const id=document.querySelector('.outline-row[aria-current=true]').dataset.question
      const node=document.querySelector(`#printEditor [data-question-id="${CSS.escape(id)}"]`),viewport=node.closest('.workspace')
      return node.getBoundingClientRect().top-viewport.getBoundingClientRect().top
    })
    for (const [row,width] of [[18,1366],[2,1366],[18,1500]]) {
      await page.setViewportSize({width,height:768})
      await pick(page,row)
      await page.locator('#locateQuestion').click()
      await settled(page)
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      const found=await top()
      assert(found>=0 && found<300,`row ${row} at ${width}: ${found}`)
      await page.locator('#previewToggle').click()
      await settled(page)
    }
    await page.context().close()
  },
  async()=>{ // One movement: the gap stays, the page keeps its size, and the tools change once
    for (const width of [1366,1024]) {
      const page=await start({viewport:{width,height:768}})
      for (const opening of [true,false]) {
        const frames=await page.evaluate(()=>new Promise(done=>{
          const box=selector=>document.querySelector(selector).getBoundingClientRect()
          const list=[]
          const look=()=>list.push({edge:box('#questionPanel').right,left:box('#questionPanel').left,page:box('#pdfPreview').left,sidebar:box('#outlinePanel').right,
            size:document.querySelector('#pdfPreview').clientWidth+' '+box('#sheets > *').width,icon:box('#previewToggle svg').left,
            tools:[...document.querySelectorAll('#editorCommands button,#editorCommands .insert-label')].map(node=>Number(node.getClientRects().length>0)).join('')})
          document.querySelector('#previewToggle').click()
          const next=()=>{
            if (!document.querySelector('[data-moving]')) return done(list)
            look()
            requestAnimationFrame(next)
          }
          requestAnimationFrame(next)
        }))
        const name=`${width} ${opening?'opening':'closing'}`
        assert(new Set(frames.map(({edge})=>Math.round(edge))).size>3,`${name} moves: ${frames.length}`)
        for (const [index,frame] of frames.entries()) {
          assert(Math.abs(frame.page-frame.edge-10)<1,`${name} gap ${frame.page-frame.edge}`)
          assert(Math.abs(frame.left-frame.sidebar-10)<1,`${name} gap beside the sidebar ${frame.left-frame.sidebar}`)
          if (index) assert((frame.edge-frames[index-1].edge)*(opening?-1:1)>-.5,`${name} goes one way`)
        }
        assert.equal(new Set(frames.slice(1).map(({size})=>size)).size,1,`${name} the page changes size`)
        assert.equal(new Set(frames.map(({tools})=>tools)).size,1,`${name} the tools change on the way`)
        assert.equal(new Set(frames.map(({icon})=>icon)).size,1,`${name} the toggle moves`)
      }
      await page.context().close()
    }
  },
  async()=>{ // The header and the words are where they were when the movement starts, and where they belong when it ends
    const page=await start()
    const spots=()=>page.evaluate(()=>Object.fromEntries(['#questionTrail','#questionMarksField','.question-navigation','#questionActions','#startEquation','#diagramMenuToggle','#insertMenuToggle','#questionEditors .ProseMirror']
      .map(selector=>{const box=document.querySelector(selector).getBoundingClientRect();return [selector,[Math.round(box.left),Math.round(box.top)]]})))
    for (const name of ['opening','closing']) {
      const before=await spots()
      await page.evaluate(()=>{
        document.querySelector('#previewToggle').click()
        for (const animation of document.getAnimations()) {animation.pause();animation.currentTime=0}
      })
      const first=await spots()
      for (const key in before) for (const axis of [0,1]) assert(Math.abs(first[key][axis]-before[key][axis])<=1,`${name}: ${key} jumps from ${before[key]} to ${first[key]}`)
      await page.evaluate(()=>{for (const animation of document.getAnimations()) animation.finish()})
      await settled(page)
    }
    await page.context().close()
  },
  async()=>{ // Turning back in the middle goes on from there
    const page=await start()
    const {middle,turned}=await page.evaluate(async()=>{
      const edge=()=>document.querySelector('#questionPanel').getBoundingClientRect().right
      document.querySelector('#previewToggle').click()
      for (const animation of document.getAnimations()) {animation.pause();animation.currentTime=60}
      const middle=edge()
      document.querySelector('#previewToggle').click()
      return {middle,turned:edge()}
    })
    assert(middle<1300 && middle>950,String(middle))
    assert(Math.abs(turned-middle)<2,`${middle} ${turned}`)
    await settled(page)
    assert.equal((await state(page)).open,false)
    await page.context().close()
  },
  async()=>{ // People who ask for less motion see none
    const page=await start({reducedMotion:'reduce'})
    assert.deepEqual(await page.evaluate(()=>{
      document.querySelector('#previewToggle').click()
      return [Boolean(document.querySelector('[data-moving]')),document.getAnimations().length,document.querySelector('#pdfPreview').checkVisibility({visibilityProperty:true})]
    }),[false,0,true])
    await page.context().close()
  },
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:3},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('The preview toggle stays in place, and the printed page opens and closes in one movement.')
} finally {
  await browser.close()
}
