// The same test seen in other ways: one question, two pages, larger, in the dark, and in windows of every usual size.
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {assert,graph,mod,pageBreak,parts,q,run,space,title} from './tools.js'

const axe=readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8')
await run(async({page,step,open,questions,type,press,clickAt,button,menu,settle,app})=>{
  const zoom=()=>app(({pages})=>pages.zoom),box=dom=>dom.boundingBox()
  const keep=settings=>app((qedraft,next)=>{qedraft.keepSettings(next)},settings).then(()=>settle())
  await open([title('Views'),q(1,'One',space('lines',96)),q(null,'Two',parts(1,q(1,'Two a'),q(2,'Two b',graph()))),q(3,'Three',space('blank',400)),q(4,'Four')])

  await step('one question at a time is the same test on the same paper',async()=>{
    await clickAt('Two a')
    await button('Question Editor','#toolbar').click()
    await settle()
    const shown=()=>page.locator('#paper > .ProseMirror > .question').evaluateAll(all=>all.filter(dom=>dom.checkVisibility()).map(dom=>dom.querySelector('.question-label').textContent))
    assert.deepEqual(await shown(),['2.'])
    assert.match(await page.locator('#status').innerText(),/Question 2 of 4/)
    await type('!')
    await button('Next question','#status').click()
    await settle()
    assert.deepEqual(await shown(),['3.'])
    await type('More ')
    await button('Document Editor','#toolbar').click()
    await settle()
    assert.deepEqual((await questions()).filter(line=>/!|More/.test(line)).length,2)
    assert.equal((await shown()).length,4)
  })
  await step('a question added there is the one that is shown',async()=>{
    await button('Question Editor','#toolbar').click()
    await button('Add a question','#toolbar').click()
    await settle()
    await type('New one')
    assert.match(await page.locator('#status').innerText(),/of 5/)
    await press(`${mod}+z`,`${mod}+z`)
    await button('Document Editor','#toolbar').click()
    await settle()
    assert.equal(await page.locator('#paper > .ProseMirror > .question').evaluateAll(all=>all.filter(dom=>dom.checkVisibility()).length),4)
  })
  await step('two pages beside each other can be written on',async()=>{
    await button('Page view','#status').click()
    await menu('Two pages').click()
    await settle()
    const [a,b]=await page.locator('#sheets .sheet').evaluateAll(all=>all.map(dom=>{const {left,top,right}=dom.getBoundingClientRect();return {left,top,right}}))
    assert.ok(a.top===b.top && b.left>a.right)
    const four=await box(page.locator('#paper .question',{hasText:'Four'}).first())
    assert.ok(four.x>b.left && four.x<b.right,'question 4 is on the second sheet')
    await clickAt('Four')
    await type(' here')
    assert.match((await questions()).at(-1),/Four here/)
    const frame=await box(page.locator('.frame'))
    assert.ok(frame.x>b.left)
    await button('Page view','#status').click()
    await menu('One page').click()
    await settle()
  })
  await step('zoom changes the size and nothing else',async()=>{
    const lines=()=>app(({editor,pages})=>[...editor.view.dom.querySelectorAll('p,.piece')].map(dom=>Math.round((dom.getBoundingClientRect().top-editor.view.dom.getBoundingClientRect().top)/pages.zoom*2)/2))
    await app(qedraft=>qedraft.setZoom(100))
    await settle()
    const before=await lines()
    for (const value of [50,75,90,110,150,200]) {
      await app((qedraft,next)=>qedraft.setZoom(next),value)
      await settle()
      assert.equal(await zoom(),value/100)
      const now=await lines()
      now.forEach((top,index)=>assert.ok(Math.abs(top-before[index])<=1,`line ${index} at ${value}%: ${top}, not ${before[index]}`))
    }
    await button('Fit','#status').click()
    await menu('Whole page').click()
    await settle()
    const sheet=await box(page.locator('#sheets .sheet').first()),canvas=await box(page.locator('#canvas'))
    assert.ok(sheet.height<=canvas.height)
    await button('Fit','#status').click()
    await menu('Page width').click()
    await settle()
  })
  await step('the sides fold away and give the page their room',async()=>{
    await open([q(1,'First page'),pageBreak,q(2,'Second page')])
    const before=await box(page.locator('#canvas')),beforeZoom=await zoom()
    await button('Hide the sidebar','#sidebar').click()
    await settle()
    assert.ok((await box(page.locator('#canvas'))).width>before.width+150)
    assert.ok(await zoom()>beforeZoom)
    await page.locator('.rail-page').nth(1).click()
    await settle()
    assert.match(await page.locator('#status').innerText(),/Page 2 of 2/)
    await page.locator('.rail').getByRole('button').first().click()
    await settle()
    assert.equal((await box(page.locator('#canvas'))).width,before.width)
    assert.equal(await zoom(),beforeZoom)
    await button('Properties','#toolbar').click()
    await settle()
    assert.ok(await zoom()>beforeZoom)
    await button('Properties','#toolbar').click()
    await settle()
    assert.equal(await zoom(),beforeZoom)
    await open([title('Views'),q(1,'One',space('lines',96)),q(null,'Two',parts(1,q(1,'Two a'),q(2,'Two b',graph())))])
  })

  for (const [width,height] of [[1280,720],[1366,768],[1440,900],[1920,1080]]) await step(`nothing is cut off or covered at ${width} × ${height}`,async()=>{
    await page.setViewportSize({width,height})
    for (const panels of [{inspector:false,mathbar:false},{inspector:true,mathbar:true}]) {
      await keep(panels)
      await clickAt('Two a')
      await settle()
      const wrong=await page.evaluate(()=>{
        const found=[],name=dom=>dom.getAttribute('aria-label')||dom.textContent.slice(0,20)
        for (const bar of document.querySelectorAll('#header,#toolbar,#status,.side-top,.side-foot,.float,.inspect-section')) {
          if (!bar.checkVisibility()) continue
          const outer=bar.getBoundingClientRect(),items=[...bar.querySelectorAll('button,input,select')].filter(dom=>dom.checkVisibility()).map(dom=>({dom,box:dom.getBoundingClientRect()}))
          if (bar.scrollWidth>bar.clientWidth+1) found.push(`${bar.id||bar.className} is wider than its room`)
          for (const {dom,box} of items) {
            if (box.left<outer.left-1 || box.right>outer.right+1 || box.right>innerWidth) found.push(`${name(dom)} sticks out of ${bar.id||bar.className}`)
            const text=dom.querySelector('.tool-text')
            if (text && text.scrollWidth>text.clientWidth+1 && getComputedStyle(text).display!=='inline') found.push(`${name(dom)} is cut off`)
          }
          items.forEach(({dom,box},index)=>{for (const other of items.slice(index+1)) if (!dom.contains(other.dom) && Math.min(box.right,other.box.right)-Math.max(box.left,other.box.left)>1.5 && Math.min(box.bottom,other.box.bottom)-Math.max(box.top,other.box.top)>1.5) found.push(`${name(dom)} covers ${name(other.dom)}`)})
        }
        if (document.documentElement.scrollWidth>innerWidth || document.documentElement.scrollHeight>innerHeight) found.push('the window scrolls')
        return found
      })
      assert.deepEqual(wrong,[])
    }
    await keep({inspector:false,mathbar:false})
  })
  await page.setViewportSize({width:1440,height:900})

  for (const theme of ['light','dark']) await step(`everybody can use it: ${theme}`,async()=>{
    await keep({theme,inspector:true,mathbar:true,sidebarTab:'questions'})
    await clickAt('Two a')
    await page.evaluate(axe)
    const look=async where=>{
      const problems=await page.evaluate(()=>/** @type {any} */(globalThis).axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'],rules:{'label-content-name-mismatch':{enabled:false}}}).then(result=>result.violations.map(item=>`${item.id}: ${item.nodes.slice(0,3).map(node=>node.target+' '+(node.any[0]?.message||node.all[0]?.message||'')).join(' | ')}`)))
      // What is written on a button is also in its name, for people who say it out loud.
      problems.push(...await page.evaluate(()=>[...document.querySelectorAll('button .tool-text')].filter(text=>text.checkVisibility()).flatMap(text=>{
        const name=text.closest('button').getAttribute('aria-label')
        return name===null || name.toLowerCase().includes(text.textContent.toLowerCase()) ? [] : [`“${text.textContent}” is named “${name}”`]
      })))
      assert.deepEqual(problems,[],where)
    }
    await look('the window')
    await keep({sidebarTab:'pages',inspector:false,mathbar:false})
    await look('the pages')
    for (const open of ['library','bank','review','settings','shortcuts']) {
      await app((qedraft,name)=>{qedraft.dialogs[name]()},open)
      await page.locator('dialog[open]').waitFor()
      await settle()
      await look(open)
      await page.keyboard.press('Escape')
      await settle()
    }
    await keep({theme:'light'})
  })
  await step('the page is black on white in the dark as well',async()=>{
    await keep({theme:'dark'})
    assert.equal(await page.locator('#sheets .sheet').first().evaluate(dom=>getComputedStyle(dom).backgroundColor),'rgb(255, 255, 255)')
    assert.equal(await page.locator('#paper p').first().evaluate(dom=>getComputedStyle(dom).color),'rgb(0, 0, 0)')
    await keep({theme:'light'})
  })
  await step('larger words in the window still fit',async()=>{
    for (const textSize of ['large','largest']) {
      await keep({textSize})
      const wrong=await page.evaluate(()=>[...document.querySelectorAll('#header,#status,.side-foot')].filter(bar=>bar.scrollWidth>bar.clientWidth+1).map(bar=>bar.id||bar.className))
      assert.deepEqual(wrong,[],textSize)
      // The toolbar may scroll then, so that every tool can still be reached.
      await button('Properties','#toolbar').focus()
      assert.ok((await box(button('Properties','#toolbar'))).x+20<1440)
    }
    await keep({textSize:'normal'})
  })
  await step('no words in the window are smaller than 15 pixels',async()=>{
    const small=await page.evaluate(()=>{
      const walk=document.createTreeWalker(document.querySelector('#app'),NodeFilter.SHOW_TEXT),found=new Set()
      for (let node=walk.nextNode();node;node=walk.nextNode()) {
        const dom=node.parentElement
        if (!node.textContent.trim() || !dom.checkVisibility() || dom.closest('#stage,.thumb,.math-face')) continue
        const size=parseFloat(getComputedStyle(dom).fontSize)
        if (size<15) found.add(`${node.textContent.trim().slice(0,20)} ${size}`)
      }
      return [...found]
    })
    assert.deepEqual(small,[])
  })
})
