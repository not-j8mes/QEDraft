// Whole pieces of work in the Document Editor: from a new test to the printed pages, and back to it another day.
import assert from 'node:assert/strict'
import {blank,drag,example,find,frames,line,lineEnd,lined,mod,open,question,run,stored,storedTest,words} from './page-tools.js'

const item=(page,index,level=1)=>page.locator(`#printEditor .question[data-level="${level}"]`).nth(index)
const prompt=(page,index,level=1)=>item(page,index,level).locator(':scope > .question-content > p').first()
/** The toolbar goes while somebody types, and is back when the pointer moves. */
async function tool(page,name) {
  await page.mouse.move(900,700)
  await page.mouse.move(905,705)
  const found=page.locator('#pageToolbar').getByLabel(name).and(page.locator(':visible')).first()
  await found.waitFor()
  return found
}
const press=async(page,name)=>(await tool(page,name)).click()
const menu=async(page,name)=>{
  await press(page,'More actions')
  await page.getByRole('menuitem',{name}).click()
  await frames(page)
}
const view=(page,name)=>page.locator(`.view-switch [data-view=${name}]`).click()
const act=(page,name)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),name)
const order=async page=>(await stored(page)).map(words)
const ready=page=>page.locator('[data-view=document] #printEditor .ProseMirror').waitFor()
const sheets=page=>page.evaluate(()=>[...document.querySelectorAll('#sheets .sheet')].map(sheet=>sheet.textContent.replace(/\s+/g,' ')))
const maths=latex=>({type:'equationInline',attrs:{latex}})
/** Pages of the file that a browser makes of this test. */
const printed=async page=>((await page.pdf({preferCSSPageSize:true})).toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length
/** How far the words on the page being written are from the same words on the page that prints. */
const apart=page=>page.evaluate(()=>{
  const spots=(root,skip)=>{
    const found=new Map(),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),range=document.createRange()
    while (walker.nextNode()) {
      const node=walker.currentNode
      if (skip && node.parentElement.closest(skip)) continue
      for (const match of node.textContent.matchAll(/\S+/g)) {
        range.setStart(node,match.index)
        range.setEnd(node,match.index+match[0].length)
        const box=range.getBoundingClientRect()
        if (box.width) found.set(match[0],[...(found.get(match[0])||[]),[box.left,box.top]])
      }
    }
    return found
  }
  const live=spots(document.querySelector('#printEditor'),'.pagination-gap'),panel=document.querySelector('#pdfPreview')
  panel.classList.add('clean-preview')
  const paper=spots(document.querySelector('#sheets .sheet')?.parentElement)
  panel.classList.remove('clean-preview')
  let worst=0,count=0
  for (const [word,places] of paper) {
    const own=live.get(word)||[]
    // A heading or a page number that the paper adds is not in the test.
    if (own.length!==places.length) continue
    places.forEach(([left,top],index)=>{count++;worst=Math.max(worst,Math.abs(left-own[index][0]),Math.abs(top-own[index][1]))})
  }
  return {worst,count}
})

