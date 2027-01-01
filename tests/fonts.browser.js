import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const key='qedraft.library.v1'
const offered=['Arial','Times New Roman','Calibri','Georgia','Cambria']
const inFont=(text,fontFamily)=>({type:'paragraph',content:[{type:'text',text,marks:[{type:'textStyle',attrs:{fontFamily}}]}]})
const cell=content=>({type:'doc',content:content||[{type:'paragraph'}]})
try {
  const page=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  await page.locator('#editor .ProseMirror').waitFor()
  await page.locator('#editor .ProseMirror').fill('Start')
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
  // A test from an older version can use fonts that are not on the list.
  await page.evaluate(([key,question,header])=>{
    const library=JSON.parse(localStorage.getItem(key)),[test]=library.documents
    test.title='Fonts / old test'
    test.assessment.font='Cambria'
    test.assessment.sections[0].questions[0].content={type:'doc',content:[question]}
    test.page.running={header,footer:[],firstHeader:[],firstFooter:[]}
    addEventListener('pagehide',()=>localStorage.setItem(key,JSON.stringify(library)))
  },[key,inFont('Written in Verdana','Verdana'),[cell([inFont('Inter header','Inter')]),cell(),cell()]])
  await page.reload()
  await page.locator('#editor .ProseMirror').waitFor()
  const list=name=>page.getByRole('combobox',{name,exact:true}).locator('option').allTextContents()
  const chosen=name=>page.getByRole('combobox',{name,exact:true}).inputValue()
  await page.locator('#editor .ProseMirror').click()
  assert.equal(await chosen('Font family'),'Verdana')
  assert.deepEqual(await list('Font family'),[...offered,'Verdana'])
  await page.locator('#assessmentSettings').click()
  await page.locator('[data-assessment-editor=typography]').click()
  assert.equal(await chosen('Font'),'Cambria')
  assert.deepEqual(await list('Font'),offered)
  await page.locator('[data-assessment-editor=running]').click()
  await page.getByRole('textbox',{name:'Header left running text',exact:true}).click()
  assert.equal(await chosen('Header and footer font'),'Inter')
  assert.deepEqual(await list('Header and footer font'),['Same as the test',...offered,'Inter'])
  await page.locator('#backToQuestion').click()
  await page.locator('#questionMarks').fill('3')
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).documents[0].assessment.sections[0].questions[0].marks===3,key)
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).documents[0],key)
  assert.equal(saved.assessment.font,'Cambria')
  assert.match(JSON.stringify(saved.assessment.sections),/"fontFamily":"Verdana"/)
  assert.match(JSON.stringify(saved.page.running),/"fontFamily":"Inter"/)
  // Both downloads are named after the test.
  for (const [action,name] of [['export','Fonts _ old test.qedraft'],['exportWord','Fonts _ old test.docx']]) {
    const download=page.waitForEvent('download')
    await page.evaluate(action=>document.querySelector(`.topbar [data-action=${action}]`).click(),action)
    const file=await download
    assert.equal(file.suggestedFilename(),name)
    // An unfinished download would hold the browser open for half a minute.
    await file.path()
  }
  assert.deepEqual(errors,[])
  console.log('Font lists, fonts in saved tests and download names passed.')
} finally {
  await browser.close()
}
