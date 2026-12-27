import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {chromium} from 'playwright-core'

// Checks the screens a teacher uses against the WCAG 2.2 A and AA rules that can be tested automatically.
const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const axe=readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8')
const found=[]
// A button showing a maths symbol, such as xⁿ, is named in words. WCAG does not ask for the symbol in its name.
const isSymbol=(rule,node)=>rule==='label-content-name-mismatch' && node.startsWith('button[data-math=')
const click=(page,selector)=>page.evaluate(selector=>document.querySelector(selector).click(),selector)
const screens={
  writing:async()=>{},
  'math symbols':async page=>{await click(page,'[data-action=equation]');await page.locator('math-field').first().waitFor()},
  'my tests':async page=>{await click(page,'[data-action=open]');await page.locator('#modalBackdrop[open]').waitFor()},
  graph:async page=>{await click(page,'[data-action=graph]');await page.locator('#modalBackdrop[open]').waitFor()},
  'page layout':async page=>{await click(page,'#assessmentSettings');await click(page,'[data-assessment-editor=layout]');await page.locator('#setupPanel input').first().waitFor()},
  'test title':async page=>{await click(page,'#assessmentSettings');await click(page,'[data-assessment-editor=title]');await page.locator('#setupPanel input').first().waitFor()},
  'marks error':async page=>{await page.locator('#questionMarks').fill('10000');await page.locator('#questionMarks').blur();await page.locator('.mark-problem').waitFor()},
  'teacher answer':async page=>{await click(page,'#answerToggle');await page.locator('#answerEditor .ProseMirror').waitFor()},
  'formatting tools':async page=>{await click(page,'#formatToggle');await page.locator('#fontFamily').waitFor()},
  help:async page=>{await click(page,'#guideButton');await page.locator('.guide-shortcuts').waitFor()},
  'saved heading':async page=>{
    await click(page,'#assessmentSettings');await click(page,'[data-assessment-editor=templates]')
    await page.getByRole('button',{name:'Save this title as a template…'}).click()
    await click(page,'#modalApply')
    await page.getByRole('button',{name:'Use a heading…'}).click()
    await page.locator('.cover-change').waitFor()
  },
  'formatted instructions':async page=>{
    const doc={type:'doc',content:[{type:'paragraph'}]}
    const preface=[{type:'paragraph',attrs:{qePart:'instructions'},content:[{type:'text',text:'Show '},{type:'text',text:'all',marks:[{type:'bold'}]}]}]
    await click(page,'[data-action=import]')
    await page.locator('#fileInput').setInputFiles({name:'rich.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'qedraft',version:1,title:'Rich',page:{},doc,
      assessment:{preface,sections:[{title:'',questions:[{content:doc,answer:doc,scheme:doc,children:[]}]}]}}))})
    await page.waitForFunction(()=>document.querySelector('#docName').value==='Rich')
    await click(page,'#assessmentSettings');await click(page,'[data-assessment-editor=instructions]')
    await page.locator('[name=assessmentInstructions]').fill('Show some')
    await page.locator('.instructions-choice').waitFor()
  },
  'no questions':async page=>{
    await click(page,'[data-action=new]')
    await click(page,'#questionActions');await page.getByRole('menuitem',{name:/^Delete/}).click();await click(page,'#modalApply')
    await page.locator('#addFirst').waitFor()
  },
  review:async page=>{await click(page,'#printBtn');await page.locator('#reviewPrint:not([disabled])').waitFor()},
  'print with items to check':async page=>{
    await click(page,'#addQuestion')
    await click(page,'#printBtn');await page.locator('#reviewPrint:not([disabled])').waitFor()
    await click(page,'#reviewPrint');await page.locator('#modalBackdrop[open]').waitFor()
  },
  'teacher key':async page=>{await click(page,'[data-action=answerKey]');await page.locator('.answer-print').waitFor()},
  'hidden pictures':async page=>{
    const image={type:'image',attrs:{src:'http://127.0.0.1:9/picture.png',alt:'Tree'}}
    const doc={type:'doc',content:[{type:'question',attrs:{level:1},content:[{type:'paragraph',content:[{type:'text',text:'Height?'}]},image]}]}
    await click(page,'[data-action=import]')
    await page.locator('#fileInput').setInputFiles({name:'sent.qedraft',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({format:'qedraft',version:1,title:'Sent',page:{},doc}))})
    await page.locator('#pictureWarning').waitFor()
  },
}
const sizes=[['computer light',{viewport:{width:1366,height:860},colorScheme:'light'}],
  ['computer dark',{viewport:{width:1366,height:860},colorScheme:'dark'}],
  ['phone',{viewport:{width:375,height:740},colorScheme:'light',hasTouch:true}]]
const queue=sizes.flatMap(([size,options])=>Object.keys(screens).map(name=>({size,options,name})))
try {
  await Promise.all(Array.from({length:3},async()=>{
    while (queue.length) {
      const {size,options,name}=queue.shift()
      const context=await browser.newContext({...options,reducedMotion:'reduce'})
      const page=await context.newPage()
      await page.goto(origin)
      await page.locator('#editor .ProseMirror').waitFor()
      await click(page,'[data-action=sample]')
      await page.waitForFunction(()=>document.querySelectorAll('[data-question]').length>1)
      await screens[name](page)
      await page.evaluate(()=>Promise.all(document.getAnimations().filter(item=>item.effect.getTiming().iterations!==Infinity).map(item=>item.finished.catch(()=>{}))))
      await page.evaluate(axe)
      const violations=await page.evaluate(()=>globalThis.axe.run(document,{
        runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'],resultTypes:['violations'],
      }).then(({violations})=>violations.map(({id,nodes})=>({id,nodes:nodes.map(node=>node.target.join(' ')+' '+node.html.slice(0,160))}))))
      for (const {id,nodes} of violations.map(({id,nodes})=>({id,nodes:nodes.filter(node=>!isSymbol(id,node))})).filter(({nodes})=>nodes.length)) found.push(`${size}, ${name}: ${id}\n    ${nodes.slice(0,4).join('\n    ')}`)
      await context.close()
    }
  }))
  assert.equal(found.length,0,'Accessibility problems:\n'+found.join('\n'))
  console.log(`${sizes.length*Object.keys(screens).length} screens had no accessibility problems.`)
} finally {
  await browser.close()
}
