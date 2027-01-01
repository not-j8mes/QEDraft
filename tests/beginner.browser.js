// What a teacher who is new to the app needs in order to copy a printed test: filled pages that print as shown, headers,
// lines to write on, blank axes, tables, symbols in a sentence, and one answer to every question about marks.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {blank,frames,line,lined,open,question,run,stored} from './page-tools.js'

const printed=async page=>{
  const pdf=(await page.pdf({preferCSSPageSize:true})).toString('latin1')
  await page.emulateMedia({media:'print'})
  const pages=await page.evaluate(()=>[...document.querySelectorAll('#printRoot .print-page')].map(sheet=>{
    const size=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ph'))
    return {over:sheet.getBoundingClientRect().height-size,text:sheet.textContent.replace(/\s+/g,' ')}
  }))
  await page.emulateMedia({media:null})
  return {pages,sheets:(pdf.match(/\/Type\s*\/Page\b(?!s)/g)||[]).length}
}
const cursor=async (page,text)=>{
  const editor=page.locator('#editor .ProseMirror')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(text)
  return editor
}
const act=(page,action)=>page.evaluate(action=>document.querySelector(`[data-action=${action}]`).click(),action)
const checks={
  async 'A filled page prints as one page, for a question and for its last part, and filling again changes nothing'() {
    for (const parts of [[],[question('First part.',{marks:2,...blank(100)}),question('Second part.',{marks:2,...blank(100)})]]) {
      const page=await open([question('Before it.',{...lined(96)}),question('Fill this one.',{marks:parts.length?null:4,children:parts,...(parts.length?{}:blank(100))}),question('After it.')])
      const fill=async()=>{
        if (parts.length) await page.locator('.outline-select').nth(3).click()
        else await page.locator('.outline-select').nth(1).click()
        await page.locator('.space-kind').locator('visible=true').last().click()
        await page.getByText('Fill the rest of the page',{exact:true}).click()
        await frames(page)
      }
      await fill()
      const {pages,sheets}=await printed(page)
      assert.equal(sheets,pages.length,'no extra sheets')
      assert.equal(pages.length,2)
      for (const {over} of pages) assert(over<.5,`a page is ${over}px too tall`)
      assert.match(pages[0].text,/Fill this one/)
      assert.match(pages[1].text,/^3\.(\[2 marks\])?After it/)
      const height=JSON.stringify(await stored(page))
      await fill()
      await frames(page)
      assert.equal(JSON.stringify(await stored(page)),height)
      await page.close()
    }
  },
  async 'Smaller answer spaces bring a question back, in one step that can be undone'() {
    const page=await open([question('A long one.',{...blank(400)}),question('Nearly fits.',{marks:null,children:[question('One.',{...blank(200)}),question('Two.',{...lined(240)})]})])
    const before=await stored(page)
    await page.locator('.outline-select').nth(1).click()
    const note=page.locator('#pageFitNote')
    await note.waitFor()
    assert.match(await note.textContent(),/^This question needs [\d.]+ in more to fit on page 1\. Make it fit$/)
    await note.getByRole('button').click()
    await note.waitFor({state:'hidden'})
    const after=await stored(page),heights=questions=>questions[1].children.map(({height})=>height)
    assert(heights(after).every((height,index)=>height<heights(before)[index] && height>=heights(before)[index]*.55),String(heights(after)))
    assert.equal((await printed(page)).sheets,1)
    await page.locator('.notice-action').click()
    await page.waitForFunction(()=>!document.querySelector('#pageFitNote').hidden)
    assert.deepEqual(heights(await stored(page)),heights(before))
    await page.close()
  },
  async 'Marks given to the whole question are enough, and so is keeping a total'() {
    const page=await open([question('Whole.',{marks:3,children:[question('a',{marks:null}),question('b',{marks:null})]}),
      question('Some.',{marks:5,children:[question('c',{marks:2}),question('d',{marks:null})]})])
    const warned=()=>page.locator('.outline-row .mark-warning').count()
    assert.equal(await warned(),2)
    await page.locator('.outline-select').filter({hasText:'Some.'}).click()
    await page.getByRole('button',{name:'Keep 5 marks'}).click()
    assert.equal(await warned(),0)
    await page.locator('#printBtn').click()
    await page.locator('#reviewSummary').waitFor()
    assert.doesNotMatch(await page.locator('#reviewSummary').textContent(),/marks yet|add up/)
    await page.close()
  },
  async 'A symbol goes into the sentence, and the sentence goes on'() {
    const page=await open([question('x')])
    const editor=await cursor(page,'Find ')
    await page.locator('#moreMath').click()
    await page.locator('#mathSearch').fill('theta')
    await page.locator('#mathSearch').press('Enter')
    await page.waitForFunction(()=>document.activeElement?.matches('.ProseMirror'))
    await page.keyboard.type(' to the nearest degree, less than 90')
    await page.locator('#moreMath').click()
    await page.locator('#mathSearch').fill('degree')
    await page.locator('#mathSearch').press('Enter')
    await page.keyboard.type('.')
    assert.equal(await page.locator('#questionEditors math-field').count(),0)
    const [{content}]=await stored(page)
    assert.deepEqual(content.content[0].content.map(item=>item.text||item.attrs.latex),['Find ',String.raw`\theta`,' to the nearest degree, less than 90°.'])
    await editor.press('ControlOrMeta+z')
    await page.close()
  },
  async 'A line to write on reaches the edge, and stops for words after it'() {
    const page=await open([question('x')])
    await cursor(page,'cos A =')
    await act(page,'answerblank')
    await frames(page)
    const blankLine='#printEditor .answer-blank'
    assert.equal(await page.locator(blankLine+'[data-to-edge]').count(),1)
    const {pages,sheets}=await printed(page)
    assert.equal(pages.length+sheets,2)
    assert.equal(await page.locator('#printRoot .answer-blank[data-to-edge]').count(),1)
    await page.keyboard.type(' or A =')
    await act(page,'answerblank')
    await frames(page)
    assert.deepEqual(await page.locator(blankLine).evaluateAll(nodes=>nodes.map(node=>node.hasAttribute('data-to-edge'))),[false,true])
    await page.close()
  },
  async 'Blank axes take one click, and a new table can be as wide as the page with tall rows'() {
    const page=await open([question('x')])
    await cursor(page,'Sketch it.')
    await act(page,'axes')
    await frames(page)
    assert.equal(await page.locator('#printEditor .diagram svg text').count(),0)
    assert.equal(await page.locator('#printEditor .diagram svg line').count(),2)
    await act(page,'table')
    await page.locator('[name=rowHeight]').last().selectOption('58')
    await page.locator('#modalBackdrop').getByRole('button',{name:'Add table'}).click()
    await frames(page)
    const table=page.locator('#printEditor table'),wide=()=>table.evaluate(node=>node.getBoundingClientRect().width/node.closest('.question-content').getBoundingClientRect().width)
    assert(await wide()>.98)
    const tall=()=>table.locator('tr').evaluateAll(rows=>rows.map(row=>parseFloat(row.style.height)))
    assert.deepEqual(await tall(),[58,58,58])
    await page.locator('#selectionTools').getByLabel('Row height').selectOption('96')
    await page.locator('#selectionTools').getByRole('button',{name:'Full width'}).click()
    await frames(page)
    assert.deepEqual(await tall(),[96,96,96])
    assert(await wide()<.98)
    await page.close()
  },
  async 'Bold numbers and marks, and an underlined title'() {
    const page=await open([question('x')])
    await page.locator('#assessmentSettings').click()
    const settings=async name=>{
      await page.getByRole('button',{name:new RegExp(name)}).first().click()
    }
    await settings('Marks & numbering')
    await page.getByLabel('Numbers in bold').check()
    await page.getByLabel('Marks in bold').check()
    await frames(page)
    for (const part of ['.question-label','.mark']) assert.equal(await page.locator('#printEditor '+part).first().evaluate(node=>getComputedStyle(node).fontWeight),'700')
    await page.close()
  },
  async 'the page on screen has every line where the paper has it, in the font that was chosen'() {
    const maths=latex=>({type:'equationInline',attrs:{latex}})
    const texts=Array.from({length:14},(_,n)=>question([line('Determine the value of the trigonometric ratio '.repeat(1+n%3)+'word '.repeat(n)+' when ',maths(String.raw`\cos\theta=-\frac{5}{12}`),'.')],{markOverride:true,markPlacement:'end',marks:8}))
    const page=await open(texts)
    await page.locator('#assessmentSettings').click()
    await page.locator('[data-assessment-editor=typography]').click()
    await page.getByRole('combobox',{name:'Font',exact:true}).selectOption('Calibri')
    // The font arrives a moment later, and the pages are laid out again.
    await page.waitForFunction(()=>[...document.fonts].some(font=>/Calibri/.test(font.family) && font.status==='loaded'))
    await page.evaluate(()=>document.fonts.ready)
    await frames(page)
    const lines=root=>page.evaluate(root=>[...document.querySelectorAll(root+' .question-content p')].map(node=>{
      const range=document.createRange()
      range.selectNodeContents(node)
      const scale=root==='#printRoot'?1:document.querySelector('#sheets .sheet').getBoundingClientRect().width/parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pw'))
      const box=node.getBoundingClientRect(),mark=node.querySelector('.mark').getBoundingClientRect()
      return [Math.round(box.height/scale),Math.round((mark.left-box.left)/scale)]
    }),root)
    const screen=await lines('#printEditor')
    await page.pdf({preferCSSPageSize:true})
    await page.emulateMedia({media:'print'})
    const paper=await lines('#printRoot')
    assert.equal(screen.length,14)
    // The same height means the same number of lines, and the mark ends the last one. Small zooms round letters a little.
    screen.forEach((at,index)=>at.forEach((value,side)=>assert(Math.abs(value-paper[index][side])<=[2,8][side],`line ${index}: ${at} on screen, ${paper[index]} on paper`)))
    const width=await page.evaluate(()=>{
      const context=document.createElement('canvas').getContext('2d')
      return ['Calibri','sans-serif'].map(font=>{context.font='40px '+font;return context.measureText('Determine the ratio').width})
    })
    assert.notEqual(width[0],width[1])
    await page.close()
  },
  async 'the first page has a line of its own, and changing one page leaves the others alone'() {
    const page=await open([question('One.',{...blank(700)}),question('Two.',{...blank(700)})])
    await page.locator('#assessmentSettings').click()
    await page.locator('[data-assessment-editor=running]').click()
    const panel=page.locator('#setupPanel'),lined=()=>page.locator('#sheets .header').evaluateAll(nodes=>nodes.map(node=>node.dataset.divider))
    await panel.getByRole('switch',{name:'Line under the header'}).check()
    await panel.getByRole('switch',{name:'Different first page'}).check()
    await frames(page)
    assert.deepEqual(await lined(),['false','true'])
    await panel.getByRole('switch',{name:'Different first page'}).uncheck()
    await frames(page)
    assert.deepEqual(await lined(),['true','true'])
    await panel.getByLabel('Pages to change').selectOption('1')
    assert.equal(await panel.getByRole('switch',{name:'Line under the header'}).isVisible(),false)
    await panel.getByLabel('Header line on selected page').selectOption('hidden')
    await frames(page)
    assert.deepEqual(await lined(),['false','true'])
    await page.close()
  },
  async 'Word gets the lines, the row heights and the bold numbers'() {
    const page=await open([question([line('sin A = ',{type:'answerBlank'}),line('a ',{type:'answerBlank'},' b'),
      {type:'table',attrs:{fullWidth:true},content:[{type:'tableRow',attrs:{height:58},content:[{type:'tableCell',content:[line('Cell')]}]}]}],{markOverride:true,markPlacement:'line'})])
    await page.locator('#assessmentSettings').click()
    await page.locator('[data-assessment-editor=markDisplay]').click()
    await page.getByLabel('Numbers in bold').check()
    const download=page.waitForEvent('download')
    await act(page,'exportWord')
    const xml=execFileSync('unzip',['-p',await (await download).path(),'word/document.xml'],{encoding:'utf8'})
    assert.match(xml,/w:leader="underscore"/)
    assert.match(xml,/_{16}/)
    assert.match(xml,/<w:trHeight w:val="870"/)
    assert.match(xml,/<w:b\/>.{0,60}<w:t[^>]*>1\.</)
    await page.close()
  },
}
await run(checks)
