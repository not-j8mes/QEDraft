import test from 'node:test'
import assert from 'node:assert/strict'
import {Schema} from '@tiptap/pm/model'
import {EditorState,TextSelection} from '@tiptap/pm/state'
import {joinBackward} from '@tiptap/pm/commands'
import {composeAssessment,freshQuestion,freshSection} from './authoring.js'
import {changedRegions,readRegion,readRegions,regionNear,selectionToPage,selectionToPrompt,toPage,toPrompt,wordsWithParts} from './page-regions.js'

const attrs=names=>Object.fromEntries(Object.entries(names).map(([name,value])=>[name,{default:value}]))
const block={textAlign:null,qePart:null,keepWithNext:false}
const atom=(group,names)=>({group,inline:group==='inline',atom:true,attrs:attrs(names)})
const schema=new Schema({
  nodes:{
    doc:{content:'block+'},text:{group:'inline'},
    paragraph:{group:'block',content:'inline*',attrs:attrs(block)},
    heading:{group:'block',content:'inline*',attrs:attrs({level:1,...block})},
    question:{group:'block',content:'block+',attrs:attrs({level:1,start:0,format:'',qeId:'',grouped:false,keep:true})},
    subquestionRow:{group:'block',content:'subquestionCell+',attrs:attrs({weights:[1],columnGap:20,rowGap:8,alignment:'independent',borders:false,separators:false,dividerWeight:1,dividerColor:'#000000'})},
    subquestionCell:{content:'block+',attrs:attrs({start:0,span:1,fraction:1})},
    columns:{group:'block',content:'block+',attrs:attrs({count:2,titleRow:false})},
    assessmentMark:atom('inline',{value:1,format:0,align:'Inline',scope:'Add to total',category:''}),
    totalMarks:atom('inline',{value:null,size:0,bold:false,underline:false}),
    equationInline:atom('inline',{latex:'',display:false}),
    equationBlock:atom('block',{latex:''}),
    workingSpace:atom('block',{kind:'Blank',height:96,qeId:''}),
    pageBreak:atom('block',{}),
  },
  marks:{bold:{}},
})
const line=(...content)=>({type:'paragraph',content:content.map(item=>typeof item==='string'?{type:'text',text:item}:item)})
const ask=(content,rest={})=>Object.assign(freshQuestion({type:'doc',content:[content].flat()}),{marks:3},rest)
const make=(questions,{preface=[],title='',...rest}={})=>({preface,...rest,sections:[{...freshSection(title),questions}]})
const pageOf=(data,open)=>schema.nodeFromJSON(composeAssessment(data,undefined,open))
const promptOf=question=>schema.nodeFromJSON(question.content)
/** The same words, whatever their usual settings are. */
const same=(blocks,question)=>assert.deepEqual(schema.nodeFromJSON({type:'doc',content:blocks}).toJSON(),promptOf(question).toJSON())
const own=(data,doc,id)=>readRegions(doc,data).find(region=>region.kind==='prompt' && region.id===id)
const read=(doc,{kind,from,to})=>readRegion(doc,kind,from,to)
const maths=latex=>({type:'equationInline',attrs:{latex}})

for (const placement of ['right','end','line']) test(`the words of a question come back from the page with its marks ${placement}`,()=>{
  const plain=ask(line('Find x. ')),several=ask([line('Solve ',maths('x=1'),'.'),line('Show your work.')],{work:'Lined',height:96})
  const alone=ask(line(maths('x^2'))),shown=ask([{type:'equationBlock',attrs:{latex:'y=2'}}]),blank=ask({type:'paragraph'}),space=ask([{type:'workingSpace',attrs:{kind:'Lined',height:48}}])
  const data=make([plain,several,alone,shown,blank,space],{markDisplay:[{enabled:true,format:0,placement}]}),doc=pageOf(data)
  for (const question of data.sections[0].questions) same(read(doc,own(data,doc,question.id)),question)
})
test('parts, their directions and a page start of their own all have a region',()=>{
  const part=ask(line('State the vertex.'),{work:'Blank',height:96}),later=ask(line('Sketch it.'),{breakBefore:true})
  const whole=ask(line('Consider this.'),{children:[part,later],marks:null}),bare=ask({type:'paragraph'},{children:[ask(line('Alone'))]})
  const data=make([whole,bare],{title:'Part A'}),doc=pageOf(data),regions=readRegions(doc,data)
  assert.deepEqual(regions.map(({kind,id})=>[kind,id]),[['section',data.sections[0].id],['prompt',whole.id],['prompt',part.id],['prompt',later.id],['prompt',bare.children[0].id]])
  for (const question of [whole,part,later]) same(read(doc,own(data,doc,question.id)),question)
  assert.equal(read(doc,regions[0])[0].text,'Part A')
})
test('empty directions are only on the page while they are being written',()=>{
  const bare=ask({type:'paragraph'},{children:[ask(line('Alone'))]}),data=make([bare])
  assert.equal(own(data,pageOf(data),bare.id),undefined)
  const doc=pageOf(data,new Set([bare.id])),region=own(data,doc,bare.id)
  same(read(doc,region),bare)
  assert.equal(readRegions(doc,data).length,2)
})
test('title lines, lines in one row and the instructions are told apart',()=>{
  const title=text=>({...line(text),attrs:{qePart:'title'}})
  const preface=[{type:'columns',attrs:{count:2,titleRow:true},content:[title('Name:'),title('Date:')]},{type:'heading',attrs:{level:1,qePart:'title'},content:[{type:'text',text:'Quiz'}]},
    {...line('Use a pencil.'),attrs:{qePart:'instructions'}},{...line('Show work.'),attrs:{qePart:'instructions'}}]
  const data=make([ask(line('One'))],{preface}),doc=pageOf(data),regions=readRegions(doc,data)
  assert.deepEqual(regions.map(({kind,first,count,child})=>[kind,first,count,child]),[['title',0,1,0],['title',0,1,1],['title',1,1,-1],['words',2,2,-1],['prompt',0,1,-1]])
  assert.equal(read(doc,regions[2])[0].text,'Quiz')
  assert.deepEqual(read(doc,regions[3]).map(item=>item.content[0].text),['Use a pencil.','Show work.'])
})
test('a new line among the instructions is one of them, and other lines are not',()=>{
  const old=[{...line('Use a pencil.'),attrs:{qePart:'instructions'}},line('Room 12')]
  const next=wordsWithParts([old[0],line('New'),{...line('Room 12'),attrs:{qePart:'title'}}],old)
  assert.deepEqual(next.map(block=>block.attrs.qePart),['instructions','instructions',null])
})

