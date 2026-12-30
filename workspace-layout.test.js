import assert from 'node:assert/strict'
import test from 'node:test'
import {paneBounds} from './workspace-layout.js'

const split=(width,extra={})=>paneBounds({width,outlineOpen:true,previewOpen:true,...extra})
test('the narrowest split keeps the editor and page at their minimum',()=>{
  const {outline,preview,editor}=split(951)
  assert.deepEqual({outline,preview,editor},{outline:181,preview:330,editor:400})
})
test('one pane fills the workspace through 950 pixels',()=>{
  const layout=split(950)
  assert.equal(layout.compact,true)
  assert.deepEqual([layout.outline,layout.editor,layout.preview],[950,950,950])
})
test('every pane keeps its minimum and the widths add up',()=>{
  for (const width of [951,1024,1366,1740]) for (const outlineWidth of [undefined,0,160,380,9999]) for (const previewShare of [undefined,0,40,65,500]) {
    const {outline,preview,editor,outlineRange,previewRange}=split(width,{outlineWidth,previewShare})
    assert(Math.abs(outline+preview+editor+40-width)<.001)
    assert(outline>=160 && preview>=330 && editor>=399.99,JSON.stringify({width,outline,preview,editor}))
    assert(outline>=outlineRange[0] && outline<=outlineRange[1])
    assert(preview>=previewRange[0] && preview<=previewRange[1])
    assert(preview<=width*.65+.001)
  }
})
test('wide workspaces use the saved widths, and hidden panes take none',()=>{
  const wide=split(1740)
  assert.equal(wide.outline,336)
  assert.equal(wide.preview,522)
  assert.deepEqual(split(1366,{outlineWidth:300}).outline,300)
  const writing=paneBounds({width:1366,outlineOpen:true,previewOpen:false})
  assert.equal(writing.preview,0)
  assert.equal(writing.editor,1366-273-30)
  assert.equal(paneBounds({width:1366,outlineOpen:true,previewOpen:false,scale:1.25}).outline,341)
  assert.equal(split(951,{scale:1.25}).editor,400)
  const page=paneBounds({width:1024,outlineOpen:false,previewOpen:true})
  assert.equal(page.outline,0)
  assert.equal(page.editor,1024-30-page.preview)
})
