import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  await page.locator('#editor .ProseMirror').waitFor()
  await page.locator('#fileBtn').click()
  await page.locator('[data-action=sample]').first().click()
  await page.locator('#previewToggle').click()
  const preview=page.locator('#printEditor')
  await preview.locator('.equation-inline .ML__latex').first().waitFor()
  await page.locator('#assessmentSettings').click()
  await page.locator('[data-assessment-editor=markDisplay]').first().click()
  const placement=page.getByRole('group',{name:'Subquestion allocations',exact:true}).locator('[name=placement]')
  const measure=()=>preview.locator('.subquestion-cell .question-content > p').first().evaluate(p=>{
    const box=p.getBoundingClientRect()
    const equation=p.querySelector('.equation-inline').getBoundingClientRect()
    const mark=p.querySelector('.mark').getBoundingClientRect()
    return {equation:equation.left-box.left,markRight:box.right-mark.right}
  })
  await placement.selectOption('end')
  const inline=await measure()
  await placement.selectOption('right')
  const right=await measure()
  assert(Math.abs(right.equation-inline.equation)<1,'Right-margin marks must preserve equation position')
  assert(Math.abs(right.markRight)<1,'Marks should meet the right edge of the column')
  await page.locator('#expandPreview').click()
  await page.locator('#cleanPreview').click()
  const clean=await page.locator('#sheets .print-content .subquestion-cell .question-content > p').first().evaluate(p=>{
    return p.querySelector('.equation-inline').getBoundingClientRect().left-p.getBoundingClientRect().left
  })
  assert(Math.abs(clean)<1,'Clean print layout must keep the equation at the left edge')
  console.log('Equation position stays fixed when switching marks to the right margin; clean print agrees.')
} finally { await browser.close() }