const data=make([ask(line('Find x.'),{work:'Lined',height:96}),ask(line('Find y.'))])
const [first,second]=data.sections[0].questions
const edit=run=>{
  const doc=pageOf(data),state=EditorState.create({doc}),regions=readRegions(doc,data)
  const tr=run(state,regions)
  return {regions,tr,changes:changedRegions(doc,tr.doc,regions,tr.mapping,state.selection.from)}
}
const words=blocks=>blocks.map(item=>(item.content||[]).map(({text})=>text).join(''))
test('typing changes one question',()=>{
  const {regions,tr,changes}=edit((state,[region])=>state.tr.insertText('2',region.to-1))
  assert.deepEqual(changes.map(({region})=>region),[regions[0]])
  assert.deepEqual(words(readRegion(tr.doc,'prompt',changes[0].from,changes[0].to)),['Find x.2'])
})
test('a new line at the end of a question stays in it, before its answer space',()=>{
  const {tr,changes}=edit((state,[region])=>state.tr.split(region.to-1))
  assert.equal(changes[0].region.id,first.id)
  assert.deepEqual(words(readRegion(tr.doc,'prompt',changes[0].from,changes[0].to)),['Find x.',''])
})
test('a question cannot be joined to another, moved or lose its answer space from the keyboard',()=>{
  const doc=pageOf(data),regions=readRegions(doc,data),state=EditorState.create({doc,selection:TextSelection.create(doc,regions[1].from+2)})
  let joined=null
  joinBackward(state,tr=>{joined=tr})
  if (joined?.docChanged) assert.equal(changedRegions(doc,joined.doc,regions,joined.mapping,state.selection.from),null)
  assert.equal(edit((state,[region,next])=>state.tr.delete(region.from+2,next.from+4)).changes,null)
  assert.equal(edit((state,[region])=>state.tr.delete(region.to,region.to+1)).changes,null)
})
test('a question whose words are all deleted keeps an empty line',()=>{
  const {tr,changes}=edit((state,[region])=>state.tr.delete(region.from,region.to))
  assert.deepEqual(readRegion(tr.doc,'prompt',changes[0].from,changes[0].to),[{type:'paragraph'}])
})
test('formatting can go over several questions at once',()=>{
  const {changes}=edit((state,[region,next])=>state.tr.addMark(region.from,next.to,schema.marks.bold.create()))
  assert.deepEqual(changes.map(({region})=>region.id),[first.id,second.id])
})
test('words typed beside an equation on its own line get a line of their own',()=>{
  const shown=ask([{type:'equationBlock',attrs:{latex:'y=2'}}]),test=make([shown]),doc=pageOf(test),[region]=readRegions(doc,test)
  const typed=EditorState.create({doc}).tr.insertText('so',region.to-1)
  const [change]=changedRegions(doc,typed.doc,[region],typed.mapping,region.to-1)
  assert.deepEqual(readRegion(typed.doc,'prompt',change.from,change.to).map(block=>block.type),['equationBlock','paragraph'])
})
test('a place in a question is the same place on the page, and back again',()=>{
  const question=ask([{type:'equationBlock',attrs:{latex:'y=2'}},line('Find x.'),line('Then ',maths('z'),'.')]),test=make([question])
  const doc=pageOf(test),region=own(test,doc,question.id),prompt=promptOf(question)
  prompt.descendants((node,pos)=>{
    if (!node.isText) return
    for (let at=pos;at<=pos+node.nodeSize;at++) {
      const there=toPage(doc,region,prompt,at)
      assert.equal(doc.resolve(there).parent.textContent,prompt.resolve(at).parent.textContent)
      assert.equal(toPrompt(doc,region,prompt,there),at)
    }
  })
  const chosen={type:'node',anchor:0}
  assert.equal(prompt.nodeAt(0).type.name,'equationBlock')
  const onPage=selectionToPage(chosen,doc,region,prompt)
  assert.equal(doc.nodeAt(onPage.anchor).type.name,'equationInline')
  assert.deepEqual(selectionToPrompt(onPage,doc,region,prompt),chosen)
})
test('the nearest region is found between two of them',()=>{
  const doc=pageOf(data),regions=readRegions(doc,data),between=regions[0].to+1
  assert.equal(regionNear(regions,between,1),regions[1])
  assert.equal(regionNear(regions,between,-1),regions[0])
})
