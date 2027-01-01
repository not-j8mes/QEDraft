import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {setPartMarks} from './item-controls.js'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const mod=process.platform==='darwin'?'Meta':'Control'
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const problems=[],failures=[]
async function check(name,options,test) {
  const context=await browser.newContext({viewport:{width:1366,height:850},...options})
  context.setDefaultTimeout(10_000)
  const page=await context.newPage()
  page.on('pageerror',error=>problems.push(name+': '+error.message))
  try {
    await page.goto(origin)
    const editor=page.locator('#editor .ProseMirror')
    await editor.waitFor()
    // Quick changes join into one undo step. Let a second pass at every look at the clock, so each is its own.
    await page.evaluate(()=>{const now=Date.now;let passed=0;Date.now=()=>now()+(passed+=1000)})
    await editor.click()
    await test(page,{editor,
      act:action=>page.evaluate(action=>document.querySelector(`[data-action="${action}"]`).click(),action),
      undo:()=>page.evaluate(()=>document.querySelector('[data-cmd=undo]').click()),
      redo:()=>page.evaluate(()=>document.querySelector('[data-cmd=redo]').click()),
      prompts:()=>page.locator('#outlineItems .outline-select').allInnerTexts(),
    })
  } catch (error) {failures.push(`${name}: ${error.message}`)}
  finally {await context.close()}
}
const apply=page=>page.locator('#modalApply').click()
const objects={
  picture:['image','img[alt]',page=>page.locator('#fileInput').setInputFiles({name:'a.png',mimeType:'image/png',buffer:pixel})],
  table:['table','table',apply],
  graph:['graph','.diagram',apply],
  'coordinate plane':['plane','.diagram',apply],
  triangle:['geometry','.diagram',apply],
  'answer line':['answerline','.working-space'],
  'graph paper':['graphpaper','.working-space'],
  'working space':['working','.working-space',apply],
  'page break':['pagebreak','[data-page-break], .page-break'],
}
const tests=Object.entries(objects).map(([name,[action,selector,confirm]])=>()=>check('inserting a '+name,{},async(page,{editor,act,undo,redo})=>{
  const count=()=>editor.locator(selector).count()
  const waitFor=number=>page.waitForFunction(([selector,number])=>document.querySelectorAll('#editor .ProseMirror '+selector.split(', ').join(', #editor .ProseMirror ')).length===number,[selector,number])
  const insert=async number=>{await act(action);await confirm?.(page);await waitFor(number)}
  const text=async()=>(await editor.innerText()).replace(/\s+/g,'')
  await page.keyboard.type('Before')
  await insert(1)
  const inserted=await text()
  await page.keyboard.type('X')
  assert.equal(await count(),1,'typing keeps it')
  assert.match(await text(),/^Before.*X/)
  const typed=await text()
  await undo();assert.equal(await text(),inserted);assert.equal(await count(),1)
  await undo();await waitFor(0);assert.equal(await text(),'Before')
  await redo();await waitFor(1);await redo();assert.equal(await text(),typed)
  if (name==='table') await page.keyboard.press(mod+'+End')
  await insert(2)
}))
tests.push(
  ()=>check('undo after deleting a part and changing settings',{},async(page,{act,undo,redo,prompts})=>{
    await page.keyboard.type('Whole question')
    for (const part of ['First part','Second part']) {
      await page.locator('#subquestionQuick').click()
      await page.keyboard.type(part)
    }
    const before=await prompts()
    assert.equal(before.length,3)
    await page.locator('#outlineItems .outline-select').nth(1).click({button:'right'})
    await page.getByRole('menuitem',{name:/^Delete/}).click()
    if (await page.locator('#modalBackdrop').evaluate(node=>node.open)) await apply(page)
    await page.waitForFunction(()=>document.querySelectorAll('#outlineItems .outline-select').length===2)
    await undo()
    assert.deepEqual(await prompts(),before)
    await redo()
    assert.equal((await prompts()).length,2)
    await undo()
    await page.locator('#assessmentSettings').click()
    await page.locator('[data-assessment-editor=layout]').click()
    const paper=page.locator('#setupPanel [name=paper]')
    const [first,second]=await paper.locator('option').evaluateAll(options=>options.map(option=>option.value))
    assert.equal(await paper.inputValue(),first)
    await paper.selectOption(second)
    assert.match(await page.locator('.statusbar, footer').first().innerText(),new RegExp(second))
    await undo()
    assert.match(await page.locator('.statusbar, footer').first().innerText(),new RegExp(first))
    assert.deepEqual(await prompts(),before)
    await act('new')
  }),
  ()=>check('blank, zero and decimal marks, and parts that disagree',{},async(page)=>{
    const marks=page.locator('#questionMarks'),total=page.locator('#marksStatus')
    await page.keyboard.type('Solve')
    await marks.fill('2.5');assert.equal(await total.textContent(),'2.5 marks')
    await marks.fill('0');assert.equal(await total.textContent(),'0 marks')
    await marks.fill('');assert.equal(await total.textContent(),'0 marks')
    await marks.fill('5')
    await page.locator('#subquestionQuick').click()
    await page.keyboard.type('Part')
    await setPartMarks(page,'a)','1.5')
    assert.equal(await marks.inputValue(),'5')
    assert.equal(await total.textContent(),'5 marks')
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:not([disabled])').waitFor()
    assert.match(await page.locator('#reviewSummary').innerText(),/1\.5/)
  }),
  // 200% zoom gives a 1366 px wide window 683 px of room, and an on-screen keyboard leaves about 400 px of height.
  ...[['200% zoom',{viewport:{width:683,height:400},deviceScaleFactor:2}],
    ['an on-screen keyboard',{viewport:{width:375,height:400},hasTouch:true}],
    ['high contrast and reduced motion',{forcedColors:'active',reducedMotion:'reduce'}]].map(([name,options])=>()=>check(name,options,async(page,{editor})=>{
    await page.keyboard.type('Typed text stays in view')
    const inside=locator=>locator.evaluate(node=>{
      const box=node.getBoundingClientRect(),hit=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)
      return box.top>=0 && box.bottom<=innerHeight && box.left>=0 && box.right<=innerWidth && (node.contains(hit)||hit?.contains(node))
    })
    assert(await inside(editor.locator('p').first()),'The line being typed can be seen')
    assert(await inside(page.locator('#printBtn')),'Review & print can be reached')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Nothing runs off the side')
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:not([disabled])').waitFor()
    assert(await inside(page.locator('#reviewPrint')),'Print can be reached')
    if (options.forcedColors) {
      await page.locator('#backToWriting').click()
      await page.locator('#printBtn').focus()
      await page.keyboard.press('Tab')
      const outline=await page.evaluate(()=>{const {outlineStyle,outlineWidth}=getComputedStyle(document.activeElement);return outlineStyle!=='none' && parseFloat(outlineWidth)>=1})
      assert(outline,'The focused control has an outline')
      assert(await page.evaluate(()=>document.getAnimations().every(item=>item.effect.getTiming().duration<=1)),'Nothing moves')
    }
  })),
)
try {
  await Promise.all(Array.from({length:4},async()=>{while (tests.length) await tests.shift()()}))
  assert.deepEqual(failures,[])
  assert.deepEqual(problems,[])
  console.log('Edge cases passed.')
} finally {
  await browser.close()
}
