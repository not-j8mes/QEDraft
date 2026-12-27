import {EditorState} from '@tiptap/pm/state'
import {$,element,field,fields} from './dom.js'
import {entries} from './authoring.js'
import {replaceInstructionBlocks} from './preface.js'
import {questionReferences} from './review.js'

const instructionsPart=node=>node.attrs?.qePart==='instructions'

export function findMatches(doc,query) {
  const results=[]
  if (!query) return results
  const expression=new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'giu')
  doc.descendants((node,pos)=>{
    if (!node.isTextblock) return
    // Equations and other objects hold one place each, so positions stay correct around them.
    const content=node.textBetween(0,node.content.size,'','\uFFFC')
    for (const match of content.matchAll(expression)) {
      const end=match.index+match[0].length
      results.push({from:pos+1+match.index,to:pos+1+end,
        before:content.slice(Math.max(0,match.index-24),match.index),text:match[0],after:content.slice(end,end+32)})
    }
    return false
  })
  return results
}

// Every place text can be found, in reading order. Each match says which place it belongs to.
export function searchTest(assessment,schema,query) {
  const places=[]
  const instructions=(assessment.preface||[]).filter(instructionsPart)
  if (instructions.length) places.push({question:null,label:'Instructions',content:{type:'doc',content:instructions}})
  const references=questionReferences(assessment)
  for (const {question} of entries(assessment)) places.push({question,label:references.get(question),content:question.content})
  return places.flatMap((place,order)=>{
    const doc=schema.nodeFromJSON(place.content)
    return findMatches(doc,query).map(match=>({...match,...place,doc,order}))
  })
}

// Replaces the given matches in place and returns the questions that changed.
export function replaceMatches(assessment,matches,replacement) {
  const changed=[]
  for (const order of new Set(matches.map(match=>match.order))) {
    const group=matches.filter(match=>match.order===order)
    const {doc,question}=group[0]
    const tr=EditorState.create({doc}).tr
    for (const {from,to} of [...group].reverse()) tr.insertText(replacement,from,to)
    const content=tr.doc.toJSON()
    if (question) {question.content=content;changed.push(question)}
    else replaceInstructionBlocks(assessment,content.content)
  }
  return changed
}

const count=(number,word)=>`${number} ${word}${number===1?'':'es'}`

export function createFind({getAssessment,getSchema,getSelectedQuestion,showMatch,contentChanged,openDialog,dialogValue}) {
  return function findDialog() {
    let matches=[],current=0
    const content=fields([field('find','Find',''),field('replace','Replace with','')])
    const tools=element('div','modal-tools')
    const status=element('p','find-status','Searches every question, part and the instructions.')
    status.setAttribute('role','status')
    const list=element('div','find-results')
    list.setAttribute('role','group')
    list.setAttribute('aria-label','Matches')
    const button=(label,run)=>{
      const item=element('button','',label)
      item.type='button'
      item.onclick=run
      tools.append(item)
      return item
    }
    const steps=[button('Previous',()=>go(current-1)),button('Next',()=>go(current+1)),button('Replace',replaceOne)]
    const summary=()=>{
      const places=new Set(matches.map(match=>match.order)).size
      return count(matches.length,'match')+` in ${places} ${places===1?'place':'places'}`
    }
    function render(message) {
      const query=dialogValue('find')
      for (const step of steps) step.disabled=!matches.length
      const apply=$('modalApply')
      apply.disabled=!matches.length
      apply.textContent=matches.length ? (dialogValue('replace')?'Replace all ':'Remove all ')+matches.length : 'Replace all'
      status.textContent=message||(matches.length ? `${current+1} of ${summary()} · ${matches[current].label}` :
        query ? 'No matches in this test.' : 'Searches every question, part and the instructions.')
      // A long list adds nothing over Next and Previous, so show the matches around the current one.
      const first=Math.max(0,Math.min(current-3,matches.length-40))
      list.replaceChildren(...matches.slice(first,first+40).map((match,index)=>{
        const row=element('button','find-result')
        row.type='button'
        const text=element('span','',match.before.replaceAll('\uFFFC','□'))
        text.append(element('mark','',match.text),match.after.replaceAll('\uFFFC','□'))
        row.append(element('strong','',match.label),text)
        if (first+index===current) row.setAttribute('aria-current','true')
        row.onclick=()=>go(first+index)
        return row
      }))
      list.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'})
    }
    function go(index,reveal=true) {
      if (!matches.length) return
      current=(index+matches.length)%matches.length
      showMatch(matches[current],reveal)
      render()
    }
    const search=()=>{
      matches=searchTest(getAssessment(),getSchema(),dialogValue('find'))
      if (!matches.length) showMatch(null,false)
    }
    function replaceOne() {
      const match=matches[current]
      if (!match) return
      const replacement=dialogValue('replace')
      contentChanged(replaceMatches(getAssessment(),[match],replacement))
      search()
      const next=matches.findIndex(item=>item.order>match.order || item.order===match.order && item.from>=match.from+replacement.length)
      if (matches.length) go(next<0?0:next)
      else render('Replaced. No more matches.')
    }
    const find=content.querySelector('[name=find]')
    find.oninput=()=>{
      search()
      // Start from the question being edited rather than jumping to the top of the test.
      const from=matches.findIndex(match=>match.question?.id===getSelectedQuestion())
      current=0
      if (matches.length) go(from<0?0:from,false)
      else render()
    }
    content.querySelector('[name=replace]').oninput=()=>render()
    // Enter steps through matches. It must never set off Replace all.
    content.addEventListener('keydown',event=>{
      if (event.key!=='Enter' || !event.target.matches('input')) return
      event.preventDefault()
      if (event.target===find) go(current+(event.shiftKey?-1:1))
      else replaceOne()
    })
    content.append(tools,status,list)
    openDialog('Find and replace',content,()=>{
      if (!matches.length) return false
      const message=`Replaced ${summary()}. Undo reverses them together.`
      contentChanged(replaceMatches(getAssessment(),matches,dialogValue('replace')))
      search()
      current=0
      render(message)
      return false
    },'Replace all')
    if (!content.isConnected) return
    render()
    return true
  }
}
