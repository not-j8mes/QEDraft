// The arrow at the end of each question on the printed page gives students more or less room to write.
import assert from 'node:assert/strict'
import {blank,choose,drag,find,focused,frames,hold,line,lined,mod,open,phone,question,run,showPage,stored} from './page-tools.js'

const sizes=async page=>(await stored(page)).map(({work,height})=>[work,height])
const spaces=page=>page.locator('#printEditor .working-space').evaluateAll(nodes=>nodes.map(node=>Number(node.dataset.height)))
const label=page=>page.locator('.space-tools .space-size').textContent()
const zoom=page=>page.evaluate(()=>Number(document.documentElement.style.getPropertyValue('--zoom')))
const arrow=page=>page.evaluate(()=>{
  const pill=document.querySelector('.space-tools'),handle=document.querySelector('#spaceHandle'),box=pill.getBoundingClientRect()
  return {shown:!pill.hidden && getComputedStyle(pill).opacity==='1',x:box.left+box.width/2,y:box.top+box.height/2,
    name:handle.getAttribute('aria-label'),size:handle.getAttribute('aria-valuetext')}
})
const page1=page=>page.locator('#sheets .sheet').first().textContent()

const checks={
  async 'the arrow waits at the end of a question'() {
    const page=await open([question('One'),question('Two',lined(96))])
    const words=await find(page,'.question p'),space=await find(page,'.working-space')
    await page.mouse.move(words.middle,words.y+2)
    assert.equal((await arrow(page)).shown,false,'not over the words')
    for (const [box,name,size] of [[words,'Answer space for Question 1','No answer space'],[space,'Answer space for Question 2','4 lines · 1 in']]) {
      await page.mouse.move(box.x+20,box.bottom+1)
      const at=await arrow(page)
      assert.deepEqual([at.shown,at.name,at.size],[true,name,size])
      assert(Math.abs(at.x-box.middle)<2 && Math.abs(at.y-box.bottom)<2,`${name} is at its end`)
    }
    await page.mouse.move(space.middle,space.bottom+120)
    assert.equal((await arrow(page)).shown,false,'not on empty paper')
    await page.locator('#cleanPreview').click()
    assert.equal(await page.locator('#spaceHandle').isVisible(),false)
    await page.locator('#cleanPreview').click()
    await page.mouse.move(space.middle,space.bottom)
    assert.equal((await arrow(page)).shown,true)
  },
  async 'a drag adds room and is one step to undo'() {
    const page=await open([question('One'),question('Two')])
    const before=await stored(page),words=await find(page,'.question p')
    await hold(page,words.middle,words.bottom+1,{dy:60})
    const [height]=await spaces(page)
    assert(height>60 && height%12===0,`the page shows ${height}`)
    assert.deepEqual(await stored(page),before,'nothing is saved before the button is let go')
    await page.mouse.up()
    assert.deepEqual(await sizes(page),[['Blank',height],['None',96]])
    assert.equal(await focused(page),'spaceHandle')
    await page.keyboard.press(mod+'+z')
    assert.deepEqual(await sizes(page),[['None',96],['None',96]])
    await page.keyboard.press(mod+'+Shift+z')
    assert.deepEqual(await sizes(page),[['Blank',height],['None',96]])
  },
  async 'each kind has steps of its own'() {
    const page=await open([question('Lines',lined(96)),question('Squares',{work:'Graph paper',height:144}),question('Room',blank(96))])
    for (const [index,step] of [[0,24],[1,16]]) {
      const [,start]=(await sizes(page))[index],space=await find(page,'.working-space',index)
      await drag(page,space.x+30,space.bottom-2,{dy:37})
      const [,height]=(await sizes(page))[index]
      assert(height>start && height%step===0,`${start} became ${height}`)
    }
    // Alt skips the steps.
    const space=await find(page,'.working-space',2)
    await page.keyboard.down('Alt')
    await drag(page,space.x+30,space.bottom-2,{dy:37})
    await page.keyboard.up('Alt')
    assert.equal((await sizes(page))[2][1],Math.round(96+37/await zoom(page)))
  },
  async 'dragging it closed takes it away'() {
    const page=await open([question('One',lined(96))])
    const space=await find(page,'.working-space')
    await hold(page,space.x+30,space.bottom-2,{dy:-space.height})
    assert.equal(await label(page),'No answer space')
    await page.mouse.up()
    assert.deepEqual(await sizes(page),[['None',96]])
    assert.deepEqual(await spaces(page),[])
  },
  async 'Escape, undo and other commands put it back'() {
    const page=await open([question('One',lined(96)),question('Two')])
    const pull=async(act,dy)=>{const space=await find(page,'.working-space');await act(page,space.x+30,space.bottom-2,{dy})}
    await pull(drag,40)
    const before=await stored(page)
    for (const keys of ['Escape',mod+'+z']) {
      await pull(hold,60)
      assert.notDeepEqual(await spaces(page),[before[0].height])
      await page.keyboard.press(keys)
      await frames(page)
      assert.deepEqual(await spaces(page),[before[0].height],keys)
      await page.mouse.up()
      assert.equal(await focused(page),'spaceHandle','letting go afterwards is not a click on the page')
      assert.deepEqual(await stored(page),before,keys)
    }
  },
  async 'an open equation is finished first, and half of one stops the drag'() {
    const page=await open([question('One'),question('Two')])
    const pull=async()=>{const words=await find(page,'.question p',1);await drag(page,words.x+40,words.bottom+1,{dy:60})}
    await page.locator('#editor .ProseMirror').press('End')
    await page.locator('#quickMath').getByRole('button',{name:'Fraction'}).click()
    await page.waitForFunction(()=>document.activeElement?.matches('math-field'))
    await page.keyboard.type('1')
    await page.waitForFunction(()=>document.querySelector('#equationStatus').textContent==='Equation not yet saved')
    await pull()
    assert.equal(await page.locator('#equationProblem').textContent(),'Fill each equation box, or choose Cancel.')
    assert.equal(await page.locator('#questionEditors math-field').count(),1)
    assert.deepEqual(await spaces(page),[])
    await page.keyboard.press('Tab')
    await page.keyboard.type('2')
    await page.waitForFunction(()=>!document.querySelector('#questionEditors math-field').value.includes('placeholder'))
    await pull()
    const [one,two]=await stored(page)
    assert.match(JSON.stringify(one.content),/frac/)
    assert.equal(two.work,'Blank')
  },
  async 'a question leaves its page only when it is meant to'() {
    const page=await open([question('One',blank(500)),question('Two'),question('Three',lined(96))],{viewport:{width:1480,height:1300}})
    const words=await find(page,'.question p',1),x=words.middle,y=words.bottom+1
    await hold(page,x,y,{dy:60})
    let moved=60
    const until=async pattern=>{
      while (!pattern.test(await label(page))) {
        moved+=20
        assert(moved<900,`the label never said ${pattern}`)
        await page.mouse.move(x,y+moved)
        await frames(page)
      }
    }
    await until(/fills the page$/)
    const full=(await spaces(page))[1]
    assert.match(await page1(page),/Two/)
    await until(/moves to page 2$/)
    assert.match(await page1(page),/Two/,'it stays under the pointer until the button is let go')
    assert.equal((await spaces(page))[1],full)
    await page.mouse.up()
    assert((await sizes(page))[1][1]>full)
    await frames(page)
    await frames(page)
    assert.doesNotMatch(await page1(page),/Two/)
    const handle=await page.locator('#spaceHandle').boundingBox(),view=await page.locator('#pdfPreview .workspace').boundingBox()
    assert(handle.y>=view.y && handle.y+handle.height<=view.y+view.height,'the view follows')
  },
  async 'a short part has its arrow at the end of the row too'() {
    const page=await open([question('Parts',{marks:null,subquestionLayout:{preset:'two'},children:[question('short'),question('long',lined(192))]}),question('Next')])
    const short=await find(page,'.question[data-level="2"]'),row=await find(page,'.subquestion-row')
    assert(row.bottom-short.bottom>60)
    await page.mouse.move(short.x+40,row.bottom)
    const at=await arrow(page)
    assert.deepEqual([at.shown,at.name],[true,'Answer space for Question 1 part a'])
    assert(Math.abs(at.y-row.bottom)<2)
    await drag(page,short.x+40,row.bottom,{dy:30})
    const [part]=(await stored(page))[0].children,space=await find(page,'.working-space')
    assert.equal(part.work,'Blank')
    assert(Math.abs(space.bottom-row.bottom-30)<12,'it fills its column down to the pointer')
  },
  async 'space in the words grows where it is'() {
    const page=await open([question([line('Show it.'),{type:'workingSpace',attrs:{kind:'Blank',height:96}},line('Then explain.')])])
    const space=await find(page,'.working-space')
    await page.mouse.move(space.middle,space.bottom)
    assert.equal(await page.locator('#spaceOptions').isVisible(),false,'its kind is chosen where it was written')
    await drag(page,space.x+30,space.bottom,{dy:40})
    const [{work,content}]=await stored(page),{height}=content.content[1].attrs
    assert.equal(work,'None')
    assert(height>96)
    assert.deepEqual(await spaces(page),[height])
    assert.equal(await page.locator('#editor .working-space').getAttribute('data-height'),String(height))
  },
  async 'the menu changes the kind, copies it and fills the page'() {
    const page=await open([question('Parts',{marks:null,subquestionLayout:{preset:'two'},children:['a','b','c'].map(text=>question(text))}),question('Last')])
    const part=await find(page,'.question[data-level="2"] p',1)
    await drag(page,part.middle,part.bottom+1,{dy:50})
    const {height}=(await stored(page))[0].children[1]
    const menu=()=>page.locator('#spaceOptions').click()
    await menu()
    assert.equal(await page.getByRole('menuitemradio',{checked:true}).textContent(),'Room for working')
    await choose(page,'Graph paper')
    const grid=(await stored(page))[0].children[1]
    assert.equal(grid.work,'Graph paper')
    assert(grid.height%16===0 && Math.abs(grid.height-height)<=8,'it keeps the size')
    await menu()
    await choose(page,'Same space for every part')
    assert.deepEqual((await stored(page))[0].children.map(({work,height})=>[work,height]),Array(3).fill(['Graph paper',grid.height]))
    const last=await find(page,'.question p',4)
    await page.mouse.move(last.middle,last.bottom+1)
    await menu()
    await choose(page,'Fill the rest of the page')
    const filled=(await sizes(page))[1]
    assert(filled[1]>200)
    assert.equal(await page.locator('#sheets .sheet').count(),1,'no empty page follows')
    await menu()
    await choose(page,'Fill the rest of the page')
    assert.equal(await page.locator('#appNotice').textContent(),'There is no more room on this page.')
    assert.deepEqual((await sizes(page))[1],filled)
  },
  async 'the arrow keys do the same'() {
    const page=await open([question('One')])
    await page.locator('#spaceHandle').focus()
    assert.equal((await arrow(page)).shown,true)
    for (let press=0;press<3;press++) await page.keyboard.press('ArrowDown')
    assert.deepEqual(await sizes(page),[['Blank',48]])
    assert.deepEqual([(await arrow(page)).size,await focused(page)],['0.5 in','spaceHandle'])
    await page.keyboard.press(mod+'+z')
    assert.deepEqual(await sizes(page),[['None',96]],'presses close together are one step')
  },
  async 'nothing of it reaches paper'() {
    const page=await open([question('One',lined(96)),question('Two',blank(96))])
    const space=await find(page,'.working-space')
    await page.mouse.move(space.middle,space.bottom)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await page.locator('#spaceHandle').isVisible(),false)
    assert.equal(await page.locator(':is(#sheets, #printRoot) :is(button, input, .space-tools, .space-area)').count(),0)
    await page.locator('#backToWriting').click()
    await frames(page)
    assert.equal(await page.locator('#spaceHandle').isVisible(),true)
  },
  async 'a finger brings the arrow to a question and drags it'() {
    const page=await open([question('One'),question('Two',lined(96))],phone)
    assert.equal((await arrow(page)).name,'Answer space for Question 1')
    const space=await find(page,'.working-space')
    await page.touchscreen.tap(space.middle,space.bottom+4)
    await frames(page)
    const {shown,name,y}=await arrow(page)
    assert.deepEqual([shown,name],[true,'Answer space for Question 2'])
    const client=await page.context().newCDPSession(page)
    const touch=(type,...points)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:points})
    const at=(await page.locator('#spaceHandle').boundingBox()).x+22
    await touch('touchStart',{x:at,y})
    for (let step=1;step<=5;step++) {
      await touch('touchMove',{x:at,y:y+step*10})
      await frames(page)
    }
    await touch('touchEnd')
    const [,[work,height]]=await sizes(page)
    assert.equal(work,'Lined')
    assert(height>150,`it grew to ${height}`)
    assert.equal(await page.locator('#printEditor').isVisible(),true)
    // A tap on the words opens the question. Back on the page, the arrow is there again.
    const words=await find(page,'.question p')
    await page.touchscreen.tap(words.x+20,words.y+3)
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await page.locator('#printEditor').isVisible(),false)
    await showPage(page)
    assert.equal((await arrow(page)).name,'Answer space for Question 1')
    assert.equal(await page.locator('#spaceHandle').isVisible(),true)
  },
}
await run(checks)
