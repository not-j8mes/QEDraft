// Undo pressed on the printed page stays on the page, even when it fills the screen.
import assert from 'node:assert/strict'
import {drag,find,focused,frames,mod,open,phone,question,run,stored} from './page-tools.js'

const kinds=async page=>(await stored(page)).map(({work})=>work).join()
const grow=async page=>{
  const words=await find(page,'.question p')
  await drag(page,words.middle,words.bottom+1,{dy:60})
  assert.equal(await kinds(page),'Blank,None')
}
const questions=()=>[question('One'),question('Two')]

const checks={
  async 'the buttons follow what can be undone'() {
    const page=await open(questions()),undo=page.locator('#previewUndo'),redo=page.locator('#previewRedo')
    assert.deepEqual([await undo.isDisabled(),await redo.isDisabled()],[true,true])
    await grow(page)
    assert.deepEqual([await undo.isDisabled(),await redo.isDisabled()],[false,true])
    await undo.click()
    assert.equal(await kinds(page),'None,None')
    assert.deepEqual([await undo.isDisabled(),await redo.isDisabled()],[true,false])
    await redo.click()
    assert.equal(await kinds(page),'Blank,None')
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await undo.isVisible(),false,'Review changes nothing')
  },
  async 'a full-screen page stays open'() {
    const page=await open(questions())
    await page.locator('#expandPreview').click()
    await frames(page)
    await frames(page)
    await grow(page)
    await page.keyboard.press(mod+'+z')
    assert.equal(await kinds(page),'None,None')
    assert.equal(await page.locator('#assessmentWorkspace.preview-expanded').count(),1)
    await page.locator('#previewRedo').click()
    assert.equal(await kinds(page),'Blank,None')
    assert.equal(await page.locator('#assessmentWorkspace.preview-expanded').count(),1)
  },
  async 'a phone stays on the page'() {
    const page=await open(questions(),phone)
    await page.locator('#spaceHandle').focus()
    await page.keyboard.press('ArrowDown')
    assert.equal(await kinds(page),'Blank,None')
    await page.locator('#previewUndo').click()
    assert.equal(await kinds(page),'None,None')
    assert.equal(await page.locator('#printEditor').isVisible(),true)
  },
  async 'undo while writing goes back to the writing'() {
    const page=await open(questions())
    await grow(page)
    await page.locator('#editor .ProseMirror').click()
    await page.keyboard.press(mod+'+z')
    assert.equal(await kinds(page),'None,None')
    assert.match(await focused(page),/ProseMirror/)
  },
}
await run(checks)
