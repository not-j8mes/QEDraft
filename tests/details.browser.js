// Test details for somebody who has never opened them: one short row for each line of the title, one button to undo
// everything, and templates that say what they are for.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
  return page
}
const panels=['title','instructions','running','layout','typography','markDisplay','defaults','templates']
const open=async(page,name='title')=>{
  await page.evaluate(()=>document.querySelector('#assessmentSettings[aria-expanded=false]')?.click())
  await page.evaluate(key=>document.querySelector(`.setup-navigation [data-assessment-editor=${key}]`).click(),name)
}
const row=(page,name)=>page.locator('.title-field').filter({has:page.getByRole('checkbox',{name,exact:true})})
const text=(page,name)=>page.getByRole('textbox',{name:name+' text',exact:true})
const undo=page=>page.locator('#undoSetup')
const printed=page=>page.locator('#printEditor')
const stored=page=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return library.documents.find(item=>item.id===library.active)
})
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')

const checks=[
  async()=>{ // Typography keeps inherited part gaps and the exact tab width
    const page=await start(),row=printed(page).locator('.subquestion-row').first()
    await saved(page)
    const empty={type:'doc',content:[{type:'paragraph'}]}
    const question=value=>({content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:value}]}]},
      answer:empty,scheme:empty,children:[]})
    const parent={...question('Parent'),children:[question('First part'),question('Second part')]}
    const action=name=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),name)
    const load=async(buffer,title)=>{
      await action('import')
      await page.locator('#fileInput').setInputFiles({name:'spacing.qedraft',mimeType:'application/json',buffer})
      await page.waitForFunction(title=>document.querySelector('#docName').value===title,title)
      await saved(page)
    }
    for (const [gap,px] of [[undefined,24],[0,0],[9,12]]) {
      const title='Spacing '+(gap??'inherited')
      await load(Buffer.from(JSON.stringify({format:'qedraft',version:1,title,doc:empty,page:{tab:51.123},assessment:{
        preface:[],subquestionDefaults:{preset:'stacked',rowGap:24},printStyle:{subquestionGap:gap},
        sections:[{title:'',questions:[parent]}],
      }})),title)
      assert.equal(await row.evaluate(node=>node.style.marginBottom),px+'px')
      await open(page,'typography')
      await page.locator('[name=font]').selectOption('Georgia')
      await saved(page)
      assert.equal((await stored(page)).page.tab,51.123)
      assert.equal((await stored(page)).assessment.printStyle.subquestionGap,gap)
      await page.locator('#backToQuestion').click()
      const download=page.waitForEvent('download')
      await action('export')
      const contents=await (await download).createReadStream()
      const chunks=[]
      for await (const chunk of contents) chunks.push(chunk)
      await action('new')
      await page.waitForFunction(title=>document.querySelector('#docName').value!==title,title)
      await load(Buffer.concat(chunks),title)
      assert.equal(await row.evaluate(node=>node.style.marginBottom),px+'px')
    }
    await page.context().close()
  },

  async()=>{ // Looking through every panel changes nothing, and offers nothing to undo
    const page=await start()
    await saved(page)
    const before=await stored(page)
    for (const name of panels) {
      await open(page,name)
      assert.equal(await undo(page).isVisible(),false,name)
      assert.equal(await page.getByRole('button',{name:'Restore previous settings'}).count(),0)
      assert.equal(await page.locator('#backToQuestion').textContent(),'Done')
    }
    await page.waitForTimeout(400)
    const after=await stored(page)
    assert.deepEqual([after.assessment,after.page],[before.assessment,before.page])
    await page.context().close()
  },
  async()=>{ // One button puts every panel back, and keeps the questions
    const page=await start()
    await saved(page)
    const before=await stored(page)
    await open(page)
    await row(page,'Date').getByRole('checkbox',{name:'Date',exact:true}).check()
    assert.equal(await undo(page).isVisible(),true)
    await open(page,'layout')
    assert.equal(await undo(page).isVisible(),true,'it follows from panel to panel')
    await page.locator('[name=paper]').selectOption('A4')
    await open(page,'typography')
    await page.locator('[name=size]').fill('14')
    await open(page,'running')
    await page.getByRole('switch',{name:'Show page numbers'}).check()
    await undo(page).click()
    assert.equal(await undo(page).isVisible(),false)
    assert.equal(await page.evaluate(()=>document.querySelector('#setupPanel').contains(document.activeElement)),true,'the keyboard stays in the panel')
    await page.locator('#appNotice').getByText('Test details are back to how they were.').waitFor()
    assert.equal(await page.getByRole('switch',{name:'Show page numbers'}).isChecked(),false,'the open panel shows it too')
    await saved(page)
    const after=await stored(page)
    assert.deepEqual([after.assessment,after.page],[before.assessment,before.page])
    // Changing something and changing it back leaves nothing to undo.
    await open(page,'layout')
    await page.locator('[name=paper]').selectOption('A4')
    assert.equal(await undo(page).isVisible(),true)
    await page.locator('[name=paper]').selectOption('Letter')
    assert.equal(await undo(page).isVisible(),false)
    await page.locator('[name=paper]').selectOption('Legal')
    await undo(page).click()
    assert.equal(await page.locator('[name=paper]').inputValue(),'Letter')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'backToQuestion')
    // It covers one visit. What was there on coming back is the new start.
    await page.locator('[name=paper]').selectOption('A4')
    await page.locator('#backToQuestion').click()
    assert.equal(await undo(page).isVisible(),false)
    await open(page,'layout')
    assert.equal(await undo(page).isVisible(),false)
    await page.context().close()
  },
  async()=>{ // A test without a title offers one, and the cursor is where the words go
    const page=await start()
    await open(page)
    const note=page.locator('.title-match')
    assert.equal(await note.locator('p').textContent(),'This test prints without a title.')
    await page.getByRole('button',{name:'Add a title'}).click()
    assert.equal(await row(page,'Test title').getByRole('checkbox',{name:'Test title',exact:true}).isChecked(),true)
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Test title text')
    await page.keyboard.type('Unit 3 quiz')
    await page.waitForFunction(()=>document.querySelector('#printEditor h1')?.textContent==='Unit 3 quiz')
    await note.getByRole('button',{name:'Rename the test to match'}).click()
    assert.equal(await page.locator('#docName').inputValue(),'Unit 3 quiz')
    assert.equal(await note.isVisible(),false)
    await page.context().close()
  },
  async()=>{ // Every line is one row that fits: ticked lines show their words, the others only their name
    const page=await start({viewport:{width:1440,height:900}})
    await open(page)
    const box=await page.locator('.title-field-list').boundingBox(),room=await page.locator('#setupContent').boundingBox()
    assert(box.y+box.height<=room.y+room.height+1,`the whole list is in view, ${box.y+box.height} in ${room.y+room.height}`)
    assert.equal(await page.locator('.title-field').count(),11)
    assert.equal(await text(page,'Student name').isVisible(),true)
    for (const name of ['Date','Course code','Test title','Teacher name']) {
      assert.equal(await text(page,name).isVisible(),false,name)
      assert.equal(await page.getByRole('button',{name:'Style of '+name,exact:true}).isVisible(),false,name)
      assert.equal(await page.getByRole('button',{name:`Move ${name} up`,exact:true}).isVisible(),true,name)
    }
    // The total is added up, and says so.
    assert.equal(await text(page,'Total marks').isDisabled(),true)
    assert.equal(await text(page,'Total marks').getAttribute('placeholder'),'Added up for you')
    await page.getByLabel('How the total looks').selectOption('{total} marks')
    await page.waitForFunction(()=>document.querySelector('#printEditor').textContent.includes('0 marks'))
    await page.getByRole('checkbox',{name:'Add up the marks for me'}).uncheck()
    await text(page,'Total marks').fill('25')
    await page.waitForFunction(()=>document.querySelector('#printEditor').textContent.includes('25 marks'))
    await page.context().close()
  },
  async()=>{ // How one line looks is behind Style. Name and Date share their places below the list
    const page=await start()
    await open(page)
    await row(page,'Subtitle').getByRole('checkbox',{name:'Subtitle',exact:true}).check()
    await text(page,'Subtitle').fill('Spring')
    const style=page.getByRole('button',{name:'Style of Subtitle',exact:true}),inside=row(page,'Subtitle').locator('.title-field-format')
    assert.equal(await inside.isVisible(),false)
    await style.click()
    assert.equal(await style.getAttribute('aria-expanded'),'true')
    await inside.getByLabel('Where it prints').selectOption('right')
    await inside.getByLabel('Size (pt)').fill('20')
    await inside.getByLabel('Bold').check()
    const line=printed(page).locator('p').filter({hasText:'Spring'})
    await page.waitForFunction(()=>[...document.querySelectorAll('#printEditor p')].some(node=>node.textContent==='Spring' && getComputedStyle(node).textAlign==='right'))
    assert.equal(await line.locator('strong').count(),1)
    await page.keyboard.press('Escape')
    assert.equal(await inside.isVisible(),false)
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Style of Subtitle')
    await page.getByRole('button',{name:'Style of Student name',exact:true}).click()
    assert.equal(await row(page,'Student name').getByLabel('Where it prints').count(),0)
    await row(page,'Date').getByRole('checkbox',{name:'Date',exact:true}).check()
    await page.getByLabel('Where Name prints').selectOption('right')
    await page.waitForFunction(()=>[...document.querySelectorAll('#printEditor p')].some(node=>node.textContent.startsWith('Name:') && getComputedStyle(node).textAlign==='right'))
    // The words of the layouts are new. What is saved is not.
    assert.deepEqual(await page.locator('[name=titleLayout] option').evaluateAll(items=>items.map(item=>item.value)),['Classic','Stacked','Compact'])
    await page.context().close()
  },
  async()=>{ // Templates say what each kind is for, and the header boxes say where a button adds something
    const page=await start()
    await open(page,'templates')
    assert.deepEqual(await page.locator('.template-group legend').allTextContents(),['Whole tests','Titles','Questions'])
    assert.equal(await page.locator('.template-group .field-hint').count(),3)
    for (const name of ['Save this test as a template…','Start from a template…','Save this title…','Use a saved title…','Open the question bank…'])
      assert.equal(await page.locator('#setupPanel').getByRole('button',{name,exact:true}).isVisible(),true,name)
    await page.getByRole('button',{name:'Open the question bank…'}).click()
    assert.equal(await page.locator('#modalTitle').textContent(),'Question bank','a panel is called what its button says')
    await page.keyboard.press('Escape')
    await open(page,'running')
    const where=page.locator('.running-editing')
    assert.equal(await where.textContent(),'Add to the header, left:')
    await page.locator('[aria-label="Footer right running text"]').click()
    assert.equal(await where.textContent(),'Add to the footer, right:')
    await page.getByRole('button',{name:'Page 1 of 4'}).click()
    await page.waitForFunction(()=>document.querySelector('#sheets .footer')?.textContent.includes('Page 1 of 1'))
    await open(page,'markDisplay')
    assert.deepEqual(await page.locator('.numbering-group label').evaluateAll(items=>items.map(item=>item.firstChild.data)),['Questions','Parts','Smaller parts','Numbers in bold'])
    await page.context().close()
  },
  async()=>{ // Nothing is cut off on a phone, in a narrow panel or with the largest letters
    const cut=[]
    for (const [options,size] of [[{viewport:{width:390,height:844},hasTouch:true},'standard'],[{viewport:{width:320,height:640},hasTouch:true},'largest'],[{viewport:{width:1024,height:768}},'largest']]) {
      const page=await start(options)
      await page.evaluate(value=>document.documentElement.dataset.textSize=value,size)
      for (const name of panels) {
        await open(page,name)
        const wide=await page.evaluate(()=>{
          const box=document.querySelector('#setupContent'),edge=box.getBoundingClientRect().right+1
          const scrolls=node=>{for (let at=node.parentElement;at!==box;at=at.parentElement) if (['auto','scroll'].includes(getComputedStyle(at).overflowX)) return true;return false}
          return [...box.querySelectorAll('button,input,select,textarea,legend,label')].filter(node=>node.checkVisibility() && node.getBoundingClientRect().right>edge && !scrolls(node))
            .map(node=>(node.getAttribute('aria-label')||node.name||node.textContent).slice(0,40))
        })
        if (wide.length) cut.push(`${name} at ${options.viewport.width}, ${size}: ${wide.join(', ')}`)
      }
      await page.context().close()
    }
    assert.deepEqual(cut,[])
  },
]
try {
  await Promise.all(checks.map(check=>check()))
  assert.deepEqual(problems,[])
  console.log(`${checks.length} checks of Test details passed.`)
} finally {
  await browser.close()
}
