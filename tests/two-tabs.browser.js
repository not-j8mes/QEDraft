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
const hasStored=(page,text)=>page.waitForFunction(({key,text})=>localStorage.getItem(key)?.includes(text),{key,text},{polling:100})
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
  } catch (error) {failures.push(`${name}: ${error.stack}`)}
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
    check('a failed conflict only announces both versions after retry',async(left,right,context)=>{
      const late=await context.newPage()
      await late.addInitScript(()=>{
        for (const type of ['storage','focus']) window.addEventListener(type,event=>event.stopImmediatePropagation(),true)
      })
      await late.goto(origin)
      await editor(late).waitFor()
      await editor(right).fill('Remote variant')
      await hasStored(right,'Remote variant')
      await late.evaluate(key=>{
        const set=Storage.prototype.setItem
        window.allowWrites=()=>{Storage.prototype.setItem=set}
        Storage.prototype.setItem=function (name,value) {
          if (name===key) throw new DOMException('Full','QuotaExceededError')
          return set.call(this,name,value)
        }
        const prompt=document.querySelector('#editor .ProseMirror')
        prompt.focus()
        getSelection().selectAllChildren(prompt)
        document.execCommand('insertText',false,'Recover this variant')
      },key)
      await state(late,'error')
      assert.equal(await late.locator('#docName').inputValue(),'Quiz copy')
      assert.doesNotMatch(await late.locator('#appNotice').textContent(),/Both versions are saved/)
      await late.evaluate(()=>window.allowWrites())
      await late.locator('#retrySave').click()
      await state(late)
      assert.match(await late.locator('#appNotice').textContent(),/Both versions are saved/)
      assert.deepEqual(await stored(late),[['Quiz','Remote variant'],['Quiz copy','Recover this variant']])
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
      await left.bringToFront()
      await editor(left).fill('Still here')
      await left.waitForTimeout(350)
      assert.equal(await left.evaluate(key=>localStorage.getItem(key),key),null)
      await left.locator('#retrySave').click()
      await state(left)
      assert.deepEqual(await stored(left),[['Quiz','Still here']])
    }),
    check('queued commits wait for the library lock',async(left,right,context)=>{
      await act(right,'new')
      await right.locator('#docName').fill('Beta')
      await editor(right).fill('Second test')
      await hasStored(right,'Second test')
      const blocker=await context.newPage()
      const empty=new URL('lock-holder',origin).href
      await blocker.route(empty,route=>route.fulfill({contentType:'text/html',body:'<title>Library lock</title>'}))
      await blocker.goto(empty)
      const hold=()=>blocker.evaluate(key=>new Promise(acquired=>{
        navigator.locks.request(key,()=>new Promise(release=>{window.releaseLibrary=release;acquired()}))
      }),key)
      const release=()=>blocker.evaluate(()=>window.releaseLibrary())
      const type=async(page,text)=>{
        await editor(page).evaluate((node,text)=>{
          node.focus()
          const range=document.createRange()
          range.selectNodeContents(node)
          getSelection().removeAllRanges()
          getSelection().addRange(range)
          document.execCommand('insertText',false,text)
        },text)
        assert.equal(await editor(page).textContent(),text)
        await state(page,'saving')
      }
      const expectSaved=async(...texts)=>{
        try {
          for (const text of texts) await hasStored(blocker,text)
        } catch (error) {
          const status=await Promise.all([left,right].map(page=>page.evaluate(()=>{
            return [document.querySelector('#docName').value,document.querySelector('#editor').textContent,
              document.querySelector('#saveState').dataset.state,document.querySelector('#saveProblemMessage').textContent]
          })))
          throw new Error(`${error.message} Stored: ${JSON.stringify(await stored(blocker))}. Tabs: ${JSON.stringify(status)}.`,{cause:error})
        }
      }
      await hold()
      await type(left,'Queued Alpha')
      await type(right,'Queued Beta')
      await left.waitForTimeout(350)
      assert.deepEqual((await stored(left)).map(item=>item[1]).sort(),['Second test','Start'])
      await release()
      await expectSaved('Queued Alpha','Queued Beta')
      await left.reload()
      await editor(left).waitFor()
      assert.deepEqual((await stored(left)).map(item=>item[1]).sort(),['Queued Alpha','Queued Beta'])
      for (const page of [left,right]) {
        await act(page,'open')
        await page.getByRole('button',{name:/Quiz.*Queued Alpha/}).click()
        await page.locator('#modalBackdrop').waitFor({state:'hidden'})
      }
      await hold()
      await type(left,'Same test left')
      await type(right,'Same test right')
      await left.waitForTimeout(350)
      assert.equal((await stored(left)).length,2)
      await release()
      await expectSaved('Same test left','Same test right')
      assert.equal((await stored(left)).filter(([title])=>title==='Quiz copy').length,1)
    }),
    check('remote updates reset the history of an inactive test',async(left,right)=>{
      await editor(left).fill('Local Alpha')
      await hasStored(left,'Local Alpha')
      await right.waitForFunction(()=>document.querySelector('#editor').textContent==='Local Alpha')
      await act(left,'new')
      await left.locator('#docName').fill('Beta')
      await editor(left).fill('Local Beta')
      await hasStored(left,'Local Beta')
      await editor(right).fill('Remote Alpha')
      await hasStored(right,'Remote Alpha')
      await act(left,'open')
      await left.getByRole('button',{name:/Quiz.*Remote Alpha/}).click()
      await left.locator('#modalBackdrop').waitFor({state:'hidden'})
      assert.equal(await left.locator('[data-cmd=undo]').isDisabled(),true)
      await editor(left).fill('New Alpha')
      await left.locator('[data-cmd=undo]').click()
      assert.equal(await editor(left).textContent(),'Remote Alpha')
      await act(left,'open')
      await left.getByRole('button',{name:/Beta.*Local Beta/}).click()
      await left.locator('#modalBackdrop').waitFor({state:'hidden'})
      assert.equal(await left.locator('[data-cmd=undo]').isEnabled(),true)
    }),
    check('Retry rereads a transiently broken library even with no local edits',async(left,right)=>{
      const raw=await right.evaluate(key=>localStorage.getItem(key),key)
      await right.evaluate(key=>localStorage.setItem(key,'{broken'),key)
      await state(left,'error')
      await left.locator('#retrySave').click()
      assert.equal(await right.evaluate(key=>localStorage.getItem(key),key),'{broken')
      await right.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw})
      await left.locator('#retrySave').click()
      await state(left)
      assert.deepEqual(await stored(left),[['Quiz','Start']])
    }),
    check('an instruction draft holds the test until Cancel or Replace',async(left,right)=>{
      await right.evaluate(key=>{
        const library=JSON.parse(localStorage.getItem(key))
        library.documents[0].assessment.preface.push({type:'paragraph',attrs:{qePart:'instructions'},
          content:[{type:'text',text:'Show '},{type:'text',text:'all',marks:[{type:'bold'}]},{type:'text',text:' work.'}]})
        localStorage.setItem(key,JSON.stringify(library))
      },key)
      for (const page of [left,right]) {await page.reload();await editor(page).waitFor()}
      const editInstructions=async value=>{
        await left.evaluate(()=>document.querySelector('#assessmentSettings').click())
        await left.evaluate(()=>document.querySelector('.setup-navigation [data-assessment-editor=instructions]').click())
        await left.locator('[name=assessmentInstructions]').fill(value)
      }
      const choice=left.getByRole('region',{name:'Replace formatted instructions'})
      await editInstructions('Show some work.')
      await choice.waitFor()
      await editor(right).fill('Remote prompt')
      await hasStored(right,'Remote prompt')
      assert.equal(await choice.locator('.instructions-proposed').textContent(),'Show some work.')
      await choice.getByRole('button',{name:'Cancel'}).click()
      await left.waitForFunction(()=>document.querySelector('#editor').textContent==='Remote prompt')
      await editInstructions('Show your method.')
      await editor(right).fill('Remote second prompt')
      await hasStored(right,'Remote second prompt')
      await choice.getByRole('button',{name:'Replace with plain text'}).click()
      await hasStored(left,'Show your method.')
      assert.deepEqual((await stored(left)).map(([title])=>title).sort(),['Quiz','Quiz copy'])
    }),
    check('a stale picker cannot open a deleted test',async(left,right)=>{
      await act(left,'new')
      await left.locator('#docName').fill('Beta')
      await editor(left).fill('Stay on Beta')
      await hasStored(left,'Stay on Beta')
      await act(left,'open')
      const oldRow=left.getByRole('button',{name:/Quiz.*Start/})
      await oldRow.waitFor()
      await act(right,'delete')
      await right.locator('#modalApply').click()
      await right.locator('#modalBackdrop').waitFor({state:'hidden'})
      await oldRow.click()
      await left.locator('#modalBody').getByText('The library changed in another tab.').waitFor()
      assert.equal(await left.locator('#docName').inputValue(),'Beta')
      assert.equal(await oldRow.count(),0)
      await left.locator('#modalApply').click()
      await act(left,'deleted')
      await act(right,'deleted')
      await left.getByRole('button',{name:'Restore Quiz'}).click()
      await left.getByText('is back in My tests').waitFor()
      await right.getByRole('button',{name:'Restore Quiz'}).click()
      await right.getByText('Recently deleted changed in another tab.').waitFor()
      assert.equal((await stored(left)).filter(([title])=>title==='Quiz').length,1)
    }),
    check('a stale question bank selection cannot be inserted',async(left,right)=>{
      await left.locator('#questionActions').click()
      await left.getByRole('menuitem',{name:'Save to question bank…'}).click()
      await left.locator('#modalApply').click()
      await left.locator('#modalBackdrop').waitFor({state:'hidden'})
      await hasStored(right,'questionBank')
      await left.locator('#openBank').click()
      await right.locator('#openBank').click()
      await right.getByRole('button',{name:'Rename…'}).waitFor()
      await right.getByRole('button',{name:'Remove…',exact:true}).click()
      await right.locator('#modalApply').click()
      await right.locator('#modalBackdrop').waitFor({state:'hidden'})
      await left.locator('#modalApply').click()
      await left.locator('#modalBody').getByText('The saved items changed in another tab.').waitFor()
      assert.equal(await left.locator('.outline-row').count(),1)
      assert.equal(await left.locator('#modalApply').isDisabled(),true)
    }),
    check('one unreadable test leaves the others usable',async(left,right,context)=>{
      await right.close()
      await left.evaluate(key=>{
        const library=JSON.parse(localStorage.getItem(key))
        const broken=structuredClone(library.documents[0])
        broken.id='x'
        broken.title='Broken'
        broken.assessment.sections[0].questions[0].content.content=[null]
        library.documents.push(broken)
        library.active=broken.id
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
