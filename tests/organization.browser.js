// Moving a question takes its parts, marks, name and the next insertion point along, by mouse, menu or keyboard.
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {openLayout,openSettings,writingAt} from './item-controls.js'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const doc=text=>({type:'doc',content:[text?{type:'paragraph',content:[{type:'text',text}]}:{type:'paragraph'}]})
const question=(text,marks,...children)=>({content:doc(text),children,marks,answer:doc(),scheme:doc()})
const test=()=>({format:'qedraft',version:1,title:'Moves',page:{},doc:doc(),assessment:{preface:[],numbering:'%1.',sections:[
  {title:'Part A',questions:[
    question('ALPHA',null,question('ALPHA ONE',2,question('ALPHA DEEP',null)),question('ALPHA TWO',3,question('ALPHA LOW',null))),
    question('BRAVO',1)]},
  {title:'Part B',restartNumbering:true,questions:[question('CHARLIE',4),question('DELTA',5)]},
]}})
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const assessment=page=>saved(page).then(()=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return library.documents.find(item=>item.id===library.active).assessment
}))
const words=item=>(item.content.content[0].content||[]).map(node=>node.text||'').join('')
const tree=async page=>(await assessment(page)).sections.map(section=>{
  const visit=item=>item.children.length?[words(item),item.children.map(visit)]:words(item)
  return section.questions.map(visit)
})
const start=async(file=test())=>{
  const page=await browser.newPage({viewport:{width:1480,height:950}})
  page.setDefaultTimeout(8000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles({name:'moves.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))})
  await page.waitForFunction(title=>document.querySelector('#docName').value===title,file.title)
  await saved(page)
  return page
}
const row=(page,text)=>page.locator('.outline-row').filter({has:page.getByRole('button',{name:text,exact:true})})
const choose=(page,text)=>row(page,text).locator('.outline-select').click()
const act=async(page,text,name)=>{
  await row(page,text).locator('.outline-more').click()
  await page.getByRole('menuitem',{name,exact:true}).click()
}
const drop=async(page,from,to,part)=>{
  const target=typeof to==='string'?row(page,to):to
  const {width,height}=await target.boundingBox()
  await row(page,from).dragTo(target,{targetPosition:{x:width/2,y:height*part}})
}
const heading=async page=>[await page.locator('#questionTrail').textContent(),await writingAt(page)]
const type=async(page,text)=>{
  await page.waitForFunction(()=>document.activeElement?.closest('#editor'))
  await page.keyboard.type(text)
}
const undo=async page=>{
  await page.locator('[data-cmd=undo]').click()
  await saved(page)
}

const checks={
  'moving the selected question makes its new section the place to add':async()=>{
    const page=await start()
    await choose(page,'ALPHA')
    await drop(page,'ALPHA','CHARLIE',.8)
    await page.locator('#appNotice').getByText('Moved to Part B, Question 2.').waitFor()
    const family=['ALPHA',[['ALPHA ONE',['ALPHA DEEP']],['ALPHA TWO',['ALPHA LOW']]]]
    assert.deepEqual(await tree(page),[['BRAVO'],['CHARLIE',family,'DELTA']])
    assert.deepEqual(await heading(page),['Part B','Question 2'])
    await page.locator('#addQuestion').click()
    await type(page,'ADDED')
    assert.deepEqual((await tree(page))[1].map(item=>[item].flat()[0]),['CHARLIE','ALPHA','ADDED','DELTA'])
    await choose(page,'ALPHA')
    await page.locator('#subquestionQuick').click()
    await type(page,'NEW PART')
    assert.deepEqual((await tree(page))[1][1][1].at(-1),'NEW PART')
    await act(page,'DELTA','Save to question bank…')
    await page.locator('#modalApply').click()
    await choose(page,'ALPHA TWO')
    await page.locator('#openBank').click()
    await page.locator('#modalApply').click()
    assert.deepEqual((await tree(page))[1].map(item=>[item].flat()[0]),['CHARLIE','ALPHA','DELTA','ADDED','DELTA'])
    // The outline, heading, paper and list of checks agree about where everything is.
    await choose(page,'ALPHA TWO')
    assert.deepEqual(await heading(page),['Part B','Question 2, part b'])
    const paper=await page.locator('#printEditor').evaluate(node=>node.textContent)
    assert.match(paper,/Part B.*1\..*CHARLIE.*2\..*ALPHA.*a\).*ALPHA ONE.*b\).*ALPHA TWO.*3\..*DELTA/)
    await page.locator('#printBtn').click()
    await page.locator('#reviewSummary').getByText('Part B, Question 2 part c').first().waitFor()
    await page.close()
  },
  'drops show where the question will land, and changing its level is confirmed':async()=>{
    const page=await start()
    await row(page,'ALPHA ONE').hover()
    await page.mouse.down()
    const target=await row(page,'DELTA').boundingBox()
    await page.mouse.move(target.x+90,target.y+3)
    await page.mouse.move(target.x+90,target.y+4)
    assert.equal(await row(page,'DELTA').getAttribute('data-drop'),'before')
    assert.equal(await row(page,'DELTA').getAttribute('data-drop-path'),'Part B, Question 2')
    await page.mouse.move(target.x+90,target.y+target.height-3)
    assert.equal(await row(page,'DELTA').getAttribute('data-drop'),'after')
    assert.equal(await row(page,'DELTA').getAttribute('data-drop-path'),'Part B, Question 3')
    await page.mouse.up()
    const before=await tree(page)
    await page.locator('#modalBody').getByText('Part A, Question 1 part a').waitFor()
    assert.match(await page.locator('#modalBody').textContent(),/Part B, Question 3/)
    await page.locator('#modalCancel').click()
    assert.deepEqual(await tree(page),before)
    await drop(page,'ALPHA ONE','DELTA',.85)
    await page.locator('#modalApply').click()
    assert.deepEqual((await tree(page))[1],['CHARLIE','DELTA',['ALPHA ONE',['ALPHA DEEP']]])
    assert.deepEqual(await heading(page),['Part B','Question 3'])
    await undo(page)
    assert.deepEqual(await tree(page),before)
    // Too deep, inside itself, or where it already is: nothing changes and there is nothing to undo.
    const steps=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('qedraft.library.v1')).documents.at(-1).updated)
    const when=await steps()
    await drop(page,'ALPHA','ALPHA DEEP',.2)
    await drop(page,'ALPHA','BRAVO',.2)
    await drop(page,'BRAVO','ALPHA DEEP',.5)
    if (await page.locator('dialog[open]').count()) await page.locator('#modalCancel').click()
    await drop(page,'ALPHA ONE','ALPHA LOW',.2)
    await page.locator('#appNotice').getByText('There is no room for another level there.').waitFor()
    assert.deepEqual(await tree(page),before)
    assert.equal(await steps(),when)
    await drop(page,'BRAVO',page.locator('.outline-section').nth(1),.5)
    assert.deepEqual((await tree(page))[1],['CHARLIE','DELTA','BRAVO'])
    await page.close()
  },
  'the same moves work from the keyboard':async()=>{
    const page=await start()
    await row(page,'BRAVO').locator('.outline-select').focus()
    await page.keyboard.press('Shift+F10')
    await page.getByRole('menuitem',{name:'Move up',exact:true}).focus()
    await page.keyboard.press('Enter')
    assert.deepEqual((await tree(page))[0].map(item=>[item].flat()[0]),['BRAVO','ALPHA'])
    assert.equal(await page.evaluate(()=>document.activeElement.closest('.outline-row')?.innerText.includes('BRAVO')),true)
    await page.keyboard.press('Shift+F10')
    await page.getByRole('menuitem',{name:'Move…',exact:true}).focus()
    await page.keyboard.press('Enter')
    const place=page.locator('#modalBody [name=place]')
    const options=await place.locator('option').allTextContents()
    assert(options.includes('Under Part A, Question 2 part a'),options.join())
    assert(!options.some(item=>/Under Part A, Question 1$/.test(item)),'never inside itself')
    await place.selectOption({label:'Part B, as a main question'})
    await page.locator('#modalBody [name=anchor]').selectOption({label:'Before Question 2'})
    assert.match(await page.locator('.move-result').textContent(),/Part B, Question 2/)
    await page.locator('#modalApply').click()
    assert.deepEqual((await tree(page))[1],['CHARLIE','BRAVO','DELTA'])
    await act(page,'BRAVO','Move…')
    await place.selectOption({label:'Under Part A, Question 1'})
    assert.match(await page.locator('.move-result').textContent(),/Part A, Question 1 part c/)
    await page.locator('#modalApply').click()
    assert.deepEqual(await heading(page),['Part A','Question 1, part c'])
    await page.close()
  },
  'only adding a section points the next question at it':async()=>{
    const page=await start()
    await choose(page,'BRAVO')
    const sections=page.locator('.outline-section button:not(.section-toggle)')
    await sections.nth(1).click()
    await page.locator('#modalCancel').click()
    await page.locator('#addQuestion').click()
    await type(page,'AFTER CANCEL')
    assert.deepEqual((await tree(page)).map(items=>items.length),[3,2])
    await sections.nth(1).click()
    await page.locator('#modalBody [name=name]').fill('Part B2')
    await page.locator('#modalApply').click()
    await page.locator('#addQuestion').click()
    await type(page,'AFTER EDIT')
    assert.deepEqual((await tree(page)).map(items=>items.length),[4,2])
    const addSection=async()=>{
      await page.locator('.outline-create').getByRole('button',{name:'Add',exact:true}).click()
      await page.locator('#addSection').click()
      await page.locator('#modalBody [name=name]').fill('Part C')
      await page.locator('#modalApply').click()
      await page.getByText('Adding to Part C').waitFor()
    }
    await addSection()
    await page.locator('#addQuestion').click()
    await type(page,'IN C')
    assert.equal(await page.getByText('Adding to Part C').isVisible(),false)
    assert.deepEqual((await tree(page)).map(items=>items.length),[4,2,1])
    await undo(page)
    await undo(page)
    assert.equal((await assessment(page)).sections.at(-1).questions.length,0)
    await choose(page,'CHARLIE')
    await page.locator('#addQuestion').click()
    await type(page,'AFTER UNDO')
    assert.deepEqual((await tree(page)).map(items=>items.length),[4,3,0])
    await page.close()
  },
  'a width drag is one step, and Escape leaves the widths alone':async()=>{
    const file=test()
    file.assessment.sections[0].questions[0].subquestionLayout={preset:'custom',columns:2,weights:[1,3]}
    const page=await start(file)
    const weights=async()=>(await assessment(page)).sections[0].questions[0].subquestionLayout.weights
    await choose(page,'ALPHA')
    await openLayout(page)
    const handle=page.locator('.layout-width-handle')
    const drag=async finish=>{
      const box=await handle.boundingBox()
      await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
      await page.mouse.down()
      for (let step=1;step<=6;step++) {
        await page.mouse.move(box.x+box.width/2+step*12,box.y+box.height/2)
        await page.waitForTimeout(150)
      }
      await finish()
    }
    await drag(async()=>{await page.keyboard.press('Escape');await page.mouse.up()})
    assert.equal(await page.locator('dialog[open]').count(),1)
    assert.deepEqual(await weights(),[1,3])
    await drag(async()=>{
      assert.deepEqual(await weights(),[1,3],'nothing is saved while dragging')
      await page.mouse.up()
    })
    const [first,second]=await weights()
    assert(first>1.2 && second<2.8,`${first} ${second}`)
    // Reordering keeps the keyboard inside the dialog.
    const later=page.getByRole('button',{name:'Move a) later'})
    await later.focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(()=>Boolean(document.activeElement.closest('dialog .layout-order'))),true)
    await page.locator('#modalApply').click()
    await undo(page)
    assert.deepEqual(await weights(),[first,second])
    await undo(page)
    assert.deepEqual(await weights(),[1,3])
    await page.close()
  },
  'a repeated number is reported and put right without changing it silently':async()=>{
    const file=test()
    file.assessment.sections[0].questions[1].start=1
    const page=await start(file)
    assert.equal((await assessment(page)).sections[0].questions[1].start,1)
    await choose(page,'BRAVO')
    const problem=page.locator('#numberProblem')
    await problem.getByText('The number 1. is used twice.').waitFor()
    await problem.getByRole('button',{name:'Continue numbering'}).click()
    assert.equal(await problem.isVisible(),false)
    assert.equal(await row(page,'BRAVO').locator('.outline-number').textContent(),'2.')
    await undo(page)
    await problem.getByRole('button',{name:'Continue numbering'}).waitFor()
    await page.locator('#printBtn').click()
    await page.locator('#reviewSummary').getByRole('button',{name:'Continue numbering'}).click()
    assert.equal((await assessment(page)).sections[0].questions[1].start,0)
    await page.locator('#backToWriting').click()
    await choose(page,'BRAVO')
    await openSettings(page)
    await page.locator('[name=numberingChoice]').selectOption('custom')
    await page.locator('#propertyFields [name=format]').fill('%1.')
    await page.close()
  },
}
const wanted=process.env.QEDRAFT_CHECK
// The marks field above the question and the one beside a part follow the same rules. `rest` is what the others add up to.
const markFields={
  header:{text:'BRAVO',rest:14,find:sections=>sections[0].questions[1],open:page=>page.locator('#questionMarks')},
  part:{text:'ALPHA TWO',rest:12,find:sections=>sections[0].questions[0].children[1],open:async page=>{
    const input=page.getByRole('spinbutton',{name:'Marks for part b)'})
    if (!await input.count()) await page.getByRole('button',{name:/marks for part b\)$/}).click()
    return input
  }},
}
for (const [name,{text,rest,find,open}] of Object.entries(markFields)) checks['marks in the '+name+' field']=async()=>{
  const page=await start()
  await choose(page,text)
  const part=async()=>find((await assessment(page)).sections)
  const total=()=>page.locator('#marksStatus').textContent()
  assert.equal(await total(),'15 marks')
  for (const [value,saved,shown] of /** @type {[string,number|null,string][]} */ ([['0.125',.125,rest+'.125 marks'],['0',0,rest+' marks'],['',null,rest+' marks'],['9999',9999,rest+9999+' marks']])) {
    const field=await open(page)
    await field.fill(value)
    await field.press('Tab')
    assert.equal(await total(),shown,value)
    assert.equal((await part()).marks,saved,value)
  }
  await undo(page)
  assert.equal((await part()).marks,null)
  await undo(page)
  assert.equal((await part()).marks,0)
  let field=await open(page)
  await field.fill('3')
  await field.press('Tab')
  for (const wrong of ['-1','10000']) {
    field=await open(page)
    await field.fill(wrong)
    await field.press('Enter')
    assert.equal(await field.evaluate(node=>node===document.activeElement),true,'a wrong value can still be edited')
    assert.equal(await page.locator('.mark-problem').textContent(),'Enter a number from 0 to 9999.')
    assert.equal(await field.evaluate(node=>document.getElementById(node.getAttribute('aria-describedby')).textContent),'Enter a number from 0 to 9999.')
    assert.equal(await total(),rest+3+' marks')
    await field.press('Tab')
    assert.equal(await field.inputValue(),wrong)
    await page.getByRole('button',{name:'Revert'}).click()
    assert.equal(await page.locator('.mark-problem').count(),0)
    assert.equal(await field.inputValue(),'3')
    await field.press('Tab')
  }
  // Tabbing through a calculated total does not turn it into a manual one, and Escape puts everything back.
  await choose(page,'ALPHA')
  const header=page.locator('#questionMarks')
  assert.equal(await header.getAttribute('placeholder'),'5')
  await header.focus()
  await header.press('Tab')
  assert.equal((await assessment(page)).sections[0].questions[0].marks,null)
  await header.fill('6')
  await header.press('Tab')
  await page.getByRole('button',{name:'Keep 6 marks'}).click()
  const kept=(await assessment(page)).sections[0].questions[0]
  await header.fill('8')
  await header.fill('9')
  await header.press('Escape')
  const {marks,acceptedMarks}=(await assessment(page)).sections[0].questions[0]
  assert.deepEqual([marks,acceptedMarks],[6,kept.acceptedMarks])
  assert.equal(await header.inputValue(),'6')
  await undo(page)
  assert.equal((await assessment(page)).sections[0].questions[0].acceptedMarks??null,null,'Escape left nothing to undo')
  await page.close()
}
for (const name of ['MCR3U Trigonometry Part 1','MCR3U Trigonometry Part 1 - linked labels']) checks['the stale total on '+name]=async()=>{
  const page=await start(JSON.parse(readFileSync(new URL(`../output/pdf/${name}.qedraft`,import.meta.url),'utf8')))
  const before=(await assessment(page)).preface
  const cover=()=>page.locator('#printEditor').evaluate(node=>node.textContent.slice(0,300))
  assert.match(await cover(),/\/64 marks/)
  assert.equal(await page.locator('#marksStatus').textContent(),'66 marks')
  await page.locator('#printBtn').click()
  await page.locator('#reviewSummary').getByText('It says 64 marks, but the questions add up to 66.').waitFor()
  await page.locator('#reviewPrint:enabled').waitFor()
  await page.locator('#reviewSummary').getByRole('button',{name:'See the title'}).click()
  await page.locator('.cover-note').getByText('The title says 64 marks, but the questions add up to 66.').waitFor()
  assert.deepEqual((await assessment(page)).preface,before,'looking changes nothing')
  // Importing this copy leaves a title design that no longer describes the line, so it can only be inspected.
  if (name.endsWith('linked labels')) {
    assert.equal(await page.getByRole('button',{name:'Correct the total…'}).count(),0)
    await page.close()
    return
  }
  await page.locator('.cover-note').getByRole('button',{name:'Correct the total…'}).click()
  assert.equal(await page.locator('.cover-change').textContent(),'Now/64 marksBecomes/66 marks')
  await page.locator('#modalApply').click()
  assert.match(await cover(),/\/66 marks/)
  assert.equal(await page.locator('.cover-note').isVisible(),false)
  await page.locator('#backToQuestion').click()
  await page.locator('.outline-row[data-level="1"] .outline-select').nth(1).click()
  await page.locator('#questionMarks').fill('5')
  assert.match(await cover(),/\/70 marks/)
  await undo(page)
  assert.match(await cover(),/\/66 marks/)
  await page.reload()
  await page.locator('#editor .ProseMirror').waitFor()
  assert.match(await cover(),/\/66 marks/)
  const linked=(await assessment(page)).preface
  assert.deepEqual(linked.slice(0,-1),before.slice(0,-1))
  assert.deepEqual(linked.at(-1).attrs,before.at(-1).attrs)
  // Later changes to the title keep the linked line.
  await page.locator('#assessmentSettings').click()
  await page.locator('.title-field').filter({hasText:'Subtitle'}).locator('[name=enabled]').check()
  await page.getByRole('textbox',{name:'Subtitle text'}).fill('Spring')
  assert.match(await cover(),/\/66 marks/)
  await page.locator('#backToQuestion').click()
  await undo(page)
  assert.deepEqual((await assessment(page)).preface,linked)
  await page.close()
}
checks['every total says where it comes from']=async()=>{
  const file=test()
  file.assessment.sections[0].questions[1]={...question('BRAVO',4),unmarked:true}
  const page=await start(file)
  const why=page.locator('#propertyTotal'),marks=page.locator('#questionMarks')
  await choose(page,'ALPHA')
  assert.equal(await why.textContent(),'2 + 3 = 5 marks')
  await marks.fill('6')
  assert.match(await why.textContent(),/^You set 6\. The parts add up to 5\. /)
  await page.getByRole('button',{name:'Keep 6 marks'}).click()
  assert.equal(await why.textContent(),'You set 6. The parts add up to 5.')
  assert.equal(await why.evaluate(node=>node.classList.contains('mark-warning')),false)
  await choose(page,'ALPHA TWO')
  await page.getByRole('button',{name:'3 marks, edit marks for part b)'}).click()
  await page.getByRole('spinbutton',{name:'Marks for part b)'}).fill('5')
  await choose(page,'ALPHA')
  await page.getByRole('button',{name:'Use 7 marks'}).click()
  assert.equal(await why.textContent(),'2 + 5 = 7 marks')
  assert.equal(await page.locator('#marksStatus').textContent(),'20 marks')
  // A saved test that says both keeps its score and its setting until the teacher chooses.
  await choose(page,'BRAVO')
  assert.match(await why.textContent(),/^This counts 4 marks, but No marks is also chosen\./)
  assert.equal((await assessment(page)).sections[0].questions[1].unmarked,true)
  await page.getByRole('button',{name:'Turn off No marks'}).click()
  assert.equal(await why.isVisible(),false)
  await openSettings(page)
  const none=page.locator('#propertyFields [name=unmarked]')
  assert(await none.isDisabled())
  assert.equal(await page.locator('#noMarksAdvice').textContent(),'To choose this, clear Marks first.')
  await marks.fill('')
  assert.equal(await why.textContent(),'No marks yet')
  await marks.fill('0')
  assert.equal(await why.textContent(),'Worth 0 marks')
  await marks.fill('')
  await none.check()
  assert.equal(await why.textContent(),'No marks')
  await marks.fill('4')
  assert.equal(await none.isChecked(),false)
  await page.locator('#propertyFields [name=markOverride]').check()
  await page.locator('#propertyFields [name=markFormat]').selectOption({label:'Not printed'})
  assert.equal(await why.textContent(),'Not printed')
  assert.equal(await page.locator('#marksStatus').textContent(),'20 marks')
  await choose(page,'ALPHA')
  await openSettings(page)
  assert(await none.isDisabled())
  assert.equal(await page.locator('#noMarksAdvice').textContent(),'Choose this in each part instead.')
  await page.close()
}
const results=await Promise.allSettled(Object.entries(checks).filter(([name])=>!wanted||name.includes(wanted)).map(async([name,run])=>{
  try {await run()} catch (error) {throw new Error(`${name}\n${error.stack}`,{cause:error})}
}))
await browser.close()
const failures=results.filter(result=>result.status==='rejected').map(result=>result.reason.message)
assert.equal(failures.length,0,failures.join('\n\n'))
assert.deepEqual(problems,[])
console.log('Moves by mouse, menu and keyboard, section targets, width drags and repeated numbers passed.')
