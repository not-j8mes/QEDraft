const latex=String.raw

export const quickMath=[
  {id:'fraction',label:'Fraction',code:latex`\frac{#@}{#?}`,preview:latex`\frac{a}{b}`},
  {id:'power',label:'Exponent',code:latex`{#@}^{#?}`,preview:latex`x^{n}`},
  {id:'sqrt',label:'Radical',code:latex`\sqrt{#@}`,preview:latex`\sqrt{x}`},
  {id:'subscript',label:'Subscript',code:latex`{#@}_{#?}`,preview:latex`x_{n}`},
  {id:'brackets',label:'Brackets',code:latex`\left(#@\right)`,preview:'(x)'},
  {id:'absolute',label:'Absolute value',code:latex`\left|#@\right|`,preview:'|x|'},
  {id:'answerbox',label:'Box for an answer',code:latex`\boxed{\phantom{00}}`},
]

// `text` is for a sign every keyboard font has, so it goes into a sentence as an ordinary letter.
const symbols=items=>items.map(([label,code,text])=>({id:code,label,code,symbol:true,...(text?{text}:{})}))

export const symbolGroups={
  'Operators':symbols([
    ['Plus','+'],['Minus','-'],['Multiply',latex`\times`],['Multiplication dot',latex`\cdot`],
    ['Divide',latex`\div`],['Plus or minus',latex`\pm`],['Minus or plus',latex`\mp`],['Factorial','!'],
  ]),
  'Greek letters':symbols([
    ['Alpha',latex`\alpha`],['Beta',latex`\beta`],['Gamma',latex`\gamma`],['Delta',latex`\delta`],
    ['Epsilon',latex`\epsilon`],['Theta',latex`\theta`],['Lambda',latex`\lambda`],['Mu',latex`\mu`],
    ['Pi',latex`\pi`],['Rho',latex`\rho`],['Sigma',latex`\sigma`],['Phi',latex`\phi`],
    ['Omega',latex`\omega`],['Capital delta',latex`\Delta`],['Capital sigma',latex`\Sigma`],['Capital omega',latex`\Omega`],
  ]),
  'Relations and inequalities':symbols([
    ['Equals','='],['Not equal',latex`\ne`],['Less than','<'],['Greater than','>'],
    ['Less than or equal',latex`\le`],['Greater than or equal',latex`\ge`],
    ['Approximately equal',latex`\approx`],['Equivalent',latex`\equiv`],['Proportional to',latex`\propto`],
  ]),
  'Trigonometric notation':symbols([
    ['Sine',latex`\sin`],['Cosine',latex`\cos`],['Tangent',latex`\tan`],['Cosecant',latex`\csc`],
    ['Secant',latex`\sec`],['Cotangent',latex`\cot`],['Degree sign',latex`{}^\circ`,'°'],
  ]),
  'Geometry':symbols([
    ['Angle',latex`\angle`],['Triangle',latex`\triangle`],['Parallel',latex`\parallel`],
    ['Perpendicular',latex`\perp`],['Congruent',latex`\cong`],['Similar',latex`\sim`],
  ]),
  'Sets':symbols([
    ['Element of',latex`\in`],['Not an element of',latex`\notin`],['Subset',latex`\subset`],
    ['Subset or equal',latex`\subseteq`],['Union',latex`\cup`],['Intersection',latex`\cap`],
    ['Empty set',latex`\varnothing`],['Real numbers',latex`\mathbb{R}`],['Integers',latex`\mathbb{Z}`],
    ['Natural numbers',latex`\mathbb{N}`],
  ]),
  'Calculus':symbols([
    ['Infinity',latex`\infty`],['Partial derivative',latex`\partial`],['Prime',latex`{}^\prime`],
    ['Integral sign',latex`\int`],['Summation sign',latex`\sum`],['Right arrow',latex`\to`],
  ]),
  'Other symbols':symbols([
    ['Ellipsis',latex`\ldots`],['Therefore',latex`\therefore`],['Because',latex`\because`],
    ['For all',latex`\forall`],['There exists',latex`\exists`],['Implies',latex`\Rightarrow`],
  ]),
}

