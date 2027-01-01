// What is on paper is what is on the screen: the same pages, in the same places, with nothing of the editor on them.
import {assert,graph,math,p,pageBreak,parts,q,run,space,table,text,title,words} from './tools.js'

const wide='The quick brown fox jumps over the lazy dog, and every word of this line is wide enough to need the next one.'
const long=[
  title('Everything at once'),p(words(40)),
  q(3,words(60,100),space('lines',96),parts(2,q(1,p('Left ',math('\\frac{a}{b}'))),q(2,'Right',space('grid',160)))),
  q(4,words(900,1000)),
  q(2,'A table',table(46,3,(row,column)=>`t${row}x${column}`)),
  q(5,'A long answer',space('lines',1440)),
  q(5,'A tall grid',space('grid',1300)),
  q(null,'Many parts',parts(1,...Array.from({length:26},(_,index)=>q(1,`Part number ${index} `+wide)))),
  q(null,'Beside each other',parts(3,...Array.from({length:12},(_,index)=>q(1,p('Solve ',math(`x^{${index}}=\\frac{${index}}{7}`)),space('blank',120))))),
  q(6,'A graph',graph(),space('axes',240)),
  q(1,'Before the break',pageBreak,p('After the break')),
  q(1,'Too tall together',parts(2,q(1,'One',space('lines',1100)),q(1,'Two',space('blank',300)))),
  q(2,p('Marks of all kinds: ',text('bold',{type:'bold'}),' ',text('italic',{type:'italic'}),' and ',math('\\int_0^1 x^2\\,dx')),
    {type:'orderedList',attrs:{type:'A',columns:2},content:['one','two','three','four'].map(word=>({type:'listItem',content:[p(word)]}))}),
]
const setups={
  letter:{page:{header:[['Header'],[],[{field:'page'},' of ',{field:'pages'}]],footer:[[],[{field:'title'}],[]]}},
  'A4 sideways':{page:{paper:'A4',landscape:true,left:48,right:120,top:60,bottom:90},style:{font:'Georgia',size:11,boldNumbers:true,markPlace:'end'}},
}

