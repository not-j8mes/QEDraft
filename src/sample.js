// The example test. It uses most of what a page can have.
const t=text=>({type:'text',text}),m=latex=>({type:'math',attrs:{latex}})
const p=(...content)=>({type:'paragraph',content:content.map(item=>typeof item==='string'?t(item):item)})
const right=node=>({...node,attrs:{textAlign:'right'}})
const q=(marks,...content)=>({type:'question',attrs:{marks},content})
const parts=(columns,...content)=>({type:'parts',attrs:{columns},content})
const lines=height=>({type:'answerSpace',attrs:{kind:'lines',height}})
export const sample={title:'Functions and trigonometry',page:{header:[['Grade 10 Mathematics'],[],[]],footer:[[{field:'title'}],[],[{field:'page'}]]},doc:{type:'doc',content:[
  {type:'row',content:[p('Name: ________________________'),right(p('Date: __________________'))]},
  {type:'heading',attrs:{level:1,textAlign:'center'},content:[t('Functions and trigonometry')]},
  right(p('Total marks: ',{type:'totalMarks'})),
  p('Show your reasoning. Leave exact answers where possible.'),
  q(null,p('Simplify each expression. State any restrictions.'),parts(2,
    q(3,p(m(String.raw`\frac{2x^2-8}{x-2}`))),
    q(3,p(m(String.raw`\frac{\sqrt{48}}{\sqrt{3}}+\frac{1}{\frac12+\frac13}`)),lines(108)))),
  q(null,p('Consider ',m(String.raw`f(x)=\frac12(x-2)^2-3`),'.'),parts(1,
    q(2,p('State the vertex and axis of symmetry.')),
    q(3,p('Sketch the parabola on the coordinate plane.'),{type:'diagram',attrs:{kind:'Coordinate plane',width:300,height:220,xmin:-5,xmax:5,ymin:-5,ymax:5,step:1,xLabel:'x',yLabel:'y'}}))),
  q(null,p('Use an exact trigonometric ratio.'),parts(1,
    q(null,p('Given ',m(String.raw`\sin\theta=\frac35`),', with ',m(String.raw`0^\circ<\theta<90^\circ`),':'),parts(1,
      q(2,p('Determine ',m(String.raw`\cos\theta`),'.')),
      q(3,p('Verify ',m(String.raw`\sin^2\theta+\cos^2\theta=1`),'.'),lines(180)))))),
  q(4,p('A line passes through ',m('(1,2)'),' and ',m('(5,10)'),'. Find its equation.')),
]}}
