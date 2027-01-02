import assert from 'node:assert/strict'
import {test} from 'node:test'
import {strToU8,zipSync} from 'fflate'
import {build,recognize,takeMarks} from '../edit/recognize.js'
import {cleanDoc} from '../model/file.js'
import {arrange} from './arrange.js'
import {readDocx} from './docx.js'
import {latexOf} from './omml.js'
import {readPage,withoutBands} from './page.js'
import {saidTotal} from './read.js'
import {child,parseXML} from './xml.js'

const found=reading=>recognize(arrange(reading.rows,reading.end),{title:true})
const short=items=>items.map(({kind,words,marks,blocks,beside})=>[kind,words,marks,...(blocks?.map(block=>block.type+(block.attrs?.kind?' '+block.attrs.kind:''))||[]),...(beside?['beside']:[])])
const equation=inside=>latexOf(child(parseXML(`<m:oMath>${inside}</m:oMath>`),'m:oMath')),r=text=>`<m:r><m:t>${text}</m:t></m:r>`
const p=(text,more='')=>`<w:p>${more}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
const word=(body,files={})=>readDocx(zipSync(Object.fromEntries(Object.entries({'word/document.xml':`<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`,...files}).map(([name,text])=>[name,strToU8(text)]))))
const gap=' '.repeat(50),empty=p('').repeat(5)

test('equations of Word become LaTeX',()=>{
  assert.equal(equation(`<m:f><m:num>${r('3x−8')}</m:num><m:den>${r('9')}</m:den></m:f>`),'\\frac{3x-8}{9}')
  assert.equal(equation(`<m:sSup><m:e>${r('4x')}</m:e><m:sup>${r('2')}</m:sup></m:sSup>${r('+𝜃≤π')}`),'4x^{2}+\\theta \\le \\pi')
  assert.equal(equation(`<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${r('75')}</m:e></m:rad>`),'\\sqrt{75}')
  assert.equal(equation(`<m:d><m:dPr><m:begChr m:val="["/><m:endChr m:val="]"/></m:dPr><m:e>${r('x+1')}</m:e></m:d>`),'[x+1]')
  assert.equal(equation(r('x²−log₂8')),'x^{2}-\\log_{2}8')
  assert.equal(equation(r('sinxcosx')),'\\sin x\\cos x')
})
test('a Word document gives its questions, side-by-side parts, room to answer and marks',()=>{
  const items=found(word(p('Name: ______')+p('Unit 2 Test')+p('/ 9 marks')+p('1. Solve. (2m, 3m = 5 marks)')+p(`a) x = 1${gap}b) x = 2`)+empty+p('2a) Why using $5 and $6? (1 mark)')+p('b) How? (3 marks)')))
  assert.deepEqual(short(items),[['skip','Name: ______',null],['title','Unit 2 Test',null],['skip','/ 9 marks',null],['question','Solve.',5],['part','$x = 1$',2,'answerSpace blank'],['part','$x = 2$',3,'answerSpace blank','beside'],['question','',null],['part','Why using $5 and $6?',1],['part','How?',3]])
  const {nodes}=build(items)
  assert.equal(nodes[0].content.at(-1).attrs.columns,2)
  cleanDoc({type:'doc',content:nodes})
})
test('numbers that Word counts itself, tables and deleted words',()=>{
  const numbering='<w:numbering><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2)"/></w:lvl></w:abstractNum><w:num w:numId="4"><w:abstractNumId w:val="1"/></w:num></w:numbering>'
  const item=level=>`<w:pPr><w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="4"/></w:numPr></w:pPr>`,cell=text=>`<w:tc>${p(text)}</w:tc>`
  const items=found(word(p('First',item(0))+p('one',item(1))+p('two',item(1))+p('Second',item(0))+`<w:tbl><w:tr>${cell('x')}${cell('y')}</w:tr><w:tr>${cell('1')}${cell('')}</w:tr></w:tbl><w:p><w:del><w:r><w:t>gone</w:t></w:r></w:del></w:p>`,{'word/numbering.xml':numbering}))
  assert.deepEqual(short(items),[['question','First',null],['part','one',null],['part','two',null],['question','Second',null,'table']])
  assert.deepEqual(items.at(-1).blocks[0].rows,[['x','y'],['1','']])
})
test('files that are not what they say are refused',()=>{
  assert.throws(()=>readDocx(new Uint8Array([80,75,1,2])),/damaged/)
  assert.throws(()=>readDocx(zipSync({'word/other.xml':strToU8('<a/>')})),/not a Word document/)
})
test('a page of a PDF: fractions, powers, columns, lines to write on and tables',()=>{
  const item=(text,x,y,size=12,w=text.length*size*.5)=>({text,x,y,w,size})
  const {rows}=readPage({width:612,height:792,pictures:[],items:[
    item('1.',36,100),item('Simplify. [4 marks]',54,100),
    item('a)',40,150),item('x',60,150),item('2',66,145,8),item('5',82,142),item('12',79,158),
    item('b)',300,151),item('𝑥',320,151),item('ଶ',326,146,8),
    item('2.',36,300),item('Explain.',54,300),
    item('X',60,420),item('Y',160,420),item('1',60,440),
  ],lines:[{x:78,y:147,w:14,h:0},{x:54,y:330,w:400,h:0},{x:54,y:360,w:400,h:0},
    ...[405,425,445].map(y=>({x:50,y,w:200,h:0})),...[50,150,250].map(x=>({x,y:405,w:0,h:40}))]})
  const items=recognize(arrange(rows,460))
  assert.deepEqual(short(items).map(item=>item.slice(0,4)),[['question','Simplify.',4],['part','$x^{2}$ $\\frac{5}{12}$',null,'answerSpace blank'],['part','$x^{2}$',null,'answerSpace blank'],['question','Explain.',null,'answerSpace lines']])
  assert.equal(items.at(-1).blocks[0].attrs.height,48)
  assert.deepEqual(items.at(-1).blocks[1].rows,[['X','Y'],['1','']])
})
test('what every page repeats becomes its header and page number',()=>{
  const row=(text,top)=>({top,bottom:top+12,page:0,segs:[{x:40,w:60,text}]})
  const {pages,bands}=withoutBands([1,2,3].map(number=>({height:792,rows:[row('MCR3U',40),row('Words '+'abc'[number-1],300),row(String(number),750)]})))
  assert.deepEqual(pages.map(page=>page.rows.length),[1,1,1])
  assert.deepEqual([bands.top.length,bands.bottom.length],[1,1])
})
test('marks that are shared out in one pair of brackets',()=>{
  assert.deepEqual(takeMarks('Do it. [6 marks - a) 3, b) 3]'),{text:'Do it.',marks:6,share:[3,3]})
  assert.deepEqual(takeMarks('Do it. (2 marks each = 6 marks)'),{text:'Do it.',marks:6,each:2})
  assert.deepEqual(takeMarks('[Look] at (x, y)'),{text:'[Look] at (x, y)',marks:null})
  for (const text of ['Name: ____    /35','TOTAL: /35','Score: ___ /35','Total: 35 marks','Finance — 35 marks','Quiz    35 points']) assert.equal(saidTotal([{text},{text:'1. Solve 1/2'}]),35,text)
})
test('marks with the question belong to part a) when only its letter is missing',()=>{
  const line=text=>({text})
  const items=recognize([line('1. Graph it. (10 marks)'),line('1b) State the range. (4 marks)')])
  assert.deepEqual(short(items),[['question','',null],['part','Graph it.',10],['part','State the range.',4]])
})
test('questions in two columns are read one after the other, and keep numbers of other kinds',()=>{
  const row=(top,...segs)=>({top,bottom:top+12,page:1,segs:segs.map(([x,text,w=text.length*6])=>({x,w,text}))})
  const items=recognize(arrange([row(50,[40,'Use the facts given in all of the questions that follow here, and show all of your work.',500]),
    row(100,[40,'A1. Write it as a number in',200],[310,'A3. Third (2 marks)']),row(114,[40,'simplest form. (1 mark)']),
    row(200,[40,'A2. Second (1 mark)'],[310,'A4. Fourth (2 marks)']),row(300,[40,'Nothing after this line counts, and it goes right across the page again.',450])],400))
  assert.deepEqual(items.filter(item=>item.kind==='question').map(({words,marks,format})=>[words,marks,format]),[['Write it as a number in simplest form.',1,'A%1.'],['Second',1,'A%1.'],['Third',2,'A%1.'],['Fourth',2,'A%1.']])
  assert.equal(build(items).nodes.find(node=>node.type==='question').attrs.format,'A%1.')
})
test('Roman numbers, and letters that begin again, stay as they were',()=>{
  const kinds=lines=>recognize(lines.map(text=>({text}))).filter(item=>item.kind==='question').map(({words,format,start})=>[words,format,start])
  assert.deepEqual(kinds(['I. One','II. Two','III. Three','IV. Four']),['One','Two','Three','Four'].map(word=>[word,'%I.',undefined]))
  assert.deepEqual(kinds(['A(i) One','A(ii) Two','B(i) Three']),[['One','A(%i)',undefined],['Two','A(%i)',undefined],['Three','B(%i)',1]])
})
test('marks of a whole question after its last part, and marks that are the same for all',()=>{
  const read=lines=>short(recognize(lines.map(text=>({text})))).map(([kind,,marks])=>[kind,marks])
  assert.deepEqual(read(['1. Solve.','a) One. (2)','b) Two. (3)  [5]']),[['question',5],['part',2],['part',3]])
  assert.deepEqual(read(['1. Solve.','a) One','b) Two [4]']),[['question',4],['part',null],['part',null]])
  assert.deepEqual(read(['Each question is worth 1 mark.','1. One','2. Two']),[['words',null],['question',1],['question',1]])
})
test('a drawn grid is for graphing, a triangle keeps its labels, and a root can be a sign with a line',()=>{
  const item=(text,x,y,w=text.length*6)=>({text,x,y,w,size:12}),steps=Array.from({length:9},(_,index)=>index*20)
  const {rows,crops}=readPage({width:612,height:792,pictures:[],items:[item('x',265,182),item('y',178,92),item('√',60,60,8),item('2x+7',68,60),item('= x',96,60),item('C',148,395),item('9 cm',80,450),item('A',88,508)],
    lines:[...steps.map(at=>({x:100,y:100+at,w:160,h:0})),...steps.map(at=>({x:100+at,y:100,w:0,h:160})),{x:68,y:48,w:24,h:0},
      {x:100,y:500,w:180,h:0},{x:100,y:400,w:50,h:100,slant:true},{x:150,y:400,w:130,h:100,slant:true}]})
  assert.deepEqual(rows.map(row=>row.segs[0].block?.attrs?.kind||row.segs[0].block?.type||row.segs[0].text),['\\(\\sqrt{2x+7}\\) = x','axes','crop'])
  assert.ok(crops[0].x<=80 && crops[0].y<=385)
})
test('a title keeps its place when the total is on the same line',()=>{
  const read=lines=>short(recognize(lines,{title:true})).map(([kind,words])=>[kind,words])
  assert.deepEqual(read([{text:'Trigonometry Test    /6 marks'},{text:'1. One'}]),[['title','Trigonometry Test'],['question','One']])
  assert.deepEqual(read([{text:'Calculus',title:true},{text:'MCV4U  /  Quiz 5  /  30 marks'},{text:'1. One'}]).map(([kind])=>kind),['title','skip','question'])
})
