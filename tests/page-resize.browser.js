// The corner of a picture or diagram on the printed page changes its size.
import assert from 'node:assert/strict'
import {drag,find,frames,hold,line,mod,open,question,run,stored} from './page-tools.js'

const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const picture=(position,width=160)=>({type:'image',attrs:{src,alt:'Dot',width,position}})
const diagram=(position,width=300,height=200)=>({type:'diagram',attrs:{kind:'Triangle',width,height,xmin:-5,xmax:5,ymin:-5,ymax:5,step:1,
  xLabel:'x',yLabel:'y',label:'',dimensions:'',expression:'x^2',sides:5,angle:45,position}})
const objects=':is(img:not(.ProseMirror-separator), .diagram)'
const attrs=async(page,index)=>(await stored(page))[index].content.content[1].attrs
// Points at the picture and gives the middle of the handle that appears.
const corner=async(page,index)=>{
  // In the middle, because half of the handle hangs below the picture and could be past the edge of the panel.
  await page.locator('#printEditor '+objects).nth(index).evaluate(node=>node.scrollIntoView({block:'center'}))
  const box=await find(page,objects,index)
  await page.mouse.move(box.middle,box.y+box.height/2)
  await frames(page)
  const {x,y,width,height}=await page.locator('#objectHandle').boundingBox()
  return {box,x:x+width/2,y:y+height/2}
}

const checks={
  async 'the corner follows the pointer'() {
    const page=await open([question(['Left',picture('Left')]),question(['Middle',picture('Center')]),question(['Right',picture('Right')]),
      question(['Drawn',diagram('Left')]),question(['Drawn right',diagram('Right',200,100)])],{viewport:{width:1700,height:1300}})
    for (const [index,dx,side] of [[0,40,'right'],[1,40,'right'],[2,-40,'x'],[3,50,'right'],[4,-50,'x']]) {
      const {box,x,y}=await corner(page,index),before=await attrs(page,index)
      assert(Math.abs(x-box[side])<2 && Math.abs(y-box.bottom)<2,`handle ${index} is on the free corner`)
      await drag(page,x,y,{dx})
      const after=await find(page,objects,index),saved=await attrs(page,index)
      assert(Math.abs(after[side]-box[side]-dx)<2,`${index}: the corner moved ${after[side]-box[side]}, not ${dx}`)
      assert(saved.width>before.width)
      if (before.height) assert(Math.abs(saved.height/saved.width-before.height/before.width)<.01,'it keeps its shape')
    }
    const {width}=await attrs(page,4)
    await page.keyboard.press(mod+'+z')
    assert.notEqual((await attrs(page,4)).width,width,'one step to undo')
    assert.equal((await attrs(page,4)).width,200)
  },
  async 'it stops at the end of its column'() {
    const page=await open([question('Columns',{marks:null,subquestionLayout:{preset:'two'},children:[question(['p',diagram('Left',200,130)]),question('q')]})])
    const {x,y}=await corner(page,0)
    await drag(page,x,y,{dx:600})
    const box=await find(page,objects),part=await find(page,'.question[data-level="2"]')
    assert(box.right<=part.right+1,'it stays in its column')
    const [{children:[{content}]}]=await stored(page)
    assert(content.content[1].attrs.width>200)
  },
  async 'a picture stays selected like everything else'() {
    const page=await open([question(['Left',picture('Left')]),question(['Next',picture('Left')])])
    const {x,y}=await corner(page,0)
    await drag(page,x,y,{dx:30})
    await page.mouse.move(5,5)
    await page.waitForTimeout(160)
    const box=await find(page,objects),frame=await page.locator('.object-frame.chosen').boundingBox()
    assert(Math.abs(frame.width-box.width)<1.5 && Math.abs(frame.y-box.y)<1.5)
    assert.equal(await page.locator('.question-chosen').isVisible(),false)
    await corner(page,1)
    assert.equal(await page.locator('.object-frame:visible').count(),2,'the one under the pointer is marked in grey')
  },
  async 'Escape puts it back'() {
    const page=await open([question(['Left',picture('Left')])]),before=await stored(page)
    const {box,x,y}=await corner(page,0)
    await hold(page,x,y,{dx:60})
    assert((await find(page,objects)).width>box.width+50)
    assert.match(await page.locator('.page-tools > .space-size').textContent(),/ in wide$/)
    await page.keyboard.press('Escape')
    await frames(page)
    await page.mouse.up()
    assert(Math.abs((await find(page,objects)).width-box.width)<1)
    assert.deepEqual(await stored(page),before)
  },
  async 'a plane to answer on has the arrow instead'() {
    const page=await open([question(line('Graph it.'),{work:'Coordinate plane',height:144})])
    const plane=await find(page,'.diagram')
    await page.mouse.move(plane.middle,plane.y+plane.height/2)
    await frames(page)
    assert.equal(await page.locator('#objectHandle').isVisible(),false)
    await drag(page,plane.x+30,plane.bottom-2,{dy:700})
    assert.equal((await stored(page))[0].height,650)
  },
}
await run(checks)
