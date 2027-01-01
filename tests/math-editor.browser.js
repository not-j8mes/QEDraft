import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
try {
  const page=await browser.newPage({viewport:{width:1550,height:980},acceptDownloads:true})
  page.setDefaultTimeout(8000)
  await page.context().grantPermissions(['clipboard-read','clipboard-write'])
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/',{waitUntil:'domcontentloaded'})
  const active=page.locator('#editor .ProseMirror')
  const math=page.locator('#questionEditors math-field')
  const preview=page.locator('#printEditor')
  const toolbar=page.getByRole('toolbar',{name:'Insert content'})
  const palette=page.locator('#mathPalette')
  const button=(name,scope=toolbar)=>scope.getByRole('button',{name,exact:true})
  const options=()=>button('Equation options').click()
  const structure=async (group,name)=>{
    await page.locator('#moreMath').click()
    await button('Fill-in formulas',palette).click()
    await button(group,palette.locator('#mathCategories')).click()
    await button(name,palette.locator('#mathTools')).click()
  }
  const latex=locator=>locator.getAttribute('data-latex').then(JSON.parse)
  const stored=()=>active.locator('[data-qe^="equation"]').evaluateAll(elements=>elements.filter(node=>!node.classList.contains('equation-being-edited')).map(node=>JSON.parse(node.dataset.latex)))
  const focused=()=>page.waitForFunction(()=>document.activeElement?.matches('math-field'))
  const finish=async (key='Enter')=>{
    const sourceInput=page.locator('#questionEditors .inline-equation-editor textarea:not([hidden])')
    await (await sourceInput.count()?sourceInput:math).press(key)
    await math.waitFor({state:'detached'})
  }
  const mod=(await page.locator('#startEquation').getAttribute('aria-keyshortcuts')).startsWith('Meta')?'Meta':'Control'
  if (await page.locator('#previewToggle[aria-expanded=false]').isVisible()) await page.locator('#previewToggle').click()
  await active.fill('Simplify x+1')
  for (let i=0;i<3;i++) await active.press('Shift+ArrowLeft')
  await button('Fraction').click()
  await focused()
  assert.equal(await math.evaluate(field=>field.value),String.raw`\frac{x+1}{\placeholder{}}`)
  await page.waitForFunction(()=>{
    const field=document.querySelector('#editor math-field')
    const caret=field?.shadowRoot.querySelector('.ML__caret')
    return field?.selectionIsCollapsed && caret && getComputedStyle(caret,'::after').animationName.includes('blink')
  })
  // MathLive draws the cursor first and adds this box on the next animation frame.
  await math.locator('.ML__contains-highlight').waitFor({state:'attached'})
  const geometry=await math.evaluate(field=>{
    const style=getComputedStyle(field)
    const content=field.shadowRoot.querySelector('[part="content"]')
    const branch=field.shadowRoot.querySelector('.ML__contains-highlight')
    return {
      width:field.getBoundingClientRect().width,
      border:style.borderTopWidth,
      radius:style.borderRadius,
      background:style.backgroundColor,
      shadow:style.boxShadow,
      padding:style.padding,
      contentPadding:getComputedStyle(content).padding,
      branchBackground:branch && getComputedStyle(branch).backgroundColor,
      fontSize:style.fontSize,
      textFontSize:getComputedStyle(field.closest('p')).fontSize,
      toggles:[...field.shadowRoot.querySelectorAll('[part="virtual-keyboard-toggle"],[part="menu-toggle"]')]
        .map(node=>getComputedStyle(node).display),
    }
  })
  assert(geometry.width<130)
  assert.equal(geometry.background,'rgba(0, 0, 0, 0)')
  assert.equal(geometry.branchBackground,'rgba(0, 0, 0, 0)')
  assert.equal(geometry.shadow,'none')
  for (const property of ['border','radius','padding','contentPadding']) assert.equal(geometry[property],'0px')
  assert.equal(geometry.fontSize,geometry.textFontSize)
  assert(geometry.toggles.every(display=>display==='none'))
  await page.keyboard.type('x-2')
  await finish('Tab')
  await page.keyboard.press(mod+'+z')
  assert.equal(await active.textContent(),'Simplify x+1')
  await page.keyboard.press(mod+'+Shift+z')
  assert.equal(await active.locator('.equation-inline').count(),1)
  await page.keyboard.press('End')
  await page.keyboard.type(' and state the restriction. The words sqrt and pi stay as text.')
  assert.equal(await active.locator('.equation-inline').count(),1)
  assert.match(await active.textContent(),/sqrt and pi stay as text/)
  assert.match(await active.textContent(),/and state the restriction/)
  assert.equal(await latex(active.locator('.equation-inline')),String.raw`\frac{x+1}{x-2}`)
  assert.strictEqual(await page.locator('#modalBackdrop').isVisible(),false)

  for (const [template,keys,expected] of [
    ['Radical',['2'],/\\sqrt(?:2|\{2\})/],
    ['Exponent',['x','Tab','2'],/x\^\{?2/],
    ['Fraction',['Tab','7'],/\\frac\{\\placeholder\{\}\}\{7\}/],
  ]) {
    await button(template).click()
    await focused()
    assert(await math.evaluate(field=>field.selectionIsCollapsed))
    for (const key of keys) await page.keyboard.press(key)
    assert.match(await math.evaluate(field=>field.value),expected)
    await finish('Escape')
  }

  await button('Equation').click()
  await focused()
  await math.evaluate(field=>{
    field.value=String.raw`\left(\placeholder{}\right)+0+\tfrac{\placeholder{}}{\placeholder{}}+x^{\placeholder{}}_{\placeholder{}}+\sqrt{\placeholder{}}`
  })
  const slots=math.locator('[data-math-slot]')
  await slots.nth(5).waitFor()
  const slotLayout=()=>slots.evaluateAll(elements=>elements.map(slot=>{
    const {width,height,bottom}=slot.getBoundingClientRect()
    const style=getComputedStyle(slot)
    return {width,height,bottom,size:parseFloat(style.fontSize),outline:style.boxShadow,background:style.backgroundColor}
  }))
  const beforeSlots=await slotLayout()
  assert.equal(beforeSlots.length,6)
  const normalSize=beforeSlots[0].size
  for (const [index,slot] of beforeSlots.entries()) {
    assert(Math.abs(slot.width-slot.size*.5)<.1)
    assert(Math.abs(slot.height-slot.size*.644)<.1)
    assert.equal(slot.background,'rgba(0, 0, 0, 0)')
    assert.notEqual(slot.outline,'none')
    if (index===0||index===5) assert.equal(slot.size,normalSize)
    else assert(slot.size<normalSize)
  }
  assert(Math.abs(beforeSlots[0].bottom-beforeSlots[5].bottom)<.1)
  await math.evaluate(field=>field.style.fontSize='24px')
  // MathLive draws the slots again shortly after they are set, so measure until they are all on the page.
  let enlarged=await slotLayout()
  for (let tries=0;tries<40 && enlarged.some(slot=>!slot.width);tries++) {
    await page.waitForTimeout(50)
    enlarged=await slotLayout()
  }
  assert.equal(enlarged.length,beforeSlots.length)
  assert(enlarged.every((slot,index)=>slot.width>beforeSlots[index].width))
  await math.evaluate(field=>field.style.removeProperty('font-size'))
  const formula=math.locator('.ML__latex')
  // MathLive replaces this element as it redraws, so measure once it is back and its fonts have loaded.
  const formulaBox=async when=>{
    await page.evaluate(()=>document.fonts.ready.then(()=>{}))
    for (let attempt=0;attempt<50;attempt++) {
      const box=await formula.boundingBox()
      if (box) return box
      await page.waitForTimeout(20)
    }
    assert.fail('The formula never reappeared '+when)
  }
  const beforeReplacement=await formulaBox('before typing')
  await slots.last().click()
  await page.keyboard.type('0')
  await slots.nth(5).waitFor({state:'detached'})
  assert.match(await math.evaluate(field=>field.value),/\\sqrt(?:0|\{0\})$/)
  const afterReplacement=await formulaBox('after typing')
  for (const dimension of ['x','y','width','height'])
    assert(Math.abs(afterReplacement[dimension]-beforeReplacement[dimension])<1)
  await finish('Escape')

  await active.locator('.equation-inline').click()
  await focused()
  await page.keyboard.press('End')
  await page.keyboard.type('+1')
  assert.match(await math.evaluate(field=>field.value),/\+1$/)
  await page.keyboard.press(mod+'+z')
  assert.doesNotMatch(await math.evaluate(field=>field.value),/\+1$/)
  await page.keyboard.press(mod+'+Shift+z')
  assert.match(await math.evaluate(field=>field.value),/\+1$/)
  await finish('Escape')
  assert.equal(await latex(active.locator('.equation-inline')),String.raw`\frac{x+1}{x-2}`)

  const keyboardEquation=async (text,expected)=>{
    await page.keyboard.press(mod+'+Alt+e')
    await focused()
    await page.keyboard.type(text)
    assert.match(await math.evaluate(field=>field.value),expected,text)
    await finish()
    assert.match((await stored()).at(-1),expected,text)
    await page.keyboard.type(', ')
  }
  await page.keyboard.press('End')
  await page.keyboard.type(' Compare ')
  await keyboardEquation('x^-2',/x\^\{-2\}/)
  await keyboardEquation('x^(3/2)',/\^.*\\frac/)
  await keyboardEquation('sin(pi/6)',/\\sin.*\\frac.*\\pi/)
  await keyboardEquation('cos(theta)',/\\cos.*\\theta/)
  await keyboardEquation('tan(theta)',/\\tan.*\\theta/)
  await keyboardEquation('e^x',/e\^\{?x/)
  await keyboardEquation('x_1',/x_\{?1/)
  await keyboardEquation('a<=b',/a\\le\s*b/)
  await keyboardEquation('a>=b',/a\\ge\s*b/)
  await keyboardEquation('a!=b',/a\\ne\s*b/)
  await keyboardEquation('+-2',/\\pm\s*2/)
  await keyboardEquation('2*3',/2\\times\s*3/)
  await keyboardEquation('sqrt(2)',/\\sqrt/)
  await keyboardEquation('x^2+5x+6=0',/x\^.*5x\+6=0/)

  await page.keyboard.press(mod+'+Alt+e')
  await focused()
  await page.keyboard.type('sin(pi/6)')
  await page.keyboard.press(mod+'+a')
  await page.keyboard.press(mod+'+c')
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/\\sin.*\\frac/)
  await finish()
  await page.keyboard.type(' equals ')
  await page.keyboard.press(mod+'+Alt+e')
  await focused()
  await page.keyboard.press(mod+'+v')
  assert.match(await math.evaluate(field=>field.value),/\\sin.*\\frac/)
  await options()
  await button('On-screen keyboard',page.locator('#equationMenu')).click()
  await page.waitForFunction(()=>window.mathVirtualKeyboard.visible)
  await math.evaluate(field=>field.executeCommand('commit'))
  await math.waitFor({state:'detached'})
  await page.waitForFunction(()=>!window.mathVirtualKeyboard.visible)
  const beforeRemoval=(await stored()).length
  assert.equal((await stored()).at(-1),(await stored()).at(-2))
  await active.locator('.equation-inline').last().click()
  await focused()
  await options()
  await button('Remove equation',page.locator('#equationMenu')).click()
  assert.equal((await stored()).length,beforeRemoval-1)
  await page.keyboard.press('End')


  const card=page.locator('#editorCommands')
  const before=await card.boundingBox()
  await structure('Algebra','Quadratic formula')
  assert.match(await math.evaluate(field=>field.value),/\\frac.*\\pm.*\\sqrt/)
  await options()
  await button('On its own line',page.locator('#equationMenu')).click()
  assert.equal((await card.boundingBox()).height,before.height)
  await finish()
  assert.equal(await active.locator('.equation-block').count(),1)

  await page.locator('#subquestionQuick').click()
  await active.fill('Verify the identity ')
  await button('Equation').click()
  await options()
  await button('LaTeX source',page.locator('#equationMenu')).click()
  const source=page.getByRole('textbox',{name:'LaTeX expression'})
  const identity=String.raw`\sin^2\theta+\cos^2\theta=1`
  await source.fill(identity)
  await page.waitForFunction(value=>[...document.querySelectorAll('#printEditor [data-latex]')]
    .some(node=>JSON.parse(node.dataset.latex)===value),identity)
  assert(await source.isVisible())
  await finish()

  await page.locator('#subquestionQuick').click()
  await active.fill('Solve the system ')
  await structure('Systems of equations','Two-equation system')
  for (const [index,expression] of ['x+y','7','2x-y','5'].entries()) {
    await page.keyboard.type(expression)
    if (index<3) await page.keyboard.press('Tab')
  }
  assert.match(await math.evaluate(field=>field.value),/\\begin\{cases\}x\+y=7.*2x-y=5/)
  await finish('Tab')

  await page.locator('#subquestionQuick').click()
  await active.fill('Simplify the nested radical ')
  await button('Radical').click()
  await button('Fraction').click()
  assert.equal(await math.count(),1)
  await page.keyboard.type('3')
  await page.keyboard.press('Tab')
  await button('Radical').click()
  await page.keyboard.type('2')
  await finish()
  assert.match((await stored()).at(-1),/\\sqrt.*\\frac.*\\sqrt/)

  await active.press('End')
  await page.locator('#moreMath').click()
  await button('Greek letters',palette).click()
  await button('Pi',palette).click()
  // It is finished at once, so what is typed next is part of the sentence.
  assert.equal(await math.count(),0)
  assert((await stored()).includes(String.raw`\pi`))
  await page.locator('#moreMath').click()
  await button('Operators',palette).click()
  await button('Plus or minus',palette).click()
  // It is finished at once, so what is typed next is part of the sentence.
  assert.equal(await math.count(),0)
  assert((await stored()).includes(String.raw`\pm`))
  await page.locator('#moreMath').click()
  await button('Greek letters',palette).click()
  await button('Theta',palette).click()
  await page.locator('#addQuestion').click()
  assert.equal(await math.count(),0)
  assert((await preview.locator('[data-latex]').evaluateAll(elements=>elements.map(node=>JSON.parse(node.dataset.latex)))).includes(String.raw`\theta`))
  await active.fill('Leave an empty fraction')
  await button('Fraction').click()
  await finish()
  assert.equal(await active.locator('[data-qe^="equation"]').count(),0)
  await active.fill('Factor the long expression ')
  await button('Equation').click()
  await options()
  await button('LaTeX source',page.locator('#equationMenu')).click()
  const longExpression=Array.from({length:28},(_,index)=>'x^{'+(index+1)+'}').join('+')
  await source.fill(longExpression)
  await finish()
  await page.locator('#questionMarks').fill('5')
  await page.waitForFunction(value=>{
    const equation=[...document.querySelectorAll('#printEditor .equation-inline')]
      .find(node=>JSON.parse(node.dataset.latex)===value)
    return Number(equation?.querySelector('.ML__latex').style.zoom)<1 &&
      Number(equation?.querySelector('.ML__latex').style.zoom)>0
  },longExpression)
  const fits=await preview.locator('.equation-inline').last().evaluate(equation=>{
    const line=equation.closest('p')
    const expression=equation.getBoundingClientRect()
    const mark=line.querySelector('.mark-right').getBoundingClientRect()
    return expression.right<=line.getBoundingClientRect().right+1 &&
      (expression.right<=mark.left+1 || expression.bottom<=mark.top+1 || mark.bottom<=expression.top+1)
  })
  assert(fits)

  await page.locator('#moreMath').click()
  const recent=palette.locator('section').filter({has:page.getByRole('heading',{name:'Recent',exact:true})})
  assert(await button('Theta',recent).isVisible())
  await page.locator('#moreMath').click()

  await page.evaluate(()=>{window.print=()=>{}})
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
  const printed=page.locator('#printRoot')
  assert((await printed.locator('[data-qe^="equation"]').count())>=20)
  assert.equal(await printed.locator('math-field,.inline-equation-editor,.ML__placeholder,[data-math-slot]').count(),0)
  assert.doesNotMatch(await printed.innerHTML(),/\\placeholder/)
  assert((await page.pdf({preferCSSPageSize:true})).length>5000)
  await page.locator('#backToWriting').click()
  const formulas=[
    ['equationInline',String.raw`3x+5`],
    ['equationInline',String.raw`\frac{\sqrt{x^2+1}}{\frac{a_1}{b^3}}`],
    ['equationInline',String.raw`\sqrt{1+\sqrt{x_1^2+2}}`,22],
    ['equationInline',String.raw`x_1+y^{-3/2}`],
    ['equationBlock',String.raw`\frac{2}{\sqrt{x^2+1}}`],
  ]
  const text=value=>({type:'text',text:value})
  const paragraph=(...content)=>({type:'paragraph',content})
  const doc={type:'doc',content:[{type:'question',attrs:{level:1},content:formulas.flatMap(([type,latex,size])=>{
    const equation={type,attrs:{latex}}
    if (size) equation.marks=[{type:'textStyle',attrs:{fontSize:size+'px'}}]
    return type==='equationInline'
      ? [paragraph(text('Before '),equation,text(' after'))]
      : [equation,paragraph(text('After the standalone equation'))]
  })}]}
  await page.evaluate(()=>{document.querySelector('[data-action=import]').click()})
  await page.locator('#fileInput').setInputFiles({
    name:'typography.qedraft',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({format:'qedraft',version:1,title:'Equation typography',doc})),
  })
  await page.waitForFunction(()=>document.querySelector('#docName').value==='Equation typography')
  await page.evaluate(()=>document.fonts.ready)
  const equations=active.locator('.equation-inline,.equation-block')
  const layout=(index,editing)=>active.evaluate((editor,{index,editing})=>{
    const equation=editor.querySelectorAll('.equation-inline,.equation-block')[index]
    const widget=editor.querySelector('math-field')
    const root=editing?widget.shadowRoot:equation
    const formula=root.querySelector('.ML__latex')
    const line=equation.closest('p') || (editing?widget.closest('.inline-equation-editor'):equation)
    const following=equation.closest('p')?.lastChild || equation.nextSibling
    const range=document.createRange()
    range.selectNodeContents(following)
    const {x,y,width,height}=formula.getBoundingClientRect()
    const next=range.getBoundingClientRect()
    const origin=line.closest('.ProseMirror').getBoundingClientRect()
    return {x:x-origin.x,y:y-origin.y,width,height,lineHeight:line.getBoundingClientRect().height,nextX:next.x-origin.x,nextY:next.y-origin.y,
      fontSize:parseFloat(getComputedStyle(formula).fontSize)}
  },{index,editing})
  for (let index=0;index<formulas.length;index++) {
    const before=await layout(index,false)
    await equations.nth(index).click()
    await focused()
    const during=await layout(index,true)
    await finish()
    const after=await layout(index,false)
    for (const [key,expected] of Object.entries(before)) {
      assert(Math.abs(during[key]-expected)<1,`${formulas[index][1]} edit ${key}: ${during[key]} vs ${expected}`)
      assert(Math.abs(after[key]-expected)<1,`${formulas[index][1]} exit ${key}: ${after[key]} vs ${expected}`)
    }
  }
  assert.deepEqual(errors,[])
  console.log('Inline editing, structure and symbol palettes, keyboard notation, live preview, draft preservation and PDF passed.')
} finally { await browser.close() }
