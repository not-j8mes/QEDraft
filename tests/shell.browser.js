// The shell at six sizes: nothing clipped or overlapping, honest panel widths, and only pages on paper.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const linked=fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1 - linked labels.qedraft',import.meta.url))
const problems=[]
const start=async options=>{
  const context=await browser.newContext({reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.addInitScript(()=>{
    window.listeners=[]
    const add=EventTarget.prototype.addEventListener
    EventTarget.prototype.addEventListener=function(type,...rest) {
      if (this.id==='propertyFields') window.listeners.push(type)
      return add.call(this,type,...rest)
    }
  })
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const run=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const visible=(page,selector)=>page.locator(selector).isVisible()
// Anything wrong with how the header fits, as text.
const fit=page=>page.evaluate(()=>{
  const found=[]
  if (document.documentElement.scrollWidth>innerWidth+1) found.push('the page scrolls sideways')
  const panel=document.querySelector('#questionPanel')
  if (!panel.checkVisibility()) return found
  const shown=[...panel.querySelectorAll('.panel-heading :is(h2,label,button,#questionPosition)')].filter(node=>node.checkVisibility())
  const edge=panel.getBoundingClientRect()
  for (const node of shown) {
    const box=node.getBoundingClientRect()
    if (box.left<edge.left-.5 || box.right>edge.right+.5) found.push((node.id||node.textContent)+' leaves the header')
    for (const other of shown) {
      if (other===node || other.contains(node) || node.contains(other)) continue
      const next=other.getBoundingClientRect()
      if (box.left<next.right-1 && next.left<box.right-1 && box.top<next.bottom-1 && next.top<box.bottom-1)
        found.push((node.id||node.textContent)+' covers '+(other.id||other.textContent))
    }
  }
  const marks=document.querySelector('#questionMarks')
  const style=getComputedStyle(marks)
  const canvas=document.createElement('canvas').getContext('2d')
  canvas.font=style.font
  const room=marks.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)
  if (canvas.measureText('9999').width+18>room+1 || canvas.measureText('Auto').width>room) found.push('marks are clipped')
  return found
})
// On wide screens the toggle of the printed page is at the far end of a header, inside it, and covers nothing.
// Its icon is at the same place whether the page is open or closed.
const toggle=page=>page.evaluate(()=>{
  const box=node=>node.getBoundingClientRect()
  const button=document.querySelector('#previewToggle'),open=button.getAttribute('aria-expanded')==='true'
  const edge=box(button),panel=box(document.querySelector(open?'#pdfPreview':'#questionPanel'))
  const header=document.querySelector(open?'.preview-heading':'#questionPanel > .panel-heading')
  const found=[]
  if (Math.abs(panel.right-edge.right-10)>.5 || edge.left<panel.left || edge.top<box(header).top || edge.bottom>box(header).bottom) found.push('the toggle is outside its header')
  for (const node of header.querySelectorAll('h2,button,input,p,#questionTrail')) {
    const other=box(node)
    if (node.checkVisibility() && other.right>edge.left+.5 && other.left<edge.right-.5 && other.top<edge.bottom-.5 && other.bottom>edge.top+.5) found.push((node.id||node.textContent)+' is under the toggle')
  }
  const icon=box(button.querySelector('svg'))
  return {found,icon:[icon.left,icon.top,icon.width]}
})
const widths=page=>page.evaluate(()=>({
  workspace:document.querySelector('#assessmentWorkspace').clientWidth,
  outline:document.querySelector('#outlinePanel').getBoundingClientRect().width,
  editor:document.querySelector('#questionPanel').getBoundingClientRect().width,
  preview:document.querySelector('#previewDrawer').getBoundingClientRect().width,
  reported:[...document.querySelectorAll('.panel-resize')].map(node=>['now','min','max'].map(key=>Number(node.getAttribute('aria-value'+key)))),
}))
try {
  const checks=[
    ...[[320,640,true],[375,740,true],[768,768,true],[951,768],[1024,768],[1366,800],[683,400]].map(([width,height,touch])=>async()=>{
      const page=await start({viewport:{width,height},hasTouch:Boolean(touch),isMobile:Boolean(touch)})
      const longTitle='A very long test name that a department might agree on for the final assessment of the year'
      for (const theme of ['light','dark']) {
        await page.evaluate(theme=>{document.documentElement.dataset.theme=theme},theme)
        assert.deepEqual(await fit(page),[],`${width} ${theme}`)
      }
      await page.locator('#docName').fill(longTitle)
      // Renaming shows a notice that can cover the buttons on a short screen.
      for (const id of ['subquestionQuick','subSubquestionQuick']) await page.evaluate(id=>document.getElementById(id).click(),id)
      assert.deepEqual(await fit(page),[],`${width} with a long name and nested part`)
      const compact=width<=950
      // One way to open the printed page in each mode.
      const openers=await page.locator('#previewToggle:visible,[data-workspace-panel=preview]:visible').count()
      assert.equal(openers,1,`${width} openers`)
      const closed=!compact && await toggle(page)
      if (closed) assert.deepEqual(closed.found,[],`${width} toggle`)
      const opener=page.locator('#previewToggle:visible,[data-workspace-panel=preview]:visible')
      await opener.focus()
      await page.keyboard.press('Enter')
      await page.locator('#pdfPreview:not([inert])').waitFor()
      if (compact) assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#outlinePanel,#questionPanel,#pdfPreview')]
        .filter(node=>node.checkVisibility({visibilityProperty:true}) && !node.closest('[inert]')).length),1)
      else {
        assert(await visible(page,'#outlinePanel') && await visible(page,'#questionPanel') && await visible(page,'#pdfPreview'))
        const {workspace,outline,editor,preview,reported}=await widths(page)
        assert(Math.abs(outline+editor+preview+40-workspace)<1,JSON.stringify({outline,editor,preview,workspace}))
        assert(Math.abs(reported[0][0]-outline)<=1 && Math.abs(reported[1][0]-preview)<=1,JSON.stringify(reported))
        const opened=await toggle(page)
        assert.deepEqual(opened.found,[],`${width} toggle with the page open`)
        assert.deepEqual(opened.icon,closed.icon,`${width} the toggle moved`)
        if (width===951) assert.deepEqual([outline,editor,preview].map(Math.round),[181,400,330])
      }
      assert.deepEqual(await fit(page),[],`${width} with the page open`)
      // The toggle closes what it opened. A page that fills the screen has a close button instead.
      if (compact) await page.locator('#closePreview').focus()
      await page.keyboard.press('Enter')
      assert.equal(await visible(page,'#pdfPreview'),false,`${width} closes`)
      assert(await opener.evaluate(node=>node===document.activeElement),`${width} focus returns to the opener`)
      await page.context().close()
    }),
    async()=>{ // Dividers reach both ends, survive a narrower window and reload, and reset
      const page=await start({viewport:{width:1366,height:800}})
      await page.locator('#previewToggle').click()
      // Each one shows a thin line while the pointer is somewhere else, in another colour under the pointer.
      const lines=()=>page.evaluate(()=>[...document.querySelectorAll('.panel-resize')].map(node=>{
        const {opacity,width,height,backgroundColor}=getComputedStyle(node,'::after')
        return {shown:node.checkVisibility()&&opacity==='1',width:parseFloat(width),height:parseFloat(height),color:backgroundColor}
      }))
      await page.mouse.move(5,5)
      const rest=await lines()
      for (const line of rest) assert(line.shown && line.width===2 && line.height===28,JSON.stringify(rest))
      // It can be picked up anywhere along the gap and a little beside it, and shows that it is held until it is let go,
      // also when the pointer has gone further than the panel can.
      for (const [name,index,edge] of [['Resize sidebar',0,-3],['Resize sidebar',0,14],['Resize printed page',1,-3],['Resize printed page',1,17]]) {
        const before=await widths(page),gap=await page.getByRole('separator',{name}).boundingBox()
        const y=edge<0?gap.y+3:gap.y+gap.height-3
        await page.mouse.move(gap.x+edge,y)
        const under=await lines()
        assert(under[index].color!==rest[index].color && under[1-index].color===rest[1-index].color,`${name} ${edge}: ${JSON.stringify(under)}`)
        await page.mouse.down()
        await page.mouse.move(gap.x+edge+(index?900:-900),y,{steps:4})
        const held=await lines(),panel=index?'preview':'outline'
        assert(held[index].height>rest[index].height && held[index].color===under[index].color,`${name} ${edge}: ${JSON.stringify(held)}`)
        const narrow=await widths(page)
        assert(Math.abs(narrow[panel]-narrow.reported[index][1])<=1,`${name} stops at its narrowest`)
        await page.mouse.move(gap.x+edge,y,{steps:4})
        await page.mouse.up()
        assert(Math.abs((await widths(page))[panel]-before[panel])<=1,`${name} comes back`)
        await page.mouse.move(5,5)
        assert.deepEqual(await lines(),rest)
      }
      const check=async()=>{
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
        const {outline,preview,editor,reported}=await widths(page)
        assert(Math.abs(reported[0][0]-outline)<=1 && Math.abs(reported[1][0]-preview)<=1,JSON.stringify({outline,preview,reported}))
        assert(editor>=399.5)
        for (const [now,least,most] of reported) assert(now>=least && now<=most)
        return {outline,preview,reported}
      }
      for (const [name,keys] of [['Resize sidebar',['ArrowLeft','ArrowRight']],['Resize printed page',['ArrowRight','ArrowLeft']]]) {
        const divider=page.getByRole('separator',{name})
        const index=name==='Resize sidebar'?0:1
        await divider.focus()
        for (const [end,key] of keys.entries()) {
          for (let press=0;press<40;press++) await page.keyboard.press(key)
          const {reported}=await check()
          assert.equal(reported[index][0],reported[index][end+1],`${name} ${key}`)
        }
      }
      const box=await page.getByRole('separator',{name:'Resize printed page'}).boundingBox()
      await page.mouse.move(box.x+3,box.y+200)
      await page.mouse.down()
      await page.mouse.move(box.x+63,box.y+200,{steps:4})
      await page.mouse.up()
      const wide=await check()
      await page.setViewportSize({width:951,height:800})
      const narrow=await check()
      assert(narrow.preview<wide.preview)
      await page.setViewportSize({width:1366,height:800})
      const again=await check()
      assert(Math.abs(again.preview-wide.preview)<1.5 && Math.abs(again.outline-wide.outline)<1)
      await page.reload()
      await page.locator('#pdfPreview:not([inert])').waitFor()
      const reloaded=await check()
      assert(Math.abs(reloaded.preview-wide.preview)<1.5)
      await page.locator('#appSettings').click()
      await page.locator('#resetWorkspace').click()
      assert.equal(await visible(page,'#pdfPreview'),false)
      assert.equal(Math.round((await widths(page)).outline),273)
      await page.context().close()
    },
    async()=>{ // Switching questions never adds another listener to the shared fields
      const page=await start({viewport:{width:1366,height:800}})
      await page.locator('#editor .ProseMirror').fill('One')
      await page.locator('#addQuestion').click()
      await page.locator('#editor .ProseMirror').fill('Two')
      const before=await page.evaluate(()=>window.listeners.length)
      for (let turn=0;turn<5;turn++) {
        await page.locator('#previousQuestion').click()
        await page.locator('#nextQuestion').click()
      }
      assert.equal(await page.evaluate(()=>window.listeners.length),before)
      assert(before<=2)
      // Dialogs start on the first field, or on the safe button when there is none.
      const focused=()=>page.evaluate(()=>document.activeElement.name||document.activeElement.id)
      await run(page,'rename')
      assert.equal(await focused(),'title')
      await page.keyboard.press('Escape')
      await run(page,'delete')
      assert.equal(await focused(),'modalCancel')
      await page.keyboard.press('Escape')
      await page.context().close()
    },
    async()=>{ // Paper holds the prepared pages and nothing else
      const page=await start({viewport:{width:1366,height:900}})
      await run(page,'import')
      await page.locator('#fileInput').setInputFiles(linked)
      await page.waitForFunction(()=>document.querySelectorAll('.outline-row').length===23)
      await page.locator('#printBtn').click()
      await page.locator('#reviewPrint:enabled').waitFor()
      await page.locator('#backToWriting').click()
      await page.locator('#previewToggle').click()
      await page.evaluate(()=>document.fonts.ready.then(()=>{}))
      await page.waitForFunction(()=>document.querySelectorAll('#sheets .sheet').length===6)
      await page.evaluate(()=>document.querySelector('#printRoot').replaceChildren())
      await page.emulateMedia({media:'print'})
      await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')))
      const paper=await page.evaluate(()=>({
        pages:document.querySelectorAll('#printRoot > .print-page').length,
        others:[...document.body.children].filter(node=>!node.matches('#printRoot,.pagination-measure') && node.getClientRects().length).map(node=>node.id||node.tagName),
        measure:getComputedStyle(document.querySelector('.pagination-measure')).visibility,
        measured:document.querySelector('.pagination-measure').textContent,
      }))
      assert.deepEqual(paper,{pages:6,others:[],measure:'hidden',measured:''})
      const pdf=await page.pdf({preferCSSPageSize:true})
      assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,6)
      await page.emulateMedia({media:'screen'})
      await page.reload()
      await page.locator('#editor .ProseMirror').waitFor()
      await page.locator('#skipLink').focus()
      assert((await page.locator('#skipLink').boundingBox()).y>=0)
      await page.keyboard.press('Enter')
      assert(await page.evaluate(()=>document.activeElement.classList.contains('ProseMirror')))
      await page.context().close()
    },
  ]
  // Three at a time, so the suite does not crowd out the others.
  await Promise.all(Array.from({length:3},async()=>{while (checks.length) await checks.shift()()}))
  assert.deepEqual(problems,[])
  console.log('Shell fit at seven sizes, panel widths, dialog focus, shared listeners and clean paper passed.')
} finally {
  await browser.close()
}
