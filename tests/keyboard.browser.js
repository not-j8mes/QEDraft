import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(width=1366,height=860)=>{
  const page=await browser.newPage({viewport:{width,height}})
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const focused=page=>page.evaluate(()=>{
  const node=document.activeElement
  return node.classList.contains('ProseMirror')?'editor':node.id||node.getAttribute('aria-label')||node.textContent
})
// Presses Tab until the wanted control has focus, as a teacher without a mouse would.
async function tabTo(page,wanted,key='Tab') {
  for (let press=0;press<70;press++) {
    await page.keyboard.press(key)
    if (await focused(page)===wanted) return press+1
  }
  assert.fail(`${key} never reached ${wanted}`)
}
try {
  await Promise.all([
    async()=>{ // A first test, written and printed without a mouse
      const page=await start()
      // A new test is ready to type in. A saved one opens at the top of the page.
      assert.equal(await focused(page),'editor')
      await page.keyboard.type('What is 6 × ')
      await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
      await page.reload()
      await page.locator('#editor .ProseMirror').waitFor()
      await page.evaluate(()=>{window.print=()=>{window.qedraftPrinted=true}})
      await page.keyboard.press('Tab')
      assert.equal(await focused(page),'skipLink')
      assert((await page.locator('#skipLink').boundingBox()).y>=0)
      await page.keyboard.press('Enter')
      assert.equal(await focused(page),'editor')
      await page.keyboard.press('End')
      await page.keyboard.type('7?')
      assert.equal(await page.locator('#editor .ProseMirror').textContent(),'What is 6 × 7?')
      assert(await tabTo(page,'questionMarks','Shift+Tab')<=6)
      await page.keyboard.type('2')
      assert(await tabTo(page,'addQuestion')<=10)
      await page.keyboard.press('Enter')
      assert.equal(await focused(page),'editor')
      await page.keyboard.type('What is 8 × 9?')
      assert.equal(await page.locator('#questionStatus').textContent(),'2 questions')
      await tabTo(page,'printBtn','Shift+Tab')
      await page.keyboard.press('Enter')
      await page.locator('#reviewPrint:enabled').waitFor()
      assert.equal(await focused(page),'backToWriting')
      await tabTo(page,'reviewPrint')
      await page.keyboard.press('Enter')
      // The second question has no marks yet, so printing asks once.
      assert.equal(await page.locator('#modalTitle').textContent(),'Print with 1 item to check?')
      assert.equal(await focused(page),'modalCancel')
      await tabTo(page,'modalApply')
      await page.keyboard.press('Enter')
      await page.waitForFunction(()=>window.qedraftPrinted)
      // The pages scroll with the keyboard once they have focus.
      const pages=page.getByRole('region',{name:'Printed pages'})
      await page.locator('#zoomValue').click()
      await pages.focus()
      await page.keyboard.press('PageDown')
      await page.waitForFunction(()=>document.querySelector('#pdfPreview .workspace').scrollTop>50)
      await page.keyboard.press('Escape')
      assert.equal(await focused(page),'printBtn')
      await page.close()
    },
    async()=>{ // Menus
      const page=await start(),menu=page.locator('#fileBtn + .menu-pop')
      const closed=async()=>{
        assert.equal(await page.locator('#fileBtn').getAttribute('aria-expanded'),'false')
        await menu.waitFor({state:'hidden',timeout:1000})
      }
      await page.locator('#fileBtn').focus()
      await page.keyboard.press('Enter')
      assert(await menu.isVisible())
      await page.keyboard.press('Escape')
      await closed()
      assert.equal(await focused(page),'fileBtn')
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page),'New test')
      await page.keyboard.press('Escape')
      assert.equal(await focused(page),'fileBtn')
      await page.keyboard.press('Enter')
      await page.keyboard.press('Escape')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await page.locator('#modalBackdrop').waitFor()
      await page.keyboard.press('Escape')
      assert.equal(await focused(page),'fileBtn')
      await page.keyboard.press('Enter')
      await page.keyboard.press('Shift+Tab')
      await closed()
      await page.locator('#exportBtn + .menu-pop [data-action=exportWord]').evaluate(node=>node.disabled=true)
      await page.locator('#exportBtn').focus()
      for (const label of ['PDF…','QEDraft file','PDF…']) {
        await page.keyboard.press('ArrowDown')
        assert.equal(await focused(page),label)
      }
      await page.keyboard.press('Escape')
      assert.equal(await focused(page),'exportBtn')
      // Opened with the mouse, the focus stays where the teacher was writing.
      await page.locator('#editor .ProseMirror').click()
      await page.locator('#fileBtn').click()
      await page.keyboard.press('Escape')
      await closed()
      assert.equal(await focused(page),'editor')
      await page.close()
    },
    async()=>{ // Names, headings and panel widths
      const page=await start()
      assert.deepEqual(await page.getByRole('heading',{level:1}).allTextContents(),['QEDraft.'])
      assert(await page.getByRole('heading',{level:1,name:'QEDraft'}).isVisible())
      assert(await page.getByRole('heading',{level:2,name:'Question 1'}).isVisible())
      assert(await page.getByRole('textbox',{name:'Test name'}).isVisible())
      assert(await page.getByRole('button',{name:'Test details'}).isVisible())
      await page.locator('#previewToggle').click()
      for (const name of ['Resize sidebar','Resize printed page']) {
        const divider=page.getByRole('separator',{name})
        const values=()=>divider.evaluate(node=>['now','min','max'].map(key=>Number(node.getAttribute('aria-value'+key))))
        const [before,least,most]=await values()
        assert(before>=least && before<=most,`${name} ${before} is between ${least} and ${most}`)
        await divider.focus()
        await page.keyboard.press(name==='Resize sidebar'?'ArrowRight':'ArrowLeft')
        await page.waitForFunction(([label,old])=>Number(document.querySelector(`[aria-label="${label}"]`).getAttribute('aria-valuenow'))>old,[name,before])
        const [after,,limit]=await values()
        assert(after<=limit)
      }
      await page.close()
    },
    async()=>{ // The skip link also leaves the other phone panels
      const page=await start(375,740)
      for (const panel of ['outline','preview']) {
        await page.locator(`[data-workspace-panel=${panel}]`).click()
        await page.locator('#skipLink').focus()
        await page.keyboard.press('Enter')
        assert.equal(await focused(page),'editor')
        assert(await page.locator('#questionPanel').isVisible())
      }
      await page.close()
    },
  ].map(check=>check()))
  assert.deepEqual(problems,[])
  console.log('Keyboard-only test, menus, headings, names and panel widths passed.')
} finally {
  await browser.close()
}
