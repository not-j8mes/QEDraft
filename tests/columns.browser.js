// Parts beside each other in one step, the room that is left on a page, and which question is being worked on.
import {assert,graph,mod,p,parts,q,run,space,title} from './tools.js'

await run(async({page,step,open,app,questions,clickAt,type,press,menu,settle})=>{
  const inspector=page.locator('#inspector'),shot=async name=>{if (process.env.QEDRAFT_SHOTS) await page.screenshot({path:`${process.env.QEDRAFT_SHOTS}/${name}.png`})}
  const insert=page.locator('.insert'),box=locator=>locator.evaluate(dom=>{const {left,top,right,bottom}=dom.getBoundingClientRect();return {left,top,right,bottom}})
  const layout=()=>app(({editor})=>{const found=[];editor.state.doc.descendants(node=>{if (node.type.name==='parts') found.push([node.attrs.columns,...node.content.content.map(part=>part.content.content.map(child=>child.type.name).join('+'))])});return found})
  await step('one press gives two columns with a space under each part, and one undo takes it back',async()=>{
    await open([q(null,'Solve each one'),q(1,'Next')])
    await clickAt('Solve each one')
    await page.locator('.float').getByRole('button',{name:'Two columns with answer space'}).click()
    assert.deepEqual(await layout(),[[2,'paragraph+answerSpace','paragraph+answerSpace']])
    await type('First')
    assert.deepEqual(await questions(),['1. Solve each one','  a) First','  b) ','2. Next [1]'])
    const [a,b]=await page.locator('#paper .answer-space').evaluateAll(all=>all.map(dom=>{const {left,top,right}=dom.getBoundingClientRect();return {left,top,right}}))
    assert.ok(a.top===b.top && a.right<b.left)
    // Nothing that floats is over the letter of the part beside it.
    const letter=await box(page.locator('#paper .question .question-label').nth(2)),more=await box(page.locator('.frame-actions'))
    assert.ok(more.right<=letter.left || more.left>=letter.right)
    assert.equal(await page.locator('#paper [data-hint="Type this part"]').count(),1)
    await shot('columns')
    await press(`${mod}+z`,`${mod}+z`)
    assert.deepEqual(await layout(),[])
  })
  await step('parts that were written first are laid out from the same menu',async()=>{
    await open([q(null,'Do',parts(1,q(2,'aa',space('grid',160)),q(1,'bb'),q(1,'cc')))])
    await clickAt('Do')
    await page.locator('.float').getByRole('button',{name:'How the parts are laid out'}).click()
    await menu('Two columns with answer space').click()
    assert.deepEqual(await layout(),[[2,'paragraph+answerSpace','paragraph+answerSpace','paragraph+answerSpace']])
  })
  await step('the room left on the page is in view and follows the writing',async()=>{
    await open([q(1,'One',space('blank',600))])
    const room=page.locator('#status .room'),left=async()=>Number.parseFloat(await room.innerText())
    const before=await left()
    assert.ok(before>1 && before<4,String(before))
    assert.equal(await page.locator('.page-room').innerText(),await room.innerText())
    await clickAt('One')
    await app(a=>a.commands.space.run('blank','',96))
    await settle()
    assert.ok(Math.abs(before-await left()-1)<.2)
    await app(a=>{a.editor.commands.insertContentAt(a.editor.state.doc.content.size,{type:'question',attrs:{id:'big'},content:[{type:'paragraph'},{type:'answerSpace',attrs:{kind:'blank',height:400}}]})})
    await settle()
    assert.match(await room.innerText(),/^2 needs .* more$/)
    await app(a=>a.preparePrint())
    assert.equal(await page.locator('#print .page-room').count(),0)
  })
  await step('the button that adds is beside the words, and a press on the title reaches it',async()=>{
    await open([title('My title'),p('Show your work'),q(1,'One'),q(2,'Two',parts(2,q(1,'aa'),q(1,'bb')))])
    const clear=async()=>{
      const at=await box(insert),words=await page.evaluate(()=>[...document.querySelectorAll('#paper p, #paper h1')].flatMap(dom=>{const range=document.createRange();range.selectNodeContents(dom);return [...range.getClientRects()].map(({left,top,right,bottom})=>({left,top,right,bottom}))}))
      return !words.some(word=>word.left<at.right && word.right>at.left && word.top<at.bottom && word.bottom>at.top)
    }
    let seen=0
    for (const words of ['My title','Show your work','One','Two','aa','bb']) {
      const spot=await page.locator('#paper p, #paper h1').filter({hasText:new RegExp(`^${words}$`)}).first().evaluate(dom=>{const range=document.createRange();range.selectNodeContents(dom);const {left,top,width,bottom}=range.getBoundingClientRect();return {x:left+width/2,top,bottom}})
      for (const y of [spot.top+1,(spot.top+spot.bottom)/2,spot.bottom-1]) {
        await page.mouse.move(spot.x,y-3)
        await page.mouse.move(spot.x,y)
        if (await insert.isVisible()) {seen++;assert.ok(await clear(),`${words} at ${y}`)}
        assert.equal(await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y).closest('#paper')),{x:spot.x,y}),true,words)
      }
      await page.mouse.click(spot.x,(spot.top+spot.bottom)/2)
      assert.equal(await app(a=>a.editor.state.selection.$from.parent.textContent),words)
      await settle()
    }
    assert.ok(seen>4,String(seen))
  })
  await step('the button can be reached in the margin and puts something where its line is',async()=>{
    await open([q(1,'One'),q(2,'Two')])
    const two=await box(page.locator('#paper .question').nth(1))
    await page.mouse.move(two.left+200,two.top-6)
    await page.mouse.move(two.left+201,two.top-6)
    const at=await box(insert)
    await page.mouse.move((at.left+at.right)/2,two.top-6,{steps:12})
    await shot('insert')
    await page.mouse.down()
    await page.mouse.up()
    await menu('Question').click()
    await type('Between')
    assert.deepEqual(await questions(),['1. One [1]','2. Between','3. Two [2]'])
  })
  await step('blank space goes between two parts at the first try',async()=>{
    await open([q(null,'Do',parts(1,q(1,'aa'),q(1,'bb')))])
    const a=await box(page.locator('#paper .question .question').first())
    await page.mouse.move(a.left+120,a.bottom+3)
    await page.mouse.move(a.left+121,a.bottom+4)
    const at=await box(insert)
    await page.mouse.move((at.left+at.right)/2,(at.top+at.bottom)/2,{steps:10})
    await page.mouse.down()
    await page.mouse.up()
    await menu('Answer space').click()
    await page.locator('.response-picker').getByRole('button',{name:'Add answer space',exact:true}).click()
    assert.deepEqual(await layout(),[[1,'paragraph+answerSpace','paragraph']])
  })
  await step('the properties are about the selected question at once, and say where a graph is',async()=>{
    await app(a=>a.keepSettings({inspector:true}))
    await open([q(1,'One'),q(null,'Two',parts(2,q(2,'aa',graph({width:200,height:120})),q(1,'bb'))),q(1,'Three')])
    const named=await app(a=>a.mainQuestions().map(id=>{a.commands.write.run(id);return document.querySelector('.inspect-heading h2').textContent}))
    assert.deepEqual(named,['Question 1','Question 2','Question 3'])
    for (const [words,name,context] of [['One','Question 1',''],['bb','Part b','in Question 2'],['Three','Question 3','']]) {
      await clickAt(words)
      assert.deepEqual([await inspector.locator('h2').innerText(),await inspector.locator('.inspect-context').textContent()],[name,context])
    }
    await page.locator('#paper .diagram').click()
    await settle()
    assert.deepEqual([await inspector.locator('h2').innerText(),await inspector.locator('.inspect-context').innerText()],['Graph','in Question 2, part a'])
    assert.equal(await page.locator('.frame.around').isVisible(),true)
    await shot('around')
  })
  await step('the question editor follows the cursor to another question',async()=>{
    await app(a=>a.setMode('question',a.mainQuestions()[2]))
    await app(a=>{const {state,view}=a.editor;view.dispatch(state.tr.insertText('!',3))})
    await app(a=>a.commands.write.run(a.mainQuestions()[0]))
    await settle()
    assert.equal(await app(a=>a.pages.snapshot.focused===a.mainQuestions()[0]),true)
    await app(a=>a.setMode('document'))
  })
})
