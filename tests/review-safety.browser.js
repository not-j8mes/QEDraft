// Review shows exactly what will print, changes nothing, and never prints pages that are out of date.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {chooseSpace,itemBar,openSettings,partBar,writingAt} from './item-controls.js'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const mod=process.platform==='darwin'?'Meta':'Control'
const problems=[]
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const doc=(...content)=>({type:'doc',content:content.length?content:[{type:'paragraph'}]})
const line=text=>({type:'paragraph',content:[{type:'text',text}]})
const maths=latex=>({type:'paragraph',content:[{type:'equationInline',attrs:{latex}}]})
const picture={type:'image',attrs:{src:png,alt:'Red dot',width:120}}
const question=(content,{children=[],marks=2,...rest}={})=>({content:doc(...[content].flat()),children,marks,answer:doc(),scheme:doc(),...rest})
const file=(title,questions,{page={},...rest}={})=>({format:'qedraft',version:1,title,page,doc:doc(),
  assessment:{preface:[],numbering:'%1.',sections:[{title:'',questions}],...rest}})
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const stored=page=>saved(page).then(()=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  const {assessment,page}=library.documents.find(item=>item.id===library.active)
  return {assessment,page}
}))
const load=async(page,value)=>{
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles({name:'review.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))})
  await page.waitForFunction(title=>document.querySelector('#docName').value===title,value.title)
  await saved(page)
}
const start=async(value,options)=>{
  const page=await browser.newPage({viewport:{width:1480,height:950},...options})
  page.setDefaultTimeout(10_000)
  page.on('pageerror',error=>problems.push(error.message))
  // Each print call notes what the paper held at that moment.
  await page.addInitScript(()=>{
    window.printed=[]
    window.print=()=>{
      dispatchEvent(new Event('beforeprint'))
      window.printed.push(document.querySelector('#printRoot').textContent)
      dispatchEvent(new Event('afterprint'))
    }
  })
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  if (value) await load(page,value)
  return page
}
const printed=page=>page.evaluate(()=>window.printed)
const ready=page=>page.locator('#reviewPrint:enabled').waitFor()
const review=async page=>{await page.locator('#printBtn').click();await ready(page)}
// The page opens at full size and is fitted in the next frame, so nothing on it can be measured before then.
const showPage=async page=>{
  if (!await page.locator('#previewToggle[aria-expanded=false]').isVisible()) return
  await page.locator('#previewToggle').click()
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
}
const editor=page=>page.locator('#editor .ProseMirror')
// Holds back picture decoding until the test releases it.
const holdPictures=page=>page.evaluate(()=>{
  const decode=HTMLImageElement.prototype.decode
  window.held=[]
  HTMLImageElement.prototype.decode=function() {return new Promise((resolve,reject)=>window.held.push({release:()=>decode.call(this).then(resolve,reject),reject}))}
  window.letGo=()=>{HTMLImageElement.prototype.decode=decode}
})
const spaced=()=>file('Locked',[question(line('Explain the graph.'),{work:'Lined',height:192}),question(line('Second'),{marks:3})],
  {page:{header:'Grade 11',numbers:true}})

const checks={
  async 'review changes nothing'() {
    const page=await start(spaced())
    await showPage(page)
    // The same drag does change the space before Review opens.
    const drag=async()=>{
      const box=await page.locator('#printEditor .working-space').boundingBox()
      const x=box.x+40,y=box.y+box.height-3
      await page.mouse.move(x,y);await page.mouse.down()
      await page.mouse.move(x,y+30,{steps:4});await page.mouse.up()
    }
    await drag()
    await page.waitForFunction(()=>JSON.parse(document.querySelector('#printEditor .working-space').dataset.height)>192)
    const before=await stored(page)
    await review(page)
    assert.equal(await page.locator('#cleanPreview').isDisabled(),true)
    assert.equal(await page.locator('#cleanPreview').getAttribute('aria-pressed'),'true')
    await drag()
    const sheet=await page.locator('#sheets .sheet').first().boundingBox()
    await page.mouse.dblclick(sheet.x+sheet.width/2,sheet.y+20)
    await page.mouse.click(sheet.x+sheet.width/3,sheet.y+sheet.height/6)
    await page.keyboard.press(mod+'+z')
    await page.keyboard.press(mod+'+Shift+z')
    // Events that reach the hidden editing page are refused as well.
    await page.evaluate(()=>{
      const space=document.querySelector('#printEditor .working-space'),box=space.getBoundingClientRect()
      const at=(y,more)=>({bubbles:true,cancelable:true,clientX:box.x+40,clientY:y,pointerId:1,...more})
      space.setPointerCapture=()=>{}
      space.dispatchEvent(new PointerEvent('pointerdown',at(box.bottom-3)))
      document.dispatchEvent(new PointerEvent('pointermove',at(box.bottom+60)))
      document.dispatchEvent(new PointerEvent('pointerup',at(box.bottom+60)))
      space.dispatchEvent(new MouseEvent('click',at(box.bottom-3)))
      const sheet=document.querySelector('#sheets .sheet').getBoundingClientRect()
      document.querySelector('.page-stage').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,clientX:sheet.x+99,clientY:sheet.y+12}))
    })
    await page.waitForTimeout(350)
    assert.equal(await page.locator('#reviewActions').isVisible(),true)
    assert.deepEqual(await stored(page),before)
    // One copy of the test is offered to assistive technology, with its pages named.
    assert.equal(await page.locator('#sheets').getAttribute('aria-hidden'),null)
    assert.equal(await page.locator('#printEditor').getAttribute('aria-hidden'),'true')
    assert.equal(await page.getByRole('group',{name:'Page 1 of 1'}).count(),1)
    await page.locator('#backToWriting').click()
    assert.equal(await page.locator('#sheets').getAttribute('aria-hidden'),'true')
    assert.equal(await page.locator('#printEditor').getAttribute('aria-hidden'),null)
    assert.equal(await page.locator('#cleanPreview').isDisabled(),false)
    assert.equal(await page.locator('#cleanPreview').getAttribute('aria-pressed'),'false')
    // Mark totals leaves Review, so its settings are not behind the pages.
    await review(page)
    await page.locator('.preview-review [data-assessment-editor=totals]').click()
    assert.equal(await page.locator('#reviewActions').isVisible(),false)
    assert.equal(await page.locator('#setupPanel').isVisible(),true)
  },
  async 'a drag does not finish inside review'() {
    const page=await start(spaced())
    await showPage(page)
    const before=await stored(page)
    const box=await page.locator('#printEditor .working-space').boundingBox()
    const x=box.x+40,y=box.y+box.height-3
    await page.mouse.move(x,y);await page.mouse.down()
    await page.mouse.move(x,y+60,{steps:4})
    await page.keyboard.press(mod+'+p')
    await ready(page)
    await page.mouse.up()
    await page.waitForTimeout(350)
    assert.deepEqual(await stored(page),before)
    assert.equal(await page.locator('#sheets .working-space').first().evaluate(node=>node.style.height),'192px')
  },
  async 'spacing changes show at once'() {
    const parts=()=>[question(line('one')),question(line('two')),question(line('three'))]
    const page=await start(file('Spacing',[question(line('Stacked'),{children:parts(),marks:null}),
      question(line('Own layout'),{children:parts(),marks:null,subquestionLayout:{preset:'custom',columns:1,rowGap:20}})],
    {page:{left:61.3},printStyle:{questionGap:11.17}}))
    await showPage(page)
    const gaps=()=>page.evaluate(()=>[...document.querySelectorAll('#printEditor .question[data-level="1"]')]
      .map(node=>getComputedStyle(node.querySelector('.subquestion-row')).marginBottom))
    assert.deepEqual(await gaps(),['8px','20px'])
    const before=await stored(page)
    await page.evaluate(()=>document.querySelector('[data-assessment-editor=layout]').click())
    const panel=page.locator('#setupPanel')
    assert.deepEqual(await panel.locator('legend').allTextContents(),['Paper and margins','Spacing'])
    assert.equal(await panel.locator('[name=titleGap]').isVisible(),false)
    await panel.locator('[name=subquestionGap]').fill('24')
    assert.deepEqual(await gaps(),['32px','20px'])
    const after=await stored(page)
    assert.equal(after.page.left,61.3)
    assert.deepEqual(after.page,before.page)
    assert.deepEqual(after.assessment.printStyle,{...before.assessment.printStyle,subquestionGap:24})
    assert.deepEqual(after.assessment.sections,before.assessment.sections)
    // Typing the size already shown is not a change, and a wrong size changes nothing.
    await panel.locator('[name=left]').fill(await panel.locator('[name=left]').inputValue())
    await panel.locator('[name=questionGap]').fill('900')
    await page.waitForTimeout(300)
    assert.deepEqual(await stored(page),after)
    await panel.locator('[name=questionGap]').fill('20')
    await page.getByRole('button',{name:'Undo changes'}).click()
    assert.deepEqual(await gaps(),['8px','20px'])
    assert.equal((await stored(page)).page.left,61.3)
  },
  async 'the writing box shows the answer space and new pages that print'() {
    const kinds=[['Answer line',28],['Lined',96],['Blank',144],['Graph paper',144],['Coordinate plane',144]]
    const page=await start(file('Shown',[
      question(line('Directions'),{marks:null,work:'Lined',height:72,children:kinds.map(([work,height],index)=>question(line('Part '+index),{work,height,breakBefore:index===3}))}),
      question({type:'paragraph'},{marks:null,work:'Lined',height:96,children:[question(line('First')),question(line('Second'))]}),
    ]))
    await showPage(page)
    // What each side shows, top to bottom: words, answer space with its height and lines, and new pages.
    const writing=()=>page.evaluate(()=>[...document.querySelectorAll('#questionEditors :is(.ProseMirror,.answer-space,.page-start)')].filter(node=>node.checkVisibility())
      .map(node=>node.matches('.page-start')?'new page':node.matches('.answer-space')?`${Math.round(node.getBoundingClientRect().height)} high, ${node.querySelectorAll('line,path,rect').length} drawn`:node.textContent).filter(Boolean))
    const printed=level=>page.evaluate(level=>{
      const root=document.querySelectorAll('#printEditor .question[data-level="1"]')[level]
      return [...root.querySelectorAll('p,.working-space,.diagram,.page-break')].map(node=>node.matches('.page-break')?'new page'
        :node.matches('p')?[...node.childNodes].filter(child=>child.nodeType===3).map(child=>child.textContent).join('')
        :`${Math.round(node.offsetHeight)} high, ${node.querySelectorAll('line,path,rect').length} drawn`).filter(Boolean)
    },level)
    const first=await writing()
    assert.deepEqual(first.filter(item=>/high/.test(item)).length,6)
    assert.equal(first.indexOf('new page'),first.indexOf('Part 3')-1)
    assert.deepEqual(first,await printed(0))
    // A change under a part shows on both sides at once, without opening anything.
    const part=partBar(page,'b)')
    await part.hover()
    await part.getByRole('button',{name:'More space'}).click()
    const taller=await writing()
    assert.notDeepEqual(taller,first)
    assert.deepEqual(taller,await printed(0))
    await chooseSpace(page,'None',part)
    assert.equal((await writing()).filter(item=>/high/.test(item)).length,5)
    assert.deepEqual(await writing(),await printed(0))
    // The same button gives it space again, keeps the focus, and is one step to undo.
    const space=part.locator('.space-kind')
    assert.equal(await space.getAttribute('aria-label'),'Answer space: None')
    await chooseSpace(page,'Lined space',part)
    assert.deepEqual(await writing(),first)
    assert.deepEqual(await writing(),await printed(0))
    assert.equal(await space.getAttribute('aria-label'),'Answer space: Lined space')
    assert.equal(await space.evaluate(node=>node===document.activeElement),true)
    await page.locator('[data-cmd=undo]').click()
    assert.equal(await space.getAttribute('aria-label'),'Answer space: None')
    // What the controls are for shows on the panel: the part they are under, or the whole question.
    const scope=()=>itemBar(page).locator('.item-scope:visible').allTextContents()
    assert.equal(await writingAt(page),'Question 1, part b')
    assert.deepEqual(await scope(),[])
    // Pressing the drawing goes to its size.
    await page.locator('.answer-space:visible').first().click()
    assert.deepEqual(await page.evaluate(()=>[document.activeElement.name,document.activeElement.value]),['lines','3'])
    assert.equal(await writingAt(page),'Question 1')
    assert.deepEqual(await scope(),['Whole question'])
    // With no directions of its own, a question's answer space comes after its parts.
    await page.locator('#nextQuestion').click()
    assert.deepEqual(await writing(),['First','Second','96 high, 4 drawn'])
    assert.deepEqual(await scope(),['Whole question'])
    assert.equal(await page.locator('#questionEditors > .item-block').count(),1,'its controls are there too')
    assert.deepEqual(await writing(),await printed(1))
    await editor(page).pressSequentially('Both')
    assert.deepEqual(await writing(),['Both','96 high, 4 drawn','First','Second'])
    await page.waitForFunction(()=>document.querySelector('#printEditor').textContent.includes('Both'))
    assert.deepEqual(await writing(),await printed(1))
    assert.equal(await editor(page).evaluate(node=>node===document.activeElement),true)
  },
  async 'answer space stays a size that prints'() {
    const page=await start(file('Sizes',[question(line('Plane'),{work:'Coordinate plane',height:760}),
      question(Array.from({length:60},(_,index)=>line('Tall '+index)))]))
    await showPage(page)
    const height=async()=>(await stored(page)).assessment.sections[0].questions[0].height
    const bar=itemBar(page)
    // A taller plane from a file prints at the limit, and is only rewritten once it is edited.
    assert.equal(await bar.getByLabel('Height in inches').inputValue(),'6.77')
    assert.equal(await page.locator('.answer-space:visible svg').count(),1)
    await bar.getByRole('button',{name:'More space'}).click()
    assert.equal(await height(),760)
    await bar.getByRole('button',{name:'Less space'}).click()
    assert.equal(await height(),626)
    const box=await page.locator('#printEditor .diagram').boundingBox()
    await page.mouse.move(box.x+30,box.y+box.height-3);await page.mouse.down()
    await page.mouse.move(box.x+30,box.y+box.height+700,{steps:4});await page.mouse.up()
    assert.equal(await height(),650)
    // Keeping a question together cannot help when it is taller than the page.
    await page.locator('[data-question]').nth(1).locator('.outline-select').click()
    await openSettings(page)
    const hint=page.locator('#pageChoiceHint').getByText(/too tall for one page, so it continues on page \d/)
    await hint.waitFor()
    const next=await page.evaluate(()=>[...document.querySelectorAll('#sheets .sheet')].map((sheet,index)=>/Tall \d/.test(sheet.textContent)?index+1:0).filter(Boolean)[1])
    assert.match(await hint.textContent(),new RegExp('page '+next+'\\.'))
  },
  async 'an old preparation cannot print'() {
    const page=await start(file('Slow',[question([line('SLOWONE'),picture])]))
    await holdPictures(page)
    await page.locator('#printBtn').click()
    await page.waitForFunction(()=>window.held.length>0)
    assert.equal(await page.locator('#reviewPrint').isDisabled(),true)
    assert.doesNotMatch(await page.locator('#reviewSummary').textContent(),/ready to print/)
    await page.locator('#backToWriting').click()
    const first=await page.evaluate(()=>window.held.length)
    await page.locator('#printBtn').click()
    await page.waitForFunction(first=>window.held.length>first,first)
    // The first request finishes late. The second one is still busy.
    await page.evaluate(first=>Promise.all(window.held.slice(0,first).map(item=>item.release())),first)
    await page.waitForTimeout(200)
    assert.equal(await page.locator('#reviewPrint').isDisabled(),true)
    assert.equal(await page.locator('#reviewActions').getAttribute('aria-busy'),'true')
    await page.evaluate(first=>window.held.slice(first).forEach(item=>item.release()),first)
    await ready(page)
    assert.deepEqual(await printed(page),[])
    // Opening another test while pages are being prepared leaves nothing behind.
    await page.locator('#backToWriting').click()
    const count=await page.evaluate(()=>window.held.length)
    await page.locator('#printBtn').click()
    await page.waitForFunction(count=>window.held.length>count,count)
    await load(page,file('Next',[question(line('NEXTONE'))]))
    await page.evaluate(()=>window.held.forEach(item=>item.release()))
    await page.waitForTimeout(200)
    assert.equal(await page.locator('#reviewActions').isVisible(),false)
    await review(page)
    await page.locator('#reviewPrint').click()
    const paper=await printed(page)
    assert.equal(paper.length,1)
    assert.match(paper[0],/NEXTONE/)
    assert.doesNotMatch(paper[0],/SLOWONE/)
  },
  async 'a stuck preparation can be tried again'() {
    const page=await start(file('Stuck',[question([line('Look'),picture])]))
    await holdPictures(page)
    await page.locator('#printBtn').click()
    const retry=page.locator('#reviewRetry')
    await retry.waitFor({timeout:14_000})
    assert.equal(await page.locator('#reviewPrint').isDisabled(),true)
    assert.equal(await page.locator('#reviewPdf').isDisabled(),true)
    assert.doesNotMatch(await page.locator('#pdfPreview').innerText(),/ready to print|No problems/)
    assert.equal(await page.locator('#backToWriting').isVisible(),true)
    await page.evaluate(()=>window.letGo())
    await retry.click()
    await ready(page)
    assert.equal(await retry.isVisible(),false)
    assert.match(await page.locator('#reviewSummary').textContent(),/ready to print/)
    // A picture that fails to load is named, and does not stop the other pages.
    await page.locator('#backToWriting').click()
    await holdPictures(page)
    await page.locator('#printBtn').click()
    await page.waitForFunction(()=>window.held.length>0)
    await page.evaluate(()=>window.held.forEach(item=>item.reject(new Error('broken'))))
    await ready(page)
    assert.match(await page.locator('#reviewSummary').textContent(),/Question 1 · A picture could not be loaded/)
    assert.deepEqual(await printed(page),[])
  },
  async 'one press prints once'() {
    const page=await start(file('Clean',[question(line('What is 6 × 7?'))]))
    await review(page)
    assert.match(await page.locator('#printInstructions').innerText(),/print window/)
    await page.locator('#reviewPrint').click()
    assert.equal(await page.locator('#modalBackdrop').evaluate(node=>node.open),false)
    assert.equal((await printed(page)).length,1)
    await page.locator('#reviewPdf').click()
    assert.equal((await printed(page)).length,2)
    assert.doesNotMatch(await page.locator('body').innerText(),/PDF (was )?saved|Saved as PDF/i)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'reviewPdf')
    await page.locator('#backToWriting').click()
    // With something missing, one question lists it. Cancel prints nothing.
    await load(page,file('Unfinished',[question(line('No marks yet'),{marks:null}),question([],{marks:1})]))
    await review(page)
    await page.locator('#reviewPrint').click()
    const dialog=page.locator('#modalBackdrop')
    assert.match(await dialog.textContent(),/Question 1 · Has no marks yet\./)
    assert.match(await dialog.textContent(),/Question 2 · Nothing is written yet\./)
    await page.locator('#modalCancel').click()
    assert.equal((await printed(page)).length,2)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'reviewPrint')
    await page.locator('#reviewPrint').click()
    await dialog.getByRole('button',{name:'Print anyway'}).click()
    await page.waitForFunction(()=>window.printed.length===3)
    assert.equal(await page.locator('#reviewPrint').isEnabled(),true)
    // The browser's own command uses the latest words even when the page is closed.
    await page.locator('#backToWriting').click()
    if (await page.locator('#previewToggle').getAttribute('aria-expanded')==='true') await page.locator('#previewToggle').click()
    await page.locator('[data-question]').first().locator('.outline-select').click()
    await editor(page).press('End')
    await page.keyboard.type(' LATEST')
    await page.evaluate(()=>window.print())
    assert.match((await printed(page)).at(-1),/No marks yet LATEST/)
  },
  async 'fix goes to the exact place and back'() {
    const filler=Array.from({length:6},(_,index)=>question([line('Filler '+index),{type:'workingSpace',attrs:{kind:'Lined',height:300}}],{marks:1}))
    const page=await start(file('Fixes',[...filler,question(line('Marks please'),{marks:null}),
      question([line('Solve'),maths('x^2'),maths('\\frac{1}{\\placeholder{}}')],{marks:1})]))
    await review(page)
    const summary=page.locator('#reviewSummary')
    const row=summary.locator('.review-row').filter({hasText:'Has no marks yet'})
    assert.match(await row.textContent(),/Question 7 · Has no marks yet/)
    const see=row.getByRole('button',{name:/See page/})
    const number=Number((await see.textContent()).match(/\d+/)[0])
    assert(number>1)
    await see.click()
    await page.waitForFunction(number=>document.querySelector('#previewPage').value===String(number),number)
    await row.getByRole('button',{name:/^Fix/}).click()
    assert.equal(await page.locator('#reviewActions').isVisible(),false)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'questionMarks')
    await page.keyboard.type('4')
    // Removing a page of earlier work moves the question, and Review follows it.
    await page.locator('[data-question]').first().locator('.outline-select').click()
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:/^Delete/}).click()
    if (await page.locator('#modalBackdrop').evaluate(node=>node.open)) await page.locator('#modalApply').click()
    await review(page)
    await page.waitForFunction(()=>{
      const shown=[...document.querySelectorAll('#sheets .sheet')][Number(document.querySelector('#previewPage').value)-1]
      return /Marks please/.test(shown.querySelector('.print-content').textContent)
    })
    await summary.locator('.review-row').filter({hasText:'empty box'}).getByRole('button',{name:/^Fix/}).click()
    await page.waitForFunction(()=>/frac/.test(document.querySelector('#editor math-field')?.value||''))
  },
}
// The page on screen and the page on paper hold the same things in the same places.
const long='\\frac{a+b+c+d+e+f+g+h+i+j+k+l+m+n+o+p+q+r+s+t+u+v+w+x+y+z+a+b+c+d+e+f+g+h}{x+y}'
const cell=(text,attrs={})=>({type:'tableCell',attrs,content:[line(text)]})
const mixed=()=>[
  question([line('Marked fraction'),maths(long)],{marks:3,work:'Lined',height:120}),
  question(line('Tall row'),{marks:null,subquestionLayout:{preset:'two'},children:[
    question(Array.from({length:70},(_,index)=>line('LEFT'+index))),question([line('Beside'),picture])]}),
  question([line('Table'),{type:'table',content:Array.from({length:45},(_,index)=>({type:'tableRow',content:
    index===10?[cell('R10',{rowspan:2}),cell('V10')]:index===11?[cell('V11')]:[cell('R'+index),cell('V'+index)]}))}],{breakBefore:true}),
  question([line('Break'),{type:'pageBreak'},{type:'pageBreak'},line('After blank page')],{work:'Coordinate plane',height:240}),
]
const compare=page=>page.evaluate(()=>{
  const zoom=Number(document.documentElement.style.getPropertyValue('--zoom'))
  document.querySelector('#printRoot').style.cssText='display:block;position:absolute;top:0;left:0'
  const style=document.createElement('style')
  // Paper rules, without the print window.
  style.textContent='.print-page{position:relative;width:var(--pw);height:var(--ph)}.print-content .page-break{display:none}'
  document.head.append(style)
  const read=(root,scale)=>{
    const frame=root.getBoundingClientRect()
    const box=node=>{const rect=node.getBoundingClientRect();return ['left','top','width','height'].map(key=>
      Math.round((key==='left'?rect.left-frame.left:key==='top'?rect.top-frame.top:rect[key])/scale*10)/10)}
    const all=selector=>[...root.querySelectorAll(selector)]
    return {
      start:root.dataset.start,text:root.textContent,
      ids:all('[data-question-id]').map(node=>node.dataset.questionId),
      labels:all('.question-label').map(node=>node.textContent),marks:all('.mark').map(node=>node.textContent),
      equations:all('[data-qe^=equation]').map(node=>node.getAttribute('aria-label')),
      rows:all('tr').map(node=>node.textContent),running:all('.running').map(node=>node.textContent),
      boxes:all('.diagram,.working-space,img,.question-label,.mark,tr,[data-qe^=equation],.running:not([hidden])').map(box),
      extra:all(':is(.pagination-gap,.pagination-line,.column-resize-handle,.preview-selected,.preview-located,.ProseMirror-selectednode,[contenteditable],button,input,a):not(.ML__latex *)').map(node=>node.outerHTML.slice(0,120)),
    }
  }
  const screen=[...document.querySelectorAll('#sheets .sheet')].map(node=>read(node,zoom))
  const paper=[...document.querySelectorAll('#printRoot .print-page')].map(node=>read(node,1))
  const ids=[...document.querySelectorAll('#sheets [id],#printRoot [id]')].map(node=>node.id)
  style.remove()
  document.querySelector('#printRoot').style.cssText=''
  return {screen,paper,duplicates:ids.length-new Set(ids).size}
})
for (const [paper,orientation] of [['Letter','Portrait'],['Legal','Landscape'],['A4','Portrait']]) {
  checks['screen matches paper on '+paper+' '+orientation]=async()=>{
    const page=await start(file('Match '+paper,mixed(),{page:{paper,orientation,header:'MCR3U',numbers:true,running:null,left:92}}),{viewport:{width:1700,height:950}})
    // Page 2 has its own header.
    await page.evaluate(()=>document.querySelector('[data-assessment-editor=running]').click())
    await page.locator('[name=overridePage]').selectOption('2')
    await page.locator('[name=overrideHeader]').selectOption('custom')
    await page.locator('[name=custom-header-0]').fill('Only page two')
    await review(page)
    // The reduced fraction and the row that really continues are named, and nothing is said to run off the page.
    const said=await page.locator('#reviewSummary').textContent()
    if (paper!=='Legal') assert.match(said,/Question 1 · An equation is reduced to \d+% to fit/)
    assert.match(said,/Question 2 · Parts placed side by side continue on page \d/)
    assert.doesNotMatch(said,/reaches past/)
    let first
    for (const zoom of [100,40,160]) {
      await page.locator('#zoomSlider').evaluate((node,zoom)=>{node.value=zoom;node.dispatchEvent(new Event('input'))},zoom)
      await page.waitForTimeout(150)
      const {screen,paper,duplicates}=await compare(page)
      assert.equal(duplicates,0)
      assert.equal(screen.length,paper.length)
      assert(screen.length>4)
      assert(screen.some(item=>!item.ids.length&&!/\w{5}/.test(item.text.replace(/MCR3U|Only page two/g,''))||item.text.length<12),'the blank page is kept')
      screen.forEach((item,index)=>{
        const {boxes,...rest}=item,{boxes:others,...other}=paper[index]
        assert.deepEqual(rest,other,`page ${index+1} at ${zoom}%`)
        assert.deepEqual(item.extra,[])
        assert.equal(boxes.length,others.length)
        boxes.forEach((box,at)=>box.forEach((value,side)=>
          assert(Math.abs(value-others[at][side])<=(zoom===100?1:2),`page ${index+1} at ${zoom}%: box ${at} is ${box}, paper has ${others[at]}`)))
      })
      assert.match(screen[1].running.join(' '),/Only page two/)
      assert.doesNotMatch(screen[0].running.join(' ')+screen[2].running.join(' '),/Only page two/)
      first??=screen.map(({text,start})=>({text,start}))
      assert.deepEqual(screen.map(({text,start})=>({text,start})),first,'zoom does not move page breaks')
    }
  }
}
try {
  const chosen=Object.entries(checks).filter(([name])=>name.includes(process.env.QEDRAFT_CHECK||''))
  const results=await Promise.allSettled(chosen.map(([,check])=>check()))
  const failed=results.flatMap((result,index)=>result.status==='rejected'?[chosen[index][0]+': '+(result.reason.stack||result.reason)]:[])
  if (failed.length) throw new Error(`${failed.length} of ${chosen.length} failed\n`+failed.join('\n\n'))
  assert.deepEqual(problems,[])
  console.log(`${chosen.length} review checks passed.`)
} finally {
  await browser.close()
}
