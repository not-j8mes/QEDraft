import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const localChrome = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(existsSync)
const browser = await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH || localChrome})
const origin = process.env.QEDRAFT_TEST_URL || 'http://127.0.0.1:5173/'
const tokens = /\b[A-Z]{3}\d{3,4}\b/g
const key = (prefix,index) => prefix+String(index+1).padStart(3,'0')
const paragraph = text => ({type:'paragraph',content:[{type:'text',text}]})
const series = (count,prefix) => Array.from({length:count},(_,i)=>paragraph(`${key(prefix,i)} Explain how you would solve the equation.`))
const question = (content,level=1) => ({type:'question',attrs:{level},content})
const columns = (count,content) => ({type:'columns',attrs:{count},content})
const table = count => ({
  type:'table',
  content:Array.from({length:count},(_,index)=>({
    type:'tableRow',
    content:[key('ROW',index),'Value'].map(text=>({type:'tableCell',content:[paragraph(text)]})),
  })),
})
const mergedTable=table(75)
mergedTable.content[17].content[0].attrs={rowspan:2}
mergedTable.content[18].content.shift()
mergedTable.content[18].content[0].content=[paragraph('ROW019')]
const subquestions = (count,prefix) => series(count,prefix).map(item=>question([item],2))
const pageBreak={type:'pageBreak'}
const scenarios=[
  {name:'Long question', content:[...series(32,'PRE'),question(series(100,'QUE'))]},
  {name:'Question with a multi-page paragraph', content:[
    paragraph('PRE001 Introduction'),
    question([paragraph(Array.from({length:1100},(_,i)=>key('QTX',i)).join(' '))]),
  ]},
  {name:'Multi-page table with a merged cell',content:[...series(12,'PRE'),mergedTable],keepTogether:['ROW018','ROW019']},
  {name:'Two columns',content:[...series(11,'PRE'),columns(2,subquestions(84,'COL'))]},
  {name:'Three columns on A4 landscape',page:{paper:'A4',orientation:'Landscape',left:92,right:80},content:[
    ...series(12,'PRE'),columns(3,subquestions(97,'COL')),
  ]},
  {name:'Table inside columns',content:[columns(2,[...subquestions(10,'COL'),table(70),...subquestions(15,'SUB')])]},
  {name:'Consecutive and nested page breaks',content:[
    paragraph('PRE001 First page'),pageBreak,pageBreak,
    columns(2,[...subquestions(5,'COL'),pageBreak,...subquestions(5,'SUB')]),
  ]},
]

