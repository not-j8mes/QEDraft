// The Document Editor: everything on the printed pages is written and changed where it prints.
import assert from 'node:assert/strict'
import {frames,line,lineEnd,lined,mod,open,question,run,stored,storedTest,words} from './page-tools.js'

const item=(page,index,level=1)=>page.locator(`#printEditor .question[data-level="${level}"]`).nth(index)
const prompt=(page,index,level=1)=>item(page,index,level).locator(':scope > .question-content > p').first()
const maths=latex=>({type:'equationInline',attrs:{latex}})
const saved=async page=>(await stored(page)).map(words)
const title=()=>({titleDesign:{layout:'Classic',studentDateSameRow:true,items:[
  {key:'student',value:'Name: ____',enabled:true,alignment:'auto'},{key:'date',value:'Date: ____',enabled:true,alignment:'auto'},
  {key:'assessmentTitle',value:'Unit 3',enabled:true,alignment:'auto',bold:true},{key:'marks',value:'',enabled:true,linked:true,alignment:'auto'}]},
  preface:[{type:'columns',attrs:{count:2,titleRow:true,letterWidth:true},content:[
    {type:'paragraph',attrs:{qePart:'title',textAlign:'left'},content:[{type:'text',text:'Name: ____'}]},
    {type:'paragraph',attrs:{qePart:'title',textAlign:'right'},content:[{type:'text',text:'Date: ____'}]}]},
  {type:'heading',attrs:{level:1,qePart:'title',textAlign:'center'},content:[{type:'text',text:'Unit 3',marks:[{type:'bold'}]}]},
  {type:'paragraph',attrs:{qePart:'title',textAlign:'right'},content:[{type:'text',text:'Total marks: '},{type:'totalMarks',attrs:{}}]},
  {type:'paragraph',attrs:{qePart:'instructions'},content:[{type:'text',text:'Show your work.'}]}]})

