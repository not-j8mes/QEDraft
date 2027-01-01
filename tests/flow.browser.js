import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

// The whole workflow from the keyboard, honest save states, instructions and headings that never go stale,
// and lists that say what to do when they are empty. QEDRAFT_CHECK runs only the checks whose name contains it.
const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const text=(value,...marks)=>({type:'text',text:value,...(marks.length?{marks:marks.map(type=>({type}))}:{})})
const para=(...content)=>({type:'paragraph',...(content.length?{content}:{})})
const doc=(...content)=>({type:'doc',content})
const line=(...content)=>({type:'paragraph',attrs:{qePart:'instructions'},content})
const question=(words,extra={})=>({content:doc(para(text(words))),answer:doc(para()),scheme:doc(para()),children:[],...extra})
const file=(title,preface,questions,extra={})=>({format:'qedraft',version:1,title,page:{},doc:doc(para()),
  assessment:{preface,sections:[{title:'',questions}],...extra}})
const editor=page=>page.locator('#editor .ProseMirror')
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const run=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const stored=page=>saved(page).then(()=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return {...library.documents.find(item=>item.id===library.active),headings:library.titleTemplates||[]}
}))
const words=node=>node.text||(node.content||[]).map(words).join('')
const load=async(page,value)=>{
  await run(page,'import')
  await page.locator('#fileInput').setInputFiles({name:'flow.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))})
  await page.waitForFunction(title=>document.querySelector('#docName').value===title,value.title)
  await saved(page)
}
const backup=async page=>{
  const download=page.waitForEvent('download')
  await run(page,'export')
  const chunks=[]
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk)
  return JSON.parse(Buffer.concat(chunks).toString())
}
const start=async(value,options)=>{
  const page=await browser.newPage({viewport:{width:1366,height:800},...options})
  page.setDefaultTimeout(10_000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.addInitScript(()=>{window.print=()=>{window.printed=(window.printed||0)+1}})
  await page.goto(origin)
  await editor(page).waitFor()
  if (value) await load(page,value)
  return page
}
const focused=page=>page.evaluate(()=>{
  const node=document.activeElement
  return node.classList.contains('ProseMirror')?'editor':node.id||node.name||node.getAttribute('aria-label')||node.textContent
})
const tabTo=async(page,wanted,key,most)=>{
  for (let press=1;press<=most;press++) {
    await page.keyboard.press(key)
    if (await focused(page)===wanted) return press
  }
  assert.fail(`${key} did not reach ${wanted} in ${most} presses`)
}
const press=(page,...keys)=>keys.reduce((done,key)=>done.then(()=>page.keyboard.press(key)),Promise.resolve())
const outline=page=>page.locator('.outline-select').evaluateAll(nodes=>nodes.map(node=>node.title))
const setup=async(page,name)=>{
  await page.locator('#assessmentSettings').click()
  await page.locator(`[data-assessment-editor=${name}]`).click()
}

const checks={
  'Friday quiz from the keyboard':async()=>{
    const page=await start()
    await page.keyboard.type('What is 6 × 7?')
    assert(await tabTo(page,'questionMarks','Shift+Tab',6))
    await page.keyboard.type('2')
    assert(await tabTo(page,'addQuestion','Tab',12))
    // The same places by shortcut. Enter in Marks goes back to the prompt.
    await editor(page).focus()
    await press(page,'ControlOrMeta+Alt+m')
    assert.equal(await focused(page),'questionMarks')
    assert.equal(await page.evaluate(()=>getSelection().toString()),'2')
    await press(page,'Enter')
    assert.equal(await focused(page),'editor')
    // The answer space is the next stop after the prompt, and its menu opens on the kind there is.
    await tabTo(page,'Answer space: None','Tab',2)
    await press(page,'Enter','ArrowDown','Enter')
    assert.equal(await focused(page),'Answer space: One line')
    await press(page,'ControlOrMeta+Alt+m','ControlOrMeta+Alt+q')
    assert.equal(await focused(page),'editor')
    await page.keyboard.type('Show how you worked it out')
    await press(page,'ControlOrMeta+Alt+m')
    await page.keyboard.type('3')
    await press(page,'Enter')
    await tabTo(page,'startTitle','Shift+Tab',4)
    await press(page,'Enter')
    await page.keyboard.type('Friday quiz')
    await press(page,'Enter')
    assert.equal(await page.locator('#marksStatus').textContent(),'5 marks')
    assert.equal(await focused(page),'editor')
    await press(page,'ControlOrMeta+s')
    await page.locator('#appNotice').getByText('Saved in this browser.').waitFor()
    // Review, back, and Review again.
    await press(page,'ControlOrMeta+p')
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.match(await page.locator('#printRoot').textContent(),/Friday quiz.*Total marks: 5/)
    await press(page,'Escape')
    assert.equal(await focused(page),'editor')
    await press(page,'ControlOrMeta+p')
    await page.locator('#reviewPrint:enabled').waitFor()
    await press(page,'ControlOrMeta+p')
    await page.waitForFunction(()=>window.printed===1)
    await press(page,'Escape')
    const test=await stored(page)
    assert.deepEqual([test.title,test.assessment.sections[0].questions.map(item=>[item.marks,item.work])],['Friday quiz',[[2,'Answer line'],[3,'None']]])
    await page.close()
  },
  'math, prose, marks and a new question':async()=>{
    const page=await start()
    const state=()=>page.locator('#saveState').textContent()
    assert.match(await state(),/New test/)
    for (const name of ['undo','redo']) assert(await page.locator(`#textTools [data-cmd=${name}]`).isDisabled(),name)
    await page.keyboard.type('Solve ')
    await saved(page)
    await press(page,'ControlOrMeta+Alt+e')
    await page.locator('math-field').waitFor()
    assert(await page.locator('#textTools [data-cmd=undo]').isDisabled(),'a new equation has nothing to undo')
    await page.keyboard.type('x+1')
    await page.waitForFunction(()=>document.querySelector('#saveState').hasAttribute('data-draft'))
    assert.match(await state(),/Equation not yet saved/)
    assert(await page.locator('#textTools [data-cmd=undo]').isEnabled())
    await press(page,'Enter')
    assert.equal(await page.locator('math-field').count(),0)
    await saved(page)
    await page.keyboard.type(' for x')
    await press(page,'ControlOrMeta+Alt+m')
    // A value that cannot be used stays to be put right, and no question is added.
    await page.keyboard.type('10000')
    await press(page,'ControlOrMeta+Alt+q')
    assert.equal(await focused(page),'questionMarks')
    assert.equal(await page.locator('#questionStatus').textContent(),'1 question')
    await press(page,'Enter')
    assert.equal(await focused(page),'questionMarks')
    await press(page,'Escape')
    assert.equal(await page.locator('#questionMarks').inputValue(),'')
    await page.keyboard.type('4')
    await press(page,'ControlOrMeta+Alt+q')
    assert.equal(await focused(page),'editor')
    assert.equal(await page.locator('#questionStatus').textContent(),'2 questions')
    assert.equal(await page.locator('#marksStatus').textContent(),'4 marks')
    // Saving finishes an equation that is ready, even one the computer is slow to open.
    await press(page,'ControlOrMeta+Alt+e')
    await page.locator('math-field').waitFor()
    await page.keyboard.type('y')
    await press(page,'ControlOrMeta+s')
    assert.equal(await page.locator('math-field').count(),0)
    await page.locator('#appNotice').getByText('Saved in this browser.').waitFor()
    assert.match(JSON.stringify((await stored(page)).assessment.sections[0].questions[1].content),/"latex":"y"/)
    // Parts have their own Marks box, and Enter goes back to the part.
    await page.locator('#subquestionQuick').click()
    await page.keyboard.type('Part')
    await page.locator('.part-marks[role=button]').click()
    await page.keyboard.type('2')
    await press(page,'Enter')
    assert.equal(await focused(page),'editor')
    assert.equal(await editor(page).textContent(),'Part')
    await page.close()
  },
  'keys that belong to something else':async()=>{
    const page=await start()
    await page.keyboard.type('One')
    // Composed text and AltGr characters are never commands.
    const handled=await page.evaluate(()=>[
      {isComposing:true},{modifierAltGraph:true},{key:'-'},{key:'+'},
    ].map(extra=>{
      const mac=/Mac/.test(navigator.platform)
      const event=new KeyboardEvent('keydown',{key:'p',code:'KeyP',metaKey:mac,ctrlKey:!mac,bubbles:true,cancelable:true,...extra})
      document.querySelector('#docName').dispatchEvent(event)
      return event.defaultPrevented
    }))
    assert.deepEqual(handled,[false,false,false,false])
    // A text box undoes its own typing.
    await page.locator('#docName').fill('Quiz')
    await press(page,'ControlOrMeta+z')
    assert.equal(await editor(page).textContent(),'One')
    // Tab moves through a table and a nested list, and arrows leave the table.
    await editor(page).click()
    await page.locator('#formatToggle').click()
    await page.locator('[data-cmd=insertUnorderedList]').click()
    await press(page,'End','Enter')
    await page.keyboard.type('Two')
    await press(page,'Tab')
    assert.equal(await page.locator('#editor li li').textContent(),'Two')
    await press(page,'Shift+Tab')
    assert.equal(await page.locator('#editor li li').count(),0)
    assert.equal(await focused(page),'editor')
    await press(page,'Shift+Tab','Shift+Tab')
    assert.notEqual(await focused(page),'editor')
    await page.close()
  },
  'one stop for each toolbar':async()=>{
    const page=await start()
    await page.keyboard.type('One')
    await page.locator('#formatToggle').focus()
    await press(page,'Home')
    assert.equal(await focused(page),'startEquation')
    await press(page,'ArrowRight')
    assert.equal(await focused(page),'Fraction')
    await press(page,'ArrowLeft','ArrowLeft')
    assert.equal(await focused(page),'formatToggle')
    const stops=()=>page.locator('#editorCommands').evaluate(bar=>[...bar.querySelectorAll('button,select,input')]
      .filter(node=>node.tabIndex===0 && node.checkVisibility() && !node.disabled).map(node=>node.id))
    assert.deepEqual(await stops(),['formatToggle'])
    await press(page,'Enter')
    await press(page,'ArrowRight')
    assert.equal(await focused(page),'Strikethrough')
    // The arrows reach the font lists too. Once in one, its own keys work, Tab goes to the next, and leaving puts it back.
    // Between them are Format and the common text styles.
    const styles=await page.locator('.format-quick button').count()
    await press(page,...Array(styles+2).fill('ArrowLeft'))
    assert.equal(await focused(page),'fontSize')
    await press(page,'Shift+Tab')
    assert.equal(await focused(page),'fontFamily')
    await press(page,'End','Tab')
    assert.equal(await focused(page),'fontSize')
    await editor(page).focus()
    await page.waitForFunction(()=>document.querySelector('#fontSize').tabIndex===-1)
    assert.equal((await stops()).length,1)
    // Undo is a stop only while there is something to undo.
    await page.locator('#textTools [data-cmd=undo]').focus()
    await press(page,'Enter')
    assert.equal(await editor(page).textContent(),'')
    assert(await page.locator('#textTools [data-cmd=undo]').isDisabled())
    assert(await page.locator('#textTools [data-cmd=redo]').isEnabled())
    assert.equal(await focused(page),'editor')
    await press(page,'ControlOrMeta+Shift+z')
    assert(await page.locator('#textTools [data-cmd=redo]').isDisabled())
    await page.locator('#addQuestion').focus()
    await press(page,'ArrowLeft')
    assert.equal(await focused(page),'subquestionQuick')
    // The hints name the keys that work.
    const mac=await page.evaluate(()=>/Mac/.test(navigator.platform))
    assert.equal(await page.locator('#addQuestion').getAttribute('aria-keyshortcuts'),(mac?'Meta':'Control')+'+Alt+Q')
    assert.equal(await page.locator('[data-keys=find]').textContent(),mac?'⌘F':'Ctrl+F')
    await page.close()
  },
  'the arrow keys go through a closed font list':async()=>{
    const page=await start()
    // Windows and Linux change a closed list on each key press. Macs open it instead, so the change is made here.
    const step=name=>page.evaluate(name=>{
      const list=document.querySelector(name)
      list.focus()
      list.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))
      list.selectedIndex++
      list.dispatchEvent(new Event('change',{bubbles:true}))
      return [document.activeElement===list,list.value]
    },name)
    await page.keyboard.type('One')
    await press(page,'ControlOrMeta+a')
    await page.locator('#formatToggle').click()
    assert.deepEqual(await step('#fontFamily'),[true,'Times New Roman'])
    assert.deepEqual(await step('#fontFamily'),[true,'Calibri'])
    assert.equal(await editor(page).locator('span').evaluate(node=>node.style.fontFamily),'Calibri')
    // Choosing from the open list goes back to the writing, with the same words selected.
    await page.waitForTimeout(20)
    await page.locator('#fontSize').selectOption('18')
    assert.equal(await focused(page),'editor')
    assert.equal(await page.evaluate(()=>getSelection().toString()),'One')
    // With nothing selected, the font is used for what is typed next.
    await press(page,'ArrowRight')
    // The editor hears about the moved cursor just after the key press.
    await page.waitForFunction(()=>getSelection().isCollapsed)
    await page.waitForTimeout(50)
    assert.deepEqual(await step('#fontFamily'),[true,'Georgia'])
    await editor(page).focus()
    await page.keyboard.type('Two')
    assert.equal(await editor(page).locator('span').last().evaluate(node=>node.style.fontFamily+node.textContent),'GeorgiaTwo')
    await setup(page,'running')
    await page.getByRole('textbox',{name:'Header left running text',exact:true}).click()
    await page.keyboard.type('Header')
    const first=await page.locator('[name=runningFont]').inputValue()
    const [stayed,second]=await step('[name=runningFont]')
    assert(stayed && second!==first)
    assert((await step('[name=runningSize]'))[0])
    await page.close()
  },
  'the question list':async()=>{
    const page=await start(file('List',[],[question('Alpha',{children:[question('Alpha one'),question('Alpha two')]}),question('Beta'),question('Gamma')]))
    const focusedRow=()=>page.evaluate(()=>[document.activeElement.className,document.activeElement.closest('.outline-row')?.querySelector('.outline-select').title])
    await page.locator('.outline-select').first().focus()
    await press(page,'ArrowDown','ArrowDown','Alt+Shift+ArrowUp')
    assert.deepEqual(await outline(page),['Alpha','Alpha two','Alpha one','Beta','Gamma'])
    assert.deepEqual(await focusedRow(),['outline-select','Alpha two'])
    assert.equal(await page.locator('#appNotice').textContent(),'Moved to Question 1 part a.')
    // The first of its own parts goes no further, and never out of its question.
    await press(page,'Alt+Shift+ArrowUp')
    assert.equal(await page.locator('#appNotice').textContent(),'Question 1 part a is already first here.')
    assert.deepEqual(await outline(page),['Alpha','Alpha two','Alpha one','Beta','Gamma'])
    await press(page,'ArrowDown','ArrowDown','Alt+Shift+ArrowDown')
    assert.deepEqual(await outline(page),['Alpha','Alpha two','Alpha one','Gamma','Beta'])
    assert.deepEqual(await focusedRow(),['outline-select','Beta'])
    // The same keys do nothing to the list from anywhere else.
    await editor(page).focus()
    await press(page,'Alt+Shift+ArrowUp')
    assert.deepEqual(await outline(page),['Alpha','Alpha two','Alpha one','Gamma','Beta'])
    // Folding, and closing a menu, stay on the button that was used.
    const fold=page.locator('.outline-row').first().locator('.outline-expand')
    await fold.focus()
    await press(page,'Enter')
    assert.deepEqual(await focusedRow(),['outline-expand','Alpha'])
    assert.equal((await outline(page)).length,3)
    await press(page,'Enter')
    assert.equal((await outline(page)).length,5)
    await page.locator('.outline-more').last().focus()
    await press(page,'Enter','Escape')
    assert.deepEqual(await focusedRow(),['outline-more','Beta'])
    await page.locator('.outline-select').last().focus()
    await press(page,'Shift+F10','Escape')
    assert.deepEqual(await focusedRow(),['outline-select','Beta'])
    // Deleting, undoing from the keyboard and then using the notice brings back one question, not two.
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:/^Delete/}).click()
    await page.locator('#modalApply').click()
    const undo=page.getByRole('button',{name:'Undo question deletion'})
    await undo.waitFor()
    await editor(page).focus()
    await press(page,'ControlOrMeta+z')
    assert.equal((await outline(page)).filter(title=>title==='Beta').length,1)
    if (await undo.count()) await undo.click()
    assert.equal((await outline(page)).filter(title=>title==='Beta').length,1)
    await page.close()
  },
  'instructions stay in step':async()=>{
    const page=await start(file('Instructions',[{type:'heading',attrs:{qePart:'title'},content:[text('Quiz')]},line(text('Use ink.'))],[question('Beta')],
      {titleFields:{assessmentTitle:'Quiz',instructions:'Use ink.'}}))
    await editor(page).click()
    await press(page,'ControlOrMeta+f')
    await page.locator('[name=find]').fill('ink')
    await page.locator('[name=replace]').fill('pencil')
    await page.getByRole('button',{name:/^Replace all/}).click()
    await page.locator('[name=find]').fill('pencil')
    // Closing on a match in the instructions opens them.
    await press(page,'Escape')
    const box=page.locator('[name=assessmentInstructions]')
    await box.waitFor()
    await page.waitForFunction(()=>document.activeElement?.name==='assessmentInstructions')
    assert.equal(await box.inputValue(),'Use pencil.')
    // Changing the title draws the cover again, with today's instructions.
    await page.locator('[data-assessment-editor=title]').click()
    await page.getByRole('textbox',{name:'Test title text'}).fill('Friday quiz')
    const cover=async()=>{const {assessment}=await stored(page);return [assessment.preface.map(words),assessment.titleFields.instructions]}
    const [blocks,copy]=await cover()
    assert.equal(copy,'Use pencil.')
    assert.deepEqual(blocks.filter(value=>/ink|pencil/.test(value)),['Use pencil.'])
    assert(blocks.includes('Friday quiz'))
    await page.reload()
    await editor(page).waitFor()
    assert.match(await page.locator('#printEditor').textContent(),/Use pencil\./)
    const exported=await backup(page)
    assert.equal(exported.assessment.titleFields.instructions,'Use pencil.')
    assert.doesNotMatch(JSON.stringify(exported),/Use ink/)
    // One undo step for one change, on every surface.
    await setup(page,'instructions')
    await box.fill('Use a pen.')
    await page.locator('#backToQuestion').click()
    await press(page,'ControlOrMeta+z')
    assert.deepEqual((await cover())[1],'Use pencil.')
    assert.match(await page.locator('#printEditor').textContent(),/Use pencil\./)
    await page.close()
  },
  'formatted instructions':async()=>{
    const rich=line(text('Show '),text('all','bold'),text(' work.'))
    const page=await start(file('Formatted',[line(text('Use ink.')),rich],[question('Beta')]))
    await setup(page,'instructions')
    const box=page.locator('[name=assessmentInstructions]'),choice=page.getByRole('region',{name:'Replace formatted instructions'})
    const blocks=async()=>(await stored(page)).assessment.preface
    // A plain line can change beside a formatted one.
    await box.fill('Use pencil.\nShow all work.')
    assert.equal(await choice.isVisible(),false)
    assert.deepEqual((await blocks()).map(words),['Use pencil.','Show all work.'])
    assert.match(JSON.stringify(await blocks()),/"bold"/)
    // Changing the formatted one asks first, and shows both.
    await box.fill('Use pencil.\nShow some work.')
    await choice.waitFor()
    assert.equal(await choice.locator('strong').textContent(),'all')
    assert.equal(await choice.locator('.instructions-proposed').textContent(),'Use pencil.\nShow some work.')
    assert.match(await page.locator('#saveState').textContent(),/Instructions not yet saved/)
    assert.match(await page.locator('#printEditor').textContent(),/Show all work/)
    await page.locator('#backToQuestion').click()
    await page.evaluate(()=>document.querySelector('[data-action=new]').click())
    assert.equal(await choice.isVisible(),true)
    assert.equal(await box.inputValue(),'Use pencil.\nShow some work.')
    assert.equal(await page.evaluate(()=>!dispatchEvent(new Event('beforeunload',{cancelable:true}))),true)
    await choice.getByRole('button',{name:'Cancel'}).click()
    assert.equal(await box.inputValue(),'Use pencil.\nShow all work.')
    assert.equal(await focused(page),'assessmentInstructions')
    assert.match(JSON.stringify(await blocks()),/"bold"/)
    await box.fill('Use pencil.\nShow some work.')
    await choice.getByRole('button',{name:'Replace with plain text'}).click()
    assert.deepEqual((await blocks()).map(words),['Use pencil.','Show some work.'])
    await page.locator('#backToQuestion').click()
    await press(page,'ControlOrMeta+z')
    assert.match(JSON.stringify(await blocks()),/"bold"/)
    await page.close()
  },
  'a cover written by hand':async()=>{
    // Lines QEDraft does not know, and a blocked picture, go through a backup and a title change unharmed.
    const page=await start(file('Hand-made',[{type:'heading',content:[text('Unit test')]},para(text('Name: ______   Date: ______')),
      para(text('Room 12 only')),{type:'image',attrs:{src:'https://example.invalid/logo.png',alt:'Logo'}},line(text('Use ink.'))],[question('Beta')]))
    await setup(page,'title')
    await page.locator('[name=studentDateSameRow]').uncheck()
    await page.locator('[name=studentDateSameRow]').check()
    const copy=await backup(page)
    copy.title='Reopened'
    await load(page,copy)
    await setup(page,'title')
    await page.getByRole('checkbox',{name:'Teacher name'}).check()
    await page.getByRole('textbox',{name:'Teacher name text'}).fill('Smith')
    const {assessment,picturesBlocked}=await stored(page)
    const cover=assessment.preface.map(words)
    for (const wanted of ['Room 12 only','Use ink.','Teacher: Smith']) assert.equal(cover.filter(value=>value===wanted).length,1,`${wanted} in ${cover.join(' | ')}`)
    assert.equal(assessment.preface.filter(node=>node.type==='image').length,1)
    assert.equal(picturesBlocked,true)
    assert(await page.locator('#pictureWarning').isVisible())
    // It still holds once the design is stored and has been through a backup.
    const again=await backup(page)
    again.title='Again'
    await load(page,again)
    await setup(page,'title')
    await page.getByRole('textbox',{name:'Teacher name text'}).fill('Jones')
    const last=(await stored(page)).assessment.preface.map(words)
    for (const wanted of ['Room 12 only','Use ink.','Teacher: Jones']) assert.equal(last.filter(value=>value===wanted).length,1,`${wanted} in ${last.join(' | ')}`)
    await page.close()
  },
  'saved headings':async()=>{
    const page=await start(),apply=page.locator('#modalApply'),body=page.locator('#modalBody')
    const button=name=>page.getByRole('button',{name,exact:true})
    await page.keyboard.type('Beta')
    await setup(page,'templates')
    // Nothing saved yet says how to save one.
    await button('Use a saved title…').click()
    assert.match(await body.textContent(),/No saved titles yet/)
    await body.getByRole('button',{name:'Save this title…'}).click()
    await page.locator('[name=title]').fill('School')
    await apply.click()
    await setup(page,'instructions')
    await page.locator('[name=assessmentInstructions]').fill('Use ink.')
    const first=(await stored(page)).headings
    assert.deepEqual(first.map(item=>item.title),['School'])
    // The same name from the other place that saves one: cancel, then keep both, then replace.
    const saveAgain=async()=>{
      await setup(page,'title')
      await button('Save this title…').click()
      await page.locator('[name=title]').fill('School')
      await apply.click()
      assert.equal(await page.locator('#modalTitle').textContent(),'That name is in use')
    }
    await saveAgain()
    await page.locator('#modalCancel').click()
    assert.deepEqual((await stored(page)).headings,first)
    await saveAgain()
    await apply.click()
    const both=(await stored(page)).headings
    assert.deepEqual(both.map(item=>item.title),['School','School 2'])
    assert.deepEqual(both[0],first[0])
    await saveAgain()
    await body.getByRole('button',{name:'Replace it'}).click()
    const replaced=(await stored(page)).headings
    assert.deepEqual(replaced.map(item=>item.title),['School','School 2'])
    assert.notDeepEqual(replaced[0],first[0])
    // Using one shows what it replaces. A search with no match offers a way back and cannot be applied.
    await run(page,'new')
    await page.keyboard.type('Gamma')
    await page.locator('#startTitle').click()
    await page.locator('[name=title]').fill('Old title')
    await apply.click()
    for (const time of [1,2]) {
      await setup(page,'title')
      await page.locator('[name=savedDesign]').selectOption('School')
      await body.locator('input[type=search]').fill('zzz')
      assert(await apply.isDisabled())
      assert.match(await body.textContent(),/Nothing saved matches “zzz”/)
      await body.getByRole('button',{name:'Clear search'}).click()
      assert(await apply.isEnabled())
      await body.locator('[name=item]').selectOption({label:'School'})
      const shown=await body.locator('.cover-change').textContent()
      assert.match(shown,time===1?/Now.*Old title.*Becomes.*Use ink\./:/Now.*Use ink\..*Becomes.*Use ink\./)
      await apply.click()
      const {assessment}=await stored(page)
      assert.deepEqual(assessment.preface.map(words).filter(value=>/Use ink|Old title/.test(value)),['Use ink.'])
      assert.equal(assessment.sections[0].questions.length,1)
    }
    assert.deepEqual((await stored(page)).headings,replaced)
    await page.locator('#backToQuestion').click()
    await press(page,'ControlOrMeta+z','ControlOrMeta+z')
    assert.match(await page.locator('#printEditor').textContent(),/Old title/)
    await page.close()
  },
  'empty places say what to do':async()=>{
    const page=await start(file('Empty',[],[question('Beta'),{...question('x'),content:doc({type:'image',attrs:{src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',alt:''}})}]))
    assert.deepEqual(await outline(page),['Beta','Picture'])
    await page.locator('#openBank').click()
    assert.match(await page.locator('#modalBody').textContent(),/choose ··· beside a question, then Save to question bank/)
    await page.locator('#modalClose').click()
    await page.evaluate(()=>document.querySelector('#addSection').click())
    await page.locator('[name=name]').fill('Part B')
    await page.locator('#modalApply').click()
    await editor(page).click()
    await page.getByRole('button',{name:'Add a question to Part B'}).click()
    assert.equal(await focused(page),'editor')
    await page.keyboard.type('In part B')
    assert.deepEqual((await stored(page)).assessment.sections.map(section=>section.questions.length),[2,1])
    // A test with no questions at all.
    await run(page,'new')
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:/^Delete/}).click()
    await page.locator('#modalApply').click()
    await page.getByRole('button',{name:'Add your first question'}).click()
    assert.equal(await focused(page),'editor')
    await page.close()
  },
  'slow work and failed saves':async()=>{
    const page=await start()
    await page.keyboard.type('Beta')
    await saved(page)
    let release
    const held=new Promise(resolve=>{release=resolve})
    await page.route(/word-export/,async route=>{await held;await route.continue()})
    let downloads=0
    page.on('download',()=>{downloads++})
    await run(page,'exportWord')
    await page.locator('#appNotice').getByText('Making the Word document…').waitFor()
    assert(await page.locator('[data-action=exportWord]').first().isDisabled())
    await run(page,'exportWord')
    // A newer message is not cleared when the older work ends.
    await press(page,'ControlOrMeta+s')
    await page.locator('#appNotice').getByText('Saved in this browser.').waitFor()
    const downloaded=page.waitForEvent('download')
    release()
    await page.locator('#appNotice').getByText('Word document saved').waitFor()
    // The browser reports the download on its own time, sometimes after the notice.
    await downloaded
    assert.equal(downloads,1)
    assert(await page.locator('[data-action=exportWord]').first().isEnabled())
    // A failed save stays on screen while the teacher keeps writing, until one works.
    await page.evaluate(()=>{
      const set=Storage.prototype.setItem
      window.saveAttempts=0
      window.mend=()=>{Storage.prototype.setItem=set}
      Storage.prototype.setItem=()=>{window.saveAttempts++;throw new DOMException('Full','QuotaExceededError')}
    })
    await editor(page).click()
    await page.keyboard.type('1')
    await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='error')
    await page.keyboard.type('2')
    assert.equal(await page.locator('#saveState').getAttribute('data-state'),'error')
    const attempts=await page.evaluate(()=>window.saveAttempts)
    await press(page,'ControlOrMeta+s')
    await page.waitForFunction(attempts=>window.saveAttempts>attempts,attempts)
    assert.equal(await page.locator('#saveState').getAttribute('data-state'),'error')
    await page.evaluate(()=>window.mend())
    await page.locator('#retrySave').click()
    await saved(page)
    assert.equal(await page.locator('#saveProblem').isVisible(),false)
    assert.equal(downloads,1,'the second request did not make another file')
    await page.close()
  },
  'a late Word error leaves another test’s dialog untouched':async()=>{
    const page=await start(file('Original Word test',[],[question('Beta')]))
    let release
    const held=new Promise(resolve=>{release=resolve})
    await page.route(/word-export/,async route=>{await held;await route.abort()})
    await run(page,'exportWord')
    await page.locator('#appNotice').getByText('Making the Word document…').waitFor()
    await run(page,'new')
    await page.waitForFunction(()=>document.querySelector('#docName').value!=='Original Word test')
    await page.keyboard.type('Second test')
    await run(page,'table')
    const title=await page.locator('#modalTitle').textContent()
    const rows=page.locator('#modalBody [name=rows]')
    await rows.fill('4')
    release()
    await page.locator('#appNotice').getByText('The Word document for “Original Word test” could not be made.').waitFor()
    assert.equal(await page.locator('#modalTitle').textContent(),title)
    assert.equal(await rows.inputValue(),'4')
    await page.locator('#modalCancel').click()
    assert.equal(await page.locator('[data-action=exportWord]').first().isEnabled(),true)
    await page.close()
  },
  'failed title and restore writes retry the same change':async()=>{
    const page=await start(file('Quota test',[line(text('Heading'))],[question('Beta')]))
    const body=page.locator('#modalBody'),apply=page.locator('#modalApply')
    const fail=()=>page.evaluate(()=>{
      const set=Storage.prototype.setItem
      window.mend=()=>{Storage.prototype.setItem=set}
      Storage.prototype.setItem=function (key,value) {
        if (key==='qedraft.library.v1') throw new DOMException('Full','QuotaExceededError')
        return set.call(this,key,value)
      }
    })
    await setup(page,'title')
    await page.getByRole('button',{name:'Save this title…',exact:true}).click()
    await body.locator('[name=title]').fill('My saved title')
    await fail()
    await apply.click()
    await body.getByText('Changes unsaved.').waitFor()
    assert.doesNotMatch(await page.locator('#appNotice').textContent(),/Saved as/)
    await page.evaluate(()=>window.mend())
    await apply.click()
    await page.locator('#modalBackdrop').waitFor({state:'hidden'})
    assert.deepEqual((await stored(page)).headings.map(item=>item.title),['My saved title'])
    await run(page,'delete')
    await apply.click()
    await page.locator('#modalBackdrop').waitFor({state:'hidden'})
    await run(page,'deleted')
    const restore=body.getByRole('button',{name:'Restore Quota test'})
    await fail()
    await restore.click()
    await body.getByText('Changes unsaved.').waitFor()
    assert.equal(await body.getByRole('button',{name:'Open Quota test'}).count(),0)
    await page.evaluate(()=>window.mend())
    await restore.click()
    await body.getByRole('button',{name:'Open Quota test'}).click()
    await page.locator('#modalBackdrop').waitFor({state:'hidden'})
    await page.reload()
    await editor(page).waitFor()
    const library=await page.evaluate(()=>JSON.parse(localStorage.getItem('qedraft.library.v1')))
    assert.equal(library.documents.filter(item=>item.title==='Quota test').length,1)
    assert.equal(library.titleTemplates.filter(item=>item.title==='My saved title').length,1)
    assert.deepEqual(library.deleted,[])
    await page.close()
  },
  'Help goes to the control and changes nothing':async()=>{
    const page=await start(file('Help',[],[question('Beta'),question('Gamma')]))
    const open=()=>page.evaluate(()=>document.querySelector('#guideButton').click())
    const before=(await stored(page)).updated
    for (const [heading,target] of [['How do I write a fraction?','Fraction'],['How do I add a part?','subquestionQuick'],['How do I add answer lines?','Answer space: None'],['How do I give a question more room?','spaceHandle'],
      ['How do I type a symbol such as θ or °?','moreMath'],['How do I add a line to write on, or empty axes?','insertMenuToggle'],
      ['How do I move a question?','Beta'],['Why does the total change by itself?','linked']]) {
      await open()
      await page.locator('#modalBody').getByRole('button',{name:heading}).click()
      await page.waitForFunction(()=>!document.querySelector('dialog[open]'))
      await page.waitForTimeout(50)
      assert.equal(await focused(page),target,heading)
    }
    assert.equal((await stored(page)).updated,before)
    await open()
    const keys=await page.locator('.guide-shortcuts').textContent()
    for (const label of ['Go to Marks','Add a question','Move a focused question up','Find and replace','Review and print']) assert(keys.includes(label),label)
    await page.close()
  },
}
try {
  const wanted=Object.entries(checks).filter(([name])=>name.includes(process.env.QEDRAFT_CHECK||''))
  const failures=[]
  const queue=[...wanted]
  // Four pages at once keep a busy computer from slowing the waits.
  await Promise.all(Array.from({length:4},async()=>{
    for (let next=queue.shift();next;next=queue.shift()) {
      try {await next[1]()}
      catch (error) {failures.push(`${next[0]}: ${error.stack}`)}
    }
  }))
  assert.deepEqual(failures,[],failures.join('\n\n'))
  assert.deepEqual(problems,[])
  console.log(wanted.length+' keyboard, feedback and cover checks passed.')
} finally {
  await browser.close()
}
