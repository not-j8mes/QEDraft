// What the pointer is over is shown before it is pressed, and a press anywhere in that row opens just that.
import {assert,p,parts,q,run} from './tools.js'

const space=(kind,height)=>({type:'answerSpace',attrs:{kind,height}})
await run(async({page,step,settle,open,app})=>{
  const graph={type:'diagram',attrs:{kind:'Coordinate plane',width:200,height:150}}
  const fresh=()=>open([p('Show all of your work.'),q(3,'Identify each one.',parts(1,q(null,'Alpha',space('lines',24)),q(null,'Beta',space('lines',24)),q(null,'Gamma',space('lines',24)))),
    q(1,'Explain.',space('blank',60)),q(4,'Sketch.',parts(2,q(null,'Left',graph),q(null,'Right',graph)))])
  const box=words=>page.evaluate(words=>{
    const line=[...document.querySelectorAll('#paper p')].find(dom=>dom.textContent.includes(words)),own=line.closest('.question'),of=dom=>{if (!dom) return null;const {left,right,top,bottom}=dom.getBoundingClientRect();return {left,right,top,bottom,middle:(top+bottom)/2}}
    return {line:of(line),question:of(own),label:of(own?.querySelector(':scope > .question-label')),sheet:of(document.querySelector('#sheets .sheet'))}
  },words)
  /** What is shown as being under the pointer: the words of the question whose place the highlight has. */
  const shown=()=>page.evaluate(()=>{
    const dom=/** @type {any} */(document.querySelector('.reach')),box=dom.getBoundingClientRect()
    if (dom.hidden) return null
    return [...document.querySelectorAll('#paper .question, #paper > .ProseMirror > p')].find(item=>{const own=item.getBoundingClientRect();return Math.abs(own.left-6-box.left)<2 && Math.abs(own.top-4-box.top)<2 && Math.abs(own.bottom+4-box.bottom)<2})?.querySelector('p')?.textContent??'a line'
  })
  const written=()=>app(({editor})=>{const {selection}=editor.state;return selection.empty ? selection.$from.parent.textContent : selection.constructor.name})
  const goes=async(x,y,words)=>{
    await page.mouse.move(x-2,y)
    await page.mouse.move(x,y)
    await settle()
    assert.equal(await shown(),words,`shown at ${Math.round(x)}, ${Math.round(y)}`)
    await page.mouse.click(x,y)
    await settle()
    assert.equal(await written(),words)
  }
  await step('beside a line, under its number and in the margin, the row under the pointer is shown and opened',async()=>{
    await fresh()
    for (const words of ['Beta','Alpha','Gamma','Explain.']) {
      const {line,label,question,sheet}=await box(words)
      for (const [x,y] of [[label.left+4,question.bottom-4],[sheet.right-15,line.middle],...words==='Explain.' ? [[sheet.left+20,line.middle],[sheet.left+30,question.bottom-4]] : []]) {
        await app(({editor})=>{editor.commands.blur();editor.commands.setTextSelection(3)})
        await goes(x,y,words)
      }
    }
  })
  await step('left of the letters of its parts, the whole question is shown and opened',async()=>{
    await fresh()
    const whole=await box('Identify')
    for (const words of ['Alpha','Beta','Gamma']) for (const x of [whole.label.left+3,whole.label.left-12,whole.sheet.left+20]) {
      const {line,question}=await box(words)
      for (const y of [line.middle,question.bottom-4]) {
        await app(({editor})=>{editor.commands.blur();editor.commands.setTextSelection(3)})
        await goes(x,y,'Identify each one.')
      }
    }
    // Nested parts, and a question with no words of its own.
    await open([p('Show all of your work.'),q(3,'Outer',parts(1,q(null,'Middle',parts(1,q(null,'Inner',space('lines',48)))))),q(null,p(),parts(1,q(null,'Only part',space('lines',48))))])
    const inner=await box('Inner'),middle=await box('Middle'),outer=await box('Outer')
    await goes(middle.label.left+3,inner.question.bottom-5,'Middle')
    await goes(outer.label.left+3,inner.question.bottom-5,'Outer')
    const only=await box('Only part')
    await page.mouse.click(outer.label.left+3,only.question.bottom-5)
    await settle()
    assert.equal(await app(({editor})=>editor.state.selection.node?.textContent),'Only part')
  })
  await step('the first line of a question is its own, above its parts',async()=>{
    await fresh()
    const {line,label,sheet}=await box('Identify')
    await goes(sheet.left+20,line.middle,'Identify each one.')
    await app(({editor})=>editor.commands.setTextSelection(3))
    await goes(label.right+9,line.middle,'Identify each one.')
  })
  await step('parts beside each other are told apart',async()=>{
    await fresh()
    const right=await box('Right'),left=await box('Left')
    await goes(left.label.left+4,left.question.bottom-5,'Left')
    await goes(right.label.left+4,right.question.bottom-5,'Right')
    await app(({editor})=>editor.commands.setTextSelection(3))
    await goes(right.sheet.right-15,right.line.middle,'Right')
  })
  await step('a number has room around it, chooses its whole question and is shown as that',async()=>{
    await fresh()
    const {label}=await box('Beta')
    await page.mouse.move(label.left-4,label.middle)
    await page.mouse.move(label.left-5,label.middle)
    await settle()
    assert.equal(await shown(),'Beta')
    assert.ok(await page.locator('.reach.whole').count())
    await page.mouse.click(label.left-5,label.middle)
    await settle()
    assert.equal(await app(({editor})=>editor.state.selection.node?.textContent),'Beta')
  })
  await step('on the words the cursor goes to the letter, and words can still be dragged over',async()=>{
    await fresh()
    const {line}=await box('Identify')
    await page.mouse.move(line.left+1,line.middle)
    await settle()
    assert.equal(await shown(),'Identify each one.')
    await page.mouse.down()
    await page.mouse.move(line.left+70,line.middle,{steps:4})
    assert.equal(await shown(),null)
    await page.mouse.up()
    assert.ok((await app(({editor})=>editor.state.doc.textBetween(editor.state.selection.from,editor.state.selection.to))).startsWith('Ident'))
  })
  await step('an answer space is shown by itself, and nothing is shown during typing or off the words',async()=>{
    await fresh()
    const at=await page.locator('#paper .answer-space').last().boundingBox()
    await page.mouse.move(at.x+30,at.y+20)
    await settle()
    assert.equal(await shown(),null)
    assert.notEqual(await page.locator('#paper .answer-space').last().evaluate(dom=>getComputedStyle(dom).outlineStyle),'none')
    const {line,sheet}=await box('Beta')
    await page.mouse.click(line.left+5,line.middle)
    await page.mouse.move(sheet.right-15,(await box('Alpha')).line.middle)
    await settle()
    assert.equal(await shown(),'Alpha')
    await page.keyboard.type('x')
    assert.equal(await shown(),null)
    await page.mouse.move(sheet.left+40,sheet.bottom-200)
    await settle()
    assert.equal(await shown(),null)
    assert.equal(await page.locator('#paper .near').count(),0)
  })
})
