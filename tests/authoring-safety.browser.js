// Nothing a teacher or a saved file put in a question is lost or lands in another one.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const mod=process.platform==='darwin'?'Meta':'Control'
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const problems=[]
const text=value=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:value}]}]})
const blank={type:'doc',content:[{type:'paragraph'}]}
const picture={type:'doc',content:[{type:'paragraph'},{type:'image',attrs:{src:'http://127.0.0.1:9/scheme.png',alt:'Scheme'}}]}
const privateTest=details=>({format:'qedraft',version:1,title:'Private',page:{},doc:blank,
  assessment:{preface:[],sections:[{title:'',questions:[{children:[],content:blank,answer:text('PRIVATE42'),scheme:text('SCHEME42'),...details}]}]}})
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const stored=page=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return library.documents.find(item=>item.id===library.active).assessment.sections.flatMap(section=>section.questions)
})
const words=doc=>JSON.stringify(doc).match(/"text":"([^"]*)"/)?.[1]
const start=async(file,options)=>{
  const page=await browser.newPage({viewport:{width:1366,height:850},...options})
  page.setDefaultTimeout(10_000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  const editor=page.locator('#editor .ProseMirror')
  await editor.waitFor()
  if (file) {
    await page.evaluate(()=>document.querySelector('[data-action=import]').click())
    await page.locator('#fileInput').setInputFiles({name:'private.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))})
    await page.waitForFunction(title=>document.querySelector('#docName').value===title,file.title)
    await saved(page)
  }
  await editor.click()
  return {page,editor}
}
const paste=(page,content)=>page.evaluate(({html,plain})=>{
  const data=new DataTransfer()
  if (html) data.setData('text/html',html)
  data.setData('text/plain',plain||'')
  document.querySelector('#editor .ProseMirror').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
},content)
const numbered={html:'<p>1. First pasted</p><p>2. Second pasted</p>',plain:'1. First pasted\n2. Second pasted'}
// Holds back picture preparation until the test lets it finish.
const holdPictures=page=>page.evaluate(()=>{
  const read=window.createImageBitmap?.bind(window),{decode}=HTMLImageElement.prototype
  const gate=new Promise(resolve=>{window.releasePictures=resolve})
  if (read) window.createImageBitmap=async(...args)=>{await gate;return read(...args)}
  HTMLImageElement.prototype.decode=async function() {await gate;return decode.call(this)}
  const {readAsDataURL}=FileReader.prototype
  FileReader.prototype.readAsDataURL=function(file) {gate.then(()=>readAsDataURL.call(this,file))}
  const {arrayBuffer}=Blob.prototype
  Blob.prototype.arrayBuffer=async function() {await gate;return arrayBuffer.call(this)}
})
const count=(page,question)=>stored(page).then(questions=>JSON.stringify(questions[question].content).split('"type":"image"').length-1)

const checks=[
  ...[{},{marks:3,work:'Lined',height:96,scheme:{...text('SCHEME42'),content:[...text('SCHEME42').content,...picture.content]}}].map((details,index)=>
    async()=>{ // A blank prompt with a private answer survives Backspace, adding, splitting, undo and reopening
      const {page}=await start(privateTest(details))
      const intact=async(place=0)=>{
        const question=(await stored(page))[place]
        assert.equal(words(question.answer),'PRIVATE42')
        assert.equal(words(question.scheme),'SCHEME42')
        assert.equal(question.marks,details.marks??null)
        assert.equal(question.work,details.work||'None')
      }
      await page.keyboard.press('Backspace')
      await page.locator('#appNotice').getByText('This question has marks or other details. To delete it, choose Delete question in its ··· menu.').waitFor()
      assert.equal(await page.locator('#questionStatus').textContent(),'1 question')
      await intact()
      await paste(page,numbered)
      await page.locator('#modalCancel').click()
      await intact()
      assert.equal((await stored(page)).length,1)
      await paste(page,numbered)
      await page.locator('#modalApply').click()
      await saved(page)
      assert.deepEqual((await stored(page)).map(question=>words(question.content)),[undefined,'First pasted','Second pasted'])
      await intact()
      await page.keyboard.press(mod+'+z')
      await saved(page)
      assert.equal((await stored(page)).length,1)
      await intact()
      await page.keyboard.press(mod+'+Shift+z')
      await saved(page)
      assert.equal((await stored(page)).length,3)
      await intact()
      await page.locator('.outline-select').first().click()
      await page.locator('#addQuestion').click()
      await page.keyboard.type('Added')
      await saved(page)
      assert.deepEqual((await stored(page)).map(question=>words(question.content)),[undefined,'Added','First pasted','Second pasted'])
      await page.reload()
      await page.locator('#editor .ProseMirror').waitFor()
      await intact()
      if (index) assert.equal(await page.locator('body').evaluate(node=>/PRIVATE42|SCHEME42/.test(node.innerText)),false)
      await page.close()
    }),
  async()=>{ // Keep as one question pastes into the protected question without touching its details
    const {page}=await start(privateTest({marks:3}))
    await paste(page,numbered)
    await page.getByRole('button',{name:'Keep as one question'}).click()
    await saved(page)
    const [question,...others]=await stored(page)
    assert.equal(others.length,0)
    assert.match(JSON.stringify(question.content),/First pasted.*Second pasted/)
    assert.equal(words(question.answer),'PRIVATE42')
    assert.equal(question.marks,3)
    await page.close()
  },
  async()=>{ // An untouched blank is still reused and removed, and an empty test offers the way back
    const {page,editor}=await start()
    const {id}=await page.evaluate(()=>({id:document.querySelector('.outline-row').dataset.question}))
    await page.locator('#addQuestion').click()
    await page.locator('#addQuestion').click()
    assert.equal(await page.locator('.outline-row').count(),1)
    assert.equal(await page.locator('.outline-row').getAttribute('data-question'),id)
    await paste(page,numbered)
    await page.locator('#modalApply').click()
    assert.equal(await page.locator('.outline-row').count(),2,'the blank is replaced')
    await page.locator('#addQuestion').click()
    await editor.press('Backspace')
    await page.waitForFunction(()=>document.querySelectorAll('.outline-row').length===2)
    for (const left of [1,0]) {
      await editor.fill('')
      await editor.press('Backspace')
      await page.waitForFunction(left=>document.querySelectorAll('.outline-row').length===left,left)
    }
    await page.waitForFunction(()=>document.activeElement.id==='addQuestion')
    assert.equal(await page.locator('#questionEditors .ProseMirror').isVisible(),false)
    assert.equal(await page.locator('#checkStatus').textContent(),'1 item to check')
    await page.locator('#printBtn').click()
    await page.locator('#reviewSummary').getByText('Add a question before printing.').waitFor()
    await page.waitForFunction(()=>!document.querySelector('#reviewActions').hasAttribute('aria-busy'))
    assert(await page.locator('#reviewPrint').isDisabled())
    assert(await page.locator('#reviewPdf').isDisabled())
    await page.locator('#reviewSummary').getByRole('button',{name:'Add question'}).click()
    await page.waitForFunction(()=>document.activeElement.id==='addQuestion')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Back again')
    assert.equal(await editor.textContent(),'Back again')
    await page.close()
  },
  async()=>{ // A slow picture never lands in the question that is open when it is ready
    const {page,editor}=await start()
    await page.keyboard.type('Original')
    await page.locator('#addQuestion').click()
    await page.keyboard.type('Other')
    await page.locator('.outline-select').first().click()
    await holdPictures(page)
    await page.evaluate(()=>document.querySelector('[data-action=image]').click())
    await page.locator('#fileInput').setInputFiles({name:'slow.png',mimeType:'image/png',buffer:pixel})
    await page.locator('#appNotice').getByText('Adding “slow.png”…').waitFor()
    await page.locator('.outline-select').nth(1).click()
    await page.evaluate(()=>window.releasePictures())
    const error=page.locator('#appError'),again=error.getByRole('button',{name:'Insert picture'})
    await error.getByText('Picture wasn’t inserted. Return to the question and try again.').waitFor()
    assert.equal(await again.isVisible(),false)
    await saved(page)
    assert.deepEqual([await count(page,0),await count(page,1)],[0,0])
    await page.locator('.outline-select').first().click()
    await editor.press('End')
    await again.click()
    await editor.locator('img[alt="slow.png"]').waitFor()
    assert.equal(await error.textContent(),'')
    await saved(page)
    assert.deepEqual([await count(page,0),await count(page,1)],[1,0])
    await page.close()
  },
  async()=>{ // Text typed while a picture loads is not overwritten
    const {page,editor}=await start()
    await page.keyboard.type('Before')
    await holdPictures(page)
    await page.evaluate(()=>document.querySelector('[data-action=image]').click())
    await page.locator('#fileInput').setInputFiles({name:'slow.png',mimeType:'image/png',buffer:pixel})
    await page.locator('#appNotice').getByText('Adding “slow.png”…').waitFor()
    await editor.click()
    await page.keyboard.press('End')
    await page.keyboard.type(' and after')
    await page.evaluate(()=>window.releasePictures())
    const again=page.locator('#appError').getByRole('button',{name:'Insert picture'})
    await again.waitFor()
    assert.equal(await editor.textContent(),'Before and after')
    await page.locator('#appError').getByRole('button',{name:'Dismiss'}).click()
    assert.equal(await again.count(),0)
    assert.equal(await editor.locator('img').count(),0)
    await page.close()
  },
  async()=>{ // A large pasted picture that lost its place asks for the paste again
    const {page,editor}=await start()
    await page.keyboard.type('Original')
    await page.locator('#addQuestion').click()
    await page.keyboard.type('Other')
    const source=await page.evaluate(()=>{
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=500
      const context=canvas.getContext('2d'),noise=context.createImageData(500,500)
      for (let i=0;i<noise.data.length;i++) noise.data[i]=i%4===3?255:Math.random()*255
      context.putImageData(noise,0,0)
      return canvas.toDataURL()
    })
    assert(source.length>400_000)
    await holdPictures(page)
    await paste(page,{html:`<p>Pasted</p><img src="${source}">`})
    await page.locator('#appNotice').getByText('Adding pictures…').waitFor()
    await page.locator('.outline-select').first().click()
    await page.evaluate(()=>window.releasePictures())
    await page.locator('#appError').getByText('Return to the question and paste it again.').waitFor()
    assert.equal(await page.locator('#appError').getByRole('button').count(),1)
    assert.equal(await editor.textContent(),'Original')
    await saved(page)
    assert.deepEqual([await count(page,0),await count(page,1)],[0,0])
    await page.close()
  },
  async()=>{ // Diagrams start on the right kind, and every table command works from one list
    const {page,editor}=await start()
    const open=action=>page.evaluate(action=>document.querySelector(`[data-action=${action}]`).click(),action)
    const kind=page.locator('#modalBody [name=kind]'),apply=page.locator('#modalApply')
    await open('graph')
    assert.equal(await kind.inputValue(),'Function graph')
    assert.equal(await page.evaluate(()=>getSelection().toString()||document.activeElement.value),'x^2')
    assert.equal(await page.locator('#modalBody [name=width]').isVisible(),false)
    await page.locator('#modalClose').click()
    await open('plane')
    assert.equal(await kind.inputValue(),'Coordinate plane')
    await page.locator('.graphic-looks summary').click()
    await page.locator('#modalBody [name=width]').fill('99')
    await page.locator('.graphic-looks summary').click()
    await apply.click()
    assert(await page.locator('#modalBody [name=width]').isVisible(),'the wrong size is shown')
    await page.locator('#modalClose').click()
    await open('geometry')
    assert.equal(await kind.inputValue(),'Triangle')
    await page.locator('#modalClose').click()
    await editor.click()
    await open('table')
    await apply.click()
    const cells=()=>editor.locator('tr').evaluateAll(rows=>rows.map(row=>row.children.length))
    const operate=async name=>{
      await page.locator('#selectionTools').getByRole('button',{name:'Table options'}).click()
      await page.getByRole('menuitem',{name,exact:true}).click()
      assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('ProseMirror')),true,name)
    }
    for (const [name,expected] of [
      ['Add row above',[3,3,3,3]],['Add row below',[3,3,3,3,3]],['Delete row',[3,3,3,3]],
      ['Add column left',[4,4,4,4]],['Add column right',[5,5,5,5]],['Delete column',[4,4,4,4]],
    ]) {await operate(name);assert.deepEqual(await cells(),expected,name)}
    await page.locator('#selectionTools').getByRole('button',{name:'Table options'}).click()
    assert(await page.getByRole('menuitem',{name:'Merge selected cells'}).isDisabled())
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Table options')
    const cell=index=>editor.locator('tr').nth(1).locator('td,th').nth(index)
    await cell(0).click()
    await cell(1).click({modifiers:['Shift']})
    if (!await editor.locator('.selectedCell').count()) await cell(0).dragTo(cell(1))
    await operate('Merge selected cells')
    assert.deepEqual(await cells(),[4,3,4,4])
    await operate('Split cell')
    assert.deepEqual(await cells(),[4,4,4,4])
    const headers=await editor.locator('th').count()
    await operate('Bold top row on or off')
    assert.notEqual(await editor.locator('th').count(),headers)
    await operate('Delete table')
    assert.equal(await editor.locator('table').count(),0)
    await page.locator('#appNotice').getByRole('button',{name:'Undo'}).click()
    assert.equal(await editor.locator('table').count(),1)
    await editor.locator('td,th').first().click()
    await operate('Delete table')
    assert.equal(await editor.locator('table').count(),0)
    await page.keyboard.type('still here')
    assert.match(await editor.textContent(),/still here/)
    await page.close()
  },
  async()=>{ // With typed and pasted choices, the teacher says which to use
    const {page,editor}=await start()
    await page.evaluate(()=>document.querySelector('[data-action=choices]').click())
    const typed=page.locator('#modalBody [name=option]')
    await typed.nth(0).fill('typed one')
    await typed.nth(1).fill('typed two')
    await page.locator('#modalBody summary').click()
    await page.locator('[name=options]').fill('pasted one\npasted two')
    await page.locator('#modalApply').click()
    assert(await page.locator('#modalBackdrop').evaluate(node=>node.open))
    assert(await page.getByText('Choose which choices to use.').isVisible())
    await page.getByRole('radio',{name:'The pasted choices'}).check()
    assert.deepEqual(await page.locator('.choice-result li').allTextContents(),['pasted one','pasted two'])
    await page.getByRole('radio',{name:'The choices typed above'}).check()
    await page.locator('#modalApply').click()
    assert.deepEqual(await editor.locator('li').allTextContents(),['typed one','typed two'])
    await page.close()
  },
]
try {
  // More at once makes a busy computer slow enough to upset the timing.
  await Promise.all(Array.from({length:3},async()=>{while (checks.length) await checks.shift()().catch(error=>problems.push(error.stack))}))
  assert.equal(problems.join('\n\n'),'')
  console.log('Private answers, slow pictures, pasted lists, diagrams, tables and choices kept their place.')
} finally {await browser.close()}
