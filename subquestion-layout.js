export const layoutPresets=[
  ['stacked','One under another'],['two','Two columns'],['three','Three columns'],['four','Four columns'],
  ['two-full','Two columns, then full width'],['full-two','Full width, then two columns'],['custom','Your own'],
]
const counts={stacked:1,two:2,three:3,four:4,'two-full':2,'full-two':2}
const clamp=(value,min,max,fallback)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback
export const cleanDividerColor=color=>/^#[0-9a-f]{6}$/i.test(color)?color:'#000000'
export function cleanSubquestionLayout(value) {
  const raw=value||{}
  const preset=layoutPresets.some(([id])=>id===raw.preset)?raw.preset:'stacked'
  const columns=counts[preset]||Math.trunc(clamp(raw.columns,1,4,2))
  const weights=Array.from({length:columns},(_,index)=>clamp(raw.weights?.[index],.1,20,1))
  return {preset,columns,weights,columnGap:clamp(raw.columnGap,0,64,20),rowGap:clamp(raw.rowGap,0,96,8),
    alignment:raw.alignment==='equal'?'equal':'independent',borders:raw.borders===true,separators:raw.separators===true,
    dividerWeight:clamp(raw.dividerWeight,.25,8,1),dividerColor:cleanDividerColor(raw.dividerColor)}
}
export function cleanSubquestionCell(value) {
  return {span:value?.span==='full'?'full':Math.trunc(clamp(value?.span,1,4,1)),newRow:value?.newRow===true}
}
export function effectiveLayout(question,defaults) {
  if (question.subquestionLayout) return cleanSubquestionLayout(question.subquestionLayout)
  if (question.columns>1) return cleanSubquestionLayout({preset:layoutPresets[question.columns-1]?.[0]})
  return cleanSubquestionLayout(defaults)
}
export function planSubquestions(question,defaults) {
  const layout=effectiveLayout(question,defaults)
  const rows=[]
  let cells=[],used=0,breakBefore=false
  const close=()=>{
    if (cells.length) rows.push({cells,breakBefore})
    cells=[];used=0;breakBefore=false
  }
  question.children.forEach((child,index)=>{
    const config=layout.preset==='custom'?cleanSubquestionCell(child.subquestionCell):{}
    const full=config.span==='full'||(layout.preset==='two-full'&&index===2)||(layout.preset==='full-two'&&index===0)
    const span=full?layout.columns:Math.min(config.span||1,layout.columns)
    if (child.breakBefore || config.newRow || used+span>layout.columns) close()
    if (child.breakBefore) breakBefore=true
    cells.push({question:child,start:used,span})
    used+=span
    if (used===layout.columns) close()
  })
  close()
  return {...layout,rows}
}
export function cellFraction(weights,start,span) {
  return weights.slice(start,start+span).reduce((a,b)=>a+b,0)/weights.reduce((a,b)=>a+b,0)
}
