import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanSubquestionLayout} from './subquestion-layout.js'
test('subquestion divider appearance survives cleaning and clamps invalid values',()=>{
  const layout=cleanSubquestionLayout({preset:'two',separators:true,dividerWeight:0.75,dividerColor:'#000000'})
  assert.equal(layout.dividerWeight,.75)
  assert.equal(layout.dividerColor,'#000000')
  assert.equal(cleanSubquestionLayout({dividerWeight:99,dividerColor:'black'}).dividerWeight,8)
  assert.equal(cleanSubquestionLayout({dividerColor:'black'}).dividerColor,'#000000')
})