await run(async({page,step,open,app,settle})=>{
  const zoom=async value=>{await app((qedraft,given)=>qedraft.setZoom(given),value);await settle()}
  for (const [name,setup] of Object.entries(setups)) {
    await open(long,{title:'Everything at once',...setup})
    await zoom(100)
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(400)
    await settle()
    const size=await app(({pages})=>({...pages.size,count:pages.snapshot.pages.length,overflows:pages.snapshot.overflows.length}))

    await step(`${name}: the pages are the same however often they are made`,async()=>{
      const look=()=>app(({pages,editor})=>{pages.layout();return [...editor.view.dom.querySelectorAll('.gap')].map(dom=>dom.getBoundingClientRect().top-editor.view.dom.getBoundingClientRect().top)})
      const before=await look()
      assert.equal(before.length>8,true)
      assert.deepEqual(await look(),before)
      await app(qedraft=>qedraft.preparePrint())
      assert.equal(await page.locator('#print > .print-page').count(),size.count)
      assert.deepEqual(await look(),before)
    })
    await step(`${name}: every word is on paper once, in its order`,async()=>{
      assert.equal(size.overflows,0)
      await app(qedraft=>qedraft.preparePrint())
      const found=await page.evaluate(()=>[...document.querySelectorAll('#print .print-page')].map(sheet=>{
        const walk=document.createTreeWalker(sheet.querySelector('.sheet-text'),NodeFilter.SHOW_TEXT),seen=[]
        for (let node=walk.nextNode();node;node=walk.nextNode()) if (/\b[wt]\d/.test(node.textContent) && getComputedStyle(node.parentElement).visibility!=='hidden') seen.push(node.textContent)
        return seen
      }))
      const wanted=await app(({editor})=>editor.state.doc.textBetween(0,editor.state.doc.content.size,' ').match(/\b(w\d+|t\d+x\d+)\b/g))
      // A paragraph that goes on is whole on both of its pages, and only its own lines can be seen. Those are checked by their places.
      assert.deepEqual([...new Set(found.flat().join(' ').match(/\b(w\d+|t\d+x\d+)\b/g))],wanted)
    })
    await step(`${name}: nothing is outside the margins or over something else`,async()=>{
      const wrong=await app(({pages,editor,page:setup})=>{
        const {top,bottom,height}=pages.size,base=document.querySelector('#sheets').getBoundingClientRect().top,found=[]
        const names='p,.question-label,.mark,.diagram,.piece,td,th',boxes=[]
        for (const dom of editor.view.dom.querySelectorAll(names)) {
          const lines=dom.matches('p') ? [...dom.childNodes].filter(node=>!(node instanceof Element && node.matches('.gap,br'))).flatMap(node=>{
            if (node instanceof Element && node.matches('.math')) return [node.getBoundingClientRect()]
            const range=document.createRange()
            range.selectNodeContents(node)
            return [...range.getClientRects()].filter(box=>box.height && box.width)
          }) : [dom.getBoundingClientRect()]
          for (const box of lines) {
            if (dom.closest('.gap') || !box.height) continue
            const y=box.top-base,sheet=Math.floor(y/(height+24)),within=y-sheet*(height+24)
            if (within<top-4 || within+box.height>height-bottom+4) found.push(`${dom.className||dom.tagName} on page ${sheet+1} from ${Math.round(within)} to ${Math.round(within+box.height)}: ${dom.textContent.slice(0,30)}`)
            if (!dom.matches('td,th')) boxes.push({box,dom})
          }
        }
        for (let a=0;a<boxes.length;a++) for (let b=a+1;b<boxes.length;b++) {
          const one=boxes[a],two=boxes[b]
          if (one.dom===two.dom || one.dom.contains(two.dom) || two.dom.contains(one.dom) || one.dom.closest('.question-label')) continue
          const x=Math.min(one.box.right,two.box.right)-Math.max(one.box.left,two.box.left),y=Math.min(one.box.bottom,two.box.bottom)-Math.max(one.box.top,two.box.top)
          if (x>2 && y>5) found.push(`${one.dom.textContent.slice(0,20)||one.dom.className} is over ${two.dom.textContent.slice(0,20)||two.dom.className} by ${Math.round(x)} × ${Math.round(y)}`)
        }
        return found
      })
      assert.deepEqual(wrong.slice(0,8),[])
    })
    await step(`${name}: each printed page looks like the page on the screen`,async()=>{
      // What only the editor shows is put away, and everything else has to be the same.
      const quiet=await page.addStyleTag({content:'#overlay,.page-break{visibility:hidden!important} .sheet{box-shadow:none!important} [data-hint]::before{content:none!important}'})
      await page.evaluate(()=>/** @type {any} */(globalThis).qedraft.editor.commands.blur())
      await page.setViewportSize({width:1700,height:1300})
      await zoom(100)
      const screens=[]
      for (let number=1;number<=size.count;number++) {
        await app(({pages},at)=>pages.goTo(at),number)
        // Letters are drawn a little differently between whole pixels, and A4 is not a whole number of them.
        const box=await page.evaluate(at=>{
          const stage=/** @type {HTMLElement} */(document.querySelector('#stage')),sheet=document.querySelector('#sheets').children[at-1]
          stage.style.translate=''
          const {x,y}=sheet.getBoundingClientRect()
          stage.style.translate=`${Math.round(x)-x}px ${Math.round(y)-y}px`
          return {x:Math.round(x),y:Math.round(y)}
        },number)
        screens.push((await page.screenshot({clip:{...box,width:Math.floor(size.width),height:Math.floor(size.height)}})).toString('base64'))
      }
      await app(qedraft=>qedraft.preparePrint())
      await page.emulateMedia({media:'print'})
      assert.equal(await page.locator('#print > .print-page').count(),size.count)
      const report=[]
      await page.evaluate(()=>{document.querySelector('#stage').style.translate=''})
      for (let number=1;number<=size.count;number++) {
        // One page at a time, so that each begins on a whole pixel.
        await page.evaluate(at=>{for (const [index,sheet] of [...document.querySelectorAll('#print > .print-page')].entries()) /** @type {HTMLElement} */(sheet).style.display=index===at-1 ? '' : 'none'},number)
        const printed=(await page.screenshot({clip:{x:0,y:0,width:Math.floor(size.width),height:Math.floor(size.height)},...process.env.QEDRAFT_SHOTS ? {path:`${process.env.QEDRAFT_SHOTS}/${name}-${number}.png`} : {}})).toString('base64')
        const share=await page.evaluate(async pair=>{
          const [a,b]=await Promise.all(pair.map(async source=>{
            const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+source)).blob()),canvas=new OffscreenCanvas(image.width,image.height),context=canvas.getContext('2d')
            context.drawImage(image,0,0)
            return context.getImageData(0,0,image.width,image.height)
          }))
          const light=(image,x,y)=>image.data[(y*image.width+x)*4]
          // A dark pixel has to have a dark one beside it in the other picture.
          const missing=(one,two)=>{
            let count=0
            for (let y=1;y<one.height-1;y++) for (let x=1;x<one.width-1;x++) {
              if (light(one,x,y)>110) continue
              let near=false
              for (let dy=-1;dy<=1 && !near;dy++) for (let dx=-1;dx<=1 && !near;dx++) near=light(two,x+dx,y+dy)<190
              if (!near) count++
            }
            return count
          }
          return missing(a,b)+missing(b,a)
        },[screens[number-1],printed])
        if (share!==0) report.push(`page ${number}: ${share}`)
      }
      await page.emulateMedia({media:null})
      await page.evaluate(()=>document.querySelector('#print').replaceChildren())
      await quiet.evaluate(style=>style.remove())
      await page.setViewportSize({width:1440,height:900})
      await settle()
      assert.deepEqual(report,[])
    })
    await step(`${name}: the PDF has the same pages and the size of the paper`,async()=>{
      await app(qedraft=>qedraft.preparePrint())
      const file=(await page.pdf({preferCSSPageSize:true,printBackground:true,...process.env.QEDRAFT_SHOTS ? {path:`${process.env.QEDRAFT_SHOTS}/${name}.pdf`} : {}})).toString('latin1')
      assert.equal(file.match(/\/Type\s*\/Page\b/g).length,size.count)
      const [,width,height]=file.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/).map(Number)
      assert.ok(Math.abs(width-size.width*.75)<1 && Math.abs(height-size.height*.75)<1,`${width} × ${height}`)
      await page.evaluate(()=>document.querySelector('#print').replaceChildren())
    })
  }
})
