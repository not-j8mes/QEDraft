import {checkScreens,click} from './accessible-screens.js'

const showPage=async page=>{
  const tab='[data-workspace-panel=preview]'
  await click(page,await page.locator(tab).isVisible()?tab:'#previewToggle')
  await page.locator('#spaceHandle').waitFor()
}
const screens={
  writing:async()=>{},
  'math symbols':async page=>{await click(page,'[data-action=equation]');await page.locator('math-field').first().waitFor()},
  'my tests':async page=>{await click(page,'[data-action=open]');await page.locator('#modalBackdrop[open]').waitFor()},
  graph:async page=>{await click(page,'[data-action=graph]');await page.locator('#modalBackdrop[open]').waitFor()},
  'page layout':async page=>{await click(page,'#assessmentSettings');await click(page,'[data-assessment-editor=layout]');await page.locator('#setupPanel input').first().waitFor()},
  'test title':async page=>{await click(page,'#assessmentSettings');await click(page,'[data-assessment-editor=title]');await page.locator('#setupPanel input').first().waitFor()},
  'answer space on the page':async page=>{await showPage(page);await page.locator('#spaceHandle').focus();await click(page,'#spaceOptions')},
  'marks on the page':async page=>{await showPage(page);await page.locator('#printEditor .mark').first().click();await page.locator('#pageMarks').waitFor()},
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
await checkScreens(screens)