const structures=(group,items)=>items.map(([label,code,preview],index)=>({id:group+'-'+index,label,code,preview}))
export const structureGroups=Object.fromEntries(Object.entries({
  'Algebra':[
    ['Absolute value',latex`\left|#@\right|`],['Square brackets',latex`\left[#@\right]`],
    ['Indexed root',latex`\sqrt[#?]{#@}`],['Quadratic formula',latex`\frac{-b\pm\sqrt{b^2-4ac}}{2a}`],
  ],
  'Trigonometry':[
    ['Sine of an angle',latex`\sin\left(#@\right)`],['Cosine of an angle',latex`\cos\left(#@\right)`],
    ['Tangent of an angle',latex`\tan\left(#@\right)`],['Inverse sine',latex`\arcsin\left(#@\right)`],
  ],
  'Logarithms':[
    ['Logarithm with base',latex`\log_{#?}\left(#@\right)`],['Natural logarithm',latex`\ln\left(#@\right)`],
    ['Exponential function',latex`e^{#@}`],
  ],
  'Inequalities':[
    ['Less than or equal expression',latex`#@\le #?`],['Greater than or equal expression',latex`#@\ge #?`],
    ['Compound inequality',latex`#? < #@ \le #?`],
  ],
  'Calculus':[
    ['Definite integral',latex`\int_{#?}^{#?}#@\,\mathrm{d}x`],['Derivative',latex`\frac{\mathrm{d}}{\mathrm{d}x}\left(#@\right)`],
    ['Limit',latex`\lim_{x\to #?} #@`],['Sum',latex`\sum_{#?}^{#?}#@`],
  ],
  'Matrices and vectors':[
    ['Two by two matrix',latex`\begin{bmatrix}#?&#?\\#?&#?\end{bmatrix}`],
    ['Column vector',latex`\begin{pmatrix}#?\\#?\end{pmatrix}`],['Vector arrow',latex`\vec{#@}`],
  ],
  'Systems of equations':[
    ['Two-equation system',latex`\begin{cases}#@=#?\\#?=#?\end{cases}`],
    ['Three-equation system',latex`\begin{cases}#@=#?\\#?=#?\\#?=#?\end{cases}`],
  ],
  'Piecewise functions':[
    ['Two cases',latex`\begin{cases}#@&#?\\#?&#?\end{cases}`],
    ['Three cases',latex`\begin{cases}#@&#?\\#?&#?\\#?&#?\end{cases}`],
  ],
  'Sets and intervals':[
    ['Set braces',latex`\left\{#@\right\}`],['Open interval',latex`\left(#@,#?\right)`],
    ['Closed interval',latex`\left[#@,#?\right]`],['Right-open interval',latex`\left[#@,#?\right)`],
  ],
}).map(([group,items])=>[group,structures(group,items)]))

export const mathShortcuts={
  sqrt:latex`\sqrt{#?}`,pi:latex`\pi`,theta:latex`\theta`,
  sin:latex`\sin`,cos:latex`\cos`,tan:latex`\tan`,
  '<=':latex`\le`,'>=':latex`\ge`,'!=':latex`\ne`,'+-':latex`\pm`,'*':latex`\times`,
}

// Other words teachers use for the same notation.
const otherNames={
  fraction:'divide over ratio quotient half',power:'power superscript squared cubed index to the',
  sqrt:'square root surd',subscript:'index sequence',brackets:'parentheses round',absolute:'modulus magnitude',
  [latex`\times`]:'times',[latex`\cdot`]:'times product',[latex`\div`]:'division over',[latex`\le`]:'at most <=',[latex`\ge`]:'at least >=',
  [latex`\ne`]:'!=',[latex`\pm`]:'+-',[latex`\approx`]:'about roughly',[latex`{}^\circ`]:'temperature angle',
  'Algebra-0':'modulus magnitude','Algebra-2':'cube root nth root','Logarithms-0':'log','Logarithms-1':'ln log',
  'Calculus-0':'area','Calculus-1':'differentiate','Calculus-3':'sigma series','Matrices and vectors-0':'grid array',
}
const catalogue=[...quickMath,...Object.values(structureGroups).flat(),...Object.values(symbolGroups).flat()]
// Every word typed must match the name, another name for it, or its LaTeX. Names that start with the words come first.
export function searchMath(query) {
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const found=catalogue.map(item=>{
    const label=item.label.toLowerCase()
    const names=[label,otherNames[item.id]||'']
    const all=[...names,item.code.toLowerCase()].join(' ')
    if (!words.every(word=>all.includes(word))) return null
    const starts=words.every(word=>names.some(name=>name.split(' ').some(part=>part.startsWith(word))))
    return {item,rank:label.startsWith(words[0])?0:starts?1:2}
  }).filter(Boolean)
  const seen=new Set()
  return found.sort((a,b)=>a.rank-b.rank).map(({item})=>item)
    .filter(item=>!seen.has(item.code) && seen.add(item.code))
}
