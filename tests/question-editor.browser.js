// Every question, part and smaller part has the same controls right under its words: one for the answer space, one for
// the teacher's own answer, and its settings. What they do shows on the printed page at once, and the other way round.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {chooseSpace,itemBar,openSettings,spaceKinds,writingAt} from './item-controls.js'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const problems=[]
const empty=()=>({type:'doc',content:[{type:'paragraph'}]})
const line=text=>({type:'paragraph',content:[{type:'text',text}]})
const space=(kind,height)=>({type:'workingSpace',attrs:{kind,height}})
const question=(content,extra={})=>({content:{type:'doc',content:[content].flat().map(item=>typeof item==='string'?line(item):item)},answer:empty(),scheme:empty(),children:[],marks:1,...extra})
const family=()=>[question('Directions',{marks:null,children:[question('ALPHA'),question('BRAVO',{marks:null,children:[question('DEEP'),question('DEEPER')]})]}),question('CHARLIE')]
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const questions=page=>saved(page).then(()=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return library.documents.find(item=>item.id===library.active).assessment.sections[0].questions
}))
const open=async(items,{preview=true,...options}={})=>{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',...options})
  page.setDefaultTimeout(8000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  await page.locator('#editor .ProseMirror').waitFor()
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  const file={format:'qedraft',version:1,title:'Editor',page:{},doc:empty(),assessment:{preface:[],sections:[{title:'',questions:items}]}}
  await page.locator('#fileInput').setInputFiles({name:'editor.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))})
  await page.waitForFunction(()=>document.querySelector('#docName').value==='Editor')
  await saved(page)
  if (preview && await page.locator('#previewToggle[aria-expanded=false]').isVisible()) await page.locator('#previewToggle').click()
  await page.waitForTimeout(150)
  return page
}
const prompt=(page,text)=>page.locator('#questionEditors .ProseMirror').filter({hasText:new RegExp('^'+text+'$')})
const undo=async page=>{await page.locator('[data-cmd=undo]').click();await saved(page)}
const heights=page=>page.locator('#printEditor :is(.working-space,.diagram)').evaluateAll(nodes=>nodes.map(node=>node.offsetHeight||Math.round(node.getBoundingClientRect().height)))

const checks={
  async 'the same control gives a question, a part and a smaller part their space'() {
    const page=await open(family())
    const find={Directions:items=>items[0],ALPHA:items=>items[0].children[0],DEEP:items=>items[0].children[1].children[0],CHARLIE:items=>items[1]}
    for (const [text,pick] of Object.entries(find)) {
      if (text==='CHARLIE') await page.locator('#nextQuestion').click()
      await prompt(page,text).click()
      const bar=itemBar(page),own=async()=>{const {work,height}=pick(await questions(page));return [work,height]}
      const label=()=>bar.locator('.space-kind').getAttribute('aria-label')
      assert.equal(await label(),'Answer space: None',text)
      assert.equal(await bar.locator('.space-amount').isVisible(),false,'no size without a space')
      await chooseSpace(page,'Lined space')
      assert.deepEqual(await own(),['Lined',96])
      // Lines are counted, and the number can be typed or pressed.
      const lines=bar.getByLabel('Number of lines')
      assert.equal(await lines.inputValue(),'4')
      await lines.fill('6')
      assert.deepEqual(await own(),['Lined',144])
      assert.deepEqual(await heights(page),[144])
      await bar.getByRole('button',{name:'More space'}).click()
      assert.equal(await lines.inputValue(),'7')
      await lines.press('ArrowDown')
      await lines.press('ArrowDown')
      assert.deepEqual([await lines.inputValue(),await own()],['5',['Lined',120]])
      // A size that cannot print changes nothing, and an empty one goes back to what there is.
      await lines.fill('0')
      await prompt(page,text).click()
      assert.equal(await lines.getAttribute('aria-invalid'),'true')
      assert.equal(await bar.locator('.field-error').textContent(),'Enter 1 to 32.')
      assert.deepEqual(await own(),['Lined',120])
      await lines.fill('')
      await prompt(page,text).click()
      assert.equal(await lines.getAttribute('aria-invalid'),null)
      assert.deepEqual([await lines.inputValue(),await own()],['5',['Lined',120]])
      // Another kind keeps the size, in inches.
      await chooseSpace(page,'Graph paper')
      assert.deepEqual([await bar.getByLabel('Height in inches').inputValue(),(await own())[0]],['1.33','Graph paper'])
      await bar.getByLabel('Height in inches').fill('2')
      assert.deepEqual(await own(),['Graph paper',192])
      assert.deepEqual(await heights(page),[192])
      await chooseSpace(page,'None')
      assert.equal((await own())[0],'None')
      assert.deepEqual(await heights(page),[])
      assert.equal(await label(),'Answer space: None')
      await undo(page)
      assert.deepEqual(await own(),['Graph paper',192])
      await chooseSpace(page,'None')
    }
    await page.close()
  },
  async 'space that is in the text has the same control, and the words stay as they were'() {
    const page=await open([question([space('Blank',60),'Solve it.',space('Lined',96),{type:'paragraph'}]),question('Next')])
    const kinds=async()=>(await questions(page))[0].content.content.map(node=>node.type==='workingSpace'?node.attrs.kind+' '+node.attrs.height:node.type)
    await page.getByText('Solve it.').first().click()
    await page.keyboard.press('End')
    assert.deepEqual(await spaceKinds(page),['Lined space'])
    await itemBar(page).getByRole('button',{name:'More space'}).click()
    assert.deepEqual(await kinds(),['Blank 60','paragraph','Lined 120','paragraph'])
    assert.deepEqual(await heights(page),[60,120])
    await chooseSpace(page,'Graph paper')
    assert.deepEqual(await kinds(),['Blank 60','paragraph','Graph paper 128','paragraph'])
    await page.locator('#editor .ProseMirror').focus()
    await page.keyboard.type(' Now')
    assert.match(await page.locator('#editor .ProseMirror').textContent(),/Solve it\. Now/,'the cursor stayed where it was')
    await chooseSpace(page,'None')
    assert.deepEqual(await kinds(),['Blank 60','paragraph','paragraph'])
    assert.deepEqual(await spaceKinds(page),['None'])
    await undo(page)
    assert.deepEqual(await kinds(),['Blank 60','paragraph','Graph paper 128','paragraph'])
    // A plane cannot stand in the text, so it goes under it.
    await chooseSpace(page,'Coordinate plane')
    const [first]=await questions(page)
    assert.deepEqual([first.work,first.content.content.filter(node=>node.type==='workingSpace').length],['Coordinate plane',1])
    // The space has its controls under it. Only one elsewhere in the text needs the bar over the writing.
    await undo(page)
    await page.locator('#editor .working-space').last().click()
    assert.equal(await page.locator('#selectionTools').isVisible(),false)
    await page.locator('#editor .working-space').first().click()
    assert.equal(await page.locator('#selectionTools').isVisible(),true)
    await page.close()
  },
  async 'an unfinished equation is settled before a control changes anything'() {
    const page=await open([question('ALPHA',{marks:null,children:[question(['Solve ',space('Lined',96)]),question('BRAVO')]})])
    await page.getByRole('textbox',{name:'Part a) rich-text editor'}).locator('p').first().click()
    const part=async()=>(await questions(page))[0].children[0]
    const write=async keys=>{
      await page.locator('#startEquation').click()
      await page.locator('math-field').waitFor()
      await page.waitForFunction(()=>document.activeElement?.tagName==='MATH-FIELD')
      await page.keyboard.type(keys)
    }
    await write('x/')
    for (const control of ['.space-kind','[aria-label="More space"]','.part-settings','.part-actions']) {
      await page.locator('.active-part '+control).click()
      await page.locator('#equationProblem').waitFor()
      assert.equal(await page.locator('math-field').count(),1,control)
      assert.deepEqual(await page.locator('.numbering-menu:visible,#questionSettings:visible').count(),0,control)
    }
    assert.equal((await part()).content.content.find(node=>node.type==='workingSpace').attrs.height,96)
    await page.locator('#equationCancel').click()
    // One that is finished is kept, together with the new size.
    await write('y')
    await page.locator('.active-part [aria-label="More space"]').click()
    const {content}=await part()
    assert.equal(content.content.find(node=>node.type==='workingSpace').attrs.height,120)
    assert.match(JSON.stringify(content),/equationInline/)
    await page.close()
  },
  async 'a drag on the page shows under the question while it goes on'() {
    const page=await open([question('ALPHA',{work:'Lined',height:96}),question('Next')])
    const box=await page.locator('#printEditor .working-space').boundingBox()
    const size=page.locator('.space-amount input:visible'),drawn=()=>page.locator('#questionEditors .answer-space').evaluate(node=>node.offsetHeight)
    const drag=async()=>{
      await page.mouse.move(box.x+box.width/2,box.y+box.height-2)
      await page.mouse.down()
      await page.mouse.move(box.x+box.width/2,box.y+box.height+80,{steps:5})
    }
    await drag()
    const during=Number(await size.inputValue())
    assert(during>4,'the number follows: '+during)
    assert.equal(await drawn(),during*24)
    assert.equal((await questions(page))[0].height,96,'nothing is saved yet')
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual([await size.inputValue(),await drawn()],['4',96])
    await drag()
    await page.mouse.up()
    assert.deepEqual([Number(await size.inputValue()),(await questions(page))[0].height],[during,during*24])
    // Closing it on the page is None here.
    const now=await page.locator('#printEditor .working-space').boundingBox()
    await page.mouse.move(now.x+now.width/2,now.y+now.height-2)
    await page.mouse.down()
    await page.mouse.move(now.x+now.width/2,now.y-30,{steps:5})
    await page.mouse.up()
    assert.deepEqual(await spaceKinds(page),['None'])
    await page.close()
  },
  async 'the rest of the page and the same space for every part work with the page closed'() {
    const page=await open(family(),{preview:false})
    assert.equal(await page.locator('#previewToggle').getAttribute('aria-expanded'),'false')
    await prompt(page,'DEEP').click()
    await chooseSpace(page,'One line')
    await itemBar(page).locator('.space-kind').click()
    assert(await page.getByRole('menuitem',{name:'Fill the rest of the page'}).isDisabled(),'one line cannot fill a page')
    await page.getByRole('menuitem',{name:'Same space for every part'}).click()
    assert.deepEqual((await questions(page))[0].children[1].children.map(part=>[part.work,part.height]),[['Answer line',28],['Answer line',28]])
    await undo(page)
    await page.locator('#nextQuestion').click()
    await chooseSpace(page,'Lined space')
    await itemBar(page).locator('.space-kind').click()
    await page.getByRole('menuitem',{name:'Fill the rest of the page'}).click()
    const tall=(await questions(page))[1].height
    assert(tall>300 && tall%24===0,'fills the page: '+tall)
    assert.equal(await page.locator('#sheets .sheet').count(),1)
    assert.equal(Number(await page.locator('.space-amount input:visible').inputValue()),tall/24)
    await page.close()
  },
  async 'selecting marks one place, moves nothing, and shows what can be done there'() {
    const page=await open(family())
    const places=()=>page.locator('#questionEditors > *:visible').evaluateAll(nodes=>nodes.map(node=>{const {top,height}=node.getBoundingClientRect();return [Math.round(top),Math.round(height)]}))
    await prompt(page,'Directions').click()
    const before=await places()
    for (const [text,where] of [['ALPHA','Question 1, part a'],['DEEPER','Question 1, part ii'],['BRAVO','Question 1, part b'],['Directions','Question 1']]) {
      await prompt(page,text).click()
      await page.mouse.move(5,5)
      assert.equal(await writingAt(page),where)
      assert.deepEqual(await page.locator('.active-item .ProseMirror').allTextContents(),[text])
      assert.deepEqual(await places(),before,text+' moves nothing')
      assert.equal(await page.locator('.part-actions').evaluateAll(nodes=>nodes.filter(node=>node.checkVisibility({visibilityProperty:true})).length),text==='Directions'?0:1)
    }
    assert.deepEqual(await page.locator('.item-scope:visible').allTextContents(),['Whole question'])
    // The heading and its menu stay about the whole question, and a part has a menu of its own.
    await prompt(page,'ALPHA').click()
    assert.equal(await page.locator('#selectedQuestion').textContent(),'Question 1')
    await page.locator('.active-part .part-actions').click()
    await page.getByRole('menuitem',{name:'Make a copy'}).click()
    assert.equal((await questions(page))[0].children.length,3)
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Make a copy'}).click()
    assert.equal((await questions(page)).length,3)
    // A question of one piece needs no mark, and all of its controls show.
    await page.locator('#nextQuestion').click()
    assert.equal(await page.locator('.active-item').count(),0)
    assert.equal(await page.locator('.item-scope:visible').count(),0)
    await page.close()
  },
  async 'settings open beside what they are for, and say what was chosen'() {
    const page=await open(family())
    const panel=page.locator('#questionSettings'),name=page.locator('#questionSettingsName')
    assert.equal(await panel.isVisible(),false)
    await openSettings(page)
    assert.equal(await name.textContent(),'Question 1 settings')
    await panel.locator('[name=partLayout]').selectOption('two')
    await panel.locator('[name=breakBefore]').check()
    await panel.locator('[name=category]').selectOption('Thinking')
    assert.equal(await page.locator('#questionSummary').textContent(),'Two columns · New page · Thinking')
    await page.keyboard.press('Escape')
    assert.equal(await panel.isVisible(),false)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'questionSettingsToggle')
    // A part has its own, and its width only while the parts are in columns.
    await prompt(page,'ALPHA').click()
    await openSettings(page)
    assert.equal(await name.textContent(),'Part a) settings')
    assert.equal(await panel.locator('[name=partLayout]').count(),0)
    await panel.locator('[name=partWidth]').selectOption('full')
    await panel.locator('[name=category]').selectOption('Application')
    const own=page.locator('.active-part .settings-summary')
    assert.equal(await own.textContent(),'Full width · Application')
    let [first]=await questions(page)
    assert.deepEqual([first.category,first.children[0].category,first.children[0].subquestionCell.span],['Thinking','Application','full'])
    // Undo keeps the panel open and shows what came back. Writing elsewhere closes it.
    await page.keyboard.press('Escape')
    await undo(page)
    assert.equal(await own.textContent(),'Full width')
    await openSettings(page)
    assert.equal(await panel.locator('[name=category]').inputValue(),(await questions(page))[0].children[0].category)
    await prompt(page,'Directions').click()
    assert.equal(await panel.isVisible(),false)
    assert.equal(await page.locator('[aria-controls=questionSettings][aria-expanded=true]').count(),0)
    // Tab goes on from the button it belongs to, and it stays on the panel however little room there is.
    await prompt(page,'DEEP').click()
    await openSettings(page)
    const [inner,outer]=await Promise.all([panel.boundingBox(),page.locator('#questionPanel').boundingBox()])
    assert(inner.x>=outer.x && inner.x+inner.width<=outer.x+outer.width && inner.y>=outer.y && inner.y+inner.height<=outer.y+outer.height)
    await panel.locator('[name=start]').focus()
    await page.keyboard.press('Tab')
    assert.equal(await panel.isVisible(),false)
    assert.equal(await page.evaluate(()=>document.activeElement.className.includes('part-settings')),true)
    // Arranging takes over from the panel and comes back to its button.
    await prompt(page,'Directions').click()
    await openSettings(page)
    await page.locator('#subquestionLayout').click()
    assert.equal(await panel.isVisible(),false)
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'questionSettingsToggle')
    ;[first]=await questions(page)
    assert.equal(first.breakBefore,true)
    await page.close()
  },
  async 'everything fits and works on a phone'() {
    const page=await open(family(),{viewport:{width:375,height:760},hasTouch:true,isMobile:true})
    await prompt(page,'DEEP').tap()
    await chooseSpace(page,'Lined space')
    await itemBar(page).getByRole('button',{name:'More space'}).tap()
    assert.equal((await questions(page))[0].children[1].children[0].height,120)
    assert.deepEqual(await page.evaluate(()=>{
      const panel=document.querySelector('#questionPanel').getBoundingClientRect()
      return [...document.querySelectorAll('#questionPanel :is(button,input)')].filter(node=>node.checkVisibility({visibilityProperty:true}) && !node.closest('#editorCommands'))
        .filter(node=>{const box=node.getBoundingClientRect();return box.left<panel.left || box.right>panel.right+.5}).map(node=>node.className||node.id)
    }),[])
    await page.locator('.active-part .part-settings').tap()
    const box=await page.locator('#questionSettings').boundingBox()
    assert(box.x>=0 && box.x+box.width<=375 && box.y+box.height<=760)
    await page.locator('#closeQuestionSettings').tap()
    await page.close()
  },
}
try {
  const wanted=process.env.QEDRAFT_CHECK,failed=[]
  const queue=Object.entries(checks).filter(([name])=>!wanted||name.includes(wanted))
  await Promise.all(Array.from({length:3},async()=>{
    while (queue.length) {
      const [name,run]=queue.shift()
      try {await run()} catch (error) {failed.push(name+': '+error.stack.split('\n').filter(text=>!/node:internal/.test(text)).slice(0,16).join('\n'))}
    }
  }))
  if (failed.length) throw new Error(failed.join('\n\n'))
  assert.deepEqual(problems,[])
  console.log('One answer space control, settings beside what they are for and one clear selection passed.')
} finally {
  await browser.close()
}
