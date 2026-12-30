export const pageSizes = {Letter:[816,1056],Legal:[816,1344],A4:[793.7,1122.52]}
export const defaultPage = {paper:'Letter', orientation:'Portrait', top:72,right:72,bottom:72,left:72,header:'',footer:'',numbers:false,tab:48}
export const emptyDoc = {type:'doc',content:[{type:'paragraph'}]}
// The fonts offered for a test. Text in a saved test can name others, and keeps them.
export const fonts = ['Arial','Times New Roman','Calibri','Georgia','Cambria']
// The lines a title can have: saved key, label, and the text each starts with.
export const titleSpecs = [
  ['student','Student name','Name: ____________________________'],['date','Date','Date: ____________________________'],
  ['courseCode','Course code',''],['courseName','Course name',''],['assessmentTitle','Test title','Assessment'],
  ['subtitle','Subtitle',''],['className','Class or period',''],['teacher','Teacher name',''],
  ['marks','Total marks',''],['time','Time allowed',''],['calculator','Calculator permission',''],
]
export const categories = ['','Knowledge and Understanding','Thinking','Communication','Application']
export const markFormats = ['[4 marks]','[4]','(4 marks)','/4','(4)']
export function markText({value,format}) {
  return (markFormats[format] || markFormats[0]).replace('4',String(value)).replace(' marks',value===1?' mark':' marks')
}
/** @type {[number,string][]} */
const romanValues = [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']]
function roman(n) {
  let text = ''
  for (const [value,digit] of romanValues) {
    text += digit.repeat(Math.floor(n/value))
    n %= value
  }
  return text
}
function alpha(n) {
  let text = ''
  for (;n>0;n=Math.floor((n-1)/26)) text=String.fromCharCode(97+(n-1)%26)+text
  return text
}
export function numberLabel(number,level,format) {
  return (format || ['%1.','%a)','%i)'][level-1]).replace(/%[1aAiI]/g,key => ({
    '%1':String(number),'%a':alpha(number),'%A':alpha(number).toUpperCase(),
    '%i':roman(number),'%I':roman(number).toUpperCase(),
  })[key])
}
export function assessment(doc) {
  const numbers = [0,0,0], parents = []
  const labels = [], roots = []
  let questionCount = 0, unassigned = 0
  doc.descendants(node => {
    if (node.type.name === 'question') {
      const level = [1,2,3].includes(node.attrs.level) ? node.attrs.level : 1
      const start = Number.isInteger(node.attrs.start) && node.attrs.start>0 && node.attrs.start<=9999 ? node.attrs.start : 0
      const format = typeof node.attrs.format==='string' ? node.attrs.format.slice(0,40) : ''
      const index = level - 1
      numbers[index] = start || numbers[index]+1
      numbers.fill(0,index+1)
      parents.length = index
      const group = {marks:0, override:null, children:[]}
      const parent = parents.slice().reverse().find(Boolean)
      ;(parent ? parent.children : roots).push(group)
      parents[index]=group
      if (level===1) questionCount++
      const number = numbers[index]
      labels.push(numberLabel(number,level,format))
    }
    if (node.type.name === 'assessmentMark') {
      const group = parents.slice().reverse().find(Boolean)
      const value = Number.isFinite(node.attrs.value) ? Math.max(0,node.attrs.value) : 0
      if (!group) unassigned += value
      else if (node.attrs.scope === 'Question total') group.override=value
      else group.marks += value
    }
  })
  const totalFor = group => group.override ?? group.marks + group.children.reduce((sum,child)=>sum+totalFor(child),0)
  const total = unassigned + roots.reduce((sum,group)=>sum+totalFor(group),0)
  return {labels,questionCount,total:Number(total.toFixed(6))}
}

/** @type {[string,string,number,number,number][]} */
export const printStyleFields = [
  ['mathScale','Size of equations (% of the text)',112,80,180],
  ['labelWidth','Room for question numbers (em)',2.35,1.5,8],
  ['partLabelWidth','Room for part letters (em)',1.85,1.25,8],
  ['levelIndent','Extra indent for smaller parts (em)',.45,0,4],
  ['titleLineGap','Space between title lines (pt)',2.25,0,36],
  ['runningGap','Space kept free beside headers and footers (pt)',9,4,48],
  ['titleGap','Space after title (pt)',7.5,0,72],
  ['instructionsGap','Space after instructions (pt)',10.5,0,72],
  ['questionGap','Space between questions (pt)',10.5,0,72],
  ['subquestionGap','Space between parts (pt)',6,0,72],
  ['mathGap','Space around equations on their own line (pt)',3.75,0,48],
  ['graphicGap','Space around graphs and diagrams (pt)',5.25,0,48],
]
export function cleanPrintStyle(style) {
  return Object.fromEntries(printStyleFields.map(([key,,fallback,min,max])=>[
    key,Number.isFinite(style?.[key])?Math.max(min,Math.min(max,style[key])):fallback,
  ]))
}
