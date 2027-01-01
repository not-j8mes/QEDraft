// The Document Editor: the toolbar over the selection, the properties, the list of pages and what goes between two blocks.
import assert from 'node:assert/strict'
import {blank,choose,find,frames,lined,mod,open,overlaps,question,run,stored,storedTest,words} from './page-tools.js'

const item=(page,index,level=1)=>page.locator(`#printEditor .question[data-level="${level}"]`).nth(index)
const tool=(page,name)=>bar(page).getByLabel(name).and(page.locator(':visible'))
const prompt=(page,index,level=1)=>item(page,index,level).locator(':scope > .question-content > p').first()
const bar=page=>page.locator('#pageToolbar')
const order=async page=>(await stored(page)).map(words).join(' ')
const seen=page=>page.evaluate(()=>[...document.querySelectorAll('#pageToolbar button, #pageToolbar input, #pageToolbar select')].filter(node=>node.checkVisibility()).map(node=>node.getAttribute('aria-label')||node.textContent))
const graph={type:'diagram',attrs:{kind:'Coordinate plane',width:240,height:240,xmin:-5,xmax:5,ymin:-5,ymax:5,step:1,xLabel:'x',yLabel:'y',label:'',dimensions:'',expression:'x^2',sides:5,angle:45}}

const checks={
  async 'the toolbar is there for what is selected, and goes when nothing is'() {
    const page=await open([question('One'),question('Two words here',{children:[question('a')],marks:null})])
    assert.equal(await bar(page).isVisible(),false,'nothing is over the page to begin with')
    await prompt(page,1).click()
    await frames(page)
    assert.match((await bar(page).getAttribute('aria-label')),/^Question 2$/)
    const [tools,own]=[await bar(page).boundingBox(),await item(page,1).boundingBox()]
    assert(tools.y+tools.height<=own.y+1,'it is over the question, and covers none of it')
    await prompt(page,0,2).click()
    await frames(page)
    assert.equal(await bar(page).getAttribute('aria-label'),'Question 2 part a')
    await prompt(page,1).dblclick({position:{x:15,y:8}})
    await frames(page)
    assert((await seen(page)).includes('Bold') && !(await seen(page)).includes('Make a copy'),'words bring formatting')
    await page.locator('.workspace').click({position:{x:6,y:300}})
    await frames(page)
    assert.equal(await bar(page).isVisible(),false)
    // Nothing of it is ever in what prints.
    assert.equal(await page.evaluate(()=>document.querySelectorAll('#printRoot :is(.page-toolbar,.question-outline,.insert-here,.page-starts)').length),0)
  },
  async 'marks, parts, copies, order and deletion are one press away'() {
    const page=await open([question('One'),question('Two'),question('Three')])
    await prompt(page,0).click()
    await bar(page).locator('#toolbarMarks').fill('7')
    assert.equal((await stored(page))[0].marks,7)
    assert.match(await item(page,0).innerText(),/\[7 marks\]/)
    await tool(page,'Move down').click()
    assert.equal(await order(page),'Two One Three')
    await tool(page,'Make a copy').click()
    assert.equal(await order(page),'Two One One Three')
    await tool(page,'Delete').click()
    assert.equal(await order(page),'Two One Three')
    await page.locator('#appNotice button').click()
    assert.equal(await order(page),'Two One One Three')
    await prompt(page,0).click()
    await tool(page,'Add part').click()
    await page.keyboard.type('First part')
    assert.deepEqual((await stored(page))[0].children.map(words),['First part'])
  },
  async 'a question is selected as a whole with its number, and then the keys are about all of it'() {
    const page=await open([question('One'),question('Two'),question('Three')])
    await item(page,1).locator('.question-label').first().click()
    await frames(page)
    assert.equal(await page.locator('.question-outlines.whole .question-outline').count(),1)
    await page.keyboard.press('Alt+ArrowUp')
    assert.equal(await order(page),'Two One Three')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Backspace')
    assert.equal(await order(page),'Two One')
    await item(page,0).locator('.question-label').first().click()
    await page.keyboard.press(mod+'+d')
    assert.equal(await order(page),'Two Two One')
    await item(page,2).locator('.question-label').first().click()
    await page.keyboard.press('Enter')
    await page.keyboard.type('!')
    assert.equal(await order(page),'Two Two One!')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await frames(page)
    assert.equal(await bar(page).isVisible(),false)
  },
  async 'the answer space is chosen and sized over the page and in the properties'() {
    const page=await open([question('One'),question('Two')])
    await prompt(page,0).click()
    await bar(page).locator('.space-kind').click()
    await choose(page,'Lined space')
    assert.equal((await stored(page))[0].work,'Lined')
    await tool(page,'Number of lines').fill('6')
    const six=(await stored(page))[0].height
    await page.locator('#inspectorToggle').click()
    assert.equal(await page.locator('#inspectorSelection').getByLabel('Number of lines').inputValue(),'6')
    await page.locator('#inspectorSelection').getByLabel('Number of lines').fill('9')
    assert((await stored(page))[0].height>six)
    assert.equal(await tool(page,'Number of lines').inputValue(),'9')
    // A press on the space itself is about the space.
    const space=await find(page,'.working-space')
    await page.mouse.click(space.middle,space.y+20)
    await frames(page)
    assert.equal(await bar(page).getAttribute('aria-label'),'Answer space')
    await tool(page,'Remove this space').click()
    assert.equal((await stored(page))[0].work,'None')
  },
  async 'the properties follow the selection'() {
    const page=await open([question('One',{children:[question('a'),question('b')],marks:null}),question(['Two',graph])])
    await page.locator('#inspectorToggle').click()
    const name=page.locator('#inspectName')
    assert.equal(await name.textContent(),'Page')
    await page.locator('#inspectorSelection [name=orientation]').selectOption('Landscape')
    assert.equal((await storedTest(page)).page.orientation,'Landscape')
    await prompt(page,0).click()
    assert.equal(await name.textContent(),'Question 1')
    await page.locator('#inspectorSelection [name=partLayout]').selectOption('two')
    assert.equal((await stored(page))[0].subquestionLayout.preset,'two')
    await page.locator('#inspectorSelection [name=breakBefore]').check()
    assert.equal((await stored(page))[0].breakBefore,true)
    await page.locator('#inspectorSelection [name=breakBefore]').uncheck()
    await page.locator('#printEditor .diagram').click()
    await frames(page)
    assert.equal(await name.textContent(),'Graph or diagram')
    await page.locator('#inspectorSelection [name=xmax]').fill('8')
    await page.locator('#inspectorSelection [name=position]').selectOption('Center')
    const own=(await stored(page))[1].content.content.find(({type})=>type==='diagram').attrs
    assert.deepEqual([own.xmax,own.position],[8,'Center'])
    assert.equal(await name.textContent(),'Graph or diagram','it is still the one that is selected')
  },
  async 'pages are listed with their questions and marks'() {
    const page=await open([question('One',blank(700)),question('Two',blank(500)),question('Three',{marks:5})])
    await page.waitForFunction(()=>document.querySelectorAll('.page-item').length===2)
    const captions=()=>page.evaluate(()=>[...document.querySelectorAll('.page-item')].map(node=>[node.querySelector('.page-questions').textContent,node.querySelector('.page-marks-total').textContent]))
    assert.deepEqual(await captions(),[['Question 1','2 marks'],['Questions 2 and 3','7 marks']])
    await page.locator('.page-thumb').nth(1).click()
    await frames(page)
    await page.waitForFunction(()=>document.querySelectorAll('.page-thumb')[1].getAttribute('aria-current')==='page')
    assert((await item(page,1).boundingBox()).y<400)
  },
  async 'pages are moved, added and deleted'() {
    const page=await open([question('One',blank(700)),question('Two',blank(700)),question('Three',blank(700))])
    await page.waitForFunction(()=>document.querySelectorAll('.page-item').length===3)
    await page.locator('.page-more').nth(0).click()
    await choose(page,'Move down')
    assert.equal(await order(page),'Two One Three')
    await page.locator('.page-thumb').nth(2).focus()
    await page.keyboard.press('Alt+ArrowUp')
    assert.equal(await order(page),'Two Three One')
    await page.locator('.page-more').nth(1).click()
    await choose(page,'Delete page')
    assert.equal(await order(page),'Two One')
    await page.locator('#appNotice button').click()
    assert.equal(await order(page),'Two Three One')
    await page.locator('#addPage').click()
    await page.keyboard.type('On a page of its own')
    const test=await stored(page)
    assert.deepEqual([words(test.at(-1)),test.at(-1).breakBefore],['On a page of its own',true])
    await page.waitForFunction(()=>document.querySelectorAll('.page-item').length===4)
  },
  async 'a page is dragged to another place in the list'() {
    const page=await open([question('One',blank(700)),question('Two',blank(700)),question('Three',blank(700))])
    await page.waitForFunction(()=>document.querySelectorAll('.page-item').length===3)
    await page.locator('.page-item').nth(2).dragTo(page.locator('.page-item').nth(0),{targetPosition:{x:60,y:10}})
    assert.equal(await order(page),'Three One Two')
  },
  async 'a + between two questions adds what is needed there'() {
    const page=await open([question('One'),question('Two',{children:[question('a'),question('b')],marks:null})])
    const between=async(above,below)=>{
      const a=await above.boundingBox(),b=await below.boundingBox()
      await page.mouse.move(a.x+60,(a.y+a.height+b.y)/2)
      await frames(page)
      await page.locator('#insertHere').click()
    }
    await between(item(page,0),item(page,1))
    await choose(page,'Question')
    await page.keyboard.type('Between')
    assert.equal(await order(page),'One Between Two')
    await between(item(page,0,2),item(page,1,2))
    await choose(page,'Part')
    await page.keyboard.type('new')
    assert.deepEqual((await stored(page))[2].children.map(words),['a','new','b'])
    await between(item(page,1),item(page,2))
    await choose(page,'Start a new page here')
    assert.equal((await stored(page))[2].breakBefore,true)
    await between(item(page,0),item(page,1))
    await choose(page,'Section')
    await page.keyboard.type('Part B')
    const {assessment}=await storedTest(page)
    assert.deepEqual(assessment.sections.map(({title,questions})=>[title,questions.length]),[['',1],['Part B',2]])
  },
  async 'an empty test offers ways to start'() {
    const page=await open([question('One')])
    await page.locator('#fileBtn').click()
    await page.locator('[data-action=new]').click()
    await page.locator('.page-starts').waitFor()
    await page.keyboard.type('Cursor')
    await frames(page)
    assert.equal(await page.locator('.page-starts').isVisible(),false)
    assert.equal(await order(page),'Cursor')
    await page.keyboard.press(mod+'+z')
    await page.locator('.page-starts').getByText('Add a title').click()
    await page.keyboard.type('Quiz 1')
    await page.locator('.page-starts').getByText('Add instructions').click()
    await page.keyboard.type('Use a pencil.')
    const {assessment}=await storedTest(page)
    assert.equal(assessment.titleDesign.items.find(({key})=>key==='assessmentTitle').value,'Quiz 1')
    assert.equal(assessment.preface.at(-1).content[0].text,'Use a pencil.')
  },
  async 'a question that does not fit says so, and can be made to fit'() {
    const page=await open([question('One',blank(640)),question('Two',lined(216))])
    await prompt(page,1).click()
    await frames(page)
    assert.match(await page.locator('.tool-fit').innerText(),/more to fit on page 1/)
    await page.locator('.tool-fit button').click()
    await page.waitForFunction(()=>document.querySelector('#pageCount').textContent==='of 1')
  },
  async 'tools and panels never lie over each other'() {
    const page=await open([question('One'),question('Two')])
    await page.locator('#inspectorToggle').click()
    await page.locator('#mathBarToggle').click()
    for (const width of [1280,1366,1440,1920]) {
      await page.setViewportSize({width,height:width===1920?1080:800})
      await prompt(page,0).click()
      await frames(page)
      await frames(page)
      const boxes=await page.evaluate(()=>Object.fromEntries(['.topbar','.document-bar','.assessment-outline','#previewDrawer','.inspector','.math-bar','.statusbar'].map(name=>{
        const {left,right,top,bottom}=document.querySelector(name).getBoundingClientRect()
        return [name,{left,right,top,bottom}]
      })))
      const list=Object.entries(boxes)
      for (const [index,[name,box]] of list.entries()) {
        assert(box.right<=width+.5 && box.left>=-.5,`${name} at ${width}`)
        for (const [other,place] of list.slice(index+1)) assert(!overlaps(box,place),`${name} and ${other} at ${width}`)
      }
      const crowded=await page.evaluate(()=>{
        const bad=[]
        for (const host of ['.topbar','.document-bar','.statusbar']) {
          const items=[...document.querySelectorAll(host+' :is(button,select,input)')].filter(node=>node.checkVisibility() && !node.closest('.menu-pop,.math-popover')).map(node=>[node,node.getBoundingClientRect()])
          for (const [index,[node,box]] of items.entries()) for (const [other,place] of items.slice(index+1)) {
            if (Math.min(box.right,place.right)-Math.max(box.left,place.left)>1 && Math.min(box.bottom,place.bottom)-Math.max(box.top,place.top)>1) bad.push(`${node.id||node.title||node.textContent} over ${other.id||other.title||other.textContent}`)
          }
        }
        return bad
      })
      assert.deepEqual(crowded,[],'at '+width)
    }
  },
}
await run(checks)
