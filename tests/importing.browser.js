// A Word document and a PDF that become tests of their own, after they have been looked over.
import {readFile} from 'node:fs/promises'
import {Document,ImageRun,Math as Equation,MathFraction,MathRun,MathSuperScript,Packer,Paragraph,TextRun} from 'docx'
import {assert,q,run} from './tools.js'

const dot=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const line=(...words)=>new Paragraph({children:words.map(word=>typeof word==='string' ? new TextRun(word) : word)}),empty=()=>Array.from({length:5},()=>line(''))
const wordFile=()=>Packer.toBuffer(new Document({styles:{default:{document:{run:{font:'Georgia'}}}},sections:[{children:[
  line('Name: ____________'),line('Unit 3 Test'),line('/10 marks'),
  line('1. Simplify each one. (2m, 3m = 5 marks)'),
  line('a) ',new Equation({children:[new MathFraction({numerator:[new MathRun('3x')],denominator:[new MathRun('9')]})]}),' '.repeat(50)+'b) ',new Equation({children:[new MathSuperScript({children:[new MathRun('x')],superScript:[new MathRun('2')]})]})),
  ...empty(),
  line('2. What is shown? (4 marks)'),line(new ImageRun({type:'png',data:dot,transformation:{width:120,height:80}})),
]}]}))
const html=`<style>body{font:16px Arial;margin:0}div{position:absolute}</style>
<div style="left:20px;top:20px">Trigonometry Test</div><div style="left:560px;top:20px">/6 marks</div>
<div style="left:20px;top:70px">1. Find the value of x<sup style="font-size:10px">2</sup> + 5 = 30. [2 marks]</div>
<div style="left:20px;top:300px">2. Look at the triangle. [4 marks]</div>
<svg style="position:absolute;left:60px;top:340px" width="200" height="140"><path d="M10 120L190 120L60 10Z" fill="none" stroke="#000"/></svg>`
await run(async({page,step,open,app,questions,menu,button,settle})=>{
  const dialog=page.locator('dialog[open]'),create=dialog.getByRole('button',{name:'Create the test'})
  const choose=async file=>{
    const asked=page.waitForEvent('filechooser')
    await button('Insert','#toolbar').click()
    await menu('Import Word or PDF…').click()
    await (await asked).setFiles(file)
  }
  const wordType='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  await step('a Word document is looked over and becomes a test of its own',async()=>{
    await open([q(1,'The one before')],{title:'Before'})
    await choose({name:'Unit 3.docx',mimeType:wordType,buffer:await wordFile()})
    await create.waitFor()
    const summary=await dialog.locator('.import-summary').innerText()
    assert.match(summary,/2 questions · 2 parts · 9 marks · 2 equations/)
    assert.match(summary,/out of 10, and the marks that were found add up to 9/)
    assert.equal(await dialog.locator('.import-piece img').count(),1)
    await create.click()
    await dialog.waitFor({state:'detached'})
    await settle()
    assert.deepEqual(await questions(),['1. Simplify each one. [5]','  a) \\frac{3x}{9} [2]','  b) x^{2} [3]','2. What is shown? [4]'])
    assert.equal(await app(a=>a.title),'Unit 3 Test')
    assert.equal(await page.locator('.tool.font').innerText(),await app(a=>a.style.font))
    assert.deepEqual(await app(a=>{
      const kinds=[]
      a.editor.state.doc.descendants(node=>{if (['image','answerSpace'].includes(node.type.name)) kinds.push(node.type.name);if (node.type.name==='parts') kinds.push(node.attrs.columns)})
      return kinds
    }),[2,'answerSpace','answerSpace','image'])
  })
  await step('the test that was open before is kept',async()=>{
    await app(a=>a.save())
    await button('My tests','.header').click()
    await dialog.getByText('Before',{exact:true}).waitFor()
    await page.keyboard.press('Escape')
  })
  await step('a PDF is shown beside what was found in it, and room to answer can be left out',async()=>{
    const maker=await page.context().newPage()
    await maker.setContent(html)
    const buffer=await maker.pdf({format:'Letter',margin:{top:'0.5in',left:'0.5in',right:'0.5in',bottom:'0.5in'}})
    await maker.close()
    await choose({name:'Trig.pdf',mimeType:'application/pdf',buffer})
    await create.waitFor({timeout:15_000})
    await dialog.locator('.import-page canvas').first().waitFor()
    assert.match(await dialog.locator('.import-summary').innerText(),/2 questions · 0 parts · 6 marks/)
    await dialog.getByLabel('Keep the empty room').uncheck()
    if (process.env.QEDRAFT_SHOTS) await page.screenshot({path:process.env.QEDRAFT_SHOTS+'/import-pdf.png'})
    await create.click()
    await dialog.waitFor({state:'detached'})
    await settle()
    assert.deepEqual(await questions(),['1. Find the value of x^{2} + 5 = 30. [2]','2. Look at the triangle. [4]'])
    assert.equal(await app(a=>a.title),'Trigonometry Test')
    assert.deepEqual(await app(a=>{const kinds=[];a.editor.state.doc.descendants(node=>{if (['image','answerSpace'].includes(node.type.name)) kinds.push(node.type.name)});return kinds}),['image'])
  })
  await step('a file that cannot be read says why and changes nothing',async()=>{
    const before=await app(a=>a.title)
    for (const [name,buffer,why] of [['Broken.docx',Buffer.from('PK broken'),/damaged/],['Notes.pdf',Buffer.from('just words'),/not a Word document or a PDF/]]) {
      await choose({name,mimeType:'',buffer})
      await page.getByText(why).first().waitFor()
      assert.equal(await dialog.count(),0)
    }
    assert.equal(await app(a=>a.title),before)
  })
  const own=process.env.QEDRAFT_SAMPLES
  if (own) await step('the samples of this computer can be read',async()=>{
    for (const path of own.split(':')) {
      await choose({name:path.split('/').pop(),mimeType:'',buffer:await readFile(path)})
      await create.waitFor({timeout:15_000})
      await create.click()
      await dialog.waitFor({state:'detached'})
    }
  })
})
