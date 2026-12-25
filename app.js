import {cleanSubquestionCell,cleanSubquestionLayout,effectiveLayout,layoutPresets,planSubquestions} from './subquestion-layout.js'
import {Fragment,Slice} from '@tiptap/pm/model'
import {cleanMarkDisplay,normalizeAssessmentMarks,cloneQuestion,composeAssessment,entries,freshQuestion,freshSection,migrateAssessment,questionMarks,totals} from './authoring.js'
import {cleanRunning,createRunningEditor,runningKeys,runningPositions,runningSettings,toggleNumbers} from './running.js'
import {breakAfterNumberedParagraph,enterNumberedParagraph,ListContinuations,numberingTarget,setNumbering} from './numbering.js'
import { Editor, Extension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import {TextStyleKit} from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import Superscript from '@tiptap/extension-superscript'
import Subscript from '@tiptap/extension-subscript'
import {TableKit} from '@tiptap/extension-table'
import Image from '@tiptap/extension-image'
import { NodeSelection, Selection, TextSelection } from '@tiptap/pm/state'
import {CellSelection} from '@tiptap/pm/tables'
import {MathfieldElement,convertLatexToMarkup,convertLatexToSpeakableText} from 'mathlive'
import {createMathEditor,InlineEquationEditor} from './math-editor.js'
import {
  createElement as lucide, Undo2, Redo2, AlignLeft, AlignCenter, AlignRight, List, ListOrdered,
  IndentIncrease, IndentDecrease, Printer, Heading, PanelTop, PanelsTopLeft, ListChecks, CheckSquare, Calculator, SlidersHorizontal, Image as ImageIcon, Table2, ChartNoAxesCombined, Grid2X2, Triangle, MoveVertical,
  FileText, Download, PanelLeftClose, PanelLeftOpen, Maximize2, Minimize2, Plus, X, Settings2, Type, LayoutGrid, FolderOpen, LocateFixed,
  Bold, Italic, Underline, Strikethrough, Superscript as SuperscriptIcon, Subscript as SubscriptIcon,
  ChevronDown, ChevronLeft, ChevronRight, Minus, MoreHorizontal, GripVertical, ArrowUp, ArrowDown,
} from 'lucide'
import 'mathlive/fonts.css'
import 'mathlive/static.css'
import fontUrl from './node_modules/mathlive/fonts/KaTeX_Main-Regular.woff2?url'
import {AssessmentDisplay,AssessmentGroup,AssessmentMark,Columns,Diagram,EquationBlock,EquationInline,PageBreak,PageLayout,ParagraphFormatting,Question,SubquestionCell,SubquestionRow,TabCharacter,TotalMarks,WorkingSpace} from './extensions.js'
import {assessment,categories,markFormats,pageSizes} from './model.js'
import {graphicDefaults,graphicKinds,validateGraphic} from './graphics.js'
import {cleanPage,createDocument,loadLibrary,nativeFile,readNative,safeImage,saveLibrary} from './storage.js'
import {createPaginator} from './pagination.js'
import {sample} from './sample.js'

MathfieldElement.fontsDirectory=new URL('.',new URL(fontUrl,location.href)).href
MathfieldElement.soundsDirectory=null
const $=id=>document.getElementById(id)
const library=loadLibrary()
let active=library.documents.find(item=>item.id===library.active) || library.documents[0]
let editor, paginator, zoom=100, saveTimer, applyDialog, returnSelection, fileMode
let lastMatch=0
let previewSizing='default', drawerPosition=null, expandedView=null
let outlineFilter=''
let preview, selectedId, dragId, selectedSection
const currentEntry=()=>entries(active.assessment).find(item=>item.question.id===selectedId)
const questionEditors=new Map()
function questionRoot(entry,positions) {
  while (entry?.parent) entry=positions.find(item=>item.question===entry.parent)
  return entry
}
let setupEditor=null,disposeSetup=()=>{}
const collapsedQuestions=new Set()
const collapsedSections=new Set()
let advancedPropertiesOpen=false
const runningFields=()=>({course:active.assessment.titleFields?.courseCode||'',title:active.assessment.titleFields?.assessmentTitle||active.title})
const formatMarks=value=>Number(value.toFixed(2))
const dialog=$('modalBackdrop')
const labelWith=(label,element)=>{
  const wrapper=document.createElement('label')
  wrapper.append(document.createTextNode(label),element)
  return wrapper
}
const option=(text,value=text)=>new Option(text,value)
const element=(tag,className,text)=>{
  const node=document.createElement(tag)
  if (className) node.className=className
  if (text!==undefined) node.textContent=text
  return node
}
function control({key,label,value,type='text',options,min,max,step,placeholder}) {
  const input=element(options ? 'select' : type==='textarea' ? 'textarea' : 'input')
  input.name=key
  if (options) input.append(...options.map(item=>Array.isArray(item) ? option(...item) : option(item)))
  if (!options && type!=='textarea') input.type=type
  if (type==='checkbox') input.checked=Boolean(value)
  else input.value=value ?? ''
  if (min!==undefined) input.min=min
  if (max!==undefined) input.max=max
  if (step!==undefined) input.step=step
  if (placeholder) input.placeholder=placeholder
  return labelWith(label,input)
}
const fields=(definitions,grid=false)=>{
  const content=element('div',grid?'form-grid':'dialog-fields')
  content.append(...definitions.map(control))
  return content
}
const field=(key,label,value,options)=>({key,label,value,options})
const num=(key,label,value,min,max,step=1)=>({key,label,value,type:'number',min,max,step})
function openDialog(title,content,onApply,button='Apply') {
  if (!mathEditor.finish()) return
  returnSelection=editor.state.selection
  $('modalTitle').textContent=title
  $('modalBody').replaceChildren(content)
  const applyBtn=$('modalApply')
  applyBtn.textContent=button
  applyBtn.classList.toggle('primary',button!=='Delete')
  applyBtn.classList.toggle('destructive',button==='Delete')
  $('modalCancel').hidden=button==='Done'
  applyDialog=onApply
  dialog.showModal()
}
function closeDialog() {
  dialog.close()
  editor.view.focus()
}
function dialogValue(name) { return $('modalForm').elements.namedItem(name).value }
$('modalForm').addEventListener('submit',event=>{
  event.preventDefault()
  $('formError')?.remove()
  try {
    if (applyDialog(new FormData(event.currentTarget))!==false && dialog.open) closeDialog()
  } catch (error) {
    const message=element('div','',error.message)
    message.id='formError'
    message.setAttribute('role','alert')
    $('modalBody').append(message)
  }
})
$('modalClose').onclick=closeDialog
$('modalCancel').onclick=closeDialog
dialog.addEventListener('cancel',event=>{event.preventDefault();closeDialog()})
let noticeTimer
function notify(message) {
  clearTimeout(noticeTimer)
  $('appNotice').textContent=message
  noticeTimer=setTimeout(()=>{$('appNotice').textContent=''},5000)
}
function saveStatus(message) {
  const state=$('saveState')
  state.dataset.state=message.includes('unavailable')?'error':message.includes('Saving')?'saving':'saved'
  state.replaceChildren(element('i'),document.createTextNode(' '+message))
  state.title=message
}
function persist() {
  clearTimeout(saveTimer)
  try {
    saveLibrary(library)
    saveStatus('Saved locally')
  } catch {
    saveStatus('Save unavailable')
    notify('Storage full or unavailable · export a copy')
  }
}
function saveSoon() {
  active.updated=Date.now()
  saveStatus('Saving…')
  clearTimeout(saveTimer)
  saveTimer=setTimeout(persist,220)
}
const SmartImage=Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      position:{default:'Left',parseHTML:el=>el.dataset.position||'Left',renderHTML:attrs=>({'data-position':attrs.position})},
      width:{default:null,parseHTML:el=>Number(el.getAttribute('width'))||null,renderHTML:attrs=>attrs.width ? {width:Math.max(24,Math.min(1200,Number(attrs.width)||240))} : {}},
    }
  },
  parseHTML() { return [{tag:'img[src]',getAttrs:el=>safeImage(el.getAttribute('src')) ? null : false}] },
}).configure({allowBase64:true})
const Keybindings=Extension.create({
  name:'qeKeyboard',
  priority:1000,
  addKeyboardShortcuts() {
    return {
      Tab:()=>{
        if (this.editor.isActive('table')) return this.editor.commands.goToNextCell() || this.editor.chain().addRowAfter().goToNextCell().run()
        if (this.editor.isActive('listItem') && this.editor.commands.sinkListItem('listItem')) return true
        return this.editor.commands.insertContent({type:'tabCharacter'})
      },
      'Shift-Tab':()=>{
        if (this.editor.isActive('table')) return this.editor.commands.goToPreviousCell()
        if (this.editor.isActive('listItem')) return this.editor.commands.liftListItem('listItem')
        return indent(-1)
      },
      'Mod-Enter':()=>actions.pagebreak(),
      'Mod-Alt-e':()=>actions.equation(),
      'Mod-Alt-q':()=>actions.question(),
      'Mod-Alt-m':()=>{
        const current=currentEntry()
        if (!current) return false
        focusQuestionProperty('marks')
        return true
      },
      'Mod-Shift-l':()=>this.editor.commands.setTextAlign('left'),
      'Mod-Shift-e':()=>this.editor.commands.setTextAlign('center'),
      'Mod-Shift-r':()=>this.editor.commands.setTextAlign('right'),
      Enter:()=>{
        const {selection}=this.editor.state
        if (selection instanceof NodeSelection && editableAtoms[selection.node.type.name]) {
          editableAtoms[selection.node.type.name]()
          return true
        }
        return enterNumberedParagraph(this.editor)
      },
    }
  },
})
function refreshStats() {
  if (!preview) return
  const positions=entries(active.assessment)
  const questions=positions.filter(item=>item.level===1)
  const count=questions.length
  const summary=totals(active.assessment)
  $('questionStatus').textContent=`${count} ${count===1?'question':'questions'}`
  $('marksStatus').textContent=`${formatMarks(summary.total)} marks`
  const current=positions.find(item=>item.question.id===selectedId)
  const root=questionRoot(current,positions)
  renderQuestionEditors(positions,root)
  $('selectedQuestion').textContent=root ? 'Question '+root.label.replace(/[.)]$/,'') : 'Select a question'
  const index=questions.indexOf(root)
  $('questionTrail').textContent=root ? [
    root.section.title||'Main section',
    ...(current.parent?['Editing part '+current.label]:[]),
  ].join(' / ') : ''
  $('questionPosition').textContent=index>=0?`${index+1} of ${count}`:''
  $('previousQuestion').disabled=index<=0
  $('nextQuestion').disabled=index<0||index>=count-1
  $('locateQuestion').disabled=index<0
  $('questionActions').disabled=!current
  $('questionStructure').hidden=!current
  $('subquestionLayout').hidden=!current?.question.children.length
  $('subquestionSpanField').hidden=!current?.parent
  if (current?.parent) $('subquestionSpan').value=cleanSubquestionCell(current.question.subquestionCell).span
  $('editorCommands').hidden=!current
  document.querySelector('.question-panel .toolbar').hidden=!current
  $('subquestionQuick').hidden=!current||current.level>2
  $('subSubquestionQuick').hidden=current?.level!==2&&current?.level!==3
  $('editorEmpty').hidden=Boolean(current) && (!editor.isEmpty||positions.length!==1)
  $('editorEmpty').querySelector('h2').textContent=current?'Write your first question':'Add a question to start'
  $('editorEmpty').querySelector('p').textContent=current
    ? 'Start with a prompt, or set up the title and student fields first.'
    : 'Add a question, or open the sample to see how a finished assessment fits together.'
  $('startWriting').textContent=current?'Start writing':'Add a question'
  $('outlineSearch').hidden=positions.length<3 && !outlineFilter
  renderOutline(positions,summary)
  renderQuestionProperties(current)
  if (previewRequested) renderReviewSummary()
}
function questionText(question,schema=editor.schema) {
  const doc=schema.nodeFromJSON(question.content)
  const text=doc.textContent.trim().replace(/\s+/g,' ')
  if (text) return text.slice(0,75)
  let label=''
  doc.descendants(node=>{
    if (!label && ['equationInline','equationBlock'].includes(node.type.name)) {
      const expression=node.attrs.latex.replace(/\\(left|right)\b/g,'').replace(/\\times/g,'×').replace(/\\theta/g,'θ')
      label='Equation: '+expression
    }
    if (!label && node.type.name==='diagram') label=node.attrs.label||node.attrs.kind
  })
  return label.slice(0,75)||(question.children.length?'Question group':'Untitled question')
}
function presentQuestion(container,question) {
  const doc=editor.schema.nodeFromJSON(question.content)
  let remaining=75, hasText=false, firstExpression=''
  const pieces=[]
  doc.descendants(node=>{
    if (remaining<=0) return false
    if (node.isText) {
      const text=node.text.replace(/\s+/g,' ').slice(0,remaining)
      if (text.trim()) hasText=true
      pieces.push(document.createTextNode(text))
      remaining-=text.length
    } else if (['equationInline','equationBlock'].includes(node.type.name)&&node.attrs.latex) {
      firstExpression ||= node.attrs.latex
      remaining-=Math.min(30,node.attrs.latex.length)
      const math=element('span','outline-equation')
      math.setAttribute('aria-hidden','true')
      try {math.innerHTML=convertLatexToMarkup(node.attrs.latex)} catch {math.textContent='∑'}
      pieces.push(math)
    }
  })
  if (!firstExpression) {container.textContent=questionText(question);return}
  if (!hasText) {
    let description='Equation: '
    try {description+=convertLatexToSpeakableText(firstExpression).slice(0,150)} catch {}
    pieces.unshift(element('span','sr-only',description))
  }
  container.replaceChildren(...pieces)
}
function renderQuestionEditors(positions,root) {
  const host=$('questionEditors')
  const family=[]
  function visit(entry) {
    family.push(entry)
    for (const child of entry.question.children) {
      const next=positions.find(item=>item.question===child)
      if (next) visit(next)
    }
  }
  if (root) visit(root)
  else family.push({question:null,level:1})
  const members=new Set(family.map(entry=>entry.question))
  for (const [question,view] of questionEditors) {
    if (members.has(question)) continue
    view.editor.destroy()
    view.row.remove()
    questionEditors.delete(question)
  }
  family.forEach(({question,level,label},index)=>{
    let view=questionEditors.get(question)
    if (!view) {
      const row=element('div','question-editor-row')
      const heading=element('div','part-heading')
      const number=element('span','part-number')
      const marks=element('span','part-marks')
      const surface=element('article','question-document')
      surface.spellcheck=true
      heading.append(number,marks)
      row.append(heading,surface)
      view={row,heading,number,marks,surface,editor:createQuestionEditor(question,surface)}
      questionEditors.set(question,view)
    }
    const {row,heading,number,marks,surface}=view
    const selected=question ? question.id===selectedId : !selectedId
    const part=level>1
    row.classList.toggle('question-part',part)
    row.classList.toggle('active-part',part&&selected)
    row.style.setProperty('--part-indent',level-1)
    heading.hidden=!part
    if (part) {
      number.textContent=label
      marks.textContent=formatMarks(questionMarks(question).total)+' marks'
    }
    view.editor.view.dom.setAttribute('aria-label',part?'Part '+label+' rich-text editor':'Question rich-text editor')
    surface.id=selected?'editor':''
    if (selected) editor=view.editor
    if (host.children[index]!==row) host.insertBefore(row,host.children[index]??null)
  })
}
function renderReviewSummary() {
  const host=$('reviewSummary')
  const assessment=active.assessment
  if (!host||!assessment) return
  const items=entries(assessment)
  const totalsText=$('marksStatus').textContent
  const pageCount=$('pageCount').textContent.replace('of ','')
  const empty=items.filter(({question})=>!question.children.length && !question.content.content.some(node=>
    node.type!=='paragraph'||node.content?.some(part=>part.type!=='text'||part.text.trim())))
  const oversized=$('printEditor').querySelectorAll('.subquestion-row.pagination-wide').length
  host.replaceChildren(element('div','review-overview',`${pageCount} page${pageCount==='1'?'':'s'} · ${totalsText}`))
  const validation=element('div','review-checks')
  validation.append(element('h3','','Layout checks'))
  if (!empty.length&&!oversized) validation.append(element('p','','No empty questions or split grid rows detected.'))
  if (empty.length) {
    const button=element('button','secondary',`${empty.length} empty question${empty.length===1?'':'s'} · Review first`)
    button.onclick=()=>selectQuestion(empty[0].question.id,true)
    validation.append(button)
  }
  if (oversized) validation.append(element('p','',`${oversized} grid row${oversized===1?' continues':'s continue'} across pages.`))
  host.append(validation)
}
function dropTarget(element,onDrop) {
  element.ondragover=event=>{if (dragId){event.preventDefault();element.dataset.drop='true'}}
  element.ondragleave=event=>{if(!element.contains(event.relatedTarget))delete element.dataset.drop}
  element.ondrop=event=>{event.preventDefault();event.stopPropagation();delete element.dataset.drop;if (dragId) onDrop(dragId)}
}
function renderOutline(positions,summary) {
  const list=$('outlineItems')
  const scroll=list.scrollTop
  const filter=outlineFilter.trim().toLowerCase()
  const activeRow=document.activeElement?.closest('[data-question]')?.dataset.question
  const sections=active.assessment.sections.flatMap(section=>{
    const sectionItems=positions.filter(item=>item.section===section &&
      (!filter||`${item.label} ${questionText(item.question)} ${section.title}`.toLowerCase().includes(filter)))
    if (filter && !sectionItems.length) return []

    const part=element('div')
    const heading=element('div','outline-section')
    const name=element('button','',section.title||'Main section')
    name.title='Edit section name'
    name.onclick=()=>{selectedSection=section.id;sectionDialog(section)}
    const closed=collapsedSections.has(section.id)&&!filter
    const toggle=element('button','section-toggle')
    toggle.append(interfaceIcon(closed?ChevronRight:ChevronDown,14))
    toggle.setAttribute('aria-label',`${closed?'Expand':'Collapse'} ${section.title||'main section'}`)
    toggle.setAttribute('aria-expanded',!closed)
    toggle.hidden=!sectionItems.length||Boolean(filter)
    toggle.onclick=()=>{
      if (!collapsedSections.delete(section.id)) collapsedSections.add(section.id)
      refreshStats()
      list.querySelector(`[data-section-id="${CSS.escape(section.id)}"] .section-toggle`)?.focus({preventScroll:true})
    }
    heading.dataset.sectionId=section.id
    heading.append(toggle,name,element('span','',`${formatMarks(summary.sections.get(section.id).total)} marks`))
    dropTarget(heading,id=>moveQuestion(id,section.questions))
    part.append(heading)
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
      const {question,label,level,items}=item
      const row=element('div','outline-row')
      row.draggable=true
      row.style.paddingLeft=(level-1)*12+'px'
      row.setAttribute('aria-current',question.id===selectedId)
      row.dataset.question=question.id
      row.dataset.level=level
      const number=element('span','outline-number',label)
      const button=element('button','outline-select')
      button.title=editor.schema.nodeFromJSON(question.content).textContent.trim()||'Open question'
      presentQuestion(button,question)
      button.onclick=()=>{showWorkspacePanel('editor');selectQuestion(question.id,true)}
      const grip=element('span','outline-grip')
      grip.append(interfaceIcon(GripVertical,14))
      grip.setAttribute('aria-hidden','true')
      grip.title='Drag to reorder'
      const marks=element('small','',String(formatMarks(questionMarks(question).total)))
      marks.title=marks.textContent+' marks'
      const expand=element('button','outline-expand')
      expand.append(interfaceIcon(collapsedQuestions.has(question.id)?ChevronRight:ChevronDown,14))
      expand.type='button'
      expand.setAttribute('aria-label',collapsedQuestions.has(question.id)?'Expand subquestions':'Collapse subquestions')
      expand.setAttribute('aria-expanded',!collapsedQuestions.has(question.id))
      expand.onclick=()=>{
        if (!collapsedQuestions.delete(question.id)) collapsedQuestions.add(question.id)
        refreshStats()
      }
      if (!question.children.length) expand.hidden=true
      const more=element('button','outline-more')
      more.append(interfaceIcon(MoreHorizontal,16))
      more.setAttribute('aria-label','Actions for question '+label)
      more.title='Duplicate, move, or delete'
      more.onclick=()=>{
        const box=more.getBoundingClientRect()
        showQuestionContext(item,box.left,box.bottom)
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
      row.ondragend=()=>{dragId=null;list.querySelectorAll('[data-drop]').forEach(node=>delete node.dataset.drop)}
      dropTarget(row,id=>moveQuestion(id,items,question.id))
      part.append(row)
    }
    return part
  })
  list.replaceChildren(...(sections.length?sections:[element('p','outline-no-results','No matching questions.')]))
  list.scrollTop=scroll
  if (activeRow) list.querySelector(`[data-question="${CSS.escape(activeRow)}"] button`)?.focus({preventScroll:true})
}
function moveQuestion(id,destination,beforeId) {
  const source=entries(active.assessment).find(item=>item.question.id===id)
  if (!source || beforeId===id) return
  const contains=(items)=>items===destination || items.some(item=>contains(item.children))
  if (contains(source.question.children)) return
  const owner=entries(active.assessment).find(item=>item.question.children===destination)
  const depth=question=>question.children.length?1+Math.max(...question.children.map(depth)):1
  if ((owner?.level||0)+depth(source.question)>3) return notify('Questions support up to three numbering levels')
  source.items.splice(source.items.indexOf(source.question),1)
  const index=beforeId?destination.findIndex(item=>item.id===beforeId):-1
  destination.splice(index<0?destination.length:index,0,source.question)
  if (selectedId!==id) selectQuestion(id)
  updateAssessment()
}
function refreshSelectionTools() {
  const host=$('selectionTools')
  const node=selectedAtom(['image','diagram','workingSpace'])
  const type=node?.type.name||(editor.isActive('table')?'table':'')
  host.hidden=!type||!editor.isEditable
  if (!type) {host.dataset.kind='';return}
  const labels={image:'Image',diagram:'Diagram',workingSpace:'Working space',table:'Table'}
  if (host.dataset.kind!==type) {
    host.dataset.kind=type
    host.replaceChildren(element('strong','',labels[type]))
    const button=(label,run,title=label)=>{
      const item=element('button','',label)
      item.type='button'
      item.title=title
      item.onpointerdown=event=>event.preventDefault()
      item.onclick=run
      host.append(item)
    }
    if (type==='table') {
      for (const [label,command] of [['Row +','addRowAfter'],['Row −','deleteRow'],['Column +','addColumnAfter'],['Column −','deleteColumn']])
        button(label,()=>editor.chain().focus()[command]().run(),{addRowAfter:'Add row below',deleteRow:'Delete row',addColumnAfter:'Add column right',deleteColumn:'Delete column'}[command])
      button('Table options…',()=>actions.tableOptions())
    } else {
      if (['image','workingSpace'].includes(type)) {
        const image=type==='image'
        const key=image?'width':'height'
        const size=control(num(key,image?'Width (px)':'Height (inches)','',image?24:.13,image?1200:8,'any'))
        size.querySelector('input').oninput=event=>{
          if (event.target.value&&event.target.validity.valid)
            editor.commands.updateAttributes(type,{[key]:Number(event.target.value)*(image?1:96)})
        }
        const options=image?['Left','Center','Right']:['Blank','Lined','Graph paper','Answer line']
        const name=image?'position':'kind'
        const setting=control(field(name,image?'Alignment':'Style','',options))
        setting.querySelector('select').onchange=event=>editor.commands.updateAttributes(type,{[name]:event.target.value})
        host.append(size,setting)
      }
      button(type==='image'?'Image options…':type==='diagram'?'Edit graph or diagram…':'Working space options…',()=>editableAtoms[type]())
    }
  }
  if (node) for (const input of host.querySelectorAll('[name]')) {
    if (input===document.activeElement) continue
    const value=node.attrs[input.name]
    input.value=input.name==='height'?+(value/96).toFixed(2):value??320
  }
}
function refreshToolbar() {
  if (!editor) return
  refreshSelectionTools()
  const styles=editor.getAttributes('textStyle')
  $('fontFamily').value=styles.fontFamily || active.assessment?.font || 'Arial'
  const fontSize=$('fontSize')
  const selectedSize=String(parseFloat(styles.fontSize)||active.assessment?.size||12)
  fontSize.querySelector('[data-custom]')?.remove()
  if (![...fontSize.options].some(item=>item.value===selectedSize)) {
    const custom=option(selectedSize)
    custom.dataset.custom=''
    fontSize.append(custom)
  }
  fontSize.value=selectedSize
  for (const button of document.querySelectorAll('.toolbar [data-cmd]')) {
    const name=commandMarks[button.dataset.cmd]
    if (name) button.setAttribute('aria-pressed',editor.isActive(name))
    const align=alignCommands[button.dataset.cmd]
    if (align) button.setAttribute('aria-pressed',editor.isActive({textAlign:align}) || align==='left'&&!editor.getAttributes('paragraph').textAlign)
  }
}
function editorExtensions(editable) {
  return [
    StarterKit.configure({link:false}),TextStyleKit,Highlight.configure({multicolor:true}),
    TextAlign.configure({types:['heading','paragraph']}),Superscript,Subscript,
    TableKit.configure({table:{resizable:editable}}),SmartImage,ParagraphFormatting,Question,AssessmentGroup,Columns,SubquestionCell,SubquestionRow,
    AssessmentMark,TotalMarks,AssessmentDisplay,EquationBlock,EquationInline,PageBreak,WorkingSpace,Diagram,TabCharacter,
    ListContinuations,...(editable?[Keybindings,InlineEquationEditor]:[PageLayout]),
  ]
}
function renderPreview() {
  const draft=previewRequested?mathEditor.project():null
  preview.commands.setContent(draft?composeAssessment(active.assessment,draft):active.doc,{emitUpdate:false})
  paginator.schedule()
  paintSelection()
}
function paintSelection() {
  $('printEditor').querySelectorAll('[data-question-id]').forEach(node=>{
    node.classList.toggle('preview-selected',node.dataset.questionId===selectedId)
  })
}
function updateAssessment() {
  active.doc=composeAssessment(active.assessment)
  renderPreview()
  refreshStats()
  saveSoon()
}
function selectQuestion(id,focus=false) {
  const entry=entries(active.assessment).find(item=>item.question.id===id)
  if (!entry) return
  if (selectedId!==id && !mathEditor.finish()) return
  selectedId=id
  selectedSection=entry.section.id
  if (focus) {
    closeSetupEditor()
    setWorkspaceMode('build')
    showWorkspacePanel('editor')
    dismissExpandedPreview()
    if (compactWorkspace.matches&&previewRequested) setPreviewVisibility(false,false)
  }
  paintSelection()
  refreshStats()
  refreshToolbar()
  if (focus) {
    editor.view.focus()
    editor.view.dom.scrollIntoView({block:'nearest'})
  }
}
function createQuestionEditor(question,surface) {
  return new Editor({
    element:surface,extensions:editorExtensions(true),content:question?.content||{type:'doc',content:[{type:'paragraph'}]},
    editable:Boolean(question),
    editorProps:{
      attributes:{role:'textbox','aria-multiline':'true','aria-label':'Question rich-text editor'},
      transformPasted(slice) {
        const clean=fragment=>{
          const children=[]
          fragment.forEach(node=>{
            if (node.type.name!=='assessmentMark') children.push(node.isLeaf?node:node.copy(clean(node.content)))
          })
          return Fragment.fromArray(children)
        }
        const content=clean(slice.content)
        const max=Slice.maxOpen(content)
        return new Slice(content,Math.min(slice.openStart,max.openStart),Math.min(slice.openEnd,max.openEnd))
      },
      handleDOMEvents:{
        click(view,event) {
          const equation=event.target.closest('.equation-inline,.equation-block')
          if (!equation || !view.dom.contains(equation) || !question) return false
          const point={x:event.clientX,y:event.clientY}
          requestAnimationFrame(()=>{
            if (!equation.isConnected) return
            if (selectedId!==question.id) selectQuestion(question.id)
            if (editor.view===view) mathEditor.open(null,equation,point)
          })
          return true
        },
      },
      handleDoubleClickOn(view,pos,node,nodePos,event,direct) {
        if (!direct || !editableAtoms[node.type.name] || ['equationInline','equationBlock'].includes(node.type.name)) return false
        if (question && selectedId!==question.id) selectQuestion(question.id)
        view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc,nodePos)))
        editableAtoms[node.type.name]()
        return true
      },
    },
    onUpdate:({editor:changed})=>{
      if (!question) return
      question.content=changed.getJSON()
      updateAssessment()
      refreshToolbar()
    },
    onFocus:()=>{
      if (question && selectedId!==question.id) selectQuestion(question.id)
    },
    onSelectionUpdate:({editor:changed})=>{if (changed===editor) refreshToolbar()},
  })
}
function applyAssessmentStyle() {
  const {font,size}=active.assessment
  document.documentElement.style.setProperty('--assessment-font',font)
  document.documentElement.style.setProperty('--assessment-size',size+'pt')
}
function switchDocument(next) {
  if (!mathEditor.finish()) return
  if (preview) {
    persist()
    paginator.destroy()
    preview.destroy()
  }
  closeSetupEditor()
  collapsedQuestions.clear()
  collapsedSections.clear()
  active=next
  dismissExpandedPreview()
  drawerPosition=null
  expandedView=null
  previewSizing='default'
  outlineFilter=''
  $('questionFilter').value=''
  if (!active.assessment) active.assessment=migrateAssessment(active.doc)
  else normalizeAssessmentMarks(active.assessment)
  library.active=active.id
  $('propertyFields').dataset.question=''
  $('docName').value=active.title
  selectedId=entries(active.assessment)[0]?.question.id
  selectedSection=active.assessment.sections[0]?.id
  applyAssessmentStyle()
  active.doc=composeAssessment(active.assessment)
  preview=new Editor({
    element:$('printEditor'),extensions:editorExtensions(false),content:active.doc,editable:false,
  })
  paginator=createPaginator(preview,()=>active.page,()=>zoom,runningFields)
  if (previewRequested) fitAutomaticPreview()
  paginator.settings()
  paintSelection()
  refreshStats()
  refreshToolbar()
  persist()
  document.querySelector('.workspace').scrollTop=0
  setWorkspaceMode('build')
}
function copyDocument(source,title,template=false) {
  const next=createDocument(title,source.doc,source.page,template)
  if (source.assessment) next.assessment=structuredClone(source.assessment)
  return next
}
function addDocument(document) {
  library.documents.push(document)
  switchDocument(document)
}
function pageChanged(attrs) {
  active.page=cleanPage({...active.page,...attrs})
  paginator.settings()
  saveSoon()
}
function restoreSelection() {
  if (!dialog.open || !returnSelection) return
  if (!editor.state.selection.eq(returnSelection)) editor.view.dispatch(editor.state.tr.setSelection(returnSelection))
}
function selectedAtom(types) {
  const selection=editor.state.selection
  const typeList=Array.isArray(types) ? types : [types]
  if (selection instanceof NodeSelection && typeList.includes(selection.node.type.name)) return selection.node
  return null
}
function insert(node,replace=false) {
  restoreSelection()
  const chain=editor.chain().focus()
  if (replace && editor.state.selection instanceof NodeSelection) {
    const {from,to}=editor.state.selection
    return chain.insertContentAt({from,to},node).run()
  }
  return chain.insertContent(node).run()
}
function paragraphAttrs(attrs) {
  const {$from,from,to}=editor.state.selection
  const tr=editor.state.tr
  if (from===to && ['heading','paragraph'].includes($from.parent.type.name)) {
    tr.setNodeMarkup($from.before(),undefined,{...$from.parent.attrs,...attrs})
  } else {
    editor.state.doc.nodesBetween(from,to,(node,pos)=>{
      if (['heading','paragraph'].includes(node.type.name)) tr.setNodeMarkup(pos,undefined,{...node.attrs,...attrs})
    })
  }
  if (tr.docChanged) editor.view.dispatch(tr)
  editor.commands.focus()
  return true
}
function indent(direction) {
  const marginLeft=editor.state.selection.$from.parent.attrs.marginLeft || 0
  return paragraphAttrs({marginLeft:Math.max(0,Math.min(384,marginLeft+24*direction))})
}
function ancestor(type) {
  const {$from}=editor.state.selection
  for (let depth=$from.depth;depth>0;depth--) {
    const node=$from.node(depth)
    if (node.type.name===type) return {node,pos:$from.before(depth)}
  }
  return null
}
function numberingDialog(target=numberingTarget(editor.state.selection.$from),manual=false) {
  if (!target) return notify('Place the cursor inside a numbered paragraph')
  const question=target.node.type.name==='question'
  const attrs=target.node.attrs
  const inputs=[num('start',manual?'Number':'Number (0 continues the sequence)',manual ? Math.max(1,attrs.start+(target.index||0)) : attrs.qeContinue ? 0 : attrs.start,manual?1:0,9999)]
  if (question && !manual) inputs.push({...field('format','Format',attrs.format),placeholder:'%1.   %a)   %i)'})
  openDialog(manual?'Set numbering value':'Numbering options',fields(inputs),form=>{
    const format=form.get('format')?.trim()
    if (format && !/%[1aAiI]/.test(format)) throw new Error('Use %1 for numbers, %a or %A for letters, or %i or %I for Roman numerals.')
    setNumbering(editor,target,Number(form.get('start')),format?.slice(0,40))
  })
}
let menuReturnFocus=null
const numberingMenu=element('div','numbering-menu menu-pop')
numberingMenu.hidden=true
numberingMenu.setAttribute('role','menu')
document.body.append(numberingMenu)
function closeNumberingMenu() { numberingMenu.hidden=true }
$('questionEditors').addEventListener('contextmenu',event=>{
  const numbered=event.target.closest('.question,ol li')
  if (!numbered) return
  for (const [question,view] of questionEditors) {
    if (question && view.surface.contains(numbered) && selectedId!==question.id) {
      selectQuestion(question.id)
      break
    }
  }
  let target
  const label=event.target.closest('.question-label')
  if (label) {
    const content=label.parentElement.querySelector('.question-content')
    target=numberingTarget(editor.state.doc.resolve(editor.view.posAtDOM(content,0)+1))
  } else {
    const point=editor.view.posAtCoords({left:event.clientX,top:event.clientY})
    if (point) target=numberingTarget(editor.state.doc.resolve(point.pos))
  }
  if (!target) return
  event.preventDefault()
  menuReturnFocus=editor.view.dom
  const items=[
    ['Continue numbering',()=>setNumbering(editor,target,0)],
    ['Restart numbering',()=>setNumbering(editor,target,1)],
    ['Set numbering value…',()=>numberingDialog(target,true)],
  ]
  numberingMenu.replaceChildren(...items.map(([label,run])=>{
    const button=element('button','',label)
    button.setAttribute('role','menuitem')
    button.onclick=()=>{closeNumberingMenu();run();if (!dialog.open) editor.view.focus()}
    return button
  }))
  numberingMenu.hidden=false
  numberingMenu.style.left=Math.min(event.clientX,innerWidth-numberingMenu.offsetWidth-8)+'px'
  numberingMenu.style.top=Math.min(event.clientY,innerHeight-numberingMenu.offsetHeight-8)+'px'
  numberingMenu.firstElementChild.focus()
})
document.addEventListener('pointerdown',event=>{if (!numberingMenu.contains(event.target)) closeNumberingMenu()})
numberingMenu.addEventListener('keydown',event=>{
  if (event.key==='Escape') {
    event.preventDefault()
    closeNumberingMenu()
    menuReturnFocus?.focus({preventScroll:true})
  }
  if (['ArrowDown','ArrowUp'].includes(event.key)) {
    event.preventDefault()
    const items=[...numberingMenu.querySelectorAll('button:not(:disabled)')]
    const index=items.indexOf(document.activeElement)
    items[(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length].focus()
  }
})
function print() {
  if (!mathEditor.finish()) return
  paginator.preparePrint()
  window.print()
}
function setZoom(value,manual=true) {
  if (manual) previewSizing='manual'
  zoom=Math.max(20,Math.min(160,Math.round(value)))
  $('zoomSlider').value=zoom
  $('zoomValue').textContent=zoom+'%'
  paginator.settings()
}

const mathEditor=createMathEditor({
  getEditor:()=>editor,
  getQuestionId:()=>selectedId,
  onPreviewChange:()=>{if (previewRequested) renderPreview()},
  notify,
})
function workingDialog(edit=false) {
  const selected=edit ? selectedAtom('workingSpace') : null
  if (edit && !selected) return notify('Select a working space first')
  const defaults=selected?.attrs || {kind:'Blank',height:96}
  openDialog(edit?'Edit working space':'Insert working space',fields([
    field('kind','Style',defaults.kind,['Blank','Lined','Graph paper','Answer line']),
    num('height','Height (inches)',Number((defaults.height/96).toFixed(2)),.13,8,.01),
  ]),form=>insert({type:'workingSpace',attrs:{kind:form.get('kind'),height:Number(form.get('height'))*96}},edit),edit?'Update':'Insert')
  return true
}
function graphDialog(edit=false,kind) {
  const selected=edit ? selectedAtom('diagram') : null
  if (edit && !selected) return notify('Select a diagram first')
  const spec=selected?.attrs || {...graphicDefaults,...(kind?{kind}:{})}
  const settings=fields([
    field('kind','Graphic',spec.kind,graphicKinds),
    {...field('expression','Function of x',spec.expression),placeholder:'x^2 or sin(x)'},
    num('width','Width (px)',spec.width,100,1200),
    num('height','Height (px)',spec.height,65,650),
    num('xmin','X minimum',spec.xmin,-100000,100000,'any'),
    num('xmax','X maximum',spec.xmax,-100000,100000,'any'),
    num('ymin','Y minimum',spec.ymin,-100000,100000,'any'),
    num('ymax','Y maximum',spec.ymax,-100000,100000,'any'),
    num('step','Tick increment',spec.step,.000001,100000,'any'),
    field('xLabel','Horizontal axis label',spec.xLabel),
    field('yLabel','Vertical axis label',spec.yLabel),
    num('sides','Polygon sides',spec.sides,3,12),
    num('angle','Angle (degrees)',spec.angle,10,170),
    field('label','Graphic label',spec.label),
    field('dimensions','Dimensions or caption',spec.dimensions),
  ],true)
  const preview=element('div','graphic-preview')
  const group=element('div','dialog-fields')
  group.append(settings,preview)
  function read() {
    const data={...spec}
    for (const input of settings.querySelectorAll('input,select'))
      data[input.name]=input.type==='number' ? Number(input.value) : input.value.slice(0,180)
    return data
  }
  function update() {
    const data=read()
    const coordinate=['Coordinate plane','Graph paper','Function graph','Number line'].includes(data.kind)
    const axes=data.kind!=='Graph paper'
    const visible={
      expression:data.kind==='Function graph',xmin:coordinate,xmax:coordinate,
      ymin:coordinate&&data.kind!=='Number line',ymax:coordinate&&data.kind!=='Number line',
      step:coordinate,xLabel:coordinate&&axes,yLabel:coordinate&&axes&&data.kind!=='Number line',
      sides:data.kind==='Polygon',angle:data.kind==='Angle',
    }
    for (const [name,show] of Object.entries(visible)) settings.querySelector(`[name="${name}"]`).closest('label').hidden=!show
    try { validateGraphic(data);preview.replaceChildren(drawGraphic(data)) }
    catch (error) { preview.textContent=error.message }
  }
  settings.addEventListener('input',update)
  update()
  openDialog(edit?'Edit graph or diagram':'Insert graph or diagram',group,()=>{
    const data=read()
    validateGraphic(data)
    insert({type:'diagram',attrs:data},edit)
  },edit?'Update':'Insert')
  return true
}
function findMatches(query) {
  const results=[]
  if (!query) return results
  const escaped=query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const expression=new RegExp(escaped,'giu')
  editor.state.doc.descendants((node,pos)=>{
    if (!node.isTextblock) return
    const content=node.textBetween(0,node.content.size,'','\uFFFC')
    for (const match of content.matchAll(expression)) results.push({from:pos+1+match.index,to:pos+1+match.index+match[0].length})
    return false
  })
  return results
}
function findDialog() {
  const content=fields([field('find','Find',''),field('replace','Replace with','')])
  const line=element('div','modal-tools')
  const status=element('span','muted','')
  status.setAttribute('role','status')
  const back=element('button','','Previous')
  const next=element('button','','Next')
  const replace=element('button','','Replace')
  for (const button of [back,next,replace]) button.type='button'
  function select(index) {
    const matches=findMatches(dialogValue('find'))
    if (!matches.length) {status.textContent='No matches';return}
    lastMatch=(index+matches.length)%matches.length
    const {from,to}=matches[lastMatch]
    editor.commands.setTextSelection({from,to})
    editor.commands.scrollIntoView()
    status.textContent=`${lastMatch+1} of ${matches.length}`
  }
  back.onclick=()=>select(lastMatch-1)
  next.onclick=()=>select(lastMatch+1)
  replace.onclick=()=>{
    const match=findMatches(dialogValue('find'))[lastMatch]
    if (!match) return
    const {state,dispatch}=editor.view
    dispatch(state.tr.insertText(dialogValue('replace'),match.from,match.to))
    select(lastMatch)
  }
  content.querySelector('[name=find]').oninput=()=>select(0)
  line.append(back,next,replace,status)
  content.append(line)
  lastMatch=0
  openDialog('Find and replace',content,form=>{
    const matches=findMatches(form.get('find'))
    const tr=editor.state.tr
    for (const {from,to} of matches.reverse()) tr.insertText(form.get('replace'),from,to)
    if (tr.docChanged) editor.view.dispatch(tr)
    status.textContent=`Replaced ${matches.length}`
    return false
  },'Replace all')
  return true
}
function titleDialog(title,defaultTitle,callback,button='Save') {
  openDialog(title,fields([field('title','Document name',defaultTitle)]),form=>{
    const value=String(form.get('title')).trim().slice(0,120)
    if (!value) throw new Error('Enter a document name.')
    callback(value)
  },button)
}
function chooseDocument(templatesOnly=false) {
  const items=library.documents.filter(item=>Boolean(item.template)===templatesOnly).sort((a,b)=>b.updated-a.updated)
  if (!items.length) return openDialog('Assessment templates',element('p','','Save an assessment as a template from the Templates menu to reuse it here.'),()=>{},'Done')
  openDialog(templatesOnly?'Open assessment template':'Open assessment',fields([field('document',templatesOnly?'Template':'Assessment',templatesOnly?items[0].id:active.id,
    items.map(item=>[item.title+(item.template?' (template)':''),item.id]))]),form=>{
    const next=items.find(item=>item.id===form.get('document'))
    if (next.template) addDocument(copyDocument(next,next.title))
    else if (next!==active) switchDocument(next)
  },'Open')
}
function downloadEditable() {
  const filename=active.title.replace(/[^\p{L}\p{N}._ -]/gu,'_') || 'Assessment'
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([nativeFile(active)],{type:'application/json'}))
  link.download=filename+'.qedraft'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
let wordExportInProgress=false
async function downloadWord() {
  if (wordExportInProgress) return
  wordExportInProgress=true
  const title=active.title
  const page=structuredClone(active.page)
  const {font,size}=active.assessment
  const doc=preview.state.doc
  const metadata=runningFields()
  const style=getComputedStyle(document.documentElement)
  const margins={top:parseFloat(style.getPropertyValue('--mt'))||page.top,
    bottom:parseFloat(style.getPropertyValue('--mb'))||page.bottom}
  notify('Preparing Word file…')
  try {
    const {exportWordFile}=await import('./word-export.js')
    const blob=await exportWordFile({doc,title,page,font,size,margins,fields:metadata})
    const name=title.replace(/[^\p{L}\p{N}._ -]/gu,'_') || 'Assessment'
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download=name+'.docx'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
    persist()
    notify('Word file ready')
  } catch (error) {
    console.error(error)
    notify(error.message||'Word export failed.')
  } finally {
    wordExportInProgress=false
  }
}
function chooseFile(mode) {
  fileMode=mode
  $('fileInput').accept=mode==='image'?'image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp':'.qedraft,application/json'
  $('fileInput').value=''
  $('fileInput').click()
}
$('fileInput').onchange=async event=>{
  const file=event.target.files[0]
  if (!file) return
  try {
    if (fileMode==='import') {
      if (file.size>12_000_000) throw new Error('Choose a QEDraft file smaller than 12 MB.')
      addDocument(readNative(await file.text(),editor.schema))
      editor.commands.focus()
      return
    }
    if (file.size>2_000_000) throw new Error('Choose an image smaller than 2 MB.')
    const source=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(new Error('The selected image could not be read.'))
      reader.readAsDataURL(file)
    })
    if (!safeImage(source)) throw new Error('Choose a PNG, JPEG, GIF, WebP, AVIF, or BMP image.')
    insert({type:'image',attrs:{src:source,alt:file.name,width:320}})
  } catch (error) {notify(error.message)}
}
function runningDialog(key='header',panel=null) {
  const config=structuredClone(runningSettings(active.page))
  const content=element('div','running-editor')
  const switcher=fields([
    field('region','Edit',key,[['Repeating header','header'],['Repeating footer','footer'],['First-page header','firstHeader'],['First-page footer','firstFooter']]),
    {key:'differentFirst',label:'Different first page',type:'checkbox',value:config.differentFirst},
    num('headerDistance','Header from top edge (inches)',config.headerDistance/96,0,2,'any'),
    num('footerDistance','Footer from bottom edge (inches)',config.footerDistance/96,0,2,'any'),
  ],true)
  const tools=element('div','modal-tools')
  const zones=element('div','running-zones')
  content.append(switcher,tools,zones)
  let editors=[],focused=0,current=key
  const buttons=[]
  function refresh() {
    for (const [button,mark] of buttons) button.setAttribute('aria-pressed',editors[focused]?.isActive(mark) || false)
  }
  const formatting=[
    ['Bold','B','bold','toggleBold'],['Italic','I','italic','toggleItalic'],
    ['Underline','U','underline','toggleUnderline'],['Strikethrough','S','strike','toggleStrike'],
  ]
  for (const [label,icon,mark,command] of formatting) {
    const button=element('button','',icon)
    button.type='button'
    button.title=label
    button.setAttribute('aria-label',label)
    button.onpointerdown=event=>event.preventDefault()
    button.onclick=()=>{editors[focused].chain().focus()[command]().run();refresh()}
    buttons.push([button,mark])
    tools.append(button)
  }
  const sizeBox=control({
    key:'runningSize',label:'Text size',value:'',options:[['Size',''],...['8','10','12','14','16','18','24','36'].map(size=>[size+' pt',size])],
  })
  const sizeSelect=sizeBox.querySelector('select')
  sizeSelect.onchange=()=>{
    if (sizeSelect.value) editors[focused].chain().focus().setFontSize(sizeSelect.value+'pt').run()
    sizeSelect.value=''
  }
  const pageNumber=element('button','','Insert page number')
  pageNumber.type='button'
  pageNumber.onpointerdown=event=>event.preventDefault()
  pageNumber.onclick=()=>editors[focused].chain().focus().insertContent({type:'pageNumber'}).run()
  tools.append(sizeBox,pageNumber)
  if (panel) {
    const automatic=element('button','', 'Toggle footer page numbers')
    automatic.type='button'
    automatic.onclick=()=>{
      savePanel()
      pageChanged({running:toggleNumbers(active.page)})
      openSetupEditor('running',current)
    }
    tools.append(automatic)
  }
  const fontBox=control(field('runningFont','Font','',[['Font',''],...['Arial','Times New Roman','Georgia','Calibri'].map(name=>[name,name])]))
  fontBox.querySelector('select').onchange=event=>{if (event.target.value) editors[focused].chain().focus().setFontFamily(event.target.value).run()}
  tools.prepend(fontBox)
  for (const [kind,label] of [['course','Course code'],['title','Test title']]) {
    const button=element('button','',label)
    button.type='button'
    button.onpointerdown=event=>event.preventDefault()
    button.onclick=()=>editors[focused].chain().focus().insertContent({type:'runningField',attrs:{kind}}).run()
    tools.append(button)
  }
  function commitRegion() {
    config[current]=editors.map(item=>item.getJSON())
  }
  function mountRegion(next) {
    editors.forEach(item=>item.destroy())
    current=next
    focused=0
    zones.replaceChildren()
    editors=runningPositions.map((label,index)=>{
      const section=element('div')
      const host=element('div')
      section.append(element('div','muted',label),host)
      zones.append(section)
      const item=createRunningEditor(host,config[current][index],label+' running text',()=>{
        focused=index
        refresh()
      })
      item.on('selectionUpdate',refresh)
      item.on('transaction',refresh)
      if (panel) item.on('update',savePanel)
      return item
    })
    refresh()
  }
  function apply(form) {
    commitRegion()
    const values={...config,differentFirst:form.has('differentFirst'),
      headerDistance:Number(form.get('headerDistance'))*96,footerDistance:Number(form.get('footerDistance'))*96}
    for (const region of runningKeys) {
      if (values[region].some(doc=>JSON.stringify(doc).length>16000 || doc.content.reduce((count,p)=>count+1+(p.content||[]).reduce((n,item)=>n+(item.text?.length||1),0),0)>3450))
        throw new Error('Shorten the header or footer text before saving.')
    }
    const next=cleanRunning(values)
    paginator.validateRunning(next)
    pageChanged({running:next})
  }
  function savePanel() {
    if (!panel) return
    try {
      apply(new FormData(panel))
      content.querySelector('.setup-error')?.remove()
    } catch (error) {
      let status=content.querySelector('.setup-error')
      if (!status) {status=element('p','setup-error');status.setAttribute('role','status');content.append(status)}
      status.textContent=error.message
    }
  }
  if (panel) {
    panel.append(content)
    panel.addEventListener('input',event=>{if (event.target.matches('[name=differentFirst],[name=headerDistance],[name=footerDistance]')&&panel.checkValidity()) savePanel()})
  } else openDialog('Header and footer',content,apply,'Save')
  mountRegion(current)
  if (key.startsWith('first')) switcher.querySelector('[name=differentFirst]').checked=true
  switcher.querySelector('[name=region]').onchange=event=>{
    commitRegion()
    mountRegion(event.target.value)
    if (current.startsWith('first')) switcher.querySelector('[name=differentFirst]').checked=true
  }
  if (panel) {
    disposeSetup=()=>editors.forEach(item=>item.destroy())
    if (key.startsWith('first')) savePanel()
  } else dialog.addEventListener('close',()=>editors.forEach(item=>item.destroy()),{once:true})
}
document.querySelector('.page-stage').addEventListener('dblclick',event=>{
  if (dialog.open) return
  const style=getComputedStyle(document.documentElement)
  const zoom=Number(style.getPropertyValue('--zoom'))
  const top=parseFloat(style.getPropertyValue('--mt'))*zoom
  const bottom=parseFloat(style.getPropertyValue('--mb'))*zoom
  const sheets=[...$('sheets').children]
  const index=sheets.findIndex(sheet=>{
    const box=sheet.getBoundingClientRect()
    return event.clientX>=box.left && event.clientX<=box.right && event.clientY>=box.top && event.clientY<=box.bottom
  })
  if (index<0) return
  const box=sheets[index].getBoundingClientRect()
  const region=event.clientY<box.top+top ? 'header' : event.clientY>box.bottom-bottom ? 'footer' : null
  if (!region) return
  const first=index===0 && runningSettings(active.page).differentFirst
  openSetupEditor('running',first ? (region==='header'?'firstHeader':'firstFooter') : region)
})

