import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'
const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
try {
  const page=await browser.newPage({viewport:{width:1450,height:950}})
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  await page.locator('#fileBtn').click();await page.locator('[data-action=sample]').first().click()
  await page.waitForFunction(()=>document.querySelectorAll('#sheets .sheet').length>=2)
  await page.locator('#assessmentSettings').click();await page.locator('[data-assessment-editor=running]').click()
  const panel=page.locator('#setupPanel')
  const choose=async(n,region,mode)=>{await panel.getByLabel('Pages to change').selectOption(String(n));await panel.getByLabel(`${region} on selected page`).selectOption(mode)}
  await panel.getByRole('switch',{name:'Different first page'}).check()
  await choose(1,'Header','custom');await panel.getByLabel('Custom header left text').fill('Cover {{title}}')
  await choose(2,'Header','hidden');await choose(2,'Footer','custom');await panel.getByLabel('Custom footer right text').fill('{{pages}}')
  await panel.getByLabel('Pages to change').selectOption('2')
  assert.equal(await panel.getByLabel('Custom footer right text').inputValue(),'{{pages}}')
  assert.match(await panel.locator('.running-mini-body').innerText(),/Page 2 of 2/)
  await panel.getByLabel('Header line on selected page').selectOption('hidden')
  await page.evaluate(()=>window.print=()=>{});await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
  assert.equal(await page.locator('#printRoot .header').nth(1).evaluate(node=>node.hidden),true)
  assert.equal(await page.locator('#printRoot .print-page').nth(1).locator('.footer [data-page-number]').textContent(),'Page 2 of 2')
  await page.locator('#exportBtn').click();const download=page.waitForEvent('download')
  await page.locator('.menu-wrap.open').getByRole('button',{name:'QEDraft file'}).click()
  const native=JSON.parse(await (await download).path().then(path=>import('node:fs').then(fs=>fs.readFileSync(path,'utf8'))))
  assert.equal(native.page.running.pageOverrides['1'].headerContent[0].content[0].content[1].attrs.kind,'title')
  assert.equal(native.page.running.pageOverrides['2'].footerContent[2].content[0].content[0].attrs.format,'total')
  await page.reload();await page.locator('#assessmentSettings').click();await page.locator('[data-assessment-editor=running]').click()
  await page.locator('#setupPanel').getByLabel('Pages to change').selectOption('1')
  assert.equal(await page.locator('#setupPanel').getByLabel('Custom header left text').inputValue(),'Cover {{title}}')
  // Leaving Headers & footers must release its page click handler.
  await page.locator('#backToQuestion').click()
  await page.evaluate(()=>{
    const sheets=document.querySelector('#sheets')
    window.pageHandlers=window.pageHandlersAdded=0
    for (const [name,change] of [['addEventListener',1],['removeEventListener',-1]]) {
      const original=sheets[name]
      sheets[name]=function(type,...rest) {
        if (type==='click') {window.pageHandlers+=change;if (change>0) window.pageHandlersAdded++}
        return original.call(this,type,...rest)
      }
    }
  })
  for (let visit=0;visit<3;visit++) {
    await page.locator('#assessmentSettings').click()
    await page.locator('[data-assessment-editor=running]').click()
    await page.locator('#backToQuestion').click()
  }
  assert(await page.evaluate(()=>window.pageHandlersAdded)>=3)
  assert.equal(await page.evaluate(()=>window.pageHandlers),0)
  assert.deepEqual(errors,[])
  console.log('Per-page custom content, first-page precedence, hidden regions/divider, tokens, native persistence and reload passed.')
} finally {await browser.close()}
