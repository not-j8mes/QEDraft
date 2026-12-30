import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const key='qedraft.library.v1', mod=process.platform==='darwin'?'Meta':'Control'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const problems=[]
const image=(name,alt=name)=>({type:'image',attrs:{src:`http://pictures.test/${name}.png`,alt,width:240}})
const text=value=>({type:'paragraph',content:[{type:'text',text:value}]})
const empty={type:'doc',content:[{type:'paragraph'}]}
const question=(...content)=>({content:{type:'doc',content},children:[],answer:empty,scheme:empty,marks:2})
const style='#000;background-image:url(//pictures.test/style.png)'
const file=({preface=[image('title')],questions=[
  question(text('First'),image('one'),image('two')),
  question(text('Second'),{type:'equationBlock',attrs:{latex:'\\htmlStyle{background:url(//pictures.test/math.png)}{x}\\href{http://pictures.test/link}{y}'}},
    {type:'subquestionRow',attrs:{dividerColor:style,separators:true},content:[{type:'subquestionCell',content:[text('Cell')]}]}),
  question(text('Third'),image('three')),
]}={})=>({name:'sent.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'qedraft',version:1,title:'Sent test',
  page:{},doc:empty,picturesBlocked:false,assessment:{preface,sections:[{title:'',questions}]}}))})
