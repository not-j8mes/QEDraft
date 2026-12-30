import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const key='qedraft.library.v1'
const editor=page=>page.locator('#editor .ProseMirror')
const act=(page,action)=>page.evaluate(action=>document.querySelector(`[data-action="${action}"]`).click(),action)
const state=(page,value='saved')=>page.waitForFunction(value=>document.querySelector('#saveState').dataset.state===value,value)
const stored=page=>page.evaluate(key=>{
  const library=JSON.parse(localStorage.getItem(key))
  return library.documents.map(item=>[item.title,item.assessment.sections[0].questions.map(question=>question.content.content.map(node=>node.content?.[0]?.text||'').join('')).join('|')])
},key)
// Waits for a saved prompt rather than the status, which already reads "saved" beforehand.
const hasStored=(page,text)=>page.waitForFunction(({key,text})=>localStorage.getItem(key)?.includes(text),{key,text})
const failures=[],errors=[]
async function check(name,run) {
  const context=await browser.newContext({viewport:{width:1366,height:850}})
  const open=async()=>{
    const page=await context.newPage()
    page.on('pageerror',error=>errors.push(name+': '+error.message))
    await page.goto(origin)
    await editor(page).waitFor()
    return page
  }
  try {
    const left=await open()
    await left.locator('#docName').fill('Quiz')
    await editor(left).fill('Start')
    await hasStored(left,'Start')
    await run(left,await open(),context)
  } catch (error) {failures.push(`${name}: ${error.message}`)}
  finally {await context.close()}
}
try {
  await Promise.all([
    check('preferences do not affect saving',async(left,right)=>{
      await right.locator('#previewToggle').click()
      await right.evaluate(()=>document.querySelector('#themeToggle').click())
      await editor(left).fill('After preferences')
      await hasStored(left,'After preferences')
      assert.equal(await left.locator('#saveProblem').isVisible(),false)
      await left.reload()
      await editor(left).waitFor()
      assert.equal(await left.evaluate(()=>document.documentElement.dataset.theme),'dark')
      assert.equal(await left.locator('#previewToggle').getAttribute('aria-expanded'),'true')
    }),
    check('a tab follows edits made in the other',async(left,right)=>{
      await editor(right).fill('Edited on the right')
      await left.waitForFunction(()=>document.querySelector('#editor').textContent==='Edited on the right')
      await editor(left).press('End')
      await left.keyboard.type(' then left')
      await right.waitForFunction(()=>document.querySelector('#editor').textContent==='Edited on the right then left')
      assert.deepEqual(await stored(left),[['Quiz','Edited on the right then left']])
    }),
    check('different tests save side by side',async(left,right)=>{
      await act(right,'new')
      await editor(right).fill('Second test')
      await hasStored(right,'Second test')
      await editor(left).fill('First test')
      await hasStored(left,'First test')
      assert.deepEqual((await stored(left)).map(item=>item[1]).sort(),['First test','Second test'])
      assert.equal(await editor(left).textContent(),'First test')
    }),
    check('changes at the same time keep both versions',async(left,right)=>{
      // Hold the other tab's news back, as if both teachers typed at the same moment.
      const late=await left.context().newPage()
      await late.addInitScript(()=>window.addEventListener('storage',event=>event.stopImmediatePropagation(),true))
      late.on('pageerror',error=>errors.push(error.message))
      await late.goto(origin)
      await editor(late).waitFor()
      await right.bringToFront()
      await editor(right).fill('Right version')
      await hasStored(right,'Right version')
      await late.evaluate(()=>document.querySelector('#editor .ProseMirror').focus())
      await late.evaluate(()=>{getSelection().selectAllChildren(document.querySelector('#editor .ProseMirror'));document.execCommand('insertText',false,'Late version')})
      await hasStored(late,'Late version')
      assert.deepEqual(await stored(late),[['Quiz','Right version'],['Quiz copy','Late version']])
      assert.equal(await late.locator('#docName').inputValue(),'Quiz copy')
      assert.match(await late.locator('#appNotice').textContent(),/Both versions are saved/)
      await editor(late).press('End')
      await late.keyboard.type(' continued')
      await hasStored(late,'Late version continued')
      assert.equal((await stored(late)).length,2)
    }),
    check('an open dialog is not disturbed',async(left,right)=>{
      await act(left,'table')
      await editor(right).fill('Changed meanwhile')
      await hasStored(right,'Changed meanwhile')
      assert.equal(await editor(left).textContent(),'Start')
      assert.equal(await left.locator('#modalBackdrop').isVisible(),true)
      await left.locator('#modalCancel').click()
      await left.waitForFunction(()=>document.querySelector('#editor').textContent==='Changed meanwhile')
    }),
    check('using that dialog keeps both versions',async(left,right)=>{
      await act(left,'table')
      await editor(right).fill('Changed meanwhile')
      await hasStored(right,'Changed meanwhile')
      await left.locator('#modalApply').click()
      await left.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).documents.length===2,key)
      assert.deepEqual((await stored(left)).map(item=>item[0]),['Quiz','Quiz copy'])
      assert.equal(await left.locator('#questionEditors table').count(),1)
    }),
    check('deleting in one tab',async(left,right)=>{
      await act(right,'delete')
      await right.locator('#modalApply').click()
      await left.waitForFunction(()=>document.querySelector('#appNotice').textContent.includes('was deleted in another tab'))
      await editor(left).fill('Fresh start')
      await hasStored(left,'Fresh start')
      assert.deepEqual((await stored(left)).map(item=>item[1]),['Fresh start'])
      assert.equal(await left.evaluate(key=>JSON.parse(localStorage.getItem(key)).deleted.length,key),1)
    }),
    check('cleared storage is reported and recoverable',async(left,right)=>{
      await right.evaluate(key=>localStorage.removeItem(key),key)
      await state(left,'error')
      assert.match(await left.locator('#saveProblemMessage').textContent(),/cleared/)
      await left.locator('#retrySave').click()
      await state(left)
      assert.deepEqual(await stored(left),[['Quiz','Start']])
    }),
    check('one unreadable test leaves the others usable',async(left,right,context)=>{
      await right.close()
      await left.evaluate(key=>{
        const library=JSON.parse(localStorage.getItem(key))
        library.documents.push({id:'x',title:'Broken'})
        localStorage.setItem(key,JSON.stringify(library))
      },key)
      const page=await context.newPage()
      await page.goto(origin)
      await editor(page).waitFor()
      assert.equal(await editor(page).textContent(),'Start')
      await act(page,'open')
      const download=page.waitForEvent('download')
      await page.getByRole('button',{name:'Save the unread test to a file'}).click()
      assert.equal((await download).suggestedFilename(),'qedraft-unreadable-tests.json')
      await page.locator('#modalApply').click()
      await editor(page).fill('Still saving')
      await hasStored(page,'Still saving')
      assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).damaged.length,key),1)
    }),
  ])
  assert.deepEqual(failures,[])
  assert.deepEqual(errors,[])
  console.log('Two tabs merge, follow each other and keep both versions of a conflict.')
} finally {await browser.close()}