try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(origin)
  if (await page.locator('#previewToggle[aria-expanded=false]').isVisible()) await page.locator('#previewToggle').click()
  await page.locator('#printEditor .ProseMirror').waitFor()
  for (const {name,content,page:settings,keepTogether} of scenarios) {
    await page.evaluate(({name,content,settings})=>{
      const documentFile = {
        format:'qedraft',version:1,title:name,page:{numbers:true,...settings},doc:{type:'doc',content},
        assessment:{sections:[{title:'',questions:[]}],preface:content},
      }
      document.querySelector('[data-action="import"]').click()
      const input=document.querySelector('#fileInput')
      const files=new DataTransfer()
      files.items.add(new File([JSON.stringify(documentFile)],'pagination.qedraft'))
      input.files=files.files
      input.dispatchEvent(new Event('change'))
    },{name,content,settings})
    await page.waitForFunction(name=>document.querySelector('#docName').value===name,name)
    await page.evaluate(landscape=>{
      window.print=()=>{}
      const zoom=document.querySelector('#zoomSlider')
      zoom.value=landscape?'75':'100'
      zoom.dispatchEvent(new Event('input'))
    },settings?.orientation==='Landscape')
    await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
    const layout=await page.evaluate(pattern=>{
      const regex=new RegExp(pattern,'g')
      const sheets=[...document.querySelectorAll('#sheets .sheet')]
      const root=document.querySelector('#printEditor .ProseMirror')
      const style=getComputedStyle(document.documentElement)
      const zoom=Number(style.getPropertyValue('--zoom'))
      const top=parseFloat(style.getPropertyValue('--mt'))*zoom
      const bottom=parseFloat(style.getPropertyValue('--mb'))*zoom
      const paperHeight=parseFloat(style.getPropertyValue('--ph'))
      const bounds=sheets.map(sheet=>sheet.getBoundingClientRect())
      const editorPages=sheets.map(()=>[])
      const overflow=[]
      const walk=(element,visit)=>{
        const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT)
        while(walker.nextNode()) {
          const node=walker.currentNode
          for (const match of node.textContent.matchAll(regex)) visit(node,match)
        }
      }
      const pageAt=rect=>bounds.findIndex(sheet=>
        rect.top>=sheet.top+top-1 && rect.bottom<=sheet.bottom-bottom+1)
      walk(root,(node,match)=>{
        const range=document.createRange()
        range.setStart(node,match.index)
        range.setEnd(node,match.index+match[0].length)
        const index=pageAt(range.getBoundingClientRect())
        if (index===-1) overflow.push(match[0])
        else editorPages[index].push(match[0])
      })
      const printPages=[...document.querySelectorAll('#printRoot .print-page')].map(section=>{
        const pageTokens=[]
        walk(section,(_,match)=>pageTokens.push(match[0]))
        return pageTokens
      })
      const editorLabels=sheets.map(()=>[])
      root.querySelectorAll('.question-label').forEach(label=>{
        const index=pageAt(label.getBoundingClientRect())
        if (index===-1) overflow.push(label.textContent)
        else editorLabels[index].push(label.textContent)
      })
      const printLabels=[...document.querySelectorAll('#printRoot .print-page')].map(section=>
        [...section.querySelectorAll('.question-label')].map(label=>label.textContent))
      return {
        overflow,editorPages,printPages,editorLabels,printLabels,
        fixedHeight:sheets.every(sheet=>Math.abs(parseFloat(sheet.style.height)-paperHeight)<.01),
      }
    },tokens.source)
    assert(layout.editorPages.length>1,name)
    assert.equal(await page.locator('#pageCount').textContent(),'of '+layout.editorPages.length,name)
    assert.equal(await page.locator('#previewPage option').count(),layout.editorPages.length,name)
    assert(layout.fixedHeight,name)
    assert.deepEqual(layout.overflow,[],name)
    assert.deepEqual(layout.editorPages,layout.printPages,name)
    assert.deepEqual(layout.editorLabels,layout.printLabels,name)
    if (keepTogether) assert(layout.editorPages.some(page=>keepTogether.every(token=>page.includes(token))),name)
    const pdf=await page.pdf({preferCSSPageSize:true})
    assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,layout.editorPages.length,name)
    console.log(`${name}: ${layout.editorPages.length} matching pages`)
  }
  // Printed page breaks must not depend on the preview zoom, and on-screen pages must still line up.
  for (const {name,content,page:settings} of scenarios.filter(item=>/table|columns/i.test(item.name))) {
    await page.evaluate(()=>document.querySelector('[data-action=import]').click())
    await page.locator('#fileInput').setInputFiles({name:'zoom.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
      format:'qedraft',version:1,title:name+' zoom',page:{numbers:true,...settings},doc:{type:'doc',content},
      assessment:{sections:[{title:'',questions:[]}],preface:content},
    }))})
    await page.waitForFunction(title=>document.querySelector('#docName').value===title,name+' zoom')
    const printed=[]
    for (const zoom of ['100','71','43']) {
      await page.evaluate(zoom=>{
        const slider=document.querySelector('#zoomSlider')
        slider.value=zoom
        slider.dispatchEvent(new Event('input'))
      },zoom)
      await page.waitForFunction(zoom=>document.documentElement.style.getPropertyValue('--zoom')===String(zoom/100),zoom)
      const {pages,drift}=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
        dispatchEvent(new Event('beforeprint'))
        const style=getComputedStyle(document.documentElement)
        const scale=Number(style.getPropertyValue('--zoom')),margin=parseFloat(style.getPropertyValue('--mt'))
        const sheets=document.querySelectorAll('#sheets .sheet')
        resolve({
          pages:[...document.querySelectorAll('#printRoot .print-page')].map(node=>node.textContent),
          drift:Math.max(...[...document.querySelectorAll('#printEditor .pagination-gap')].map((gap,index)=>
            Math.abs((gap.getBoundingClientRect().bottom-sheets[index+1].getBoundingClientRect().top)/scale-margin))),
        })
      }))))
      assert(drift<1,`${name} drifts ${drift}px at ${zoom}%`)
      printed.push(pages)
    }
    assert.deepEqual(printed[1],printed[0],name+' at 71%')
    assert.deepEqual(printed[2],printed[0],name+' at 43%')
  }
  const prompt=paragraph('Show your solution in the working space.')
  const doc={type:'doc',content:[prompt]}
  const assessment={preface:[],sections:[{title:'',questions:[
    {content:doc,answer:doc,scheme:doc,children:[],work:'Graph paper',height:768,keep:true},
  ]}]}
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles({
    name:'working-space.qedraft',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({format:'qedraft',version:1,title:'Working space capacity',
      page:{top:225,bottom:225,numbers:true},doc,assessment})),
  })
  await page.waitForFunction(()=>document.querySelector('#docName').value==='Working space capacity')
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
  const workFragments=await page.locator('#printRoot .working-space:has(> .working-space)')
    .evaluateAll(nodes=>nodes.map(node=>parseFloat(node.style.height)))
  assert.equal(workFragments.length,2)
  assert.equal(workFragments.reduce((sum,height)=>sum+height,0),768)
  const workPdf=await page.pdf({preferCSSPageSize:true})
  assert.equal((workPdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,2)
  console.log('Oversized graph-paper working space keeps its full height across two pages.')
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
