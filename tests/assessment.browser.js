import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH || chrome})
const p=text=>({type:'paragraph',...(text?{content:[{type:'text',text}]}:{})})
const list=(type,...items)=>({type:'orderedList',attrs:{type},content:items.map(text=>({type:'listItem',content:[p(text)]}))})
try {
  const page=await browser.newPage({viewport:{width:1450,height:1000}})
  page.setDefaultTimeout(7000)
  const errors=[]
  page.on('pageerror',error=>{errors.push(error.message);console.error(error)})
  await page.goto(process.env.QEDRAFT_TEST_URL || 'http://127.0.0.1:5173/',{waitUntil:'domcontentloaded',timeout:30000})
  const editor=page.locator('#editor .ProseMirror')
  await editor.waitFor()
  const menu=async (name,action)=>{
    await page.getByRole('button',{name,exact:true}).click()
    await page.locator(`.menu-wrap.open [data-action="${action}"]`).click()
  }
  const inputDocument=async (title,content)=>{
    await page.evaluate(({title,content})=>{
      const file={format:'qedraft',version:1,title,page:{},doc:{type:'doc',content}}
      const data=new DataTransfer()
      data.items.add(new File([JSON.stringify(file)],'assessment.qedraft'))
      document.querySelector('[data-action=import]').click()
      const field=document.querySelector('#fileInput')
      field.files=data.files
      field.dispatchEvent(new Event('change'))
    },{title,content})
    await page.waitForFunction(title=>document.querySelector('#docName').value===title,title)
  }
  const caret=async locator=>{
    await locator.evaluate(element=>{
      element.closest('.ProseMirror').focus()
      getSelection().collapse(element,element.childNodes.length)
      document.dispatchEvent(new Event('selectionchange'))
    })
    await page.waitForTimeout(65)
  }
  for (const type of ['1','a','i']) {
    await inputDocument('List '+type,[list(type,'First item','Second item')])
    await caret(editor.locator('li p').first())
    await page.keyboard.press('Enter')
    assert.equal(await editor.locator('ol > li').count(),3)
    await page.keyboard.press('Enter')
    await page.waitForFunction(()=>document.querySelector('#editor ol + p + ol')?.start===2)
    const lists=editor.locator('ol')
    assert.equal(await lists.count(),2)
    assert.equal(await lists.last().getAttribute('type') || '1',type)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    assert.equal(await lists.last().getAttribute('start'),'2')
    await editor.locator('ol').last().locator('li').click({button:'right'})
    await page.getByRole('menuitem',{name:'Restart numbering'}).click()
    assert.equal(await lists.last().evaluate(list=>list.start),1)
    await editor.locator('ol').last().locator('li').click({button:'right'})
    await page.getByRole('menuitem',{name:'Continue numbering'}).click()
    await page.waitForFunction(()=>document.querySelectorAll('#editor ol')[1]?.start===2)
  }
  console.log('Decimal, alphabetic and Roman lists continue across empty numbered paragraphs.')
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
