import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {composeAssessment,freshQuestion,freshSection,normalizeAssessmentMarks} from './authoring.js'
import {coverTotal,linkedPattern} from './cover-total.js'

const text=(value,...marks)=>({type:'text',text:value,...(marks.length?{marks}:{})})
const line=(...content)=>({type:'paragraph',attrs:{textAlign:'right'},content})
const bold={type:'bold'}
const make=(preface,marks=66)=>({preface,numbering:'%1.',sections:[{...freshSection(),questions:[{...freshQuestion(),marks}]}]})
const linkOf=(...preface)=>coverTotal(make(preface))?.link

test('a typed total that differs is found in either form',()=>{
  for (const value of ['/64 marks',' / 64 Marks ','____/64 marks','Total marks: 64','total marks:64','Total marks: 64 marks'])
    assert.equal(coverTotal(make([line(text(value))]))?.stated,64,value)
  assert.equal(coverTotal(make([line(text('/64.5 marks'))]))?.stated,64.5)
  assert.equal(coverTotal(make([line(text('/66 marks'))])),null)
  assert.equal(coverTotal(make([line(text('/0.3 marks'))],.1+.2)),null)
  assert.equal(coverTotal(make([{type:'columns',content:[line(text('Name')),line(text('/64 marks'))]}]))?.stated,64)
})
test('other numbers, instructions and linked totals are left alone',()=>{
  for (const value of ['Unit 64','64','Answer all 64 marks','Each question is out of /64 marks or less','Time: 64 minutes'])
    assert.equal(coverTotal(make([line(text(value))])),null,value)
  assert.equal(coverTotal(make([{...line(text('Total marks: 64')),attrs:{qePart:'instructions'}}])),null)
  assert.equal(coverTotal(make([line(text('Total marks: '),{type:'totalMarks',attrs:{}})])),null)
})
test('linking replaces only the number and keeps everything around it',()=>{
  const before=[line(text('MCR3U',bold)),line(text('/64 marks',bold,{type:'textStyle',attrs:{fontSize:'14pt',color:null}})),line(text('/Notes'))]
  const data=make(before),original=structuredClone(data)
  const {link}=coverTotal(data)
  assert.deepEqual(data,original)
  assert.equal(link.after,'/66 marks')
  assert.deepEqual([link.preface[0],link.preface[2]],[before[0],before[2]])
  assert.deepEqual(link.preface[1].attrs,before[1].attrs)
  const [prefix,number,suffix]=link.preface[1].content
  assert.deepEqual([prefix.text,suffix.text],['/',' marks'])
  assert.deepEqual(number,{type:'totalMarks',attrs:{size:14,bold:true}})
  assert.deepEqual(prefix.marks,before[1].content[0].marks)
  assert.equal(linkedPattern(link.preface),'/{total} marks')
  assert.equal(coverTotal({...data,preface:link.preface}),null)
  assert.equal(composeAssessment({...data,preface:link.preface}).content[1].content[1].attrs.value,66)
})
test('a line that could not look the same, or is not the only one, can only be inspected',()=>{
  const styled=(...marks)=>coverTotal(make([line(text('/64 marks',...marks))]))
  for (const mark of [{type:'italic'},{type:'underline'},{type:'textStyle',attrs:{color:'#ff0000'}},{type:'textStyle',attrs:{fontSize:'14px'}}]) {
    assert.equal(styled(mark).stated,64)
    assert.equal(styled(mark).link,null)
  }
  assert.equal(linkOf(line(text('/6'),text('4 marks',bold))),null)
  assert.equal(linkOf(line(text('/64 marks')),line(text('Total marks: 66'))),null)
})
test('the title settings follow, or the link is not offered',()=>{
  const preface=[line(text('Total marks: 64'))]
  const design=(item,more={})=>({totalPattern:'Total marks: {total}',items:[{key:'student'},{key:'marks',enabled:true,linked:false,value:'64',...item}],...more})
  const data=item=>({...make(preface),titleDesign:design(item)})
  const {titleDesign}=coverTotal(data({})).link
  assert.equal(titleDesign.items[1].linked,true)
  assert.equal(titleDesign.totalPattern,'Total marks: {total}')
  for (const item of [{value:'60'},{enabled:false},{linked:true}]) assert.equal(coverTotal(data(item)).link,null)
  const legacy={...make(preface),titleDesign:design({value:'x'},{legacyPreface:true,legacyBlocks:structuredClone(preface)})}
  const {link}=coverTotal(legacy)
  assert.deepEqual(link.titleDesign.legacyBlocks,link.preface)
  legacy.titleDesign.legacyBlocks=[{content:[{text:'Total marks: 64',marks:null,type:'text'}],type:'paragraph'}]
  assert(coverTotal(legacy).link,'the order of saved details does not matter')
  legacy.titleDesign.legacyBlocks=[]
  assert.equal(coverTotal(legacy).link,null)
})
test('both saved copies of the real test say 64 while their questions add up to 66',()=>{
  for (const name of ['MCR3U Trigonometry Part 1','MCR3U Trigonometry Part 1 - linked labels']) {
    const {assessment}=JSON.parse(readFileSync(new URL(`output/pdf/${name}.qedraft`,import.meta.url),'utf8'))
    for (const section of assessment.sections) for (const question of section.questions) {
      const fill=item=>{item.children||=[];item.allocations||=[];item.children.forEach(fill)}
      fill(question)
    }
    const found=coverTotal(normalizeAssessmentMarks(assessment))
    assert.deepEqual([found.stated,found.total,found.link?.after],[64,66,'/66 marks'],name)
  }
})
