import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {chromium} from 'playwright-core'

// Checks the screens a teacher uses against the WCAG 2.2 A and AA rules that can be tested automatically.
const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const axe=readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8')
// A button showing a maths symbol, such as xⁿ, is named in words. WCAG does not ask for the symbol in its name.
const isSymbol=(rule,node)=>rule==='label-content-name-mismatch' && node.startsWith('button[data-math=')
export const click=(page,selector)=>page.evaluate(selector=>document.querySelector(selector).click(),selector)
const sizes=[['computer light',{viewport:{width:1366,height:860},colorScheme:'light'}],
  ['computer dark',{viewport:{width:1366,height:860},colorScheme:'dark'}],
  ['phone',{viewport:{width:375,height:740},colorScheme:'light',hasTouch:true}]]
// Opens each screen on a computer in both themes and on a phone, and fails on any WCAG A or AA problem.
export async function checkScreens(screens) {
  const found=[]
  const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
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
}
