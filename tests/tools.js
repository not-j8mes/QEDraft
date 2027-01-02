// What every browser suite needs: a window with the app, steps with a name, and tests to open in it.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {clean,writeFile} from '../src/model/file.js'

export {assert}
export const url=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
/** Command on a Mac and Ctrl elsewhere. */
export const mod=process.platform==='darwin' ? 'Meta' : 'Control'

/** Runs a suite. Every step is tried, so one run shows everything that is wrong.
 * @param {(tools:any)=>Promise<void>} suite @param {any} [options] */
export async function run(suite,{width=1440,height=900,...context}={}) {
  const own=process.env.QEDRAFT_CHROME_PATH
  const browser=await chromium.launch(own ? {executablePath:own} : {channel:'chrome'}),failed=[]
  const home=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',...context})
  const errors=[]
  async function openWindow() {
    const page=await home.newPage()
    page.setDefaultTimeout(2500)
    page.on('pageerror',error=>errors.push(error.stack||error.message))
    page.on('console',message=>{if (message.type()==='error') errors.push(message.text()+' '+message.location().url)})
    await page.goto(url)
    await page.waitForSelector('html[data-ready]')
    return page
  }
  const page=await openWindow()
  const step=async(name,work)=>{
    try {await work()}
    catch (error) {
      failed.push(name)
      console.log(`- ${name}\n${String(error.stack||error).split('\n').slice(0,14).join('\n')}`)
      if (process.env.QEDRAFT_SHOTS) await page.screenshot({path:`${process.env.QEDRAFT_SHOTS}/${name.replace(/\W+/g,'-')}.png`})
      // What one step left open does not get in the way of the next.
      await page.keyboard.press('Escape').catch(()=>{})
      await page.keyboard.press('Escape').catch(()=>{})
    }
  }
  const settle=(target=page)=>target.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done)))))
  /** Opens a test made with the builders below. */
  const open=async(content,{title='A test',...rest}={},target=page)=>{
    const file=writeFile(clean({title,doc:{type:'doc',content},...rest}))
    await target.evaluate(text=>/** @type {any} */(globalThis).qedraft.openFile(new File([text],'test.qedraft')),file)
    await settle(target)
  }
  const tools={page,step,settle,open,openWindow,home,errors,
    /** Runs something with the app in the window. */
    app:(work,value)=>page.evaluate(([code,given])=>(0,eval)('('+code+')')(/** @type {any} */(globalThis).qedraft,given),[String(work),value]),
    /** What each question says, with its number and marks. */
    questions:()=>page.evaluate(()=>{
      const {qedraft}=/** @type {any} */(globalThis)
      const words=new Map()
      qedraft.editor.state.doc.descendants(node=>{
        if (node.type.name!=='question') return true
        const own=[]
        node.forEach(child=>{if (child.type.name!=='parts') child.descendants(item=>{if (item.isText) own.push(item.text);if (item.attrs.latex) own.push(item.attrs.latex)})})
        words.set(node.attrs.id,own.join(''))
        return true
      })
      return [...qedraft.facts.questions.values()].map(facts=>`${'  '.repeat(facts.level-1)}${facts.label} ${words.get(facts.id)}${facts.assigned?` [${facts.marks}]`:''}`)
    }),
    /** Clicks at the end of the words of a line. */
    clickAt:async words=>{
      await page.locator('#paper p, #paper h1, #paper .section').filter({hasText:words}).first().scrollIntoViewIfNeeded()
      const box=await page.evaluate(text=>{
        const walk=document.createTreeWalker(document.querySelector('#paper'),NodeFilter.SHOW_TEXT)
        for (let node=walk.nextNode();node;node=walk.nextNode()) {
          const at=node.textContent.indexOf(text)
          if (at<0) continue
          const range=document.createRange()
          range.setStart(node,at)
          range.setEnd(node,at+text.length)
          const {right,top,height}=range.getClientRects()[0]
          return {x:right-.15,y:top+height/2}
        }
        throw new Error('Not on the page: '+text)
      },words)
      await page.mouse.click(box.x,box.y)
      await page.mouse.move(box.x+4,box.y+2)
      await settle()
    },
    press:async(...keys)=>{for (const key of keys) await page.keyboard.press(key);await settle()},
    type:async text=>{await page.keyboard.type(text);await settle()},
    drag:async(from,to,{steps=8,drop=true}={})=>{
      await page.mouse.move(from.x,from.y)
      await page.mouse.down()
      await page.mouse.move(from.x+(to.x-from.x)*.2,from.y+(to.y-from.y)*.2+6,{steps:2})
      await page.mouse.move(to.x,to.y,{steps})
      await settle()
      if (drop) {await page.mouse.up();await settle()}
    },
    button:(name,inside='body')=>page.locator(inside).getByRole('button',{name,exact:true}),
    menu:name=>page.locator('.menu .menu-item').filter({has:page.locator('.menu-label',{hasText:typeof name==='string' ? new RegExp('^'+name+'$') : name})}).first(),
  }
  try {await suite(tools)}
  catch (error) {failed.push('the suite itself');console.log(error.stack)}
  if (errors.length) {failed.push('no errors in the window');console.log('Errors in the window:\n'+errors.join('\n'))}
  await browser.close()
  process.exit(failed.length ? 1 : 0)
}

// Builders for tests -----------------------------------------------------------
export const text=(words,...marks)=>({type:'text',text:words,...(marks.length?{marks}:{})})
export const math=latex=>({type:'math',attrs:{latex}})
export const p=(...content)=>({type:'paragraph',content:content.map(item=>typeof item==='string'?text(item):item)})
export const q=(marks,...content)=>{
  const attrs=typeof marks==='object' && marks!==null ? marks : {marks}
  return {type:'question',attrs,content:content.map(item=>typeof item==='string'?p(item):item)}
}
export const parts=(columns,...content)=>({type:'parts',attrs:{columns},content})
export const space=(kind,height)=>({type:'answerSpace',attrs:{kind,height}})
export const title=words=>({type:'heading',attrs:{level:1,textAlign:'center'},content:[text(words)]})
export const pageBreak={type:'pageBreak'}
export const graph=(attrs={})=>({type:'diagram',attrs:{kind:'Coordinate plane',width:300,height:220,xmin:-5,xmax:5,ymin:-5,ymax:5,step:1,xLabel:'x',yLabel:'y',...attrs}})
export const table=(rows,columns,words=(row,column)=>`r${row}c${column}`)=>({type:'table',content:Array.from({length:rows},(_,row)=>({type:'tableRow',
  content:Array.from({length:columns},(_,column)=>({type:row?'tableCell':'tableHeader',content:[p(words(row,column))]}))}))})
/** Words that can be told apart, to see that each is on paper once. */
export const words=(count,start=1)=>Array.from({length:count},(_,index)=>'w'+(start+index)).join(' ')
