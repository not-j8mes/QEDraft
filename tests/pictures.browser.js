import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const key='qedraft.library.v1'
const problems=[]
const start=async()=>{
  const context=await browser.newContext({viewport:{width:1366,height:860},acceptDownloads:true})
  context.setDefaultTimeout(12_000)
  const page=await context.newPage()
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const run=(page,action)=>page.evaluate(name=>document.querySelector(`.topbar [data-action="${name}"], [data-action="${name}"]`).click(),action)
const add=async(page,name,mimeType,buffer)=>{
  await run(page,'image')
  await page.locator('#fileInput').setInputFiles({name,mimeType,buffer})
}
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const sources=page=>page.evaluate(key=>[...localStorage.getItem(key).matchAll(/"src":"([^"]+)"/g)].map(match=>match[1]),key)
// A picture with fine detail everywhere, as large as a phone takes.
const makePicture=(page,width,height,type)=>page.evaluate(async([width,height,type])=>{
  const canvas=document.createElement('canvas'),tile=document.createElement('canvas')
  canvas.width=width;canvas.height=height;tile.width=tile.height=256
  const noise=tile.getContext('2d'),pixels=noise.createImageData(256,256)
  let seed=7
  for (let i=0;i<pixels.data.length;i++) {seed=seed*16807%2147483647;pixels.data[i]=i%4===3?255:90+seed%60}
  noise.putImageData(pixels,0,0)
  const context=canvas.getContext('2d')
  context.scale(3,3);context.fillStyle=context.createPattern(tile,'repeat');context.fillRect(0,0,width,height)
  context.setTransform(1,0,0,1,0,0)
  for (let i=0;i<400;i++) {
    context.fillStyle=`hsl(${i*37%360} 60% ${30+i%50}%)`
    context.fillRect(i*811%width,i*577%height,60+i%200,40+i%160)
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,.95))
  return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob)})
},[width,height,type])
const bytes=source=>Buffer.from(source.split(',')[1],'base64')
// Leaves this much of the browser's storage free.
const fillStorage=(page,free)=>page.evaluate(free=>{
  localStorage.removeItem('filler')
  let size=0
  for (let step=4_194_304;step>=1;step/=2) {
    try {localStorage.setItem('filler','x'.repeat(size+step));size+=step} catch {}
  }
  localStorage.setItem('filler','x'.repeat(Math.max(0,size-free)))
},free)
try {
  await Promise.all([
    async()=>{ // Ten phone photos in one test
      const page=await start()
      const photo=bytes(await makePicture(page,4032,3024,'image/jpeg'))
      assert(photo.length>3_000_000,`A phone photo is several megabytes, not ${photo.length}`)
      for (let index=1;index<=10;index++) {
        if (index>1) await page.locator('#addQuestion').click()
        await add(page,`photo-${index}.jpg`,'image/jpeg',photo)
        await page.locator(`#questionEditors img[alt="photo-${index}.jpg"]`).waitFor()
      }
      await saved(page)
      assert.equal(await page.locator('#saveProblem').isVisible(),false)
      const stored=await sources(page)
      assert.equal(stored.length,10)
      assert(stored.every(source=>source.length<=401_000),'Each photo fits its share')
      // Still at least 200 dots per inch across the full width of a letter page.
      const [width,height]=await page.evaluate(async source=>{const image=new Image();image.src=source;await image.decode();return [image.naturalWidth,image.naturalHeight]},stored[0])
      assert(width>=1500,`${width} pixels wide`)
      assert(Math.abs(width/height-4/3)<.01)
      await page.reload()
      await page.waitForFunction(()=>document.querySelectorAll('#printEditor img[alt^=photo]').length===10)
      const download=page.waitForEvent('download')
      await run(page,'exportWord')
      const word=execFileSync('unzip',['-p',await (await download).path(),'word/document.xml'],{encoding:'utf8',maxBuffer:50_000_000})
      assert.equal(word.match(/<w:drawing>/g).length,10)
      await page.context().close()
    },
    async()=>{ // Small and existing pictures are not touched
      const page=await start()
      const small=await makePicture(page,300,200,'image/png')
      assert(small.length<400_000)
      await add(page,'small.png','image/png',bytes(small))
      await page.locator('#questionEditors img[alt="small.png"]').waitFor()
      await saved(page)
      assert.deepEqual(await sources(page),[small])
      const large=await makePicture(page,2400,1600,'image/png')
      assert(large.length>600_000,`A large picture, not ${large.length} characters`)
      const doc={type:'doc',content:[{type:'question',attrs:{level:1},content:[{type:'paragraph',content:[{type:'text',text:'Old'}]},{type:'image',attrs:{src:large,alt:'old.png',width:320}}]}]}
      await run(page,'import')
      await page.locator('#fileInput').setInputFiles({name:'old.qedraft',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify({format:'qedraft',version:1,title:'Old test',page:{},doc}))})
      await page.waitForFunction(()=>document.querySelector('#docName').value==='Old test')
      await page.locator('#questionMarks').fill('4')
      await saved(page)
      assert((await sources(page)).includes(large),'An opened test keeps its picture exactly')
      // Undo goes back fifty steps beside it and brings the picture back after it is removed.
      const undo=name=>page.evaluate(name=>document.querySelector(`[data-cmd=${name}]`).click(),name)
      const placed=()=>page.locator('#questionEditors img').evaluateAll(images=>images.map(image=>image.src))
      const marks=page.locator('#questionMarks')
      // Quick changes join into one step, so let a second pass at every look at the clock.
      await page.evaluate(()=>{const now=Date.now;let passed=0;Date.now=()=>now()+(passed+=1000)})
      for (let step=1;step<=55;step++) {await marks.fill(String(step+10));await marks.press('Tab')}
      let undone=0
      for (let before='',now=await marks.inputValue();now!==before;undone++) {
        before=now
        await undo('undo')
        now=await marks.inputValue()
      }
      undone--
      assert.equal(undone,50)
      assert.deepEqual(await placed(),[large])
      await page.locator('#questionEditors img').click()
      await page.keyboard.press('Backspace')
      assert.deepEqual(await placed(),[])
      await undo('undo')
      assert.deepEqual(await placed(),[large])
      await undo('redo')
      assert.deepEqual(await placed(),[])
      await undo('undo')
      // A large picture inside pasted text is made smaller and stays in its place.
      await run(page,'new')
      await page.locator('#questionEditors img').waitFor({state:'detached'})
      await page.locator('#editor .ProseMirror').click()
      await page.evaluate(source=>{
        const data=new DataTransfer()
        data.setData('text/html',`<p>Before</p><img src="${source}" alt="pasted"><p>After</p>`)
        document.querySelector('#editor .ProseMirror').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
      },large)
      const pasted=page.locator('#editor img[alt=pasted]')
      await pasted.waitFor()
      assert((await pasted.getAttribute('src')).length<=401_000)
      assert.deepEqual(await page.locator('#editor .ProseMirror').evaluate(node=>[...node.children].map(child=>child.tagName==='IMG'?'picture':child.textContent)),['Before','picture','After'])
      await page.context().close()
    },
    async()=>{ // Storage running out
      const page=await start(),warning=page.locator('#storageWarning'),problem=page.locator('#saveProblem')
      const photo=bytes(await makePicture(page,2400,1800,'image/jpeg'))
      for (let index=1;index<=5;index++) {
        await add(page,`${index}.jpg`,'image/jpeg',photo)
        await page.locator(`#questionEditors img[alt="${index}.jpg"]`).waitFor()
      }
      await saved(page)
      assert.equal(await warning.isVisible(),false)
      await fillStorage(page,900_000)
      await add(page,'6.jpg','image/jpeg',photo)
      await warning.waitFor()
      assert.match(await warning.textContent(),/almost full.*Recently deleted/)
      await page.locator('#dismissStorage').click()
      assert.equal(await warning.isVisible(),false)
      await saved(page)
      await fillStorage(page,50_000)
      await add(page,'7.jpg','image/jpeg',photo)
      await page.locator('#appError').getByText('no room left').waitFor()
      assert.equal(await page.locator('#questionEditors img').count(),6)
      assert.equal(await page.locator('#saveState').getAttribute('data-state'),'saved')
      await page.locator('#appError').getByRole('button',{name:'Dismiss'}).click()
      await fillStorage(page,2)
      await page.locator('#editor .ProseMirror').pressSequentially('No room for this')
      await problem.getByText('storage is full').waitFor()
      await page.evaluate(()=>localStorage.removeItem('filler'))
      await page.locator('#retrySave').click()
      await saved(page)
      assert.equal(await problem.isVisible(),false)
      assert.equal(await page.evaluate(()=>localStorage.getItem('qedraft.room')),null)
      await page.context().close()
    },
    async()=>{ // Storage turned off is not the same as storage that is full
      const page=await start()
      await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Blocked','SecurityError')}})
      await add(page,'photo.jpg','image/jpeg',bytes(await makePicture(page,2400,1800,'image/jpeg')))
      await page.locator('#questionEditors img[alt="photo.jpg"]').waitFor()
      await page.locator('#saveProblem').getByText('haven’t been saved').waitFor()
      assert.equal(await page.locator('#storageWarning').isVisible(),false)
      await page.context().close()
    },
  ].map(check=>check()))
  assert.deepEqual(problems,[])
  console.log('Phone photos, untouched pictures, pasted pictures and full storage passed.')
} finally {
  await browser.close()
}
