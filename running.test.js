import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanRunning,runningSettings,withNumbers,customRunningCells} from './running.js'

test('running settings preserve legacy content and round-trip page formats, dates and divider choices',()=>{
  const legacy=runningSettings({header:'Course work',footer:'Keep this text',numbers:true})
  const original=structuredClone(legacy)
  const footer=withNumbers(legacy.footer,true,'total')
  const saved=cleanRunning({...legacy,footer,headerDivider:true,footerDivider:true,differentFirst:true,
    firstHeader:[{type:'doc',content:[{type:'paragraph',content:[{type:'runningField',attrs:{kind:'date'}}]}]},...legacy.firstHeader.slice(1)]})
  assert.deepEqual(legacy,original)
  assert.equal(saved.footer[2].content[0].content[0].attrs.format,'total')
  assert.equal(saved.footer[0].content[0].content[0].text,'Keep this text')
  assert.equal(saved.firstHeader[0].content[0].content[0].attrs.kind,'date')
  assert.equal(saved.headerDivider,true)
  assert.equal(saved.footerDivider,true)
  assert.equal(saved.differentFirst,true)
  const old=cleanRunning(original)
  assert.equal(old.headerDivider,false)
  assert.equal(old.footerDivider,false)
  assert.equal(old.headerDistance,36)
})

test('page-number switches update existing tokens without discarding text, other variables or text styling',()=>{
  const running=runningSettings({})
  running.footer[0]={type:'doc',content:[{type:'paragraph',content:[
    {type:'text',text:'Keep me',marks:[{type:'bold'}]},
    {type:'runningField',attrs:{kind:'title'}},
    {type:'pageNumber',attrs:{format:'number'}},
  ]}]}
  const formatted=withNumbers(running.footer,true,'total')
  assert.equal(formatted[0].content[0].content.at(-1).attrs.format,'total')
  assert.equal(formatted[2].content[0].content.length,0)
  const disabled=withNumbers(formatted,false)
  assert.deepEqual(disabled[0].content[0].content,running.footer[0].content[0].content.slice(0,2))
  const enabled=withNumbers(disabled,true,'total')
  assert.equal(enabled[2].content[0].content[0].attrs.format,'total')
  assert.deepEqual(enabled[0],disabled[0])
})

test('custom page running content preserves tokens independently per physical page',()=>{
  const source=runningSettings({})
  const pageOverrides={'2':{header:'custom',headerContent:customRunningCells(['Exam {{course}}','','Page {{page}} of {{pages}}']),footer:'hidden',divider:'hidden'}}
  const saved=cleanRunning({...source,pageOverrides})
  assert.equal(saved.pageOverrides['2'].headerContent[0].content[0].content[1].attrs.kind,'course')
  assert.equal(saved.pageOverrides['2'].headerContent[2].content[0].content[1].attrs.format,'number')
  assert.equal(saved.pageOverrides['2'].headerContent[2].content[0].content[3].attrs.format,'total')
  assert.equal(saved.header[0].content[0].content?.length||0,source.header[0].content[0].content?.length||0)
  assert.equal(saved.pageOverrides['2'].footer,'hidden')
  assert.equal(saved.pageOverrides['2'].divider,'hidden')
})
