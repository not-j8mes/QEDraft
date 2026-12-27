import test from 'node:test'
import assert from 'node:assert/strict'
import {applyHeadingTemplate,copyName,describeCover,designFits,dropStaleDesign,extraBlocks,readInstructions,replaceInstructionBlocks,writeInstructions} from './preface.js'

const text=(value,...marks)=>({type:'text',text:value,...(marks.length?{marks:marks.map(type=>({type}))}:{})})
const line=(content,attrs={})=>({type:'paragraph',attrs:{qePart:'instructions',...attrs},...(content.length?{content}:{})})
const title=(value,type='heading')=>({type,attrs:{qePart:'title'},content:[text(value)]})
const words=node=>node.text||(node.content||[]).map(words).join('')
const design=(value,extra={})=>({layout:'Classic',items:[{key:'student',value:'Name:',enabled:true},{key:'assessmentTitle',value,enabled:true}],...extra})

test('reads the printed instructions, not an older copy of them',()=>{
  const assessment={preface:[title('Quiz'),line([text('Use pencil.')])],titleFields:{instructions:'Use ink.'}}
  assert.equal(readInstructions(assessment).text,'Use pencil.')
  assert.equal(readInstructions({preface:[title('Quiz')],titleFields:{instructions:'Use ink.'}}).text,'Use ink.')
  assert.equal(readInstructions({preface:[]}).text,'')
})
test('replaced blocks update every older copy',()=>{
  const untagged={type:'paragraph',attrs:{},content:[text('Use ink.')]}
  const note={type:'paragraph',content:[text('Room 12')]}
  const assessment={preface:[title('Quiz'),line([text('Use ink.')])],titleFields:{instructions:'Use ink.'},
    titleDesign:design('Quiz',{legacyBlocks:[title('Quiz'),untagged,note]})}
  replaceInstructionBlocks(assessment,[line([text('Use pencil.')])])
  assert.equal(readInstructions(assessment).text,'Use pencil.')
  assert.equal(assessment.titleFields.instructions,'Use pencil.')
  assert.deepEqual(assessment.titleDesign.legacyBlocks.map(words),['Quiz','Use pencil.','Room 12'])
})
test('lines that stay the same keep their formatting, equations and order',()=>{
  const rich=line([text('Show '),text('all','bold'),text(' work.')])
  const maths=line([text('Use '),{type:'equationInline',attrs:{latex:'\\pi'}}])
  const assessment={preface:[title('Quiz'),line([text('Use ink.')]),rich,maths],titleFields:{}}
  assert.deepEqual(writeInstructions(assessment,'Use pencil.\nShow all work.\nUse '),{changed:true,flattens:false})
  assert.deepEqual(assessment.preface.slice(2),[rich,maths])
  assert.equal(words(assessment.preface[1]),'Use pencil.')
  writeInstructions(assessment,'Use pencil.\nCheck it.\nShow all work.\nUse ')
  assert.deepEqual(assessment.preface.map(words),['Quiz','Use pencil.','Check it.','Show all work.','Use '])
  assert.equal(assessment.preface[3],rich)
  assert.equal(assessment.titleFields.instructions,'Use pencil.\nCheck it.\nShow all work.\nUse ')
})
test('a line with one look keeps it when its words change',()=>{
  const assessment={preface:[line([text('Use ink.','bold')],{textAlign:'center'})]}
  assert.equal(writeInstructions(assessment,'Use pencil.').flattens,false)
  assert.deepEqual(assessment.preface,[line([text('Use pencil.','bold')],{textAlign:'center'})])
})
test('text that would lose formatting is not changed until that is accepted',()=>{
  const assessment={preface:[line([text('Show '),text('all','bold')])],titleFields:{instructions:'Show all'}}
  const before=structuredClone(assessment)
  assert.deepEqual(writeInstructions(assessment,'Show some'),{changed:false,flattens:true})
  assert.deepEqual(assessment,before)
  assert.deepEqual(writeInstructions(assessment,'Show some',{flatten:true}),{changed:true,flattens:true})
  assert.deepEqual(assessment.preface,[line([text('Show some')])])
})
test('instructions can be emptied, started again and left untouched',()=>{
  const assessment={preface:[title('Quiz'),line([text('Use ink.')])]}
  assert.equal(writeInstructions(assessment,'Use ink.').changed,false)
  writeInstructions(assessment,'')
  assert.deepEqual(assessment.preface.map(words),['Quiz'])
  writeInstructions(assessment,'One.\n\nTwo.')
  assert.deepEqual(assessment.preface.map(words),['Quiz','One.','','Two.'])
  assert(assessment.preface.slice(1).every(block=>block.attrs.qePart==='instructions'))
})
test('a design that no longer describes the cover is dropped',()=>{
  const typed={type:'heading',content:[text('Unit test')]}
  assert.equal(designFits(design('Friday quiz'),[title('Friday quiz')]),true)
  assert.equal(designFits(design('Friday quiz'),[typed]),false)
  assert.equal(designFits(design('Friday quiz',{legacyPreface:true}),[typed]),true)
  // A course code can share the heading, and a new cover can still be empty.
  assert.equal(designFits(design('Friday quiz'),[title('MCR3U  ·  Friday quiz')]),true)
  assert.equal(designFits(design('Friday quiz'),[]),true)
  const assessment={preface:[typed],titleDesign:design('Friday quiz')}
  assert.equal(dropStaleDesign(assessment),true)
  assert.equal('titleDesign' in assessment,false)
  assert.equal(dropStaleDesign(assessment),false)
})
test('finds the lines a design did not make',()=>{
  const note={type:'paragraph',content:[text('Room 12')]}
  const row={type:'columns',attrs:{titleRow:true},content:[title('Name:','paragraph'),title('Date:','paragraph')]}
  assert.deepEqual(extraBlocks([row,title('Quiz'),note,line([text('Use ink.')])]),[note])
})
test('a saved heading brings its own settings and leaves nothing of the old ones',()=>{
  const old=()=>({preface:[title('Old'),line([text('Use ink.')])],titleDesign:design('Old'),titleFields:{assessmentTitle:'Old',courseCode:'MCR3U',instructions:'Use ink.'}})
  const plain=old()
  applyHeadingTemplate(plain,{content:[title('New')]})
  assert.deepEqual(describeCover(plain.preface),{title:'New',instructions:'Use ink.'})
  assert.equal(plain.titleDesign,undefined)
  assert.deepEqual(plain.titleFields,{assessmentTitle:'New',instructions:'Use ink.'})
  const template={content:[title('New'),line([text('Use pencil.')])],design:design('New',{legacyBlocks:[title('Older')]})}
  const kept=structuredClone(template)
  const designed=old()
  applyHeadingTemplate(designed,template)
  assert.deepEqual(describeCover(designed.preface),{title:'New',instructions:'Use pencil.'})
  assert.deepEqual(designed.titleDesign,design('New'))
  assert.deepEqual(designed.titleFields,{student:'Name:',assessmentTitle:'New',instructions:'Use pencil.'})
  designed.preface[0].content[0].text='Changed'
  assert.deepEqual(template,kept)
})
test('describes a cover in words, with a gap for a total that is worked out',()=>{
  const total={type:'paragraph',attrs:{qePart:'title'},content:[text('Total marks: '),{type:'totalMarks'}]}
  assert.deepEqual(describeCover([title('Quiz'),total,line([text('Use  ink.')])]),{title:'Quiz · Total marks: …',instructions:'Use ink.'})
})
test('a copy gets the first free number',()=>{
  assert.equal(copyName('Quiz',[]),'Quiz')
  assert.equal(copyName('Quiz',['Quiz','Quiz 2']),'Quiz 3')
})
