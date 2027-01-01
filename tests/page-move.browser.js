// The grip beside a question on the printed page moves it, and opens its actions.
import assert from 'node:assert/strict'
import {blank,choose,example,find,focused,frames,mod,open,overlaps,phone,question,run,stored,tools,words} from './page-tools.js'

const order=async page=>(await stored(page)).map(item=>words(item)+(item.children.length?`(${item.children.map(words)})`:'')).join(' ')
const text=(level,index)=>[`.question[data-level="${level}"] > .question-label`,index]
// Points at a question and gives the middle of its grip.
const grip=async(page,level,index)=>{
  const number=await find(page,...text(level,index))
  await page.mouse.move(number.right+20,number.y+number.height/2)
  await frames(page)
  const {x,y,width,height}=await page.locator('#questionGrip').boundingBox()
  return {x:x+width/2,y:y+height/2}
}
const lift=async(page,from,x,y)=>{
  await page.mouse.move(from.x,from.y,{steps:3})
  await page.mouse.down()
  await page.mouse.move(x,y,{steps:6})
  await frames(page)
}
const parts=()=>question('Two',{marks:null,subquestionLayout:{preset:'two'},children:['a','b','c','d'].map(item=>question(item,blank(60)))})

const checks={
  async 'dragging the grip moves the question'() {
    const page=await open([question('One'),parts(),question('Three'),question('Four')]),before=await order(page)
    const from=await grip(page,1,3),two=await find(page,...text(1,1))
    assert.equal(await page.locator('#questionGrip').getAttribute('aria-label'),'Move or change Question 4')
    await lift(page,from,two.x+40,two.y-2)
    assert.equal(await page.locator('.move-name').textContent(),'Becomes Question 2')
    assert.equal(await order(page),before,'nothing changes before the button is let go')
    await page.mouse.up()
    assert.equal(await order(page),'One Four Two(a,b,c,d) Three')
    assert.equal(await page.locator('.move-line').isVisible(),false)
    await page.keyboard.press(mod+'+z')
    assert.equal(await order(page),before)
  },
  async 'parts beside each other move sideways and stay parts'() {
    const page=await open([question('One'),parts(),question('Three')])
    const from=await grip(page,2,3),first=await find(page,...text(2,0))
    await lift(page,from,first.x-4,first.y+20)
    const line=await page.locator('.move-line').boundingBox()
    assert(line.height>line.width,'the line stands between the parts')
    await page.mouse.up()
    assert.equal(await order(page),'One Two(d,a,b,c) Three')
    // Far above every part, the nearest place among the parts is still the one that is offered.
    const again=await grip(page,2,1),one=await find(page,...text(1,0))
    await lift(page,again,one.x+30,one.y)
    assert.match(await page.locator('.move-name').textContent(),/^Becomes Question 2 part [ab]$/)
    await page.mouse.up()
    assert.match(await order(page),/^One Two\(a,d,b,c\) Three$/)
  },
  async 'the selected question has a mark, and the grip never covers the page'() {
    const page=await open(example())
    await page.locator('#outlineItems [data-question]').nth(1).click()
    assert.equal(await page.locator('.question-chosen').isVisible(),true)
    for (const [level,index] of [[1,0],[2,0],[2,1],[1,1],[2,2],[2,3]]) {
      await grip(page,level,index)
      const {grip:[box]}=await tools(page)
      const taken=await page.locator('#printEditor :is(.mark, .question-label, .question-content > p)').evaluateAll(nodes=>nodes.map(node=>{
        const {left,right,top,bottom}=node.getBoundingClientRect()
        return {left,right,top,bottom}
      }))
      if (box) for (const other of taken) assert(!overlaps(box,other),`level ${level}, ${index}`)
    }
    const space=await find(page,'.working-space',1)
    await page.mouse.move(space.middle,space.y+20)
    assert.equal((await tools(page)).chosen.length,0,'one mark at a time')
    assert.equal((await tools(page)).grip.length,0)
    await page.locator('#questionGrip').focus()
    assert.equal((await tools(page)).question,'Move or change Question 1 part a','the keyboard gets the selected one')
  },
  async 'a page with no margin to spare leaves the actions to the menu'() {
    const page=await open(example(),phone)
    const number=await find(page,'.question-label'),{grip:boxes}=await tools(page)
    for (const box of boxes) assert(!overlaps(box,{left:number.x,right:number.right,top:number.y,bottom:number.bottom}))
    await page.locator('#questionGrip').focus()
    assert.equal((await tools(page)).grip.length,1)
  },
  async 'Escape leaves the order alone'() {
    const page=await open([question('One'),question('Two'),question('Three')]),before=await order(page)
    const from=await grip(page,1,0)
    await lift(page,from,from.x,from.y+200)
    assert.equal(await page.locator('.move-line').isVisible(),true)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await frames(page)
    assert.equal(await order(page),before)
    assert.equal(await page.locator('.move-line').isVisible(),false)
    assert.equal(await page.locator('.numbering-menu').isVisible(),false,'letting go afterwards is not a click')
  },
  async 'a click and a right click open the same actions'() {
    const page=await open([question('One'),question('Two')])
    const names=()=>page.locator('.numbering-menu [role=menuitem]').allTextContents()
    const from=await grip(page,1,0)
    await page.mouse.click(from.x,from.y)
    const actions=await names()
    for (const name of ['Edit question','Change marks','Add question below','Start on a new page','Delete question…']) assert(actions.includes(name),name)
    assert(!actions.includes('Show on page'))
    await page.keyboard.press('Escape')
    assert.equal(await focused(page),'questionGrip')
    const two=await find(page,...text(1,1))
    await page.mouse.click(two.right+20,two.y+two.height/2,{button:'right'})
    assert.equal((await names()).length,actions.length)
    await choose(page,'Start on a new page')
    assert.equal(await page.locator('#sheets .sheet').count(),2)
    await page.keyboard.press(mod+'+z')
    const back=await grip(page,1,0)
    await page.mouse.click(back.x,back.y)
    await choose(page,'Add question below')
    assert.equal((await stored(page)).length,3)
    assert.match(await focused(page),/ProseMirror/,'the new question is ready to write')
  },
  async 'a question with no marks gets them from its menu'() {
    const page=await open([question('One',{marks:null}),question('Two')])
    await page.locator('#printEditor .question').first().click({button:'right',position:{x:60,y:5}})
    await choose(page,'Change marks')
    assert.equal(await focused(page),'pageMarks')
    await page.keyboard.type('4')
    await page.keyboard.press('Enter')
    assert.deepEqual((await stored(page)).map(({marks})=>marks),[4,2])
    await page.keyboard.press(mod+'+z')
    assert.deepEqual((await stored(page)).map(({marks})=>marks),[null,2])
  },
}
await run(checks)
