import assert from 'node:assert/strict'
import test from 'node:test'
import {derive} from '../model/derive.js'
import {clean} from '../model/file.js'
import {build,looksLikeTest,markMaths,pieces,recognize,takeMarks} from './recognize.js'

const short=(source,options)=>recognize(source,options).map(({kind,words,marks})=>`${kind}: ${words}${marks===null?'':` [${marks}]`}`)
const labels=source=>{const {nodes}=build(recognize(source));return [...derive({content:nodes,type:'doc'}).questions.values()].map(({path,marks})=>path+' '+marks)}

test('maths is found in a sentence, and prices, dates, units and words are not',()=>{
  for (const [given,wanted] of [
    ['Solve 2x + 3 = 11 for x.','Solve $2x + 3 = 11$ for x.'],
    ['Simplify (x^2 - 9)/(x + 3).',String.raw`Simplify $\frac{x^{2} - 9}{x + 3}$.`],
    ['Find √(x+1) and x² + 5x − 6 = 0, where x ≥ 0.',String.raw`Find $\sqrt{x+1}$ and $x^{2} + 5x - 6 = 0$, where $x \ge 0$.`],
    ['If θ = 474°, find sin(θ).',String.raw`If $\theta = 474^{\circ}$, find $\sin (\theta)$.`],
    ['Is x = 3 a solution?','Is $x = 3$ a solution?'],['x = 3 y = 4','$x = 3$ $y = 4$'],
    ['It costs $5 and then $10 more.','It costs $5 and then $10 more.'],['A car goes 12 m/s on 1/2/2027.','A car goes 12 m/s on 1/2/2027.'],
    ['Draw the x-axis on pages 3-5 (see 2a).','Draw the x-axis on pages 3-5 (see 2a).'],['Is AB = 5 cm?','Is AB = 5 cm?'],
    [String.raw`Pay $5 for $\frac12$ of it`,String.raw`Pay $5 for $\frac12$ of it`],
  ]) assert.equal(markMaths(given),wanted)
  assert.deepEqual(pieces('$5 for $x^2$'),[{text:'$5 for '},{latex:'x^2'}])
  assert.deepEqual(pieces(String.raw`\$x\$`),[{text:'$x$'}])
})
test('words that begin like a function are not maths, and raised letters are powers',()=>{
  for (const words of ['The total cost is 5','Fill the tank','Mark T / F']) assert.equal(markMaths(words),words)
  assert.equal(markMaths('A = 250(1.08)ᵗ'),'$A = 250(1.08)^{t}$')
  assert.equal(markMaths('(f ∘ g)(x)'),'$(f \\circ g)(x)$')
})
test('marks are taken from the usual places and not from the maths',()=>{
  for (const [line,text,marks] of [['Solve. [3 marks]','Solve.',3],['Solve. (2.5 pts)','Solve.',2.5],['Solve.   (2)','Solve.',2],['Work ____/5','Work',5],['[4] Solve','Solve',4],['Explain. 1 mark','Explain.',1],
    ['Find f(3)','Find f(3)',null],['Plot the 3 points','Plot the 3 points',null],['Simplify 6 /3','Simplify 6 /3',null]]) assert.deepEqual(takeMarks(line),{text,marks})
})
test('questions, parts, choices, sections and a title are told apart',()=>{
  assert.deepEqual(short(`Name: ________  Date: ______
Unit 3: Quadratics
Answer all of these.

Part A: Knowledge
1. Solve it. [2 marks]
2) Which one?
A. one  B. two  C. three
3. Given this, find [4 marks]
a) the first
   i) one
   ii) two
b) the second. It is a long line that goes past the edge of the paper and
so goes on here
(2 marks)`,{title:true}),['skip: Name: ________  Date: ______','title: Unit 3: Quadratics','words: Answer all of these.','section: Part A: Knowledge','question: Solve it. [2]','question: Which one?',
    'choice: one','choice: two','choice: three','question: Given this, find [4]','part: the first','subpart: one','subpart: two','part: the second. It is a long line that goes past the edge of the paper and so goes on here [2]'])
})
test('the letter i is a part after h, and a numeral before ii',()=>{
  const letters='abcdefghij'.split('').map(letter=>`${letter}) ${letter.repeat(3)}`).join('\n')
  assert.ok(recognize('1. All\n'+letters).slice(1).every(item=>item.kind==='part' && !item.note))
  assert.deepEqual(recognize('1. All\ni) one\nii) two').map(item=>item.kind),['question','part','part'])
})
test('numbers and letters that are out of order are kept and said',()=>{
  const items=recognize('1. One\n2. Two\n5. Five\na) x\nc) z')
  assert.deepEqual(items.map(item=>Boolean(item.note)),[false,false,true,false,true])
  assert.equal(recognize('2.5 litres of water\nand 3.5 more').filter(item=>item.kind==='question').length,0)
})
test('what was reviewed becomes a test that can be saved, with marks that add up',()=>{
  const source='1. First [3 marks]\na) x [1 mark]\nb) y [2 marks]\n____________\n____________\n2. Solve x^2 = 4 [5 marks]\nA. 2  B. -2'
  assert.deepEqual(labels(source),['1. 3','1. a) 1','1. b) 2','2. 5'])
  const {nodes}=build(recognize(source)),{doc}=clean({doc:{type:'doc',content:nodes}})
  assert.equal(doc.content[0].attrs.marks,null,'the parts already say it')
  assert.deepEqual({...doc.content[0].content.at(-1).content[1].content.at(-1).attrs},{kind:'lines',height:48})
  assert.equal(doc.content[1].content[0].content[1].attrs.latex,'x^{2} = 4')
  assert.equal(doc.content[1].content[1].attrs.columns,2)
  // Any order that can be chosen in the review makes a test.
  const kinds=['choice','subpart','more','part','words','question','subpart','section','choice','skip','title']
  for (let turn=0;turn<kinds.length;turn++) {
    const {nodes,ids}=build([...kinds.slice(turn),...kinds.slice(0,turn)].map(kind=>({kind:/** @type {any} */(kind),words:'w $x$',marks:1,lines:1,note:''})))
    clean({doc:{type:'doc',content:nodes}})
    assert.equal(ids.length,kinds.length)
  }
})
test('only several questions are offered as a test',()=>{
  assert.equal(looksLikeTest('1. milk\n2. bread\n3. eggs'),false)
  assert.equal(looksLikeTest('1. Solve [2 marks]\n2. Draw [3 marks]'),true)
  assert.equal(looksLikeTest('Just a sentence.'),false)
})
