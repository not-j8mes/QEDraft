const text=(text,marks)=>({type:'text',text,...(marks ? {marks} : {})})
const paragraph=(...items)=>({type:'paragraph',content:items.map(item=>typeof item==='string'?text(item):item)})
const equation=latex=>({type:'equationInline',attrs:{latex}})
const mark=(value,scope='Add to total')=>({type:'assessmentMark',attrs:{value,scope,align:'Right margin'}})
const question=(level,...content)=>({type:'question',attrs:{level},content})
const space=(kind,height)=>({type:'workingSpace',attrs:{kind,height}})
export const sample={
  title:'Functions and trigonometry',
  page:{header:'Grade 10 Mathematics',footer:'Functions and trigonometry',numbers:true},
  doc:{type:'doc',content:[
    {type:'columns',attrs:{count:2,titleRow:true},content:[
      paragraph('Name: ____________________________'),
      {...paragraph('Date: ____________________________'),attrs:{textAlign:'right'}},
    ]},
    {type:'heading',attrs:{level:1,textAlign:'center'},content:[text('Functions and trigonometry')]},
    {...paragraph('Total marks: ',{type:'totalMarks'}),attrs:{textAlign:'right'}},
    {...paragraph('Show your reasoning. Leave exact answers where possible.'),attrs:{qePart:'instructions'}},
    question(1,paragraph('Simplify each expression. State any restrictions.')),
    {type:'columns',attrs:{count:2},content:[
      question(2,paragraph(equation(String.raw`\frac{2x^2-8}{x-2}`),mark(3))),
      question(2,paragraph(equation(String.raw`\frac{\sqrt{48}}{\sqrt{3}}+\frac{1}{\frac12+\frac13}`),mark(3))),
    ]},
    space('Lined',108),
    question(1,paragraph('Consider ',equation(String.raw`f(x)=\frac12(x-2)^2-3`),'.')),
    question(2,paragraph('State the vertex and axis of symmetry.',mark(2))),
    question(2,paragraph('Sketch the parabola on the coordinate plane.',mark(3))),
    {type:'diagram',attrs:{kind:'Coordinate plane',width:300,height:220}},
    {type:'pageBreak'},
    question(1,paragraph('Use an exact trigonometric ratio.')),
    question(2,paragraph('Given ',equation(String.raw`\sin\theta=\frac35`),', with ',equation(String.raw`0^\circ<\theta<90^\circ`),':')),
    question(3,paragraph('Determine ',equation(String.raw`\cos\theta`),'.',mark(2))),
    question(3,paragraph('Verify ',equation(String.raw`\sin^2\theta+\cos^2\theta=1`),'.',mark(3))),
    space('Lined',180),
    question(1,paragraph('A line passes through ',equation('(1,2)'), ' and ',equation('(5,10)'),'. Find its equation.',mark(4))),
    space('Blank',180),
  ]},
}
