import {checkScreens,click} from './accessible-screens.js'

// Errors, private answers, Help and the screens that ask before replacing something. Split from accessibility to stay within the time limit.
const screens={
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
}
await checkScreens(screens)
