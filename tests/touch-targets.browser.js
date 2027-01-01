// Controls on touch screens must be at least 44 x 44 px, and main buttons must be readable.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const problems=()=>{
  const luminance=colour=>{
    const [r,g,b]=colour.match(/[\d.]+/g).slice(0,3).map(value=>{
      value/=255
      return value<=.03928?value/12.92:((value+.055)/1.055)**2.4
    })
    return .2126*r+.7152*g+.0722*b
  }
  const found=[]
  if (matchMedia('(pointer: coarse)').matches) for (const control of document.querySelectorAll('button,select,summary,input,textarea')) {
    if (control.closest('math-field') || !control.checkVisibility({visibilityProperty:true,opacityProperty:true})) continue
    const boxed=control.matches('[type="checkbox"],[type="radio"],[type="color"]')
    const {width,height}=(boxed && control.closest('label') || control).getBoundingClientRect()
    if (width && height && (width<43.5 || height<43.5)) {
      found.push(`${control.id||control.name||control.className||control.textContent.trim()} is ${Math.round(width)} x ${Math.round(height)}`)
    }
  }
  for (const button of document.querySelectorAll('.print-button,.primary')) {
    if (!button.checkVisibility() || button.disabled) continue
    const style=getComputedStyle(button)
    const [light,dark]=[luminance(style.color),luminance(style.backgroundColor)].sort((a,b)=>b-a)
    const ratio=(light+.05)/(dark+.05)
    if (ratio<4.5) found.push(`${button.id||button.textContent} contrast is ${ratio.toFixed(2)}`)
  }
  if (document.documentElement.scrollWidth>innerWidth+1) found.push('the page is wider than the screen')
  return found
}
try {
  for (const [width,touch,colorScheme] of [[320,true,'light'],[768,true,'dark'],[1366,false,'light'],[1366,false,'dark']]) {
    const context=await browser.newContext({viewport:{width,height:800},hasTouch:touch,isMobile:touch,colorScheme,reducedMotion:'reduce'})
    const page=await context.newPage()
    await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
    await page.locator('#editor .ProseMirror').waitFor()
    const press=selector=>page.evaluate(selector=>document.querySelector(selector).click(),selector)
    const check=async screen=>{
      await page.waitForTimeout(150)
      assert.deepEqual(await page.evaluate(problems),[],`${screen} at ${width} px`)
    }
    await check('New test')
    await press('[data-action=sample]')
    await page.locator('#questionEditors .question-part').first().waitFor()
    await check('Question')
    if (touch) {
      await press('[data-workspace-panel=outline]')
      await check('Question list')
      await press('[data-workspace-panel=preview]')
      await check('Printed page')
      await page.locator('#spaceHandle').focus()
      await check('Answer space toolbar')
      await press('#spaceOptions')
      await check('Answer space menu')
      await page.keyboard.press('Escape')
      await press('[data-workspace-panel=editor]')
    }
    if (width===320) {
      await press('#formatToggle')
      await check('Formatting tools')
      await press('#formatToggle')
    }
    await press('#fileBtn')
    const menu=await page.locator('.menu-wrap.open .menu-pop').boundingBox()
    assert(menu.x>=0 && menu.x+menu.width<=width,`My tests menu stays on screen at ${width} px`)
    await check('My tests menu')
    await page.keyboard.press('Escape')
    for (const opener of ['.question-part .space-kind','.question-part .part-actions']) {
      await press(opener)
      await check(opener)
      await page.keyboard.press('Escape')
    }
    for (const opener of ['.active-part .part-settings','#questionSettingsToggle']) {
      await press(opener)
      await press('.more-properties summary')
      await check(opener)
    }
    await press('#subquestionLayout')
    await check('Arranging the parts')
    await press('#modalClose')
    for (const panel of ['title','running','typography','markDisplay']) {
      await press(`[data-assessment-editor=${panel}]`)
      await check(`${panel} settings`)
    }
    await press('#backToQuestion')
    for (const opener of ['[data-action=graph]','[data-action=choices]','[data-action=find]','#preferencesButton']) {
      await press(opener)
      await check(opener)
      await press('#modalClose')
    }
    await press('#guideButton')
    await check('Help')
    await press('#modalClose')
    await press('#printBtn')
    await check('Review and print')
    await press('#backToWriting')
    await press('[data-action=new]')
    await press('#addSection')
    await press('#modalApply')
    await check('A section with no questions')
    if (touch) {
      await press('[data-workspace-panel=outline]')
      await check('Add here in the question list')
      await press('[data-workspace-panel=editor]')
    }
    await press('#questionActions')
    await page.getByRole('menuitem',{name:/^Delete/}).click()
    await press('#modalApply')
    await page.locator('#addFirst').waitFor()
    await check('A test with no questions')
    await context.close()
  }
  // Phones keep the header short and start writing in the top half of the screen.
  const phone=await browser.newContext({viewport:{width:375,height:740},hasTouch:true,isMobile:true})
  const page=await phone.newPage()
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  const prompt=page.locator('#editor .ProseMirror')
  await prompt.waitFor()
  assert((await page.locator('.topbar').boundingBox()).height<=112)
  assert((await prompt.boundingBox()).y<370,'writing starts in the top half')
  await page.evaluate(()=>document.querySelector('[data-action=sample]').click())
  await page.locator('#questionEditors .question-part').first().waitFor()
  assert((await prompt.boundingBox()).y<370,'writing starts in the top half with parts')
  for (const width of [320,375,480,640]) {
    await page.setViewportSize({width,height:740})
    assert.equal(await page.locator('#previewToggle:visible,[data-workspace-panel=preview]:visible').count(),1)
    for (const marks of await page.locator('.question-part .part-marks').all()) {
      await marks.scrollIntoViewIfNeeded()
      assert(await marks.evaluate(node=>{
        const box=node.getBoundingClientRect()
        return node.contains(document.elementFromPoint(box.right-4,box.top+box.height/2))
      }),`Part marks are uncovered at ${width} px`)
    }
  }
  await phone.close()
} finally {
  await browser.close()
}
