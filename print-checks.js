import {indexQuestions} from './question-order.js'
import {testIssues} from './review.js'

const severe=80
const elsewhere='Title or instructions'
const many=(count,one,more)=>count===1?one:more.replace('#',String(count))
const assetMessages={
  hidden:count=>many(count,'A picture from another website is hidden.','# pictures from other websites are hidden.'),
  picture:count=>many(count,'A picture could not be loaded.','# pictures could not be loaded.'),
  diagram:count=>many(count,'A diagram could not be drawn.','# diagrams could not be drawn.'),
  math:count=>many(count,'An equation could not be shown.','# equations could not be shown.'),
}
const sides={left:'the left margin',right:'the right margin',top:'the top margin',bottom:'the bottom margin'}

/**
 * One place where something can be put right.
 * @typedef {{questionId?:string,setup?:string,field?:string,occurrence?:number}} Target
 * @typedef {{kind:string,severity:'warning'|'suggestion',questionId:string|null,reference:string,page:number|null,message:string,
 *   target:Target|null,canContinue?:boolean,canLink?:boolean,tooTall?:boolean}} PrintCheck
 * @typedef {{type:'hidden'|'picture'|'diagram'|'math',questionId:string|null,occurrence:number}} AssetProblem
 */

/** The first page that shows a question. */
export const pageOf=(snapshot,questionId)=>snapshot?.pages.find(page=>page.questions.includes(questionId))?.page??null

/**
 * Everything worth a look before printing, in the order a reader meets it. The layout, picture and edge results are
 * only passed in once the pages have been prepared, so without them this lists what the test itself shows.
 * @param {{assessment:any,snapshot?:any,assets?:AssetProblem[],edges?:{page:number,side:string,questionId:string|null}[]}} input
 * @param {ReturnType<typeof indexQuestions>} [index]
 * @returns {PrintCheck[]}
 */
export function printChecks({assessment,snapshot=null,assets=[],edges=[]},index=indexQuestions(assessment)) {
  const {rows,byId}=index
  const place=new Map(rows.map((row,index)=>[row.id,index]))
  const seen=new Set()
  /** @type {PrintCheck[]} */
  const records=[]
  const name=id=>byId.get(id)?.path||elsewhere
  const add=record=>{
    const {questionId,page,target}=record
    const key=JSON.stringify([record.kind,questionId,target?.setup,target?.occurrence,record.kind==='edge'||record.kind==='continues'?page:null,
      record.kind==='edge'?record.message:null])
    if (seen.has(key)) return
    seen.add(key)
    records.push(record)
  }
  for (const {question,setup,reference,kind,message,occurrence,canContinue,canLink} of testIssues(assessment,index)) {
    const questionId=question?.id??null
    const field={marks:'marks',number:'numberingChoice',equation:'equation',prompt:'prompt'}[kind]
    add({kind,severity:'warning',questionId,reference,message,page:questionId?pageOf(snapshot,questionId):kind==='empty'?null:snapshot?1:null,
      target:questionId?{questionId,field,occurrence}:setup?{setup,occurrence}:null,
      ...(canContinue?{canContinue}:{}),...(canLink?{canLink}:{})})
  }
  // Several pictures of one question make one line, which opens the first of them.
  const grouped=new Map()
  for (const asset of assets) {
    const key=asset.type+':'+(asset.questionId||'')
    if (!grouped.has(key)) grouped.set(key,[])
    if (!grouped.get(key).some(item=>item.occurrence===asset.occurrence)) grouped.get(key).push(asset)
  }
  for (const items of grouped.values()) {
    const {type,questionId,occurrence}=items[0]
    add({kind:type,severity:'warning',questionId,reference:name(questionId),message:assetMessages[type](items.length),
      page:questionId?pageOf(snapshot,questionId):1,
      target:questionId?{questionId,field:type==='math'?'equation':type==='diagram'?'diagram':'image',occurrence}:{setup:'title'}})
  }
  for (const {page,questionId,percent,occurrence} of snapshot?.fits||[]) {
    const small=percent<severe
    add({kind:'fit',severity:small?'warning':'suggestion',questionId,reference:name(questionId),page,
      message:`An equation is reduced to ${percent}% to fit.`+(small?' Put it on its own line, or in a wider column.':''),
      target:questionId?{questionId,field:'equation',occurrence}:{setup:'title'}})
  }
  for (const {page,side,questionId} of edges) add({kind:'edge',severity:'warning',questionId,reference:name(questionId),page,
    message:`Something reaches past ${sides[side]}.`,target:questionId?{questionId}:{setup:'layout'}})
  const rowPages=new Set()
  for (const {page,questionId} of (snapshot?.pages||[]).flatMap(page=>page.splitRows.map(questionId=>({page:page.page,questionId})))) {
    rowPages.add(byId.get(questionId)?.root.id+':'+page)
    add({kind:'continues',severity:'suggestion',questionId,reference:name(questionId),page,
      message:`Parts placed side by side continue on page ${page}.`,target:questionId?{questionId,field:'layout'}:null})
  }
  for (const page of snapshot?.pages||[]) for (const questionId of page.continues) {
    if (byId.get(questionId)?.parent || rowPages.has(questionId+':'+page.page)) continue
    const tall=snapshot.shorts?.find(item=>item.tall && item.questionId===questionId)
    add({kind:'continues',severity:'suggestion',questionId,reference:name(questionId),page:page.page,
      message:`Continues on page ${page.page}.`+(tall?` It is ${Math.max(.01,Math.ceil(tall.short/.96)/100)} in too tall for one page.`:''),target:{questionId,field:'breakBefore'},...(tall?{tooTall:true}:{})})
  }
  const order=record=>record.questionId===null?-1:place.get(record.questionId)??rows.length
  return records.map((record,index)=>({record,index})).sort((a,b)=>
    (a.record.page??0)-(b.record.page??0) || order(a.record)-order(b.record) || a.index-b.index).map(({record})=>record)
}
