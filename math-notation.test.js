import test from 'node:test'
import assert from 'node:assert/strict'
import {equationIssue,stripMathPlaceholders} from './math-notation.js'

const raw=String.raw
const check=(issue,items)=>{for (const latex of items) assert.equal(equationIssue(latex),issue,JSON.stringify(latex))}

test('finished equations have no issue',()=>check(null,[
  'x','0',raw`\frac12`,raw`\frac{1}{2}`,raw`\frac\pi2`,raw`\frac{1}2`,raw`\dfrac{a}{b}`,raw`\tfrac1{2}`,
  raw`\sqrt2`,raw`\sqrt{x}`,raw`\sqrt[3]{x}`,raw`\sqrt[]{x}`,raw`\sqrt[n^{2}]{\frac{a}{b}}`,
  'x^2','x^{-2}','x_1^{2}',raw`x^\circ`,raw`{}^\circ`,raw`{}^{\circ}`,raw`30{}^\circ`,raw`{}^\prime`,raw`{}_{2}^{3}H`,
  raw`\left\{x\right\}`,raw`\{\frac{1}{2}\}`,raw`a\_b`,raw`\text{a_b ^ c}`,raw`\int_0^{1}x\,\mathrm{d}x`,
  raw`\begin{cases}x+y=7\\2x-y=5\end{cases}`,raw`\begin{bmatrix}1&\\&1\end{bmatrix}`,raw`\left(x\right)^2`,'e^{x^{2}}',
]))
test('a filled box saved by an older version is not a blank',()=>{
  check(null,[raw`\frac{\placeholder{1}}{\placeholder[b]{2}}`,raw`\placeholder{\frac{1}{2}}`,raw`x^{\placeholder{2}}`])
  assert.equal(stripMathPlaceholders(raw`x^{\placeholder{2}}`),'x^{{2}}')
})
test('empty boxes are found however they were saved',()=>check('incomplete',[
  raw`\placeholder{}`,raw`\frac{2}{\placeholder{}}`,raw`\frac{2}{\placeholder[a]{ }}`,raw`\placeholder{\sqrt{\placeholder{}}}`,
  raw`\frac{2}{}`,raw`\frac{}{2}`,raw`\frac{ }{2}`,raw`\frac{{}}{2}`,raw`\dfrac{}{}`,raw`\tfrac2`,raw`\frac`,raw`{\frac{1}}`,
  raw`\sqrt{}`,raw`\sqrt`,raw`\sqrt[3]{}`,raw`1+\sqrt{\frac{1}{}}`,
  'x^{}','x_{}','x^','x_{1}^{}',raw`\left(x^\right)`,raw`\frac{a^{}}{b}`,raw`\begin{cases}x^&1\end{cases}`,
]))
test('blank, unbalanced and overlong input each have their own reason',()=>{
  check('empty',['',' ',undefined,null,'{}'])
  check('unbalanced',[raw`\frac{1}{2`,'x}',raw`\sqrt{\{`,raw`\placeholder{x`])
  check('long',['x'.repeat(10001)])
  check(null,['x'.repeat(10000)])
})
