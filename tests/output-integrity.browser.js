// What leaves the app: the student test on paper and in Word.
// Set QEDRAFT_OUTPUT to a temporary folder to keep the files for a closer look.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const keep=process.env.QEDRAFT_OUTPUT
const out=keep||mkdtempSync(join(tmpdir(),'qedraft-output-'))
mkdirSync(out,{recursive:true})
const problems=[]
const doc=(...content)=>({type:'doc',content:content.length?content:[{type:'paragraph'}]})
const line=text=>({type:'paragraph',content:[{type:'text',text}]})
const maths=latex=>({type:'paragraph',content:[{type:'equationInline',attrs:{latex}}]})
const question=(content,{answer=doc(),children=[],marks=2,...rest}={})=>({content:doc(...[content].flat()),children,marks,answer,scheme:doc(line('SCHEME42')),...rest})
const file=(title,questions,page={})=>({format:'qedraft',version:1,title,page,doc:doc(),
  assessment:{preface:[],numbering:'%1.',sections:[{title:'Part A',questions}]}})
const load=async(page,value,title)=>{
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles({name:'output.qedraft',mimeType:'application/json',buffer:Buffer.from(typeof value==='string'?value:JSON.stringify(value))})
  await page.waitForFunction(title=>document.querySelector('#docName').value===title,title||value.title)
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
}
const start=async()=>{
  const page=await browser.newPage({viewport:{width:1480,height:950},acceptDownloads:true})
  page.setDefaultTimeout(12_000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const word=async(page,name)=>{
  const download=page.waitForEvent('download')
  await page.evaluate(()=>document.querySelector('[data-action=exportWord]').click())
  const path=join(out,name)
  await (await download).saveAs(path)
  return path
}
const parts=path=>execFileSync('unzip',['-p',path,'*.xml'],{encoding:'utf8',maxBuffer:1e8})
const student=page=>page.pdf({preferCSSPageSize:true})
const pages=pdf=>(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length

const checks={
  async 'the real test keeps its pages and Word parts'() {
    const page=await start()
    const source=readFileSync(new URL('../output/pdf/MCR3U Trigonometry Part 1 - linked labels.qedraft',import.meta.url),'utf8')
    await load(page,source,JSON.parse(source).title)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    const pdf=await student(page)
    assert.equal(pages(pdf),6)
    writeFileSync(join(out,'linked.pdf'),pdf)
    await page.locator('#backToWriting').click()
    // Pages with their own header cannot be kept in Word, and the menu says so before the download.
    await page.locator('#exportBtn').click()
    assert.match(await page.locator('#exportWordLimits').innerText(),/one page only are not kept.*print or save a PDF/)
    await page.keyboard.press('Escape')
    const path=await word(page,'linked.docx')
    const body=execFileSync('unzip',['-p',path,'word/document.xml'],{encoding:'utf8',maxBuffer:1e8})
    assert.equal(body.match(/<m:oMath>/g).length,7)
    assert.equal(body.match(/<w:drawing>/g).length,6)
    assert.equal(body.match(/<w:br w:type="page"\/>/g).length,5)
  },
  async 'code, tables and question labels survive Word export'() {
    const page=await start()
    const code={type:'codeBlock',content:[{type:'text',text:'  first line\n\tsecond line'}]}
    const table={type:'table',content:[{type:'tableRow',content:[{type:'tableCell',content:[line('TABLE TEXT')]}]}]}
    await load(page,file('Code test',[question([line('PROMPT TEXT'),code,table],{answer:doc(line('PRIVATE42'))})]))
    const path=await word(page,'code.docx')
    const xml=execFileSync('unzip',['-p',path,'word/document.xml'],{encoding:'utf8'})
    assert.match(xml,/>1\.<.*PROMPT TEXT.*> {2}first line<.*<w:br\/>.*<w:tab\/>.*second line.*TABLE TEXT/s)
    assert.equal(xml.match(/>1\.<\/w:t>/g).length,1)
    assert.doesNotMatch(xml,/PRIVATE42|SCHEME42/)
    await page.close()
  },
  async 'answers written in an earlier version are kept, and only a QEDraft file has them'() {
    const page=await start()
    const answer=doc(line('PRIVATE42'),maths('\\frac{1}{2}'),{type:'image',attrs:{src:'http://127.0.0.1:9/hidden.png',alt:'Outside'}})
    const outside=[]
    page.on('request',request=>{if (/:9\//.test(request.url())) outside.push(request.url())})
    await load(page,file('Private data',[question(line('STUDENT ONE'),{work:'Lined',answer}),question(line('STUDENT TWO'))],{paper:'A4',orientation:'Landscape'}))
    const secret=/PRIVATE42|SCHEME42/
    const everything=()=>page.evaluate(()=>document.body.textContent)
    assert.match(await everything(),/STUDENT ONE/)
    assert.doesNotMatch(await everything(),secret)
    // Editing the question, and going back, leaves them as they were.
    await page.locator('.outline-select').first().click()
    await page.locator('#editor .ProseMirror').click()
    await page.keyboard.press('End')
    await page.keyboard.type(' MORE')
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Make a copy',exact:true}).click()
    await page.locator('[data-cmd=undo]').click()
    const download=page.waitForEvent('download')
    await page.evaluate(()=>document.querySelector('[data-action=export]').click())
    const backup=JSON.parse(readFileSync(await (await download).path(),'utf8'))
    const [first,...rest]=backup.assessment.sections[0].questions
    assert.equal(rest.length,1)
    assert.match(JSON.stringify(first.content),/STUDENT ONE MORE/)
    // Opening a file fills in formatting that was left out, so this looks at what the teacher put there.
    assert.deepEqual(first.answer.content.map(node=>node.type),answer.content.map(node=>node.type))
    for (const kept of [/PRIVATE42/,/frac\{1\}\{2\}/,/hidden\.png/]) assert.match(JSON.stringify(first.answer),kept)
    assert.match(JSON.stringify(first.scheme),/SCHEME42/)
    assert.doesNotMatch(JSON.stringify(backup.doc),secret)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    writeFileSync(join(out,'student.pdf'),await student(page))
    assert.match(await page.locator('#printRoot').textContent()+await page.locator('#sheets').textContent(),/STUDENT ONE/)
    assert.doesNotMatch(await everything(),secret)
    const path=await word(page,'student.docx')
    assert.match(parts(path),/STUDENT ONE/)
    assert.doesNotMatch(parts(path),secret)
    assert.deepEqual(outside,[])
    await page.close()
  },
  async 'a cancelled Word download can start again'() {
    const page=await start()
    // An empty equation has no Word form, so the download asks first and names the part in full.
    await load(page,file('Fallback',[question(line('Shared'),{marks:null,children:[question([line('x'),maths('')]),question([line('y'),maths('')])]})]))
    const ask=()=>page.evaluate(()=>document.querySelector('[data-action=exportWord]').click())
    const dialog=page.locator('#modalBackdrop')
    await ask()
    await dialog.getByText('Before you save for Word').waitFor()
    assert.match(await dialog.textContent(),/Part A, Question 1 part a, Part A, Question 1 part b/)
    // While it asks, a second press does not begin another.
    await ask()
    await page.locator('#modalCancel').click()
    await ask()
    await dialog.getByText('Before you save for Word').waitFor()
    const download=page.waitForEvent('download')
    await page.locator('#modalApply').click()
    await download
    await page.locator('#appNotice').getByText('Word document saved').waitFor()
    await ask()
    await dialog.getByText('Before you save for Word').waitFor()
  },
}
try {
  const chosen=Object.entries(checks).filter(([name])=>name.includes(process.env.QEDRAFT_CHECK||''))
  const results=await Promise.allSettled(chosen.map(([,check])=>check()))
  const failed=results.flatMap((result,index)=>result.status==='rejected'?[chosen[index][0]+': '+(result.reason.stack||result.reason)]:[])
  if (failed.length) throw new Error(`${failed.length} of ${chosen.length} failed\n`+failed.join('\n\n'))
  assert.deepEqual(problems,[])
  console.log(`${chosen.length} output checks passed.`)
} finally {
  await browser.close()
  if (!keep) rmSync(out,{recursive:true,force:true})
}
