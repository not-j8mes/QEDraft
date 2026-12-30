// Teachers can write private answers that travel with their question and never reach the student test.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const mod=process.platform==='darwin'?'Meta':'Control'
const problems=[]
const doc=(...content)=>({type:'doc',content:content.length?content:[{type:'paragraph'}]})
const line=text=>({type:'paragraph',content:[{type:'text',text}]})
const question=(text,marks,...children)=>({content:doc(line(text)),children,marks,answer:doc(),scheme:doc(line('SCHEME42'))})
const test=()=>({format:'qedraft',version:1,title:'Answers',page:{},doc:doc(),assessment:{preface:[],numbering:'%1.',sections:[
  {title:'Part A',questions:[question('ALPHA',null,question('ALPHA ONE',2),question('ALPHA TWO',3)),question('BRAVO',1)]},
  {title:'Part B',restartNumbering:true,questions:[question('CHARLIE',4)]},
]}})
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const stored=page=>saved(page).then(()=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return library.documents.find(item=>item.id===library.active).assessment
}))
const find=(assessment,text)=>{
  const all=assessment.sections.flatMap(section=>section.questions.flatMap(item=>[item,...item.children]))
  return all.filter(item=>JSON.stringify(item.content).includes(`"${text}"`))
}
const open=async(page,file)=>{
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles({name:'answers.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))})
  await page.waitForFunction(title=>document.querySelector('#docName').value===title,file.title)
  await saved(page)
}
const start=async(file=test(),options)=>{
  const page=await browser.newPage({viewport:{width:1480,height:950},acceptDownloads:true,...options})
  page.setDefaultTimeout(10_000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  await open(page,file)
  return page
}
const choose=(page,text)=>page.locator('.outline-row').filter({has:page.getByRole('button',{name:text,exact:true})}).last().locator('.outline-select').click()
const act=async(page,name)=>{
  await page.locator('#questionActions').click()
  await page.getByRole('menuitem',{name,exact:true}).click()
}
const answer=page=>page.locator('#answerEditor .ProseMirror')
const reveal=async page=>{
  await page.locator('#answerToggle').click()
  await page.waitForFunction(()=>document.activeElement?.closest('#answerEditor'))
  await page.waitForTimeout(80)
}
const fraction=async page=>{
  await page.locator('#startEquation').click()
  await page.locator('#answerEditor math-field').waitFor()
  await page.waitForFunction(()=>document.activeElement?.tagName==='MATH-FIELD')
  await page.keyboard.type('1/2')
  await page.waitForFunction(()=>/frac/.test(document.querySelector('math-field').value))
  await page.locator('#equationDone').click()
  await page.locator('#answerEditor .equation-inline').waitFor()
}
const key=async page=>{
  await page.locator('#exportBtn').click()
  await page.getByRole('button',{name:'Teacher answer key…'}).click()
  await page.locator('.answer-list').waitFor()
}
const rows=page=>page.locator('.answer-rows > li').evaluateAll(items=>items.map(item=>[item.querySelector('strong').textContent,item.dataset.state]))
const everywhere=page=>page.evaluate(()=>['#printEditor','#printRoot','#sheets','#outlineItems','#reviewSummary'].map(id=>document.querySelector(id)?.textContent||'').join(' '))

const checks={
  'a key says when it is incomplete, and can be tried again':async()=>{
    const page=await start()
    await page.evaluate(()=>{
      window.keyPrints=[]
      window.print=()=>window.keyPrints.push('student')
      document.addEventListener('load',event=>{
        const frame=event.target
        if (!(frame instanceof HTMLIFrameElement)) return
        if (window.breakKey) frame.contentDocument.importNode=()=>{throw new Error('broken')}
        frame.contentWindow.print=()=>{window.keyPrints.push(frame.contentDocument.body.textContent);frame.contentWindow.dispatchEvent(new Event('afterprint'))}
      },true)
    })
    // With nothing to print there is no print button, only the first answer to write.
    await key(page)
    assert.equal(await page.getByRole('button',{name:/incomplete key|teacher key/}).count(),0)
    await page.locator('.answer-print').getByText('Once there is an answer, you can print the key here.').waitFor()
    assert.equal(await page.locator('iframe').count(),0)
    await page.getByRole('button',{name:'Add first answer',exact:true}).click()
    await page.waitForFunction(()=>document.activeElement?.closest('#answerEditor'))
    await page.keyboard.type('PRIVATE42')
    await saved(page)
    await key(page)
    await page.locator('.answer-print').getByText('3 of 4 answers are missing.').waitFor()
    assert.equal(await page.getByRole('button',{name:'Print teacher key'}).count(),0)
    // The filter changes what is on screen, not what prints.
    await page.getByLabel('Only questions without an answer').check()
    const print=page.getByRole('button',{name:'Print incomplete key',exact:true})
    await print.click()
    await page.waitForFunction(()=>window.keyPrints.length===1)
    const [text]=await page.evaluate(()=>window.keyPrints)
    assert.match(text,/PRIVATE42/)
    assert.equal(text.match(/Answer missing/g).length,3)
    // A page that cannot be made ready says so, prints nothing, and leaves the list to read.
    await page.locator('#modalApply').click()
    await page.evaluate(()=>{window.breakKey=true})
    await key(page)
    await page.locator('.answer-print').getByText('could not be prepared').waitFor()
    assert.equal(await print.isDisabled(),true)
    assert.match(await page.locator('.answer-rows').textContent(),/PRIVATE42/)
    await page.evaluate(()=>{window.breakKey=false})
    await page.getByRole('button',{name:'Try again'}).click()
    await page.waitForFunction(()=>!document.querySelector('.answer-print button').disabled)
    assert.equal(await page.locator('iframe').count(),1)
    assert.equal(await page.evaluate(()=>window.keyPrints.length),1)
    await page.locator('#modalApply').click()
    await page.waitForFunction(()=>!document.querySelector('iframe'))
    await page.close()
  },
  'an answer stays private, follows its question and survives a backup':async()=>{
    const page=await start()
    const before=await stored(page)
    await choose(page,'ALPHA ONE')
    assert.equal(await answer(page).count(),0,'closed to begin with')
    await reveal(page)
    await page.locator('#answerNote').getByText('Only for you. It never prints with the test and is not in the Word document. A QEDraft file does have it.').waitFor()
    assert.deepEqual(await stored(page),before,'opening changes nothing')
    assert.equal(await page.locator('#answerContext').textContent(),'Part A, Question 1 part a')
    await page.keyboard.type('PRIVATE42 ')
    await fraction(page)
    const [one]=find(await stored(page),'ALPHA ONE')
    assert.match(JSON.stringify(one.answer),/PRIVATE42.*equationInline.*frac/)
    assert.equal(JSON.stringify(one.content).includes('PRIVATE42'),false)
    assert.doesNotMatch(await everywhere(page),/PRIVATE42|SCHEME42/)
    // A copy has its own answer.
    await act(page,'Make a copy')
    assert.equal(await page.locator('#answerBody').isVisible(),false)
    await reveal(page)
    await page.keyboard.type('COPY')
    await saved(page)
    const copies=find(await stored(page),'ALPHA ONE')
    assert.deepEqual(copies.map(item=>/PRIVATE42.*COPY/.test(JSON.stringify(item.answer))),[false,true])
    assert.notEqual(copies[0].id,copies[1].id)
    await act(page,'Move…')
    await page.locator('#modalBody [name=place]').selectOption({label:'Under Part B, Question 1'})
    await page.locator('#modalApply').click()
    await act(page,'Save to question bank…')
    await page.locator('#modalApply').click()
    await act(page,'Delete question…')
    await page.locator('#modalApply').click()
    assert.equal(find(await stored(page),'ALPHA ONE').length,1)
    await page.locator('[data-cmd=undo]').click()
    assert.equal(find(await stored(page),'ALPHA ONE').length,2)
    await choose(page,'CHARLIE')
    await page.locator('#openBank').click()
    await page.locator('#modalApply').click()
    const three=find(await stored(page),'ALPHA ONE')
    assert.equal(new Set(three.map(item=>item.id)).size,3)
    assert.equal(three.filter(item=>/PRIVATE42.*COPY/.test(JSON.stringify(item.answer))).length,2)
    // The list names each place once and keeps the marking scheme out.
    await key(page)
    const listed=await rows(page)
    assert.equal(new Set(listed.map(([name])=>name)).size,listed.length)
    assert.deepEqual(listed,[['Part A, Question 1 part a','answered'],['Part A, Question 1 part b','missing'],['Part A, Question 2','missing'],
      ['Part B, Question 1 part a','answered'],['Part B, Question 2','answered']])
    await page.locator('.answer-count').getByText('3 of 5 answered').waitFor()
    assert.equal(await page.locator('.answer-text .equation-inline').count(),3)
    assert.doesNotMatch(await page.locator('.answer-list').textContent(),/SCHEME42/)
    await page.getByLabel('Only questions without an answer').check()
    assert.equal(await page.locator('.answer-rows > li:visible').count(),2)
    await page.getByRole('button',{name:'Add answer for Part A, Question 1 part b'}).click()
    await page.waitForFunction(()=>document.activeElement?.closest('#answerEditor'))
    assert.equal(await page.locator('#selectedQuestion').textContent(),'Question 1, part b')
    // Everything a student could receive, and the backup that should hold both private fields.
    await page.locator('#exportBtn').click()
    await page.getByText('It has your private answers in it.').first().waitFor()
    let download=page.waitForEvent('download')
    await page.locator('.menu-wrap.open').getByRole('button',{name:'QEDraft file',exact:true}).click()
    const backup=JSON.parse(readFileSync(await (await download).path(),'utf8'))
    assert.match(JSON.stringify(backup.assessment),/PRIVATE42/)
    assert.match(JSON.stringify(backup.assessment),/SCHEME42/)
    assert.doesNotMatch(JSON.stringify(backup.doc),/PRIVATE42|SCHEME42/)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await answer(page).count(),0,'review closes the answer')
    assert.doesNotMatch(await everywhere(page),/PRIVATE42|SCHEME42/)
    download=page.waitForEvent('download')
    await page.locator('#exportBtn').click()
    await page.locator('.menu-wrap.open').getByRole('button',{name:'Word document'}).click()
    const word=execFileSync('unzip',['-p',await (await download).path()],{encoding:'utf8',maxBuffer:50_000_000})
    assert.match(word,/ALPHA ONE/)
    assert.doesNotMatch(word,/PRIVATE42|SCHEME42/)
    await page.locator('#backToWriting').click()
    await page.keyboard.press(mod+'+f')
    await page.locator('#modalBody [name=find]').fill('PRIVATE42')
    await page.getByText('No matches in this test.').waitFor()
    await page.locator('#modalClose').click()
    await open(page,{...backup,title:'Again'})
    assert.equal((JSON.stringify(await stored(page)).match(/PRIVATE42/g)||[]).length,3)
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await page.locator('#answerBody').isVisible(),false,'never reopened')
    await page.close()
  },
  'undo returns to the answer it came from, and says so when it is closed':async()=>{
    const page=await start()
    await choose(page,'BRAVO')
    await reveal(page)
    await page.keyboard.type('first')
    await page.waitForTimeout(900)
    await page.keyboard.press('Home')
    await page.waitForTimeout(100)
    await page.keyboard.type('X')
    const text=()=>answer(page).textContent()
    assert.equal(await text(),'Xfirst')
    await page.keyboard.press(mod+'+z')
    assert.equal(await text(),'first')
    await page.waitForFunction(()=>document.activeElement?.closest('#answerEditor'))
    await page.keyboard.type('Y')
    assert.equal(await text(),'Yfirst','the cursor went back too')
    await page.keyboard.press(mod+'+z')
    await page.locator('#editor .ProseMirror').click()
    await page.keyboard.press('End')
    await page.keyboard.type(' prompt')
    assert.equal(await page.locator('#editor .ProseMirror').textContent(),'BRAVO prompt')
    assert.equal(await text(),'first')
    await page.keyboard.press(mod+'+z')
    assert.equal(await page.locator('#editor .ProseMirror').textContent(),'BRAVO')
    await page.locator('#answerToggle').click()
    assert.equal(await answer(page).count(),0)
    await page.locator('#editor .ProseMirror').click()
    await page.keyboard.press(mod+'+z')
    await page.locator('#appNotice').getByText('Teacher answer updated').waitFor()
    assert.equal(await page.locator('#answerBody').isVisible(),false)
    assert.equal(find(await stored(page),'BRAVO')[0].answer.content[0].content,undefined)
    await page.close()
  },
  'only text and equations can be written, and nothing from the prompt acts on the answer':async()=>{
    const page=await start()
    await choose(page,'BRAVO')
    await reveal(page)
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Backspace')
    assert.equal(find(await stored(page),'BRAVO').length,1)
    for (const action of ['image','table']) assert(await page.locator(`.content-commands > [data-action=${action}]`).isDisabled(),action)
    assert(await page.locator('#insertMenuToggle').isDisabled())
    await page.keyboard.type('- item')
    await page.keyboard.press(mod+'+Shift+8')
    await page.keyboard.press('Enter')
    await page.keyboard.press(mod+'+b')
    await page.keyboard.type('bold')
    await answer(page).evaluate(node=>{
      const data=new DataTransfer()
      data.setData('text/html','<table><tr><td>cell</td></tr></table><ol><li>one</li><li>two</li></ol><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">')
      data.setData('text/plain','1. one\n2. two')
      node.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    })
    await page.locator('#appNotice').getByText('Only text and equations can be pasted').waitFor()
    assert.equal(await page.locator('dialog[open]').count(),0)
    const assessment=await stored(page)
    const kinds=new Set(JSON.stringify(find(assessment,'BRAVO')[0].answer).match(/"type":"\w+"/g))
    assert.deepEqual([...kinds].sort(),['"type":"bold"','"type":"doc"','"type":"paragraph"','"type":"text"'])
    assert.match(await answer(page).innerText(),/- item[^]*bold[^]*cell[^]*one[^]*two/)
    assert.equal(await page.locator('#questionStatus').textContent(),'3 questions')
    // An unfinished equation keeps the answer open, and going back to the prompt gives its tools back.
    await page.locator('#editor .ProseMirror').click()
    assert.equal(await page.locator('.content-commands > [data-action=image]').isDisabled(),false)
    await answer(page).click()
    await page.locator('#startEquation').click()
    await page.locator('#answerEditor math-field').waitFor()
    await page.waitForFunction(()=>document.activeElement?.tagName==='MATH-FIELD')
    await page.keyboard.type('x/')
    await page.locator('#answerToggle').click()
    await page.locator('#equationProblem').getByText(/box/).waitFor()
    assert.equal(await answer(page).count(),1)
    assert.doesNotMatch(await everywhere(page),/cell|frac/)
    await page.locator('#equationCancel').click()
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'answerToggle')
    await page.close()
  },
  'an answer from a file with other content is shown and kept as it is':async()=>{
    const file=test()
    const rich=doc(line('Table answer'),{type:'bulletList',content:[{type:'listItem',content:[line('LISTED')]}]},{type:'image',attrs:{src:'http://127.0.0.1:9/private.png'}})
    file.assessment.sections[0].questions[1].answer=rich
    const page=await start(file)
    const requests=[]
    page.on('request',request=>{if (request.url().includes('private.png')) requests.push(request.url())})
    const before=find(await stored(page),'BRAVO')[0].answer
    await choose(page,'BRAVO')
    await page.locator('#answerToggle').click()
    await page.locator('#answerEditor').getByText('LISTED').waitFor()
    await page.getByText('can only be viewed here').waitFor()
    assert.equal(await answer(page).getAttribute('contenteditable'),'false')
    await page.locator('#questionMarks').fill('2')
    assert.deepEqual(find(await stored(page),'BRAVO')[0].answer,before)
    assert.deepEqual(requests,[],'a hidden picture is never fetched')
    await page.close()
  },
  'the list offers a first answer, and works on a phone':async()=>{
    const page=await start(test(),{viewport:{width:375,height:800},hasTouch:true})
    await key(page)
    await page.locator('.answer-count').getByText('0 of 4 answered').waitFor()
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.getByRole('button',{name:'Add first answer'}).click()
    await page.waitForFunction(()=>document.activeElement?.closest('#answerEditor'))
    assert(await answer(page).evaluate(node=>{const box=node.getBoundingClientRect();return box.top>=0 && box.top<innerHeight}))
    assert((await page.locator('#answerToggle').boundingBox()).height>=44)
    await page.close()
  },
}
const wanted=process.env.QEDRAFT_CHECK
const results=await Promise.allSettled(Object.entries(checks).filter(([name])=>!wanted||name.includes(wanted)).map(async([name,run])=>{
  try {await run()} catch (error) {throw new Error(`${name}\n${error.stack}`,{cause:error})}
}))
await browser.close()
const failures=results.filter(result=>result.status==='rejected').map(result=>result.reason.message)
assert.equal(failures.length,0,failures.join('\n\n'))
assert.deepEqual(problems,[])
console.log('Private answers, their order, undo, limits, saved content and the answer list passed.')
