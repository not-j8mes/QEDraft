// Every way out of an equation either saves it whole, leaves nothing behind, or keeps it open and says why.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const mod=process.platform==='darwin'?'Meta':'Control'
const problems=[]
const start=async({prepare,...options}={})=>{
  const page=await browser.newPage({viewport:{width:1366,height:800},...options})
  page.setDefaultTimeout(10_000)
  page.on('pageerror',error=>problems.push(error.message))
  await prepare?.(page)
  await page.goto(origin)
  const editor=page.locator('#editor .ProseMirror'),math=page.locator('#questionEditors math-field')
  await editor.click()
  const saved=()=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
  return {page,editor,math,saved,
    problem:page.locator('#equationProblem'),
    // MathLive reports typing a moment after the key press.
    says:(id,text)=>page.waitForFunction(([id,text])=>document.getElementById(id).textContent===text,[id,text]),
    run:action=>page.evaluate(action=>document.querySelector(`[data-action=${action}]`).click(),action),
    focused:()=>page.waitForFunction(()=>document.activeElement?.matches('math-field')),
    fraction:async()=>{
      await page.locator('#quickMath').getByRole('button',{name:'Fraction'}).click()
      await page.waitForFunction(()=>document.activeElement?.matches('math-field'))
    },
    // Equations in the saved test, in order.
    stored:async()=>{
      await saved()
      return page.evaluate(()=>{
        const library=JSON.parse(localStorage.getItem('qedraft.library.v1')),found=[]
        const visit=node=>{if (node?.type?.startsWith?.('equation')) found.push(node.attrs.latex);node?.content?.forEach?.(visit)}
        for (const section of library.documents.find(item=>item.id===library.active).assessment.sections)
          for (const question of section.questions) visit(question.content)
        return found
      })
    }}
}
const full=/^\\frac\{?2\}?\{?3\}?$/
// Each of these leaves the equation while the pointer or keyboard is elsewhere.
const exits={
  'Add question':page=>page.locator('#addQuestion').click(),
  'another question':page=>page.locator('.outline-select').first().click(),
  review:page=>page.locator('#printBtn').click(),
  'test details':page=>page.locator('#assessmentSettings').click(),
  'a new test':page=>page.evaluate(()=>document.querySelector('[data-action=new]').click()),
  backup:page=>page.evaluate(()=>document.querySelector('[data-action=export]').click()),
  Word:page=>page.evaluate(()=>document.querySelector('[data-action=exportWord]').click()),
  undo:page=>page.evaluate(()=>document.querySelector('[data-action=find]').click()),
  'question menu':async page=>{
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Make a copy',exact:true}).click()
  },
  'deleting the question':async page=>{
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Delete question…'}).click()
  },
  'dragging a question':page=>page.locator('.outline-row').nth(1).dragTo(page.locator('.outline-row').first(),{targetPosition:{x:25,y:6}}),
}
const checks=[
  async()=>{ // The direct path: 2, Tab, 3, Enter makes one equation with the cursor after it
    for (const leave of ['Enter','Tab','ArrowRight','Done','blur']) {
      const {page,editor,math,fraction,stored,says}=await start()
      await page.keyboard.type('Work out ')
      await fraction()
      await page.keyboard.type('2')
      await says('equationStatus','Equation not yet saved')
      await page.keyboard.press('Tab')
      await page.keyboard.type('3')
      if (leave==='Done') await page.locator('#equationDone').click()
      else if (leave==='blur') await page.locator('#questionMarks').click()
      else for (let i=0;i<3 && await math.count();i++) await page.keyboard.press(leave)
      await math.waitFor({state:'detached'})
      const equations=await stored()
      assert.equal(equations.length,1,leave)
      assert.match(equations[0],full)
      if (leave==='blur') await editor.press('End')
      await page.keyboard.type(' now')
      assert.match(await editor.textContent(),/ now$/)
      await page.evaluate(()=>{const past=Date.now;Date.now=()=>past()+5000})
      await page.keyboard.press(mod+'+z')
      assert.equal(await editor.locator('.equation-inline').count(),1,'typing undoes first')
      await page.keyboard.press(mod+'+z')
      assert.equal(await editor.locator('.equation-inline').count(),0)
      assert.equal((await editor.textContent()).trim(),'Work out')
      await page.close()
    }
  },
  async()=>{ // An untouched template or empty equation leaves nothing, and Done says what is missing
    const {page,editor,math,fraction,problem,focused}=await start()
    await page.keyboard.type('Empty')
    for (const leave of [()=>page.keyboard.press('Enter'),()=>page.keyboard.press('Escape'),()=>page.locator('#questionMarks').click()]) {
      await editor.press('End')
      await fraction()
      await leave()
      await math.waitFor({state:'detached'})
    }
    await editor.press('End')
    await fraction()
    await page.locator('#equationDone').click()
    assert.equal(await problem.textContent(),'Fill each equation box, or choose Cancel.')
    await page.keyboard.press('Escape')
    await page.locator('#startEquation').click()
    await focused()
    await page.locator('#equationDone').click()
    assert.equal(await problem.textContent(),'Type an equation, or choose Cancel.')
    await page.locator('#addQuestion').click()
    await math.waitFor({state:'detached'})
    assert.equal(await page.locator('.outline-row').count(),2)
    assert.equal(await page.locator('#questionEditors [data-qe^=equation]').count(),0)
    await page.close()
  },
  async()=>{ // Selected text keeps its place in a template that is not finished
    const {page,editor,math,fraction,problem}=await start()
    await page.keyboard.type('Simplify x+1')
    for (let i=0;i<3;i++) await page.keyboard.press('Shift+ArrowLeft')
    // The browser reports a new selection a moment after the key press.
    await page.waitForTimeout(100)
    await fraction()
    await page.keyboard.press('Enter')
    assert.equal(await problem.textContent(),'Fill each equation box, or choose Cancel.')
    assert.equal(await math.count(),1)
    await page.locator('#equationCancel').click()
    assert.equal(await editor.textContent(),'Simplify x+1')
    assert.equal(await page.evaluate(()=>getSelection().toString()),'x+1')
    await page.close()
  },
  ...Object.entries(exits).map(([name,leave])=>async()=>{ // Half an equation stops anything that would lose it
    const {page,editor,math,fraction,problem,saved,says}=await start()
    let downloads=0
    page.on('download',()=>{downloads++})
    await page.keyboard.type('First question')
    await page.locator('#addQuestion').click()
    await page.keyboard.type('Second question ')
    await fraction()
    await page.keyboard.type('2')
    await saved()
    const before=await page.evaluate(()=>localStorage.getItem('qedraft.library.v1'))
    await leave(page)
    await page.waitForFunction(()=>document.querySelector('#equationProblem').textContent==='Fill each equation box, or choose Cancel.')
    assert.equal(await math.count(),1,name)
    assert.match(await math.evaluate(field=>field.value),/\\frac\{?2/)
    assert.equal(await page.locator('.outline-row').count(),2,name)
    assert.match(await page.locator('.outline-row').nth(1).textContent(),/Second question/)
    assert.equal(await page.locator('#modalBackdrop').evaluate(node=>node.open),false,name)
    assert.equal(await page.locator('#reviewActions').isVisible(),false)
    assert.equal(await page.locator('#setupPanel').isVisible(),false)
    await page.waitForTimeout(300)
    assert.equal(downloads,0)
    assert.equal(await page.evaluate(()=>localStorage.getItem('qedraft.library.v1')),before,name)
    const resume=page.locator('#equationResume')
    if (await resume.isVisible()) await resume.click()
    await page.waitForFunction(()=>document.activeElement?.matches('math-field'))
    assert(await problem.isVisible())
    await page.keyboard.press('Tab')
    await page.keyboard.type('3')
    await says('equationProblem','')
    await page.keyboard.press('Enter')
    await math.waitFor({state:'detached'})
    assert.equal(await editor.locator('.equation-inline').count(),1)
    await page.close()
  }),
  async()=>{ // Editing a saved equation: clearing it, cancelling, removing it and wrong LaTeX
    const {page,editor,math,problem,focused,stored,run}=await start()
    await page.keyboard.type('Solve ')
    await run('latex')
    const source=page.getByRole('textbox',{name:'LaTeX expression'})
    await source.fill(String.raw`\frac{1}{2`)
    await source.press('Enter')
    assert.match(await problem.textContent(),/A \{ or \} is missing/)
    assert.equal(await source.inputValue(),String.raw`\frac{1}{2`)
    await source.fill('x'.repeat(10_001).slice(0,10_000))
    await source.evaluate(node=>{node.value='x'.repeat(10_001)})
    await source.press('Enter')
    assert.match(await problem.textContent(),/under 10,000 characters/)
    await source.fill(String.raw`\sqrt{5}`)
    await source.press('Enter')
    assert.deepEqual(await stored(),[String.raw`\sqrt{5}`])
    const equation=editor.locator('.equation-inline')
    await equation.click()
    await focused()
    await page.keyboard.press(mod+'+a')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Enter')
    assert.match(await problem.textContent(),/^This equation is empty/)
    await page.locator('#questionMarks').click()
    await page.waitForTimeout(100)
    assert.equal(await math.count(),1)
    assert.deepEqual(await stored(),[String.raw`\sqrt{5}`])
    await page.locator('#equationCancel').click()
    assert.deepEqual(await stored(),[String.raw`\sqrt{5}`])
    // Opened from the keyboard, Escape selects it again.
    await editor.press('End')
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(()=>document.querySelector('#editor .equation-inline.ProseMirror-selectednode'))
    await page.keyboard.press('Enter')
    await focused()
    await page.keyboard.type('9')
    await page.keyboard.press('Escape')
    assert.equal(await editor.locator('.equation-inline.ProseMirror-selectednode').count(),1)
    await equation.click()
    await focused()
    await page.locator('#equationOptions').click()
    await page.locator('#equationRemove').click()
    assert.deepEqual(await stored(),[])
    assert.equal((await editor.textContent()).trim(),'Solve')
    await page.evaluate(()=>{const past=Date.now;Date.now=()=>past()+5000})
    await page.keyboard.press(mod+'+z')
    assert.deepEqual(await stored(),[String.raw`\sqrt{5}`])
    await page.close()
  },
  async()=>{ // Printing from the browser and closing the page use only what is saved
    const {page,math,fraction,saved}=await start()
    await page.locator('#previewToggle').click()
    await page.locator('#editor .ProseMirror').click()
    await page.keyboard.type('Half ')
    await fraction()
    await page.keyboard.type('7')
    await saved()
    const drawn=selector=>page.locator(selector+' [data-qe^=equation]').count()
    await page.waitForFunction(()=>document.querySelector('#printEditor [data-qe^=equation]'))
    await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')))
    assert.equal(await drawn('#printRoot'),0)
    assert.match(await page.locator('#printRoot').textContent(),/Half/)
    assert.doesNotMatch(await page.locator('#printRoot').innerHTML(),/placeholder/)
    await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
    await page.waitForFunction(()=>document.querySelector('#printEditor [data-qe^=equation]'))
    assert.equal(await math.count(),1)
    const warned=()=>page.evaluate(()=>{
      const event=new Event('beforeunload',{cancelable:true})
      window.dispatchEvent(event)
      return event.defaultPrevented
    })
    assert(await warned())
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
    assert.equal(await math.count(),1)
    assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('qedraft.library.v1')),/frac|placeholder/)
    await page.keyboard.press('Escape')
    assert.equal(await warned(),false)
    await page.close()
  },
  async()=>{ // When saving fails, a backup without the open equation is still offered, and says so
    const {page,math,fraction,run}=await start()
    await page.keyboard.type('Keep me ')
    await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}})
    await page.keyboard.type('safe ')
    await page.locator('#saveProblem').waitFor()
    await fraction()
    await page.keyboard.type('2')
    await run('export')
    const without=page.getByRole('button',{name:'Save a copy without it'})
    await without.waitFor()
    const [download]=await Promise.all([page.waitForEvent('download'),without.click()])
    const file=await download.createReadStream()
    let backup=''
    for await (const chunk of file) backup+=chunk
    assert.match(backup,/Keep me safe/)
    assert.doesNotMatch(backup,/frac|placeholder/)
    assert.equal(await math.count(),1)
    await page.close()
  },
  async()=>{ // Another tab waits while an equation is open
    const context=await browser.newContext({viewport:{width:1366,height:800}})
    const first=await context.newPage()
    await first.goto(origin)
    await first.locator('#editor .ProseMirror').click()
    await first.keyboard.type('Shared ')
    await first.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
    const second=await context.newPage()
    await second.goto(origin)
    await second.locator('#editor .ProseMirror').waitFor()
    await first.bringToFront()
    await first.locator('#startEquation').click()
    await first.locator('math-field').waitFor()
    await second.locator('#questionMarks').fill('4')
    await second.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
    await first.waitForTimeout(300)
    assert.equal(await first.locator('math-field').count(),1)
    assert.equal(await first.locator('#marksStatus').textContent(),'0 marks')
    await first.locator('#equationCancel').click()
    await first.waitForFunction(()=>document.querySelector('#marksStatus').textContent==='4 marks')
    await context.close()
  },
  async()=>{ // A slow or failed start says so, and Try again uses the same place
    let mode='fail',release
    const {page,editor,math,focused}=await start({prepare:page=>page.route(/\/(assets\/mathlive[^/]*\.js|.*mathlive.*\.m?js)/,async route=>{
      if (mode==='fail') return route.abort()
      if (mode==='wait') await new Promise(resolve=>{release=resolve})
      return route.continue()
    })})
    await page.keyboard.type('Try ')
    await page.locator('#startEquation').click()
    const again=page.locator('#appError').getByRole('button',{name:'Try again'})
    await again.waitFor()
    assert.equal(await page.locator('#startEquation').textContent(),'Equation')
    mode='wait'
    await again.click()
    await page.waitForFunction(()=>document.querySelector('#startEquation').textContent==='Loading…')
    assert.equal(await page.locator('#appError').textContent(),'')
    while (!release) await page.waitForTimeout(20)
    release()
    mode='open'
    await math.waitFor()
    await focused()
    await page.keyboard.type('5')
    await page.keyboard.press('Enter')
    assert.equal(await editor.locator('.equation-inline').count(),1)
    await page.close()
  },
  async()=>{ // Finding notation by name, and LaTeX from selected text
    const {page,editor,math,focused,run}=await start()
    const search=page.locator('#mathSearch')
    await page.locator('#moreMath').click()
    assert.equal(await page.evaluate(()=>document.activeElement.id),'mathSearch')
    await search.fill('square root')
    await page.keyboard.press('Enter')
    await focused()
    await page.keyboard.type('9')
    // Searching again with an equation open goes back to the same box.
    await page.locator('#moreMath').click()
    await search.fill('zzz')
    await page.locator('#mathTools').getByRole('button',{name:'Clear'}).click()
    assert.equal(await search.inputValue(),'')
    assert(await page.locator('#mathCategories').isVisible())
    await search.fill('theta')
    await search.press('Enter')
    assert.match(await math.evaluate(field=>field.value),/\\sqrt\{9\\theta/)
    await page.locator('#moreMath').click()
    await search.focus()
    await page.keyboard.press('Escape')
    await focused()
    await page.keyboard.press('Enter')
    await page.keyboard.type(' then ')
    await page.keyboard.type('x^2')
    for (let i=0;i<3;i++) await page.keyboard.press('Shift+ArrowLeft')
    // The browser reports a new selection a moment after the key press.
    await page.waitForTimeout(100)
    await run('latex')
    const source=page.getByRole('textbox',{name:'LaTeX expression'})
    assert.equal(await source.inputValue(),'x^2')
    await source.press('Enter')
    assert.equal(await editor.locator('.equation-inline').count(),2)
    assert.equal(await page.locator('#modalBackdrop').evaluate(node=>node.open),false)
    await page.close()
  },
  ...[[1366,800,false],[1024,768,true],[375,740,false]].map(([width,height,split])=>async()=>{ // Nothing covers the equation, and commands stay few and close
    const {page,math,focused}=await start({viewport:{width,height},hasTouch:width<500})
    if (split) {
      await page.locator('#previewToggle').click()
      // The page slides over the buttons on its way in.
      await page.waitForFunction(()=>!document.querySelector('[data-moving]'))
      await page.locator('#editor .ProseMirror').click()
    }
    const shown=await page.evaluate(()=>[...document.querySelectorAll('#editorCommands :is(button,select,input)')].filter(node=>node.checkVisibility()).length)
    // A wide panel also has room for the common text styles.
    assert(shown<=(split||width<500?14:22),`${shown} controls at ${width}`)
    const rows=await page.evaluate(()=>new Set([...document.querySelectorAll('#editorCommands :is(button,select)')]
      .filter(node=>node.checkVisibility()).map(node=>Math.round(node.getBoundingClientRect().top/12))).size)
    assert(rows<=2,`${rows} rows at ${width}`)
    const inView=selector=>page.locator(selector).evaluate(node=>{
      const box=node.getBoundingClientRect()
      return box.top>=0 && box.bottom<=innerHeight && node.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
    })
    assert(await inView('#addQuestion'))
    if (await page.locator('#quickMath').isVisible()) await page.locator('#quickMath [data-math=fraction]').click()
    else {
      await page.locator('#moreMath').click()
      await page.locator('#mathPalette [data-math=fraction]').first().click()
    }
    await focused()
    await page.keyboard.type('2')
    await page.keyboard.press('Enter')
    const clear=node=>{
      const box=node.getBoundingClientRect()
      return node.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
    }
    assert(await math.evaluate(clear),`the equation is uncovered at ${width}`)
    assert(await page.locator('#equationProblem').evaluate(clear))
    for (const id of ['equationNext','equationDone','equationCancel','equationOptions'])
      assert(await page.locator('#'+id).evaluate(clear),`${id} is uncovered at ${width}`)
    const height2=()=>page.locator('#editorCommands').evaluate(node=>node.offsetHeight)
    const before=await height2()
    await page.locator('#equationOptions').click()
    await page.locator('[data-equation-placement=block]').click()
    assert.equal(await height2(),before)
    await page.close()
  }),
]
try {
  await Promise.all(Array.from({length:3},async()=>{while (checks.length) await checks.shift()().catch(error=>problems.push(error.stack))}))
  assert.equal(problems.join('\n\n'),'')
  console.log('Equations were saved whole, dismissed cleanly or kept open at every exit.')
} finally {await browser.close()}
