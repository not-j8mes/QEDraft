import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
try {
  const page=await browser.newPage({viewport:{width:1366,height:900}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  const editor=page.locator('#editor .ProseMirror')
  await editor.fill('What is 6 × 7?')
  const name=page.locator('#docName'),notice=page.locator('#appNotice'),printed=()=>page.locator('#printEditor').textContent()
  assert.match(await page.title(),/^Untitled test/)
  const note=page.locator('.title-match')
  const setTitle=async title=>{
    if (!await note.count()) await page.locator('#assessmentSettings').click()
    await page.getByLabel('Test title text',{exact:true}).fill(title)
  }
  // A first title never replaces a name the teacher chose.
  const other=await browser.newPage()
  await other.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  await other.locator('#editor .ProseMirror').fill('What is 6 × 8?')
  await other.locator('#docName').fill('Period 1 quiz')
  await other.locator('#docName').press('Enter')
  await other.locator('#startTitle').click()
  await other.locator('#modalBody [name=title]').fill('Eights')
  await other.locator('#modalApply').click()
  assert.equal(await other.locator('#docName').inputValue(),'Period 1 quiz')
  assert.match(await other.locator('#printEditor').textContent(),/Eights/)
  await other.locator('#appNotice').getByRole('button',{name:'Rename it to match'}).click()
  assert.equal(await other.locator('#docName').inputValue(),'Eights')
  await other.close()
  // Naming a test that has no printed title offers to print it, and changes nothing until asked.
  await name.fill('Friday quiz')
  assert.equal(await page.title(),'Friday quiz')
  await name.press('Enter')
  assert.match(await notice.textContent(),/This name is not printed on the test/)
  assert.doesNotMatch(await printed(),/Friday quiz/)
  await notice.getByRole('button',{name:'Print it as the title'}).click()
  assert.match(await printed(),/Friday quiz/)
  assert.equal(await page.locator('#startTitle').isVisible(),false,'it is only offered while there is none')
  // Renaming leaves the printed title alone but says so.
  await name.fill('Period 2 quiz')
  await name.press('Enter')
  assert.match(await notice.textContent(),/printed title is still “Friday quiz”/)
  assert.match(await printed(),/Friday quiz/)
  // A new printed title never replaces a name the teacher chose.
  await setTitle('Multiplication quiz')
  assert.equal(await name.inputValue(),'Period 2 quiz')
  assert.match(await printed(),/Multiplication quiz/)
  await note.getByRole('button',{name:'Rename the test to match'}).click()
  assert.equal(await name.inputValue(),'Multiplication quiz')
  assert.equal(await page.title(),'Multiplication quiz')
  // Undo and redo take the title and the name along.
  await setTitle('Times tables')
  await note.getByRole('button',{name:'Rename the test to match'}).click()
  assert.equal(await name.inputValue(),'Times tables')
  await page.locator('#backToQuestion').click()
  await editor.click()
  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.press('ControlOrMeta+z')
  assert.equal(await page.title(),await name.inputValue())
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  assert.equal(await page.title(),'Times tables')
  // Title settings keep the offer visible for as long as the names differ.
  await page.locator('#assessmentSettings').click()
  assert.equal(await note.isVisible(),false)
  await page.getByLabel('Test title text',{exact:true}).fill('Times tables A')
  await note.waitFor()
  assert.match(await note.textContent(),/saved as “Times tables”. It prints as “Times tables A”/)
  assert.equal(await name.inputValue(),'Times tables')
  await note.getByRole('button',{name:'Print the saved name'}).click()
  assert.equal(await page.getByLabel('Test title text',{exact:true}).inputValue(),'Times tables')
  assert.equal(await note.isVisible(),false)
  const command=async action=>{await page.locator('#fileBtn').click();await page.locator(`.topbar [data-action=${action}]`).click()}
  // Equations show their source until the maths fonts are ready, so read the page once they are drawn.
  const allText=async()=>{
    await page.waitForFunction(()=>[...document.querySelectorAll('#printEditor :is(.equation-inline,.equation-block)')].every(node=>node.querySelector('.ML__latex')))
    return (await printed()).replace(/\s+/g,' ')
  }
  // Older tests with a heading keep their own title block; only its words change.
  await page.locator('#backToQuestion').click()
  await command('sample')
  await page.waitForFunction(()=>document.querySelector('#docName').value==='Functions and trigonometry')
  const before=await allText()
  await name.fill('Period 3 quiz')
  await name.press('Enter')
  await notice.getByRole('button',{name:'Change it to match'}).click()
  assert.equal(await allText(),before.replace('Functions and trigonometry','Period 3 quiz'))
  // Hand-typed title lines are never guessed at or changed.
  await command('import')
  await page.locator('#fileInput').setInputFiles(fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1.qedraft',import.meta.url)))
  await page.waitForFunction(()=>document.querySelector('#docName').value.includes('Trig'))
  const typed=await allText()
  await name.fill('Trig retest')
  await name.press('Enter')
  assert.match(await notice.textContent(),/its own printed title lines/)
  await notice.getByRole('button',{name:'Check them'}).click()
  assert.equal(await page.locator('#setupHeading').isVisible(),true)
  assert.equal(await allText(),typed)
  assert.deepEqual(errors,[])
  console.log('Page title, name offers in both directions, title settings and older title blocks passed.')
} finally {
  await browser.close()
}
