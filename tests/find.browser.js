import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
try {
  const page=await browser.newPage({viewport:{width:1366,height:900}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  const editor=page.locator('#editor .ProseMirror')
  await editor.fill('Draw a triangle.')
  for (const prompt of ['Measure one side.','Colour the triangle. Then draw another triangle.']) {
    await page.locator('#addQuestion').click()
    await page.keyboard.type(prompt)
  }
  await page.locator('.outline-select').nth(1).click()
  assert.equal(await editor.textContent(),'Measure one side.')
  const printed=()=>page.locator('#printEditor').textContent()
  const status=page.locator('.find-status')
  const apply=page.getByRole('button',{name:/^(Replace|Remove) all/})
  const open=async()=>{await editor.click();await page.keyboard.press('ControlOrMeta+f');await page.locator('[name=find]').waitFor()}

  await open()
  await page.locator('[name=find]').fill('triangle')
  assert.match(await status.textContent(),/1 of 3 matches in 2 places · Question 1/)
  assert.equal(await page.locator('.find-result').count(),3)
  assert.match(await page.locator('.find-result').nth(1).textContent(),/Question 3Colour the triangle/)
  // Enter steps to the next match and must not replace anything.
  await page.locator('[name=find]').press('Enter')
  assert.match(await status.textContent(),/2 of 3 .* · Question 3/)
  assert.match(await printed(),/Draw a triangle\..*Colour the triangle\. Then draw another triangle\./s)
  // Closing the dialog lands on the match.
  await page.getByRole('button',{name:'Done',exact:true}).click()
  assert.equal(await editor.textContent(),'Colour the triangle. Then draw another triangle.')
  assert.equal(await page.evaluate(()=>getSelection().toString()),'triangle')
  assert.equal(await editor.evaluate(node=>node.contains(document.activeElement)),true)

  await open()
  await page.locator('[name=find]').fill('triangle')
  assert.equal(await apply.textContent(),'Remove all 3')
  await page.locator('[name=replace]').fill('triangles')
  assert.equal(await apply.textContent(),'Replace all 3')
  // One replacement moves on, even when the new text contains the old.
  await page.getByRole('button',{name:'Replace',exact:true}).click()
  assert.match(await printed(),/Colour the triangles\. Then draw another triangle\./)
  assert.match(await status.textContent(),/3 of 3/)
  await page.locator('[name=find]').fill('missing words')
  assert.equal(await status.textContent(),'No matches in this test.')
  assert.equal(await apply.isDisabled(),true)
  await page.locator('[name=find]').fill('triangle')
  await page.locator('[name=replace]').fill('square')
  await apply.click()
  assert.equal(await status.textContent(),'Replaced 3 matches in 2 places. Undo reverses them together.')
  assert.equal(await page.evaluate(()=>document.activeElement.name),'find')
  await page.getByRole('button',{name:'Done',exact:true}).click()
  assert.match(await printed(),/Draw a square\..*Measure one side\..*Colour the squares\. Then draw another square\./s)
  assert.equal(await editor.textContent(),'Colour the squares. Then draw another square.')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+z')
  assert.match(await printed(),/Draw a triangle\..*Colour the triangles\. Then draw another triangle\./s)
  await page.keyboard.press('ControlOrMeta+Shift+z')
  assert.match(await printed(),/Draw a square\..*Colour the squares\./s)
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
  await page.reload()
  await editor.waitFor()
  assert.match(await printed(),/Draw a square\..*another square\./s)
  assert.deepEqual(errors,[])
  console.log('Whole-test search, named results, safe Enter key, single replacement and one-step Replace all passed.')
} finally {
  await browser.close()
}
