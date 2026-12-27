import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const mod=process.platform==='darwin'?'Meta':'Control'
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const errors=[]
const failures=[]
async function check(name,run) {
  const context=await browser.newContext({viewport:{width:1366,height:850}})
  const page=await context.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  try {
    await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
    const editor=page.locator('#editor .ProseMirror')
    await editor.waitFor()
    await editor.click()
    const tools={
      editor,
      type:text=>page.keyboard.type(text),
      // Undo joins typing that happens within 800 ms, so wait to start a new step.
      settle:()=>page.waitForTimeout(900),
      undo:()=>page.keyboard.press(mod+'+z'),
      redo:()=>page.keyboard.press(mod+'+Shift+z'),
      act:action=>page.evaluate(action=>document.querySelector(`[data-action="${action}"]`).click(),action),
      count:selector=>page.locator('#questionEditors '+selector).count(),
    }
    tools.picture=async name=>{
      await tools.act('image')
      await page.locator('#fileInput').setInputFiles({name,mimeType:'image/png',buffer:pixel})
      await page.locator(`#questionEditors img[alt="${name}"]`).waitFor()
    }
    await run(page,tools)
  } catch (error) {failures.push(`${name}: ${error.message}`)}
  finally {await context.close()}
}
try {
  const checks=[
    ()=>check('typing after a picture',async(page,{editor,type,picture,count})=>{
      await type('Look:');await picture('a.png');await type('caption')
      assert.equal(await count('img[alt="a.png"]'),1)
      assert.equal(await editor.textContent(),'Look:caption')
    }),
    ()=>check('two pictures in a row',async(page,{type,picture,count})=>{
      await type('Look:');await picture('a.png');await picture('b.png')
      assert.equal(await count('img[alt="a.png"]'),1)
      assert.equal(await count('img[alt="b.png"]'),1)
    }),
    ()=>check('inserting while an object is selected',async(page,{type,picture,act,count})=>{
      await type('Look:');await picture('a.png')
      await page.locator('#questionEditors img[alt="a.png"]').click()
      await page.locator('#selectionTools').waitFor()
      await act('answerline')
      assert.equal(await count('img[alt="a.png"]'),1)
      assert.equal(await count('.working-space'),1)
    }),
    ()=>check('typing after a diagram, then editing it',async(page,{type,act,count})=>{
      await type('Graph:');await act('plane');await page.locator('#modalApply').click();await type('caption')
      assert.equal(await count('.diagram'),1)
      await page.locator('#questionEditors .diagram').dblclick()
      await page.locator('#modalBody [name=label]').fill('Edited')
      await page.locator('#modalApply').click()
      assert.equal(await count('.diagram'),1)
      assert.match(await page.locator('#questionEditors .diagram').textContent(),/Edited/)
    }),
    ()=>check('typing after answer lines and graph paper',async(page,{editor,type,act,count})=>{
      await type('Q:');await act('answerline');await type('one');await act('graphpaper');await type('two')
      assert.equal(await count('.working-space'),2)
      assert.equal(await editor.textContent(),'Q:onetwo')
    }),
    ()=>check('typing after an object in a table cell',async(page,{type,act,undo,count})=>{
      await act('table');await page.locator('#modalApply').click()
      await type('cell');await act('answerline');await type('note')
      assert.equal(await count('.working-space'),1)
      assert.equal(await page.locator('#questionEditors th').first().textContent(),'cellnote')
      assert.equal(await page.locator('#questionEditors th').nth(1).textContent(),'')
    }),
    ()=>check('inserting a mark total while a picture is selected',async(page,{type,picture,act,count})=>{
      await type('Look:');await picture('a.png')
      await page.locator('#questionEditors img[alt="a.png"]').click()
      await page.locator('#selectionTools').waitFor()
      await act('total')
      assert.equal(await count('img[alt="a.png"]'),1)
      assert.equal(await count('[data-qe=totalMarks]'),1)
    }),
    ()=>check('inserting in the middle of text',async(page,{editor,type,act,count})=>{
      await type('beforeafter')
      for (let i=0;i<5;i++) await page.keyboard.press('ArrowLeft')
      // The browser reports cursor moves a moment after the key press.
      await page.waitForTimeout(100)
      await act('answerline');await type('X')
      assert.equal(await count('.working-space'),1)
      assert.equal(await editor.textContent(),'beforeXafter')
    }),
    ()=>check('undo keeps the cursor at the end',async(page,{editor,type,settle,undo,redo})=>{
      await type('What is 6 x 7');await settle();await type(' equal to');await settle();await undo()
      await type('?')
      assert.equal(await editor.textContent(),'What is 6 x 7?')
      await undo();await undo();await redo();await type('!')
      assert.equal(await editor.textContent(),'What is 6 x 7!')
    }),
    ()=>check('undo returns to a mid-text edit',async(page,{editor,type,settle,undo})=>{
      await type('hello world');await settle();await page.keyboard.press('Home')
      for (let i=0;i<5;i++) await page.keyboard.press('ArrowRight')
      await type('X');await undo();await type('Z')
      assert.equal(await editor.textContent(),'helloZ world')
    }),
    ()=>check('undo after switching questions',async(page,{editor,type,settle,undo})=>{
      await type('first');await settle();await type(' more');await settle()
      await page.locator('#addQuestion').click();await type('second');await settle()
      await undo();await undo();await undo();await type('!')
      assert.equal(await editor.textContent(),'first!')
      assert.equal(await page.locator('#questionStatus').textContent(),'1 question')
    }),
    ()=>check('undo after inserting an object',async(page,{editor,type,settle,act,undo,count})=>{
      await type('Q');await settle();await act('answerline');await settle();await type('note');await undo()
      assert.equal(await count('.working-space'),1)
      await undo();await type('!')
      assert.equal(await count('.working-space'),0)
      assert.equal(await editor.textContent(),'Q!')
    }),
  ]
  // A page that stalls in the middle of a word makes two undo steps of it, so only a few run at once.
  await Promise.all(Array.from({length:3},async()=>{while (checks.length) await checks.shift()()}))
  assert.deepEqual(failures,[])
  assert.deepEqual(errors,[])
  console.log('Inserted objects survive typing, and undo returns the cursor to the edit.')
} finally {await browser.close()}