const start=async()=>{
  const context=await browser.newContext({viewport:{width:1366,height:860},acceptDownloads:true})
  context.setDefaultTimeout(12_000)
  const outside=[],site={shares:true}
  await context.route(url=>url.hostname!=='127.0.0.1' && /^https?:$/.test(url.protocol),route=>{
    outside.push(new URL(route.request().url()).pathname)
    if (!site.shares && route.request().resourceType()==='fetch') return route.abort()
    return route.fulfill({contentType:'image/png',body:png})
  })
  const open=async()=>{
    const page=await context.newPage()
    page.on('pageerror',error=>problems.push(error.message))
    await page.goto(origin)
    await page.locator('#editor .ProseMirror').waitFor()
    return page
  }
  return {context,outside,site,open,page:await open()}
}
const run=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const importFile=async(page,value)=>{
  await run(page,'import')
  await page.locator('#fileInput').setInputFiles(value)
  await page.waitForFunction(()=>document.querySelector('#docName').value==='Sent test')
}
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const stored=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key)
const settle=page=>page.waitForTimeout(400)
const hidden=page=>page.locator('#printEditor img[data-remote-src]').count()
const word=async page=>{
  const download=page.waitForEvent('download')
  await run(page,'exportWord')
  const xml=execFileSync('unzip',['-p',await (await download).path(),'word/document.xml'],{encoding:'utf8'})
  const notice=page.locator('#appNotice').getByText('Word document saved')
  await notice.waitFor()
  return {xml,notice:await notice.innerText()}
}
try {
  await Promise.all([
    async()=>{ // Nothing is requested, wherever the test goes
      const {context,outside,open,page}=await start(),bar=page.locator('#pictureWarning')
      await importFile(page,file())
      await bar.waitFor()
      assert.equal(await hidden(page),4)
      await page.locator('#previewToggle').click()
      await page.locator('[data-question]').nth(1).locator('.outline-select').click()
      await saved(page);await settle(page)
      await page.locator('#printBtn').click()
      await page.locator('#reviewPrint:not([disabled])').waitFor()
      const summary=await page.locator('#reviewSummary').innerText()
      assert.match(summary,/Title or instructions · A picture from another website is hidden/)
      assert.match(summary,/Question 1\S* · 2 pictures from other websites are hidden/)
      assert.match(summary,/Question 3\S* · A picture from another website is hidden/)
      assert.doesNotMatch(summary,/could not/)
      await page.locator('#backToWriting').click()
      const {xml,notice}=await word(page)
      assert.match(notice,/4 pictures from other websites were left out because pictures are hidden/)
      assert.equal(xml.match(/Picture left out: /g).length,4)
      await page.locator('#keepHidden').click()
      assert.equal(await bar.isVisible(),false)
      // The backup has the real addresses, and nothing about what was hidden here.
      const download=page.waitForEvent('download')
      await run(page,'export')
      const backup=readFileSync(await (await download).path(),'utf8')
      assert.equal(backup.match(/http:\/\/pictures\.test\/(title|one|two|three)\.png/g).length>=4,true)
      assert.doesNotMatch(backup,/picturesBlocked|Picture hidden|data:image/)
      // Copying the test, a second tab and coming back later.
      await run(page,'duplicate')
      await page.locator('#modalApply').click()
      await page.waitForFunction(()=>document.querySelector('#docName').value==='Sent test copy')
      await saved(page)
      assert.equal(await hidden(page),4)
      const second=await open()
      assert.equal(await hidden(second),4)
      await second.close()
      await page.reload()
      await bar.waitFor()
      // Copying a question's content into a new test.
      const prompt=page.locator('#editor .ProseMirror')
      await prompt.locator('p').first().click()
      await page.keyboard.press(mod+'+a');await page.keyboard.press(mod+'+c')
      await run(page,'new')
      assert.equal(await bar.isVisible(),false)
      await prompt.click();await page.keyboard.press(mod+'+v')
      await page.locator('#editor img').first().waitFor()
      await bar.waitFor()
      assert.equal(await page.locator('#editor img[data-remote-src]').count(),2)
      await saved(page);await settle(page)
      assert.deepEqual(outside,[])
      await context.close()
    },
    async()=>{ // Saved questions keep their pictures hidden
      const {context,outside,page}=await start()
      await importFile(page,file({preface:[]}))
      await page.locator('[data-question]').first().locator('.outline-select').click({button:'right'})
      await page.getByRole('menuitem',{name:'Save to question bank…'}).click()
      await page.locator('#modalApply').click()
      await page.locator('#modalBackdrop').waitFor({state:'hidden'})
      await run(page,'new')
      await page.evaluate(()=>document.querySelector('#openBank').click())
      await page.locator('#modalApply').click()
      await page.locator('#editor img').first().waitFor()
      assert.equal(await page.locator('#editor img[data-remote-src]').count(),2)
      await saved(page);await settle(page)
      assert.deepEqual(outside,[])
      await context.close()
    },
    async()=>{ // Showing them
      const {context,outside,page}=await start(),bar=page.locator('#pictureWarning')
      await importFile(page,file())
      await bar.waitFor();await saved(page)
      const before=(await stored(page)).documents[0]
      assert.equal(before.picturesBlocked,true)
      await page.locator('#showPictures').click()
      await page.waitForFunction(()=>[...document.querySelectorAll('#printEditor img[alt]')].filter(image=>image.src.startsWith('http://pictures.test/')&&image.naturalWidth===1).length===4)
      assert.equal(await bar.isVisible(),false)
      await saved(page)
      const after=(await stored(page)).documents[0]
      assert.equal('picturesBlocked' in after,false)
      assert.deepEqual(after.assessment,before.assessment)
      assert.deepEqual([...new Set(outside)].sort(),['/one.png','/three.png','/title.png','/two.png'])
      // Showing is not an edit, so undo has nothing to take back, and typing still works beside a picture.
      await page.locator('[data-cmd=undo]').click()
      assert.equal(await page.locator('#editor img').count(),2)
      await page.locator('#editor p').first().click()
      await page.keyboard.press('End');await page.keyboard.type(' question')
      assert.equal(await page.locator('#editor p').first().innerText(),'First question')
      assert.equal(await page.locator('#editor img').first().getAttribute('src'),'http://pictures.test/one.png')
      await saved(page);await page.reload()
      await page.waitForFunction(()=>document.querySelectorAll('#printEditor img[src^="http://pictures.test/"]').length===4)
      assert.equal(await bar.isVisible(),false)
      await context.close()
    },
    async()=>{ // Showing them from review, and pictures that a website will not share with Word
      const {context,site,page}=await start()
      await importFile(page,file())
      await page.locator('#printBtn').click()
      await page.locator('#reviewPrint:not([disabled])').waitFor()
      await page.locator('#reviewSummary').getByRole('button',{name:'Show pictures'}).click()
      await page.waitForFunction(()=>!document.querySelector('#reviewPrint').disabled && !/website/.test(document.querySelector('#reviewSummary').textContent))
      assert.equal(await page.locator('#sheets img[src^="http://pictures.test/"], #printEditor img[src^="http://pictures.test/"]').count()>=4,true)
      await page.locator('#backToWriting').click()
      const whole=await word(page)
      assert.equal(whole.notice,'Word document saved. Look in your Downloads folder.')
      assert.equal(whole.xml.match(/<w:drawing>/g).length,4)
      site.shares=false
      const {xml,notice}=await word(page)
      assert.match(notice,/4 pictures from other websites were left out\./)
      assert.match(xml,/Picture left out: one/)
      assert.doesNotMatch(xml,/<w:drawing>/)
      await context.close()
    },
    async()=>{ // Plain HTML paste and drop block remote requests before rendering
      const {context,outside,page}=await start()
      const prompt=page.locator('#editor .ProseMirror')
      await prompt.fill('Prompt')
      const transfer=(kind,html)=>prompt.evaluate((node,{kind,html})=>{
        const data=new DataTransfer()
        data.setData('text/html',html)
        if (kind==='paste') node.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
        else {
          const box=node.querySelector('p').getBoundingClientRect()
          node.dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true,clientX:box.x+8,clientY:box.y+8}))
        }
      },{kind,html})
      await transfer('paste','<img src="http://pictures.test/cancel.png"><svg></svg>')
      await page.locator('#modalCancel').click()
      assert.equal((await stored(page))?.documents[0]?.picturesBlocked,undefined)
      await transfer('paste','<img src="http://pictures.test/paste.png" alt="Pasted">')
      await transfer('drop','<img src="http://pictures.test/drop.png" alt="Dropped">')
      await page.waitForFunction(()=>document.querySelectorAll('#editor img[data-remote-src]').length===2)
      await saved(page)
      await page.reload()
      await page.locator('#pictureWarning').waitFor()
      await page.locator('#previewToggle').click()
      const {xml}=await word(page)
      assert.match(xml,/Picture left out: Pasted/)
      assert.match(xml,/Picture left out: Dropped/)
      assert.deepEqual(outside,[])
      await page.locator('#showPictures').click()
      await page.waitForFunction(()=>document.querySelectorAll('#editor img[src^="http://pictures.test/"]').length===2)
      assert.deepEqual([...new Set(outside)].sort(),['/drop.png','/paste.png'])
      await context.close()
    },
    async()=>{ // A bad body or stalled remote fetch does not cancel a Word download
      const {context,page}=await start()
      await page.route('http://pictures.test/bad.png',route=>route.fulfill({contentType:'text/plain',body:'not an image'}))
      await page.route('http://pictures.test/stalled.png',route=>{
        if (route.request().resourceType()!=='fetch') return route.fulfill({contentType:'image/png',body:png})
        // Keep the fetch pending until the exporter aborts it.
      })
      await importFile(page,file({preface:[],questions:[question(text('Pictures'),image('bad'),image('stalled'),image('valid'))]}))
      await page.locator('#showPictures').click()
      const {xml,notice}=await word(page)
      assert.equal(xml.match(/Picture left out:/g).length,2)
      assert.equal(xml.match(/<w:drawing>/g).length,1)
      assert.match(notice,/2 pictures from other websites were left out/)
      assert.equal(await page.locator('[data-action=exportWord]').first().isEnabled(),true)
      await context.close()
    },
    async()=>{ // Tests already in this browser keep showing their pictures
      const {context,page}=await start()
      await importFile(page,file());await saved(page)
      await page.evaluate(key=>{
        const library=JSON.parse(localStorage.getItem(key))
        delete library.documents[0].picturesBlocked
        localStorage.setItem(key,JSON.stringify(library))
      },key)
      await page.reload()
      await page.waitForFunction(()=>document.querySelectorAll('#printEditor img[src^="http://pictures.test/"]').length===4)
      assert.equal(await page.locator('#pictureWarning').isVisible(),false)
      await context.close()
    },
  ].map(check=>check()))
  assert.deepEqual(problems,[])
  console.log('Opening files without outside requests, showing pictures, review and Word passed.')
} finally {
  await browser.close()
}
