import assert from 'node:assert/strict'
import {existsSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {openLayout as arrange,openSettings} from './item-controls.js'
const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
try {
  const page=await browser.newPage({viewport:{width:1510,height:1020}})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/',{waitUntil:'domcontentloaded'})
  await page.locator('#editor .ProseMirror').waitFor()
  await page.evaluate(()=>{
    const p=(text,extra=[])=>({type:'paragraph',content:[{type:'text',text},...extra]})
    const q=(level,text,extra)=>({type:'question',attrs:{level},content:[p(text,extra)]})
    const work=(height)=>({type:'workingSpace',attrs:{kind:'Lined',height}})
    const mark=value=>({type:'assessmentMark',attrs:{value}})
    const doc={type:'doc',content:[
      q(1,'LAYOUT GROUP'),
      q(2,'ALPHA WALRUS',[{type:'equationInline',attrs:{latex:String.raw`\frac{a+b+c+d+e+f+g+h+i+j}{\sqrt{2x^2+5x+8}}`}},mark(4)]),
      work(160),
      q(2,'BRAVO DOLPHIN',[mark(3)]),work(48),
      q(2,'CHARLIE ORCA',[mark(2)]),
      q(3,'NESTED OTTER',[mark(1)]),q(3,'NESTED SEAL',[mark(1)]),
      q(2,'DELTA TURTLE',[mark(1)]),
      q(1,'SECOND GROUP'),q(2,'SECOND CHILD'),q(2,'OTHER CHILD'),
    ]}
    const value={format:'qedraft',version:1,title:'Subquestion layouts',page:{numbers:true},doc}
    const transfer=new DataTransfer()
    transfer.items.add(new File([JSON.stringify(value)],'layouts.qedraft'))
    document.querySelector('[data-action=import]').click()
    const input=document.querySelector('#fileInput')
    input.files=transfer.files
    input.dispatchEvent(new Event('change'))
  })
  await page.waitForFunction(()=>document.querySelector('#docName').value==='Subquestion layouts')
  const preview=page.locator('#printEditor')
  const rows=preview.locator('.subquestion-row')
  const outline=page.locator('#outlineItems')
  const select=name=>outline.getByRole('button',{name,exact:true}).click()
  const openLayout=()=>arrange(page)
  const preset=name=>page.locator('.layout-presets').getByRole('button',{name,exact:true}).click()
  const done=()=>page.locator('#modalApply').click()
  const firstRowCounts=()=>rows.evaluateAll(elements=>elements.slice(0,4).map(row=>row.children.length))
  const family=page.locator('#questionEditors').getByRole('textbox')
  assert.equal(await family.count(),7)
  const nestedPart=family.filter({hasText:'NESTED OTTER'})
  await nestedPart.fill('NESTED OTTER EDITED')
  assert.match(await preview.textContent(),/NESTED OTTER EDITED/)
  assert.equal(await family.count(),7)
  assert.equal(await page.locator('#previousQuestion').isDisabled(),true)
  await page.locator('#nextQuestion').click()
  assert.equal(await family.count(),3)
  assert.match(await family.first().textContent(),/SECOND GROUP/)
  await page.locator('#previousQuestion').click()
  assert.match(await nestedPart.textContent(),/NESTED OTTER EDITED/)
  await openLayout()
  await preset('One under another')
  assert.deepEqual(await firstRowCounts(),[1,1,1,1])
  await preset('Two columns')
  assert.deepEqual((await firstRowCounts()).slice(0,2),[2,2])
  await preset('Three columns')
  assert.equal((await firstRowCounts())[0],3)
  await preset('Four columns')
  assert.equal((await firstRowCounts())[0],4)
  await preset('Full width, then two columns')
  assert.deepEqual((await firstRowCounts()).slice(0,2),[1,2])
  await preset('Two columns, then full width')
  assert.deepEqual((await firstRowCounts()).slice(0,2),[2,1])
  await preset('Your own')
  // The dialog shows points. The page and the saved test have pixels.
  await page.locator('#modalBody [name=columnGap]').fill('27.75')
  await page.locator('#modalBody [name=columnGap]').press('Tab')
  await page.locator('#modalBody [name=rowGap]').fill('22.5')
  await page.locator('#modalBody [name=rowGap]').press('Tab')
  assert.equal(await rows.first().evaluate(row=>getComputedStyle(row).columnGap),'37px')
  assert.equal(await rows.first().evaluate(row=>getComputedStyle(row).marginBottom),'30px')
  await page.getByRole('button',{name:'Resize columns 1 and 2'}).focus()
  await page.keyboard.press('ArrowRight')
  assert(await rows.first().evaluate(row=>row.children[0].getBoundingClientRect().width>row.children[1].getBoundingClientRect().width))
  await page.locator('#modalBody [name=alignment]').selectOption('equal')
  const heights=await rows.first().evaluate(row=>[...row.children].map(cell=>cell.getBoundingClientRect().height))
  assert(Math.abs(heights[0]-heights[1])<1)
  await page.locator('#modalBody [name=alignment]').selectOption('independent')
  const independent=await rows.first().evaluate(row=>[...row.children].map(cell=>cell.getBoundingClientRect().height))
  assert(independent[0]>independent[1]+20)
  const bounds=await rows.first().evaluate(row=>({
    previous:Math.max(...[...row.children].map(cell=>cell.getBoundingClientRect().bottom)),
    next:row.nextElementSibling.getBoundingClientRect().top,
  }))
  assert(bounds.next>bounds.previous)
  const tiles=page.locator('.layout-live-cell')
  await tiles.filter({hasText:'BRAVO DOLPHIN'}).dragTo(tiles.filter({hasText:'ALPHA WALRUS'}))
  await page.waitForFunction(()=>document.querySelector('#printEditor .subquestion-row .subquestion-cell')?.textContent.includes('BRAVO'))
  assert.match(await rows.first().locator('.subquestion-cell').first().textContent(),/^a\).*BRAVO/s)
  await done()
  await select('CHARLIE ORCA')
  await openSettings(page)
  await page.getByLabel('Part width').selectOption('full')
  await openLayout()
  await preset('Two columns')
  await done()
  const nested=preview.locator('.subquestion-row').filter({hasText:/NESTED OTTER.*NESTED SEAL/s}).last()
  assert.equal(await nested.locator(':scope > .subquestion-cell').count(),2)
  await select('LAYOUT GROUP')
  await openLayout()
  const delta=tiles.filter({hasText:'DELTA TURTLE'})
  await delta.getByText('New page',{exact:true}).locator('input').check()
  await done()
  await page.waitForFunction(()=>document.querySelectorAll('#sheets .sheet').length>=2)
  await page.evaluate(()=>{window.print=()=>{}})
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
  const printed=page.locator('#printRoot .print-page')
  assert.match(await printed.nth(1).textContent(),/DELTA TURTLE/)
  assert.equal(await page.locator('#printRoot .subquestion-row').count(),await rows.count())
  assert.equal(await page.locator('#printRoot .subquestion-row').first().evaluate(row=>row.style.gridTemplateColumns),
    await rows.first().evaluate(row=>row.style.gridTemplateColumns))
  const pdf=await page.pdf({preferCSSPageSize:true})
  assert(pdf.length>1000)
  if (process.env.QEDRAFT_OUTPUT) writeFileSync(process.env.QEDRAFT_OUTPUT+'/custom-subquestions.pdf',pdf)
  await page.locator('#backToWriting').click()
  await page.reload({waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.querySelectorAll('#sheets .sheet').length>=2)
  await select('ALPHA WALRUS')
  await page.locator('#editor .ProseMirror').fill(
    'OVERSIZEBEGIN '+Array.from({length:880},(_,index)=>'term'+index).join(' ')+' OVERSIZEEND',
  )
  await page.waitForFunction(()=>Boolean(document.querySelector('#printEditor .subquestion-row.pagination-wide')))
  await page.evaluate(()=>{window.print=()=>{}})
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
  assert.match(await page.locator('#printRoot').textContent(),/OVERSIZEBEGIN.*OVERSIZEEND/s)
  const screenPages=await page.locator('#sheets .sheet').count()
  const longPDF=await page.pdf({preferCSSPageSize:true})
  assert.equal((longPDF.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,screenPages)
  assert.deepEqual(errors,[])
  console.log('Presets, spans, resize, gaps, reading order, nested layouts, working heights, and multipage PDF passed.')
} finally {
  await browser.close()
}