const checks={
  async 'words are typed into a question where it prints'() {
    const page=await open([question('Solve'),question('Two')])
    await prompt(page,0).click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' for x.')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Show each step.')
    assert.deepEqual(await saved(page),['Solve for x. Show each step.','Two'])
    // The numbers and the marks around the words are still there, and the paper says the same.
    assert.match(await item(page,0).innerText(),/1\.[\s\S]*\[2 marks\][\s\S]*Solve for x\./)
    const print=await page.evaluate(()=>document.querySelector('#sheets').textContent)
    assert(print.includes('Solve for x.') && print.includes('Show each step.'))
    await page.keyboard.press(mod+'+z')
    await page.keyboard.press(mod+'+z')
    assert.equal((await saved(page))[0],'Solve')
  },
  async 'numbers, marks and totals cannot be typed over'() {
    const page=await open([question('One',{children:[question('a'),question('b')],marks:null}),question('Two')])
    await prompt(page,1).click()
    await page.keyboard.press(mod+'+a')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Backspace')
    const test=await stored(page)
    assert.equal(test.length,2,'a question with marks stays when its words are deleted')
    assert.equal(test[1].marks,2)
    assert.match(await item(page,1).innerText(),/2\.[\s\S]*\[2 marks\]/)
    assert.equal(await prompt(page,1).getAttribute('data-placeholder'),'Type the question')
    await page.keyboard.type('Back again')
    assert.deepEqual(await saved(page),['One','Back again'])
  },
  async 'the title, the instructions and a section name are written in place'() {
    const page=await open([],{},{...title(),sections:[{title:'Part A',questions:[question('One')]},{title:'Part B',questions:[question('Two')]}]})
    await page.locator('#printEditor h1').click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' test')
    await page.locator('#printEditor p',{hasText:'Show your work.'}).click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' No calculators.')
    await page.locator('#printEditor h2',{hasText:'Part B'}).click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(': Graphs')
    const {assessment}=await storedTest(page)
    assert.equal(assessment.titleDesign.items.find(({key})=>key==='assessmentTitle').value,'Unit 3 test')
    assert.equal(assessment.sections[1].title,'Part B: Graphs')
    assert.equal(assessment.preface.at(-1).content[0].text,'Show your work. No calculators.')
    assert.equal(assessment.preface.at(-1).attrs.qePart,'instructions')
    // The settings of the test show what was written on the page.
    await page.locator('#assessmentSettings').click()
    await page.locator('[data-assessment-editor=title]').click()
    assert(await page.evaluate(()=>[...document.querySelectorAll('#setupContent input')].some(input=>input.value==='Unit 3 test')))
  },
  async 'a maths expression is typed in a sentence and changed by pressing it'() {
    const page=await open([question('Evaluate '),question('Two')])
    await prompt(page,0).click()
    await page.keyboard.press(lineEnd)
    await page.locator('#quickMath [data-math=fraction]').click()
    await page.locator('#printEditor math-field').waitFor()
    await page.waitForFunction(()=>document.activeElement.matches('math-field'))
    await page.keyboard.type('3')
    await page.keyboard.press('Tab')
    await page.keyboard.type('4')
    await page.locator('#pageToolbar #equationDone').click()
    const latex=async()=>(await stored(page))[0].content.content[0].content.find(node=>node.type==='equationInline')?.attrs.latex
    assert.equal(await latex(),String.raw`\frac34`)
    await page.keyboard.type(' exactly')
    await item(page,0).locator('.equation-inline').click()
    await page.waitForFunction(()=>document.activeElement.matches('math-field'))
    await page.keyboard.press('End')
    await page.keyboard.type('+x')
    await page.keyboard.press('Enter')
    assert.match(await latex(),/\\frac34\+x|\\frac\{3\}\{4\}\+x/)
    assert.match(words((await stored(page))[0]),/exactly$/)
  },
  async 'an equation on a line of its own keeps its place beside the marks'() {
    const page=await open([question([{type:'equationBlock',attrs:{latex:'x^2=4'}}])])
    const own=item(page,0).locator('.equation-inline,.equation-block')
    await own.click()
    await page.waitForFunction(()=>document.activeElement.matches('math-field'))
    await page.keyboard.press('End')
    await page.keyboard.type('+y')
    await page.keyboard.press('Enter')
    const [{content}]=await stored(page)
    assert.deepEqual(content.content.map(({type})=>type),['equationBlock'])
    assert.equal(content.content[0].attrs.latex,'x^2=4+y')
  },
  async 'symbols come from the maths bar, and the bar stays as it was left'() {
    const page=await open([question('The angle ')])
    await prompt(page,0).click()
    await page.keyboard.press(lineEnd)
    await page.locator('#mathBarToggle').click()
    await page.locator('#mathBar [role=tab]',{hasText:'Greek'}).click()
    await page.locator('#mathBar [aria-label=Theta]').click()
    await page.keyboard.type(' is acute.')
    const [{content}]=await stored(page)
    assert.deepEqual(content.content[0].content.map(node=>node.attrs?.latex||node.text),['The angle ',String.raw`\theta`,' is acute.'])
    await page.reload()
    await page.locator('#mathBar').waitFor()
    await page.locator('#mathBarToggle').click()
    assert.equal(await page.locator('#mathBar').isVisible(),false)
  },
  async 'formatting works on words, and a title is aligned as a whole'() {
    const page=await open([question('Make this bold')],{},title())
    await prompt(page,0).dblclick({position:{x:20,y:8}})
    await page.locator('#pageToolbar [data-cmd=bold]').click()
    const [{content}]=await stored(page)
    assert.deepEqual(content.content[0].content[0],{type:'text',marks:[{type:'bold'}],text:'Make'})
    await page.locator('#printEditor h1').click()
    await page.locator('#textTools [data-cmd=justifyRight]').click()
    const {assessment}=await storedTest(page)
    assert.equal(assessment.titleDesign.items.find(({key})=>key==='assessmentTitle').alignment,'right')
    assert.equal(await page.locator('#printEditor h1').evaluate(node=>getComputedStyle(node).textAlign),'right')
  },
  async 'tables, graphs and lines go into the question that is being written'() {
    const page=await open([question('One'),question('Two')])
    await prompt(page,1).click()
    await page.keyboard.press(lineEnd)
    await page.locator('.insert-icon[data-action=table]').click()
    await page.locator('#modalApply').click()
    await page.keyboard.type('x')
    await page.locator('#diagramMenuToggle').click()
    await page.locator('[data-action=plane]').first().click()
    await page.locator('#modalApply').click()
    const types=(await stored(page))[1].content.content.map(({type})=>type)
    assert(types.includes('table') && JSON.stringify((await stored(page))[1].content).includes('diagram'),types.join())
    assert.equal((await stored(page))[0].content.content.length,1)
  },
  async 'copied questions bring only their words'() {
    const page=await open([question('First words',lined(96)),question('Second')])
    await prompt(page,1).click()
    await page.keyboard.press(lineEnd)
    await page.evaluate(()=>{
      const data=new DataTransfer(),node=document.querySelector('#printEditor .question').cloneNode(true)
      node.querySelector('.working-space').replaceChildren()
      data.setData('text/html',node.outerHTML)
      document.querySelector('#printEditor .ProseMirror').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    })
    const [,second]=await stored(page)
    assert.match(words(second).replace(/\s+/g,' ').trim(),/^Second ?First words$/)
    assert(!JSON.stringify(second.content).includes('assessmentMark') && !JSON.stringify(second.content).includes('workingSpace'))
  },
  async 'the same test is open in the Question Editor, with the same changes'() {
    const page=await open([question('One'),question([line('Two ',maths('x'))],{children:[question('a')],marks:null})])
    await prompt(page,0,2).click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' changed')
    await page.locator('[data-view=question]').first().click()
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await page.locator('#editor .ProseMirror').innerText(),'a changed')
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' twice')
    await page.locator('.view-switch [data-view=document]').click()
    await frames(page)
    assert.match(await prompt(page,0,2).innerText(),/a changed twice/)
    assert.equal(words((await stored(page))[1].children[0]),'a changed twice')
    await page.keyboard.type('!')
    assert.equal(words((await stored(page))[1].children[0]),'a changed twice!','the cursor comes along')
  },
  async 'Backspace takes away an empty question, and Enter goes from the title to the next line'() {
    const page=await open([question('One'),question([line()],{marks:null})],{},title())
    await prompt(page,1).click()
    await page.keyboard.press('Backspace')
    await frames(page)
    assert.equal((await stored(page)).length,1)
    await page.locator('#printEditor h1').click()
    await page.keyboard.press('Enter')
    await page.keyboard.press(lineEnd)
    await page.keyboard.type('!')
    const {assessment}=await storedTest(page)
    assert.match(assessment.titleDesign.totalPattern,/!$/)
  },
}
await run(checks)
