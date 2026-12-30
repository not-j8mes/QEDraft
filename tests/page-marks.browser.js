// Clicking something on the printed page edits exactly that: its marks, the word, the equation or the picture.
import assert from 'node:assert/strict'
import {find,focused,frames,line,open,question,run,stored} from './page-tools.js'

const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const maths=latex=>({type:'equationInline',attrs:{latex}})
const marks=async page=>{
  const read=({marks,children})=>children.length?children.map(read):marks
  return (await stored(page)).map(read)
}
const field=page=>page.evaluate(()=>[document.activeElement.id,document.activeElement.getAttribute('aria-label'),document.activeElement.value])
const parts=()=>question('Two',{marks:null,children:[question('a'),question('b',{marks:null})]})

const checks={
  async 'marks change where they print'() {
    const page=await open([question('One',{marks:5}),parts(),question('Three',{marks:3})])
    await page.locator('#printEditor .mark').first().click()
    assert.deepEqual(await field(page),['pageMarks','Marks for Question 1','5'])
    await page.keyboard.type('8')
    await frames(page)
    assert.match(await page.locator('#printEditor .mark').first().textContent(),/8 marks/,'the page follows')
    assert.equal(await page.locator('#questionMarks').inputValue(),'8','and so does the writing panel')
    // Tab goes from question to question, past the one that adds up its parts.
    for (const [name,value] of [['Question 2 part a','4'],['Question 2 part b','6'],['Question 3','7']]) {
      await page.keyboard.press('Tab')
      assert.equal((await field(page))[1],'Marks for '+name)
      await page.keyboard.type(value)
    }
    await page.keyboard.press('Shift+Tab')
    assert.deepEqual(await field(page),['pageMarks','Marks for Question 2 part b','6'])
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('.page-marks').count(),0)
    assert.equal(await focused(page),'workspace')
    assert.deepEqual(await marks(page),[8,[4,6],7])
  },
  async 'Escape puts the marks back, and a wrong value says why'() {
    const page=await open([question('One',{marks:5})])
    const open1=()=>page.locator('#printEditor .mark').first().click()
    await open1()
    await page.keyboard.type('99')
    await page.keyboard.press('Escape')
    assert.deepEqual(await marks(page),[5])
    await open1()
    await page.keyboard.type('-3')
    assert.match(await page.locator('.page-marks').textContent(),/Enter a number from 0 to 9999/)
    // Leaving a wrong value keeps it in sight, the same as in the writing panel.
    await page.keyboard.press('Tab')
    await page.locator('.page-marks').getByRole('button',{name:'Revert'}).click()
    assert.deepEqual(await field(page),['pageMarks','Marks for Question 1','5'])
    assert.deepEqual(await marks(page),[5])
  },
  async 'a click puts the cursor at the letter'() {
    const content=()=>[line('Find the ',maths('x^2'),' value of this expression now'),line('Second paragraph words here'),
      {type:'orderedList',attrs:{type:'A',start:1},content:['alpha beta','gamma delta'].map(item=>({type:'listItem',content:[line(item)]}))},line('closing sentence')]
    const page=await open([{},{markOverride:true,markPlacement:'end'},{markOverride:true,markPlacement:'line'},{marks:null}].map(extra=>question(content(),extra)))
    for (let index=0;index<4;index++) for (const word of ['Find','expression','paragraph','delta','closing']) {
      // Between the second and the third letter, as they are drawn on the page.
      const at=await page.evaluate(([index,word])=>{
        const walker=document.createTreeWalker(document.querySelectorAll('#printEditor .question')[index],NodeFilter.SHOW_TEXT)
        for (let node;(node=walker.nextNode());) {
          const start=node.data.indexOf(word)
          if (start<0) continue
          node.parentElement.scrollIntoView({block:'center'})
          const range=document.createRange()
          range.setStart(node,start+2)
          range.setEnd(node,start+3)
          const {left,top,height}=range.getBoundingClientRect()
          return {x:left+.5,y:top+height/2}
        }
      },[index,word])
      await page.mouse.click(at.x,at.y)
      const [before,after]=await page.evaluate(()=>{
        const {anchorNode,anchorOffset}=getSelection()
        return anchorNode?.nodeType===3 ? [anchorNode.data.slice(0,anchorOffset),anchorNode.data.slice(anchorOffset)] : ['','']
      })
      assert(before.endsWith(word.slice(0,2)) && after.startsWith(word.slice(2)),`question ${index+1}, ${word}: ${before}|${after}`)
    }
  },
  async 'an equation opens and a picture is selected'() {
    const page=await open([question([line('Solve ',maths('x^2=9'),' and ',maths('y=4')),{type:'image',attrs:{src,alt:'Dot',width:80}}])])
    await page.locator('#printEditor .equation-inline').nth(1).click()
    await page.waitForFunction(()=>document.querySelector('#questionEditors math-field'))
    assert.equal(await page.locator('#questionEditors math-field').evaluate(node=>node.value),'y=4')
    await page.keyboard.press('Escape')
    const picture=await find(page,'img:not(.ProseMirror-separator)')
    await page.mouse.click(picture.middle,picture.y+picture.height/2)
    assert.equal(await page.locator('#editor .ProseMirror-selectednode').count(),1)
  },
}
await run(checks)
