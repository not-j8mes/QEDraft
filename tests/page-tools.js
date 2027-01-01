// What the suites for the tools on the printed page share: opening a test, pressing and dragging, and reading what was saved.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
export const mod=process.platform==='darwin'?'Meta':'Control'
/** On a Mac the End key scrolls. */
export const lineEnd=process.platform==='darwin'?'Meta+ArrowRight':'End'
export const phone={viewport:{width:390,height:800},hasTouch:true,isMobile:true}

const doc=(...content)=>({type:'doc',content:content.length?content:[{type:'paragraph'}]})
export const line=(...content)=>({type:'paragraph',content:content.map(item=>typeof item==='string'?{type:'text',text:item}:item)})
/** A question. Plain words become a paragraph. */
export const question=(content,{children=[],marks=2,...rest}={})=>({content:doc(...[content].flat().map(item=>typeof item==='string'?line(item):item)),
  children,marks,answer:doc(),scheme:doc(),...rest})
export const lined=height=>({work:'Lined',height})
export const blank=height=>({work:'Blank',height})

export const frames=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
/** The questions as they were saved. */
export async function stored(page) {
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
  return page.evaluate(()=>{
    const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
    return library.documents.find(item=>item.id===library.active).assessment.sections[0].questions
  })
}
/** All of the open test as it was saved. */
export async function storedTest(page) {
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
  return page.evaluate(()=>{
    const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
    return library.documents.find(item=>item.id===library.active)
  })
}
export const words=({content})=>content.content.map(block=>(block.content||[]).map(item=>item.text||'').join('')).join(' ')
/** Opens the app with these questions and shows the printed page. Tools do not fade, so they can be looked at right away. */
/** @param {any} [more] Other parts of the test, such as its title or paper. */
export async function open(questions,options={},{sections=[{title:'',questions}],page:paper={},...more}={}) {
  const page=await browser.newPage({viewport:{width:1480,height:950},reducedMotion:'reduce',...options})
  page.setDefaultTimeout(10_000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror, [data-view=document] #printEditor .ProseMirror').first().waitFor()
  const value={format:'qedraft',version:1,title:'On the page',page:paper,doc:doc(),assessment:{preface:[],numbering:'%1.',...more,sections}}
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles({name:'page.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))})
  await page.waitForFunction(()=>document.querySelector('#docName').value==='On the page')
  await stored(page)
  if (await page.locator('.app-shell').getAttribute('data-view')==='document') {
    await frames(page)
    await frames(page)
  } else await showPage(page)
  return page
}
export async function showPage(page) {
  const tab=page.locator('[data-workspace-panel=preview]')
  if (await tab.isVisible()) await tab.click()
  else if (await page.locator('#previewToggle').getAttribute('aria-expanded')==='false') {
    await page.locator('#previewToggle').click()
    // The toggle keeps the place of its label until the pointer moves, and the page slides in.
    await page.mouse.move(5,5)
    await page.waitForFunction(()=>!document.querySelector('[data-moving]'))
  }
  // The page opens at full size and is fitted in the next frame, so nothing on it can be measured before then.
  await frames(page)
  await frames(page)
}
/** Where something on the printed page is. */
export async function find(page,selector,index=0) {
  const {x,y,width,height}=await page.locator('#printEditor '+selector).nth(index).boundingBox()
  return {x,y,width,height,right:x+width,bottom:y+height,middle:x+width/2}
}
const maths=latex=>({type:'equationInline',attrs:{latex}})
/** The Grade 10 example: two parts side by side with a different height of space, and a question after them. */
export const example=()=>[question('Simplify each expression. State any restrictions.',{marks:null,subquestionLayout:{preset:'two'},children:[
  question([line(maths(String.raw`\frac{2x^2-8}{x-2}`))],{marks:3,...lined(216)}),
  question([line(maths(String.raw`\frac{\sqrt{48}}{\sqrt{3}}+\frac{1}{\frac12+\frac13}`))],{marks:3,work:'Graph paper',height:160})]}),
  question('Consider this parabola.',{marks:null,children:[question('State the vertex.'),question('Sketch it.',{marks:3})]})]
/** Which question or space the tools on the page belong to, and everything of theirs that can be seen. */
export const tools=page=>page.evaluate(()=>{
  const seen=selector=>[...document.querySelectorAll('.page-tools '+selector)].filter(node=>node.checkVisibility({opacityProperty:true,visibilityProperty:true}))
  const box=node=>{const {left,right,top,bottom}=node.getBoundingClientRect();return {left,right,top,bottom}}
  const boxes=selector=>seen(selector).map(box)
  return {cue:boxes('.question-cue'),grip:boxes('.question-grip'),rule:boxes('.space-rule'),handle:boxes('.space-handle'),
    bar:boxes('.space-bar'),frame:boxes('.space-frame'),chosen:boxes('.question-chosen'),size:boxes('.space-size'),object:boxes('.object-handle'),
    space:seen('.space-handle')[0]?.getAttribute('aria-label')||'',question:seen('.question-grip')[0]?.getAttribute('aria-label')||''}
})
export const overlaps=(a,b)=>a.left<b.right-.5 && a.right>b.left+.5 && a.top<b.bottom-.5 && a.bottom>b.top+.5
/** Presses at a place and moves away from it, and leaves the button down. */
export async function hold(page,x,y,{dx=0,dy=0}) {
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+dy,{steps:5})
  await frames(page)
}
export async function drag(page,x,y,by) {
  await hold(page,x,y,by)
  await page.mouse.up()
  await frames(page)
}
export const focused=page=>page.evaluate(()=>document.activeElement.id||document.activeElement.className)
export const choose=async(page,name)=>{
  await page.locator('.numbering-menu').getByText(name,{exact:true}).click()
  await frames(page)
}
/** Runs the checks four at a time. More would slow the waits on a busy computer. */
export async function run(checks) {
  const queue=Object.entries(checks).filter(([name])=>name.includes(process.env.QEDRAFT_CHECK||'')),count=queue.length,failures=[]
  try {
    await Promise.all(Array.from({length:4},async()=>{
      for (let next=queue.shift();next;next=queue.shift()) {
        try {await next[1]()}
        catch (error) {failures.push(`${next[0]}: ${error.stack||error}`)}
      }
    }))
    if (failures.length) throw new Error(`${failures.length} of ${count} failed\n`+failures.join('\n\n'))
    assert.deepEqual(problems,[])
    console.log(`${count} checks passed.`)
  } finally {
    await browser.close()
  }
}
