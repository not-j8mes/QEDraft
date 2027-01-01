import {$,element} from './dom.js'
import {formatMarks,coveredParts,markIssue,questionMarks} from './authoring.js'
import {emptyPrompt} from './review.js'
import {renderMath,mathRuntime,loadMath} from './math-runtime.js'
import {ChevronDown,ChevronRight,GripVertical,MoreHorizontal} from 'lucide'

export function questionText(question,schema) {
  const doc=schema.nodeFromJSON(question.content)
  // A space between paragraphs, so the last word of one never runs into the first of the next.
  const text=doc.textBetween(0,doc.content.size,' ').trim().replace(/\s+/g,' ')
  if (text) return text.slice(0,75)
  let label=''
  doc.descendants(node=>{
    if (!label && ['equationInline','equationBlock'].includes(node.type.name)) {
      const expression=node.attrs.latex.replace(/\\(left|right)\b/g,'').replace(/\\times/g,'×').replace(/\\theta/g,'θ')
      label='Equation: '+expression
    }
    if (!label && node.type.name==='diagram') label=node.attrs.label||node.attrs.kind
    if (!label && node.type.name==='image') label=node.attrs.alt?.trim()||'Picture'
  })
  return label.slice(0,75)||(question.children.length?'Question with parts':'Empty question')
}
// A long rule to write on would push everything after it out of sight in the list.
const shortRules=text=>text.replace(/_{4,}/g,'___')
export function presentQuestion(container,question,schema) {
  const doc=schema.nodeFromJSON(question.content)
  let remaining=75, hasText=false, firstExpression=''
  const pieces=[]
  doc.descendants(node=>{
    if (remaining<=0) return false
    if (node.isTextblock && pieces.length) pieces.push(document.createTextNode(' '))
    if (node.isText) {
      const text=shortRules(node.text.replace(/\s+/g,' ')).slice(0,remaining)
      if (text.trim()) hasText=true
      const equation=pieces.at(-1)
      const punctuation=equation?.classList?.contains('outline-equation-unit') && text.match(/^[)\]}.,;:!?]+/)
      if (punctuation) equation.append(document.createTextNode(punctuation[0]))
      pieces.push(document.createTextNode(punctuation ? text.slice(punctuation[0].length) : text))
      remaining-=text.length
    } else if (['equationInline','equationBlock'].includes(node.type.name)&&node.attrs.latex) {
      firstExpression ||= node.attrs.latex
      remaining-=Math.min(30,node.attrs.latex.length)
      const math=element('span','outline-equation')
      math.setAttribute('aria-hidden','true')
      renderMath(math,node.attrs.latex)
      const unit=element('span','outline-equation-unit')
      const previous=pieces.at(-1)
      const opening=previous?.nodeType===Node.TEXT_NODE && previous.data.match(/[([{]+$/)
      if (opening) {
        previous.deleteData(opening.index,opening[0].length)
        unit.append(document.createTextNode(opening[0]))
      }
      unit.append(math)
      pieces.push(unit)
    }
  })
  // Only a question with something in it gets the full weight of the list.
  container.classList.toggle('waiting',emptyPrompt(question))
  if (!firstExpression) {container.textContent=shortRules(questionText(question,schema));return}
  if (!hasText) {
    const accessible=element('span','sr-only','Equation: '+firstExpression)
    const describe=runtime=>{
      try {accessible.textContent='Equation: '+runtime.convertLatexToSpeakableText(firstExpression).slice(0,150)} catch {}
    }
    if (mathRuntime) describe(mathRuntime)
    else loadMath().then(describe).catch(()=>{})
    pieces.unshift(accessible)
  }
  container.replaceChildren(...pieces)
}
// Draws one question's label again where it is. Every other row keeps its elements, and the focus.
export function updateOutlineLabel(question,schema) {
  const button=$('outlineItems').querySelector(`[data-question="${CSS.escape(question.id)}"] .outline-select`)
  if (!button) return
  const title=questionText(question,schema)
  if (button.title!==title) button.title=title
  presentQuestion(button.querySelector('.outline-label'),question,schema)
}
// The control that has the focus, by the row or section it is in and what it does there. Drawing the list again replaces it.
const roles=['outline-select','outline-expand','outline-more','section-toggle','section-name','section-add']
function focusedControl(list) {
  const active=document.activeElement
  if (!list.contains(active)) return null
  const role=roles.find(name=>active.classList.contains(name))
  const place=active.closest('[data-question],[data-section-id]')
  if (!role || !place) return null
  const {question,sectionId}=place.dataset
  return {role,place:question ? `[data-question="${CSS.escape(question)}"]` : `[data-section-id="${CSS.escape(sectionId)}"]`,question}
}
function restoreFocus(list,{role,place,question}) {
  const row=list.querySelector(place)
  const control=row?.querySelector('.'+role)
  const next=control && !control.hidden ? control : row?.querySelector(question?'.outline-select':'.section-name')
  next?.focus({preventScroll:true})
}
let dragId
// A line above or below the row shows where the question will go. Landing elsewhere also shows its new name.
function dropTarget(element,{place,preview,move}) {
  const clear=()=>{for (const key of ['drop','dropPath','checked']) delete element.dataset[key]}
  const destination=event=>{
    const box=element.getBoundingClientRect()
    return {id:dragId,...place,side:event.clientY>box.top+box.height/2+1?'after':'before'}
  }
  element.ondragover=event=>{
    if (!dragId) return
    event.preventDefault()
    const target=destination(event)
    const shown=dragId+target.side
    if (element.dataset.checked===shown) return
    const {reason,path}=preview(target)
    clear()
    element.dataset.checked=shown
    if (!reason) element.dataset.drop=place.anchorId?target.side:'after'
    if (path) element.dataset.dropPath=path
  }
  element.ondragleave=event=>{if (!element.contains(event.relatedTarget)) clear()}
  element.ondrop=event=>{
    event.preventDefault()
    event.stopPropagation()
    clear()
    if (dragId) move(destination(event))
  }
}
export function renderOutline({
  positions,summary,sections:documentSections,schema,selectedId,outlineFilter,
  collapsedSections,collapsedQuestions,interfaceIcon,refreshStats,moveQuestion,previewMove,sectionNames,
  editSection,addHere,openQuestion,showQuestionContext,clearSearch,
}) {
  const list=$('outlineItems')
  const scroll=list.scrollTop
  const filter=outlineFilter.trim().toLowerCase()
  const focused=focusedControl(list)
  const covered=coveredParts({sections:documentSections})
  // One section without a name needs no heading, and then nothing could open it again once it is closed.
  const headings=documentSections.length>1 || Boolean(documentSections[0]?.title?.trim())
  const sections=documentSections.flatMap(section=>{
    const sectionItems=positions.filter(item=>item.section===section &&
      (!filter||`${item.label} ${questionText(item.question,schema)} ${section.title}`.toLowerCase().includes(filter)))
    if (filter && !sectionItems.length) return []

    const part=element('div')
    const heading=element('div','outline-section')
    const name=element('button','section-name',sectionNames.get(section))
    name.title='Edit section name'
    name.onclick=()=>editSection(section)
    const closed=headings&&collapsedSections.has(section.id)&&!filter
    const toggle=element('button','section-toggle')
    toggle.append(interfaceIcon(closed?ChevronRight:ChevronDown,14))
    toggle.setAttribute('aria-label',`${closed?'Expand':'Collapse'} ${sectionNames.get(section)}`)
    toggle.setAttribute('aria-expanded',!closed)
    toggle.hidden=!sectionItems.length||Boolean(filter)
    toggle.onclick=()=>{
      if (!collapsedSections.delete(section.id)) collapsedSections.add(section.id)
      refreshStats()
    }
    heading.dataset.sectionId=section.id
    heading.append(toggle,name,element('span','section-marks',`${formatMarks(summary.sections.get(section.id).total)} marks`))
    dropTarget(heading,{place:{sectionId:section.id,parentId:null,anchorId:null},preview:previewMove,move:moveQuestion})
    if (headings) part.append(heading)
    if (!section.questions.length && documentSections.length>1) {
      const add=element('button','section-add','Add here')
      add.setAttribute('aria-label',`Add a question to ${sectionNames.get(section)}`)
      add.onclick=()=>addHere(section)
      const empty=element('div','section-empty','No questions yet. ')
      empty.dataset.sectionId=section.id
      empty.append(add)
      part.append(empty)
    }
    for (const item of closed?[]:sectionItems) {
      if (!filter) {
        let ancestor=item.parent
        let hidden=false
        while (ancestor) {
          if (collapsedQuestions.has(ancestor.id)) {hidden=true;break}
          ancestor=positions.find(row=>row.question===ancestor)?.parent
        }
        if (hidden) continue
      }
      const {question,label,level}=item
      const row=element('div','outline-row')
      row.draggable=true
      row.style.setProperty('--level',level-1)
      row.setAttribute('aria-current',question.id===selectedId)
      row.dataset.question=question.id
      row.dataset.level=level
      const number=element('span','outline-number',label)
      const button=element('button','outline-select')
      button.title=questionText(question,schema)
      // Hovering shows the text. Assistive technology gets where the question sits.
      button.setAttribute('aria-description',item.description)
      const labelText=element('span','outline-label')
      presentQuestion(labelText,question,schema)
      button.append(labelText)
      button.onclick=()=>openQuestion(question.id)
      const grip=element('span','outline-grip')
      grip.append(interfaceIcon(GripVertical,14))
      grip.setAttribute('aria-hidden','true')
      grip.title='Drag to reorder'
      // A question nobody has written yet has nothing wrong with it.
      const total=questionMarks(question).total,waiting=!total&&(emptyPrompt(question)||covered.has(question))
      const marks=element('small','',waiting?'':String(formatMarks(total)))
      const issue=waiting?'':markIssue(question,covered.has(question))
      marks.title=waiting?'':issue||marks.textContent+' marks'
      marks.classList.toggle('mark-warning',Boolean(issue))
      const expand=element('button','outline-expand')
      expand.append(interfaceIcon(collapsedQuestions.has(question.id)?ChevronRight:ChevronDown,14))
      expand.type='button'
      expand.setAttribute('aria-label',collapsedQuestions.has(question.id)?'Show parts':'Hide parts')
      expand.setAttribute('aria-expanded',!collapsedQuestions.has(question.id))
      expand.onclick=()=>{
        if (!collapsedQuestions.delete(question.id)) collapsedQuestions.add(question.id)
        refreshStats()
      }
      if (!question.children.length) expand.hidden=true
      const more=element('button','outline-more')
      more.append(interfaceIcon(MoreHorizontal,16))
      more.setAttribute('aria-label','Actions for question '+label)
      more.setAttribute('aria-description',item.description)
      more.title='Duplicate, move, or delete'
      more.onclick=()=>{
        const box=more.getBoundingClientRect()
        showQuestionContext(item,box.left,box.bottom,'outline-more')
      }
      row.append(grip,number,button,marks,expand,more)
      row.addEventListener('contextmenu',event=>{
        event.preventDefault()
        showQuestionContext(item,event.clientX,event.clientY)
      })
      row.addEventListener('keydown',event=>{
        if (event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')) {
          event.preventDefault()
          const box=row.getBoundingClientRect()
          showQuestionContext(item,box.left,box.bottom)
        }
      })
      row.ondragstart=event=>{dragId=question.id;event.dataTransfer.setData('text/plain',question.id);event.dataTransfer.effectAllowed='move'}
      row.ondragend=()=>{dragId=null;list.querySelectorAll('[data-drop]').forEach(node=>{delete node.dataset.drop;delete node.dataset.dropPath})}
      dropTarget(row,{place:{sectionId:section.id,parentId:item.parent?.id??null,anchorId:question.id},preview:previewMove,move:moveQuestion})
      part.append(row)
    }
    return part
  })
  if (sections.length) list.replaceChildren(...sections)
  else {
    const empty=element('div','outline-no-results')
    const clear=element('button','secondary','Clear search')
    clear.onclick=clearSearch
    empty.append(element('p','','No matching questions.'),clear)
    list.replaceChildren(empty)
  }
  list.scrollTop=scroll
  if (focused) restoreFocus(list,focused)
}
