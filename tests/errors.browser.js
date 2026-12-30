import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async options=>{
  const page=await browser.newPage({viewport:{width:1366,height:860},...options})
  page.on('pageerror',error=>problems.push(error.message))
  // Keeps Playwright watching for file pickers. Switched on just before a key press, it can miss the picker on a busy computer.
  page.on('filechooser',()=>{})
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const run=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const choose=async(page,action,file)=>{
  const picker=page.waitForEvent('filechooser')
  await action()
  await (await picker).setFiles(file)
}
// The marked field, and the text a screen reader reads with it.
const marked=page=>page.locator('[aria-invalid=true]').evaluateAll(nodes=>nodes.map(node=>({
  name:node.name||node.id,focused:node===document.activeElement,
  reason:document.getElementById(node.getAttribute('aria-describedby'))?.textContent,
})))
try {
  await Promise.all([
    async()=>{ // A file that cannot be used
      const page=await start(),error=page.locator('#appError')
      await page.clock.install()
      await choose(page,()=>run(page,'import'),{name:'wrong.txt',mimeType:'text/plain',buffer:Buffer.from('x')})
      await error.getByText('ending in .qedraft').waitFor()
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Choose another file')
      await page.clock.runFor(60_000)
      assert(await error.getByText('ending in .qedraft').isVisible())
      await choose(page,()=>page.keyboard.press('Enter'),{name:'broken.qedraft',mimeType:'application/json',buffer:Buffer.from('{')})
      await error.getByText('could not be read').waitFor()
      await error.getByRole('button',{name:'Dismiss'}).click()
      assert.equal(await error.textContent(),'')
      assert(await page.evaluate(()=>document.activeElement.classList.contains('ProseMirror')))
      await choose(page,()=>run(page,'image'),{name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('x')})
      await error.getByText('Choose a PNG').waitFor()
      const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
      await choose(page,()=>error.getByRole('button',{name:'Choose another file'}).click(),{name:'dot.png',mimeType:'image/png',buffer:pixel})
      await page.locator('#editor img[src^="data:image/png"]').waitFor()
      assert.equal(await error.textContent(),'')
      await page.close()
    },
    async()=>{ // Imports validate drawing and layout attributes before replacing the test
      const page=await start(),error=page.locator('#appError')
      const prompt=page.locator('#editor .ProseMirror')
      await prompt.fill('Keep my question')
      const paragraph={type:'paragraph',content:[{type:'text',text:'Imported'}]}
      const cell=(type,attrs)=>({type,attrs,content:[paragraph]})
      const invalid=[
        {type:'diagram',attrs:{kind:'Polygon',sides:500}},
        {type:'workingSpace',attrs:{height:801}},
        {type:'subquestionRow',attrs:{weights:[1,0]},content:[cell('subquestionCell',{start:0,span:1})]},
        {type:'subquestionRow',attrs:{weights:[1,1]},content:[cell('subquestionCell',{start:0,span:1.5})]},
        {type:'table',content:[{type:'tableRow',content:[cell('tableCell',{rowspan:2})]}]},
      ]
      for (const block of invalid) {
        const data={format:'qedraft',version:1,title:'Invalid layout',doc:{type:'doc',content:[block]}}
        await choose(page,()=>run(page,'import'),{name:'invalid.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
        await error.getByText('could not be read').waitFor()
        assert.equal(await prompt.textContent(),'Keep my question')
        await error.getByRole('button',{name:'Dismiss'}).click()
      }
      await page.close()
    },
    async()=>{ // Dialog fields
      const page=await start(),apply=page.locator('#modalApply')
      await run(page,'rename')
      await page.locator('#modalBody [name=title]').fill('  ')
      await apply.click()
      assert.deepEqual(await marked(page),[{name:'title',focused:true,reason:'Enter a name.'}])
      await page.locator('#modalBody [name=title]').fill('Quiz')
      assert.deepEqual(await marked(page),[])
      assert.equal(await page.locator('.field-error').count(),0)
      await apply.click()
      assert.equal(await page.locator('#docName').inputValue(),'Quiz')
      await run(page,'choices')
      await page.locator('[name=option]').first().fill('One')
      await apply.click()
      assert.deepEqual(await marked(page),[{name:'option',focused:true,reason:'Enter at least two choices.'}])
      assert(await page.locator('[name=option]').nth(1).evaluate(node=>node===document.activeElement))
      await page.locator('#modalClose').click()
      await run(page,'graph')
      await page.locator('[name=xmin]').fill('8')
      await apply.click()
      // A function graph is checked by the calculator, which loads first.
      await page.locator('[aria-invalid=true]').waitFor()
      assert.deepEqual(await marked(page),[{name:'xmax',focused:true,reason:'The largest x value must be greater than the smallest.'}])
      // A polygon has no axes, so a wrong axis value must not block it.
      await page.locator('[name=kind]').selectOption('Polygon')
      assert.equal(await page.locator('.graphic-preview svg').count(),1)
      await page.locator('[name=sides]').fill('99')
      await page.locator('[name=kind]').selectOption('Triangle')
      await apply.click()
      await page.locator('#editor [data-diagram], #editor svg').first().waitFor()
      assert.equal(await page.locator('#modalBackdrop').evaluate(node=>node.open),false)
      await page.close()
    },
    async()=>{ // Fields that save as you type
      const page=await start(),marks=page.locator('#questionMarks')
      await page.locator('#editor .ProseMirror').fill('Question')
      await marks.fill('10000')
      assert.deepEqual(await marked(page),[{name:'questionMarks',focused:true,reason:'Enter a number from 0 to 9999.'}])
      await marks.fill('4')
      assert.deepEqual(await marked(page),[])
      assert.equal(await page.locator('#marksStatus').textContent(),'4 marks')
      await page.locator('#assessmentSettings').click()
      await page.locator('[data-assessment-editor=layout]').click()
      const top=page.locator('#setupPanel [name=top]')
      await top.fill('9')
      assert.deepEqual(await marked(page),[])
      await top.blur()
      const [{name,reason}]=await marked(page)
      assert.equal(name,'top')
      assert.match(reason,/2\.39/)
      await top.fill('1.5')
      assert.deepEqual(await marked(page),[])
      assert.equal(await page.locator('.field-error').count(),0)
      await page.close()
    },
    async()=>{ // Tablets focus the page during a command, which adds the line below a picture
      const page=await start({viewport:{width:820,height:1180},hasTouch:true,
        userAgent:'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'})
      const pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      const doc={type:'doc',content:[{type:'question',attrs:{level:1},content:[
        {type:'paragraph',content:[{type:'text',text:'Name this shape.'}]},{type:'image',attrs:{src:'data:image/png;base64,'+pixel,alt:'shape',width:200}}]}]}
      const pictures=page.locator('#editor img')
      await choose(page,()=>run(page,'import'),{name:'shape.qedraft',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify({format:'qedraft',version:1,title:'Shapes',page:{},doc}))})
      await pictures.waitFor()
      await page.waitForFunction(()=>document.querySelector('#appNotice').textContent==='')
      assert.equal(await page.locator('#appError').innerText(),'')
      await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
      await page.reload()
      await pictures.waitFor()
      await choose(page,()=>run(page,'image'),{name:'second.png',mimeType:'image/png',buffer:Buffer.from(pixel,'base64')})
      await page.locator('#editor img[alt="second.png"]').waitFor()
      assert.equal(await page.locator('#appError').innerText(),'')
      assert.equal(await pictures.count(),2)
      await page.close()
    },
  ].map(check=>check()))
  assert.deepEqual(problems,[])
  console.log('Error checks passed.')
} finally {
  await browser.close()
}
