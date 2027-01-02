// A whole test that is pasted, looked over and put into the test as questions.
import {assert,mod,p,q,run} from './tools.js'

const source=`Unit 3: Quadratics
Part A: Knowledge
1. Solve 2x + 3 = 11. [2 marks]
2. Given f(x) = x^2, find
a) f(3) [1 mark]
b) the vertex [2 marks]
3. Which is a factor of x² − 9?
A. x + 3   B. x - 1   C. x + 9   D. 9`
await run(async({page,step,open,app,questions,menu,button,settle,press})=>{
  const dialog=page.locator('dialog[open]'),rows=dialog.locator('.import-row'),add=dialog.locator('footer .primary-button')
  const snapshot=()=>app(a=>a.editor.getJSON())
  const openIt=async()=>{await button('Insert','#toolbar').click();await menu('Paste questions…').click()}
  await step('the review shows numbers, parts, marks and maths before anything is added',async()=>{
    await app(a=>a.newTest())
    const before=await snapshot()
    await openIt()
    await add.click()
    assert.match(await dialog.locator('.field-error').innerText(),/Paste the questions/)
    await dialog.getByLabel('The questions').fill(source)
    await add.click()
    assert.match(await dialog.locator('.import-summary').innerText(),/3 questions · 2 parts · 5 marks · 7 equations.*empty test/s)
    assert.deepEqual(await rows.locator('.import-number').allInnerTexts(),['','','1.','2.','a)','b)','3.','•','•','•','•'])
    await rows.nth(2).locator('.ML__latex').first().waitFor()
    assert.deepEqual(await snapshot(),before)
    if (process.env.QEDRAFT_SHOTS) await page.screenshot({path:process.env.QEDRAFT_SHOTS+'/import.png'})
  })
  await step('a wrong guess is put right, and going back keeps it',async()=>{
    await rows.nth(6).getByLabel('Marks').fill('4')
    await rows.nth(4).getByRole('button',{name:'Change the words'}).click()
    await rows.nth(4).getByLabel(/Words, with maths/).fill('$f(5)$ exactly')
    await rows.nth(1).getByLabel('What this is').selectOption('Leave out')
    await dialog.getByRole('button',{name:'Back',exact:true}).click()
    await add.click()
    assert.match(await dialog.locator('.import-summary').innerText(),/9 marks/)
    assert.equal(await add.innerText(),'Add 3 questions')
  })
  await step('everything goes in as one step and is written in like any other question',async()=>{
    const before=await snapshot()
    await add.click()
    await settle()
    assert.deepEqual(await questions(),['1. Solve 2x + 3 = 11. [2]','2. Given f(x) = x^{2}, find [3]','  a) f(5) exactly [1]','  b) the vertex [2]','3. Which is a factor of x^{2} - 9?x + 3x - 1x + 99 [4]'])
    assert.equal(await app(a=>a.title),'Unit 3: Quadratics')
    assert.equal(await app(a=>a.editor.view.hasFocus()),true)
    if (process.env.QEDRAFT_SHOTS) await page.screenshot({path:process.env.QEDRAFT_SHOTS+'/imported.png'})
    await press(`${mod}+z`)
    assert.deepEqual(await snapshot(),before)
  })
  await step('lists and powers of a copied document keep their numbers',async()=>{
    await open([q(1,'Old')])
    await openIt()
    await dialog.getByLabel('The questions').evaluate((/** @type {any} */field)=>{
      const data=new DataTransfer()
      data.setData('text/html','<ol><li><p>Solve x<sup>2</sup> = 4 [2 marks]</p></li><li>Find<ol type="a"><li>the 1<sup>st</sup> one</li><li>the next</li></ol></li></ol>')
      data.setData('text/plain','lost')
      field.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    })
    assert.equal(await dialog.getByLabel('The questions').inputValue(),'1. Solve x^2 = 4 [2 marks]\n2. Find\na) the 1st one\nb) the next')
    await add.click()
    assert.match(await dialog.locator('.import-summary').innerText(),/after question 1/)
    await add.click()
    assert.deepEqual(await questions(),['1. Old [1]','2. Solve x^{2} = 4 [2]','3. Find','  a) the 1st one','  b) the next'])
  })
  await step('questions that were pasted onto the page can be made into questions',async()=>{
    await open([q(1,'Old'),q(null,p())])
    await app(a=>{
      a.goTo(a.mainQuestions()[1])
      const data=new DataTransfer()
      data.setData('text/plain','1. One [2 marks]\n2. Two [3 marks]')
      a.editor.view.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    })
    await page.getByRole('button',{name:'Make them questions'}).click()
    await add.click()
    assert.deepEqual(await questions(),['1. Old [1]','2. One [2]','3. Two [3]'])
  })
  await step('the review fits a narrow window',async()=>{
    await page.setViewportSize({width:390,height:800})
    await app((a,text)=>a.dialogs.importer(text),source)
    await settle()
    const size=await dialog.locator('.dialog-body').evaluate(dom=>({wide:dom.clientWidth,all:dom.scrollWidth}))
    assert.ok(size.all<=size.wide+1,JSON.stringify(size))
    if (process.env.QEDRAFT_SHOTS) await page.screenshot({path:process.env.QEDRAFT_SHOTS+'/import-narrow.png'})
    await press('Escape')
  })
})