const titleFields=[
  ['student','Student name','Name: ____________________________'],
  ['date','Date','Date: ____________________'],
  ['courseCode','Course code',''],['courseName','Course name',''],
  ['assessmentTitle','Assessment title','Assessment'],
  ['subtitle','Assessment subtitle or unit name',''],
  ['marks','Total marks (manual value)',''],['time','Time allowed',''],
  ['teacher','Teacher name',''],['className','Class or period',''],
]
const textNode=(text,marks)=>({type:'text',text,...(marks?{marks}:{})})
function titleParagraph(text,alignment='left',marks) {
  return {type:'paragraph',attrs:{textAlign:alignment},content:[textNode(text,marks)]}
}
function insertTitleNodes(content) {
  if (!content.length) throw new Error('Enter at least one title field.')
  content.forEach(data=>editor.schema.nodeFromJSON(data).check())
  active.assessment.preface=structuredClone(content)
  updateAssessment()
  paginator.settings()
}
function titleDialogInsert() {
  const defaults=active.assessment.titleFields||{}
  const content=fields(titleFields.map(([key,label,value])=>field(key,label,defaults[key]??value)),true)
  const rest=element('div','dialog-fields')
  const linked=control({key:'linkMarks',label:'Link total marks to assessment marks',type:'checkbox',value:defaults.linkMarks})
  const instructions=control({key:'instructions',label:'Assessment instructions',type:'textarea',value:defaults.instructions})
  const calculator=control(field('calculator','Calculator permission',defaults.calculator||'Unspecified',['Unspecified','Calculator permitted','Calculator not permitted']))
  rest.append(content,linked,calculator,instructions)
  openDialog('Insert Test Title',rest,form=>{
    const value=key=>String(form.get(key)||'').trim()
    const result=[]
    const student=value('student'), date=value('date')
    if (student && date) result.push({type:'columns',attrs:{count:2},content:[titleParagraph(student),titleParagraph(date,'right')]})
    else if (student || date) result.push(titleParagraph(student||date,student?'left':'right'))
    const course=[value('courseCode'),value('courseName')].filter(Boolean).join(' – ')
    if (course) result.push(titleParagraph(course,'center',[{type:'bold'}]))
    const title=value('assessmentTitle')
    if (title) result.push({type:'heading',attrs:{level:1,textAlign:'center'},content:[textNode(title)]})
    if (value('subtitle')) result.push(titleParagraph(value('subtitle'),'center'))
    const details=[['teacher','Teacher'],['className','Class / period'],['time','Time allowed']]
      .filter(([key])=>value(key)).map(([key,label])=>label+': '+value(key))
    if (details.length) result.push(titleParagraph(details.join('    ·    ')))
    if (form.has('linkMarks')) result.push({
      type:'paragraph',attrs:{textAlign:'right'},content:[textNode('Total marks: '),{type:'totalMarks'}],
    })
    else if (value('marks')) result.push(titleParagraph('Total marks: '+value('marks'),'right'))
    for (const line of value('instructions').split('\n')) {
      if (line) result.push({...titleParagraph(line),attrs:{qePart:'instructions'}})
      else if (value('instructions')) result.push({type:'paragraph',attrs:{qePart:'instructions'}})
    }
    if (value('calculator')!=='Unspecified') result.push(titleParagraph(value('calculator')+'.'))
    active.assessment.titleFields={...Object.fromEntries(form),linkMarks:form.has('linkMarks')}
    delete active.assessment.titleDesign
    insertTitleNodes(result)
  },'Insert')
}
function saveTitleTemplate() {
  const content=active.assessment.preface
  if (!content.length) return notify('Insert a test title before saving it as a template')
  titleDialog('Save test title template','Test title',title=>{
    library.titleTemplates ||= []
    const existing=library.titleTemplates.findIndex(template=>template.title===title)
    const template={id:crypto.randomUUID(),title,content:structuredClone(content)}
    if (existing<0) library.titleTemplates.push(template)
    else library.titleTemplates[existing]=template
    persist()
  })
}
function insertTitleTemplate() {
  const templates=library.titleTemplates || []
  if (!templates.length) return notify('Select a test title and save it as a template first')
  openDialog('Insert saved test title',fields([field('template','Template',templates[0].id,templates.map(item=>[item.title,item.id]))]),form=>{
    const template=templates.find(item=>item.id===form.get('template'))
    if (template) insertTitleNodes(template.content)
  },'Insert')
}
const setupTitles={typography:'Typography',templates:'Templates',markDisplay:'Marks & numbering',totals:'Assessment mark totals',defaults:'Question defaults',title:'Test title & student information',running:'Page headers & footers',layout:'Page layout & formatting',instructions:'Assessment instructions'}
function closeSetupEditor() {
  disposeSetup()
  disposeSetup=()=>{}
  setupEditor=null
  $('setupPanel').hidden=true
  $('questionPanel').hidden=false
  $('setupContent').querySelector('.setup-form')?.remove()
  document.querySelectorAll('[data-assessment-editor]').forEach(button=>button.removeAttribute('aria-current'))
}
let lastSetupSection='title'
function openSetupEditor(kind,variant) {
  lastSetupSection=kind==='totals'?'title':kind
  closeSetupEditor()
  setupEditor=kind
  $('questionPanel').hidden=true
  $('setupPanel').hidden=false
  dismissExpandedPreview()
  if (compactWorkspace.matches&&previewRequested) setPreviewVisibility(false,false)
  setWorkspaceMode('setup')
  $('setupHeading').textContent=setupTitles[kind]
  $('setupHint').textContent={
    templates:'Start with a saved assessment or reuse just its title block.',
    title:'Choose what appears above the first question. Turn fields on or off and use the arrows to reorder them.',
    running:'Edit the left, centre, and right areas. Insert fields for page numbers, course code, or the title.',
    layout:'Choose the paper size, orientation, and margins used in print.',
    instructions:'Write the directions students should see before the questions.',
    markDisplay:'Choose how questions, subquestions, and marks appear on the printed assessment.',
    typography:'Set the default typeface and size for the assessment.',
    totals:'Review totals by section and assessment category.',
    defaults:'Choose the layout for new groups of subquestions.',
  }[kind]
  $('setupOutlineToggle').hidden=!$('assessmentWorkspace').classList.contains('outline-closed')
  document.querySelector(`[data-assessment-editor="${kind}"]`)?.setAttribute('aria-current','page')

  const panel=element('form','setup-form')
  panel.onsubmit=event=>event.preventDefault()
  $('setupContent').append(panel)
  if (kind==='running') runningDialog(variant||'header',panel)
  else if (kind==='layout') mountLayoutPanel(panel)
  else if (kind==='title') mountTitlePanel(panel)
  else if (kind==='defaults') mountDefaultsPanel(panel)
  else if (kind==='totals') panel.append(markSummary())
  else if (kind==='markDisplay') {mountNumberingPanel(panel);mountMarkDisplay(panel)}
  else if (kind==='typography') mountTypographyPanel(panel)
  else if (kind==='templates') mountTemplatePanel(panel)
  else mountInstructionsPanel(panel)
}
function mountTemplatePanel(panel) {
  const pages=[
    ['Open assessment template…',actions.openTemplate],
    ['Save this assessment as a template…',actions.saveTemplate],
    ['Insert a saved title…',insertTitleTemplate],
    ['Save this title as a template…',saveTitleTemplate],
    ['Open sample assessment',actions.sample],
  ]
  for (const [label,run] of pages) {
    const button=element('button','secondary template-action',label)
    button.type='button'
    button.onclick=run
    panel.append(button)
  }
}
function liveFields(panel,definitions,callback) {
  panel.append(fields(definitions,true))
  const apply=()=>{
    if (!panel.checkValidity()) return
    callback(new FormData(panel))
  }
  panel.addEventListener('input',apply)
  panel.addEventListener('change',apply)
}
const markPositions=[['Right margin','right'],['After question text','end'],['Separate line','line']]
const markStyles=[...markFormats,'Hidden'].map((label,index)=>[label.replace('4','X'),String(index)])
function mountMarkDisplay(panel) {
  const rules=cleanMarkDisplay(active.assessment.markDisplay)
  const tiers=['Main question totals','Subquestion allocations','Nested subquestion allocations']
  const groups=rules.map((rule,index)=>{
    const group=element('fieldset','settings-group mark-display-group')
    group.append(element('legend','',tiers[index]),fields([
      {key:'enabled',label:'Show marks',type:'checkbox',value:rule.enabled},
      field('format','Printed format',String(rule.format),markStyles),
      field('placement','Position',rule.placement,markPositions),
    ],true))
    panel.append(group)
    return group
  })
  panel.onchange=()=>{
    active.assessment.markDisplay=groups.map(group=>({
      enabled:group.querySelector('[name=enabled]').checked,
      format:Number(group.querySelector('[name=format]').value),
      placement:group.querySelector('[name=placement]').value,
    }))
    updateAssessment()
  }
}
function mountLayoutPanel(panel) {
  const page=active.page
  liveFields(panel,[
    field('paper','Paper size',page.paper,Object.keys(pageSizes)),
    field('orientation','Orientation',page.orientation,['Portrait','Landscape']),
    ...['top','bottom','left','right'].map(key=>num(key,`${key[0].toUpperCase()+key.slice(1)} margin (inches)`,+(page[key]/96).toFixed(2),.125,2.39,'any')),
  ],form=>{
    const next={paper:form.get('paper'),orientation:form.get('orientation')}
    for (const key of ['top','bottom','left','right']) next[key]=Number(form.get(key))*96
    pageChanged(next)
    fitAutomaticPreview()
  })
}
function mountTypographyPanel(panel) {
  const data=active.assessment
  liveFields(panel,[
    field('font','Default font',data.font,[...$('fontFamily').options].map(item=>item.value)),
    num('size','Default text size (pt)',data.size,6,36),
    num('tab','Tab interval (inches)',+(active.page.tab/96).toFixed(2),.125,2.39,'any'),
  ],form=>{
    data.font=form.get('font')
    data.size=Number(form.get('size'))
    applyAssessmentStyle()
    pageChanged({tab:Number(form.get('tab'))*96})
    updateAssessment()
  })
}
function mountNumberingPanel(panel) {
  const numbering=control(field('numbering','Question numbering',active.assessment.numbering,[
    ['1.  2.  3.','%1.'],['1)  2)  3)','%1)'],['A.  B.  C.','%A.'],['I.  II.  III.','%I.'],
  ]))
  numbering.querySelector('select').onchange=event=>{
    active.assessment.numbering=event.target.value
    updateAssessment()
  }
  panel.append(numbering)
}
function mountDefaultsPanel(panel) {
  const data=active.assessment
  const current=cleanSubquestionLayout(data.subquestionDefaults).preset
  const presets=layoutChoices(current,preset=>{
    data.subquestionDefaults=cleanSubquestionLayout({preset})
    for (const button of presets.children) button.setAttribute('aria-pressed',button.dataset.preset===preset)
    updateAssessment()
  })
  panel.append(element('h3','','Default subquestion layout'),presets)
}
const titleSpecs=[
  ['student','Student name','Name: ____________________________'],['date','Date','Date: ____________________'],
  ['courseCode','Course code',''],['courseName','Course name',''],['assessmentTitle','Test title','Assessment'],
  ['subtitle','Subtitle',''],['className','Class or period',''],['teacher','Teacher name',''],
  ['marks','Total marks',''],['time','Time allowed',''],['calculator','Calculator permission',''],
]
function titleDesign() {
  const stored=active.assessment.titleDesign
  if (stored) return structuredClone(stored)
  const legacy=active.assessment.titleFields||{}
  return {layout:'Classic',items:titleSpecs.map(([key,label,defaultValue])=>({
    key,value:legacy[key]??(key==='assessmentTitle'?(active.title==='Untitled assessment'?defaultValue:active.title):defaultValue),
    enabled:key==='marks' ? legacy.linkMarks!==false||Boolean(legacy.marks) : key==='calculator' ? Boolean(legacy[key]&&legacy[key]!=='Unspecified') : Boolean(legacy[key]??defaultValue),
    alignment:'auto',bold:['assessmentTitle','courseCode','courseName'].includes(key),size:'',
    linked:key==='marks'&&(legacy.linkMarks!==false||!legacy.marks),
  }))}
}
function titleNode(item,layout) {
  const value=String(item.value||'').trim()
  if (!item.enabled||(!value && !(item.key==='marks'&&item.linked))) return null
  const prefix={teacher:'Teacher: ',className:'Class / period: ',time:'Time allowed: ',marks:'Total marks: '}
  const central=['assessmentTitle','subtitle','courseCode','courseName'].includes(item.key)
  const auto=layout==='Compact'?'left':item.key==='date'||item.key==='marks'?'right':central?'center':'left'
  const marks=[]
  if (item.bold) marks.push({type:'bold'})
  if (+item.size>=6) marks.push({type:'textStyle',attrs:{fontSize:item.size+'pt'}})
  const attrs={textAlign:item.alignment==='auto'?auto:item.alignment,qePart:'title'}
  const content=item.key==='marks'&&item.linked?[textNode('Total marks: ',marks),{type:'totalMarks'}]:[textNode((prefix[item.key]||'')+value,marks)]
  return {type:item.key==='assessmentTitle'?'heading':'paragraph',attrs:{...attrs,...(item.key==='assessmentTitle'?{level:1}:{})},content}
}
function applyTitleDesign(design) {
  const data=active.assessment
  let instructions=data.preface.filter(node=>node.attrs?.qePart==='instructions')
  if (!instructions.length && !data.titleDesign) {
    const legacy=data.titleFields?.instructions
    if (legacy?.trim()) instructions=legacy.trim().split('\n').map(line=>({
      type:'paragraph',attrs:{qePart:'instructions'},...(line?{content:[textNode(line)]}:{}),
    }))
    else if (!data.titleFields) instructions=data.preface.filter(node=>
      node.type==='paragraph' && !node.attrs?.qePart && !['center','right'].includes(node.attrs?.textAlign) &&
      !node.content?.some(part=>part.type==='totalMarks') &&
      !/^(Name|Date|Student|Course|Teacher|Class|Time allowed|Total marks):/i.test(editor.schema.nodeFromJSON(node).textContent.trim()))
      .map(node=>({...node,attrs:{...node.attrs,qePart:'instructions'}}))
  }
  data.titleDesign=structuredClone(design)
  data.titleFields ||= {}
  for (const item of design.items) data.titleFields[item.key]=item.enabled?item.value:''
  const title=[]
  for (let i=0;i<design.items.length;i++) {
    const item=design.items[i]
    const block=titleNode(item,design.layout)
    if (!block) continue
    const next=design.items[i+1]
    const paired=design.layout==='Classic' && item.key==='student' && next?.key==='date' && titleNode(next,design.layout)
    if (paired) {title.push({type:'columns',attrs:{count:2},content:[block,paired]});i++}
    else title.push(block)
  }
  data.preface=[...title,...instructions]
  updateAssessment()
  paginator.settings()
}
function mountTitlePanel(panel) {
  let design=titleDesign()
  const layout=control(field('titleLayout','Title layout',design.layout,['Classic','Stacked','Compact']))
  const templateButtons=element('div','modal-tools')
  const saveButton=element('button','secondary','Save title template…')
  saveButton.type='button'
  saveButton.onclick=()=>{
    titleDialog('Save title template','Test title',name=>{
      library.titleTemplates ||= []
      const template={id:crypto.randomUUID(),title:name,content:structuredClone(active.assessment.preface),design:structuredClone(design)}
      library.titleTemplates.push(template)
      persist()
    })
  }
  templateButtons.append(saveButton)
  if (library.titleTemplates?.length) {
    const saved=control(field('savedDesign','Use a template','',[['Choose…',''],...library.titleTemplates.map(item=>[item.title,item.id])]))
    saved.querySelector('select').onchange=event=>{
      const template=library.titleTemplates.find(item=>item.id===event.target.value)
      if (!template) return
      if (template.design) applyTitleDesign(template.design)
      else insertTitleNodes(template.content)
      openSetupEditor('title')
    }
    templateButtons.append(saved)
  }
  const list=element('div','title-field-list')
  const render=()=>{
    list.replaceChildren(...design.items.map((item,index)=>{
      const label=titleSpecs.find(entry=>entry[0]===item.key)?.[1]||item.key
      const row=element('div','title-field')
      const tools=element('div','title-field-heading')
      const enabled=control({key:'enabled',label,type:'checkbox',value:item.enabled})
      enabled.querySelector('input').onchange=event=>{item.enabled=event.target.checked;applyTitleDesign(design);setDisabled()}
      tools.append(enabled)
      for (const [offset,icon,direction] of [[-1,ArrowUp,'up'],[1,ArrowDown,'down']]) {
        const button=element('button')
        button.append(interfaceIcon(icon,15))
        button.type='button'
        button.setAttribute('aria-label',`Move ${label} ${direction}`)
        button.disabled=index+offset<0||index+offset>=design.items.length
        button.onclick=()=>{
          ;[design.items[index],design.items[index+offset]]=[design.items[index+offset],design.items[index]]
          applyTitleDesign(design);render()
        }
        tools.append(button)
      }
      const properties=element('div','title-field-values')
      const value=item.key==='calculator'?control(field('value','Permission',item.value,[['Choose…',''],'Calculator permitted','Calculator not permitted'])):control(field('value','Text',item.value))
      const input=value.querySelector('input,select')
      input.setAttribute('aria-label',label+' text')
      input.oninput=()=>{item.value=input.value;applyTitleDesign(design)}
      const alignment=control(field('alignment','Alignment',item.alignment,[['Default','auto'],['Left','left'],['Centre','center'],['Right','right']]))
      alignment.querySelector('select').onchange=event=>{item.alignment=event.target.value;applyTitleDesign(design)}
      const size=control(num('fieldSize','Size (pt)',item.size,6,72))
      size.querySelector('input').oninput=event=>{
        if (event.target.validity.valid) {item.size=event.target.value;applyTitleDesign(design)}
      }
      const bold=control({key:'bold',label:'Bold',type:'checkbox',value:item.bold})
      bold.querySelector('input').onchange=event=>{item.bold=event.target.checked;applyTitleDesign(design)}
      const formatting=element('details','title-field-format')
      formatting.append(element('summary','','Formatting'),alignment,size,bold)
      properties.append(value,formatting)
      if (item.key==='marks') {
        const linked=control({key:'linked',label:'Use calculated total',type:'checkbox',value:item.linked})
        linked.querySelector('input').onchange=event=>{item.linked=event.target.checked;applyTitleDesign(design);setDisabled()}
        properties.append(linked)
      }
      function setDisabled() {
        properties.querySelectorAll('input,select').forEach(control=>{control.disabled=!item.enabled})
        if (item.key==='marks' && item.linked) input.disabled=true
      }
      setDisabled()
      row.append(tools,properties)
      return row
    }))
  }
  layout.querySelector('select').onchange=event=>{design.layout=event.target.value;applyTitleDesign(design)}
  const instructions=element('button','secondary','Edit assessment instructions')
  instructions.type='button'
  instructions.onclick=()=>openSetupEditor('instructions')
  templateButtons.append(instructions)
  panel.append(layout,templateButtons,list)
  render()
}
function mountInstructionsPanel(panel) {
  const data=active.assessment
  const current=data.titleFields?.instructions ?? data.preface.filter(item=>item.attrs?.qePart==='instructions')
    .map(item=>editor.schema.nodeFromJSON(item).textContent).join('\n')
  liveFields(panel,[{key:'assessmentInstructions',label:'Instructions printed before the questions',type:'textarea',value:current}],form=>{
    const value=form.get('assessmentInstructions')
    data.titleFields ||= {}
    data.titleFields.instructions=value
    data.preface=data.preface.filter(node=>node.attrs?.qePart!=='instructions')
    for (const line of value.trim().split('\n')) {
      if (line) data.preface.push({type:'paragraph',attrs:{qePart:'instructions'},content:[textNode(line)]})
      else if (value.trim()) data.preface.push({type:'paragraph',attrs:{qePart:'instructions'}})
    }
    updateAssessment()
  })
}
function sectionDialog(section) {
  openDialog(section?'Edit section':'Add section',fields([field('name','Section name',section?.title||'')]),form=>{
    const title=form.get('name').trim().slice(0,100)
    if (section) section.title=title
    else {
      const next=freshSection(title||'Section '+(active.assessment.sections.length+1))
      active.assessment.sections.push(next)
      selectedSection=next.id
    }
    updateAssessment()
  },section?'Save':'Add')
}
function addQuestion(level=1,group=false) {
  if (!mathEditor.finish()) return false
  const current=currentEntry()
  const section=active.assessment.sections.find(item=>item.id===selectedSection)||active.assessment.sections[0]
  let destination=section.questions
  if (level>1 && current) {
    if (current.level===level-1) destination=current.question.children
    else if (current.level===level) destination=current.items
    else return notify(level===3?'Select a subquestion first':'Select a question first')
  } else if (level>1) return notify('Select a parent question first')
  // The first editable line is already a question in the assessment model.
  // Reuse it when the teacher starts writing through the outline.
  if (level===1&&!group&&current&&!$('editorEmpty').hidden) {
    const draft=current.question
    if (draft.marks===null&&!draft.children.length&&!draft.allocations.length&&draft.work==='None'&&
        !draft.category&&!draft.breakBefore&&draft.keep&&!draft.start&&!draft.format&&!draft.markOverride&&
        !draft.answer.content.some(node=>node.type!=='paragraph'||node.content?.length)&&
        !draft.scheme.content.some(node=>node.type!=='paragraph'||node.content?.length)) {
      selectQuestion(draft.id,true)
      return true
    }
  }
  const question=freshQuestion()
  if (group) question.children.push(freshQuestion())
  const index=current && current.items===destination ? destination.indexOf(current.question)+1 : destination.length
  destination.splice(index,0,question)
  outlineFilter=''
  $('questionFilter').value=''
  selectQuestion(question.id,true)
  updateAssessment()
  return true
}
function duplicateQuestion(entry) {
  if (!mathEditor.finish()) return
  const {question,items}=entry
  const duplicate=cloneQuestion(question)
  items.splice(items.indexOf(question)+1,0,duplicate)
  selectQuestion(duplicate.id,true)
  updateAssessment()
}
function deleteQuestion(entry) {
  const {question,items}=entry
  openDialog('Delete question',element('p','','Remove this question and its subquestions from the assessment?'),()=>{
    const index=items.indexOf(question)
    items.splice(index,1)
    if (selectedId===question.id || !currentEntry()) {
      const next=items[index]||items[index-1]||entries(active.assessment)[0]?.question
      if (next) selectQuestion(next.id)
      else selectedId=null
    }
    updateAssessment()
  },'Delete')
}
function questionActionsFor(entry) {
  const {question,items,section,level}=entry
  const index=items.indexOf(question)
  return [
    ['Edit question',()=>selectQuestion(question.id,true)],
    ['Duplicate question',()=>duplicateQuestion(entry)],
    ['Add subquestion',()=>{selectQuestion(question.id);addQuestion(level+1)},level>=3],
    ['Move up',()=>moveQuestion(question.id,items,items[index-1]?.id),index===0],
    ['Move down',()=>moveQuestion(question.id,items,items[index+2]?.id),index===items.length-1],
    [question.breakBefore?'Remove page break':'Start on new page',()=>{question.breakBefore=!question.breakBefore;updateAssessment()}],
    ['Move to section…',()=>openDialog('Move question to section',fields([
      field('section','Section',section.id,active.assessment.sections.map(item=>[item.title||'Main section',item.id])),
    ]),form=>moveQuestion(question.id,active.assessment.sections.find(item=>item.id===form.get('section')).questions))],
    ['Save to question bank…',()=>titleDialog('Save to question bank',questionText(question),title=>{
      library.questionBank ||= []
      library.questionBank.push({id:crypto.randomUUID(),title,question:cloneQuestion(question)})
      persist()
    })],
    ['Delete question…',()=>deleteQuestion(entry)],
  ]
}
function showQuestionContext(entry,x,y) {
  menuReturnFocus=$('outlineItems').querySelector(`[data-question="${CSS.escape(entry.question.id)}"] .outline-select`)
  numberingMenu.replaceChildren(...questionActionsFor(entry).map(([label,action,disabled])=>{
    const button=element('button',label.startsWith('Delete')?'menu-danger':'',label)
    button.setAttribute('role','menuitem')
    button.disabled=Boolean(disabled)
    button.onclick=()=>{closeNumberingMenu();action()}
    return button
  }))
  numberingMenu.hidden=false
  numberingMenu.style.left=Math.max(0,Math.min(x,innerWidth-numberingMenu.offsetWidth-8))+'px'
  numberingMenu.style.top=Math.max(0,Math.min(y,innerHeight-numberingMenu.offsetHeight-8))+'px'
  numberingMenu.querySelector('button:not(:disabled)')?.focus()
}
function questionMenu() {
  const entry=currentEntry()
  if (!entry) return
  const choices=element('div','dialog-fields')
  for (const [label,action,disabled] of questionActionsFor(entry)) {
    const button=element('button',label.startsWith('Delete')?'destructive-choice':'secondary',label)
    button.type='button'
    button.disabled=Boolean(disabled)
    button.onclick=()=>{closeDialog();action()}
    choices.append(button)
  }
  openDialog('Question actions',choices,()=>{},'Done')
}
function customLayout(parent,minimum=1) {
  const previous=planSubquestions(parent,active.assessment.subquestionDefaults)
  if (previous.preset!=='custom') {
    previous.rows.forEach((row,index)=>row.cells.forEach(({question,span},column)=>{
      question.subquestionCell={span:span===previous.columns&&previous.columns>1?'full':span,newRow:index>0&&column===0}
    }))
  }
  const columns=Math.max(previous.columns,minimum)
  parent.subquestionLayout=cleanSubquestionLayout({...previous,preset:'custom',columns})
  return parent.subquestionLayout
}
function layoutButton(label,listener) {
  const button=element('button','secondary',label)
  button.type='button'
  button.onclick=listener
  return button
}
function layoutChoices(selected,onSelect,options=layoutPresets) {
  const choices=element('div','layout-presets')
  const diagrams={stacked:[1,1],two:[2,2],three:[3,3],four:[4,4],'two-full':[2,1],'full-two':[1,2],custom:[3,1]}
  for (const [key,label] of options) {
    const button=layoutButton(label,()=>onSelect(key))
    button.dataset.preset=key
    button.setAttribute('aria-pressed',key===selected)
    const icon=element('span','layout-glyph')
    icon.setAttribute('aria-hidden','true')
    for (const count of diagrams[key]) {
      const row=element('span')
      for (let i=0;i<count;i++) row.append(element('i'))
      icon.append(row)
    }
    button.prepend(icon)
    choices.append(button)
  }
  return choices
}
function subquestionLayoutDialog(parent) {
  const content=element('div','subquestion-layout-editor')
  const presets=element('div','layout-presets')
  const detailed=element('div','layout-detail')
  content.append(presets,detailed)
  let dragging=null
  function commit(next,redraw=true) {
    parent.subquestionLayout=next?cleanSubquestionLayout(next):null
    parent.columns=1
    updateAssessment()
    if (redraw) render()
  }
  function render() {
    const layout=planSubquestions(parent,active.assessment.subquestionDefaults)
    presets.replaceChildren(...layoutChoices(layout.preset,key=>{
      if (key==='custom') commit(customLayout(parent,2))
      else commit({...layout,preset:key})
    }).children)
    detailed.replaceChildren()
    const general=fields([
      ...(layout.preset==='custom'?[num('layoutColumns','Columns',layout.columns,1,4)]:[]),
      num('columnGap','Column gap (px)',layout.columnGap,0,64),
      num('rowGap','Row gap (px)',layout.rowGap,0,96),
      field('alignment','Row height',layout.alignment,[['Independent heights, top aligned','independent'],['Equal height within each row','equal']]),
      {key:'separators',label:'Show column separators',type:'checkbox',value:layout.separators},
      {key:'borders',label:'Show cell borders',type:'checkbox',value:layout.borders},
    ],true)
    for (const key of ['separators','borders']) {
      const label=general.querySelector(`[name=${key}]`).closest('label')
      label.classList.add('grid-decoration',key)
      const glyph=element('span','grid-decoration-glyph')
      glyph.setAttribute('aria-hidden','true')
      label.prepend(glyph)
    }
    general.onchange=event=>{
      const input=event.target
      if (!input.value||!input.validity.valid) return
      const key=input.name==='layoutColumns'?'columns':input.name
      commit({...layout,[key]:input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value})
    }
    detailed.append(general)
    if (layout.columns>1) {
      const widths=element('div','layout-widths')
      const strip=element('div','layout-width-strip')
      const template=weights=>weights.map(weight=>`minmax(0,${weight}fr)`).join(' ')
      strip.style.gridTemplateColumns=template(layout.weights)
      for (let index=0;index<layout.columns;index++) {
        const track=element('div','layout-track',String(index+1))
        const weight=control(num('weight','Column '+(index+1)+' width',Number(layout.weights[index].toFixed(2)),.1,20,'any'))
        weight.querySelector('input').onchange=event=>{
          if (!event.target.value||!event.target.validity.valid) return
          const weights=[...layout.weights];weights[index]=Number(event.target.value)
          commit({...layout,weights})
        }
        if (index<layout.columns-1) {
          const handle=element('button','layout-width-handle')
          handle.type='button'
          handle.setAttribute('aria-label','Resize columns '+(index+1)+' and '+(index+2))
          handle.title='Drag or use arrow keys to resize columns'
          const adjust=delta=>{
            const weights=[...layout.weights]
            const sum=weights[index]+weights[index+1]
            weights[index]=Math.min(sum-.1,Math.max(.1,weights[index]+delta))
            weights[index+1]=sum-weights[index]
            return weights
          }
          handle.onpointerdown=event=>{
            event.preventDefault()
            handle.setPointerCapture(event.pointerId)
            const start=event.clientX,scale=layout.weights.reduce((a,b)=>a+b,0)/strip.clientWidth
            let latest=layout.weights
            const move=pointer=>{
              latest=adjust((pointer.clientX-start)*scale)
              strip.style.gridTemplateColumns=template(latest)
              commit({...layout,weights:latest},false)
            }
            handle.addEventListener('pointermove',move)
            handle.addEventListener('lostpointercapture',()=>{
              handle.removeEventListener('pointermove',move)
              commit({...layout,weights:latest})
            },{once:true})
          }
          handle.onkeydown=event=>{
            if (!['ArrowLeft','ArrowRight'].includes(event.key)) return
            event.preventDefault()
            commit({...layout,weights:adjust(event.key==='ArrowLeft'?-.1:.1)})
            detailed.querySelectorAll('.layout-width-handle')[index]?.focus()
          }
          track.append(handle)
        }
        strip.append(track)
        widths.append(weight)
      }
      detailed.append(element('p','field-hint','Column widths are relative. Drag a divider or enter a width.'),strip,widths)
    }
    const grid=element('div','layout-live-grid')
    const labels=entries(active.assessment)
    function move(id,target,after=false) {
      if (id===target) return
      const source=parent.children.findIndex(child=>child.id===id)
      if (source<0) return
      const [child]=parent.children.splice(source,1)
      const index=parent.children.findIndex(item=>item.id===target)
      parent.children.splice(index<0?parent.children.length:index+(after?1:0),0,child)
      updateAssessment()
      render()
    }
    layout.rows.forEach(row=>{
      const line=element('div','layout-live-row')
      line.style.gridTemplateColumns=layout.weights.map(weight=>`minmax(0,${weight}fr)`).join(' ')
      for (const {question,start,span} of row.cells) {
        const item=element('div','layout-live-cell')
        item.style.gridColumn=`${start+1} / span ${span}`
        item.draggable=true
        item.dataset.child=question.id
        const label=labels.find(item=>item.question.id===question.id)?.label||''
        const caption=element('strong','',label+' ')
        const summary=element('span')
        presentQuestion(summary,question)
        caption.append(summary)
        item.append(caption)
        item.ondragstart=event=>{dragging=question.id;event.dataTransfer.setData('text/plain',dragging);event.dataTransfer.effectAllowed='move'}
        item.ondragover=event=>{if (dragging){event.preventDefault();item.dataset.drop='true'}}
        item.ondragleave=event=>{if (!item.contains(event.relatedTarget))delete item.dataset.drop}
        item.ondrop=event=>{
          event.preventDefault()
          const box=item.getBoundingClientRect()
          if (dragging) move(dragging,question.id,event.clientX>box.left+box.width*.65)
          dragging=null
        }
        item.ondragend=()=>{dragging=null;grid.querySelectorAll('[data-drop]').forEach(node=>delete node.dataset.drop)}
        const index=parent.children.indexOf(question)
        const order=element('div','layout-order')
        for (const [delta,icon,desc] of [[-1,'←','earlier'],[1,'→','later']]) {
          const button=layoutButton(icon,()=>move(question.id,parent.children[index+(delta<0?-1:2)]?.id))
          button.setAttribute('aria-label',`Move ${label} ${desc}`)
          button.disabled=index+delta<0||index+delta>=parent.children.length
          order.append(button)
        }
        item.append(order)
        if (layout.preset==='custom') {
          const config=cleanSubquestionCell(question.subquestionCell)
          const controls=fields([
            field('span','Span',String(config.span),[...Array.from({length:layout.columns},(_,i)=>[String(i+1),String(i+1)]),['Full width','full']]),
            {key:'newRow',label:'New row',type:'checkbox',value:config.newRow},
            {key:'breakBefore',label:'New page',type:'checkbox',value:question.breakBefore},
          ])
          controls.onchange=event=>{
            const input=event.target
            if (input.name==='breakBefore') question.breakBefore=input.checked
            else question.subquestionCell={...config,[input.name]:input.type==='checkbox'?input.checked:input.value==='full'?'full':Number(input.value)}
            updateAssessment();render()
          }
          item.append(controls)
        }
        line.append(item)
      }
      grid.append(line)
    })
    detailed.append(grid)
    if (parent.subquestionLayout||parent.columns>1) detailed.append(layoutButton('Use assessment default',()=>commit(null)))
  }
  openDialog('Subquestion layout',content,()=>{},'Done')
  render()
}
function renderQuestionProperties(entry) {
  const properties=$('questionProperties')
  properties.hidden=!entry
  $('questionMarksField').hidden=!entry
  if (!entry) {$('propertyTotal').hidden=true;return}
  const {question}=entry
  const total=questionMarks(question).total
  const marks=$('questionMarks')
  if (marks!==document.activeElement) marks.value=question.marks??''
  marks.placeholder=total ? String(formatMarks(total)) : 'Auto'
  $('propertyTotal').hidden=!(question.marks===null&&(question.children.length||question.allocations.length))
  $('propertyTotal').textContent='Calculated: '+formatMarks(total)+' marks'
  const host=$('propertyFields')
  const values=()=>{
    const result={start:0,format:'',...question,height:+(question.height/96).toFixed(2),marks:question.marks??''}
    return result
  }
  if (host.dataset.question!==question.id) {
    host.dataset.question=question.id
    const data=values()
    const basics=fields([
      field('work','Working space',data.work,['None','Blank','Answer line','Lined','Graph paper','Coordinate plane']),
      num('height','Height (inches)',data.height,.13,8,'any'),
      {key:'keep',label:'Keep question together',type:'checkbox',value:data.keep},
      {key:'breakBefore',label:'Start on a new page',type:'checkbox',value:data.breakBefore},
    ],true)
    basics.classList.add('quick-properties')
    host.replaceChildren(basics)
    const additional=element('details','more-properties')
    additional.open=advancedPropertiesOpen
    additional.ontoggle=()=>{if (additional.isConnected) advancedPropertiesOpen=additional.open}
    additional.append(element('summary','','Question options'),fields([
      field('category','Category',data.category,categories.map(name=>[name||'None',name])),
      num('start','Start number (0 continues)',question.start||0,0,9999),
      {...field('format','Numbering pattern',question.format||''),placeholder:'%1. or %a)'},
      {key:'markOverride',label:'Override assessment mark display',type:'checkbox',value:question.markOverride},
      field('markFormat','Printed marks',String(question.markFormat),markStyles),
      field('markPlacement','Marks position',question.markPlacement,markPositions),
    ],true))
    const columns=element('button','secondary','Selected text columns…')
    columns.type='button'
    columns.onclick=()=>actions.columns()
    additional.append(columns)
    host.append(additional)
    const commit=event=>{
      const input=event.target
      if (!input.name) return
      input.setCustomValidity('')
      if (!input.validity.valid) return
      const {name,value}=input
      if (name==='height'&&value) question.height=Math.round(Number(value)*96)
      else if (['start','markFormat'].includes(name)) question[name]=Number(value)
      else if (name==='format') {
        if (value&&!/%[1aAiI]/.test(value)) {input.setCustomValidity('Enter a numbering placeholder such as %1 or %a.');input.reportValidity();return}
        question.format=value.trim().slice(0,40)
      }
      else if (input.type==='checkbox') question[name]=input.checked
      else question[name]=value
      updateAssessment()
    }
    host.oninput=event=>{if (event.target.type==='number') commit(event)}
    host.onchange=event=>{if (event.target.type!=='number') commit(event)}
  }
  const data=values()
  host.querySelectorAll('[name]').forEach(input=>{
    if (input.name==='height') {input.disabled=question.work==='None';input.closest('label').hidden=input.disabled}
    if (['markFormat','markPlacement'].includes(input.name)) input.disabled=!question.markOverride
    if (input===document.activeElement) return
    if (input.type==='checkbox') input.checked=data[input.name]
    else input.value=data[input.name]
  })
}
function focusQuestionProperty(key) {
  const input=key==='marks'?$('questionMarks'):$('propertyFields').querySelector(`[name="${key}"]`)
  const group=input?.closest('details')
  if (group) group.open=true
  input?.focus()
}
function questionBankDialog() {
  const bank=library.questionBank||[]
  if (!bank.length) return openDialog('Question bank',element('p','','Use a question’s actions menu to save it to the bank.'),()=>{},'Done')
  openDialog('Question bank',fields([field('question','Saved question',bank[0].id,bank.map(item=>[item.title,item.id]))]),form=>{
    const item=bank.find(item=>item.id===form.get('question'))
    const section=active.assessment.sections.find(item=>item.id===selectedSection)||active.assessment.sections[0]
    const clone=cloneQuestion(item.question)
    section.questions.push(clone)
    selectQuestion(clone.id)
    updateAssessment()
  },'Insert question')
}
function markSummary() {
  const summary=totals(active.assessment)
  const contents=element('div','dialog-fields')
  const pairs=[['Assessment total',summary.total],...active.assessment.sections.map(section=>[section.title||'Main section',summary.sections.get(section.id).total]),
    ...Object.entries(summary.categories),['Uncategorized',Math.max(0,summary.total-Object.values(summary.categories).reduce((a,b)=>a+b,0))]]
  for (const [label,value] of pairs) contents.append(element('div','',`${label} · ${formatMarks(value)} marks`))
  return contents
}
function fitPreview(entirePage=false) {
  const paper=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pw')) || 816
  const workspace=document.querySelector('.workspace')
  if (!workspace.clientWidth) return
  let scale=(workspace.clientWidth-26)/paper
  if (entirePage) {
    const height=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ph'))||1056
    scale=Math.min(scale,(workspace.clientHeight-32)/height)
  }
  setZoom(scale*100,false)
}
function multipleChoice() {
  openDialog('Insert multiple-choice options',fields([{key:'options',label:'Options, one per line',type:'textarea'}]),form=>{
    const options=form.get('options').split('\n').map(line=>line.trim()).filter(Boolean)
    if (options.length<2) throw new Error('Enter at least two options.')
    insert({type:'orderedList',attrs:{type:'A'},content:options.map(text=>({
      type:'listItem',content:[titleParagraph(text)],
    }))})
  },'Insert')
}
const tableActions={
  'Add row above':'addRowBefore','Add row below':'addRowAfter','Delete row':'deleteRow',
  'Add column left':'addColumnBefore','Add column right':'addColumnAfter','Delete column':'deleteColumn',
  'Toggle header row':'toggleHeaderRow','Merge selected cells':'mergeCells','Split cell':'splitCell','Delete table':'deleteTable',
}
const actions={
  new:()=>{addDocument(createDocument());editor.commands.focus();return true},
  open:()=>chooseDocument(),
  openTemplate:()=>chooseDocument(true),
  duplicate:()=>titleDialog('Make a copy',active.title+' copy',title=>addDocument(copyDocument(active,title)),'Create copy'),
  rename:()=>titleDialog('Rename document',active.title,title=>{$('docName').value=active.title=title;saveSoon()}),
  export:downloadEditable,
  exportWord:downloadWord,
  import:()=>chooseFile('import'),
  print,
  delete:()=>openDialog('Delete saved document',element('p','',`Delete “${active.title}” from this browser?`),()=>{
    library.documents=library.documents.filter(item=>item!==active)
    if (!library.documents.length) library.documents.push(createDocument())
    switchDocument(library.documents[0])
  },'Delete'),
  saveTemplate:()=>titleDialog('Save as template',active.title+' template',title=>{
    library.documents.push(copyDocument(active,title,true))
    persist()
  }),
  sample:()=>{addDocument(createDocument(sample.title,sample.doc,cleanPage(sample.page)));editor.commands.focus()},
  find:findDialog,
  selectall:()=>editor.chain().focus().selectAll().run(),
  zoomout:()=>setZoom(zoom-10),zoomin:()=>setZoom(zoom+10),zoomreset:()=>setZoom(100),
  outline:()=>{const closed=$('assessmentWorkspace').classList.toggle('outline-closed');$('outlineToggle').hidden=$('setupOutlineToggle').hidden=!closed;rememberWorkspace({showOutline:!closed});if (previewRequested) fitAutomaticPreview()},
  equation:()=>mathEditor.open(),
  image:()=>chooseFile('image'),
  imageOptions:()=>{
    const selected=selectedAtom('image')
    if (!selected) return notify('Select an image first')
    const {width,position,alt}=selected.attrs
    openDialog('Image size and position',fields([
      num('width','Width (px)',width||320,24,1200),field('position','Position',position,['Left','Center','Right']),field('alt','Alternative text',alt),
    ]),form=>editor.commands.updateAttributes('image',{width:Number(form.get('width')),position:form.get('position'),alt:form.get('alt')}))
  },
  table:()=>openDialog('Insert table',fields([num('rows','Rows',3,1,30),num('columns','Columns',3,1,12),
    {key:'header',label:'Header row',type:'checkbox',value:true}],true),form=>{
    editor.chain().focus().insertTable({rows:Number(form.get('rows')),cols:Number(form.get('columns')),withHeaderRow:form.has('header')}).run()
  },'Insert'),
  tableOptions:()=>{
    if (!editor.isActive('table')) return notify('Place the cursor inside a table')
    const available=Object.keys(tableActions).filter(label=>label!=='Merge selected cells' || editor.state.selection instanceof CellSelection)
    openDialog('Table options',fields([field('operation','Operation',available[0],available)]),form=>{
      if (!editor.commands[tableActions[form.get('operation')]]()) throw new Error('This operation is unavailable for the current cells.')
    })
  },
  pagebreak:()=>breakAfterNumberedParagraph(editor) || insert([{type:'pageBreak'},{type:'paragraph'}]),
  header:()=>runningDialog(),
  number:()=>pageChanged({running:toggleNumbers(active.page)}),
  assessmentSettings:()=>openSetupEditor('layout'),testTitle:titleDialogInsert,saveTitle:saveTitleTemplate,insertTitle:insertTitleTemplate,
  columns:()=>{
    const current=ancestor('columns')
    const choices=[['stacked','One column'],['two','Two columns'],['three','Three columns']]
    let count=current?.node.attrs.count||2
    const picker=layoutChoices(choices[count-1][0],key=>{
      count=choices.findIndex(([value])=>value===key)+1
      for (const button of picker.children) button.setAttribute('aria-pressed',button.dataset.preset===key)
    },choices)
    openDialog('Text columns',picker,()=>{
      if (current && count===1) editor.commands.lift('columns')
      else if (current) editor.commands.updateAttributes('columns',{count})
      else if (count>1 && !editor.chain().focus().wrapIn('columns',{count}).run()) throw new Error('Select one or more full document paragraphs.')
    })
  },
  font:()=>openDialog('Font',fields([
    field('family','Family',$('fontFamily').value,[...$('fontFamily').options].map(item=>item.value)),
    num('size','Size (pt)',Number($('fontSize').value)||12,6,96),
  ]),form=>editor.chain().focus().setFontFamily(form.get('family')).setFontSize(form.get('size')+'pt').run()),
  heading:()=>openDialog('Paragraph style',fields([field('kind','Style',String(editor.getAttributes('heading').level||0),
    [['Normal text','0'],['Heading 1','1'],['Heading 2','2'],['Heading 3','3']])]),form=>{
    const level=Number(form.get('kind'))
    const chain=editor.chain().focus()
    if (!level) chain.setParagraph().run()
    else if (!chain.setHeading({level}).run()) throw new Error('Headings are available outside question paragraphs.')
  }),
  keep:()=>paragraphAttrs({keepWithNext:!editor.state.selection.$from.parent.attrs.keepWithNext}),
  line:()=>{
    const attrs=editor.state.selection.$from.parent.attrs
    openDialog('Line and paragraph spacing',fields([
      num('lineHeight','Line spacing',attrs.lineHeight||1.25,.8,4,.05),
      num('marginTop','Before (px)',attrs.marginTop||0,0,96),
      num('marginBottom','After (px)',attrs.marginBottom??8,0,96),
    ]),form=>paragraphAttrs(Object.fromEntries([...form].map(([key,value])=>[key,Number(value)]))))
  },
  margins:()=>{
    const page=active.page
    openDialog('Page setup',fields([
      field('paper','Paper size',page.paper,Object.keys(pageSizes)),field('orientation','Orientation',page.orientation,['Portrait','Landscape']),
      ...['top','bottom','left','right'].map(key=>num(key,`${key[0].toUpperCase()+key.slice(1)} margin (inches)`,Number((page[key]/96).toFixed(2)),.125,2.39,'any')),
    ],true),form=>{
      const attrs=Object.fromEntries(form)
      for (const key of ['top','bottom','left','right']) attrs[key]=Number(attrs[key])*96
      pageChanged(attrs)
    })
  },
  tabs:()=>openDialog('Tab stops',fields([num('tab','Repeat interval (inches)',Number((active.page.tab/96).toFixed(2)),.125,2.39,'any')]),
    form=>pageChanged({tab:Number(form.get('tab'))*96})),
  indent:()=>indent(1),outdent:()=>indent(-1),
  question:()=>addQuestion(),subquestion:()=>addQuestion(2),roman:()=>addQuestion(3),
  numbering:()=>numberingDialog(),
  total:()=>insert({type:'totalMarks'}),
  choices:multipleChoice,working:()=>workingDialog(),workingEdit:()=>workingDialog(true),
  answerline:()=>insert({type:'workingSpace',attrs:{kind:'Answer line',height:28}}),
  graphpaper:()=>insert({type:'workingSpace',attrs:{kind:'Graph paper',height:144}}),
  graph:()=>graphDialog(),plane:()=>graphDialog(false,'Coordinate plane'),geometry:()=>graphDialog(false,'Triangle'),graphicEdit:()=>graphDialog(true),
  wordcount:()=>{
    const content=element('div','dialog-fields')
    for (const id of ['questionStatus','marksStatus','pageStatus']) content.append(element('div','',$(id).textContent))
    openDialog('Document statistics',content,()=>{},'Done')
  },
}
const editableAtoms={
  equationInline:actions.equation,equationBlock:actions.equation,
  workingSpace:actions.workingEdit,diagram:actions.graphicEdit,image:actions.imageOptions,
}
const commandMarks={bold:'bold',italic:'italic',underline:'underline',strikeThrough:'strike',superscript:'superscript',subscript:'subscript',insertUnorderedList:'bulletList',insertOrderedList:'orderedList'}
const alignCommands={justifyLeft:'left',justifyRight:'right',justifyCenter:'center',justifyFull:'justify'}
const formattingCommands={
  undo:'undo',redo:'redo',bold:'toggleBold',italic:'toggleItalic',underline:'toggleUnderline',strikeThrough:'toggleStrike',
  superscript:'toggleSuperscript',subscript:'toggleSubscript',insertUnorderedList:'toggleBulletList',insertOrderedList:'toggleOrderedList',
}
const menus=[...document.querySelectorAll('.menu-wrap')]
function closeMenus() {
  for (const menu of menus) {
    menu.classList.remove('open')
    menu.firstElementChild.setAttribute('aria-expanded','false')
  }
}
for (const menu of menus) {
  const trigger=menu.firstElementChild
  trigger.setAttribute('aria-expanded','false')
  trigger.onclick=()=>{
    const open=menu.classList.contains('open')
    closeMenus()
    if (!open) {
      menu.classList.add('open')
      trigger.setAttribute('aria-expanded','true')
      const pop=menu.lastElementChild
      pop.style.left=''
      pop.style.right=''
      if (pop.getBoundingClientRect().right>innerWidth) {pop.style.left='auto';pop.style.right='0'}
    }
  }
  trigger.addEventListener('keydown',event=>{
    if (event.key==='ArrowDown') {
      event.preventDefault()
      if (!menu.classList.contains('open')) trigger.click()
      menu.querySelector('.menu-pop button').focus()
    }
  })
  menu.lastElementChild.addEventListener('keydown',event=>{
    const items=[...menu.lastElementChild.querySelectorAll('button')]
    const index=items.indexOf(document.activeElement)
    if (event.key==='Escape') {closeMenus();trigger.focus()}
    if (event.key==='ArrowDown' || event.key==='ArrowUp') {
      event.preventDefault()
      items[(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length].focus()
    }
  })
}
document.addEventListener('pointerdown',event=>{
  if (!event.target.closest('.menu-wrap')) closeMenus()
  if (event.target.closest('button[data-cmd],button[data-action],.menu-trigger')) event.preventDefault()
})
document.addEventListener('click',event=>{
  const button=event.target.closest('button')
  if (!button) return
  if (button.dataset.action || button.dataset.cmd) closeMenus()
  if (button.dataset.cmd && mathEditor.runHistory(button.dataset.cmd)) return
  if ((button.dataset.cmd || (button.dataset.action && button.dataset.action!=='equation')) && !mathEditor.finish({focus:true})) return
  if (button.dataset.action) actions[button.dataset.action]()
  if (button.dataset.cmd) {
    const cmd=button.dataset.cmd
    const chain=editor.chain().focus()
    if (alignCommands[cmd]) chain.setTextAlign(alignCommands[cmd]).run()
    else if (formattingCommands[cmd]) chain[formattingCommands[cmd]]().run()
  }
})
$('docName').addEventListener('input',()=>{
  active.title=$('docName').value.trim().slice(0,120)||'Untitled assessment'
  if (!active.assessment.titleFields?.assessmentTitle) paginator.settings()
  saveSoon()
})
$('docName').addEventListener('blur',()=>{$('docName').value=active.title})
$('outlineToggle').onclick=$('setupOutlineToggle').onclick=actions.outline
$('closeOutline').onclick=actions.outline
$('printBtn').onclick=$('printFromPreview').onclick=actions.print
$('zoomMinus').onclick=actions.zoomout
$('zoomPlus').onclick=actions.zoomin
$('zoomValue').onclick=actions.zoomreset
$('zoomSlider').oninput=event=>setZoom(Number(event.target.value))
$('fontFamily').onchange=event=>editor.chain().focus().setFontFamily(event.target.value).run()
$('fontSize').onchange=event=>editor.chain().focus().setFontSize(event.target.value+'pt').run()
$('textColor').onchange=event=>editor.chain().focus().setColor(event.target.value).run()
$('highlightColor').onchange=event=>editor.chain().focus().setHighlight({color:event.target.value}).run()
document.addEventListener('keydown',event=>{
  if (dialog.open || event.target.closest?.('.inline-equation-editor') || (!event.metaKey&&!event.ctrlKey)) return
  const shortcut={f:'find',n:'new',o:'open',p:'print',s:'save',0:'zoomreset','+':'zoomin','=':'zoomin','-':'zoomout'}[event.key.toLowerCase()]
  if (shortcut && !event.altKey && !(shortcut==='find' && setupEditor)) {
    event.preventDefault()
    if (shortcut==='save') persist()
    else actions[shortcut]()
  }
})
document.querySelectorAll('.margin-handle').forEach(handle=>{
  handle.addEventListener('pointerdown',event=>{
    const kind=handle.classList.contains('left')?'left':'right'
    const start=active.page[kind], x=event.clientX
    handle.setPointerCapture(event.pointerId)
    const move=pointer=>pageChanged({[kind]:start+(pointer.clientX-x)/(zoom/100)*(kind==='left'?1:-1)})
    handle.addEventListener('pointermove',move)
    handle.addEventListener('lostpointercapture',()=>handle.removeEventListener('pointermove',move),{once:true})
  })
})
for (const [action,icon] of Object.entries({image:ImageIcon,table:Table2,graph:ChartNoAxesCombined,plane:Grid2X2,geometry:Triangle})) {
  const button=document.querySelector(`.insert-icon[data-action="${action}"]`)
  button.replaceChildren(lucide(icon,{width:16,height:16,'aria-hidden':'true'}),element('span','insert-label',{image:'Image',table:'Table',graph:'Graph',plane:'Grid',geometry:'Shape'}[action]))
}
const toolbarIcons={
  '[data-cmd=undo]':Undo2,'[data-cmd=redo]':Redo2,'[data-cmd=bold]':Bold,'[data-cmd=italic]':Italic,
  '[data-cmd=underline]':Underline,'[data-cmd=strikeThrough]':Strikethrough,'[data-cmd=superscript]':SuperscriptIcon,
  '[data-cmd=subscript]':SubscriptIcon,'[data-cmd=justifyLeft]':AlignLeft,'[data-cmd=justifyCenter]':AlignCenter,
  '[data-cmd=justifyRight]':AlignRight,'[data-cmd=insertUnorderedList]':List,'[data-cmd=insertOrderedList]':ListOrdered,
  '[data-action=indent]':IndentIncrease,'[data-action=outdent]':IndentDecrease,'[data-action=line]':MoveVertical,
}
for (const [selector,icon] of Object.entries(toolbarIcons)) {
  const button=document.querySelector('.toolbar '+selector)
  button.setAttribute('aria-label',button.title)
  button.replaceChildren(lucide(icon,{width:16,height:16,'aria-hidden':'true'}))
}
function interfaceIcon(icon,size=17) {
  return lucide(icon,{width:size,height:size,'aria-hidden':'true'})
}
for (const [id,icon] of Object.entries({
  fileBtn:FileText,exportBtn:Download,printBtn:Printer,assessmentSettings:Settings2,
  addQuestion:Plus,locateQuestion:LocateFixed,expandQuestion:Maximize2,closeOutline:PanelLeftClose,outlineToggle:PanelLeftOpen,expandPreview:Maximize2,closePreview:X,
})) {
  const button=$(id)
  if (id==='expandPreview'||id==='closePreview') button.replaceChildren(interfaceIcon(icon))
  else button.prepend(interfaceIcon(icon))
}
for (const [key,icon] of Object.entries({
  title:Heading,running:PanelTop,layout:PanelsTopLeft,instructions:ListChecks,markDisplay:CheckSquare,
  totals:Calculator,defaults:LayoutGrid,typography:Type,templates:FolderOpen,
})) {
  document.querySelector(`[data-assessment-editor="${key}"]`).prepend(interfaceIcon(icon))
}
const appSettings=document.querySelector('[aria-label="Settings and help"]')
appSettings.replaceChildren(interfaceIcon(SlidersHorizontal))
for (const [id,icon,size=16] of [
  ['modalClose',X,18],['questionActions',MoreHorizontal,17],['previewToggle',ChevronLeft,20],
  ['previousQuestion',ChevronLeft,16],['nextQuestion',ChevronRight,16],
  ['previousPage',ChevronLeft,15],['nextPage',ChevronRight,15],
  ['zoomMinus',Minus,15],['zoomPlus',Plus,15],
]) {
  $(id)?.replaceChildren(interfaceIcon(icon,size))
}
document.querySelector('.outline-create .menu-trigger')?.replaceChildren(interfaceIcon(ChevronDown,16))
$('insertMenuToggle')?.replaceChildren(document.createTextNode('Insert '),interfaceIcon(ChevronDown,14))
document.querySelector('.format-more .menu-trigger')?.replaceChildren(document.createTextNode('Style '),interfaceIcon(ChevronDown,14))
function navigateQuestion(delta) {
  const positions=entries(active.assessment)
  const items=positions.filter(item=>item.level===1)
  const root=questionRoot(positions.find(item=>item.question.id===selectedId),positions)
  const next=items[items.indexOf(root)+delta]
  if (!next) return
  collapsedSections.delete(next.section.id)
  $('questionFilter').value=''
  outlineFilter=''
  selectQuestion(next.question.id,true)
  $('outlineItems').querySelector(`[data-question="${CSS.escape(next.question.id)}"]`)?.scrollIntoView({block:'nearest'})
}
$('previousQuestion').onclick=()=>navigateQuestion(-1)
$('nextQuestion').onclick=()=>navigateQuestion(1)
$('locateQuestion').onclick=()=>{
  if (!previewRequested) setPreviewVisibility(true)
  requestAnimationFrame(()=>{
    const node=$('printEditor').querySelector(`[data-question-id="${CSS.escape(selectedId||'')}"]`)
    const viewport=node?.closest('.workspace')
    if (!viewport) return
    const top=node.getBoundingClientRect().top-viewport.getBoundingClientRect().top
    viewport.scrollTop+=top-30
    node.classList.add('preview-located')
    setTimeout(()=>node.classList.remove('preview-located'),850)
  })
}
$('startWriting').onclick=()=>{
  if (!currentEntry()) addQuestion()
  else editor.view.focus()
}
$('startTitle').onclick=()=>openSetupEditor('title')
document.querySelectorAll('[data-assessment-editor]').forEach(button=>button.onclick=()=>openSetupEditor(button.dataset.assessmentEditor))
$('backToQuestion').onclick=$('setupDone').onclick=()=>{closeSetupEditor();setWorkspaceMode('build');if (currentEntry()) editor.view.focus()}
const workspacePanels=document.querySelectorAll('[data-workspace-panel]')
const compactWorkspace=matchMedia('(max-width: 950px)')
let previewRequested=library.preferences?.previewVisible===true
function rememberWorkspace(changes) {
  library.preferences={...library.preferences,...changes}
  persist()
}
function capturePreviewPosition() {
  const viewport=$('pdfPreview').querySelector('.workspace')
  return {left:viewport.scrollLeft,top:viewport.scrollTop,width:viewport.clientWidth,page:Number($('previewPage').value)}
}
function restorePreviewPosition(position) {
  if (!position) return
  $('pdfPreview').querySelector('.workspace').scrollTo(position)
}
function setPreviewVisibility(enabled,remember=true) {
  const wasOpen=previewRequested
  if (!enabled&&wasOpen) {
    drawerPosition=expandedView?.position||capturePreviewPosition()
    dismissExpandedPreview()
  }
  previewRequested=enabled
  $('assessmentWorkspace').dataset.preview=enabled?'shown':'hidden'
  const toggle=$('previewToggle')
  toggle.setAttribute('aria-expanded',enabled)
  toggle.hidden=enabled
  $('pdfPreview').inert=!enabled
  syncDrawerInteraction()
  if (remember) rememberWorkspace({previewVisible:enabled})
  if (enabled&&paginator) {
    if (mathEditor.project()) renderPreview()
    renderReviewSummary()
    if (drawerPosition) {
      const position=drawerPosition
      drawerPosition=null
      requestAnimationFrame(()=>{
        if (previewSizing!=='manual'&&position.width!==$('pdfPreview').querySelector('.workspace').clientWidth) {
          fitAutomaticPreview()
          requestAnimationFrame(()=>navigatePreviewPage(position.page))
        } else restorePreviewPosition(position)
      })
    } else if (!wasOpen||!remember) requestAnimationFrame(fitAutomaticPreview)
  }
}
function syncDrawerInteraction() {
  const workspace=$('assessmentWorkspace')
  const covered=previewRequested&&(compactWorkspace.matches||workspace.classList.contains('preview-expanded'))
  for (const panel of workspace.querySelectorAll(':scope > :is(.setup-navigation,.assessment-outline,.question-panel)')) panel.inert=covered
}
function showWorkspacePanel(panel) {
  if (!compactWorkspace.matches) return
  $('assessmentWorkspace').dataset.panel=panel
  workspacePanels.forEach(button=>button.setAttribute('aria-pressed',button.dataset.workspacePanel===panel))
}
function setWorkspaceMode(mode) {
  const workspace=$('assessmentWorkspace')
  workspace.dataset.mode=mode
  $('assessmentSettings').setAttribute('aria-pressed',mode==='setup')
  if (mode==='setup') {
    workspace.classList.remove('editor-expanded')
    updateEditorExpansion(false)
  } else if (setupEditor) closeSetupEditor()
  showWorkspacePanel('editor')
  if (previewRequested&&paginator) requestAnimationFrame(fitAutomaticPreview)
}
$('assessmentSettings').onclick=()=>{
  if (setupEditor) $('backToQuestion').click()
  else openSetupEditor(lastSetupSection)
}
workspacePanels.forEach(button=>button.onclick=()=>{
  if (compactWorkspace.matches&&previewRequested) setPreviewVisibility(false)
  showWorkspacePanel(button.dataset.workspacePanel)
})
function updateEditorExpansion(expanded) {
  const button=$('expandQuestion')
  const label=expanded?'Restore editor':'Expand editor'
  button.setAttribute('aria-pressed',expanded)
  button.setAttribute('aria-label',label)
  button.title=label
  button.replaceChildren(interfaceIcon(expanded?Minimize2:Maximize2),element('span','header-action-label',label))
}
$('expandQuestion').onclick=()=>{
  updateEditorExpansion($('assessmentWorkspace').classList.toggle('editor-expanded'))
  if (previewRequested) fitAutomaticPreview()
}
$('previewToggle').onclick=()=>{
  setPreviewVisibility(true)
  $('closePreview').focus({preventScroll:true})
}
$('closePreview').onclick=()=>{
  setPreviewVisibility(false)
  $('previewToggle').focus({preventScroll:true})
}
compactWorkspace.addEventListener('change',()=>{
  syncDrawerInteraction()
  setWorkspaceMode($('assessmentWorkspace').dataset.mode||'build')
})
function toggleInsertMenu(open) {
  $('questionInsertMenu').hidden=!open
  $('insertMenuToggle').setAttribute('aria-expanded',open)
}
$('insertMenuToggle').onclick=event=>{
  const opening=$('questionInsertMenu').hidden
  toggleInsertMenu(opening)
  if (opening && event.detail===0) [...$('questionInsertMenu').querySelectorAll('button')].find(button=>button.getClientRects().length)?.focus()
}
$('questionInsertMenu').addEventListener('keydown',event=>{
  if (!['ArrowDown','ArrowUp'].includes(event.key)) return
  const buttons=[...$('questionInsertMenu').querySelectorAll('button')].filter(button=>button.getClientRects().length)
  const index=buttons.indexOf(document.activeElement)
  buttons[(index+buttons.length+(event.key==='ArrowDown'?1:-1))%buttons.length].focus()
  event.preventDefault()
})
document.addEventListener('click',event=>{
  if (!event.target.closest('#insertMenuToggle')) toggleInsertMenu(false)
})
document.addEventListener('keydown',event=>{
  if (event.key==='Escape'&&!$('questionInsertMenu').hidden) {
    toggleInsertMenu(false)
    $('insertMenuToggle').focus()
  }
})
$('subquestionQuick').onclick=()=>addQuestion(2)
$('subquestionLayout').onclick=()=>{const entry=currentEntry();if (entry?.question.children.length) subquestionLayoutDialog(entry.question)}
$('subquestionSpan').onchange=event=>{
  const entry=currentEntry()
  if (!entry?.parent) return
  const span=event.target.value==='full'?'full':Number(event.target.value)
  customLayout(entry.parent,typeof span==='number'?span:1)
  entry.question.subquestionCell={...cleanSubquestionCell(entry.question.subquestionCell),span}
  updateAssessment()
}
$('subSubquestionQuick').onclick=()=>addQuestion(3)
$('questionFilter').oninput=event=>{outlineFilter=event.target.value;refreshStats()}
$('outlineItems').addEventListener('keydown',event=>{
  if (!['ArrowDown','ArrowUp'].includes(event.key)||!event.target.matches('.outline-select')) return
  const items=[...$('outlineItems').querySelectorAll('.outline-select')]
  const index=items.indexOf(event.target)
  const next=items[index+(event.key==='ArrowDown'?1:-1)]
  if (next) {event.preventDefault();next.focus()}
})
$('guideButton').onclick=()=>{
  const content=element('div','guide-content')
  const steps=[
    ['Set up the test','Open Assessment settings to edit the title, directions, paper, and headers.'],
    ['Write questions','Type directly in a question or part. Choose Equation or use the shortcut shown on its button to start typing math. Press Tab to move between slots, then Tab at the end to return to text.'],
    ['Set marks and organize','Enter marks beside the question number. Use Subquestion layout for side-by-side parts, or drag questions in the list to reorder them.'],
    ['Check and print','Open the PDF preview to check page breaks.'],
  ]
  for (const [heading,description] of steps) {
    const step=element('section')
    step.append(element('h3','',heading),element('p','',description))
    content.append(step)
  }
  const sample=element('button','secondary','Open sample assessment')
  sample.type='button'
  sample.onclick=()=>{closeDialog();actions.sample()}
  content.append(sample)
  openDialog('Using QEDraft',content,()=>{},'Done')
}
$('questionMarks').oninput=event=>{
  const question=currentEntry()?.question
  if (!question||!event.target.validity.valid) return
  const value=event.target.value
  question.marks=value===''?null:Number(value)
  if (value==='') question.allocations=[]
  updateAssessment()
}
$('addQuestion').onclick=()=>addQuestion()
$('addQuestionGroup').onclick=()=>{closeMenus();addQuestion(1,true)}
$('addSection').onclick=()=>{closeMenus();sectionDialog()}
$('questionActions').onclick=questionMenu
$('openBank').onclick=questionBankDialog
function fitPreferredPreview() {
  const mode=library.preferences?.previewFit
  if (mode==='actual') setZoom(100,false)
  else fitPreview(mode==='page')
}
function fitAutomaticPreview() {
  if (expandedView) fitPreview(true)
  else if (previewSizing==='default') fitPreferredPreview()
  else if (previewSizing==='width'||previewSizing==='page') fitPreview(previewSizing==='page')
}
function applyPreferences() {
  const closed=library.preferences?.showOutline===false
  $('assessmentWorkspace').classList.toggle('outline-closed',closed)
  $('outlineToggle').hidden=$('setupOutlineToggle').hidden=!closed
  const workspace=$('assessmentWorkspace')
  const {outlineWidth,editorShare,previewShare}=library.preferences||{}
  if (Number.isFinite(outlineWidth)) workspace.style.setProperty('--outline-width',Math.max(160,Math.min(380,outlineWidth))+'px')
  const previousShare=Number.isFinite(editorShare)?100-editorShare-(closed?6:(outlineWidth||254)+12)/workspace.clientWidth*100:undefined
  const width=previewShare??previousShare
  if (Number.isFinite(width)) workspace.style.setProperty('--preview-width',Math.max(20,Math.min(65,width))+'cqw')
  setPreviewVisibility(previewRequested,false)
  setWorkspaceMode($('assessmentWorkspace').dataset.mode||'build')
}
$('preferencesButton').onclick=()=>openDialog('Application preferences',fields([
  field('previewFit','Default preview zoom',library.preferences?.previewFit||'width',[
    ['Fit width','width'],['Fit page','page'],['Actual size','actual'],
  ]),
  {key:'showOutline',label:'Show assessment outline on desktop',type:'checkbox',value:library.preferences?.showOutline!==false},
]),form=>{
  library.preferences={...library.preferences,previewFit:form.get('previewFit'),showOutline:form.has('showOutline')}
  applyPreferences()
  previewSizing='default'
  if (previewRequested) fitAutomaticPreview()
  persist()
},'Save preferences')
const previewPage=$('previewPage')
function syncPreviewPage() {
  const [current,count]=($('pageStatus').textContent.match(/\d+/g)||[1,1]).map(Number)
  if (previewPage.options.length!==count)
    previewPage.replaceChildren(...Array.from({length:count},(_,index)=>option(String(index+1))))
  previewPage.value=String(current)
  $('pageCount').textContent='of '+count
  $('previousPage').disabled=current<=1
  $('nextPage').disabled=current>=count
  if (previewRequested) renderReviewSummary()
}
function navigatePreviewPage(value) {
  const target=$('sheets').children[Number(value)-1]
  if (!target) return
  const viewport=target.closest('.workspace')
  viewport.scrollTop+=target.getBoundingClientRect().top-viewport.getBoundingClientRect().top-12
}
previewPage.onchange=()=>navigatePreviewPage(previewPage.value)
$('previousPage').onclick=()=>navigatePreviewPage(Number(previewPage.value)-1)
$('nextPage').onclick=()=>navigatePreviewPage(Number(previewPage.value)+1)
new MutationObserver(syncPreviewPage).observe($('pageStatus'),{childList:true,subtree:true,characterData:true})
syncPreviewPage()
$('fitPreview').onclick=()=>{previewSizing='width';fitPreview()}
$('fitPage').onclick=()=>{previewSizing='page';fitPreview(true)}
const fullscreenWorkspace=document.querySelector('.app-shell')
function previewExpanded(expanded) {
  const workspace=$('assessmentWorkspace')
  if (expanded===workspace.classList.contains('preview-expanded')) return
  const previousView=expandedView
  if (expanded) expandedView={zoom,mode:previewSizing,position:capturePreviewPosition()}
  else expandedView=null
  workspace.classList.toggle('preview-expanded',expanded)
  syncDrawerInteraction()
  const button=$('expandPreview')
  const label=expanded?'Restore side preview':'Full-screen preview'
  button.setAttribute('aria-pressed',expanded)
  button.setAttribute('aria-label',label)
  button.replaceChildren(interfaceIcon(expanded?Minimize2:Maximize2))
  button.title=label
  $('printFromPreview').hidden=!expanded
  if (expanded) {
    const page=Number($('previewPage').value)
    fitPreview(true)
    requestAnimationFrame(()=>navigatePreviewPage(page))
  } else if (previousView) {
    previewSizing=previousView.mode
    setZoom(previousView.zoom,false)
    requestAnimationFrame(()=>restorePreviewPosition(previousView.position))
  }
}
function dismissExpandedPreview() {
  previewExpanded(false)
  if (document.fullscreenElement===fullscreenWorkspace) document.exitFullscreen().catch(()=>{})
}
$('expandPreview').onclick=()=>{
  if ($('assessmentWorkspace').classList.contains('preview-expanded')) dismissExpandedPreview()
  else {
    previewExpanded(true)
    fullscreenWorkspace.requestFullscreen?.().catch(()=>{})
  }
}
document.addEventListener('fullscreenchange',()=>{
  if (!document.fullscreenElement) previewExpanded(false)
  if (!previewRequested) $('previewToggle').focus({preventScroll:true})
})
document.addEventListener('keydown',event=>{
  if (event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open]')&&
      $('assessmentWorkspace').classList.contains('preview-expanded')&&!document.fullscreenElement) {
    dismissExpandedPreview()
    $('expandPreview').focus()
  }
})
function previewAtom(element,type) {
  const candidates=[]
  const matches=(candidate,attrs)=>Object.entries(attrs).every(([key,value])=>
    candidate.getAttribute('data-'+key.toLowerCase())===JSON.stringify(value))
  editor.state.doc.descendants((node,pos)=>{
    if (node.type.name===type&&matches(element,node.attrs)) candidates.push({node,pos})
  })
  if (!candidates.length) return null
  const root=element.closest('[data-question-id]')
  const ordinal=root ? [...root.querySelectorAll(`[data-qe="${type}"]`)]
    .filter(candidate=>matches(candidate,candidates[0].node.attrs)).indexOf(element) : 0
  const found=candidates[ordinal]
  if (found) editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,found.pos)))
  return found
}
let suppressPreviewClick=false
$('printEditor').addEventListener('click',event=>{
  if (suppressPreviewClick) return
  const setup=event.target.closest('[data-assessment-part]')?.dataset.assessmentPart
  if (setup) {openSetupEditor(setup==='instructions'?'instructions':'title');return}
  const atom=event.target.closest('.mark,.working-space,.diagram')
  const generated=atom?.dataset.qeid ? JSON.parse(atom.dataset.qeid) : ''
  const id=generated||event.target.closest('[data-question-id]')?.dataset.questionId
  if (!id) return
  selectQuestion(id,true)
  if (!atom) return
  if (atom.classList.contains('mark')) {
    focusQuestionProperty('marks')
  } else if (generated) focusQuestionProperty('height')
  else if (atom.classList.contains('diagram') && previewAtom(atom,'diagram')) actions.graphicEdit()
  else if (atom.classList.contains('working-space') && previewAtom(atom,'workingSpace')) actions.workingEdit()
})
$('printEditor').addEventListener('pointerdown',event=>{
  const target=event.target.closest('.working-space,.diagram')
  if (!target) return
  const box=target.getBoundingClientRect()
  const generated=target.dataset.qeid ? JSON.parse(target.dataset.qeid) : ''
  const diagram=target.classList.contains('diagram')&&!generated
  if (box.bottom-event.clientY>10 || (diagram&&box.right-event.clientX>15)) return
  const id=generated||target.closest('[data-question-id]')?.dataset.questionId
  if (!id) return
  const question=entries(active.assessment).find(item=>item.question.id===id)?.question
  if (!question) return
  event.preventDefault()
  target.setPointerCapture(event.pointerId)
  const start=diagram?event.clientX:event.clientY
  const property=diagram?'width':'height'
  const previous=target.style[property]
  const original=generated?question.height:JSON.parse(target.dataset[property])
  let moved=false
  const dimension=pointer=>Math.max(diagram?100:16,Math.min(diagram?1200:768,
    Math.round(original+((diagram?pointer.clientX:pointer.clientY)-start)/(zoom/100))))
  const move=pointer=>{
    moved ||= Math.abs((diagram?pointer.clientX:pointer.clientY)-start)>3
    if (moved) target.style[property]=dimension(pointer)+'px'
  }
  const cleanup=()=>{
    document.removeEventListener('pointermove',move)
    document.removeEventListener('pointerup',finish)
    document.removeEventListener('pointercancel',cancel)
  }
  const finish=pointer=>{
    cleanup()
    if (!moved) return
    suppressPreviewClick=true
    setTimeout(()=>{suppressPreviewClick=false},0)
    if (generated) {
      question.height=dimension(pointer)
      updateAssessment()
    } else {
      selectQuestion(id)
      const match=previewAtom(target,diagram?'diagram':'workingSpace')
      if (!match) {target.style[property]=previous;return}
      const next={...match.node.attrs,[property]:dimension(pointer)}
      if (diagram) next.height=Math.max(65,Math.min(650,Math.round(match.node.attrs.height*next.width/original)))
      editor.view.dispatch(editor.state.tr.setNodeMarkup(match.pos,undefined,next))
    }
  }
  const cancel=()=>{cleanup();target.style[property]=previous}
  document.addEventListener('pointermove',move)
  document.addEventListener('pointerup',finish,{once:true})
  document.addEventListener('pointercancel',cancel,{once:true})
})
for (const divider of document.querySelectorAll('.panel-resize')) {
  const isOutline=divider.dataset.panel==='outline'
  const workspace=$('assessmentWorkspace')
  const panel=isOutline?$('outlinePanel'):$('previewDrawer')
  const direction=isOutline?1:-1
  const size=value=>{
    if (isOutline) {
      const width=Math.max(160,Math.min(value,380))
      workspace.style.setProperty('--outline-width',width+'px')
      return width
    }
    const sidebar=(setupEditor?workspace.querySelector('.setup-navigation'):$('outlinePanel')).offsetWidth
    const limit=workspace.clientWidth-sidebar-427
    const share=Math.max(332,Math.min(value,limit,workspace.clientWidth*.65))/workspace.clientWidth*100
    workspace.style.setProperty('--preview-width',share+'cqw')
    return share
  }
  const finish=value=>{
    if (value!==undefined) rememberWorkspace({[isOutline?'outlineWidth':'previewShare']:value})
    if (previewRequested) fitAutomaticPreview()
  }
  divider.onpointerdown=event=>{
    divider.setPointerCapture(event.pointerId)
    workspace.dataset.resizing=''
    const start=event.clientX,width=panel.offsetWidth
    let value
    const move=pointer=>{value=size(width+direction*(pointer.clientX-start))}
    divider.addEventListener('pointermove',move)
    divider.addEventListener('lostpointercapture',()=>{
      divider.removeEventListener('pointermove',move)
      delete workspace.dataset.resizing
      finish(value)
    },{once:true})
  }
  divider.onkeydown=event=>{
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return
    event.preventDefault()
    workspace.dataset.resizing=''
    const value=size(panel.offsetWidth+direction*(event.key==='ArrowLeft'?-16:16))
    panel.getBoundingClientRect()
    delete workspace.dataset.resizing
    finish(value)
  }
}
window.addEventListener('resize',()=>{
  if (previewRequested) fitAutomaticPreview()
})
window.addEventListener('beforeprint',()=>mathEditor.finish())
window.addEventListener('pagehide',()=>{mathEditor.finish();persist()})
document.addEventListener('visibilitychange',()=>{if (document.hidden) persist()})

switchDocument(active)
applyPreferences()
