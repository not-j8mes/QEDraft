import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'})
  await page.goto(process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/')
  await page.locator('#editor .ProseMirror').waitFor()
  const settle=()=>page.evaluate(()=>Promise.allSettled(document.getAnimations().map(a=>a.finished)).then(()=>{}))
  await settle()
  // Inspect in the click task so even a slow machine can observe short transitions.
  const toggle=(button,panel)=>page.evaluate(([button,panel])=>{
    document.querySelector(button).click()
    const node=document.querySelector(panel)
    const style=getComputedStyle(node)
    return {effects:node.getAnimations({subtree:true}).map(a=>a.transitionProperty||a.animationName),
      pointer:style.pointerEvents,focus:document.activeElement.id}
  },[button,panel])
  const menu='#fileBtn + .menu-pop'
  const exits=await page.evaluate(()=>CSS.supports('interactivity: inert') && CSS.supports('transition-behavior: allow-discrete'))
  for (const [button,panel] of [['#fileBtn',menu],['#questionSettingsToggle','#questionSettings']]) {
    const open=await toggle(button,panel)
    assert(open.effects.includes('translate'),panel+' should enter')
    await settle()
    const closed=await toggle(button,panel)
    if (exits) {
      assert(closed.effects.includes('display'),panel+' should exit')
      assert.equal(closed.pointer,'none')
    }
    await toggle(button,panel)
    await settle()
    assert(await page.locator(panel).isVisible())
    if (panel==='#questionSettings') assert(await page.locator('#propertyFields [name=category]').isVisible())
    await toggle(button,panel)
    await settle()
    assert(await page.locator(panel).isHidden())
  }
  const tab=await toggle('#assessmentSettings','.sidebar-switch-track')
  assert(tab.effects.includes('translate'))
  await settle()
  const hidden=await toggle('#closeOutline','#outlinePanel')
  assert.equal(hidden.focus,'setupOutlineToggle')
  if (exits) assert(hidden.effects.includes('display'))
  await settle()
  assert(await page.locator('#outlinePanel').isHidden())
  const shown=await toggle('#setupOutlineToggle','#outlinePanel')
  assert.equal(shown.focus,'closeOutline')
  assert(shown.effects.includes('translate'))
  await settle()
  // The sidebar and editor share an edge even when the printed page is open.
  await page.locator('#previewToggle').click()
  await settle()
  const edges=await page.evaluate(()=>{
    const editor=document.querySelector('#setupPanel')
    const sidebar=document.querySelector('#outlinePanel')
    const gap=()=>editor.getBoundingClientRect().left-sidebar.getBoundingClientRect().right
    const initial=gap()
    document.querySelector('#closeOutline').click()
    for (const animation of document.getAnimations()) {
      animation.pause()
      animation.currentTime=65
    }
    const middle=gap(),left=editor.getBoundingClientRect().left
    document.querySelector('#setupOutlineToggle').click()
    const reversed=editor.getBoundingClientRect().left
    for (const animation of document.getAnimations()) animation.finish()
    return {initial,middle,left,reversed}
  })
  if (exits) assert(Math.abs(edges.initial-edges.middle)<2,JSON.stringify(edges))
  assert(Math.abs(edges.left-edges.reversed)<2,JSON.stringify(edges))
  await settle()
  assert(await page.locator('#outlinePanel').isVisible())
  await page.locator('#previewToggle').click()
  await settle()
  await page.emulateMedia({reducedMotion:'reduce'})
  for (const [button,panel] of [['#questionsHeading','.sidebar-switch-track'],['#fileBtn',menu],['#fileBtn',menu],
    ['#closeOutline','#outlinePanel'],['#outlineToggle','#outlinePanel']]) {
    assert.deepEqual((await toggle(button,panel)).effects,[],panel)
  }
} finally {await browser.close()}
