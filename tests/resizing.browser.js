// Changing the size of an answer space with its handle: only while the button is down, and only as far as the pointer went.
import {assert,mod,p,parts,q,run,text} from './tools.js'

const space=(kind,height)=>({type:'answerSpace',attrs:{kind,height}})
const first=[q(3,'Identify each one.',parts(1,q(null,'One',space('lines',24)),q(null,'Two',space('lines',24)),q(null,'Three',space('lines',24)))),q(1,'Explain.',space('blank',60))]
const test=[...first,...Array.from({length:6},(_,index)=>q(5,`Sketch ${index+1}.`,space('blank',420)))]

await run(async({page,step,settle,open,app,press})=>{
  const sizes=()=>app(({editor})=>{const found=[];editor.state.doc.descendants(node=>{if (node.type.name==='answerSpace') found.push(node.attrs.height)});return found})
  const scrolled=()=>page.evaluate(()=>document.querySelector('#canvas').scrollTop)
  const badge=page.locator('.badge'),canvas=()=>page.locator('#canvas').boundingBox()
  /** Where the handle is, or nothing when it is not shown. */
  const handle=()=>page.evaluate(()=>{
    const dom=/** @type {any} */(document.querySelector('.handle-s')),box=dom.getBoundingClientRect()
    return dom.hidden ? null : {x:box.x+box.width/2,y:box.y+box.height/2}
  })
  /** Takes the handle of an answer space without selecting it. */
  const take=async(index,block='center')=>{
    await page.mouse.move(5,5)
    await page.evaluate(([index,block])=>{[...document.querySelectorAll('#paper .answer-space')][index].lastElementChild.scrollIntoView({block});if (block==='end') document.querySelector('#canvas').scrollTop+=70},[index,block])
    await settle()
    const box=await page.evaluate(index=>{const {x,y,width,height}=[...document.querySelectorAll('#paper .answer-space')][index].lastElementChild.getBoundingClientRect();return {x,y,width,height}},index)
    await page.mouse.move(box.x+40,box.y+box.height-8)
    await page.mouse.move(box.x+44,box.y+box.height-9)
    await settle()
    const from=await handle()
    assert.ok(from,'the handle is shown')
    await page.mouse.move(from.x,from.y)
    await page.mouse.down()
    assert.ok(await page.locator('.handle-s.held').count(),'nothing is over the handle')
    return from
  }
  /** Goes over the page, the handle and the number of the question with no button down. */
  const wander=async()=>{
    for (let round=0;round<4;round++) {
      await page.locator('#paper .question-label').first().click({force:true})
      for (const index of [2,3]) {
        const box=await page.locator('#paper .answer-space').nth(index).boundingBox()
        await page.mouse.move(box.x+40,box.y+box.height-8)
        await page.mouse.move(box.x+46,box.y+box.height-6)
        const at=await handle()
        if (at) {await page.mouse.move(at.x+2,at.y+2);await page.mouse.move(at.x+4,at.y-2)}
      }
      await page.mouse.wheel(0,round%2 ? -150 : 150)
      await settle()
      const at=await handle()
      if (at) {await page.mouse.move(at.x-2,at.y+1);await page.mouse.move(at.x+3,at.y+2)}
    }
  }
  const zoom=()=>app(({pages})=>pages.zoom)

  await step('a drag ends when the window loses the pointer, even when nothing on the page hears the release',async()=>{
    await open(test)
    const from=await take(2),by=await zoom()
    await page.mouse.move(from.x,from.y+48*by,{steps:4})
    await page.evaluate(()=>{for (const name of ['pointerup','mouseup']) addEventListener(name,event=>event.stopImmediatePropagation(),{capture:true,once:true})})
    await settle()
    const before=await sizes()
    assert.deepEqual(before.slice(0,4),[24,24,72,60])
    await page.evaluate(()=>globalThis.dispatchEvent(new Event('blur')))
    await page.mouse.up()
    await wander()
    assert.deepEqual(await sizes(),before)
    assert.equal(await badge.isVisible(),false)
  })
  await step('moving over the page without the button never changes a size',async()=>{
    await open(test)
    const from=await take(2),by=await zoom()
    await page.mouse.move(from.x,from.y+48*by,{steps:4})
    await settle()
    // What a browser sends after a release that it lost: moves with no button.
    await page.evaluate(({x,y})=>{for (const shift of [90,200,400]) document.querySelector('#paper').dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:1,pointerType:'mouse',buttons:0,clientX:x,clientY:y+shift}))},from)
    await settle()
    assert.deepEqual((await sizes()).slice(0,4),[24,24,72,60])
    assert.equal(await badge.isVisible(),false)
    await page.mouse.up()
    await wander()
    assert.deepEqual((await sizes()).slice(0,4),[24,24,72,60])
  })
  await step('the handle stays under the pointer and is never hidden during a drag',async()=>{
    await open(test)
    const from=await take(2),by=await zoom()
    await page.evaluate(()=>{const dom=/** @type {any} */(document.querySelector('.handle-s')),own=/** @type {any} */(globalThis);own.hid=0;own.watch=new MutationObserver(()=>{if (dom.hidden) own.hid++});own.watch.observe(dom,{attributes:true})})
    for (const lines of [1,3,6,2,4]) {
      await page.mouse.move(from.x,from.y+lines*24*by,{steps:3})
      await settle()
      assert.equal((await sizes())[2],24+lines*24)
      assert.ok(Math.abs((await handle()).y-from.y-lines*24*by)<2)
    }
    assert.equal(await page.evaluate(()=>{const own=/** @type {any} */(globalThis);own.watch.disconnect();return own.hid}),0)
    await page.mouse.up()
    await settle()
    assert.deepEqual((await sizes()).slice(0,4),[24,24,120,60])
  })
  await step('a drag is one step for Undo, Escape takes it back, and a press alone changes nothing',async()=>{
    await open(test)
    const start=await sizes(),by=await zoom()
    let from=await take(2)
    await page.mouse.move(from.x,from.y+96*by,{steps:5})
    await page.mouse.up()
    await settle()
    assert.equal((await sizes())[2],120)
    await press(mod+'+z')
    assert.deepEqual(await sizes(),start)
    from=await take(2)
    await page.mouse.move(from.x,from.y+96*by,{steps:5})
    await settle()
    await press('Escape')
    assert.deepEqual(await sizes(),start)
    await page.mouse.move(from.x,from.y+200,{steps:3})
    await page.mouse.up()
    assert.deepEqual(await sizes(),start)
    from=await take(3)
    await page.mouse.move(from.x+1,from.y+2)
    await page.mouse.up()
    await settle()
    assert.deepEqual(await sizes(),start)
  })
  await step('at the edge of the window the page moves along, and the space grows as far as that',async()=>{
    await open(test)
    const by=await zoom(),from=await take(4,'end'),start=await sizes(),top=await scrolled()
    for (let move=0;move<12;move++) await page.mouse.move(from.x+move%3,from.y+move%2)
    await page.waitForTimeout(200)
    assert.deepEqual(await sizes(),start)
    assert.equal(await scrolled(),top)
    const view=await canvas(),end=Math.min(898,view.y+view.height-2)
    await page.mouse.move(from.x,end,{steps:3})
    await page.waitForTimeout(700)
    await page.mouse.up()
    await settle()
    const went=(end-from.y+await scrolled()-top)/by,grown=(await sizes())[4]-start[4]
    assert.ok(await scrolled()>top+20,'the page moves along')
    assert.ok(went<700,'the page does not race away: '+went)
    assert.ok(Math.abs(grown-went)<=14,`${grown} for ${went}`)
    const after=await sizes()
    await page.waitForTimeout(200)
    assert.deepEqual(await sizes(),after)
  })
  await step('a long answer space gets shorter by what was dragged, when pages go away as well',async()=>{
    await open([...first,q(5,'Long.',space('lines',2880))])
    const by=await zoom(),from=await take(4,'end'),pages=await app(({pages})=>pages.snapshot.pages.length)
    await page.mouse.move(from.x,from.y-480*by,{steps:12})
    await settle()
    assert.equal((await sizes())[4],2400)
    await page.mouse.up()
    await settle()
    assert.equal((await sizes())[4],2400)
    assert.ok(await app(({pages})=>pages.snapshot.pages.length)<=pages)
  })
  await step('the wheel during a drag counts once, and laying out the pages again changes no size',async()=>{
    await open(test)
    const by=await zoom(),from=await take(2),top=await scrolled()
    await page.mouse.wheel(0,120)
    await page.waitForTimeout(100)
    const moved=await scrolled()-top
    assert.ok(moved>0)
    assert.ok(Math.abs((await sizes())[2]-24-moved/by)<=12)
    await page.mouse.up()
    await settle()
    const after=await sizes()
    await app(({pages})=>{for (let turn=0;turn<5;turn++) pages.layout()})
    await app(a=>a.setZoom(75))
    await settle()
    await app(a=>a.setZoom(100))
    await settle()
    assert.deepEqual(await sizes(),after)
    assert.ok(from)
  })
  await step('another test that opens during a drag keeps its own sizes',async()=>{
    await open(test)
    const from=await take(2)
    await page.mouse.move(from.x,from.y+50,{steps:3})
    await open([...first,q(1,p(text('Other')),space('blank',120))])
    await page.mouse.move(from.x,from.y+150,{steps:3})
    await page.mouse.up()
    await settle()
    assert.deepEqual(await sizes(),[24,24,24,60,120])
    assert.equal(await badge.isVisible(),false)
  })
})