const checks={
  async 'a new test is written, saved, closed and opened again'() {
    const page=await open([question('Old')])
    await act(page,'new')
    await page.waitForFunction(()=>document.querySelector('#docName').value!=='On the page')
    await prompt(page,0).click()
    await page.keyboard.type('Solve for x.')
    await page.keyboard.press('Enter')
    await page.locator('#quickMath [data-math=fraction]').click()
    await page.locator('#printEditor math-field').waitFor()
    await page.keyboard.type('x+1')
    await page.keyboard.press('Tab')
    await page.keyboard.type('2')
    await page.keyboard.press('Enter')
    await (await tool(page,/^Marks for/)).fill('3')
    await press(page,'Add part')
    await page.keyboard.type('Show your steps.')
    await page.locator('#docName').fill('Equations quiz')
    await page.keyboard.press('Enter')
    const before=(await storedTest(page)).assessment.sections
    assert.match(JSON.stringify(before),/frac\{x\+1\}\{2\}/)
    await page.reload()
    await ready(page)
    assert.equal(await page.locator('#docName').inputValue(),'Equations quiz')
    assert.deepEqual((await storedTest(page)).assessment.sections,before)
    assert.match(await item(page,0).innerText(),/Solve for x\.[\s\S]*a\)[\s\S]*Show your steps\./)
    // The other test is where it was.
    await page.locator('#fileBtn').click()
    await page.locator('[data-action=open]').first().click()
    await page.locator('#modalBody').getByText('On the page').first().click()
    if (await page.locator('#modalApply').isVisible()) await page.locator('#modalApply').click()
    await page.waitForFunction(()=>document.querySelector('#docName').value==='On the page')
    await frames(page)
    assert.match(await item(page,0).innerText(),/Old/)
  },
  async 'both editors show the same test, and the place in it'() {
    const page=await open([question('One'),question('Two',{marks:null,children:[question('first'),question('second')]})])
    await prompt(page,1,2).click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' part')
    await view(page,'question')
    await page.locator('.app-shell[data-view=question]').waitFor()
    await frames(page)
    assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),'second part','the cursor is in the same part')
    await page.keyboard.type(', longer')
    await view(page,'document')
    await ready(page)
    await frames(page)
    assert.match(await item(page,1).innerText(),/second part, longer/)
    await page.keyboard.type('!')
    assert.equal(words((await stored(page))[1].children[1]),'second part, longer!')
    // One history for both.
    await page.keyboard.press(mod+'+z')
    await page.keyboard.press(mod+'+z')
    assert.equal(words((await stored(page))[1].children[1]),'second part')
  },
  async 'a press in blank space goes to the nearest words'() {
    const page=await open([question('Simplify.',{marks:null,children:[question([line(maths(String.raw`\frac{2x}{4}`))]),question('Explain.')]}),question('Two',blank(200))],{},
      {preface:[{type:'paragraph',content:[{type:'text',text:'The first line of the page.'}]}]})
    const here=()=>page.evaluate(()=>{
      const {anchorNode:node,anchorOffset:at}=getSelection(),host=node.nodeType===1?node:node.parentElement
      return [host.closest('.question')?.querySelector('.question-label').textContent.trim()||'',at]
    })
    // Between an equation and its marks.
    const equation=await find(page,'.equation-inline'),mark=await find(page,'.question[data-level="2"] .mark')
    await page.mouse.click((equation.right+mark.x)/2,equation.y+equation.height/2)
    await frames(page)
    assert.equal((await here())[0],'a)')
    assert.equal(await page.locator('#printEditor .caret-after').count(),1,'a cursor is drawn there')
    await page.keyboard.type(' for all x')
    const [first]=await stored(page)
    assert.deepEqual(first.children[0].content.content[0].content.map(({type,text})=>text||type),['equationInline',' for all x'])
    assert.equal((await storedTest(page)).assessment.preface[0].content[0].text,'The first line of the page.')
    await page.keyboard.press(mod+'+z')
    // In the margin beside a line, and after the end of it.
    const words_=await find(page,'.question[data-level="1"] > .question-content > p',0)
    const paper=await page.locator('#printEditor').boundingBox()
    await page.mouse.click(paper.x+12,words_.y+words_.height/2)
    await frames(page)
    await page.keyboard.type('A')
    await page.mouse.click((words_.x+words_.right)/2,words_.y+words_.height/2)
    await page.keyboard.type('Z')
    assert.equal((await order(page))[0],'ASimplify.Z')
    // A drag from the margin selects.
    await drag(page,paper.x+12,words_.y+words_.height/2,{dx:words_.x-paper.x+400})
    assert.equal(await page.evaluate(()=>getSelection().toString().trim()),'ASimplify.Z')
  },
  async 'two pages side by side are written, dragged and resized on the page that is pressed'() {
    const page=await open([question('One',blank(700)),question('Two',lined(360)),question('Three',blank(600)),question('Four')],{viewport:{width:1700,height:1000}})
    assert.equal((await sheets(page)).length,3)
    await page.locator('#twoPages').click()
    await frames(page)
    await frames(page)
    const [one,two,three]=[await find(page,'.question',0),await find(page,'.question',1),await find(page,'.question',2)]
    assert(two.x>one.right && Math.abs(two.y-one.y)<60,'the second page is beside the first')
    assert(three.y>one.y+500 && Math.abs(three.x-one.x)<2,'the third is under it')
    assert((await apart(page)).worst<2,'the words are where they print')
    await prompt(page,1).click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' on page two')
    assert.equal((await order(page))[1],'Two on page two')
    // The space on the second page follows the pointer there.
    await item(page,1).locator('.working-space').first().hover()
    const handle=await page.locator('.space-handle').boundingBox()
    await drag(page,handle.x+handle.width/2,handle.y+handle.height/2,{dy:-120})
    const height=(await stored(page))[1].height
    assert(height>200 && height<300,String(height))
    // Question two, by its number, over question one.
    const label=await find(page,'.question[data-level="1"] > .question-label',1),target=await find(page,'.question',0)
    await drag(page,label.middle,label.y+label.height/2,{dx:target.x+40-label.middle,dy:target.y+2-label.y-label.height/2})
    assert.deepEqual((await order(page)).slice(0,2),['Two on page two','One'])
    await page.locator('#onePage').click()
    await frames(page)
    assert((await apart(page)).worst<2)
  },
  async 'pages break where the teacher says, and every page prints as it looks'() {
    const page=await open([question('One',lined(300)),question('Two',{marks:null,children:[question('a',lined(200)),question('b',lined(200))]}),question('Three'),...example()],{},
      {page:{paper:'A4',header:'Unit 3 test',pageNumbers:true}})
    const before=(await sheets(page)).length
    await prompt(page,2).click()
    await menu(page,/new page/i)
    assert.equal((await stored(page))[2].breakBefore,true)
    const pages=await sheets(page),at=pages.findIndex(text=>text.includes('Three'))
    assert(at>0 && !pages[at].includes('Two') && pages.length>=before)
    const {worst,count}=await apart(page)
    assert(count>30 && worst<2,`${count} words, ${worst} px`)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    await page.evaluate(()=>{window.print=()=>{}})
    await page.locator('#reviewPrint').click()
    await frames(page)
    assert.equal(await printed(page),pages.length,'the printer makes as many pages')
    const extra=await page.evaluate(()=>document.querySelectorAll('#printRoot :is(button,input,select,[contenteditable=true],.caret-after,.caret-before,.page-toolbar,.question-outline,.insert-here,.question-cue,.space-handle,.ProseMirror-separator,.page-blank)').length)
    assert.equal(extra,0,'nothing of the editor is in it')
  },
  async 'directions that were left empty do not print'() {
    // Without marks on that line, the first part is beside the number.
    const page=await open([question(line(),{unmarked:true,marks:null,children:[question('a',{marks:null,unmarked:true}),question('b',{marks:null,unmarked:true})]}),question('Two')])
    const tall=(await sheets(page)).length && (await find(page,'.question',0)).height
    await item(page,0).locator('.question-label').first().click()
    await menu(page,'Write directions above the parts')
    assert((await find(page,'.question',0)).height>tall+10,'there is a line to write in')
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    await page.locator('#backToWriting').click()
    await frames(page)
    assert(Math.abs((await find(page,'.question',0)).height-tall)<1,'and it has gone')
  },
  async 'the header and footer are written in the margin'() {
    const page=await open([question('One',blank(760)),question('Two',blank(300))],{},{page:{header:'Unit 3'}})
    const paper=await page.locator('#printEditor').boundingBox()
    await page.mouse.move(paper.x+300,paper.y+30)
    await page.getByRole('button',{name:'Edit header'}).click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' test')
    await page.keyboard.press('Escape')
    await frames(page)
    const pages=await sheets(page)
    assert(pages.length===2 && pages.every(text=>text.includes('Unit 3 test')),'it is on every page')
    assert.deepEqual(await order(page),['One','Two'],'and nothing was typed into the test')
  },
  async 'a question goes into the question bank and comes back from it'() {
    const page=await open([question('Banked',lined(144)),question('Two')])
    await prompt(page,0).click()
    await menu(page,'Save to question bank…')
    await page.locator('#modalApply').click()
    await prompt(page,1).click()
    await page.getByRole('tab',{name:'Questions'}).click()
    await page.locator('#openBank').click()
    assert.match(await page.locator('#modalBody').innerText(),/Banked/)
    await page.locator('#modalApply').click()
    await frames(page)
    const test=await stored(page)
    assert.deepEqual(test.map(words),['Banked','Two','Banked'])
    assert.deepEqual([test[2].work,test[2].height],['Lined',144])
    assert.match(await item(page,2).innerText(),/3\.[\s\S]*Banked/)
  },
  async 'the copy of a test and the Word document are made from the same pages'() {
    const page=await open([question('One',lined(144)),question('Two')])
    await prompt(page,0).click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' more')
    let file=page.waitForEvent('download')
    await act(page,'export')
    const chunks=[]
    for await (const chunk of await (await file).createReadStream()) chunks.push(chunk)
    const copy=JSON.parse(Buffer.concat(chunks).toString())
    assert.equal(words(copy.assessment.sections[0].questions[0]),'One more')
    file=page.waitForEvent('download')
    await act(page,'exportWord')
    assert.match((await file).suggestedFilename(),/\.docx$/)
  },
  async 'undo goes back through everything that was done on the page'() {
    const page=await open([question('One',lined(144)),question('Two'),question('Three')])
    const states=[await stored(page)]
    const step=async run=>{await run();await frames(page);states.push(await stored(page))}
    await prompt(page,0).click()
    await step(async()=>(await tool(page,/^Marks for/)).fill('9'))
    await step(async()=>{await prompt(page,1).click();await page.keyboard.press(lineEnd);await page.keyboard.type('nd')})
    await step(()=>press(page,'Move up'))
    await step(()=>press(page,'Make a copy'))
    await step(()=>press(page,'Delete'))
    for (let index=states.length-2;index>=0;index--) {
      await page.locator('#topUndo').click()
      await frames(page)
      assert.deepEqual(await stored(page),states[index],'back to '+index)
    }
    for (let index=1;index<states.length;index++) {
      await page.locator('#topRedo').click()
      await frames(page)
      assert.deepEqual(await stored(page),states[index],'forward to '+index)
    }
  },
  async 'what does not fit is said, and nothing is cut off'() {
    const page=await open([question('One',blank(500)),question('Two',{keep:true,marks:null,children:[question('a',blank(700)),question('b',lined(600))]}),question('Three',blank(300))])
    await prompt(page,1).click()
    await frames(page)
    await page.locator('#pdfPreview').evaluate(node=>node.classList.add('clean-preview'))
    const total=await page.evaluate(()=>[...document.querySelectorAll('#sheets .sheet')].reduce((sum,sheet)=>sum+[...sheet.querySelectorAll('.working-space')].reduce((all,node)=>all+node.offsetHeight,0),0))
    assert(total>=2090,`all of the space is on some page: ${total}`)
    const cut=await page.evaluate(()=>[...document.querySelectorAll('#sheets .sheet')].filter(sheet=>{
      const edge=sheet.getBoundingClientRect()
      return [...sheet.querySelectorAll('p,.working-space,table,img')].some(node=>{const box=node.getBoundingClientRect();return box.height && (box.bottom>edge.bottom+1 || box.right>edge.right+1)})
    }).length)
    assert.equal(cut,0)
    await page.locator('#pdfPreview').evaluate(node=>node.classList.remove('clean-preview'))
    await item(page,1).locator(':scope > .question-label').click()
    await page.locator('#pageToolbar').getByText(/too tall for one page/).waitFor()
  },
  async 'test details beside the page follow what is written on the page'() {
    const page=await open([question('One')])
    await act(page,'new')
    await page.getByRole('button',{name:'Add a title'}).click()
    await page.keyboard.type('Unit 1')
    await page.locator('#assessmentSettings').click()
    await page.locator('[data-assessment-editor=title]').click()
    const title=page.getByRole('textbox',{name:'Test title text'}),date=page.locator('#setupContent').getByRole('checkbox',{name:'Date',exact:true})
    assert.equal(await title.inputValue(),'Unit 1')
    await page.locator('#printEditor').getByText('Unit 1').click()
    await page.keyboard.press(lineEnd)
    await page.keyboard.type(' test')
    assert.equal(await title.inputValue(),'Unit 1 test')
    const pressed=await page.evaluate(()=>[...document.querySelectorAll('#textTools [data-cmd^=justify][aria-pressed=true]')].map(node=>node.dataset.cmd))
    assert.deepEqual(pressed,['justifyCenter'])
    // A change in the panel keeps the words from the page, and history goes through both.
    const printed=()=>page.locator('#printEditor').innerText()
    await date.check()
    await frames(page)
    assert.match(await printed(),/Date:[\s\S]*Unit 1 test/)
    await page.locator('#topUndo').click()
    await frames(page)
    assert.equal(await date.isChecked(),false)
    await page.locator('#topRedo').click()
    await frames(page)
    assert.equal(await date.isChecked(),true)
    assert.match(await printed(),/Date:[\s\S]*Unit 1 test/)
  },
  async 'a command that cannot be used in the title says so'() {
    const page=await open([question('One')])
    await act(page,'new')
    await page.waitForFunction(()=>document.querySelector('#docName').value!=='On the page')
    await frames(page)
    await page.locator('#printEditor .ProseMirror > p').first().click()
    await page.locator('[data-cmd=insertUnorderedList]').first().click()
    await page.locator('#appNotice').getByText('doesn’t go in a title line').waitFor()
  },
}
await run(checks)
