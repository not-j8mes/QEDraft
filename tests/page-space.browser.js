// The edge at the end of each question on the printed page gives students more or less room to write.
import assert from 'node:assert/strict'
import {blank,choose,drag,example,find,focused,frames,hold,line,lined,mod,open,overlaps,phone,question,run,showPage,stored,tools} from './page-tools.js'

const sizes=async page=>(await stored(page)).map(({work,height})=>[work,height])
const spaces=page=>page.locator('#printEditor .working-space').evaluateAll(nodes=>nodes.map(node=>Number(node.dataset.height)))
const label=page=>page.locator('.page-tools > .space-size').textContent()
const zoom=page=>page.evaluate(()=>Number(document.documentElement.style.getPropertyValue('--zoom')))
// The bar in the middle of the edge, and whether it can be seen and pressed.
const arrow=page=>page.evaluate(()=>{
  const tools=document.querySelector('.space-tools'),handle=document.querySelector('#spaceHandle'),box=handle.getBoundingClientRect()
  return {shown:!tools.hidden && getComputedStyle(tools).opacity==='1',x:box.left+box.width/2,y:box.top+box.height/2,
    name:handle.getAttribute('aria-label'),size:handle.getAttribute('aria-valuetext')}
})
// A tool stays for a moment after the pointer leaves everything.
const gone=page=>page.waitForTimeout(160)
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
      assert((name.endsWith('1') || Math.abs(at.x-box.middle)<2) && Math.abs(at.y-box.bottom)<2,`${name} is at its end`)
    }
    await page.mouse.move(space.middle,space.bottom+120)
    await gone(page)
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
  async 'anywhere in a space shows its edge, and only a drag shows the size'() {
    const page=await open([question('One',{work:'Graph paper',height:160}),question('Two')])
    const space=await find(page,'.working-space'),words=await find(page,'.question p',1),size=page.locator('.page-tools > .space-size')
    const rule=()=>page.locator('.space-rule').evaluate(node=>{const {height,backgroundColor}=getComputedStyle(node);return [height,backgroundColor].join()})
    await page.mouse.move(space.x+30,space.y+space.height/3)
    assert.deepEqual([(await arrow(page)).shown,(await arrow(page)).name],[true,'Answer space for Question 1'])
    assert.equal(await page.locator('.on-edge').count(),0,'a press here still opens the question')
    const resting=await rule()
    assert.match(resting,/^1px/)
    await page.mouse.move(space.x+30,space.bottom)
    assert.equal(await page.locator('.on-edge').count(),1)
    const ready=await rule()
    assert(ready.startsWith('1px') && ready!==resting,'the line answers to the pointer')
    assert.equal(await size.isVisible(),false)
    await page.mouse.move(words.x+20,words.bottom+1)
    assert.equal(await page.locator('.space-add').isVisible(),true)
    await hold(page,space.x+30,space.bottom,{dy:40})
    assert.match(await rule(),/^2px/,'and is strong while it moves')
    assert.equal(await size.isVisible(),true)
    const said=await label(page)
    await page.mouse.up()
    await frames(page)
    assert.equal(await size.isVisible(),false,'it goes when the button is let go')
    assert.equal(said,(await arrow(page)).size,'what it said is what was kept')
  },
  async 'the arrow stays with the pointer between two sizes'() {
    const page=await open([question('One',lined(96)),question('Two')],{reducedMotion:'no-preference'})
    const space=await find(page,'.working-space'),x=space.x+30,half=12*await zoom(page),seen=new Set()
    await hold(page,x,space.bottom,{dy:20})
    for (let dy=20;dy<=60;dy+=2) {
      await page.mouse.move(x,space.bottom+dy)
      await frames(page)
      const {y}=await arrow(page),{bottom}=await find(page,'.working-space')
      assert(Math.abs(y-space.bottom-dy)<=1.5,`${dy} down, the arrow is at ${y-space.bottom}`)
      assert(Math.abs(y-bottom)<=half+1.5,'and never far from the space')
      seen.add((await spaces(page))[0])
    }
    assert([...seen].every(height=>height%24===0) && seen.size>2,`the page shows whole lines: ${[...seen]}`)
    await page.mouse.up()
    await page.waitForFunction(()=>!document.querySelector('.settling'))
    assert(Math.abs((await arrow(page)).y-(await find(page,'.working-space')).bottom)<1.5,'it comes to rest at the end')
  },
  async 'only one thing on the page answers to the pointer'() {
    const page=await open(example()),selected=()=>page.locator('#questionTrail, .outline-row[aria-current]').allTextContents()
    const layout=()=>page.locator('#printEditor .question, #printEditor .question *').evaluateAll(nodes=>JSON.stringify(nodes.map(node=>{
      const {x,y,width,height}=node.getBoundingClientRect()
      return [x,y,width,height,getComputedStyle(node).outlineStyle]
    })))
    await page.mouse.move(5,5)
    await gone(page)
    const before=[await layout(),await selected(),JSON.stringify(await stored(page))],idle=await tools(page)
    for (const [name,boxes] of Object.entries(idle)) assert.equal(boxes.length,name==='chosen'?1:0,`${name} is not there before the pointer is`)
    const stem=await find(page,'.question[data-level="1"] p'),b=await find(page,'.question[data-level="2"] > .question-label',1)
    const grid=await find(page,'.working-space',1),two=await find(page,'.question[data-level="1"] > .question-label',1)
    const marks=await page.locator('#printEditor .mark').evaluateAll(nodes=>nodes.map(node=>{const {left,right,top,bottom}=node.getBoundingClientRect();return {left,right,top,bottom}}))
    const others=await page.locator('#printEditor .question-label').evaluateAll(nodes=>nodes.map(node=>{const {left,right,top,bottom}=node.getBoundingClientRect();return {left,right,top,bottom}}))
    const at=async(x,y)=>{
      await page.mouse.move(x,y)
      const now=await tools(page)
      assert(now.cue.length+now.rule.length+now.object.length<=1,'one target at a time')
      for (const box of [...now.grip,...now.handle]) for (const mark of marks) assert(!overlaps(box,mark),'the marks stay clear')
      for (const box of now.grip) for (const label of others) assert(!overlaps(box,label),'the numbers stay clear')
      return now
    }
    let now=await at(stem.x+30,stem.y+4)
    assert.deepEqual([now.question,now.space],['Move or change Question 1',''])
    now=await at(b.x+4,b.y+5)
    assert.deepEqual([now.question,now.space],['Move or change Question 1 part b',''])
    assert(now.cue[0].right-now.cue[0].left<b.width+14,'only the number is marked')
    // From the number to the grip, wherever that is, without losing it.
    const grip={x:(now.grip[0].left+now.grip[0].right)/2,y:(now.grip[0].top+now.grip[0].bottom)/2}
    for (let step=0;step<=10;step++) {
      now=await at(b.x+4+(grip.x-b.x-4)*step/10,b.y+b.height/2+(grip.y-b.y-b.height/2)*step/10)
      assert.equal(now.question,'Move or change Question 1 part b',`step ${step}`)
    }
    now=await at(grid.middle,grid.y+20)
    assert.deepEqual([now.question,now.space,now.cue.length],['','Answer space for Question 1 part b',0])
    assert(Math.abs(now.rule[0].left-grid.x)<1 && Math.abs(now.rule[0].right-grid.right)<1,'the line is as wide as its grid')
    assert.equal(now.bar.length,0,'pointing brings no toolbar')
    now=await at(grid.x+10,grid.bottom)
    assert.equal(now.space,'Answer space for Question 1 part b')
    now=await at(two.right+30,two.y+4)
    assert.deepEqual([now.question,now.space],['Move or change Question 2',''])
    const sheet=await page.locator('#sheets .sheet').first().boundingBox()
    await page.mouse.move(sheet.x+sheet.width/2,sheet.y+sheet.height-40)
    await gone(page)
    now=await tools(page)
    assert.equal(now.cue.length+now.rule.length+now.grip.length,0,'nothing stays on blank paper')
    assert.deepEqual([await layout(),await selected(),JSON.stringify(await stored(page))],before,'pointing changes nothing')
  },
  async 'a click on the bar is a click on the page'() {
    const page=await open([question('One',lined(96)),question('Two')])
    const box=await find(page,'.working-space',0),before=await stored(page)
    await page.mouse.move(box.middle,box.bottom)
    assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y).id,[box.middle,box.bottom-1]),'spaceHandle')
    await page.mouse.click(box.middle,box.bottom-1)
    assert.match(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),/Number of lines/)
    assert.deepEqual(await stored(page),before)
  },
  async 'the keyboard keeps its space, and a drag lets it go'() {
    const page=await open([question('One',lined(96)),question('Two',lined(96))]),size=page.locator('.page-tools > .space-size')
    const second=await find(page,'.working-space',1)
    await page.locator('#spaceHandle').focus()
    await page.keyboard.press('ArrowDown')
    await frames(page)
    assert.deepEqual([await size.isVisible(),await label(page)],[true,'5 lines · 1.25 in'])
    await page.mouse.move(second.x+30,second.y+20)
    assert.equal((await arrow(page)).name,'Answer space for Question 1')
    await page.locator('#spaceOptions').focus()
    await frames(page)
    assert.deepEqual([await size.isVisible(),(await arrow(page)).shown,await page.locator('.space-bar').isVisible()],[false,true,true])
    const moved=await find(page,'.working-space',1)
    await drag(page,moved.x+30,moved.bottom,{dy:20})
    assert.equal(await page.locator('.page-tools.keyed').count(),0,'letting go is not the keyboard')
    const first=await find(page,'.working-space')
    await page.mouse.move(first.x+30,first.y+10)
    assert.equal((await arrow(page)).name,'Answer space for Question 1','and does not hold on to the tools')
    // The arrow keys still change what was dragged, not what the mouse is on.
    const [[,one],[,two]]=await sizes(page)
    await page.keyboard.press('ArrowDown')
    assert.deepEqual((await sizes(page)).map(([,height])=>height),[one,two+24])
  },
  async 'going back makes no step, and the end of the view scrolls'() {
    const page=await open([question('One',lined(96)),question('Two'),question('Three',blank(600))],{viewport:{width:1480,height:600}})
    const space=await find(page,'.working-space'),x=space.x+30,view=await page.locator('#pdfPreview .workspace').boundingBox()
    await hold(page,x,space.bottom,{dy:60})
    await page.mouse.move(x,space.bottom+1)
    await page.mouse.up()
    assert.equal(await page.locator('#previewUndo').isDisabled(),true)
    await hold(page,x,space.bottom,{dy:20})
    await page.mouse.move(x,view.y+view.height-6)
    await page.waitForFunction(()=>document.querySelector('#pdfPreview .workspace').scrollTop>60)
    const box=await page.locator('.page-tools > .space-size').boundingBox()
    assert(box.y>=view.y && box.y+box.height<=view.y+view.height && box.x+box.width<=view.x+view.width,'the size is in sight')
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await frames(page)
    assert.equal(await page.locator('.page-tools[data-drag]').count(),0)
    assert.equal(await page.locator('.page-tools > .space-size').isVisible(),false)
    assert.deepEqual((await sizes(page))[0],['Lined',96])
  },
  async 'the whole edge can be dragged, from one end to the other'() {
    const page=await open([question('One',{work:'Graph paper',height:160}),question('Two')])
    for (const at of [box=>box.x-3,box=>box.x+1,box=>box.middle,box=>box.right-12,box=>box.right+3]) {
      const space=await find(page,'.working-space'),[[,before]]=await sizes(page)
      await page.mouse.move(at(space),space.bottom)
      assert.equal(await page.locator('.on-edge').count(),1)
      await drag(page,at(space),space.bottom,{dy:20})
      assert((await sizes(page))[0][1]>before,`from ${at(space)-space.x}`)
    }
  },
  async 'a selected space is marked once, and its toolbar covers nothing'() {
    const page=await open(example())
    const content=()=>page.locator('#printEditor :is(.mark, .question-label, .question-content > :not(.question, .subquestion-row))').evaluateAll(nodes=>nodes.map(node=>{
      const {left,right,top,bottom}=node.getBoundingClientRect()
      return {left,right,top,bottom}
    }))
    for (const index of [0,1]) {
      const space=await find(page,'.working-space',index)
      await page.mouse.click(space.middle,space.y+20)
      await frames(page)
      const now=await tools(page)
      assert.deepEqual([now.frame.length,now.bar.length,now.chosen.length,now.cue.length,now.size.length],[1,1,0,0,0])
      assert.equal(await page.locator('#printEditor *').evaluateAll(nodes=>nodes.filter(node=>getComputedStyle(node).outlineStyle!=='none').length),0,'and by nothing else')
      assert(Math.abs(now.frame[0].left-space.x)<1 && Math.abs(now.frame[0].bottom-space.bottom)<1)
      for (const box of await content()) assert(!overlaps(now.bar[0],box),'it is in the margin')
      const press=name=>page.locator('.space-bar').getByRole('button',{name,exact:true}).click()
      const height=async()=>(await stored(page))[0].children[index].height
      const before=await height()
      await press('More space')
      assert.equal(await page.locator('.page-tools > .space-size').isVisible(),true,'it says the new size')
      await press('More space')
      assert.deepEqual((await tools(page)).bar[0],now.bar[0],'the buttons stay under the pointer')
      assert.equal(await height(),before+[48,64][index])
      await press('Less space')
      await press('Less space')
      assert.equal(await height(),before)
    }
    // Another thing under the pointer does not take the selection, and Escape does.
    const stem=await find(page,'.question[data-level="1"] p')
    await page.mouse.move(stem.x+30,stem.y+4)
    let now=await tools(page)
    assert.deepEqual([now.frame.length,now.bar.length,now.cue.length],[1,1,1])
    await page.keyboard.press('Escape')
    await frames(page)
    now=await tools(page)
    assert.deepEqual([now.frame.length,now.bar.length],[0,0])
    const space=await find(page,'.working-space')
    await page.mouse.click(space.middle,space.y+20)
    await page.mouse.click(stem.x+30,stem.y+4)
    await frames(page)
    now=await tools(page)
    assert.deepEqual([now.frame.length,now.bar.length,now.cue.length],[0,0,1],'a click on the words selects the question')
  },
  async 'on a phone the toolbar finds free paper'() {
    const page=await open(example(),phone),space=await find(page,'.working-space',1)
    await page.touchscreen.tap(space.middle,space.bottom+3)
    await frames(page)
    const {bar:[bar]}=await tools(page)
    for (const box of await page.locator('#printEditor :is(.mark, .question-label)').evaluateAll(nodes=>nodes.map(node=>{
      const {left,right,top,bottom}=node.getBoundingClientRect()
      return {left,right,top,bottom}
    }))) assert(!overlaps(bar,box))
    const height=async()=>(await stored(page))[0].children[1].height,before=await height()
    await page.locator('.space-bar').getByRole('button',{name:'More space'}).tap()
    assert(await height()>before)
    assert.equal(await page.locator('#printEditor').isVisible(),true)
  },
  async 'tools have one size at every zoom'() {
    const page=await open(example()),seen=[]
    const size=({left,right,top,bottom})=>[Math.round(right-left),Math.round(bottom-top)].sort((a,b)=>a-b)
    const view=await page.locator('#pdfPreview .workspace').boundingBox()
    for (const zoom of [30,50,75,100,160]) {
      await page.locator('#zoomSlider').evaluate((node,value)=>{node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}))},String(zoom))
      await frames(page)
      await page.locator('#printEditor .working-space').nth(1).evaluate(node=>node.scrollIntoView({block:'center',inline:'center'}))
      await frames(page)
      const space=await find(page,'.working-space',1)
      await page.mouse.click(Math.min(space.middle,view.x+view.width-20),space.y+space.height/2)
      await frames(page)
      const {bar:[bar],handle:[handle]}=await tools(page)
      seen.push(JSON.stringify([size(bar),Math.round(handle.bottom-handle.top)]))
      assert(bar.left>=view.x && bar.right<=view.x+view.width+1 && bar.top>=view.y && bar.bottom<=view.y+view.height+1,`in sight at ${zoom}%`)
      assert(!overlaps(bar,{...handle,top:space.bottom-2,bottom:space.bottom+2}),`clear of the edge at ${zoom}%`)
    }
    assert.equal(new Set(seen).size,1,seen.join())
  },
  async 'tools fade where they are, and nothing waits for them'() {
    const page=await open([question('One',lined(96)),question('Two',lined(96))],{reducedMotion:'no-preference'})
    const [one,two]=[await find(page,'.working-space'),await find(page,'.working-space',1)]
    await page.mouse.move(one.x+30,one.y+20)
    await page.waitForTimeout(200)
    await page.mouse.move(two.x+30,two.y+20)
    const at=await arrow(page)
    assert.deepEqual([at.shown,Math.abs(at.y-two.bottom)<2],[true,true],'going from one to the next is immediate')
    const places=await page.evaluate(async()=>{
      const tools=document.querySelector('.space-tools'),seen=[]
      document.querySelector('#pdfPreview .workspace').dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}))
      for (let step=0;step<30;step++) {
        await new Promise(requestAnimationFrame)
        const opacity=Number(getComputedStyle(tools).opacity)
        if (opacity>.02) seen.push(tools.style.top)
      }
      return [new Set(seen).size,getComputedStyle(tools).opacity]
    })
    assert.deepEqual(places,[1,'0'])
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
    await until(/Fills page$/)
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
  async 'a part beside a longer one has a single line to drag'() {
    for (const [space,count] of [[{work:'Graph paper',height:96},1],[{},0]]) {
      const page=await open([question('Parts',{marks:null,subquestionLayout:{preset:'two'},children:[question('long',lined(240)),question('short',space)]}),question('Next')])
      const short=await find(page,'.question[data-level="2"]',1),row=await find(page,'.subquestion-row'),seen=new Set()
      const end=count ? (await find(page,'.working-space',1)).bottom : (await find(page,'.question[data-level="2"] p',1)).bottom
      assert(row.bottom-end>40)
      for (let y=short.y;y<row.bottom+8;y+=3) {
        await page.mouse.move(short.x+60,y)
        if (await page.locator('.on-edge').count()) seen.add(Math.round((await arrow(page)).y))
      }
      assert.equal(seen.size,1,[...seen].join())
      assert(Math.abs([...seen][0]-end)<2,'it is at the end of its own space')
    }
  },
  async 'space in the words grows where it is'() {
    const page=await open([question([line('Show it.'),{type:'workingSpace',attrs:{kind:'Blank',height:96}},line('Then explain.')])])
    const space=await find(page,'.working-space')
    await page.mouse.move(space.middle,space.bottom)
    await drag(page,space.x+30,space.bottom,{dy:40})
    assert.deepEqual([await page.locator('.space-bar').isVisible(),await page.locator('#spaceOptions').isVisible()],[true,false],'its kind is chosen where it was written')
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
    await find(page,'.working-space').then(box=>page.mouse.move(box.middle,box.y+box.height/2))
    assert.equal(grid.work,'Graph paper')
    assert(grid.height%16===0 && Math.abs(grid.height-height)<=8,'it keeps the size')
    await menu()
    await choose(page,'Same space for every part')
    assert.deepEqual((await stored(page))[0].children.map(({work,height})=>[work,height]),Array(3).fill(['Graph paper',grid.height]))
    const last=await find(page,'.question p',4)
    await page.mouse.move(last.middle,last.bottom+1)
    await page.locator('#spaceHandle').click()
    await menu()
    await choose(page,'Fill the rest of the page')
    const filled=(await sizes(page))[1]
    await find(page,'.working-space',3).then(box=>page.mouse.move(box.middle,box.y+box.height/2))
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
    assert.equal(await page.locator(':is(#sheets, #printRoot) :is(button, input, .page-tools, .space-tools, .space-rule, .space-frame, .space-bar, .question-cue)').count(),0)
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
