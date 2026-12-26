import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright-core'
import {applyLayout} from './trig-layout.js'
import {applyHeaders} from './trig-headers.js'
const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
// Set QEDRAFT_OUTPUT=output/pdf to regenerate the committed examples on purpose.
const source='output/pdf'
const out=process.env.QEDRAFT_OUTPUT||mkdtempSync(tmpdir()+'/qedraft-trig-')
mkdirSync(out,{recursive:true})
try {
 const page=await browser.newPage({viewport:{width:1500,height:1000},acceptDownloads:true})
 const errors=[]; page.on('pageerror',e=>errors.push(e.message))
 await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/',{waitUntil:'domcontentloaded'})
 const menu=async(name,action)=>{await page.locator('.top-actions').getByRole('button',{name,exact:true}).click(); await page.locator(`.menu-wrap.open [data-action="${action}"]`).first().click()}
 await page.locator('.top-actions').getByRole('button',{name:'My tests',exact:true}).click()
 await page.getByRole('button',{name:'Open a backup…',exact:true}).click()
 await page.locator('#fileInput').setInputFiles(`${source}/MCR3U Trigonometry Part 1.qedraft`)
 await page.locator('#previewToggle').click()
 await page.waitForTimeout(1200)
 console.log('Imported title/rows/pages:',await page.locator('#docName').inputValue(),await page.locator('.outline-row').count(),await page.locator('#sheets .sheet').count(),await page.locator('[role=alert]').allTextContents())
 const roots=page.locator('#outlineItems .outline-row[data-level]')
 let childIndex=0
 for(let i=0;i<await roots.count();i++) {
   const row=roots.nth(i)
   await row.locator('.outline-select').click()
   const options=page.locator('#propertyFields details.more-properties')
   if (!(await options.evaluate(node=>node.open))) await options.locator('summary').click()
   const override=options.locator('[name=markOverride]')
   if (!(await override.isChecked())) await override.check()
   const level=await row.getAttribute('data-level')
   await options.locator('[name=markFormat]').selectOption(level==='1'?'0':'1')
   let placement=level==='1'?'end':'right'
   if(level!=='1'){if(childIndex>=5&&childIndex<=8)placement='end';childIndex++}
   await options.locator('[name=markPlacement]').selectOption(placement)
   const editor=page.locator('#editor .ProseMirror')
   const selected=await editor.evaluate(node=>{
     const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT); let text
     while(text=walker.nextNode()){const match=text.textContent.match(/\s*\[\d+(?:\s+marks?)?\]\s*$/i);if(match){const hard=text.previousSibling?.tagName==='BR'||Boolean(text.previousSibling?.classList?.contains('hard-break'));node.focus();const range=document.createRange();range.setStart(text,match.index);range.setEnd(text,text.length);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);return hard?'hard':true}}
     return false
   })
   if(selected) {await page.keyboard.press('Backspace');if(i===12||selected==='hard')await page.keyboard.press('Backspace')}
 }
 // Q9's small spacer separates the prompt from its final paragraph. Remove the atom so the mark follows that paragraph.
 const mainRows=page.locator('#outlineItems .outline-row[data-level="1"]')
 await mainRows.nth(8).locator('.outline-select').click()
 const removedSpacer=page.locator('#editor .working-space').first()
 if(await removedSpacer.count()){await removedSpacer.click();await page.keyboard.press('Backspace')}
 assert.equal(await page.locator('#editor .working-space').count(),0)
 assert.match(await page.locator('#printEditor').innerText(),/\[3 marks\]/)
 await applyLayout(page)
 await mainRows.nth(1).locator('.outline-select').click()
 await page.locator('#editor .working-space').first().click()
 await page.locator('#selectionTools [name=height]').fill('1')
 await applyHeaders(page)
 const draftDownload=page.waitForEvent('download'); await page.locator('.top-actions').getByRole('button',{name:'Export',exact:true}).click(); await page.locator('.menu-wrap.open [data-action="export"]').click(); const draft=await draftDownload
 await draft.saveAs(`${out}/MCR3U Trigonometry Part 1 - linked labels.qedraft`)
 const saved=JSON.parse(readFileSync(`${out}/MCR3U Trigonometry Part 1 - linked labels.qedraft`,'utf8'))
 let assessmentMarks=0;const visit=node=>{if(!node||typeof node!=='object')return;if(node.type==='assessmentMark')assessmentMarks++;for(const value of Object.values(node))Array.isArray(value)?value.forEach(visit):visit(value)};visit(saved)
 assert.equal(assessmentMarks,18)
 const savedQuestions=saved.assessment.sections.flatMap(section=>section.questions)
 assert.equal(savedQuestions[3].children[3].content.content[0].content.at(-1).type,'text')
 const q2Space=savedQuestions[1].content.content.find(node=>node.type==='workingSpace')
 assert.equal(q2Space?.attrs?.height,96)
 assert.equal(savedQuestions[8].content.content.length,2)
 const wordDownload=page.waitForEvent('download'); await page.locator('.top-actions').getByRole('button',{name:'Export',exact:true}).click(); await page.locator('.menu-wrap.open [data-action="exportWord"]').click(); const word=await wordDownload
 await word.saveAs(`${out}/MCR3U Trigonometry Part 1 - linked labels.docx`)
 await page.evaluate(()=>{window.print=()=>{}}); await page.locator('#printBtn').click()
 await page.locator('#reviewPrint:enabled').waitFor()
 const pdf=await page.pdf({preferCSSPageSize:true}); assert(pdf.length>5000)
 writeFileSync(`${out}/MCR3U Trigonometry Part 1 - linked labels.pdf`,pdf)
 await page.locator('#fileInput').setInputFiles(`${out}/MCR3U Trigonometry Part 1 - linked labels.qedraft`)
 await page.waitForTimeout(1200)
 assert((await page.locator('#sheets').innerText()).includes('MCR3U'))
 assert.equal(await page.locator('#marksStatus').textContent(),'66 marks')
 await page.reload({waitUntil:'domcontentloaded'})
 assert.equal(await page.locator('#marksStatus').textContent(),'66 marks')
 assert.deepEqual(errors,[])
 console.log('Imported source fixture, saved linked-label copy, exported PDF and Word, and reloaded native draft.')
} finally {await browser.close()}
