import {createSetupPanels} from './setup-panels.js'
import {$,actionButton,element,option,control,downloadFile,fields,field,fieldError,fileName,num,bindDisclosure,plainMessage,showOption} from './dom.js'
import {createDialogs} from './dialogs.js'
import {renderOutline,updateOutlineLabel,questionText as outlineQuestionText,presentQuestion} from './outline.js'
import {cleanSubquestionCell,cleanSubquestionLayout,layoutPresets,planSubquestions} from './subquestion-layout.js'
import {Fragment,Slice} from '@tiptap/pm/model'
import {normalizeAssessmentMarks,cloneQuestion,composeAssessment,coveredParts,entries,formatMarks,freshQuestion,freshSection,isPristineQuestion,migrateAssessment,markSignature,markIssue,questionMarks,startsWithParts,totals} from './authoring.js'
import {runningSettings} from './running.js'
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
import { NodeSelection, Selection } from '@tiptap/pm/state'
import {GapCursor} from '@tiptap/pm/gapcursor'

import {createMathEditor,InlineEquationEditor} from './math-editor.js'
import {
  createElement as lucide, Undo2, Redo2, AlignLeft, AlignCenter, AlignRight, List, ListOrdered,
  IndentIncrease, IndentDecrease, Printer, Heading, PanelTop, PanelsTopLeft, ListChecks, CheckSquare, Calculator, Image as ImageIcon, Table2, Triangle, MoveVertical,
  FileText, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Maximize2, Minimize2, Settings, CircleHelp, Layers, CirclePlus, MoveHorizontal, Scan, Eye, Download, Plus, X, Type, LayoutGrid, FolderOpen, LocateFixed,
  Bold, Italic, Underline, Strikethrough, Superscript as SuperscriptIcon, Subscript as SubscriptIcon,
  ChevronDown, ChevronLeft, ChevronRight, Minus, MoreHorizontal, ArrowUp, ArrowDown, SlidersHorizontal,
} from 'lucide'
import {AnswerBlank,AnswerBlanks,AssessmentDisplay,AssessmentGroup,AssessmentMark,Columns,Diagram,EquationBlock,EquationInline,PageBreak,PageLayout,ParagraphFormatting,Question,SubquestionCell,SubquestionRow,TabCharacter,TestTable,TestTableRow,TotalMarks,WorkingSpace} from './extensions.js'
import {cleanPrintStyle,fonts,pageSizes,titleSpecs} from './model.js'
import {drawGraphic,drawWork,graphicDefaults,prepareGraphic,validateGraphic} from './graphics.js'
import {createGraphicForm} from './graphic-form.js'
import {hiddenPicture,pictureSource,shrinkSource} from './images.js'
import {cleanPage,createDocument,hasRemotePictures,hasRoom,isFull,isRemote,loadLibrary,loadPreferences,libraryRecovery,markLibraryCleared,nativeLimit,savedDocument,storageKey,withLibraryLock,readNative,safeImage,saveLibrary,savePreferences,syncLibrary} from './storage.js'
import {createPaginator} from './pagination.js'
import {createLibrary} from './library.js'
import {bindMarkInput,explainMarks,marksHidden,marksText} from './mark-controls.js'
import {coverTotal,linkedPattern} from './cover-total.js'
import {createReviewPanel} from './review-panel.js'
import {createRunningPanel} from './running-panel.js'
import {emptyPrompt} from './review.js'
import {hasSections,indexQuestions,mainSection,moveInAssessment,numberIssues,pathAfter,planMove,shortLabel} from './question-order.js'
import {createHistory,packTest,unpackTest} from './history.js'
import {createFind} from './find.js'
import {createTestName,printedTitle} from './test-name.js'
import {compactWidth,paneBounds} from './workspace-layout.js'
import {moveWorkspace,previewSettled} from './preview-motion.js'
import {bindRoving,mountEditorCommands} from './editor-commands.js'
import {createFeedback,flash} from './feedback.js'
import {createShortcuts,scopeNames} from './shortcuts.js'
import {printedHeight,spaceOf,startingHeight,withSpace} from './answer-space.js'
import {createSpaceControl,spaceMenu} from './space-control.js'
import {createQuestionSettings,settingsSummary} from './question-settings.js'
import {createPageOverlay} from './page-overlay.js'
import {createPageSpace} from './page-space.js'
import {createPageResize} from './page-resize.js'
import {createPageMarks} from './page-marks.js'
import {placeInPrompt} from './page-map.js'
import {createPageMove} from './page-move.js'
import {createPageWriting,fromTest,reopened} from './page-writing.js'
import {titleBlocks} from './title-lines.js'
import {createViewLayout} from './view-layout.js'
import {createPageContext} from './page-context.js'
import {createPageList} from './page-list.js'
import {createPageInspector} from './page-inspector.js'
import {createMathBar} from './math-bar.js'
import {createPageRunning} from './page-running.js'
import {createPageInsert} from './page-insert.js'
import {addPage,movePage,pageUnits,removePage,unitOf} from './page-order.js'
import {applyHeadingTemplate,copyName,describeCover,designFits,dropStaleDesign,extraBlocks,headingPreview} from './preface.js'
import {sample} from './sample.js'

const library=loadLibrary()
const preferences=loadPreferences(library)
const transientDrafts=new WeakSet()
function newDraft() {
  const title='Untitled test · '+new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'}).format(new Date())
  const draft=createDocument(title)
  transientDrafts.add(draft)
  return draft
}
// The sample is saved only once it is changed, so looking at it leaves nothing in My tests.
const samples=new WeakSet()
function sampleTest() {
  let title=sample.title
  for (let copy=2;library.documents.some(item=>item.title===title);copy++) title=sample.title+' '+copy
  const test=createDocument(title,sample.doc,cleanPage(sample.page))
  transientDrafts.add(test)
  samples.add(test)
  return test
}
let active=library.documents.find(item=>item.id===library.active) || library.documents.find(item=>!item.template) || newDraft()
let activeDirty=false, libraryDirty=false
const selectionByQuestion=new Map()
const selectionByTest=new WeakMap()
const history=createHistory(item=>({
  ...packTest({title:item.title,page:item.page,assessment:item.assessment}),
  selection:selectedId,
  cursor:cursorNow(),
}),snapshot=>{
  // Undo on the page stays on the page. When it fills the screen there is no writing panel to go to.
  const onPage=previewRequested && $('pdfPreview').contains(document.activeElement)
  Object.assign(active,unpackTest(snapshot))
  selectedId=snapshot.selection
  const entry=currentEntry()||entries(active.assessment)[0]
  selectedId=entry?.question.id
  pendingSectionId=null
  testName.show()
  applyAssessmentStyle()
  paginator.settings()
  updateAssessment(null,false)
  setupChanged(true)
  if (snapshot.cursor && selectedId===snapshot.selection) selectionByQuestion.set(selectedId,snapshot.cursor)
  else selectionByQuestion.delete(selectedId)
  selectQuestion(selectedId,!onPage && !writingOnPage())
  if (writingOnPage() && snapshot.cursor && currentEntry()) pageWriting.setCursor(currentEntry().question,snapshot.cursor,true)
})
function restoreCursor(view,cursor) {
  if (!cursor) return
  try {view.view.dispatch(view.state.tr.setSelection(Selection.fromJSON(view.state.doc,cursor)))} catch {}
}

let editor, paginator, zoom=100, saveTimer, fileMode
// The test is written on its own printed pages, or one question at a time beside them. Both change the same test.
const views=['document','question']
let view=views.find(name=>name===(new URLSearchParams(location.search).get('view')||preferences.view))||'document'
const writingOnPage=()=>view==='document'
/** How many pages are side by side. */
const pagesAcross=()=>writingOnPage() && preferences.twoPages===true ? 2 : 1
/** Where the cursor is in the words of the selected question. */
function cursorNow() {
  if (writingOnPage()) return preview ? pageWriting.cursorIn(currentEntry()?.question) : null
  return [...questionEditors].find(([question])=>question?.id===selectedId)?.[1].editor.state.selection.toJSON()??null
}
function keepCursor() {
  const cursor=selectedId && editor ? cursorNow() : null
  if (cursor) selectionByQuestion.set(selectedId,cursor)
}
let previewSizing='default', drawerPosition=null, expandedView=null
// The size picked with the slider or its buttons. In a panel too narrow for it the page is shown smaller, unless it
// was picked to be wider than the panel in the first place.
let pickedZoom={zoom:100,wider:false}
let draggingPanel=false
let outlineFilter=''
let preview, selectedId
/** The question that is selected on the page as a whole, with no cursor in it. @type {string|null} */
let wholeQuestion=null
// A section that was just added is where the next question goes, once. Otherwise new questions follow the selected one.
let pendingSectionId=null
const pendingSection=()=>active.assessment.sections.find(section=>section.id===pendingSectionId)
const addingSection=()=>pendingSection()||currentEntry()?.section||active.assessment.sections[0]
const currentEntry=()=>entries(active.assessment).find(item=>item.question.id===selectedId)
const questionEditors=new Map()
function questionRoot(entry,positions) {
  while (entry?.parent) entry=positions.find(item=>item.question===entry.parent)
  return entry
}
let setupEditor=null,disposeSetup=()=>{},setupSnapshot=null,setupSession=0
const collapsedQuestions=new Set()
const collapsedSections=new Set()
const runningFields=()=>({course:active.assessment.titleFields?.courseCode||'',title:active.assessment.titleFields?.assessmentTitle||active.title,date:new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric'}).format(new Date())})
// Everything that leaves the open equation asks here first, before it changes anything.
const finishEditing=reason=>{
  if (instructionsDraft) {
    $('setupContent').querySelector('.instructions-choice button')?.focus()
    return false
  }
  pageOverlay.cancel()
  return mathEditor.finish({reason})
}
const focusWriting=()=>{
  if (writingOnPage() && currentEntry()) focusOnPage(selectedId)
  else if (currentEntry() || writingOnPage()) editor.view.focus()
  else $('addQuestion').focus()
}
const dialogs=createDialogs({getEditor:()=>editor,finishEditing:()=>finishEditing('dialog')})
const {dialog,open:openDialog,close:closeDialog,value:dialogValue}=dialogs
const feedback=createFeedback({
  getSaveState:()=>({
    error:saveProblem,
    draft:mathEditor.hasPendingChanges() ? 'Equation not yet saved' : instructionsDraft ? 'Instructions not yet saved' : '',
    unsaved:activeDirty||libraryDirty,
    transient:transientDrafts.has(active) ? samples.has(active)?'Example, not saved':'New test' : '',
  }),
  // An open equation has its own steps, and they come first.
  canStep:direction=>mathEditor.canStep(direction) ?? history.can(active,direction),
  dismissed:task=>{if (task==='file') waitingPicture=null;focusWriting()},
})
const {notify,clearNotice,progress,showError,clearError}=feedback
// Why the latest changes are not saved, until they are.
let saveProblem=''
// Instructions typed over formatted ones wait here until the teacher accepts the plain text.
let instructionsDraft=false
// A test stays as it is on screen while a dialog, equation or review is using it.
const busyTest=()=>(instructionsDraft || dialog.open || review.active || mathEditor.hasDraft()) ? active.id : undefined
let pendingConflict=null
function applyMerge({updated,removed,copies}) {
  const test=active
  const affected=new Set([...updated,...removed])
  for (const item of new Set([...library.documents,...(library.deleted||[]),test])) {
    if (!affected.has(item.id)) continue
    history.reset(item)
    selectionByTest.delete(item)
    if (item.assessment) for (const {question} of entries(item.assessment)) selectionByQuestion.delete(question.id)
  }
  if (copies.includes(test.id)) {
    pendingConflict=test
    testName.show()
    paginator.settings()
  } else if (removed.includes(test.id) || updated.includes(test.id)) queueMicrotask(()=>{
    if (active!==test || activeDirty || transientDrafts.has(test)) return
    if (!library.documents.includes(test)) {
      showDocument(library.documents.find(item=>!item.template)||newDraft(),false)
      notify(`“${test.title}” was deleted in another tab.`,null,12000)
    } else {
      const writing=$('questionEditors').contains(document.activeElement)
      showDocument(test,false)
      if (writing) editor.view.focus()
      notify('Updated with changes from another tab.')
    }
  })
}
function showSaveProblem(message) {
  saveProblem='Changes unsaved'
  feedback.refresh()
  $('saveProblem').hidden=false
  $('retrySave').hidden=Boolean(libraryRecovery(library).error)
  if (dialog.open) {
    const body=$('modalBody')
    let note=body.querySelector('.dialog-save-problem')
    if (!note) {
      note=element('p','dialog-save-problem mark-warning')
      note.setAttribute('role','status')
      body.append(note)
    }
    note.textContent=libraryRecovery(library).error ? message : 'Changes unsaved. Try saving again.'
  }
  $('saveProblemMessage').textContent=message
}
const freeRoom=()=>library.deleted?.length
  ? 'To make room, permanently remove tests in Recently deleted.'
  : 'To make room, delete tests you don’t need, then remove them in Recently deleted.'
// Warn while there is still space for a couple more pictures. Trying costs a moment, so check only
// when the size of the library has changed noticeably.
const pictureRoom=850_000
let checkedSize=0
function checkRoom() {
  const size=libraryRecovery(library).raw?.length||0
  if (Math.abs(size-checkedSize)<100_000) return
  checkedSize=size
  const low=!hasRoom(library,pictureRoom)
  $('storageWarning').hidden=!low
  if (low) $('storageMessage').textContent='This browser’s storage is almost full. Save copies of the tests you want to keep. '+freeRoom()
}
let pendingCommits=0
const clearedMessage='Saved tests were cleared from this browser. Choose Try saving again to keep the ones open here.'
const unreadableMessage=()=>libraryRecovery(library).raw===null
  ? 'Saved tests could not be read. Reload once browser storage is available.'
  : 'Saved tests could not be read. Download the recovery file, then reload after repairing browser storage.'
function commitNow(retry=false) {
  clearTimeout(saveTimer)
  const recovery=libraryRecovery(library)
  if (instructionsDraft) return false
  if (recovery.cleared && !retry) {showSaveProblem(clearedMessage);return false}
  if (!activeDirty && !libraryDirty && !retry) return !recovery.error && !saveProblem
  try {
    const merged=saveLibrary(library,{hold:busyTest(),retry})
    activeDirty=libraryDirty=false
    saveProblem=''
    feedback.refresh()
    $('saveProblem').hidden=true
    applyMerge(merged)
    $('modalBody').querySelector('.dialog-save-problem')?.remove()
    if (pendingConflict) {
      notify(`This test was also changed in another tab. Both versions are saved. Your version is “${pendingConflict.title}”.`,null,12000)
      pendingConflict=null
    }
    checkRoom()
    return true
  } catch (error) {
    showSaveProblem(recovery.cleared ? clearedMessage : recovery.error
      ? unreadableMessage()
      : isFull(error)
      ? 'This browser’s storage is full, so your latest changes aren’t saved. Keep this tab open and save a copy to this computer. '+freeRoom()
      : 'Your latest changes haven’t been saved. Keep this tab open.')
    if (error.merged) applyMerge(error.merged)
    return false
  }
}
function persist(retry=false) {
  clearTimeout(saveTimer)
  if (!retry && !activeDirty && !libraryDirty) return Promise.resolve(commitNow())
  pendingCommits++
  return withLibraryLock(()=>commitNow(retry)).catch(()=>{
    showSaveProblem('Your latest changes haven’t been saved. Keep this tab open.')
    return false
  }).finally(()=>{pendingCommits--})
}
function syncOtherTabs(flush=true) {
  if (libraryRecovery(library).error) return false
  if (instructionsDraft && (activeDirty || libraryDirty)) return false
  if (flush && (activeDirty || libraryDirty)) return persist()
  try {applyMerge(syncLibrary(library,{hold:busyTest()}));return true}
  catch {
    showSaveProblem(libraryRecovery(library).cleared ? clearedMessage :
      'The saved tests could not be read after a change in another tab. Save a copy to this computer to keep this test.')
    return false
  }
}
// Moves with every change to the open test, so work that takes a while can tell whether it is still about this version.
let editRevision=0
function touch() {
  editRevision++
  review.changed()
}
// The settings of the test are one step to undo. Beside the page they stay open while something else is written.
const inSetup=()=>Boolean(setupEditor) && (!writingOnPage() || $('inspector').contains(document.activeElement))
function saveSoon(group=null,record=true) {
  touch()
  if (record) history.record(active,inSetup()?'setup:'+setupSession:group)
  if (transientDrafts.has(active)) {
    transientDrafts.delete(active)
    library.documents.push(active)
    library.active=active.id
  }
  active.updated=Date.now()
  active.revision=crypto.randomUUID()
  activeDirty=true
  feedback.refresh()
  setupChanged()
  clearTimeout(saveTimer)
  saveTimer=setTimeout(persist,220)
}
function saveLibraryChange() {
  libraryDirty=true
  feedback.refresh()
  return persist()
}
async function canSwitchTest() {
  if ((activeDirty || libraryDirty || pendingCommits) && !await persist()) {
    $('saveProblem').scrollIntoView({block:'nearest'})
    return false
  }
  return true
}
// The browser's own print command cannot be held back, so an unfinished equation is left out of the
// paper and comes back on screen afterwards. This runs before the pages are laid out for printing.
let printingCommitted=false
window.addEventListener('beforeprint',()=>{
  pageOverlay.cancel()
  if (mathEditor.finish({reason:'blur'})) return
  printingCommitted=true
  renderPreview()
})
window.addEventListener('afterprint',()=>{
  if (!printingCommitted) return
  printingCommitted=false
  renderPreview()
})
window.addEventListener('beforeunload',event=>{
  if (!activeDirty && !libraryDirty && !instructionsDraft && !mathEditor.hasPendingChanges()) return
  event.preventDefault()
  event.returnValue=''
})
window.addEventListener('storage',event=>{
  if (event.key!==storageKey && event.key!==null) return
  if (event.newValue!==null) {syncOtherTabs();return}
  if (event.key===null && libraryRecovery(library).raw===null) return
  markLibraryCleared(library)
  showSaveProblem(clearedMessage)
})
window.addEventListener('focus',()=>syncOtherTabs())
dialog.addEventListener('close',()=>{
  syncOtherTabs()
  if (foundInstructions) {
    foundInstructions=false
    openSetupEditor('instructions')
    $('setupContent').querySelector('textarea')?.focus()
  } else if (setupEditor && document.activeElement===document.body) (setupFocus?.isConnected?setupFocus:$('backToQuestion')).focus()
})
// Where the teacher was in the settings before a dialog opened over them.
let setupFocus=null
$('setupPanel').addEventListener('focusin',event=>{setupFocus=event.target})
const pictureAddress=el=>el.dataset.remoteSrc||el.getAttribute('src')
// Saved names of the places a picture or graph can have, with the words shown for them.
const sides=[['Left','Left'],['Centre','Center'],['Right','Right']]
const SmartImage=Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      src:{default:null,parseHTML:pictureAddress},
      position:{default:'Left',parseHTML:el=>el.dataset.position||'Left',renderHTML:attrs=>({'data-position':attrs.position})},
      width:{default:null,parseHTML:el=>Number(el.getAttribute('width'))||null,renderHTML:attrs=>attrs.width ? {width:Math.max(24,Math.min(1200,Number(attrs.width)||240))} : {}},
    }
  },
  parseHTML() { return [{tag:'img[src]',getAttrs:el=>safeImage(pictureAddress(el)) ? null : false}] },
  renderHTML({HTMLAttributes}) {
    const {src}=HTMLAttributes
    return ['img',active.picturesBlocked && isRemote(src) ? {...HTMLAttributes,src:hiddenPicture,'data-remote-src':src} : HTMLAttributes]
  },
}).configure({allowBase64:true})
const onMac=/Mac|iPhone|iPad/.test(navigator.platform)
const shortcuts=createShortcuts({
  equation:()=>actions.equation(),
  marks:()=>{focusQuestionProperty('marks');return true},
  question:()=>{
    if (markInput()?.getAttribute('aria-invalid')) markInput().focus()
    else actions.question()
    return true
  },
  pagebreak:()=>actions.pagebreak(),
  undo:()=>{changeHistory('undo');return true},redo:()=>{changeHistory('redo');return true},
  find:()=>actions.find(),new:()=>actions.new(),open:()=>actions.open(),print:()=>actions.print(),
  save:async()=>{
    // An equation that cannot be finished stays open and unsaved. Everything else is still worth saving.
    const finished=finishEditing('save')
    const test=active
    if (await persist() && finished && active===test && !transientDrafts.has(test)) notify('Saved in this browser.')
  },
},{mac:onMac,enabled:id=>id!=='marks' || Boolean(currentEntry())})
// The Marks box being typed in: the one in the heading, or the one beside a part.
const markInput=()=>document.activeElement?.closest('#questionMarks,.part-marks input')
const Keybindings=Extension.create({
  name:'qeKeyboard',
  priority:1000,
  addKeyboardShortcuts() {
    return {
      ...shortcuts.keymap(['undo','redo','equation','marks','question','pagebreak']),
      Tab:()=>{
        if (this.editor.isActive('table')) return this.editor.commands.goToNextCell() || this.editor.chain().addRowAfter().goToNextCell().run()
        if (this.editor.isActive('listItem') && this.editor.commands.sinkListItem('listItem')) return true
        return false
      },
      'Shift-Tab':()=>{
        if (this.editor.isActive('table')) return this.editor.commands.goToPreviousCell()
        if (this.editor.isActive('listItem')) return this.editor.commands.liftListItem('listItem')
        return false
      },
      'Mod-Shift-l':()=>alignText(this.editor,'left'),
      'Mod-Shift-e':()=>alignText(this.editor,'center'),
      'Mod-Shift-r':()=>alignText(this.editor,'right'),
      // Out of the words, to the question they are in, and then out of that.
      Escape:()=>{
        if (!isWriting() || this.editor!==preview || document.querySelector('.numbering-menu:not([hidden])')) return false
        const id=pageWriting.questionHere()
        if (!id || !selectWhole(id)) deselect()
        return true
      },
      Enter:()=>{
        const {selection}=this.editor.state
        if (selection instanceof NodeSelection && editableAtoms[selection.node.type.name]) {
          editableAtoms[selection.node.type.name]()
          return true
        }
        return enterNumberedParagraph(this.editor)
      },
      // A blank question or part has nothing to erase, so Backspace removes it.
      // A parent that still has parts stays, and text deletes one character at a time.
      Backspace:()=>{
        const view=this.editor
        const {doc,selection}=view.state
        const blank=selection.empty && selection.from===1 && doc.childCount===1 &&
          doc.firstChild.type.name==='paragraph' && !doc.firstChild.content.size
        if (!blank) return false
        const question=[...questionEditors].find(([,item])=>item.editor===view)?.[0]
        if (!question || question.children.length) return false
        const target=active
        queueMicrotask(()=>{
          const entry=active===target && entries(active.assessment).find(item=>item.question.id===question.id)
          if (!entry || !finishEditing('delete')) return
          if (isPristineQuestion(entry.question)) applyQuestionDeletion(entry,true)
          else notify('This question has marks or other details. To delete it, choose Delete question in its ··· menu.')
        })
        return true
      },
    }
  },
})
// The side of a title line belongs to the title itself.
const alignText=(writing,side)=>writingOnPage() && pageWriting.alignTitle(side) || writing.commands.setTextAlign(side)
// Saved questions and headings remember that their pictures were hidden.
const blockedPictures=content=>active.picturesBlocked && hasRemotePictures(content) ? {picturesBlocked:true} : {}
const keptHidden=new WeakSet()
function refreshPictureWarning() {
  $('pictureWarning').hidden=!active.picturesBlocked || keptHidden.has(active) ||
    !document.querySelector(':is(#questionEditors,#printEditor) img[data-remote-src]')
}
function showPictures() {
  delete active.picturesBlocked
  for (const image of document.querySelectorAll('img[data-remote-src]')) {
    image.src=image.dataset.remoteSrc
    delete image.dataset.remoteSrc
  }
  refreshPictureWarning()
  saveSoon(null,false)
  if (!review.active) editor.view.focus()
}
// Three steps stand below the first question of somebody's first test. They go when a second question is added,
// when Review & print is opened or when they are hidden, and they never come back.
const knowSteps=()=>{if (!preferences.knowsSteps) rememberWorkspace({knowsSteps:true})}
function showFirstSteps(positions) {
  const [first,second]=positions
  const own=!samples.has(active)
  if (second && own) knowSteps()
  $('firstSteps').hidden=!first || Boolean(second) || !own || Boolean(preferences.knowsSteps) ||
    library.documents.some(item=>item!==active && !item.template)
  if ($('firstSteps').hidden) return
  const done={write:!emptyPrompt(first.question),marks:questionMarks(first.question).total>0}
  for (const step of $('firstSteps').querySelectorAll('li')) {
    const finished=Boolean(done[step.dataset.step])
    step.classList.toggle('done',finished)
    step.querySelector('.sr-only').hidden=!finished
  }
}
$('hideSteps').onclick=()=>{
  knowSteps()
  refreshStats()
  focusWriting()
}
function refreshStats() {
  if (!preview) return
  refreshPictureWarning()
  const questionIndex=indexQuestions(active.assessment)
  const {rows:positions,sections,byId,byQuestion}=questionIndex
  const questions=positions.filter(item=>item.level===1)
  const count=questions.length
  const summary=totals(active.assessment)
  $('questionStatus').textContent=`${count} ${count===1?'question':'questions'}`
  $('marksStatus').textContent=`${formatMarks(summary.total)} marks`
  const current=byId.get(selectedId)
  const root=current?.root
  if (writingOnPage()) {
    closeQuestionEditors()
    editor=preview
  } else renderQuestionEditors(byQuestion,root)
  // The heading is always about the whole question. What is about one part is on that part.
  $('selectedQuestion').textContent=root ? root.heading : 'Select a question'
  const index=questions.indexOf(root)
  $('questionTrail').textContent=root && hasSections(active.assessment) ? root.sectionName : ''
  $('questionTrail').title=$('questionTrail').textContent
  $('questionPosition').textContent=index>=0?`${index+1} of ${count}`:''
  $('previousQuestion').disabled=index<=0
  $('nextQuestion').disabled=index<0||index>=count-1
  $('locateQuestion').disabled=index<0
  // With one question there is nowhere to go, and it is at the top of the page.
  $('questionNavigation').hidden=$('locateQuestion').hidden=count<2
  $('questionActions').disabled=!root
  $('questionSettingsToggle').hidden=!root
  $('questionSummary').textContent=root ? settingsSummary(root,active.assessment).join(' · ') : ''
  $('editorCommands').hidden=!current
  $('subquestionQuick').hidden=!current
  $('subSubquestionQuick').hidden=!current?.parent
  // The title that is there is changed under Test details, or by pressing it on the printed page.
  $('startTitle').hidden=!current || printedTitle(active.assessment)!==''
  const pending=pendingSection()
  $('addingTo').textContent=pending?'Adding to '+sections.get(pending):''
  const showWelcome=(!current || (positions.length===1 && (writingOnPage() ? emptyPrompt(current.question) : editor.isEmpty)))
  $('editorEmpty').hidden=!showWelcome
  $('editorEmpty').querySelector('h2').textContent=current?'Write your first question':'This test has no questions'
  $('editorEmpty').querySelector('h2').classList.toggle('sr-only',Boolean(current))
  $('addFirst').hidden=Boolean(current)
  showFirstSteps(positions)
  $('docName').title=active.title
  $('outlineSearch').hidden=positions.length<3 && !outlineFilter
  renderOutline({
    positions,summary,sections:active.assessment.sections,schema:editor.schema,selectedId,outlineFilter,
    collapsedSections,collapsedQuestions,interfaceIcon,refreshStats,moveQuestion,previewMove,showQuestionContext,sectionNames:sections,
    editSection:sectionDialog,
    addHere:section=>{
      pendingSectionId=section.id
      showWorkspacePanel('editor')
      addQuestion()
    },
    openQuestion:id=>{showWorkspacePanel('editor');selectQuestion(id,true)},
    clearSearch:()=>{
      outlineFilter=''
      $('questionFilter').value=''
      refreshStats()
      $('questionFilter').focus()
    },
  })
  renderHeaderMarks(root)
  if (writingOnPage()) refreshSelection()
  else questionSettings.sync()
  renderNumberProblem(current,positions)
  $('openBank').title=library.questionBank?.length?'Insert a question you saved':'No saved questions yet'
  updateCheckStatus(questionIndex)
  if (previewRequested) review.renderSummary(questionIndex)
}
const questionText=question=>outlineQuestionText(question,editor.schema)
let contextCount=0
/** Everything on the writing panel for one question or part: its words, and under them the space for the answer and, for
 * a part, its settings. */
function createItem(question) {
  const row=element('div','question-editor-row')
  const heading=element('div','part-heading')
  const number=element('span','part-number')
  const marks=element('span','part-marks')
  const surface=element('article','question-document')
  surface.spellcheck=true
  heading.append(number,marks)
  // The short names on screen repeat between questions, so each control also carries the full one.
  const context=element('span','sr-only')
  context.id='questionContext'+ ++contextCount
  const markNote=element('p','part-mark-note mark-warning')
  markNote.hidden=true
  // Every control first makes this the selected one, and an equation that is not finished has to be settled.
  const select=()=>(selectedId===question.id || selectQuestion(question.id)) && finishEditing('controls')
  const block=element('div','item-block'),bar=element('div','item-bar')
  row.append(heading,context,surface,markNote,block)
  // The control under it does the same for the keyboard and screen readers.
  const answer=element('div','answer-space')
  answer.setAttribute('aria-hidden','true')
  answer.title='Change the answer space'
  const scope=element('span','item-scope','Whole question')
  const space=createSpaceControl({
    select,icon:interfaceIcon,describedBy:context.id,
    openMenu:opener=>openMenuBelow(spaceMenuFor(currentEntry(),()=>pageSpace.fill(question.id)),opener),
    resize:height=>changeSpace(question,{work:spaceOf(question).work,height},'space:'+question.id),
  })
  answer.onclick=()=>{if (select()) space.focus()}
  const partTools=element('span','part-tools'),summary=element('span','settings-summary')
  const settings=actionButton({label:'Settings',variant:'icon',icon:interfaceIcon(SlidersHorizontal,16),onClick:()=>{if (select()) questionSettings.toggle(question.id)}})
  settings.classList.add('part-settings')
  settings.setAttribute('aria-haspopup','dialog')
  settings.setAttribute('aria-expanded','false')
  settings.setAttribute('aria-controls','questionSettings')
  const more=actionButton({label:'More actions',variant:'icon',icon:interfaceIcon(MoreHorizontal,16),onClick:()=>{if (select()) openItemMenu(currentEntry(),more)}})
  more.classList.add('part-actions')
  more.setAttribute('aria-haspopup','menu')
  more.setAttribute('aria-expanded','false')
  partTools.append(summary,settings,more)
  bar.append(scope,space.host,partTools)
  block.append(answer,bar)
  number.onclick=()=>{if (select()) editor.view.focus()}
  return {row,heading,number,marks,markNote,surface,block,answer,scope,space,partTools,summary,settings,more,context,
    name:'',markControl:null,pageStart:element('div','page-start','Starts on a new page'),editor:createQuestionEditor(question,surface)}
}
function closeQuestionEditors(keep=new Set()) {
  for (const [question,item] of questionEditors) {
    if (keep.has(question)) continue
    item.editor.destroy()
    for (const node of [item.row,item.block,item.pageStart]) node.remove()
    questionEditors.delete(question)
  }
}
function renderQuestionEditors(byQuestion,root) {
  const host=$('questionEditors')
  const family=[]
  function visit(entry) {
    family.push(entry)
    for (const child of entry.question.children) {
      const next=byQuestion.get(child)
      if (next) visit(next)
    }
  }
  if (root) visit(root)
  else family.push({question:null,level:1})
  closeQuestionEditors(new Set(family.map(entry=>entry.question)))
  // The rows in the order they print, with the answer space and page starts that belong to them.
  const order=[]
  const place=question=>{
    const view=questionEditors.get(question)
    const last=question && startsWithParts(question)
    order.push(view.pageStart,view.row)
    // Moving it would take the focus out of its controls, so it moves only when it belongs somewhere else.
    if (!last && view.block.parentElement!==view.row) view.row.append(view.block)
    question?.children.forEach(place)
    if (last) order.push(view.block)
  }
  family.forEach((entry,index)=>{
    const {question,level,label,description}=entry
    let view=questionEditors.get(question)
    if (!view) questionEditors.set(question,view=createItem(question))
    const {row,heading,number,marks,surface,block}=view
    const selected=question ? question.id===selectedId : !selectedId
    const part=level>1
    row.hidden=block.hidden=!question
    row.classList.toggle('question-part',part)
    row.classList.toggle('active-part',part&&selected)
    // A question without parts has nothing to be told apart from.
    for (const node of [row,block]) node.classList.toggle('active-item',selected && family.length>1)
    row.style.setProperty('--part-indent',level-1)
    heading.hidden=!part
    view.pageStart.hidden=!question?.breakBefore
    view.context.textContent=description||''
    if (question) {
      view.name=part ? 'part '+label : entry.heading.toLowerCase()
      showAnswerSpace(view.answer,question)
      view.space.show(spaceOf(question))
      view.scope.hidden=part || !question.children.length
      view.partTools.hidden=!part
    }
    if (part) {
      number.textContent=label
      // The line over the part already says that it starts a page.
      view.summary.textContent=settingsSummary(entry,active.assessment).filter(text=>text!=='New page').join(' · ')
      view.settings.setAttribute('aria-label','Settings for part '+label)
      view.more.setAttribute('aria-label','More actions for part '+label)
      explainMarksIn(view.markNote,entry,true)
      const editing=marks.querySelector('input')
      if (!editing || document.activeElement!==editing && !view.markControl?.wrong) {
        showPartMarks(marks,question,label)
        marks.title='Click to change marks'
      } else editing.setAttribute('aria-label',`Marks for part ${label}`)
      marks.onclick=event=>{
        if (event.target instanceof HTMLInputElement) return
        editPartMarks(question,label)
      }
      marks.onkeydown=event=>{
        if (event.target instanceof HTMLInputElement) return
        if (event.key!=='Enter' && event.key!==' ') return
        event.preventDefault()
        editPartMarks(question,label)
      }
    }
    const prompt=question?.children.length?'Directions for all the parts (optional)':index===0&&byQuestion.size===1?'Type your first question here.':part?'Type this part here.':'Type the question here.'
    view.editor.view.dom.dataset.placeholder=view.editor.isEmpty?prompt:''
    view.editor.view.dom.setAttribute('aria-placeholder',prompt)
    view.editor.view.dom.setAttribute('aria-describedby',view.context.id)
    view.editor.view.dom.setAttribute('aria-label',part?'Part '+label+' rich-text editor':'Question rich-text editor')
    surface.id=selected?'editor':''
    if (selected) editor=view.editor
  })
  place(family[0].question)
  order.forEach((node,index)=>{if (host.children[index]!==node) host.insertBefore(node,host.children[index]??null)})
}
/** Where a question is written, while it is on the writing panel. */
function placeOf(id) {
  for (const [question,view] of questionEditors)
    if (question && question.id===id) return {question,view,block:view.block,name:view.name,path:view.context.textContent}
  return null
}
const currentRoot=()=>indexQuestions(active.assessment).byId.get(selectedId)?.root
// Writing it is one press away here, and the page break is in the settings beside this menu.
const openItemMenu=(entry,opener)=>openMenuBelow(questionActionsFor(entry).filter(([label])=>label!=='Edit question' && !label.endsWith('new page')),opener)
function markLabel(question) {
  const marks=questionMarks(question)
  return marks.assigned?marksText(marks.total):question.unmarked?'No marks':question.children.length?'Total from parts':'Add marks'
}
function showPartMarks(marks,question,label) {
  const text=markLabel(question)
  marks.classList.remove('editing')
  marks.replaceChildren(document.createTextNode(text))
  marks.role='button'
  marks.tabIndex=0
  marks.setAttribute('aria-label',text==='Add marks'?`Add marks for part ${label}`:`${text}, edit marks for part ${label}`)
}
function editPartMarks(question,label) {
  if (selectedId!==question.id && !selectQuestion(question.id)) return
  const view=questionEditors.get(question),marks=view?.marks
  if (!marks || marks.querySelector('input')) {
    marks?.querySelector('input')?.focus()
    return
  }
  const {context}=view
  const input=document.createElement('input')
  input.type='number'
  input.min='0'
  input.max='9999'
  input.step='any'
  input.setAttribute('aria-label',`Marks for part ${label}`)
  marks.classList.add('editing')
  const unit=document.createTextNode('')
  const showUnit=()=>{unit.textContent=questionMarks(question).total===1?' mark':' marks'}
  marks.replaceChildren(input,unit)
  marks.removeAttribute('role')
  marks.removeAttribute('tabindex')
  marks.removeAttribute('aria-label')
  // Enter goes on to the prompt. Escape stays with the marks it put back.
  let accepted=false
  input.addEventListener('keydown',event=>{accepted=event.key==='Enter'})
  const control=view.markControl=bindMarkInput(input,{
    getQuestion:()=>question,
    describedBy:context.id,
    place:note=>view.markNote.before(note),
    change:(target,value,step)=>{setQuestionMarks(target,value,step);showUnit()},
    restore:restoreQuestionMarks,
    leave:keyboard=>{
      if (view.markControl!==control) return
      view.markControl=null
      control.dispose()
      if (!marks.isConnected) return
      showPartMarks(marks,question,label)
      if (accepted) editor.view.focus()
      else if (keyboard) marks.focus()
    },
  })
  control.sync(question)
  showUnit()
  input.focus()
  input.select()
}
// The question being written is only counted once the teacher pauses or leaves it, so a half-typed one is not a problem.
let checkTimer,checkedQuestion
function renderCheckStatus(includeCurrent,index=undefined) {
  clearTimeout(checkTimer)
  checkedQuestion=selectedId
  showWordLimits()
  const button=$('checkStatus')
  const issues=review.checks(index).filter(({severity,questionId})=>severity==='warning' && (includeCurrent || !questionId || questionId!==selectedId))
  button.hidden=!issues.length || (Boolean(index ? index.byId.get(selectedId) : currentEntry()) && !$('editorEmpty').hidden)
  const label=issues.length+' '+(issues.length===1?'item':'items')+' to check'
  if (button.textContent!==label) button.textContent=label
}
function updateCheckStatus(index=undefined) {
  const writing=$('questionEditors').contains(document.activeElement) || writingOnPage() && preview?.isFocused
  if (!writing) {renderCheckStatus(true,index);return}
  if (checkedQuestion!==selectedId) renderCheckStatus(false,index)
  clearTimeout(checkTimer)
  checkTimer=setTimeout(()=>renderCheckStatus(true),500)
}
for (const id of ['questionEditors','printEditor']) $(id).addEventListener('focusout',()=>queueMicrotask(()=>updateCheckStatus()))
$('checkStatus').onclick=()=>{
  const issue=review.checks().find(({severity})=>severity==='warning')
  if (issue) openIssue(issue)
}
// The words of the selected question in the editor that is open: a part of the page, or everything in an editor of its own.
const promptOnPage=()=>writingOnPage() ? pageWriting.promptOf(selectedId)||{from:0,to:0} : {from:0,to:editor.state.doc.content.size}
// Selects the numbered equation, picture or diagram of the open question. Parts have their own editors.
function selectNth(types,occurrence=0) {
  let count=0,found=null
  const {from,to}=promptOnPage()
  editor.state.doc.nodesBetween(from,to,(node,pos)=>{
    if (found===null && pos>=from && types.includes(node.type.name) && count++===occurrence) found=pos
  })
  if (found===null) return false
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,found)).scrollIntoView())
  return true
}
// Goes to the place where something can be put right.
/** @param {import('./print-checks.js').PrintCheck} issue */
function openIssue({target}) {
  if (!finishEditing('issue')) return
  review.leave()
  if (target?.setup) {openSetupEditor(target.setup);return}
  if (target?.questionId) {
    if (!selectQuestion(target.questionId,true)) return
    const {field,occurrence}=target
    if (field==='equation') {if (selectNth(['equationInline','equationBlock'],occurrence)) mathEditor.open()}
    else if (field==='image'||field==='diagram') selectNth([field],occurrence)
    else if (field && field!=='prompt') focusQuestionProperty(field)
    return
  }
  if ($('assessmentWorkspace').dataset.mode==='setup') leaveSetup()
  showWorkspacePanel('editor')
  $('addQuestion').focus()
}
// Two questions with the same number confuse students, but only the teacher can say which one is right.
function renderNumberProblem(current,positions) {
  const host=$('numberProblem')
  const issue=current && numberIssues(active.assessment,positions).find(({question})=>question===current.question)
  host.hidden=!issue
  host.replaceChildren()
  if (!issue) return
  host.append(`The number ${issue.label} is used twice. `,actionButton(issue.canContinue
    ? {label:'Continue numbering',variant:'secondary',onClick:()=>continueNumbering(issue.question)}
    : {label:'Change numbering',variant:'secondary',onClick:()=>focusQuestionProperty('numberingChoice')}))
}
function continueNumbering(question) {
  if (!finishEditing('numbering')) return
  question.start=0
  updateAssessment()
  notify(`Now numbered ${currentName(question.id)}.`)
}
const currentName=id=>indexQuestions(active.assessment).byId.get(id)?.path
const moveRefusals={depth:'There is no room for another level there. A question can have parts, and a part can have smaller parts.',cycle:'A question can’t move inside itself.'}
/** What a drop would do: the reason it cannot, or the new name when that is worth showing.
 * @param {Parameters<typeof planMove>[1]} move */
function previewMove(move) {
  const plan=planMove(active.assessment,move)
  if (!('changed' in plan)) return {reason:plan.reason}
  return {reason:plan.changed?'':'same',path:plan.changed && plan.destination!==plan.source.items ? pathAfter(active.assessment,move) : ''}
}
/** The one way a question changes place. Going to another numbering level is confirmed first.
 * @param {Parameters<typeof planMove>[1]} move */
function moveQuestion(move,confirmed=false) {
  if (!finishEditing('move')) return false
  const plan=planMove(active.assessment,move)
  if (!('changed' in plan)) {
    if (moveRefusals[plan.reason]) notify(moveRefusals[plan.reason])
    return false
  }
  if (!plan.changed) return false
  if (plan.levelChanged && !confirmed) {
    const from=currentName(move.id),to=pathAfter(active.assessment,move)
    openDialog('Move it here?',element('p','',`“${from}” becomes “${to}”.`),()=>{moveQuestion(move,true)},'Move')
    return false
  }
  if (selectedId!==move.id) selectQuestion(move.id)
  moveInAssessment(active.assessment,move)
  pendingSectionId=null
  const placed=indexQuestions(active.assessment).byId.get(move.id)
  revealInOutline(placed)
  updateAssessment()
  flash($('outlineItems').querySelector(`[data-question="${CSS.escape(move.id)}"]`),'row-located')
  notify(`Moved to ${placed.path}.`)
  return true
}
// Opens whatever the outline has folded or filtered away around a question.
function revealInOutline(row) {
  if (outlineFilter && !`${row.label} ${questionText(row.question)} ${row.section.title}`.toLowerCase().includes(outlineFilter.toLowerCase())) {
    outlineFilter=''
    $('questionFilter').value=''
  }
  collapsedSections.delete(row.section.id)
  for (let above=row.above;above;above=above.above) collapsedQuestions.delete(above.id)
}
// The same places a drag can reach, as two lists.
function moveDialog(entry) {
  const {id}=entry.question
  const index=indexQuestions(active.assessment)
  const places=[]
  for (const section of active.assessment.sections) {
    places.push({sectionId:section.id,parentId:null,items:section.questions,
      label:active.assessment.sections.length>1||section.title?index.sections.get(section)+', as a main question':'As a main question'})
    for (const row of index.rows) if (row.section===section && !planMove(active.assessment,{id,parentId:row.id}).reason)
      places.push({sectionId:section.id,parentId:row.id,items:row.question.children,label:'Under '+row.description})
  }
  const here=places.findIndex(place=>place.items===entry.items)
  const body=fields([field('place','Move to',String(Math.max(0,here)),places.map(({label},place)=>[label,String(place)])),field('anchor','Position','',[])])
  const place=body.querySelector('[name=place]'),anchor=body.querySelector('[name=anchor]')
  const result=element('p','move-result')
  result.setAttribute('role','status')
  const chosen=()=>({id,sectionId:places[place.value].sectionId,parentId:places[place.value].parentId,anchorId:anchor.value||null})
  const show=()=>{
    const {reason}=previewMove(chosen())
    result.textContent=reason==='same' ? 'It is already there.' : `Becomes ${pathAfter(active.assessment,chosen())}.`
  }
  const fill=()=>{
    const others=places[place.value].items.filter(question=>question.id!==id)
    anchor.replaceChildren(...others.map(question=>option('Before '+(places[place.value].parentId?'part ':'Question ')+
      shortLabel(index.byQuestion.get(question).label),question.id)),option('At the end',''))
    anchor.value=''
    show()
  }
  place.onchange=fill
  anchor.onchange=show
  body.append(result)
  fill()
  openDialog('Move question',body,()=>{moveQuestion(chosen(),true)},'Move')
}
// A new picture is Medium. The widest is as wide as the text on this paper.
function pictureSizes() {
  const {paper,orientation,left,right}=active.page
  const [short,long]=pageSizes[paper]
  return [['Small',160],['Medium',320],['Large',480],['Full width',(orientation==='Landscape'?long:short)-left-right]].map(([name,width])=>[name,String(Math.round(+width))])
}
// Whether the space that is selected in the text is the one with its controls right under the text already.
function ownSpaceSelected() {
  const {selection}=editor.state
  if (writingOnPage()) return selection instanceof NodeSelection && Boolean(selection.node.attrs.qeId)
  const question=currentEntry()?.question,at=editor.state.selection.from
  let index=0
  editor.state.doc.nodesBetween(0,at,(node,pos)=>{if (node.type.name==='workingSpace' && pos<at) index++})
  return Boolean(question) && spaceOf(question).index===index
}
function refreshSelectionTools() {
  const host=$('selectionTools')
  const chosen=selectedAtom(['image','diagram','workingSpace',...(writingOnPage()?['equationInline','equationBlock']:[])])
  const node=chosen?.type.name==='workingSpace' && ownSpaceSelected() ? null : chosen
  const type=node?.type.name||(editor.isActive('table')?'table':'')
  host.hidden=!type||!editor.isEditable
  if (!type) {host.dataset.kind='';return}
  const labels={image:'Picture',diagram:'Diagram',workingSpace:'Room for working',table:'Table',equationInline:'Equation',equationBlock:'Equation'}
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
      return item
    }
    if (type==='table') {
      button('Row +',()=>focusedChain().addRowAfter().run(),'Add row below')
      button('Column +',()=>focusedChain().addColumnAfter().run(),'Add column right')
      const height=control(field('rowHeight','Row height','',rowHeights)).querySelector('select')
      height.onchange=()=>focusedChain().command(({tr})=>sizeTable(tr,{height:Number(height.value)||null})).run()
      host.append(height.closest('label'))
      const wide=button('Full width',()=>focusedChain().command(({tr})=>sizeTable(tr,{fullWidth:!editor.getAttributes('table').fullWidth})).run(),'Make the table as wide as the page')
      wide.dataset.wide=''
      button('Table options',()=>actions.tableOptions()).setAttribute('aria-haspopup','menu')
    } else {
      if (['image','workingSpace'].includes(type)) {
        const image=type==='image'
        const size=control(image?field('width','Size','',[]):num('height','Height (inches)','',.13,8,'any'))
        const input=size.querySelector('input,select')
        if (image) input.onchange=()=>editor.commands.updateAttributes('image',{width:Number(input.value)})
        else input.oninput=()=>{
          if (input.value&&input.validity.valid) editor.commands.updateAttributes('workingSpace',{height:Number(input.value)*96})
        }
        const options=image?sides:['Blank','Lined','Graph paper','Answer line']
        const name=image?'position':'kind'
        const setting=control(field(name,image?'Position':'Style','',options))
        setting.querySelector('select').onchange=event=>editor.commands.updateAttributes(type,{[name]:event.target.value})
        host.append(size,setting)
      }
      button(type==='image'?'Picture options…':type==='diagram'?'Edit graph or diagram…':type==='workingSpace'?'Change this space…':'Edit equation',()=>editableAtoms[type]())
    }
  }
  if (type==='table') {
    const height=host.querySelector('[name=rowHeight]'),own=editor.getAttributes('tableRow').height
    if (height!==document.activeElement) showOption(height,own?String(own):'',own?+(own/96).toFixed(2)+' inches':'')
    host.querySelector('[data-wide]').setAttribute('aria-pressed',String(editor.getAttributes('table').fullWidth===true))
  }
  if (node) for (const input of host.querySelectorAll('[name]')) {
    if (input===document.activeElement) continue
    const value=node.attrs[input.name]
    if (input.name==='width') {
      const width=Math.round(value??320)
      input.replaceChildren(...pictureSizes().map(size=>option(...size)))
      showOption(input,String(width),+(width/96).toFixed(2)+' inches')
    } else input.value=input.name==='height'?+((value??320)/96).toFixed(3):value
  }
}
function refreshToolbar() {
  if (!editor) return
  refreshSelectionTools()
  const writing=editor
  const styles=writing.getAttributes('textStyle')
  showOption($('fontFamily'),styles.fontFamily || active.assessment?.font || 'Arial')
  const fontSize=$('fontSize')
  const selectedSize=String(parseFloat(styles.fontSize)||active.assessment?.size||12)
  const previous=fontSize.querySelector('[data-custom]')
  if (previous && previous.value!==selectedSize) previous.remove()
  if (![...fontSize.options].some(item=>item.value===selectedSize)) {
    const custom=option(selectedSize)
    custom.dataset.custom=''
    fontSize.append(custom)
  }
  fontSize.value=selectedSize
  const side=Object.values(alignCommands).find(textAlign=>writing.isActive({textAlign}))||'left'
  for (const button of document.querySelectorAll('#textTools [data-cmd],#pageToolbar [data-cmd]')) {
    const name=commandMarks[button.dataset.cmd]
    if (name) button.setAttribute('aria-pressed',writing.isActive(name))
    const align=alignCommands[button.dataset.cmd]
    if (align) button.setAttribute('aria-pressed',align===side)
  }
}
function editorExtensions(editable,more=editable?[Keybindings,InlineEquationEditor]:[PageLayout]) {
  return [
    // The empty last line that helps while writing would print, and can take a page of its own.
    StarterKit.configure({link:false,undoRedo:false,...(editable===true?{}:{trailingNode:false})}),TextStyleKit,Highlight.configure({multicolor:true}),
    TextAlign.configure({types:['heading','paragraph']}),Superscript,Subscript,
    TableKit.configure({table:false,tableRow:false}),TestTable.configure({resizable:Boolean(editable)}),TestTableRow,AnswerBlank,AnswerBlanks,SmartImage,ParagraphFormatting,Question,AssessmentGroup,Columns,SubquestionCell,SubquestionRow,
    AssessmentMark,TotalMarks,AssessmentDisplay,EquationBlock,EquationInline,PageBreak,WorkingSpace,Diagram,TabCharacter,
    ListContinuations,...more,
  ]
}
// Replaces only the part of the printed test that changed, so the rest of the page keeps its elements.
function showInPreview(content) {
  const {state,schema}=preview
  const next=schema.nodeFromJSON(content)
  const from=state.doc.content.findDiffStart(next.content)
  if (from===null) return
  let {a,b}=state.doc.content.findDiffEnd(next.content)
  const overlap=from-Math.min(a,b)
  if (overlap>0) {a+=overlap;b+=overlap}
  try {
    const tr=state.tr.replace(from,a,next.slice(from,b)).setMeta('preventUpdate',true).setMeta(fromTest,true)
    if (tr.doc.eq(next)) {preview.view.dispatch(tr);return}
  } catch {}
  preview.chain().setMeta(fromTest,true).setContent(content,{emitUpdate:false}).run()
}
// A size being dragged on the page. It is only drawn: the test itself changes once, when the pointer is let go.
let pageDraft=null
function drawOnPage(draft) {
  pageDraft=draft
  renderPreview()
  paginator.layout()
}
function renderPreview() {
  const draft=pageDraft||(previewRequested&&!printingCommitted&&!writingOnPage()?mathEditor.project():null)
  const opened=writingOnPage() && !printingCommitted && pageWriting.open.size
  const keep=writingOnPage() ? holdPlace() : null
  showInPreview(draft||opened?composeAssessment(active.assessment,draft||null,opened?pageWriting.open:undefined):active.doc)
  pageWriting.synced()
  keep?.()
  paginator.schedule()
  paintSelection()
  if (pendingFocus) focusOnPage(pendingFocus)
}
/** Keeps the cursor in the words it is in while the questions around it move. @returns {(()=>void)|null} What puts it back. */
function holdPlace() {
  const id=pageWriting.questionHere(),{question}=id && entryOnPage(id)||{}
  if (!id || preview.state.selection instanceof NodeSelection) return null
  const cursor=question && pageWriting.cursorIn(question)
  return ()=>{
    if (pageWriting.questionHere()===id) return
    const now=entryOnPage(id)?.question||currentEntry()?.question
    if (now) pageWriting.setCursor(now,now===question ? cursor : null)
  }
}
function paintSelection() {
  $('printEditor').querySelectorAll('[data-question-id]').forEach(node=>{
    node.classList.toggle('preview-selected',node.dataset.questionId===selectedId)
  })
  pageOverlay.refresh()
}
/** Everything that follows a change to the test. When only the words of one question changed, nothing else in the
 * question list or on the writing panel can be different, so only its own label is drawn again.
 * @param {string|null} [group] @param {{kind:'text',question:any}|null} [change] */
function updateAssessment(group=null,record=true,change=null) {
  active.doc=composeAssessment(active.assessment)
  renderPreview()
  if (change?.kind==='text' && !outlineFilter && active.assessment.preface) {
    updateOutlineLabel(change.question,editor.schema)
    updateCheckStatus()
    if (previewRequested) review.renderSummary()
  } else refreshStats()
  saveSoon(group,record)
}
// Everything in a prompt except its words. An empty prompt shows different help.
function promptShape(doc) {
  const objects=[]
  doc.descendants(node=>{if (node.isLeaf && !node.isText) objects.push(node.type.name)})
  return objects.join()+(doc.childCount===1 && !doc.firstChild.content.size)
}
function selectQuestion(id,focus=false) {
  const entry=entries(active.assessment).find(item=>item.question.id===id)
  if (!entry || ((selectedId!==id || (focus && instructionsDraft)) && !finishEditing('question'))) return false
  if (selectedId!==id) {
    keepCursor()
    if (outlineFilter && !`${entry.label} ${questionText(entry.question)} ${entry.section.title}`.toLowerCase().includes(outlineFilter.toLowerCase())) {
      outlineFilter=''
      $('questionFilter').value=''
    }
  }
  selectedId=id
  pendingSectionId=null
  history.selection(active,id)
  if (focus) {
    collapsedSections.delete(entry.section.id)
    let parent=entry.parent
    while (parent) {
      collapsedQuestions.delete(parent.id)
      parent=entries(active.assessment).find(item=>item.question===parent)?.parent
    }
    review.leave()
    if (!writingOnPage()) {
      closeSetupEditor()
      setWorkspaceMode('build')
      showWorkspacePanel('editor')
      dismissExpandedPreview()
      if (compactWorkspace.matches&&previewRequested) setPreviewVisibility(false,false)
    }
  }
  paintSelection()
  refreshStats()
  refreshToolbar()
  if (focus && writingOnPage()) focusOnPage(id)
  else if (focus) {
    const selection=selectionByQuestion.get(id)
    restoreCursor(editor,selection)
    editor.view.focus()
    editor.view.dom.scrollIntoView({block:'nearest'})
  }
  refreshPictureRetry()
  return true
}
// A question that was just added is on the page only after the page is drawn again. The cursor goes there then.
let pendingFocus=null
/** Puts the cursor in a question on the page, where it was the last time. */
function focusOnPage(id) {
  const question=indexQuestions(active.assessment).byId.get(id)?.question
  const node=preview.view.dom.querySelector(`[data-question-id="${CSS.escape(id)}"]`)
  pendingFocus=question && !node && pendingFocus!==id ? id : null
  if (!question || !node) return
  if (pageWriting.setCursor(question,selectionByQuestion.get(id))) {
    preview.view.focus()
    preview.commands.scrollIntoView()
  } else {
    // Parts without directions over them leave nowhere to type in the question itself.
    preview.view.dom.blur()
    pageOverlay.viewport.focus({preventScroll:true})
    node.scrollIntoView({block:'nearest'})
  }
}
// Remembers where a picture or pasted text belongs while a file is chosen or prepared. The result says
// whether that place is still the same, so nothing lands in another question or replaces newer text.
function rememberPlace(view=editor.view) {
  const test=active,id=selectedId,{doc,selection}=view.state
  const owns=()=>active===test && selectedId===id && !dialog.open
  return {
    owns,
    test,
    unchanged:()=>active===test && selectedId===id && !view.isDestroyed && editor.view===view &&
      view.state.doc.eq(doc) && view.state.selection.eq(selection),
  }
}
// A picture that lost its place waits here until the teacher returns to its question.
let waitingPicture=null
function refreshPictureRetry() {
  if (waitingPicture && waitingPicture.place.test!==active) {
    waitingPicture=null
    clearError('file')
  }
  const again=$('appError').querySelector('[data-insert-picture]')
  if (again) again.hidden=!waitingPicture?.place.owns()
}
function insertPicture(name,source,place) {
  if (place.unchanged()) {
    insert({type:'image',attrs:{src:source,alt:name,width:320}})
    return
  }
  if (active!==place.test) return
  waitingPicture={place}
  showError('Picture wasn’t inserted. Return to the question and try again.','file',{label:'Insert picture',run:()=>{
    if (!place.owns() || !finishEditing('insert')) return
    waitingPicture=null
    clearError('file')
    insert({type:'image',attrs:{src:source,alt:name,width:320}})
  }})
  $('appError').querySelector('button').dataset.insertPicture=''
  refreshPictureRetry()
}
const pastedPictures=slice=>{
  const sources=new Set()
  slice.content.descendants(node=>{if (node.type.name==='image') sources.add(node.attrs.src)})
  return [...sources]
}
const isLarge=source=>typeof source==='string' && !isRemote(source) && source.length>400_000
function blockPastedPictures(sources) {
  const remote=sources.filter(isRemote)
  if (!remote.length) return
  if (keptHidden.has(active)) {
    const existing=new Set()
    const collect=node=>{
      if (node.type==='image') existing.add(node.attrs?.src)
      node.content?.forEach(collect)
    }
    collect(active.doc)
    if (!active.picturesBlocked || remote.some(source=>!existing.has(source))) keptHidden.delete(active)
  }
  active.picturesBlocked=true
}
function insertPastedSlice(view,slice) {
  const transaction=view.state.tr.replaceSelection(slice).scrollIntoView()
  if (transaction.docChanged) blockPastedPictures(pastedPictures(slice))
  view.dispatch(transaction)
}
const pasteFailed=()=>showError('Picture wasn’t inserted. Return to the question and paste it again.','file')
async function pasteSmaller(view,slice,place=rememberPlace(view)) {
  const task=progress('Adding pictures…',{region:view.dom})
  try {
    await task.shown
    const smaller=new Map()
    for (const source of pastedPictures(slice).filter(isLarge)) smaller.set(source,await shrinkSource(source))
    task.done()
    if (!place.unchanged()) {if (active===place.test) pasteFailed();return}
    const replace=fragment=>{
      const nodes=[]
      fragment.forEach(node=>nodes.push(node.type.name==='image'
        ? node.type.create({...node.attrs,src:smaller.get(node.attrs.src)??node.attrs.src},null,node.marks)
        : node.isLeaf ? node : node.copy(replace(node.content))))
      return Fragment.fromArray(nodes)
    }
    insertPastedSlice(view,new Slice(replace(slice.content),slice.openStart,slice.openEnd))
  } catch (error) {
    task.done()
    showError(plainMessage(error,'The picture could not be added. Try again.'),'file')
  }
}
/** What pasting, dropping and pressing do where a test is written. `owner` says which question that is. */
function writingProps(owner) {
  let dropSources=[]
  return {
    dropped:({transaction,nextState})=>{
      if (!nextState.doc.eq(transaction.before) && transaction.getMeta('uiEvent')==='drop') blockPastedPictures(dropSources)
    },
    props:{
      transformPasted(slice) {
        if (writingOnPage()) return reopened(pageWriting.pastedWords(slice),slice)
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
      handleDrop(view,event,slice,moved) {
        dropSources=moved ? [] : pastedPictures(slice)
        queueMicrotask(()=>{dropSources=[]})
        return false
      },
      handlePaste(view,event,slice) {
        const html=event.clipboardData?.getData('text/html')||'',question=owner()
        if (writingOnPage() && pageWriting.pasteLine(view,slice)) return true
        if (question && selectedId!==question.id && !selectQuestion(question.id)) return true
        const place=rememberPlace(view)
        if (/<(?:object|embed|iframe|svg|canvas|math|video|audio|v:shape)\b/i.test(html)) {
          openDialog('Check pasted content',element('p','','Part of what you copied cannot be pasted here, such as a drawing. You can paste the rest, or cancel.'),()=>{
            if (!place.unchanged()) return pasteFailed()
            if (pastedPictures(slice).some(isLarge)) pasteSmaller(view,slice,place)
            else insertPastedSlice(view,slice)
          },'Paste the rest')
          return true
        }
        if (pastedPictures(slice).some(isLarge)) {pasteSmaller(view,slice,place);return true}
        const paragraphs=[]
        slice.content.forEach(node=>paragraphs.push(node))
        const keepTogether=()=>{
          if (!pastedPictures(slice).some(isRemote)) return false
          insertPastedSlice(view,slice)
          return true
        }
        const prefix=/^\s*\d+[.)]\s+/
        if (!question || paragraphs.length<2 || !paragraphs.every(node=>
          node.type.name==='paragraph' && prefix.test(node.textContent))) return keepTogether()
        const prompts=paragraphs.map(node=>node.cut(node.textContent.match(prefix)[0].length))
        if (prompts.some(node=>!node.textContent.trim())) return keepTogether()
        const body=element('div','dialog-fields')
        const list=element('ol')
        list.append(...prompts.map(node=>element('li','',node.textContent)))
        const keep=element('button','secondary','Keep as one question')
        keep.type='button'
        keep.onclick=()=>{
          closeDialog()
          if (place.unchanged()) insertPastedSlice(view,slice)
          else showError('The text wasn’t pasted. Return to the question and paste it again.','file')
        }
        body.append(element('p','','The pasted text has numbered items.'),list,keep)
        openDialog('Split into questions?',body,()=>{
          const root=place.unchanged() && questionRoot(currentEntry(),entries(active.assessment))
          if (!root) return showError('The text wasn’t pasted. Return to the question and paste it again.','file')
          for (const prompt of prompts) blockPastedPictures(pastedPictures({content:Fragment.from(prompt)}))
          const inserted=prompts.map(node=>freshQuestion({type:'doc',content:[node.toJSON()]}))
          // A blank that holds an answer, marks or other details stays, and the new questions follow it.
          const replace=question===root.question&&isPristineQuestion(question)
          const index=root.items.indexOf(root.question)
          root.items.splice(index+(replace?0:1),replace?1:0,...inserted)
          selectQuestion(inserted[0].id,true)
          updateAssessment()
        },'Split into questions')
        return true
      },
      handleDOMEvents:{
        click(view,event) {
          const equation=event.target.closest('.equation-inline,.equation-block'),question=owner()
          // The page beside a single question is only looked at. A press on it selects its question, which is done elsewhere.
          if (view===preview?.view ? !isWriting() : !question) return false
          if (!equation || !view.dom.contains(equation)) {
            const object=event.target.closest('img[src],.diagram,.working-space')
            if (!object || !view.dom.contains(object)) return false
            requestAnimationFrame(()=>{
              if (!object.isConnected) return
              if (!writingOnPage() && selectedId!==question.id) selectQuestion(question.id)
              if (editor.view!==view) return
              view.state.doc.descendants((node,pos)=>{
                if (!editableAtoms[node.type.name] || view.nodeDOM(pos)!==object) return
                view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc,pos)))
                return false
              })
            })
            return false
          }
          const point={x:event.clientX,y:event.clientY}
          requestAnimationFrame(()=>{
            if (!equation.isConnected) return
            const id=writingOnPage() ? equation.closest('[data-question-id]')?.dataset.questionId : question.id
            if (id && selectedId!==id && !selectQuestion(id)) return
            if (editor.view===view) mathEditor.open(null,equation,point)
          })
          return true
        },
      },
      handleDoubleClickOn(view,pos,node,nodePos,event,direct) {
        if (!direct || !editableAtoms[node.type.name] || ['equationInline','equationBlock'].includes(node.type.name)) return false
        const question=owner()
        if (!writingOnPage() && question && selectedId!==question.id && !selectQuestion(question.id)) return true
        view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc,nodePos)))
        // The space a question was given belongs to its settings.
        if (node.attrs.qeId) focusQuestionProperty('height')
        else editableAtoms[node.type.name]()
        return true
      },
    },
  }
}
function createQuestionEditor(question,surface) {
  const writing=writingProps(()=>question)
  const promptEditor=new Editor({
    element:surface,extensions:editorExtensions(true),content:question?.content||{type:'doc',content:[{type:'paragraph'}]},
    editable:Boolean(question),
    editorProps:{attributes:{role:'textbox','aria-multiline':'true','aria-label':'Question rich-text editor'},...writing.props},
    onUpdate:({editor:changed,transaction})=>{
      if (!question) return
      question.content=changed.getJSON()
      updateAssessment(transaction.getMeta('qedraftEquation')||transaction.getMeta('pointer')||transaction.getMeta('paste')||
        transaction.steps.some(step=>step.toJSON().stepType!=='replace')?null:'typing:'+question.id,true,
        selectedId===question.id && promptShape(transaction.before)===promptShape(changed.state.doc) ? {kind:'text',question} : null)
      refreshToolbar()
    },
    onFocus:()=>{
      if (question && selectedId!==question.id) selectQuestion(question.id)
    },
    onSelectionUpdate:({editor:changed,transaction})=>{
      if (changed!==editor) return
      // Tiptap sends selectionUpdate before update for the same keystroke.
      if (question && transaction.docChanged && !transaction.getMeta('preventUpdate') &&
          !transaction.before.eq(changed.state.doc)) return
      if (question && !transaction.docChanged) history.cursor(active,question.id,changed.state.selection.toJSON())
      refreshToolbar()
    },
  })
  promptEditor.on('beforeTransaction',writing.dropped)
  return promptEditor
}
// Whether the page can be written on now. While the pages are being checked before printing, they only show the test.
const isWriting=()=>writingOnPage() && !review.active
const pageWriting=createPageWriting({
  getEditor:()=>preview,getData:()=>active.assessment,isOn:isWriting,
  stored({kind,id,group,sameShape}) {
    const question=kind==='prompt' ? indexQuestions(active.assessment).byId.get(id)?.question : null
    updateAssessment(group,true,question && sameShape && selectedId===id ? {kind:'text',question} : null)
    if (kind==='title') testName.show()
    refreshToolbar()
  },
  backspace(id,space) {
    const question=entryOnPage(id)?.question
    if (!question) return false
    if (space) {
      changeSpace(question,{work:'None',height:question.height})
      return true
    }
    if (question.children.length || !emptyPrompt(question)) return false
    const target=active
    queueMicrotask(()=>{
      const entry=active===target && entryOnPage(id)
      if (!entry || !finishEditing('delete')) return
      if (isPristineQuestion({...entry.question,breakBefore:false})) applyQuestionDeletion(entry,true)
      else notify('This question has marks or other details. To delete it, choose Delete in the toolbar above it.')
    })
    return true
  },
  refused:kind=>queueMicrotask(()=>notify(kind==='title'||kind==='section' ? 'That doesn’t go in a title line. Press a question or the instructions first.' : 'That can’t be done here. Select words in one question, and try again.')),
  placeholder({kind,id}) {
    if (kind!=='prompt') return {title:'Title',section:'Name of this section',words:'Instructions for students'}[kind]
    const row=indexQuestions(active.assessment).byId.get(id)
    if (!row) return ''
    return row.question.children.length ? 'Directions for all the parts' : row.level>1 ? 'Type this part' : active.assessment.sections.flatMap(section=>section.questions).length===1 ? 'Type your first question' : 'Type the question'
  },
  leaveLine(region) {
    const list=pageWriting.regions()
    pageWriting.enter(list[list.findIndex(({from})=>from===region.from)+1])
  },
})
$('printEditor').addEventListener('mousedown',event=>{if (event.target===event.currentTarget && isWriting()) pageWriting.press(event)})
// The selection on the page moved, with the keyboard, the pointer or a command.
function pageMoved(transaction) {
  if (!isWriting() || transaction.docChanged) return
  const id=pageWriting.questionHere()
  if (id && id!==selectedId) selectQuestion(id)
  else if (id) history.cursor(active,id,cursorNow())
  queueMicrotask(()=>{if (isWriting() && !mathEditor.hasDraft()) tidyPage()})
  // The page also moves the cursor to keep it where it was. Only a move of somebody's own selects something.
  if (preview.isFocused) {
    wholeQuestion=null
    pageContext.moved()
    refreshSelection()
  }
  refreshToolbar()
}
function tidyPage(leaving=false) {
  const change=pageWriting.tidy(leaving)
  if (change==='test') updateAssessment()
  else if (change==='page') renderPreview()
}
/** The printed pages, where the test is also written. */
function createPage() {
  const writing=writingProps(()=>entryOnPage(pageWriting.questionHere())?.question)
  const page=new Editor({
    element:$('printEditor'),extensions:editorExtensions('page',[Keybindings,InlineEquationEditor,PageLayout,pageWriting.extension]),content:active.doc,editable:true,
    editorProps:{
      attributes:()=>isWriting() ? {role:'textbox','aria-multiline':'true','aria-label':'Test',spellcheck:'true'} : {role:'document',spellcheck:'false'},
      ...writing.props,
    },
    onUpdate:({transaction})=>{
      pageWriting.changed(transaction)
      pageContext.typed()
    },
    onSelectionUpdate:({transaction})=>pageMoved(transaction),
    onFocus:()=>{
      const again=wholeQuestion || pageContext.dismissed
      wholeQuestion=null
      if (again) pageContext.moved()
      else pageContext.refresh()
      refreshSelection()
    },
  })
  page.on('beforeTransaction',writing.dropped)
  return page
}
/** Shows saved content without letting it be changed. */
function createViewer(element,content) {
  return new Editor({element,extensions:editorExtensions(false),content,editable:false,editorProps:{attributes:{role:'document'}}})
}
// Most spacing only changes how the page is drawn. `recompose` is for the sizes that are part of its rows.
function styleChanged(recompose) {
  applyAssessmentStyle()
  paginator.settings()
  if (recompose) updateAssessment()
  else saveSoon()
}
function applyAssessmentStyle() {
  const {font,size,printStyle,boldNumbers,boldMarks}=active.assessment
  const style=document.documentElement.style
  for (const [name,bold] of Object.entries({number:boldNumbers,mark:boldMarks})) {
    if (bold) style.setProperty(`--${name}-weight`,'bold')
    else style.removeProperty(`--${name}-weight`)
  }
  style.setProperty('--assessment-font',font)
  style.setProperty('--assessment-size',size+'pt')
  for (const [key,value] of Object.entries(cleanPrintStyle(printStyle))) {
    const name=key.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase())
    style.setProperty('--'+name,key==='mathScale'?value/100+'em':value+(key.endsWith('Gap')?'pt':'em'))
  }
}
async function switchDocument(next) {
  const test=active
  if (!finishEditing('switch') || !await canSwitchTest() || active!==test || !finishEditing('switch')) return false
  if (!library.documents.includes(next) && next!==test) return false
  return showDocument(next)
}
function showDocument(next,saveSelection=true) {
  review.leave()
  editRevision++
  dismissExpandedPreview()
  if (preview) {
    if (saveSelection) {
      selectionByTest.set(active,selectedId)
      keepCursor()
    }
    paginator.destroy()
    preview.destroy()
  }
  closeSetupEditor()
  collapsedQuestions.clear()
  collapsedSections.clear()
  clearNotice()
  active=next
  drawerPosition=null
  expandedView=null
  previewSizing='default'
  outlineFilter=''
  $('questionFilter').value=''
  if (!active.assessment) active.assessment=migrateAssessment(active.doc)
  else normalizeAssessmentMarks(active.assessment)
  library.active=transientDrafts.has(active)?null:active.id
  testName.show()
  if (transientDrafts.has(active) && !samples.has(active) && !active.assessment.titleDesign) {
    const items=titleSpecs.map(([key,,value])=>({
      key,value:key==='assessmentTitle'?'':value,enabled:key==='student'||key==='marks',
      alignment:'auto',linked:key==='marks',bold:key==='assessmentTitle',size:'',
    }))
    active.assessment.titleDesign={layout:'Classic',studentDateSameRow:true,items}
    active.assessment.preface=titleBlocks(active.assessment.titleDesign).map(({block})=>block)
  }
  const positions=entries(active.assessment)
  selectedId=(positions.find(item=>item.question.id===selectionByTest.get(active))||positions[0])?.question.id
  history.open(active)
  pendingSectionId=null
  applyAssessmentStyle()
  active.doc=composeAssessment(active.assessment)
  pageWriting.open.clear()
  wholeQuestion=null
  pageContext.dismiss()
  preview=createPage()
  preview.setEditable(isWriting(),false)
  pageWriting.synced()
  paginator=createPaginator(preview,()=>active.page,()=>zoom,runningFields,layoutChanged,pagesAcross)
  if (previewRequested) fitAutomaticPreview()
  paginator.settings()
  paintSelection()
  refreshStats()
  refreshToolbar()
  refreshPictureRetry()
  if (saveSelection && library.documents.includes(active) && !libraryRecovery(library).error && libraryRecovery(library).raw!==null && library.active!==JSON.parse(libraryRecovery(library).raw).active) saveLibraryChange()
  document.querySelector('.workspace').scrollTop=0
  setWorkspaceMode('build')
  if (libraryRecovery(library).error) {
    $('saveProblem').hidden=false
    $('retrySave').hidden=true
    $('saveProblemMessage').textContent=unreadableMessage()
    saveProblem='Saved tests unavailable'
  }
  feedback.refresh()
  return true
}
function copyDocument(source,title,template=false) {
  const next=createDocument(title,source.doc,structuredClone(source.page),template)
  if (source.picturesBlocked) next.picturesBlocked=true
  if (source.assessment) {
    next.assessment=structuredClone(source.assessment)
    for (const section of next.assessment.sections) {
      section.id=crypto.randomUUID()
      section.questions=section.questions.map(cloneQuestion)
    }
  }
  return next
}
async function addDocument(next,stillCurrent=()=>true) {
  const test=active
  if (!finishEditing('switch') || !await canSwitchTest() || active!==test || !stillCurrent() || !finishEditing('switch')) return false
  if (!transientDrafts.has(next) && !library.documents.includes(next)) {
    library.documents.push(next)
    if (!await saveLibraryChange()) return false
  }
  if (active!==test || !stillCurrent() || !finishEditing('switch')) return false
  return showDocument(next)
}
function pageChanged(attrs,group=null) {
  active.page=cleanPage({...active.page,...attrs})
  paginator.settings()
  saveSoon(group)
  showWordLimits()
}
function restoreSelection() {
  const returnSelection=dialogs.selection
  if (!dialog.open || !returnSelection) return
  if (!editor.state.selection.eq(returnSelection)) editor.view.dispatch(editor.state.tr.setSelection(returnSelection))
}
function selectedAtom(types) {
  const selection=editor.state.selection
  const typeList=Array.isArray(types) ? types : [types]
  if (selection instanceof NodeSelection && typeList.includes(selection.node.type.name)) return selection.node
  return null
}
// Phones and tablets focus the page in the middle of a command. That adds the empty line below a
// picture at the end of a question, and the command no longer fits. Focus before it starts.
function focusedChain() {
  ensurePlace()
  const writing=editor
  writing.view.focus()
  return writing.chain().focus()
}
/** On the pages, what is added needs a place in the words of a question. When a whole question or its answer space is
 * selected, that is the end of its words. @returns {boolean} Whether there is a place now. */
function ensurePlace() {
  if (!writingOnPage()) return true
  if (!isWriting()) return false
  const chosen=wholeQuestion || preview.state.selection instanceof NodeSelection && preview.state.selection.node.attrs.qeId
  if (!chosen && pageWriting.here()) return true
  const question=currentEntry()?.question
  if (!question) {
    notify('Add a question first.')
    return false
  }
  // Parts with nothing written over them get a line for it.
  if (!pageWriting.promptOf(question.id)) {
    pageWriting.open.add(question.id)
    renderPreview()
  }
  wholeQuestion=null
  return pageWriting.setCursor(question)
}
function insert(node,replace=false) {
  restoreSelection()
  if (!replace && !ensurePlace()) return false
  const chain=focusedChain()
  if (replace && editor.state.selection instanceof NodeSelection) {
    const {from,to}=editor.state.selection
    return chain.insertContentAt({from,to},node).run()
  }
  // A selected object stays put: new content goes after it.
  const {selection}=editor.state
  const inserted=selection instanceof NodeSelection
    ? chain.insertContentAt(selection.to,node,{updateSelection:true}).run()
    : chain.insertContent(node).run()
  // Leave the cursor right after a new object, so typing cannot replace it. The gap
  // cursor covers objects with no text after them, such as the last one in a table cell.
  if (editor.state.selection instanceof NodeSelection) {
    const {doc,selection:{to}}=editor.state
    const after=doc.resolve(to)
    // @ts-expect-error The library does not list `valid` in its types.
    const next=!after.nodeAfter?.isTextblock && GapCursor.valid(after) ? new GapCursor(after) : Selection.findFrom(after,1,true)
    if (next) editor.view.dispatch(editor.state.tr.setSelection(next).scrollIntoView())
  }
  return inserted
}
function paragraphAttrs(attrs) {
  ensurePlace()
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
  editor.view.focus()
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
function numberingDialog(target) {
  const start=Math.max(1,target.node.attrs.start+(target.index||0))
  openDialog('Choose a number',fields([num('start','Number',start,1,9999)]),form=>
    setNumbering(editor,target,Number(form.get('start'))))
}
let menuReturnFocus=null
const numberingMenu=element('div','numbering-menu menu-pop')
numberingMenu.hidden=true
numberingMenu.setAttribute('role','menu')
document.body.append(numberingMenu)
function closeNumberingMenu() {
  numberingMenu.hidden=true
  if (menuReturnFocus?.hasAttribute('aria-haspopup')) menuReturnFocus.setAttribute('aria-expanded','false')
}
// One menu for questions, numbered lists and tables. Escape and Cancel in a dialog it opens go back to `opener`.
/** @param {any[]} items Label, action, whether it is unavailable, and whether it is the current choice. Words on their own are a heading.
 * @param {number} x @param {number} y @param {any} opener */
function openContextMenu(items,x,y,opener) {
  closeNumberingMenu()
  menuReturnFocus=opener
  if (opener?.hasAttribute('aria-haspopup')) opener.setAttribute('aria-expanded','true')
  numberingMenu.replaceChildren(...items.map(item=>{
    if (typeof item==='string') return element('p','menu-label',item)
    const [label,run,disabled,checked]=item
    const button=element('button',label.startsWith('Delete')?'menu-danger':'',label)
    button.type='button'
    button.setAttribute('role',checked===undefined?'menuitem':'menuitemradio')
    if (checked!==undefined) button.setAttribute('aria-checked',checked)
    button.disabled=Boolean(disabled)
    button.onclick=()=>{
      closeNumberingMenu()
      if (opener?.isConnected) opener.focus({preventScroll:true})
      if (finishEditing('menu')) run()
    }
    return button
  }))
  numberingMenu.hidden=false
  numberingMenu.style.left=Math.max(8,Math.min(x,innerWidth-numberingMenu.offsetWidth-8))+'px'
  numberingMenu.style.top=Math.max(8,Math.min(y,innerHeight-numberingMenu.offsetHeight-8))+'px'
  ;(numberingMenu.querySelector('[aria-checked=true]')||numberingMenu.querySelector('button:not(:disabled)'))?.focus()
}
function openMenuBelow(items,opener) {
  const box=opener.getBoundingClientRect()
  openContextMenu(items,box.left,box.bottom+4,opener)
}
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
  /** @type {[string,()=>void][]} */
  const items=[
    ['Continue numbering',()=>setNumbering(editor,target,0)],
    ['Start again at 1',()=>setNumbering(editor,target,1)],
    ['Choose a number…',()=>numberingDialog(target)],
  ]
  openContextMenu(items.map(([label,run])=>[label,()=>{run();if (!dialog.open) editor.view.focus()}]),event.clientX,event.clientY,editor.view.dom)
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
function setZoom(value,manual=true) {
  zoom=Math.max(20,Math.min(160,manual?Math.round(value):value))
  if (manual) {
    previewSizing='manual'
    pickedZoom={zoom,wider:zoom>Math.round(zoomThatFits())}
  }
  // A fitted page follows its panel exactly, so only the number shown is a whole one.
  const percent=Math.round(zoom)+'%'
  $('zoomSlider').value=zoom
  $('zoomValue').textContent=percent
  $('zoomValue').setAttribute('aria-label',percent+', show at actual size')
  const fit=expandedView?'page':previewSizing==='default'?preferences.previewFit||'width':previewSizing
  $('fitPreview').setAttribute('aria-pressed',String(!manual && fit==='width'))
  $('fitPage').setAttribute('aria-pressed',String(!manual && fit==='page'))
  // Laying the pages out on every step of a drag would make it stutter. It is done once, at the end.
  if (draggingPanel) paginator.scale()
  else paginator.settings()
}

const review=createReviewPanel({
  getDocument:()=>active,getRevision:()=>editRevision,getPreview:()=>preview,getPaginator:()=>paginator,captureView,restoreView,
  finishEditing:()=>finishEditing('review'),openDialog,closeDialog,openIssue,navigatePreviewPage,checksChanged:()=>{if (preview) renderCheckStatus(true)},
  setPreviewVisibility,previewExpanded,setCleanPreview,fitPreview,syncOtherTabs,showPictures,linkTotal,fitOffer,makeItFit,
  continueNumbering:id=>{
    const entry=entries(active.assessment).find(({question})=>question.id===id)
    if (entry) continueNumbering(entry.question)
  },
})
const {chooseDocument,downloadEditable,recentlyDeleted}=createLibrary({
  library,getDocument:()=>active,openDialog,closeDialog,finishEditing:()=>finishEditing('download'),offerCommitted,
  addDocument,switchDocument,copyDocument,run:name=>actions[name](),
  saveLibraryChange,sync:()=>syncOtherTabs(false),questionText,marksText,notify,
  canOpen:item=>item!==active || !libraryRecovery(library).held || savedDocument(library,item.id),
})
// When saving has failed, a copy matters more than the open equation. Say plainly that it is left out.
function offerCommitted(download) {
  if (instructionsDraft || $('saveProblem').hidden) return
  showError('The equation you are writing isn’t finished, so it can’t go in the copy.','backup',{label:'Save a copy without it',run:()=>{
    clearError('backup')
    download()
  }})
}
let foundInstructions=false
const findDialog=createFind({
  getAssessment:()=>active.assessment,getSchema:()=>editor.schema,getSelectedQuestion:()=>selectedId,openDialog,dialogValue,
  showMatch(match,reveal) {
    // Closing on a match in the instructions goes to where they are written.
    foundInstructions=Boolean(match) && !match.question
    if (!match?.question) return
    const {question,from,to}=match
    selectQuestion(question.id,reveal)
    const place=pos=>writingOnPage() ? pageWriting.pagePlace(question,pos)??pos : pos
    editor.commands.setTextSelection({from:place(from),to:place(to)})
    if (reveal) editor.commands.scrollIntoView()
    dialogs.returnToEditor()
  },
  contentChanged(questions) {
    for (const question of questions) questionEditors.get(question)?.editor.commands.setContent(question.content,{emitUpdate:false})
    updateAssessment()
  },
})
const testName=createTestName({
  getDocument:()=>active,titleDesign,applyTitleDesign,updateAssessment,openTitleSettings:()=>openSetupEditor('title'),saveSoon,notify,
})
const headerMarks=bindMarkInput($('questionMarks'),{
  getQuestion:()=>currentRoot()?.question,describedBy:'propertyTotal',place:note=>$('propertyTotal').after(note),
  change:setQuestionMarks,restore:restoreQuestionMarks,
})
$('questionMarks').addEventListener('keydown',event=>{if (event.key==='Enter' && !headerMarks.wrong) editor.view.focus()})
const mountRunningPanel=createRunningPanel({
  getDocument:()=>active,getPaginator:()=>paginator,runningFields,pageChanged,onLayout,
})
const mathEditor=createMathEditor({
  getEditor:()=>editor,prepare:ensurePlace,
  // An equation can also go in the title of a test that has no questions.
  getQuestionId:()=>selectedId||(writingOnPage() && pageWriting.here() ? 'page' : null),
  onPreviewChange:()=>{
    feedback.refresh()
    if (writingOnPage()) {
      paginator.schedule()
      pageContext.refresh()
    }
    else if (previewRequested) renderPreview()
  },
  showError,clearError,
  reveal:()=>{
    if (writingOnPage()) return
    if (compactWorkspace.matches && previewRequested) setPreviewVisibility(false,false)
    showWorkspacePanel('editor')
  },
  onUnchanged:()=>queueMicrotask(()=>syncOtherTabs()),shortcuts,
})
function workingDialog(edit=false) {
  const selected=edit ? selectedAtom('workingSpace') : null
  if (edit && !selected) return notify('Select the space first.')
  const defaults=selected?.attrs || {kind:'Blank',height:96}
  openDialog(edit?'Change this space':'Add room for working',fields([
    field('kind','Style',defaults.kind,['Blank','Lined','Graph paper','Answer line']),
    num('height','Height (inches)',Number((defaults.height/96).toFixed(2)),.13,8,.01),
  ]),form=>insert({type:'workingSpace',attrs:{kind:form.get('kind'),height:Number(form.get('height'))*96}},edit),edit?'Update':'Insert')
  return true
}
function graphDialog(edit=false,kind) {
  const selected=edit ? selectedAtom('diagram') : null
  if (edit && !selected) return notify('Select a diagram first')
  const spec=selected?.attrs || {...graphicDefaults,...(kind?{kind}:{})}
  const {group,read}=createGraphicForm(spec,{sides,preview:true})
  openDialog(edit?'Edit graph or diagram':'Insert graph or diagram',group,()=>{
    const data=read()
    const apply=()=>{
      if (!dialog.open || $('modalBody').firstElementChild!==group) return false
      validateGraphic(data)
      insert({type:'diagram',attrs:data},edit)
    }
    const ready=prepareGraphic(data)
    return ready ? ready.then(apply) : apply()
  },edit?'Update':'Insert',spec.kind==='Function graph'?'[name=expression]':'')
  if (spec.kind==='Function graph') group.querySelector('[name=expression]').select()
  return true
}
function titleDialog(title,defaultTitle,callback,button='Save',label='Test name') {
  openDialog(title,fields([field('title',label,defaultTitle)]),form=>{
    const value=String(form.get('title')).trim().slice(0,120)
    if (!value) throw fieldError('Enter a name.','title')
    return callback(value)
  },button)
}
// Saves a copy from inside a dialog, and says there where the file went.
function saveCopyHere() {
  const status=element('p','field-hint')
  status.setAttribute('role','status')
  return [actionButton({label:'Save a copy to this computer',variant:'secondary',onClick:()=>downloadEditable(message=>{status.textContent=message})}),status]
}
$('saveState').onclick=()=>{
  const body=element('div','dialog-fields')
  body.append(element('p','','Your tests are saved by themselves, in this browser on this computer. Another browser or computer does not have them, and clearing the browser’s data removes them.'),
    element('p','','To be safe, save a copy. It is a file that opens again in QEDraft.'),...saveCopyHere())
  openDialog('Where your test is saved',body,()=>{},'Done')
}
$('retrySave').onclick=()=>persist(true)
$('showPictures').onclick=showPictures
$('keepHidden').onclick=()=>{keptHidden.add(active);refreshPictureWarning();editor.view.focus()}
$('dismissStorage').onclick=()=>{$('storageWarning').hidden=true;editor.view.focus()}
$('downloadLibrary').hidden=libraryRecovery(library).raw===null || !libraryRecovery(library).error
$('downloadLibrary').onclick=()=>downloadFile(libraryRecovery(library).raw,'qedraft-library-recovery.json')
// Word has no setting for these, so it falls back to the usual one.
function wordLimits() {
  const limits=[]
  const overrides=Object.values(runningSettings(active.page).pageOverrides||{})
  if (overrides.some(page=>['header','footer'].some(region=>page[region]||page.divider||page[region+'DividerMode'])))
    limits.push('Headers and footers set for one page only are not kept.')
  const aligned=node=>node.type==='diagram' && ['Center','Right'].includes(node.attrs?.position) || Boolean(node.content?.some(aligned))
  if (aligned(active.doc)) limits.push('Diagrams move to the left.')
  return limits.length ? limits.join(' ')+' For the exact pages, print or save a PDF.' : ''
}
function showWordLimits() {
  const text=wordLimits()
  for (const note of document.querySelectorAll('.word-limits')) {
    note.textContent=text
    note.hidden=!text
  }
}
let wordExportInProgress=false
async function downloadWord() {
  if (wordExportInProgress || dialog.open || !finishEditing('download')) return
  wordExportInProgress=true
  const test=active,title=active.title,revision=editRevision,limits=wordLimits()
  const ownsDialog=()=>active===test && editRevision===revision && !dialog.open
  const page=structuredClone(active.page)
  const {font,size,boldNumbers,boldMarks}=active.assessment
  const doc=editor.schema.nodeFromJSON(active.doc)
  const names=new Map(indexQuestions(active.assessment).rows.map(({id,path})=>[id,path]))
  const {picturesBlocked}=active
  const metadata=runningFields()
  const style=getComputedStyle(document.documentElement)
  const margins={top:parseFloat(style.getPropertyValue('--mt'))||page.top,
    bottom:parseFloat(style.getPropertyValue('--mb'))||page.bottom}
  const release=()=>{wordExportInProgress=false}
  const task=progress('Making the Word document…',{controls:document.querySelectorAll('[data-action=exportWord]')})
  const failed=error=>{
    console.error(error)
    task.done()
    if (!ownsDialog()) {notify(`The Word document for “${title}” could not be made.`);return}
    const body=element('div','dialog-fields')
    body.append(element('p','','Nothing is lost, and your test is still open. Try again, or save a copy that opens in QEDraft.'),...saveCopyHere())
    openDialog('The Word document could not be made',body,()=>{closeDialog();if (ownsDialog()) downloadWord()},'Try again')
  }
  try {
    await task.shown
    const {exportWordFile,wordEquationFallbacks}=await import('./word-export.js')
    const fallback=await wordEquationFallbacks(doc)
    const saveWord=async()=>{
      try {
        let leftOut=0
        const blob=await exportWordFile({doc,title,page,font,size,margins,boldNumbers,boldMarks,fields:metadata,picturesBlocked,leaveOut:()=>{leftOut++}})
        downloadFile(blob,fileName(title,'.docx'))
        task.done()
        persist()
        if (!leftOut) notify('Word document saved. Look in your Downloads folder.')
        else notify(`Word document saved. ${leftOut===1?'1 picture':leftOut+' pictures'} from other websites ${leftOut===1?'was':'were'} left out${picturesBlocked?' because pictures are hidden':''}.`,null,12000)
      } catch (error) {failed(error)}
      finally {release()}
    }
    if (!fallback.size) {await saveWord();return}
    task.done()
    // Another test was opened while this one was being checked, so its question no longer belongs on screen.
    if (!ownsDialog()) {
      release()
      notify(`The Word document for “${title}” needs your approval for equation formatting.`)
      return
    }
    const body=element('div','dialog-fields')
    body.append(element('p','','Word cannot draw some of the equations, so it will show how they were typed. Page breaks may move too. For the exact pages, use Review & print.'),
      element('p','',[...new Set([...fallback].map(id=>names.get(id)||'Title or instructions'))].join(', ')))
    if (limits) body.append(element('p','mark-warning',limits))
    // While this is open no other download can start. Once it is closed, only an accepted one is still busy.
    release()
    openDialog('Before you save for Word',body,()=>{
      wordExportInProgress=true
      closeDialog()
      saveWord()
    },'Save the Word document')
  } catch (error) {
    release()
    failed(error)
  }
}
/** A test that was just opened is there to be looked at first. Nothing on its pages is selected. */
function restAfterOpening() {
  if (writingOnPage()) pageOverlay.viewport.focus({preventScroll:true})
  else editor.view.focus()
}
let filePlace=null,importId=0,finishImport=null
function chooseFile(mode) {
  if (mode==='image') {
    if (!currentEntry()) return
    // Returning from the file window can add an empty line below a picture, so let that happen first.
    editor.view.focus()
  }
  fileMode=mode
  filePlace=mode==='image'?rememberPlace():null
  $('fileInput').accept=mode==='image'?'image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp':'.qedraft,application/json'
  $('fileInput').value=''
  $('fileInput').click()
}
$('fileInput').onchange=async event=>{
  const file=event.target.files[0]
  if (!file) return
  const mode=fileMode,place=filePlace
  const request=mode==='import' ? ++importId : null,test=active,revision=editRevision
  clearError('file')
  let task
  try {
    if (mode==='import') {
      finishImport?.()
      if (file.size>nativeLimit) throw new Error('Choose a QEDraft file up to 12 MB.')
      if (!/\.qedraft$/i.test(file.name)) throw new Error('Choose the file ending in .qedraft that you saved from QEDraft.')
      const progressTask=progress(`Opening “${file.name}”…`,{region:$('assessmentWorkspace'),controls:document.querySelectorAll('[data-action=import]')})
      const done=()=>{
        if (finishImport!==done) return
        finishImport=null
        progressTask.done()
      }
      finishImport=done
      task={done,shown:progressTask.shown}
      await task.shown
      if (request!==importId) return
      let imported
      try {
        const source=await file.text()
        if (request!==importId) return
        imported=readNative(source,editor.schema)
      } catch {throw new Error('This file could not be read. Your current test is still open. Choose another file.')}
      done()
      const unchanged=()=>request===importId && active===test && editRevision===revision && !dialog.open
      if (unchanged() && await addDocument(imported,unchanged)) {restAfterOpening();return}
      if (request!==importId) return
      notify(`“${imported.title}” is ready to open.`,{label:'Open imported test',run:async()=>{
        const origin=active,currentRevision=editRevision
        const ready=()=>request===importId && active===origin && editRevision===currentRevision && !dialog.open
        if (ready() && await addDocument(imported,ready)) restAfterOpening()
      }},12000)
      return
    }
    if (file.size>50_000_000) throw new Error('Choose a picture smaller than 50 MB.')
    task=progress(`Adding “${file.name}”…`,{region:editor.view.dom})
    await task.shown
    const source=await pictureSource(file)
    if (hasRoom(library,1) && !hasRoom(library,source.length+10_000))
      throw new Error('There is no room left in this browser for this picture. '+freeRoom())
    task.done()
    insertPicture(file.name,source,place)
  } catch (error) {
    task?.done()
    if (request!==null && request!==importId) return
    showError(plainMessage(error,mode==='image'?'The picture could not be added. Try again.':'The file could not be opened. Try again.'),
      'file',{label:'Choose another file',run:()=>chooseFile(mode)})
    $('appError').querySelector('button').focus()
  }
}
document.querySelector('.page-stage').addEventListener('dblclick',event=>{
  if (dialog.open || review.active || writingOnPage()) return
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

const textNode=(text,marks)=>({type:'text',text,...(marks?{marks}:{})})
function titleParagraph(text,alignment='left',marks) {
  return {type:'paragraph',attrs:{textAlign:alignment},content:[textNode(text,marks)]}
}
// The two places that save a heading share this, so a name already in use is always asked about.
function saveHeading() {
  const {preface}=active.assessment,design=currentDesign()
  if (!preface.length) return notify('Add a title before saving it for reuse.')
  let staged
  const store=async(name,replaced)=>{
    if (!staged) {
      if (!syncOtherTabs(false)) return false
      const saved=library.titleTemplates ||= []
      const index=replaced ? saved.findIndex(item=>item.id===replaced.id && item.title===replaced.title) : -1
      if (replaced && index<0) {
        closeDialog()
        saveHeading()
        const note=element('p','field-hint','The saved titles changed in another tab.')
        note.setAttribute('role','status')
        $('modalBody').append(note)
        return false
      }
      staged={id:crypto.randomUUID(),title:name,content:structuredClone(preface),...blockedPictures(preface),
        ...(design && !design.legacyPreface?{design:structuredClone(design)}:{})}
      if (replaced) saved[index]=staged
      else saved.push(staged)
    }
    if (!await saveLibraryChange()) return false
    notify(`Saved as “${staged.title}”.`)
    return true
  }
  titleDialog('Save this title','Test title',title=>{
    if (staged) return store(title)
    if (!syncOtherTabs(false)) return false
    const saved=library.titleTemplates||[]
    const existing=saved.find(template=>template.title===title)
    if (!existing) return store(title)
    const copyTitle=copyName(title,saved.map(template=>template.title))
    const body=element('div','dialog-fields')
    const replace=actionButton({label:'Replace it',variant:'secondary',onClick:async()=>{
      replace.disabled=true
      if (await store(title,existing)) closeDialog()
      else replace.disabled=false
    }})
    body.append(element('p','',`A title called “${title}” is already saved.`),coverList([['Saved',describeCover(existing.content)],['New',describeCover(preface)]]),replace)
    closeDialog()
    openDialog('That name is in use',body,()=>store(copyTitle),`Save a copy as “${copyTitle}”`)
  },'Save','Name for this title')
}
// What each version of the cover says, one above the other.
function coverList(versions) {
  const list=element('dl','cover-change')
  for (const [name,{title,instructions}] of versions) list.append(element('dt','',name),
    element('dd','',title||'No title'),element('dd','field-hint',instructions?'Instructions: '+instructions:'No instructions'))
  return list
}
/** @param {{chosen?:string,done?:()=>void}} options */
function useHeading({chosen,done}={}) {
  reuseDialog({chosen,
    heading:'Use a saved title',label:'Saved title',key:'titleTemplates',applyLabel:'Use this title',
    empty:['No saved titles yet. Save the title of this test to use it again.','Save this title…',saveHeading],
    describe:item=>describeCover(item.content).title,
    detail:item=>coverList([['Now',describeCover(active.assessment.preface)],['Becomes',describeCover(headingPreview(active.assessment,item))]]),
    warning:'The questions stay as they are. Undo brings this title back.',
    apply:item=>{
      if (!item.content.length) throw new Error('This title is empty. Choose another one.')
      item.content.forEach(data=>editor.schema.nodeFromJSON(data).check())
      if (item.picturesBlocked) active.picturesBlocked=true
      applyHeadingTemplate(active.assessment,item)
      updateAssessment()
      paginator.settings()
      done?.()
    },
  })
}
const {mountLayoutPanel,mountTypographyPanel,mountNumberingPanel,mountDefaultsPanel,mountMarkDisplay,mountInstructionsPanel}
  =createSetupPanels({getDocument:()=>active,createViewer,updateAssessment,pageChanged,
    draftChanged:value=>{
      const settled=instructionsDraft && !value
      instructionsDraft=value
      feedback.refresh()
      if (settled) queueMicrotask(()=>syncOtherTabs())
    },
    fitAutomaticPreview,applyAssessmentStyle,styleChanged,layoutChoices})
// The heading of each panel is the name of the button that opens it.
const setupTitles={typography:'Fonts & text size',templates:'Templates',markDisplay:'Marks & numbering',totals:'Mark totals',defaults:'Layout of parts',title:'Title, name & date',running:'Headers & footers',layout:'Paper & margins',instructions:'Student instructions'}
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
// All that Test details can change. The questions are not part of it.
const setupState=()=>JSON.stringify([{...active.assessment,sections:null},active.page])
const showSetupUndo=()=>{$('undoSetup').hidden=!setupEditor || !setupSnapshot || setupState()===setupSnapshot.state}
const takeSetupSnapshot=()=>{setupSnapshot={assessment:structuredClone(active.assessment),page:structuredClone(active.page),state:setupState()}}
// What the open panel shows. Beside the page, the same title and instructions can be written on the page itself.
let setupShown='',setupVariant
function setupChanged(fromHistory=false) {
  if (!setupEditor) return
  const state=setupState()
  if (fromHistory || !inSetup() && state!==setupShown) {
    const top=$('setupContent').scrollTop,controls=()=>[...$('setupContent').querySelectorAll('.setup-form :is(input,select,textarea,button)')]
    const focused=controls().indexOf(document.activeElement)
    disposeSetup()
    disposeSetup=()=>{}
    $('setupContent').querySelector('.setup-form')?.remove()
    mountSetup(setupEditor,setupVariant)
    $('setupContent').scrollTop=top
    if (focused>=0) controls()[focused]?.focus({preventScroll:true})
    if (!fromHistory) takeSetupSnapshot()
  }
  setupShown=state
  showSetupUndo()
}
function openSetupEditor(kind,variant) {
  if (!finishEditing('setup')) return
  review.leave()
  if (!setupEditor) {
    takeSetupSnapshot()
    setupSession++
  }
  lastSetupSection=kind==='totals'?'title':kind
  closeSetupEditor()
  setupEditor=kind
  if (writingOnPage()) layout.showInspector('test')
  $('questionPanel').hidden=true
  $('setupPanel').hidden=false
  dismissExpandedPreview()
  if (compactWorkspace.matches&&previewRequested) setPreviewVisibility(false,false)
  setWorkspaceMode('setup')
  $('setupPanel').dataset.editor=kind
  $('assessmentSettingsList').hidden=writingOnPage()
  $('backToQuestion').textContent='Done'
  $('backToQuestion').setAttribute('aria-label','Done')
  $('setupHeading').textContent=setupTitles[kind]
  $('setupHint').textContent={
    templates:'Keep a test, a title or a question to use again.',
    title:'Tick what should print at the top of the first page. The arrows change the order.',
    running:'Prints at the top and bottom of every page. Click a box, then type or add something.',
    layout:'Choose the paper, the empty edges around it and the space between questions.',
    instructions:'Write what students should read before the questions.',
    markDisplay:'Choose how questions are numbered and how their marks print.',
    typography:'Choose the letters used for the whole test.',
    totals:'The marks of each section and category.',
    defaults:'Choose how parts a), b) and c) sit on the page. A question can still have its own layout.',
  }[kind]
  $('setupOutlineToggle').hidden=!$('assessmentWorkspace').classList.contains('outline-closed')
  document.querySelector(`[data-assessment-editor="${kind}"]`)?.setAttribute('aria-current','page')

  $('undoSetup').onclick=()=>{
    if (!setupSnapshot || !finishEditing('history')) return
    active.page=structuredClone(setupSnapshot.page)
    const previous=structuredClone(setupSnapshot.assessment)
    previous.sections=active.assessment.sections
    active.assessment=previous
    applyAssessmentStyle()
    paginator.settings()
    updateAssessment()
    openSetupEditor(kind,variant)
    $('backToQuestion').focus()
    notify('Test details are back to how they were.')
  }
  mountSetup(kind,variant)
  setupShown=setupState()
  showSetupUndo()
}
function mountSetup(kind,variant) {
  setupVariant=variant
  const panel=element('form','setup-form')
  panel.onsubmit=event=>event.preventDefault()
  $('setupContent').append(panel)
  if (kind==='running') disposeSetup=mountRunningPanel(variant||'header',panel)
  else if (kind==='layout') mountLayoutPanel(panel)
  else if (kind==='title') mountTitlePanel(panel)
  else if (kind==='defaults') mountDefaultsPanel(panel)
  else if (kind==='totals') panel.append(markSummary())
  else if (kind==='markDisplay') {mountNumberingPanel(panel);mountMarkDisplay(panel)}
  else if (kind==='typography') mountTypographyPanel(panel)
  else if (kind==='templates') mountTemplatePanel(panel)
  else disposeSetup=mountInstructionsPanel(panel)
}
function mountTemplatePanel(panel) {
  /** @type {[string,string,[string,()=>void][]][]} */
  const kinds=[
    ['Whole tests','A template is a test you start from again, with its title, instructions, paper and questions.',
      [['Save this test as a template…',actions.saveTemplate],['Start from a template…',actions.openTemplate]]],
    ['Titles','The lines at the top of the first page, such as the course, the title and the place for a name.',
      [['Save this title…',saveHeading],['Use a saved title…',()=>useHeading()]]],
    ['Questions','To keep a question for other tests, choose ··· beside it, then Save to question bank.',
      [['Open the question bank…',questionBankDialog]]],
  ]
  for (const [name,about,buttons] of kinds) {
    const group=element('fieldset','settings-group template-group')
    const tools=element('div','modal-tools')
    tools.append(...buttons.map(([label,onClick])=>actionButton({label,variant:'secondary',onClick})))
    group.append(element('legend','',name),element('p','field-hint',about),tools)
    panel.append(group)
  }
}
// Older tests often keep Name and Date in one paragraph, separated by tabs.
const titleText=node=>node.type==='text'?node.text:node.type==='tabCharacter'?'\t':(node.content||[]).map(titleText).join('')
const isNameDateRow=node=>node.type==='paragraph'&&/\bName\s*:/i.test(titleText(node))&&/\bDate\s*:/i.test(titleText(node))
function splitNameDate(node) {
  const match=titleText(node).match(/(Name\s*:\s*.*?)(?:\s+Date\s*:\s*)(.*)$/i)
  return match && {student:match[1].trim(),date:'Date: '+match[2].trim()}
}
// A design that no longer describes the cover is left out, so the settings start from what prints.
const currentDesign=()=>designFits(active.assessment.titleDesign,active.assessment.preface) ? active.assessment.titleDesign : null
function titleDesign() {
  const stored=currentDesign()
  if (stored) return structuredClone(stored)
  const legacy={...(active.assessment.titleFields||{})}
  const preface=active.assessment.preface||[]
  // Only that row is split, so the rest of the cover stays untouched.
  const row=preface.find(isNameDateRow)
  const split=row && splitNameDate(row)
  if (split) Object.assign(legacy,split,{studentDateSameRow:true})
  let totalPattern='Total marks: {total}'
  const existingTotal=preface.map(titleText).find(text=>/\/\s*\d+\s*marks/i.test(text))
  if (existingTotal) {
    totalPattern=existingTotal.replace(/\/\s*\d+\s*marks/i,'/{total} marks')
    legacy.marks=existingTotal
    legacy.linkMarks=false
  }
  // A total that is already linked keeps the words around it.
  const linked=linkedPattern(preface)
  if (linked) {totalPattern=linked;delete legacy.marks;delete legacy.linkMarks}
  return {layout:'Classic',studentDateSameRow:legacy.studentDateSameRow!==false,totalPattern,legacyPreface:!stored&&Boolean(row),legacyBlocks:!stored?structuredClone(preface):undefined,items:titleSpecs.map(([key,label,defaultValue])=>({
    key,value:legacy[key]??(key==='assessmentTitle'?(active.title==='Untitled assessment'?defaultValue:active.title):defaultValue),
    enabled:key==='marks' ? legacy.linkMarks!==false||Boolean(legacy.marks) : key==='calculator' ? Boolean(legacy[key]&&legacy[key]!=='Unspecified') : Boolean(legacy[key]??defaultValue),
    alignment:key==='student'?(legacy.studentAlignment||'left'):key==='date'?(legacy.dateAlignment||'right'):'auto',bold:['assessmentTitle','courseCode','courseName'].includes(key),size:'',
    linked:key==='marks'&&(legacy.linkMarks!==false||!legacy.marks),
  }))}
}
function applyTitleDesign(design) {
  const data=active.assessment
  dropStaleDesign(data)
  if (design.legacyPreface && design.legacyBlocks) {
    const blocks=structuredClone(design.legacyBlocks)
    const index=blocks.findIndex(isNameDateRow)
    if (index>=0) {
      const split=splitNameDate(blocks[index])
      if (split) {
        const bold=[{type:'bold'}]
        const student={type:'paragraph',attrs:{qePart:'title',textAlign:design.items.find(item=>item.key==='student')?.alignment==='right'?'right':'left'},content:[textNode(split.student,bold)]}
        const date={type:'paragraph',attrs:{qePart:'title',textAlign:design.items.find(item=>item.key==='date')?.alignment==='left'?'left':'right'},content:[textNode(split.date,bold)]}
        blocks.splice(index,1,...(design.studentDateSameRow===false?[student,date]:[{type:'columns',attrs:{count:2,titleRow:true,letterWidth:true},content:[student,date]}]))
      }
    }
    data.preface=blocks
    data.titleDesign=structuredClone(design)
    updateAssessment();paginator.settings();return
  }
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
  const title=titleBlocks(design).map(({block})=>block)
  const legacyExtra=design.legacyBlocks?.filter(node=>
    !instructions.some(item=>JSON.stringify(item.content)===JSON.stringify(node.content)) &&
    !title.some(item=>JSON.stringify(item.content)===JSON.stringify(node.content)))
  if (design.legacyBlocks && !design.legacyPreface && legacyExtra?.length) {
    const recognized=data.titleFields?.assessmentTitle
    const text=node=>editor.schema.nodeFromJSON(node).textContent.trim()
    const preserve=legacyExtra.filter(node=>{
      const value=text(node)
      return value!==recognized && !/^(Name|Date|Student|Teacher|Class|Time allowed|Total marks):/i.test(value) &&
        !node.content?.some(part=>part.type==='totalMarks')
    })
    // They are not part of the design, so nothing drawn from it later may take their place.
    for (const node of preserve) if (node.attrs?.qePart) {node.attrs={...node.attrs};delete node.attrs.qePart}
    data.preface=[...title,...preserve,...instructions]
  } else data.preface=[...title,...(design.legacyBlocks?[]:extraBlocks(data.preface)),...instructions]
  updateAssessment()
  paginator.settings()
}
// Shows the line as it will read before anything on the cover changes.
function linkTotal() {
  const found=coverTotal(active.assessment)
  if (!found?.link) return
  const {line,link}=found
  const body=element('div','dialog-fields')
  body.append(element('p','','From now on the number follows the questions. The rest of the title stays as it is.'))
  const lines=element('dl','cover-change')
  for (const [name,text] of [['Now',line],['Becomes',link.after]]) lines.append(element('dt','',name),element('dd','',text.trim()))
  body.append(lines)
  openDialog('Correct the printed total',body,()=>{
    active.assessment.preface=link.preface
    if (link.titleDesign) active.assessment.titleDesign=link.titleDesign
    updateAssessment()
    if (setupEditor==='title') openSetupEditor('title')
    notify('The printed total now follows the questions.')
  },'Correct it')
}
function coverNote() {
  const found=coverTotal(active.assessment)
  const note=element('p','cover-note mark-warning')
  note.hidden=!found
  if (!found) return note
  note.append(`The title says ${found.stated} marks, but the questions add up to ${found.total}. `)
  if (found.link) note.append(actionButton({label:'Correct the total…',variant:'secondary',onClick:linkTotal}))
  else note.append(`Check the line “${found.line.trim()}”.`)
  return note
}
const titlePlaces=[['Automatic','auto'],['Left','left'],['Centre','center'],['Right','right']]
function mountTitlePanel(panel) {
  let design=titleDesign()
  const match=testName.matchNote(()=>openSetupEditor('title'),()=>{
    const row=list.querySelector('[data-key="assessmentTitle"]'),tick=row.querySelector('[name=enabled]')
    if (!tick.checked) tick.click()
    row.querySelector('[name=value]').focus()
  })
  panel.addEventListener('input',()=>queueMicrotask(match.update))
  panel.addEventListener('change',()=>queueMicrotask(match.update))
  const layout=control(field('titleLayout','Title layout',design.layout,[['Title in the centre','Classic'],
    ['Title in the centre, one line for each','Stacked'],['Everything at the left','Compact']]))
  const templateButtons=element('div','modal-tools')
  templateButtons.append(actionButton({label:'Save this title…',variant:'secondary',onClick:saveHeading}))
  if (library.titleTemplates?.length) {
    const saved=control(field('savedDesign','Use a saved title','',[['Choose…',''],...library.titleTemplates.map(item=>[item.title,item.id])]))
    // Choosing one shows what it would replace before anything changes.
    saved.querySelector('select').onchange=event=>{
      const {value}=event.target
      event.target.value=''
      if (value) useHeading({chosen:value,done:()=>openSetupEditor('title')})
    }
    templateButtons.append(saved)
  }
  const list=element('div','title-field-list')
  const render=()=>{
    list.replaceChildren(...design.items.map((item,index)=>{
      const label=titleSpecs.find(entry=>entry[0]===item.key)?.[1]||item.key
      const row=element('div','title-field')
      row.dataset.key=item.key
      const tools=element('div','title-field-order')
      const enabled=control({key:'enabled',label,type:'checkbox',value:item.enabled})
      enabled.classList.add('title-field-name')
      enabled.querySelector('input').onchange=event=>{item.enabled=event.target.checked;design.legacyPreface=false;applyTitleDesign(design);setDisabled()}
      for (const [offset,icon,direction] of [[-1,ArrowUp,'up'],[1,ArrowDown,'down']]) {
        const button=element('button')
        button.append(interfaceIcon(icon,15))
        button.type='button'
        button.setAttribute('aria-label',`Move ${label} ${direction}`)
        button.title='Move '+direction
        button.disabled=index+offset<0||index+offset>=design.items.length
        button.onclick=()=>{
          ;[design.items[index],design.items[index+offset]]=[design.items[index+offset],design.items[index]]
          design.legacyPreface=false;applyTitleDesign(design);render()
        }
        tools.append(button)
      }
      const value=item.key==='calculator'?control(field('value','',item.value,[['Choose…',''],'Calculator permitted','Calculator not permitted'])):control(field('value','',item.value))
      value.classList.add('title-field-text')
      const input=value.querySelector('input,select')
      input.setAttribute('aria-label',label+' text')
      input.oninput=()=>{item.value=input.value;design.legacyPreface=false;applyTitleDesign(design)}
      const alignment=control(field('alignment','Where it prints',item.alignment,titlePlaces))
      alignment.querySelector('select').onchange=event=>{item.alignment=event.target.value;design.legacyPreface=false;applyTitleDesign(design)}
      const size=control({...num('fieldSize','Size (pt)',item.size,6,72),placeholder:'Automatic'})
      size.querySelector('input').oninput=event=>{
        if (event.target.validity.valid) {item.size=event.target.value;design.legacyPreface=false;applyTitleDesign(design)}
      }
      const bold=control({key:'bold',label:'Bold',type:'checkbox',value:item.bold})
      bold.querySelector('input').onchange=event=>{item.bold=event.target.checked;design.legacyPreface=false;applyTitleDesign(design)}
      const underline=control({key:'underline',label:'Underline',type:'checkbox',value:item.underline===true})
      underline.querySelector('input').onchange=event=>{item.underline=event.target.checked;design.legacyPreface=false;applyTitleDesign(design)}
      const formatting=element('div','title-field-format')
      // Where Name and Date go is chosen for the two together, below the list.
      if (!['student','date'].includes(item.key)) formatting.append(alignment)
      formatting.append(size,bold,underline)
      formatting.hidden=true
      const style=element('button','title-field-style','Style')
      style.type='button'
      style.setAttribute('aria-label','Style of '+label)
      bindDisclosure(style,formatting)
      row.append(enabled,value,style,tools)
      if (item.key==='marks') {
        const linked=control({key:'linked',label:'Add up the marks for me',type:'checkbox',value:item.linked})
        linked.querySelector('input').onchange=event=>{item.linked=event.target.checked;design.legacyPreface=false;applyTitleDesign(design);setDisabled()}
        const total=element('div','title-field-total')
        total.append(linked,pattern)
        row.append(total)
      }
      row.append(formatting)
      function setDisabled() {
        row.classList.toggle('off',!item.enabled)
        row.querySelectorAll('input:not([name=enabled]),select').forEach(control=>{control.disabled=!item.enabled})
        if (item.key==='marks') {
          if (item.linked) input.disabled=true
          input.placeholder=item.linked?'Added up for you':''
        }
      }
      setDisabled()
      return row
    }))
  }
  layout.querySelector('select').onchange=event=>{design.layout=event.target.value;design.legacyPreface=false;applyTitleDesign(design)}
  const sameLine=control({key:'courseWithTitle',label:'Course code and title on the same line',type:'checkbox',value:design.courseWithTitle})
  sameLine.querySelector('input').onchange=event=>{design.courseWithTitle=event.target.checked;design.legacyPreface=false;applyTitleDesign(design)}
  const nameAndDate=key=>design.items.find(item=>item.key===key)?.alignment||'auto'
  const studentDate=fields([
    {key:'studentDateSameRow',label:'Name and Date on the same line',type:'checkbox',value:design.studentDateSameRow!==false},
    field('studentAlignment','Where Name prints',nameAndDate('student'),titlePlaces),
    field('dateAlignment','Where Date prints',nameAndDate('date'),titlePlaces),
  ],true)
  const applyStudentDate=()=>{
    design.studentDateSameRow=studentDate.querySelector('[name=studentDateSameRow]').checked
    design.items.find(item=>item.key==='student').alignment=studentDate.querySelector('[name=studentAlignment]').value
    design.items.find(item=>item.key==='date').alignment=studentDate.querySelector('[name=dateAlignment]').value
    applyTitleDesign(design)
  }
  studentDate.addEventListener('input',applyStudentDate)
  studentDate.addEventListener('change',applyStudentDate)
  const pattern=control(field('totalPattern','How the total looks',design.totalPattern||'Total marks: {total}',[
    ['Total marks: 20','Total marks: {total}'],['/20 marks','/{total} marks'],['20 marks','{total} marks'],
  ]))
  if (design.totalPattern) showOption(pattern.querySelector('select'),design.totalPattern,design.totalPattern.replace('{total}','20').trim())
  pattern.querySelector('select').onchange=event=>{design.totalPattern=event.target.value;design.legacyPreface=false;applyTitleDesign(design)}
  const looks=element('fieldset','settings-group title-looks')
  looks.append(element('legend','','How it looks'),layout,sameLine,studentDate)
  panel.append(coverNote(),match,list,looks,templateButtons)
  render()
}
function sectionDialog(section) {
  const settings=fields([{...field('name','Section name',section?.title||''),placeholder:'Part B: Problem solving'},
    {key:'restart',label:'Start the question numbers again at 1',type:'checkbox',value:section?.restartNumbering}])
  const sections=active.assessment.sections
  if (section && sections.length>1) {
    const remove=element('button','secondary','Remove section…')
    remove.type='button'
    remove.onclick=()=>{
      const fallback=sections[sections.indexOf(section)-1]||sections[1]
      closeDialog()
      openDialog('Remove section',element('p','',`Questions in “${section.title||mainSection}” will move to “${fallback.title||mainSection}”.`),()=>{
        if (sections.indexOf(fallback)<sections.indexOf(section)) fallback.questions.push(...section.questions)
        else fallback.questions.unshift(...section.questions)
        sections.splice(sections.indexOf(section),1)
        updateAssessment()
      },'Keep questions and remove section')
    }
    settings.append(remove)
  }
  openDialog(section?'Edit section':'Add section',settings,form=>{
    const title=form.get('name').trim().slice(0,100)
    if (section) {section.title=title;section.restartNumbering=form.has('restart')}
    else {
      const next=freshSection(title||'Section '+(sections.length+1))
      next.restartNumbering=form.has('restart')
      sections.push(next)
      pendingSectionId=next.id
    }
    updateAssessment()
  },section?'Save':'Add')
}
function addQuestion(level=1,group=false) {
  if (!finishEditing('add')) return false
  let current=currentEntry()
  if (current && level<=2) current=questionRoot(current,entries(active.assessment))
  const section=addingSection()
  if (level===1 && current?.section!==section) current=null
  let destination=section.questions
  if (level>1 && current) {
    if (current.level===level-1) destination=current.question.children
    else if (current.level===level) destination=current.items
    else return notify(level===3?'Select a part first':'Select a question first')
  } else if (level>1) return notify('Select a question first')
  // The first editable line is already a question in the assessment model.
  // Reuse it when the teacher starts writing through the outline.
  if (level===1&&!group&&current&&isPristineQuestion(current.question)) return selectQuestion(current.question.id,true)
  const question=freshQuestion()
  if (group) question.children.push(freshQuestion())
  const index=current && current.items===destination ? destination.indexOf(current.question)+1 : destination.length
  destination.splice(index,0,question)
  outlineFilter=''
  $('questionFilter').value=''
  // On the pages the first words of a question with parts are the ones of its first part.
  selectQuestion(group && writingOnPage() ? question.children[0].id : question.id,true)
  updateAssessment()
  return true
}
/** Adds a question at a place in a list. One that comes before the start of a page takes that start over. */
function addQuestionAt(items,index,{group=false,question=freshQuestion()}={}) {
  if (!finishEditing('add')) return
  const next=items[index]
  if (group) question.children.push(freshQuestion())
  if (next?.breakBefore && !index) {
    question.breakBefore=true
    next.breakBefore=false
  }
  items.splice(index,0,question)
  pendingSectionId=null
  selectQuestion(group ? question.children[0].id : question.id,true)
  updateAssessment()
}
/** Starts a section at a place between two questions. The ones after it belong to it, and its name is ready to be typed. */
function addSectionAt(section,index) {
  if (!finishEditing('add')) return
  const {sections}=active.assessment,next=freshSection('Section '+(sections.length+1))
  next.questions=section.questions.splice(index)
  if (!next.questions.length) next.questions.push(freshQuestion())
  sections.splice(sections.indexOf(section)+1,0,next)
  updateAssessment()
  nameOnPage(pageWriting.regions().find(({kind,id})=>kind==='section' && id===next.id))
}
/** Selects all the words in a line of the page, so that typing replaces them. */
function nameOnPage(region) {
  if (!region) return
  pageWriting.enter(region)
  preview.commands.setTextSelection({from:region.from,to:region.to})
}
function addTitleOnPage() {
  const design=titleDesign(),item=design.items.find(({key})=>key==='assessmentTitle')
  if (!item || design.legacyPreface) return openSetupEditor('title')
  if (!item.value?.trim()) item.value=active.title
  item.enabled=true
  applyTitleDesign(design)
  const heading=pageWriting.regions().find(region=>region.kind==='title' && preview.state.doc.resolve(region.from).parent.type.name==='heading')
  nameOnPage(heading)
}
function addInstructionsOnPage() {
  const {preface}=active.assessment
  if (!preface.some(block=>block.attrs?.qePart==='instructions')) {
    preface.push({type:'paragraph',attrs:{qePart:'instructions'}})
    updateAssessment()
  }
  pageWriting.enter(pageWriting.regions().find(({kind})=>kind==='words'))
}
function duplicateQuestion(entry) {
  if (!finishEditing('duplicate')) return
  const {question,items}=entry
  const duplicate=cloneQuestion(question)
  items.splice(items.indexOf(question)+1,0,duplicate)
  selectQuestion(duplicate.id,true)
  updateAssessment()
}
function applyQuestionDeletion(entry,fromKeyboard=false) {
  const {question,items}=entry
  const index=items.indexOf(question)
  if (index<0 || !finishEditing('delete')) return false
  const positions=entries(active.assessment)
  const flat=positions.findIndex(item=>item.question===question)
  const document=active,name=currentName(question.id)
  const previous=items[index-1]
  const following=items[index+1]
  const oldSelection=selectedId
  items.splice(index,1)
  pendingSectionId=null
  const selectionWasDeleted=!currentEntry()
  if (selectionWasDeleted) {
    const next=fromKeyboard
      ? (positions[flat-1]||positions[flat+1])?.question
      : following||previous||entries(active.assessment)[0]?.question
    if (next) {
      selectQuestion(next.id,fromKeyboard)
      if (fromKeyboard) editor.chain().focus(positions[flat-1]?'end':'start').run()
    } else selectedId=null
  }
  const fallback=selectedId
  updateAssessment()
  // Nothing is left to write in, so offer the way back in. A closing dialog moves the focus first.
  if (!selectedId) requestAnimationFrame(focusWriting)
  const parts=question.children.length
  notify(name+' deleted'+(parts?`, with its ${parts===1?'part':parts+' parts'}`:'')+'.',{label:'Undo',describe:'Undo question deletion',run:()=>{
    $('questionActions').focus({preventScroll:true})
    // Undo from the keyboard may have brought it back already.
    if (document!==active || indexQuestions(active.assessment).byId.has(question.id)) return
    const parent=entry.parent
    const stillAttached=parent
      ? entries(active.assessment).some(item=>item.question===parent)
      : active.assessment.sections.includes(entry.section)
    if (!stillAttached) return
    const nextIndex=items.indexOf(following)
    const previousIndex=items.indexOf(previous)
    const restoredIndex=nextIndex>=0?nextIndex:previousIndex>=0?previousIndex+1:Math.min(index,items.length)
    items.splice(restoredIndex,0,question)
    if (selectionWasDeleted && selectedId===fallback) selectQuestion(oldSelection,fromKeyboard||!fallback)
    updateAssessment()
    notify('Question restored.')
  }})
  return true
}
/** @returns {[string,()=>void,boolean?][]} */
function questionActionsFor(entry) {
  const {question,items,section,parent,level}=entry
  const index=items.indexOf(question)
  const place={id:question.id,sectionId:section.id,parentId:parent?.id??null}
  const saveToBank=()=>{
    let staged=false
    titleDialog('Save to question bank',questionText(question),async title=>{
      if (!staged) {
        library.questionBank ||= []
        library.questionBank.push({id:crypto.randomUUID(),title,question:cloneQuestion(question),...blockedPictures(question)})
        staged=true
        refreshStats()
      }
      if (!await saveLibraryChange()) return false
      notify('Saved. You can find it under Question bank.')
      return true
    })
  }
  return [
    ...(writingOnPage() ? [
      ...(question.children.length && !pageWriting.promptOf(question.id) ? [/** @type {[string,()=>void]} */(['Write directions above the parts',()=>{selectQuestion(question.id);ensurePlace()}])] : []),
      /** @type {[string,()=>void]} */(['Open in the Question Editor',()=>{selectQuestion(question.id);setView('question')}]),
    ] : /** @type {[string,()=>void][]} */([
      ['Edit question',()=>selectQuestion(question.id,true)],
      ['Show on page',()=>{selectQuestion(question.id);locateQuestion()}],
    ])),
    ['Make a copy',()=>duplicateQuestion(entry)],
    [level===2?'Divide this part into smaller parts':'Add part',()=>{selectQuestion(question.id);addQuestion(level+1)},level>=3],
    ['Move up',()=>moveQuestion({...place,anchorId:items[index-1].id}),index===0],
    ['Move down',()=>moveQuestion({...place,anchorId:items[index+1].id,side:'after'}),index===items.length-1],
    ['Move…',()=>moveDialog(entry)],
    [question.breakBefore?'Do not start on a new page':'Start on a new page',()=>{question.breakBefore=!question.breakBefore;updateAssessment()}],
    ['Save to question bank…',saveToBank],
    [level===1?'Delete question':'Delete part',()=>{applyQuestionDeletion(entry)}],
  ]
}
function showQuestionContext(entry,x,y,role='outline-select') {
  openContextMenu(questionActionsFor(entry),x,y,
    $('outlineItems').querySelector(`[data-question="${CSS.escape(entry.question.id)}"] .${role}`))
}
function questionMenu() {
  const root=currentRoot()
  if (root) openItemMenu(root,$('questionActions'))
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
  const intro=element('p','layout-intro','Choose how parts sit on the page. Changes are saved as you go.')
  const presetSection=element('section','layout-section layout-choice-section')
  presetSection.append(element('h3','','Choose a layout'),presets)
  const status=element('p','sr-only')
  status.setAttribute('role','status')
  content.append(intro,presetSection,detailed,status)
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
      num('columnGap','Space between columns (pt)',layout.columnGap*.75,0,48,'any'),
      num('rowGap','Space between rows (pt)',layout.rowGap*.75,0,72,'any'),
      field('alignment','Height of parts',layout.alignment,[['As tall as each part needs','independent'],['The same across a row','equal']]),
      {key:'separators',label:'Lines between columns',type:'checkbox',value:layout.separators},
      num('dividerWeight','Line thickness (pt)',layout.dividerWeight*.75,.1875,6,'any'),
      {key:'dividerColor',label:'Line colour',type:'color',value:layout.dividerColor},
      {key:'borders',label:'Box around each part',type:'checkbox',value:layout.borders},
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
      // Sizes are shown in points and saved in pixels.
      const number=Number(input.value)/(key==='columns'?1:.75)
      commit({...layout,[key]:input.type==='checkbox'?input.checked:input.type==='number'?number:input.value})
    }
    const settings=element('section','layout-section layout-settings-section')
    settings.append(element('h3','','Spacing & appearance'),general)
    detailed.append(settings)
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
            const start=event.clientX
            const gap=parseFloat(getComputedStyle(strip).columnGap)
            const trackWidth=strip.clientWidth-gap*(layout.columns-1)
            const scale=layout.weights.reduce((a,b)=>a+b,0)/trackWidth
            // Only the picture of the columns follows the pointer. The test changes once, on letting go.
            let latest=layout.weights
            const show=weights=>{
              latest=weights
              for (const line of [strip,...detailed.querySelectorAll('.layout-live-row')]) line.style.gridTemplateColumns=template(weights)
            }
            const listening=new AbortController()
            const finish=keep=>{
              if (listening.signal.aborted) return
              listening.abort()
              if (keep && latest!==layout.weights) commit({...layout,weights:latest})
              else show(layout.weights)
              detailed.querySelectorAll('.layout-width-handle')[index]?.focus()
            }
            const on=(target,type,run,capture=false)=>target.addEventListener(type,run,{signal:listening.signal,capture})
            on(handle,'pointermove',pointer=>show(adjust((pointer.clientX-start)*scale)))
            on(handle,'pointerup',()=>finish(true))
            on(handle,'pointercancel',()=>finish(false))
            on(handle,'lostpointercapture',()=>finish(false))
            // Escape gives up the drag, not the whole dialog.
            on(document,'keydown',key=>{
              if (key.key!=='Escape') return
              key.preventDefault()
              key.stopPropagation()
              finish(false)
            },true)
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
      const sizing=element('section','layout-section layout-sizing-section')
      sizing.append(element('h3','','Width of the columns'),element('p','field-hint','Drag the line between two columns, or type a number for each. Equal numbers make equal columns.'),strip,widths)
      detailed.append(sizing)
    }
    const grid=element('div','layout-live-grid')
    const labels=entries(active.assessment)
    function move(id,anchorId,after=false,control='') {
      const plan=moveInAssessment(active.assessment,{id,parentId:parent.id,anchorId,side:after?'after':'before'})
      if (!('changed' in plan) || !plan.changed) return
      updateAssessment()
      render()
      status.textContent=`Moved to ${currentName(id)}.`
      if (!control) return
      const buttons=[...detailed.querySelectorAll(`[data-child="${CSS.escape(id)}"] .layout-order button`)]
      ;(buttons.find(button=>button.dataset.direction===control && !button.disabled)||buttons.find(button=>!button.disabled))?.focus()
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
        presentQuestion(summary,question,editor.schema)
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
        /** @type {[number,string,string][]} */
        const directions=[[-1,'←','earlier'],[1,'→','later']]
        for (const [delta,icon,desc] of directions) {
          const button=layoutButton(icon,()=>move(question.id,parent.children[index+delta].id,delta>0,desc))
          button.dataset.direction=desc
          button.setAttribute('aria-label',`Move ${label} ${desc}`)
          button.disabled=index+delta<0||index+delta>=parent.children.length
          order.append(button)
        }
        item.append(order)
        if (layout.preset==='custom') {
          const config=cleanSubquestionCell(question.subquestionCell)
          const controls=fields([
            field('span','Width in columns',String(config.span),[...Array.from({length:layout.columns},(_,i)=>[String(i+1),String(i+1)]),['Full width','full']]),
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
    const arrangement=element('section','layout-section layout-arrangement-section')
    arrangement.append(element('h3','','Order of the parts'),element('p','field-hint','Drag parts to reorder, or use the arrow buttons.'),grid)
    detailed.append(arrangement)
    if (parent.subquestionLayout||parent.columns>1) {
      const reset=layoutButton('Use the usual layout of this test',()=>commit(null))
      reset.classList.add('layout-reset')
      detailed.append(reset)
    }
  }
  openDialog('Arrange parts',content,()=>{},'Done')
  render()
}
const drawSpace=(work,height)=>work==='Coordinate plane'?drawGraphic({...graphicDefaults,height}):drawWork(work,height)
// Shows the answer space under the prompt at the height it prints.
function showAnswerSpace(host,question) {
  const work=question?.work??'None'
  host.hidden=work==='None'
  const height=host.hidden?0:printedHeight(question)
  if (host.dataset.work===work && host.dataset.height===String(height)) return
  host.dataset.work=work
  host.dataset.height=String(height)
  host.style.width=work==='Coordinate plane'?graphicDefaults.width+'px':''
  // A plane too wide for the box shrinks in proportion, as it does on the page.
  host.style.height=work==='Coordinate plane'?'':height+'px'
  host.replaceChildren(...(host.hidden?[]:[drawSpace(work,height)]))
}
// Changes the words of a question from outside its editor, which keeps its cursor.
function setPrompt(question,content) {
  question.content=content
  const writing=questionEditors.get(question)?.editor
  if (!writing) return
  const cursor=writing.state.selection.toJSON()
  writing.commands.setContent(content,{emitUpdate:false})
  restoreCursor(writing,cursor)
}
function giveSpace(question,space) {
  const {content,...own}=withSpace(question,space)
  Object.assign(question,own)
  if (content) setPrompt(question,content)
}
function changeSpace(question,space,group=null) {
  giveSpace(question,space)
  updateAssessment(group)
}
// The menu of an answer space, for the writing panel and the printed page.
const spaceMenuFor=(entry,fill)=>spaceMenu(entry,{
  fill,
  change(question,work) {
    const now=spaceOf(question)
    if (work===now.work) return
    selectOnPage(question.id)
    changeSpace(question,{work,height:startingHeight(now,work)})
  },
  share(from,parts) {
    const {work,height}=spaceOf(from)
    selectOnPage(from.id)
    for (const part of parts) giveSpace(part,{work,height:height||startingHeight({work,height},work)})
    updateAssessment()
  },
})
// While a space is dragged on the page, the writing panel shows the same size. The test changes when it is let go.
let draftSpace=null
function showDraftSpace(draft) {
  for (const id of new Set([draftSpace,draft?.questionId])) {
    const at=id && placeOf(id)
    if (!at) continue
    const {questionId,...change}=draft||{}
    const shown=questionId===id ? {...at.question,...change} : at.question
    showAnswerSpace(at.view.answer,shown)
    at.view.space.show(spaceOf(shown))
  }
  draftSpace=draft?.questionId||null
}
// Room that can be given up without a question losing what students need to answer it.
const least=48
const smaller=({work,height},scale)=>{
  const step=work==='Lined'?24:work==='Graph paper'?16:6
  return Math.max(Math.min(height,least),Math.min(height,Math.floor(height*scale/step)*step))
}
const roomIn=root=>{
  const found=[]
  const visit=question=>{
    const space=spaceOf(question)
    if (['Blank','Lined','Graph paper','Coordinate plane'].includes(space.work)) found.push({question,space})
    question.children.forEach(visit)
  }
  visit(root)
  return found
}
const mostGiven=.6
/** How far a main question is from fitting, when smaller answer spaces would be enough. */
function fitOffer(id) {
  const found=paginator?.getSnapshot().shorts.find(item=>item.questionId===id)
  const entry=found && entryOnPage(id)
  if (!entry) return null
  const spare=roomIn(entry.question).reduce((sum,{space})=>sum+space.height-smaller(space,mostGiven),0)
  return spare>=found.short ? found : null
}
/** Makes the answer spaces of a question smaller, all by the same share and no more than needed, until it fits. */
function makeItFit(id) {
  if (!finishEditing('fit')) return
  const offer=fitOffer(id),root=entryOnPage(id)?.question
  if (!offer) return
  const spaces=roomIn(root)
  const at=scale=>spaces.map(({question,space})=>({question,space:{work:space.work,height:smaller(space,scale)}}))
  const fits=scale=>{
    showInPreview(composeAssessment(active.assessment,at(scale).map(({question,space})=>({questionId:question.id,...withSpace(question,space)}))))
    paginator.layout()
    const pages=paginator.getSnapshot().pages.filter(page=>page.questions.includes(id))
    return pages.length===1 && (offer.tall || pages[0].page===offer.page)
  }
  let low=mostGiven*100,high=100
  const possible=fits(mostGiven)
  while (possible && high-low>1) {
    const middle=(low+high)>>1
    if (fits(middle/100)) low=middle
    else high=middle
  }
  if (!possible) {
    renderPreview()
    notify('Smaller answer spaces are not enough here. Shorten the question, or let it start on the next page.')
    return
  }
  for (const {question,space} of at(low/100)) giveSpace(question,space)
  updateAssessment()
  paginator.layout()
  notify(`It fits now. ${spaces.length===1?'Its answer space is':'Its answer spaces are'} a little smaller.`,{label:'Undo',run:()=>changeHistory('undo')})
}
function renderPageFit() {
  const host=$('pageFitNote'),root=currentRoot(),offer=root && fitOffer(root.question.id)
  const amount=offer && Math.max(.01,Math.ceil(offer.short/.96)/100)
  const text=!offer ? '' : offer.tall ? `This question is ${amount} in too tall for one page. ` : `This question needs ${amount} in more to fit on page ${offer.page}. `
  if (host.dataset.shown===text+(root?.question.id||'')) return
  host.dataset.shown=text+(root?.question.id||'')
  host.hidden=!text
  host.replaceChildren()
  if (text) host.append(text,actionButton({label:'Make it fit',variant:'secondary',onClick:()=>makeItFit(root.question.id)}))
}
/** Says where the marks of a question come from, and offers the ways out when its parts say something else.
 * @param {any} host @param {any} entry @param {boolean} [onlyProblems] */
function explainMarksIn(host,{question,level},onlyProblems=false) {
  const {text,warning,differs,conflict}=explainMarks(question,marksHidden(active.assessment,question,level))
  host.hidden=!text || onlyProblems && !warning
  host.textContent=host.hidden?'':text
  host.classList.toggle('mark-warning',warning)
  /** @type {[string,()=>void][]} */
  const choices=conflict ? [['Turn off No marks',()=>{question.unmarked=false;updateAssessment()}]] : differs && warning ? [
    ['Use '+marksText(questionMarks(question).calculated),()=>setQuestionMarks(question,null)],
    ['Edit parts',()=>{if (selectQuestion(question.children[0].id,true)) focusQuestionProperty('marks')}],
    ['Keep '+marksText(questionMarks(question).total),()=>{
      question.acceptedMarks=markSignature(question)
      updateAssessment()
    }],
  ] : []
  for (const [label,onClick] of choices) host.append(' ',actionButton({label,variant:'secondary',onClick}))
}
function renderHeaderMarks(root) {
  $('questionMarksField').hidden=!root
  if (!root) {
    $('propertyTotal').hidden=true
    headerMarks.dispose()
    return
  }
  headerMarks.sync(root.question)
  explainMarksIn($('propertyTotal'),root)
}
/** Goes to one control of the selected question, wherever that is: its marks, its answer space or its settings. */
function focusQuestionProperty(key) {
  if (writingOnPage()) {
    if (!currentEntry()) return
    if (key==='marks') return pageContext.focusMarks()
    if (['work','height'].includes(key)) return pageContext.focusSpace()
    selectWhole(selectedId)
    layout.showInspector('selection')
    questionSettings.open(selectedId,key)
    return
  }
  const row=indexQuestions(active.assessment).byId.get(selectedId),view=row && questionEditors.get(row.question)
  if (!view) return
  if (key==='marks') {
    if (row.parent) return editPartMarks(row.question,row.label)
    $('questionMarks').focus()
    $('questionMarks').select()
  } else if (['work','height'].includes(key)) view.space.focus()
  else questionSettings.open(row.id,key)
}
function setPartLayout(parent,preset) {
  const layout=preset==='custom' ? customLayout(parent,2) : {...planSubquestions(parent,active.assessment.subquestionDefaults),preset}
  parent.subquestionLayout=cleanSubquestionLayout(layout)
  parent.columns=1
  updateAssessment()
}
const questionSettings=createQuestionSettings({
  getRow:id=>indexQuestions(active.assessment).byId.get(id),
  getOpener(id) {
    const at=placeOf(id)
    return at && (at.view.partTools.hidden ? $('questionSettingsToggle') : at.view.settings)
  },
  getAssessment:()=>active.assessment,getPages:()=>paginator.getSnapshot().pages,update:()=>updateAssessment(),
  arrange:subquestionLayoutDialog,setLayout:setPartLayout,
  isDocked:writingOnPage,leave:()=>editor.view.focus(),
  setSpan({question,parent},span) {
    customLayout(parent,typeof span==='number'?span:1)
    question.subquestionCell={...cleanSubquestionCell(question.subquestionCell),span}
    updateAssessment()
  },
})
$('questionSettingsToggle').onclick=()=>{
  const root=currentRoot()
  if (root && finishEditing('settings')) questionSettings.toggle(root.id)
}
/** @param {{heading:string,label:string,key:string,applyLabel:string,describe:(item:any)=>string,detail?:(item:any)=>Element,
 *   empty:[string,string?,(()=>void)?],chosen?:string,warning?:string,apply:(item:any)=>void}} options */
function reuseDialog({heading,label,key,applyLabel,describe,detail,empty,chosen,warning,apply}) {
  const items=()=>library[key]||[]
  if (!items().length) {
    const [reason,action,run]=empty
    const body=element('div','dialog-fields')
    body.append(element('p','',reason))
    if (action) body.append(actionButton({label:action,variant:'secondary',onClick:()=>{closeDialog();run()}}))
    return openDialog(heading,body,()=>{},'Done')
  }
  const body=element('div','dialog-fields')
  const search=element('input')
  search.type='search'
  search.placeholder='Search by name'
  search.setAttribute('aria-label','Search '+label.toLowerCase())
  const picker=control(field('item',label,items()[0].id,[]))
  const select=picker.querySelector('select')
  const preview=element('div','reuse-preview')
  const clear=actionButton({label:'Clear search',variant:'secondary',onClick:()=>{search.value='';refresh();search.focus()}})
  const tools=element('div','modal-tools')
  const rename=element('button','secondary','Rename…')
  const remove=element('button','secondary','Remove…')
  rename.type=remove.type='button'
  tools.append(rename,remove)
  const selected=()=>items().find(item=>item.id===select.value)
  const refresh=()=>{
    const current=select.value
    const matches=items().filter(item=>item.title.toLowerCase().includes(search.value.trim().toLowerCase()))
    select.replaceChildren(...matches.map(item=>option(item.title,item.id)))
    if (matches.some(item=>item.id===current)) select.value=current
    select.onchange()
  }
  select.onchange=()=>{
    const value=selected()
    preview.replaceChildren(value ? detail?.(value)||element('p','',describe(value)) : element('p','',`Nothing saved matches “${search.value.trim()}”.`))
    picker.hidden=!value
    clear.hidden=Boolean(value)
    remove.disabled=rename.disabled=!value
    if (body.isConnected) $('modalApply').disabled=!value
  }
  const status=element('p','field-hint')
  status.setAttribute('role','status')
  const resolve=id=>{
    if (!syncOtherTabs(false)) return null
    return items().find(item=>item.id===id)
  }
  const changed=()=>{
    if (!body.isConnected) {
      closeDialog()
      reuseDialog({heading,label,key,applyLabel,describe,detail,empty,chosen,warning,apply})
      const note=element('p','field-hint','The saved items changed in another tab.')
      note.setAttribute('role','status')
      $('modalBody').append(note)
    } else {
      refresh()
      status.textContent='The saved items changed in another tab. Choose another item.'
      search.focus()
    }
    return false
  }
  search.oninput=refresh
  rename.onclick=()=>{
    const item=resolve(select.value)
    if (!item) return changed()
    closeDialog()
    let staged=false
    titleDialog('Rename '+label.toLowerCase(),item.title,title=>{
      if (!staged) {
        const live=resolve(item.id)
        if (!live) return changed()
        live.title=title
        staged=true
      }
      return saveLibraryChange()
    })
  }
  remove.onclick=()=>{
    const item=resolve(select.value)
    if (!item) return changed()
    closeDialog()
    let staged=false
    openDialog('Remove '+label.toLowerCase(),element('p','',`Remove “${item.title}” from what you saved? Tests that already use it stay as they are.`),()=>{
      if (!staged) {
        if (!resolve(item.id)) return changed()
        library[key]=library[key].filter(value=>value.id!==item.id)
        staged=true
        refreshStats()
      }
      return saveLibraryChange()
    },'Delete')
  }
  body.append(status,search,picker,preview,clear,tools)
  if (warning) body.append(element('p','',warning))
  refresh()
  if (chosen) {select.value=chosen;select.onchange()}
  openDialog(heading,body,()=>{
    const item=resolve(select.value)
    if (!item) return changed()
    return apply(item)
  },applyLabel)
}
function questionBankDialog() {
  reuseDialog({
    heading:'Question bank',label:'Saved question',key:'questionBank',applyLabel:'Insert question',
    empty:['No saved questions yet. To keep one, choose ··· beside a question, then Save to question bank.'],
    describe:item=>questionText(item.question)+' · '+marksText(questionMarks(item.question).total),
    apply:item=>{
      const section=addingSection()
      const clone=cloneQuestion(item.question)
      if (item.picturesBlocked) active.picturesBlocked=true
      const root=questionRoot(currentEntry(),entries(active.assessment))
      section.questions.splice(root?.section===section?section.questions.indexOf(root.question)+1:section.questions.length,0,clone)
      selectQuestion(clone.id,true)
      updateAssessment()
    },
  })
}
function markSummary() {
  const summary=totals(active.assessment)
  const contents=element('div','dialog-fields')
  const pairs=[['Whole test',summary.total],...active.assessment.sections.map(section=>[section.title||mainSection,summary.sections.get(section.id).total]),
    ...Object.entries(summary.categories),['No category',Math.max(0,summary.total-Object.values(summary.categories).reduce((a,b)=>a+b,0))]]
  for (const [label,value] of pairs) contents.append(element('div','',`${label} · ${formatMarks(value)} marks`))
  const covered=coveredParts(active.assessment)
  for (const {question,label} of entries(active.assessment)) {
    const issue=markIssue(question,covered.has(question))
    if (issue) contents.append(element('p','mark-warning',`${label} ${issue}`))
  }
  return contents
}
// The largest zoom that shows the whole width of the page, or all of it. Without a panel to fit there is no limit.
function zoomThatFits(entirePage=false) {
  const paper=(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pw')) || 816)*pagesAcross()+(pagesAcross()-1)*24
  const workspace=document.querySelector('.workspace')
  if (!workspace.clientWidth) return Infinity
  let scale=(workspace.clientWidth-26)/paper
  if (entirePage) {
    const height=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ph'))||1056
    scale=Math.min(scale,(workspace.clientHeight-32)/height)
  }
  return scale*100
}
function fitPreview(entirePage=false) {
  const fit=zoomThatFits(entirePage)
  if (Number.isFinite(fit)) setZoom(fit,false)
}
function fitPickedZoom() {
  const fit=zoomThatFits()
  if (pickedZoom.zoom<=fit) pickedZoom.wider=false
  const wanted=pickedZoom.wider?pickedZoom.zoom:Math.min(pickedZoom.zoom,fit)
  if (wanted!==zoom) setZoom(wanted,false)
}
function multipleChoice() {
  const content=element('div','dialog-fields')
  const rows=element('div','choice-rows')
  function relabel() {
    Array.from(rows.children).forEach((row,index)=>{
      const letter=String.fromCharCode(65+index)
      row.querySelector('label span').textContent='Choice '+letter
      row.querySelector('button').setAttribute('aria-label','Remove choice '+letter)
    })
  }
  function addChoice(value='') {
    if (rows.children.length>=26) return
    const row=element('div','choice-row')
    const label=element('label')
    const input=element('input')
    input.name='option'
    input.value=value
    label.append(element('span'),input)
    const remove=element('button','','Remove')
    remove.type='button'
    remove.onclick=()=>{if (rows.children.length>2) {row.remove();relabel()}}
    row.append(label,remove)
    rows.append(row)
    relabel()
    return input
  }
  addChoice()
  addChoice()
  const add=element('button','secondary','Add choice')
  add.type='button'
  add.onclick=()=>addChoice()?.focus()
  const paste=element('details')
  const lines=control({key:'options',label:'Choices, one on each line',type:'textarea'})
  paste.append(element('summary','','Paste choices'),lines)
  // With both typed and pasted choices there is no safe guess, so the teacher picks one.
  const source=element('fieldset','choice-source')
  source.hidden=true
  source.append(element('legend','','Both have choices. Which should be used?'),...[['rows','The choices typed above'],['lines','The pasted choices']]
    .map(([value,label])=>{
      const choice=element('label'),input=element('input')
      input.type='radio'
      input.name='source'
      input.value=value
      choice.append(input,element('span','',label))
      return choice
    }))
  const result=element('ol','choice-result')
  result.setAttribute('aria-label','Choices to insert')
  const clean=values=>values.map(line=>line.trim()).filter(Boolean)
  function read() {
    const typed=clean([...rows.querySelectorAll('input')].map(input=>input.value))
    const pasted=clean(lines.querySelector('textarea').value.split('\n'))
    const both=typed.length>0&&pasted.length>0
    const chosen=source.querySelector('input:checked')?.value
    return {both,chosen,options:both?chosen==='rows'?typed:chosen==='lines'?pasted:[]:pasted.length?pasted:typed,pasted:pasted.length>0}
  }
  function showResult() {
    const {both,options}=read()
    source.hidden=!both
    result.replaceChildren(...options.map(text=>element('li','',text)))
    result.hidden=!options.length
  }
  content.addEventListener('input',showResult)
  content.addEventListener('change',showResult)
  content.addEventListener('click',()=>queueMicrotask(showResult))
  content.append(rows,add,paste,source,result)
  showResult()
  openDialog('Add multiple-choice options',content,()=>{
    const {both,chosen,options,pasted}=read()
    if (both&&!chosen) throw fieldError('Choose which choices to use.',source.querySelector('input'))
    if (options.length<2) throw fieldError('Enter at least two choices.',(both?chosen==='lines':pasted)?'options':
      [...rows.querySelectorAll('input')].find(input=>!input.value.trim()))
    insert({type:'orderedList',attrs:{type:'A'},content:options.map(text=>({
      type:'listItem',content:[titleParagraph(text)],
    }))})
  },'Add choices')
}
const rowHeights=[['Fits the words',''],['0.4 inches','38'],['0.6 inches','58'],['1 inch','96'],['1.5 inches','144']]
// Sets the width of the table the cursor is in, or the height of all its rows.
/** @param {any} tr @param {{fullWidth?:boolean,height?:number|null}} size */
function sizeTable(tr,{fullWidth,height}) {
  const {$from}=tr.selection
  let depth=$from.depth
  while (depth && $from.node(depth).type.name!=='table') depth--
  if (!depth) return false
  const table=$from.node(depth),at=$from.before(depth)
  if (fullWidth!==undefined) tr.setNodeMarkup(at,null,{...table.attrs,fullWidth})
  if (height!==undefined) table.forEach((row,offset)=>{tr.setNodeMarkup(at+1+offset,null,{...row.attrs,height})})
  return true
}
// Where students fill in a word or a number, in the middle of a sentence or after it.
function insertAnswerBlank() {
  restoreSelection()
  const {$from,empty}=editor.state.selection
  const before=empty && $from.parent.isTextblock ? $from.parent.textBetween(0,$from.parentOffset,'','x') : ''
  return focusedChain().insertContent([...(before && !/\s$/.test(before)?[{type:'text',text:' '}]:[]),{type:'answerBlank'}]).run()
}
function tableDialog() {
  const body=element('div','dialog-fields')
  const settings=fields([num('rows','Rows',3,1,30),num('columns','Columns',3,1,12),field('rowHeight','Height of each row','',rowHeights),
    {key:'header',label:'Bold top row for headings',type:'checkbox',value:true},
    {key:'fullWidth',label:'As wide as the page',type:'checkbox',value:true}],true)
  const sample=element('div','table-choice-preview')
  sample.setAttribute('aria-hidden','true')
  function render() {
    const rows=Math.min(8,Math.max(1,Number(settings.querySelector('[name=rows]').value)))
    const columns=Math.min(12,Math.max(1,Number(settings.querySelector('[name=columns]').value)))
    sample.style.gridTemplateColumns=`repeat(${columns},1fr)`
    sample.replaceChildren(...Array.from({length:rows*columns},(_,index)=>
      element('span',index<columns&&settings.querySelector('[name=header]').checked?'table-choice-header':'')))
  }
  settings.addEventListener('input',render)
  body.append(settings,sample)
  render()
  openDialog('Add a table',body,form=>{
    focusedChain().insertTable({rows:Number(form.get('rows')),cols:Number(form.get('columns')),withHeaderRow:form.has('header')})
      .command(({tr})=>sizeTable(tr,{fullWidth:form.has('fullWidth'),height:Number(form.get('rowHeight'))||null})).run()
  },'Add table')
}
const tableActions={
  'Add row above':'addRowBefore','Add row below':'addRowAfter','Delete row':'deleteRow',
  'Add column left':'addColumnBefore','Add column right':'addColumnAfter','Delete column':'deleteColumn',
  'Bold top row on or off':'toggleHeaderRow','Merge selected cells':'mergeCells','Split cell':'splitCell','Delete table':'deleteTable',
}
function changeHistory(direction) {
  // During a drag there is nothing newer to undo than the drag itself.
  if (pageOverlay.dragging) {pageOverlay.cancel();return}
  if (!review.active && finishEditing('history')) history.step(active,direction)
}
const actions={
  undo:()=>changeHistory('undo'),redo:()=>changeHistory('redo'),
  new:()=>{
    if (!finishEditing('switch')) return true
    if (transientDrafts.has(active) && !samples.has(active)) focusWriting()
    else addDocument(newDraft()).then(opened=>{if (opened) focusWriting()})
    return true
  },
  open:()=>chooseDocument(),
  openTemplate:()=>chooseDocument(true),
  duplicate:()=>{
    const source=active
    let copy
    return titleDialog('Make a copy',source.title+' copy',title=>{
      if (active!==source) return false
      return addDocument(copy ??= copyDocument(source,title))
    },'Create copy')
  },
  rename:()=>{
    const target=active
    let staged=false
    return titleDialog('Rename test',target.title,async title=>{
      if (active!==target) return false
      if (!staged) {
        const saved=libraryRecovery(library).base.tests.has(target.id)
        if (!syncOtherTabs(false)) return false
        if (saved && !savedDocument(library,target.id)) {
          closeDialog()
          notify('This test was removed from My tests in another tab.')
          return false
        }
        testName.rename(title)
        staged=true
      }
      if (!await persist() || active!==target) return false
      testName.offerPrinted()
      return true
    })
  },
  export:downloadEditable,
  exportWord:downloadWord,
  import:()=>chooseFile('import'),
  print:()=>{
    if (!finishEditing('review')) return false
    knowSteps()
    if (writingOnPage()) tidyPage(true)
    return review.active ? review.print($('reviewPrint')) : review.open()
  },
  deleted:recentlyDeleted,
  delete:()=>{
    const removed=active
    let staged=false
    openDialog('Delete test',element('p','',`Move “${removed.title}” to Recently deleted?`),async()=>{
      if (active!==removed || !finishEditing('switch')) return false
      if (!staged) {
        if (!await canSwitchTest() || active!==removed) return false
        if (transientDrafts.has(removed)) return showDocument(newDraft())
        if (!syncOtherTabs(false)) return false
        if (!savedDocument(library,removed.id)) {
          closeDialog()
          notify('This test was already removed from My tests.')
          return false
        }
        library.documents=library.documents.filter(item=>item!==removed)
        library.deleted=[...(library.deleted||[]),removed]
        staged=true
      }
      if (!await saveLibraryChange() || active!==removed) return false
      return showDocument(library.documents.find(item=>!item.template)||newDraft(),false)
    },'Delete')
  },
  saveTemplate:()=>{
    let template
    return titleDialog('Save as template',active.title+' template',title=>{
      if (!template) {
        template=copyDocument(active,title,true)
        library.documents.push(template)
      }
      return saveLibraryChange()
    },'Save','Template name')
  },
  sample:()=>{
    if (transientDrafts.has(active) && samples.has(active)) focusWriting()
    else addDocument(sampleTest()).then(opened=>{if (opened) focusWriting()})
  },
  find:findDialog,
  selectall:()=>focusedChain().selectAll().run(),
  zoomout:()=>setZoom(zoom-10),zoomin:()=>setZoom(zoom+10),zoomreset:()=>setZoom(100),
  outline:()=>{
    const workspace=$('assessmentWorkspace')
    // In a small window the list lies over the pages for as long as it is needed, whatever it is on a large one.
    if (writingOnPage() && compactWorkspace.matches) {
      const open=workspace.dataset.panel!=='outline'
      showWorkspacePanel(open?'outline':'editor')
      if (open) layout.hideInspector()
      const back=[$('openSidebar'),$('compactPages')].find(node=>node.checkVisibility())
      ;(open ? $('closeOutline') : back)?.focus({preventScroll:true})
      return
    }
    const closed=!workspace.classList.contains('outline-closed')
    moveWorkspace(workspace,()=>{
      workspace.classList.toggle('outline-closed',closed)
      $('outlineToggle').hidden=$('setupOutlineToggle').hidden=!closed
      applyPaneWidths()
    })
    rememberWorkspace({showOutline:!closed})
    refitPreview()
    const reopen=writingOnPage()?'openSidebar':setupEditor?'setupOutlineToggle':'outlineToggle'
    $(closed?reopen:'closeOutline').focus({preventScroll:true})
  },
  equation:()=>mathEditor.open(),
  latex:()=>mathEditor.open(null,null,null,true),
  image:()=>chooseFile('image'),
  imageOptions:()=>{
    const selected=selectedAtom('image')
    if (!selected) return notify('Select a picture first')
    const {width,position,alt}=selected.attrs
    openDialog('Picture options',fields([
      num('width','Width (inches)',(width||320)/96,.25,12.5,'any'),field('position','Position',position,sides),field('alt','Description for students who cannot see it',alt),
    ]),form=>editor.commands.updateAttributes('image',{width:Number(form.get('width'))*96,position:form.get('position'),alt:form.get('alt')}))
  },
  table:tableDialog,
  tableOptions:()=>{
    if (!editor.isActive('table')) return notify('Place the cursor inside a table')
    const place=rememberPlace()
    // The menu takes the focus, so go back to the same cells first.
    const run=command=>()=>{if (place.unchanged()) focusedChain()[command]().run()}
    const opener=[...$('selectionTools').querySelectorAll('[aria-haspopup]')].at(-1)
    openMenuBelow(Object.entries(tableActions).map(([label,command])=>
      command==='deleteTable'
        ? ['Delete table',()=>{
          run(command)()
          notify('Table deleted.',{label:'Undo',run:()=>changeHistory('undo')})
        }]
        : [label,run(command),!editor.can()[command]()]),opener)
  },
  pagebreak:()=>breakAfterNumberedParagraph(editor) || insert([{type:'pageBreak'},{type:'paragraph'}]),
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
      else if (count>1 && !focusedChain().wrapIn('columns',{count}).run()) throw new Error('Select one or more full paragraphs first.')
    })
  },
  font:()=>openDialog('Font',fields([
    field('family','Font',$('fontFamily').value,[...new Set([...fonts,$('fontFamily').value])]),
    num('size','Size (pt)',Number($('fontSize').value)||12,6,96),
  ]),form=>focusedChain().setFontFamily(form.get('family')).setFontSize(form.get('size')+'pt').run()),
  heading:()=>openDialog('Heading or normal text',fields([field('kind','Kind of text',String(editor.getAttributes('heading').level||0),
    [['Normal text','0'],['Heading 1','1'],['Heading 2','2'],['Heading 3','3']])]),form=>{
    const level=Number(form.get('kind'))
    const chain=focusedChain()
    if (!level) chain.setParagraph().run()
    else if (!chain.setHeading({level}).run()) throw fieldError('This line cannot be a heading. Put the cursor on a line of its own.','kind')
  }),
  keep:()=>paragraphAttrs({keepWithNext:!editor.state.selection.$from.parent.attrs.keepWithNext}),
  line:()=>{
    const attrs=editor.state.selection.$from.parent.attrs
    // The space around a paragraph is shown in points, like every other size, and saved in pixels.
    openDialog('Line spacing',fields([
      num('lineHeight','Space between lines (1 is single)',attrs.lineHeight||1.25,.8,4,.05),
      num('marginTop','Space above (pt)',(attrs.marginTop||0)*.75,0,72,'any'),
      num('marginBottom','Space below (pt)',(attrs.marginBottom??8)*.75,0,72,'any'),
    ]),form=>paragraphAttrs(Object.fromEntries([...form].map(([key,value])=>[key,Number(value)/(key==='lineHeight'?1:.75)]))))
  },
  indent:()=>indent(1),outdent:()=>indent(-1),
  question:()=>addQuestion(),
  total:()=>insert({type:'totalMarks'}),
  choices:multipleChoice,working:()=>workingDialog(),workingEdit:()=>workingDialog(true),
  answerline:()=>insert({type:'workingSpace',attrs:{kind:'Answer line',height:28}}),
  graphpaper:()=>insert({type:'workingSpace',attrs:{kind:'Graph paper',height:144}}),
  graph:()=>graphDialog(false,'Function graph'),plane:()=>graphDialog(false,'Coordinate plane'),
  axes:()=>insert({type:'diagram',attrs:{...graphicDefaults,kind:'Blank axes',width:250,height:220,xLabel:'',yLabel:''}}),
  answerblank:insertAnswerBlank,geometry:()=>graphDialog(false,'Triangle'),graphicEdit:()=>graphDialog(true),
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
      // Slide a menu that would run off either edge back onto the screen.
      const box=pop.getBoundingClientRect()
      const left=Math.max(8,Math.min(box.left,innerWidth-8-box.width))
      if (Math.abs(left-box.left)>1) {pop.style.right='auto';pop.style.left=left-menu.getBoundingClientRect().left+'px'}
    }
  }
  // Moving on with Tab closes a menu, so it never stays open behind the next control.
  menu.addEventListener('focusout',event=>{
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) closeMenus()
  })
  trigger.addEventListener('keydown',event=>{
    if (event.key==='ArrowDown') {
      event.preventDefault()
      if (!menu.classList.contains('open')) trigger.click()
      const first=[...menu.querySelectorAll('.menu-pop button:not(:disabled)')].find(item=>item.checkVisibility())
      first?.focus()
    }
  })
  menu.lastElementChild.addEventListener('keydown',event=>{
    const items=[...menu.lastElementChild.querySelectorAll('button:not(:disabled)')].filter(item=>item.checkVisibility())
    const index=items.indexOf(document.activeElement)
    if (items.length && (event.key==='ArrowDown' || event.key==='ArrowUp')) {
      event.preventDefault()
      items[(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length].focus()
    }
  })
}
// Escape closes an open menu wherever the focus is. A mouse click leaves it in the editor,
// which handles Escape itself, so this has to see the key first.
document.addEventListener('keydown',event=>{
  const open=document.querySelector('.menu-wrap.open')
  if (event.key!=='Escape' || !open) return
  event.preventDefault()
  event.stopPropagation()
  closeMenus()
  if (open.contains(document.activeElement)) open.firstElementChild.focus()
},true)
document.addEventListener('pointerdown',event=>{
  if (!event.target.closest('.menu-wrap')) closeMenus()
  if (event.target.closest('button[data-cmd],button[data-action],.menu-trigger')) event.preventDefault()
})
document.addEventListener('click',event=>{
  const button=event.target.closest('button')
  if (!button) return
  if (button.dataset.action || button.dataset.cmd) {
    const menu=button.closest('.menu-wrap.open')
    if (event.detail===0 && menu?.contains(document.activeElement)) dialogs.rememberTrigger(menu.firstElementChild)
    closeMenus()
  }
  if (button.dataset.cmd && mathEditor.runHistory(button.dataset.cmd)) return
  if ((button.dataset.cmd || (button.dataset.action && !['equation','latex'].includes(button.dataset.action))) && !mathEditor.finish({reason:'command',focus:true})) {
    // A backup can still be offered without the equation when saving has failed.
    if (button.dataset.action==='export') downloadEditable()
    return
  }
  if (button.dataset.action) actions[button.dataset.action]()
  if (button.dataset.cmd) {
    const cmd=button.dataset.cmd
    const chain=focusedChain()
    if (cmd==='undo'||cmd==='redo') changeHistory(cmd)
    else if (writingOnPage() && alignCommands[cmd] && pageWriting.alignTitle(alignCommands[cmd])) return
    else if (alignCommands[cmd]) chain.setTextAlign(alignCommands[cmd]).run()
    else if (formattingCommands[cmd]) chain[formattingCommands[cmd]]().run()
  }
})
$('docName').addEventListener('input',()=>{
  active.title=$('docName').value.trim().slice(0,120)||'Untitled test'
  document.title=active.title
  if (!active.assessment.titleFields?.assessmentTitle) paginator.settings()
  saveSoon('rename')
})
$('docName').addEventListener('blur',()=>{$('docName').value=active.title})
$('docName').addEventListener('change',()=>testName.offerPrinted())
$('outlineToggle').onclick=$('setupOutlineToggle').onclick=actions.outline
$('closeOutline').onclick=actions.outline
$('printBtn').onclick=actions.print
$('printFromPreview').onclick=actions.print
for (const id of ['reviewPrint','reviewPdf']) $(id).onclick=()=>review.print($(id))
$('reviewRetry').onclick=review.retry
$('backToWriting').onclick=()=>{
  const opener=review.leave()
  if ($('assessmentWorkspace').dataset.mode==='setup') returnFocus(opener)
  else focusWriting()
}
const returnFocus=opener=>{
  const usable=opener!==document.body && opener?.isConnected && !opener.closest('[inert]') && opener.checkVisibility()
  ;(usable ? opener : $('printBtn')).focus({preventScroll:true})
}
$('zoomMinus').onclick=actions.zoomout
$('zoomPlus').onclick=actions.zoomin
$('zoomValue').onclick=actions.zoomreset
$('zoomSlider').oninput=event=>setZoom(Number(event.target.value))
$('fontFamily').append(...fonts.map(font=>option(font)))
document.addEventListener('keydown',event=>{
  if (event.defaultPrevented || dialog.open) return
  const inMath=event.target.closest?.('.inline-equation-editor')
  const writing=!inMath && !setupEditor && !review.active && event.target.closest?.('#questionPanel,#outlineItems')
  const item=shortcuts.match(event,writing?['test','prompt']:['test'])
  if (!item?.enabled || item.scope==='prompt' && !['marks','question'].includes(item.id)) return
  // Text boxes and open equations undo their own typing.
  if (['undo','redo'].includes(item.id) && (inMath || event.target.matches('input,textarea'))) return
  // While pages are being checked, the browser's own Find is the useful one.
  if (item.id==='find' && (setupEditor || review.active)) return
  event.preventDefault()
  item.run()
})
for (const [action,icon] of Object.entries({image:ImageIcon,table:Table2})) {
  const button=document.querySelector(`.insert-icon[data-action="${action}"]`)
  button.prepend(interfaceIcon(icon))
}
$('diagramMenuToggle').prepend(interfaceIcon(Triangle))
const toolbarIcon=icon=>lucide(icon,{width:16,height:16,'aria-hidden':'true'})
mountEditorCommands({
  icons:Object.fromEntries(Object.entries({
    '[data-cmd=undo]':Undo2,'[data-cmd=redo]':Redo2,'[data-cmd=bold]':Bold,'[data-cmd=italic]':Italic,
    '[data-cmd=underline]':Underline,'[data-cmd=strikeThrough]':Strikethrough,'[data-cmd=superscript]':SuperscriptIcon,
    '[data-cmd=subscript]':SubscriptIcon,'[data-cmd=justifyLeft]':AlignLeft,'[data-cmd=justifyCenter]':AlignCenter,
    '[data-cmd=justifyRight]':AlignRight,'[data-cmd=insertUnorderedList]':List,'[data-cmd=insertOrderedList]':ListOrdered,
    '[data-action=indent]':IndentIncrease,'[data-action=outdent]':IndentDecrease,'[data-action=line]':MoveVertical,
  }).map(([selector,icon])=>[selector,toolbarIcon(icon)])),
  setFont:(font,stepping)=>(stepping?editor.chain():focusedChain()).setFontFamily(font).run(),
  setSize:(size,stepping)=>(stepping?editor.chain():focusedChain()).setFontSize(size+'pt').run(),
  setColor:color=>focusedChain().setColor(color).run(),
  setHighlight:color=>focusedChain().setHighlight({color}).run(),
})
bindRoving($('questionHeaderActions'))
// Add question comes first from the keyboard, because it is the usual next step.
bindRoving($('writingActions'),{start:$('addQuestion')})
for (const [selector,id] of Object.entries({'[data-cmd=undo]':'undo','[data-cmd=redo]':'redo','#previewUndo':'undo','#previewRedo':'redo','#addQuestion':'question','#printBtn':'print'}))
  shortcuts.describe(document.querySelector(selector),id)
shortcuts.describe($('questionMarks'),'marks',$('questionMarks').title)
for (const hint of document.querySelectorAll('[data-keys]')) hint.textContent=shortcuts.text(hint.dataset.keys)
function interfaceIcon(icon,size=17) {
  return lucide(icon,{width:size,height:size,'aria-hidden':'true'})
}
for (const [id,icon] of Object.entries({
  fileBtn:FileText,exportBtn:Download,printBtn:Printer,helpButton:CircleHelp,assessmentSettings:FileText,questionsHeading:Layers,openBank:Layers,
  subquestionQuick:Plus,subSubquestionQuick:Plus,questionSettingsToggle:SlidersHorizontal,fitPreview:MoveHorizontal,fitPage:Scan,cleanPreview:Eye,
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
const appSettings=$('appSettings')
appSettings.replaceChildren(interfaceIcon(Settings),element('span','settings-help-label','Settings'))
/** @type {[string,any,number][]} */
const smallIcons=[
  ['modalClose',X,18],['closeQuestionSettings',X,16],
  ['previousQuestion',ChevronLeft,16],['nextQuestion',ChevronRight,16],
  ['previousPage',ChevronLeft,15],['nextPage',ChevronRight,15],
  ['zoomMinus',Minus,15],['zoomPlus',Plus,15],['previewUndo',Undo2,16],['previewRedo',Redo2,16],
]
for (const [id,icon,size] of smallIcons) $(id)?.replaceChildren(interfaceIcon(icon,size))
showPreviewToggle(false)
$('questionActions').prepend(interfaceIcon(MoreHorizontal,16))
const down=()=>{
  const icon=interfaceIcon(ChevronDown,14)
  icon.classList.add('menu-chevron')
  return icon
}
const moreMenu=document.querySelector('.outline-create .menu-trigger')
moreMenu.prepend(interfaceIcon(Plus,16))
moreMenu.append(down())
$('insertMenuToggle').replaceChildren(interfaceIcon(CirclePlus),document.createTextNode('Insert '),down())
$('moreMath').append(down())
$('diagramMenuToggle').append(down())
$('formatToggle').replaceChildren(interfaceIcon(Type),element('span','format-label','Format'),down())
document.querySelector('.format-more .menu-trigger')?.replaceChildren(document.createTextNode('Style '),interfaceIcon(ChevronDown,14))
function navigateQuestion(delta) {
  const positions=entries(active.assessment)
  const items=positions.filter(item=>item.level===1)
  const root=questionRoot(positions.find(item=>item.question.id===selectedId),positions)
  const next=items[items.indexOf(root)+delta]
  if (!next || !finishEditing('question')) return
  collapsedSections.delete(next.section.id)
  $('questionFilter').value=''
  outlineFilter=''
  selectQuestion(next.question.id,true)
  $('outlineItems').querySelector(`[data-question="${CSS.escape(next.question.id)}"]`)?.scrollIntoView({block:'nearest'})
}
$('previousQuestion').onclick=()=>navigateQuestion(-1)
$('nextQuestion').onclick=()=>navigateQuestion(1)
function locateQuestion() {
  if (!previewRequested) {
    // The question decides what is seen, not where the page was left. A chosen zoom stays.
    drawerPosition=null
    slidePreview(true)
  }
  requestAnimationFrame(async()=>{
    const node=$('printEditor').querySelector(`[data-question-id="${CSS.escape(selectedId||'')}"]`)
    const viewport=node?.closest('.workspace')
    if (!viewport) return
    const top=node.getBoundingClientRect().top-viewport.getBoundingClientRect().top
    viewport.scrollTop+=top-30
    await previewSettled()
    flash(node,'preview-located')
  })
}
$('locateQuestion').onclick=locateQuestion
$('startTitle').onclick=()=>{
  if (!currentDesign() || currentDesign().legacyPreface) return openSetupEditor('title')
  openDialog('Test title',fields([field('title','Title on the printed test',active.assessment.titleFields?.assessmentTitle||'')]),form=>{
    const title=String(form.get('title')).trim().slice(0,120)
    const previous=printedTitle(active.assessment)
    const design=titleDesign()
    const item=design.items.find(item=>item.key==='assessmentTitle')
    if (!item) return openSetupEditor('title')
    item.value=title
    item.enabled=Boolean(title)
    applyTitleDesign(design)
    testName.titleChanged(previous)
  },'Save title')
}
document.querySelectorAll('[data-assessment-editor]').forEach(button=>button.onclick=()=>openSetupEditor(button.dataset.assessmentEditor))
function leaveSetup() {
  if (!finishEditing('setup')) return
  const kind=setupEditor
  closeSetupEditor()
  setWorkspaceMode('build')
  if (writingOnPage()) {
    layout.showInspector('test')
    document.querySelector(`[data-assessment-editor="${kind}"]`)?.focus()
    return
  }
  const pending=pendingSectionId
  if (currentEntry()) selectQuestion(selectedId,true)
  if (!pending) return
  pendingSectionId=pending
  refreshStats()
}
$('backToQuestion').onclick=leaveSetup
const workspacePanels=document.querySelectorAll('[data-workspace-panel]')
const compactWorkspace=matchMedia(`(max-width: ${compactWidth}px)`)
let previewRequested=view==='document' || (preferences.previewVisible ?? false)
function rememberWorkspace(changes) {
  savePreferences(preferences,changes)
}
function capturePreviewPosition() {
  const viewport=$('pdfPreview').querySelector('.workspace')
  return {left:viewport.scrollLeft,top:viewport.scrollTop,width:viewport.clientWidth,zoom}
}
function restorePreviewPosition(position) {
  if (!position) return
  const viewport=$('pdfPreview').querySelector('.workspace')
  // The space above the first page does not change size with it.
  const above=Math.min(position.top,parseFloat(getComputedStyle(viewport).paddingTop))
  viewport.scrollTo({left:position.left,top:above+(position.top-above)*zoom/position.zoom})
}
// What the screen looked like before Review took it over.
function captureView() {
  const workspace=$('assessmentWorkspace')
  return {shown:previewRequested,expanded:workspace.classList.contains('preview-expanded'),clean:cleanPreview.getAttribute('aria-pressed')==='true',
    zoom,sizing:previewSizing,picked:pickedZoom,position:capturePreviewPosition(),opener:document.activeElement,
    scroll:[...workspace.querySelectorAll('.assessment-outline *,.question-panel,.question-panel *')].filter(node=>node.scrollTop).map(node=>[node,node.scrollTop])}
}
function restoreView(view) {
  setCleanPreview(view.clean)
  setPreviewVisibility(view.shown,false)
  if (!view.expanded) dismissExpandedPreview()
  else {
    previewSizing=view.sizing
    pickedZoom=view.picked
    setZoom(view.zoom,false)
    $('printFromPreview').hidden=false
    requestAnimationFrame(()=>restorePreviewPosition(view.position))
  }
  for (const [node,top] of view.scroll) node.scrollTop=top
}
function showPreviewToggle(open) {
  const toggle=$('previewToggle')
  toggle.setAttribute('aria-expanded',open)
  toggle.title=open?'Hide preview':'Show preview'
  // The label stays in place, so that it can fade.
  toggle.querySelector('svg')?.remove()
  toggle.append(interfaceIcon(open?PanelRightClose:PanelRightOpen))
}
let previewOpener=null
function setPreviewVisibility(enabled,remember=true) {
  // Here the pages are where the test is written, so they are always there.
  if (writingOnPage()) {enabled=true;remember=false}
  const wasOpen=previewRequested
  if (enabled&&!wasOpen) previewOpener=document.activeElement
  if (!enabled&&wasOpen) {
    drawerPosition=expandedView?.position||capturePreviewPosition()
    dismissExpandedPreview()
  }
  previewRequested=enabled
  $('assessmentWorkspace').dataset.preview=enabled?'shown':'hidden'
  showPreviewToggle(enabled)
  $('expandQuestion').hidden=!enabled
  if (!enabled && $('assessmentWorkspace').classList.contains('editor-expanded')) {
    $('assessmentWorkspace').classList.remove('editor-expanded')
    updateEditorExpansion(false)
  }
  $('pdfPreview').inert=!enabled
  applyPaneWidths()
  syncWorkspaceTabs()
  syncDrawerInteraction()
  if (remember) rememberWorkspace({previewVisible:enabled})
  if (enabled&&paginator) {
    if (!writingOnPage() && mathEditor.project()) renderPreview()
    review.renderSummary()
    if (drawerPosition) {
      const position=drawerPosition
      drawerPosition=null
      requestAnimationFrame(()=>{
        if (position.width!==$('pdfPreview').querySelector('.workspace').clientWidth) fitAutomaticPreview()
        restorePreviewPosition(position)
      })
    } else if (!wasOpen||!remember) requestAnimationFrame(fitAutomaticPreview)
  }
}
function syncDrawerInteraction() {
  const workspace=$('assessmentWorkspace')
  const covered=previewRequested&&(compactWorkspace.matches&&!writingOnPage()||workspace.classList.contains('preview-expanded'))
  for (const panel of workspace.querySelectorAll('.assessment-outline,.question-panel')) panel.inert=covered
}
$('skipLink').onclick=event=>{
  event.preventDefault()
  if (review.active) {$('backToWriting').focus();return}
  if (compactWorkspace.matches) {
    if (previewRequested) setPreviewVisibility(false)
    showWorkspacePanel('editor')
  }
  if ($('assessmentWorkspace').dataset.mode==='setup') $('setupPanel').querySelector('#setupContent :is(input,select,textarea,button):not(:disabled)')?.focus()
  else if (currentEntry()) editor.view.focus()
  else $('addQuestion').focus()
}
function showWorkspacePanel(panel) {
  if (!compactWorkspace.matches) return
  $('assessmentWorkspace').dataset.panel=panel
  syncWorkspaceTabs()
}
function syncWorkspaceTabs() {
  const shown=previewRequested?'preview':$('assessmentWorkspace').dataset.panel||'editor'
  workspacePanels.forEach(button=>button.setAttribute('aria-pressed',button.dataset.workspacePanel===shown))
}
function setWorkspaceMode(mode) {
  const workspace=$('assessmentWorkspace')
  workspace.dataset.mode=mode
  const settingsOpen=mode==='setup'
  $('assessmentSettings').setAttribute('aria-expanded',String(settingsOpen))
  layout.showTabs()
  // On small screens this button opens whichever list the sidebar is showing.
  document.querySelector('[data-workspace-panel=outline]').textContent=settingsOpen?'Test details':'Questions'
  if (mode==='setup') {
    workspace.classList.remove('editor-expanded')
    updateEditorExpansion(false)
  } else if (setupEditor) closeSetupEditor()
  showWorkspacePanel('editor')
  if (previewRequested&&paginator) requestAnimationFrame(fitAutomaticPreview)
}
$('assessmentSettings').onclick=()=>{
  if (writingOnPage()) layout.toggleInspector('test')
  else if ($('assessmentWorkspace').dataset.mode!=='setup') openSetupEditor(lastSetupSection)
  else leaveSetup()
}
$('assessmentSettingsMenu').onclick=()=>{
  closeMenus()
  if (writingOnPage()) layout.showInspector('test')
  else openSetupEditor(lastSetupSection)
}
workspacePanels.forEach(button=>button.onclick=()=>{
  if (button.dataset.workspacePanel==='preview') {setPreviewVisibility(true);return}
  if (compactWorkspace.matches&&previewRequested) setPreviewVisibility(false)
  showWorkspacePanel(button.dataset.workspacePanel)
})
function updateEditorExpansion(expanded) {
  const button=$('expandQuestion')
  const label=expanded?'Usual writing area':'Wider writing area'
  button.setAttribute('aria-pressed',expanded)
  button.setAttribute('aria-label',label)
  button.title=label
  button.replaceChildren(interfaceIcon(expanded?Minimize2:Maximize2),element('span','header-action-label',label))
  applyPaneWidths()
}
$('expandQuestion').onclick=()=>{
  updateEditorExpansion($('assessmentWorkspace').classList.toggle('editor-expanded'))
  if (previewRequested) fitAutomaticPreview()
}
const slidePreview=open=>moveWorkspace($('assessmentWorkspace'),()=>setPreviewVisibility(open))
// The same button opens and closes the page, and keeps the focus so that a second press undoes the first.
// The label goes when the page opens, so until the pointer moves its place still belongs to the button.
let heldAt=null
$('previewToggle').onclick=event=>{
  slidePreview(!previewRequested)
  $('previewToggle').focus({preventScroll:true})
  heldAt=previewRequested && event.detail ? event : null
  $('previewToggle').classList.toggle('held',Boolean(heldAt))
}
document.addEventListener('pointermove',event=>{
  if (!heldAt || Math.hypot(event.clientX-heldAt.clientX,event.clientY-heldAt.clientY)<4) return
  heldAt=null
  $('previewToggle').classList.remove('held')
})
$('closePreview').onclick=()=>{
  if (review.active) {returnFocus(review.leave());return}
  setPreviewVisibility(false)
  const opener=previewOpener!==document.body && previewOpener?.isConnected && previewOpener.getClientRects().length ? previewOpener
    : compactWorkspace.matches?document.querySelector('[data-workspace-panel=preview]'):$('previewToggle')
  opener.focus({preventScroll:true})
}
compactWorkspace.addEventListener('change',()=>{
  syncDrawerInteraction()
  setWorkspaceMode($('assessmentWorkspace').dataset.mode||'build')
})
$('subquestionQuick').onclick=()=>addQuestion(2)
$('subSubquestionQuick').onclick=()=>addQuestion(3)
$('questionFilter').oninput=event=>{outlineFilter=event.target.value;refreshStats()}
// Moves a question among its own neighbours. The row keeps the focus, and the notice says where it went.
$('outlineItems').addEventListener('keydown',event=>{
  const row=event.target.closest('[data-question]')
  const item=row && shortcuts.match(event,['outline'])
  if (!item || !['moveUp','moveDown'].includes(item.id)) return
  event.preventDefault()
  const entry=entries(active.assessment).find(({question})=>question.id===row.dataset.question)
  if (!entry) return
  const down=item.id==='moveDown'
  const anchor=entry.items[entry.items.indexOf(entry.question)+(down?1:-1)]
  if (!anchor) {notify(`${currentName(entry.question.id)} is already ${down?'last':'first'} here.`);return}
  moveQuestion({id:entry.question.id,sectionId:entry.section.id,parentId:entry.parent?.id??null,anchorId:anchor.id,side:down?'after':'before'})
})
$('outlineItems').addEventListener('keydown',event=>{
  if (event.altKey || event.shiftKey) return
  if (!['ArrowDown','ArrowUp'].includes(event.key)||!event.target.matches('.outline-select')) return
  const items=[...$('outlineItems').querySelectorAll('.outline-select')]
  const index=items.indexOf(event.target)
  const next=items[index+(event.key==='ArrowDown'?1:-1)]
  if (next) {event.preventDefault();next.focus()}
})
$('guideButton').onclick=$('helpButton').onclick=()=>{
  const content=element('div','guide-content')
  const write=action=>()=>{
    leaveSetup()
    showWorkspacePanel('editor')
    action()
  }
  // Each heading goes to the control it is about. None of them changes the test.
  const place=()=>{if (!pageWriting.here()) focusWriting()}
  /** @type {[string,string,()=>void][]} */
  const onThePages=[
    ['How do I write a question?','Click anywhere on the page and type. The number and the marks are added for you. To add a question, choose Add question in the sidebar, or the + that appears between two questions.',()=>focusWriting()],
    ['How do I change the marks?','Click in a question. Its toolbar has a box for the marks, a button for parts a), b) and c), and answer space.',()=>{place();pageContext.focusMarks()}],
    ['How do I write a fraction or an equation?','Choose Equation above the page, or ½ for a fraction. To write ½, type 1, press Tab, type 2, then Enter. The Maths bar at the bottom has every other symbol.',()=>$('startEquation').focus()],
    ['How do I add answer lines?','Click in the question, then Answer space in its toolbar. Drag the bottom edge of the space to change its size.',()=>{place();pageContext.focusSpace()}],
    ['How do I change a whole question at once?','Click its number. Then Delete removes it, and '+shortcuts.text('moveUp')+' or '+shortcuts.text('moveDown')+' moves it. You can also drag the handle beside the number.',()=>{if (currentEntry()) selectWhole(selectedId)}],
    ['How do I move questions to another page?','Pages in the sidebar shows every page. Drag a page to move its questions, or choose ··· beside it. To start a new page, point between two questions and choose +.',()=>{layout.openTab('pages');$('pagesHeading').focus()}],
    ['How do I write a header or a footer?','Double-click the margin at the top or the bottom of a page, and type. Page numbers, the title and the date are one click away.',()=>pageRunning.edit('header',paginator.getSnapshot().currentPage-1)],
    ['How do I change the paper, the fonts or the numbering?','Choose Test details at the top. It opens beside the page, so you see each change as you make it.',()=>layout.showInspector('test')],
    ['How do I write one question at a time?','Choose Question Editor at the top. It shows the same test, and every change is in both.',()=>setView('question')],
  ]
  /** @type {[string,string,()=>void][]} */
  const oneAtATime=[
    ['How do I write a fraction?','Choose Fraction above the question. To write ½, type 1, press Tab, type 2, then choose Done. On a narrow screen, Fraction is in Symbols.',
      write(()=>($('quickMath').querySelector('[data-math=fraction]')?.checkVisibility()?$('quickMath').querySelector('[data-math=fraction]'):$('moreMath')).focus())],
    ['How do I add a part?','Choose Add part to put a), b) and c) under the question you are writing. Its marks are added for you.',write(()=>$('subquestionQuick').focus())],
    ['How do I add answer lines?','Choose Answer space under a question or part, then One line, Lined space or another kind. The number beside it sets how many lines there are, or how tall it is.',write(()=>focusQuestionProperty('work'))],
    ['How do I give a question more room?','On the printed page, point at the bottom of a question and drag its bottom edge. Click the space for a small toolbar with lines, graph paper and more.',()=>{
      leaveSetup()
      locateQuestion()
      // The bar has a place only once the page has been laid out.
      paginator.layout()
      pageOverlay.place()
      ;($('spaceHandle').checkVisibility()?$('spaceHandle'):pageOverlay.viewport).focus({preventScroll:true})
    }],
    ['How do I bring a question back to the page before?','Select the question. When smaller answer spaces would be enough, Make it fit appears above it and does the rest.',write(()=>editor.commands.focus('end'))],
    ['How do I type a symbol such as θ or °?','Choose Symbols, find it by name, and go on with your sentence. For a fraction or a whole equation, choose Equation and type words such as theta or sqrt, or 5/12.',write(()=>$('moreMath').focus())],
    ['How do I add a line to write on, or empty axes?','Insert has a line that starts after your words and goes on to the edge of the page. Diagram has Blank axes.',write(()=>$('insertMenuToggle').focus())],
    ['How do I move a question?',`Drag it in the question list, or focus it there and press ${shortcuts.text('moveUp')} or ${shortcuts.text('moveDown')}. The ··· menu beside it can move it too.`,()=>{
      leaveSetup()
      showWorkspacePanel('outline')
      const row=$('outlineItems').querySelector('[aria-current=true] .outline-select')
      ;(row?.checkVisibility()?row:$('questionActions')).focus()
    }],
  ]
  /** @type {[string,string,()=>void][]} */
  const always=[
    ['Why does the total change by itself?','QEDraft adds up the marks of the questions and prints the total. To type your own total, turn off Add up the marks for me.',()=>{
      openSetupEditor('title')
      $('setupContent').querySelector('[name=linked]')?.focus()
    }],
    ['Where is my test?','Your tests are saved in this browser on this computer. Choose My tests to see them. To work on another computer, choose Export, then QEDraft file.',()=>chooseDocument()],
    ['How do I save a PDF?','Choose Review & print, then Print. In the print window, choose Save as PDF in the list of printers. On a Mac it can be under PDF at the bottom.',()=>review.open()],
  ]
  for (const [heading,description,action] of [...(writingOnPage() ? onThePages : oneAtATime),...always]) {
    const step=element('section')
    const title=element('h3')
    title.append(actionButton({label:heading,variant:'secondary',onClick:()=>{closeDialog();action()}}))
    step.append(title,element('p','',description))
    content.append(step)
  }
  const keys=element('section','guide-shortcuts')
  keys.append(element('h3','','Keyboard shortcuts'))
  for (const [scope,name] of Object.entries(scopeNames)) {
    const list=element('dl')
    for (const item of shortcuts.list) if (item.scope===scope) {
      const description=element('dd')
      shortcuts.texts(item.id).forEach((text,index)=>description.append(index?' or ':'',element('kbd','',text)))
      list.append(element('dt','',item.label),description)
    }
    keys.append(element('h4','',name),list)
  }
  content.append(keys)
  const sample=element('button','secondary','See an example test')
  sample.type='button'
  sample.onclick=()=>{closeDialog();actions.sample()}
  content.append(sample)
  openDialog('Using QEDraft',content,()=>{},'Done')
}
function setQuestionMarks(question,value,step=null) {
  question.marks=value
  if (value!==null) question.unmarked=false
  delete question.acceptedMarks
  updateAssessment(step)
}
function restoreQuestionMarks(question,before,step) {
  for (const [key,value] of Object.entries(before)) {
    if (value===undefined) delete question[key]
    else question[key]=value
  }
  updateAssessment(step)
}
$('addQuestion').onclick=$('addFirst').onclick=()=>addQuestion()
$('addPlainQuestion').onclick=()=>{closeMenus();addQuestion()}
$('addQuestionGroup').onclick=()=>{closeMenus();addQuestion(1,true)}
$('addSection').onclick=()=>{closeMenus();sectionDialog()}
$('questionActions').onclick=questionMenu
$('openBank').onclick=questionBankDialog
// A page on its own is easiest to read a little larger than paper, and not across all of a wide screen.
const widestPage=120
function fitPreferredPreview() {
  const mode=preferences.previewFit
  if (writingOnPage()) {
    const fit=zoomThatFits()
    if (Number.isFinite(fit)) setZoom(Math.min(fit,widestPage),false)
    return
  }
  if (mode==='actual') setZoom(100,false)
  else fitPreview(mode==='page')
}
function fitAutomaticPreview() {
  if (review.keepsView) return
  if (expandedView) fitPreview(true)
  else if (previewSizing==='default') fitPreferredPreview()
  else if (previewSizing==='manual') fitPickedZoom()
  else fitPreview(previewSizing==='page')
}
// Follows a change in the width of the panel, with the same line still at the top.
function refitPreview(position=capturePreviewPosition()) {
  if (!previewRequested) return
  const before=zoom
  fitAutomaticPreview()
  if (zoom!==before) restorePreviewPosition(position)
}
function themeIsDark() {
  const theme=preferences.theme
  if (theme==='dark' || theme==='light') return theme==='dark'
  return matchMedia('(prefers-color-scheme: dark)').matches
}
function applyTheme() {
  const dark=themeIsDark()
  document.documentElement.dataset.theme=dark?'dark':'light'
  const button=$('themeToggle')
  button.setAttribute('aria-pressed',String(dark))
  button.title=dark?'Switch to light mode':'Switch to dark mode'
}
$('themeToggle').onclick=()=>{
  rememberWorkspace({theme:themeIsDark()?'light':'dark'})
  applyTheme()
  closeMenus()
}
// Text size makes the words and buttons larger, never the printed page. index.html sets it before anything is drawn.
const textSizeButtons=document.querySelectorAll('.text-size [data-text-size]')
function applyTextSize() {
  const root=document.documentElement
  const size=['large','largest'].includes(preferences.textSize)?preferences.textSize:'standard'
  if (size==='standard') delete root.dataset.textSize
  else root.dataset.textSize=size
  for (const button of textSizeButtons) button.setAttribute('aria-pressed',String(button.dataset.textSize===size))
}
for (const button of textSizeButtons) button.onclick=()=>{
  rememberWorkspace({textSize:button.dataset.textSize})
  applyTextSize()
  applyPaneWidths()
  if (previewRequested) requestAnimationFrame(fitAutomaticPreview)
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{
  if (preferences.theme!=='light' && preferences.theme!=='dark') applyTheme()
})
// Older versions saved the editor's share of the workspace instead of the printed page's.
function preferredShare(width,outlineOpen) {
  const {outlineWidth,editorShare,previewShare}=preferences
  if (Number.isFinite(previewShare)) return previewShare
  return Number.isFinite(editorShare) ? 100-editorShare-(outlineOpen?(outlineWidth||254)+12:6)/width*100 : undefined
}
function currentPanes(changes={}) {
  const workspace=$('assessmentWorkspace')
  const width=workspace.clientWidth
  const outlineOpen=!workspace.classList.contains('outline-closed') && !workspace.classList.contains('editor-expanded')
  if (writingOnPage()) return layout.panes({outlineOpen,outlineWidth:preferences.outlineWidth,...changes})
  return paneBounds({width,outlineOpen,previewOpen:previewRequested,
    outlineWidth:preferences.outlineWidth,previewShare:preferredShare(width,outlineOpen),
    scale:parseFloat(getComputedStyle(document.documentElement).fontSize)/16,...changes})
}
// Fits the saved widths to the space there is now. The saved widths themselves stay as they were.
function applyPaneWidths(panes=currentPanes()) {
  const workspace=$('assessmentWorkspace')
  if (!workspace.clientWidth) return panes
  const set=(name,value)=>panes.compact||!value ? workspace.style.removeProperty(name) : workspace.style.setProperty(name,value+'px')
  // Keep the last width while the sidebar slides out of the layout.
  if (panes.outline||panes.compact) set('--outline-width',panes.outline)
  // A closed page keeps its width, so nothing in it is laid out again while it slides away or comes back.
  if (previewRequested||panes.compact) set('--drawer-size',panes.preview)
  const share=preferredShare(workspace.clientWidth,panes.outline>0)
  if (Number.isFinite(share)) workspace.style.setProperty('--preview-width',Math.max(20,Math.min(65,share))+'cqw')
  else workspace.style.removeProperty('--preview-width')
  for (const divider of document.querySelectorAll('.panel-resize')) {
    const isOutline=divider.dataset.panel==='outline'
    const [least,most]=isOutline?panes.outlineRange:panes.previewRange
    const now=Math.round(isOutline?panes.outline:panes.preview)
    divider.setAttribute('aria-valuemin',Math.round(least))
    divider.setAttribute('aria-valuemax',Math.round(most))
    divider.setAttribute('aria-valuenow',now)
    divider.setAttribute('aria-valuetext',now+' pixels wide')
  }
  return panes
}
function applyPreferences() {
  const closed=preferences.showOutline===false
  $('assessmentWorkspace').classList.toggle('outline-closed',closed)
  $('outlineToggle').hidden=$('setupOutlineToggle').hidden=!closed
  layout.arrange()
  setPreviewVisibility(previewRequested,false)
  setWorkspaceMode($('assessmentWorkspace').dataset.mode||'build')
}
$('resetWorkspace').onclick=()=>{
  closeMenus()
  setPreviewVisibility(false,false)
  rememberWorkspace({previewVisible:undefined,previewFit:undefined,showOutline:undefined,cleanPreview:undefined,
    outlineWidth:undefined,previewShare:undefined,editorShare:undefined})
  applyPreferences()
  notify('The panels are back in their usual places.')
}
$('preferencesButton').onclick=()=>openDialog('Screen options',fields([
  field('previewFit','Show the printed page at',preferences.previewFit||'width',[
    ['Full width','width'],['Whole page','page'],['Actual size','actual'],
  ]),
  {key:'showOutline',label:'Show the list of questions at the side',type:'checkbox',value:preferences.showOutline!==false},
]),form=>{
  rememberWorkspace({previewFit:form.get('previewFit'),showOutline:form.has('showOutline')})
  applyPreferences()
  previewSizing='default'
  if (previewRequested) fitAutomaticPreview()
},'Save')
const cleanPreview=$('cleanPreview')
function setCleanPreview(clean) {
  // Review turns this on and off a moment before it starts and ends.
  queueMicrotask(()=>preview?.setEditable(isWriting() && !clean,false))
  $('pdfPreview').classList.toggle('clean-preview',clean)
  cleanPreview.setAttribute('aria-pressed',String(clean))
  // Both copies of the pages stay in place, but only the visible one is read out.
  if (clean) {$('sheets').removeAttribute('aria-hidden');$('printEditor').setAttribute('aria-hidden','true')}
  else {$('sheets').setAttribute('aria-hidden','true');$('printEditor').removeAttribute('aria-hidden')}
  $('previewContext').hidden=clean
}
setCleanPreview(preferences.cleanPreview===true)
cleanPreview.onclick=()=>{
  const clean=cleanPreview.getAttribute('aria-pressed')!=='true'
  setCleanPreview(clean)
  rememberWorkspace({cleanPreview:clean})
}
const previewPage=$('previewPage')
const layoutListeners=new Set()
function onLayout(listener) {
  layoutListeners.add(listener)
  return ()=>layoutListeners.delete(listener)
}
function layoutChanged({currentPage,pageCount}) {
  const label=`Page ${currentPage} of ${pageCount}`
  if ($('pageStatus').textContent!==label) $('pageStatus').textContent=label
  if (previewPage.options.length!==pageCount)
    previewPage.replaceChildren(...Array.from({length:pageCount},(_,index)=>option(String(index+1))))
  previewPage.value=String(currentPage)
  $('pageCount').textContent='of '+pageCount
  $('previousPage').disabled=currentPage<=1
  $('nextPage').disabled=currentPage>=pageCount
  if (previewRequested) review.layoutChanged()
  questionSettings.refreshPages()
  renderPageFit()
  layoutListeners.forEach(listener=>listener())
}
function navigatePreviewPage(value) {
  const target=$('sheets').children[Number(value)-1]
  if (!target) return
  const viewport=target.closest('.workspace')
  viewport.scrollTop+=target.getBoundingClientRect().top-viewport.getBoundingClientRect().top-12
  const aside=target.getBoundingClientRect(),seen=viewport.getBoundingClientRect()
  if (aside.left<seen.left || aside.right>seen.right) viewport.scrollLeft+=aside.left-seen.left-12
  if (writingOnPage()) paginator.arrive(Number(value))
}
previewPage.onchange=()=>navigatePreviewPage(previewPage.value)
$('previousPage').onclick=()=>navigatePreviewPage(Number(previewPage.value)-1)
$('nextPage').onclick=()=>navigatePreviewPage(Number(previewPage.value)+1)
function showAcross() {
  for (const [id,two] of /** @type {[string,boolean][]} */([['onePage',false],['twoPages',true]])) {
    $(id).setAttribute('aria-pressed',String((preferences.twoPages===true)===two))
    $(id).onclick=()=>{
      if ((preferences.twoPages===true)===two || !finishEditing('page')) return
      const {currentPage}=paginator.getSnapshot()
      rememberWorkspace({twoPages:two})
      showAcross()
      // Two pages are for seeing how the test is laid out, so all of both is shown to begin with.
      previewSizing=two?'page':'width'
      fitPreview(two)
      paginator.layout()
      navigatePreviewPage(currentPage)
    }
  }
}
showAcross()
$('fitPreview').onclick=()=>{previewSizing='width';fitPreview()}
$('fitPage').onclick=()=>{previewSizing='page';fitPreview(true)}
const fullscreenWorkspace=document.querySelector('.app-shell')
function previewExpanded(expanded) {
  const workspace=$('assessmentWorkspace')
  if (expanded===workspace.classList.contains('preview-expanded')) return
  const previousView=expandedView
  if (expanded) expandedView={zoom,mode:previewSizing,picked:pickedZoom,position:capturePreviewPosition()}
  else expandedView=null
  workspace.classList.toggle('preview-expanded',expanded)
  syncDrawerInteraction()
  const button=$('expandPreview')
  const label=expanded?'Leave full screen':'Full-screen preview'
  button.setAttribute('aria-pressed',expanded)
  button.setAttribute('aria-label',label)
  button.replaceChildren(interfaceIcon(expanded?Minimize2:Maximize2))
  button.title=label
  $('printFromPreview').hidden=!expanded||review.active
  if (expanded) {
    const page=Number($('previewPage').value)
    if (!review.keepsView) fitPreview(true)
    requestAnimationFrame(()=>navigatePreviewPage(page))
  } else if (previousView) {
    previewSizing=previousView.mode
    pickedZoom=previousView.picked
    setZoom(previousView.zoom,false)
    requestAnimationFrame(()=>{
      // The window may have changed since.
      fitAutomaticPreview()
      restorePreviewPosition(previousView.position)
    })
  }
}
/** Goes from writing on the pages to writing one question at a time, or back. The test and the cursor stay as they are. */
function setView(next,remember=true) {
  if (next===view || !finishEditing('view')) return false
  review.leave()
  keepCursor()
  closeSetupEditor()
  tidyPage(true)
  dismissExpandedPreview()
  const position=capturePreviewPosition()
  view=next
  if (remember) rememberWorkspace({view:next})
  previewSizing='default'
  drawerPosition=null
  layout.arrange()
  preview.setEditable(isWriting() && !isClean(),false)
  setWorkspaceMode('build')
  setPreviewVisibility(writingOnPage() || (preferences.previewVisible??false),false)
  applyPaneWidths()
  fitAutomaticPreview()
  paginator.layout()
  refreshStats()
  refreshToolbar()
  if (currentEntry()) selectQuestion(selectedId,true)
  else if (writingOnPage()) restorePreviewPosition(position)
  return true
}
const isClean=()=>cleanPreview.getAttribute('aria-pressed')==='true'
const layout=createViewLayout({
  isDocument:writingOnPage,setView,icon:interfaceIcon,remember:rememberWorkspace,preferences,
  inspectorChanged:()=>{applyPaneWidths();refitPreview()},inspectorShown:()=>refreshSelection(),
  arranged:onPages=>mathBar.arrange(onPages),
  hideSidebar:()=>actions.outline(),
  inSetup:()=>$('assessmentWorkspace').dataset.mode==='setup',leaveSetup:()=>leaveSetup(),closeSetup:()=>{closeSetupEditor();setWorkspaceMode('build')},
  isSetupOpen:()=>Boolean(setupEditor),
})
function dismissExpandedPreview() {
  previewExpanded(false)
  if (document.fullscreenElement===fullscreenWorkspace) document.exitFullscreen().catch(()=>{})
}
for (const button of document.querySelectorAll('[data-step]')) if (button.matches('button')) button.onclick=()=>{
  // Some browsers leave the focus where it was, and undo stays wherever that is.
  button.focus({preventScroll:true})
  if (!mathEditor.runHistory(button.dataset.step)) changeHistory(button.dataset.step)
}
$('expandPreview').onclick=()=>{
  if ($('assessmentWorkspace').classList.contains('preview-expanded')) dismissExpandedPreview()
  else {
    previewExpanded(true)
    fullscreenWorkspace.requestFullscreen?.().catch(()=>{})
  }
}
document.addEventListener('fullscreenchange',()=>{
  if (!document.fullscreenElement && !review.active) previewExpanded(false)
  if (!previewRequested) $('previewToggle').focus({preventScroll:true})
})
document.addEventListener('keydown',event=>{
  if (event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open]')&&
      $('assessmentWorkspace').classList.contains('preview-expanded')&&!document.fullscreenElement) {
    if (review.active) {returnFocus(review.leave());return}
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
$('printEditor').addEventListener('click',event=>{
  if (review.active) return
  if (writingOnPage()) {
    const mark=event.target.closest('.mark[data-qeid],.mark')
    const id=mark?.closest('[data-question-id]')?.dataset.questionId
    if (id && finishEditing('page')) pageMarks.edit(id)
    return
  }
  const setup=event.target.closest('[data-assessment-part]')?.dataset.assessmentPart
  if (!finishEditing('page')) return
  if (setup==='title'||setup==='instructions') {openSetupEditor(setup==='instructions'?'instructions':'title');return}
  const atom=event.target.closest('.mark,.working-space,.diagram,.equation-inline,.equation-block,img:not(.ProseMirror-separator)')
  const generated=atom?.dataset.qeid ? JSON.parse(atom.dataset.qeid) : ''
  const id=generated||event.target.closest('[data-question-id]')?.dataset.questionId
  if (!id) return
  if (atom?.classList.contains('mark')) {pageMarks.edit(id);return}
  const point=preview.view.posAtCoords({left:event.clientX,top:event.clientY})
  const {occurrence}=paginator.ownPlace(atom||event.target,atom?.matches('img')?'img:not(.ProseMirror-separator)':'.equation-inline,.equation-block')
  if (!selectQuestion(id,true)) return
  if (generated) focusQuestionProperty('height')
  else if (!atom) writeAt(id,point)
  else if (atom.classList.contains('diagram')) {if (previewAtom(atom,'diagram')) actions.graphicEdit()}
  else if (atom.classList.contains('working-space')) {if (previewAtom(atom,'workingSpace')) actions.workingEdit()}
  else if (atom.matches('img')) selectNth(['image'],occurrence)
  else if (selectNth(['equationInline','equationBlock'],occurrence)) mathEditor.open()
})
// The cursor goes to the letter that was pressed on the page.
function writeAt(id,point) {
  const at=point && placeInPrompt(preview.state.doc,point.pos,id,editor.state.doc)
  if (at===null || at===undefined) return
  editor.view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(at))).scrollIntoView())
}
const pageOverlay=createPageOverlay({
  isEditing:()=>previewRequested && !review.active && cleanPreview.getAttribute('aria-pressed')!=='true',finishEditing,getSelected:()=>selectedId,
})
const entryOnPage=id=>entries(active.assessment).find(({question})=>question.id===id)
// Selecting starts a new undo step, so a held arrow key selects only once.
const selectOnPage=id=>{if (selectedId!==id) selectQuestion(id)}
const pageSpace=createPageSpace({
  overlay:pageOverlay,getPaginator:()=>paginator,getZoom:()=>zoom/100,getSelected:()=>selectedId,
  getEntry:entryOnPage,getName:currentName,select:selectOnPage,
  finishEditing,openMenu:openMenuBelow,menuFor:spaceMenuFor,notify,icon:interfaceIcon,
  draw(draft) {
    drawOnPage(draft)
    showDraftSpace(draft)
  },
  // The first question is the one the teacher used. The others get the same space.
  saveSpace(questions,space,group=null) {
    pageDraft=null
    selectOnPage(questions[0].id)
    for (const question of questions) Object.assign(question,space)
    updateAssessment(group)
  },
  saveContent:saveOnPage,
})
function saveOnPage(question,content,group=null) {
  pageDraft=null
  selectOnPage(question.id)
  setPrompt(question,content)
  updateAssessment(group)
}
createPageResize({
  overlay:pageOverlay,getPaginator:()=>paginator,getZoom:()=>zoom/100,getEntry:entryOnPage,draw:drawOnPage,saveContent:saveOnPage,
})
const pageMarks=createPageMarks({
  overlay:pageOverlay,getEntry:entryOnPage,getName:currentName,select:selectOnPage,change:setQuestionMarks,restore:restoreQuestionMarks,
  // A question with parts adds them up, so Tab goes past it.
  getOrder:()=>entries(active.assessment).filter(({question})=>!question.children.length).map(({question})=>question.id),
})
// The question list has the same actions. Here one of them would only show the page that is already open.
/** @returns {[string,()=>void,boolean?][]} */
const actionsOnPage=entry=>{
  const {question,level}=entry
  const others=questionActionsFor(entry).filter(([label])=>label!=='Show on page'),edit=writingOnPage() ? [] : others.splice(0,1)
  return [...edit,['Change marks',()=>pageMarks.edit(question.id)],[level===1?'Add question below':'Add part below',()=>{selectOnPage(question.id);addQuestion(level)}],...others]
}
createPageMove({
  overlay:pageOverlay,getSelected:()=>selectedId,getEntry:entryOnPage,getName:currentName,previewMove,moveQuestion,
  nameAfter:move=>pathAfter(active.assessment,move),openMenu:openMenuBelow,actionsFor:actionsOnPage,icon:interfaceIcon,
})
$('printEditor').addEventListener('contextmenu',event=>{
  const entry=entryOnPage(event.target.closest('.question[data-question-id]')?.dataset.questionId)
  if (!entry || review.active) return
  event.preventDefault()
  openContextMenu(actionsOnPage(entry),event.clientX,event.clientY,pageOverlay.viewport)
})
onLayout(pageOverlay.refresh)

// ---- The pages as the place to write -------------------------------------------------------------------------------

/** What the tools over the page and the properties beside it are about. */
function kindOnPage() {
  if (!isWriting() || isClean()) return null
  const {view:{dom},state:{selection}}=preview,elementAt=pos=>{
    const {node}=preview.view.domAtPos(pos)
    return /** @type {any} */(node.nodeType===1 ? node : node.parentElement)
  }
  if (mathEditor.hasDraft()) {
    const node=dom.querySelector('.inline-equation-editor')
    return node ? {name:'equation',id:pageWriting.questionHere(),node} : null
  }
  if (wholeQuestion) return currentEntry() ? {name:'question',id:selectedId,whole:true} : null
  const edge=pageOverlay.chosen
  if (edge?.tool==='space' && !(selection instanceof NodeSelection))
    return {name:'space',id:edge.id,node:dom.querySelector(`.question[data-question-id="${CSS.escape(edge.id)}"]`)}
  const region=pageWriting.here(),id=pageWriting.questionHere()
  if (selection instanceof NodeSelection) {
    const node=preview.view.nodeDOM(selection.from)
    return node ? {name:selection.node.attrs.qeId?'space':'object',id,node} : null
  }
  if (!region) return null
  const line=elementAt(selection.from)
  if (preview.isActive('table')) return {name:'object',id,node:line.closest('.tableWrapper,table')}
  if (region.kind==='title') return {name:'title',id:null,node:line.closest('p,h1,h2,h3,h4')}
  if (region.kind==='section') return {name:'section',id:null,section:region.id,node:line.closest('h2')}
  if (!selection.empty) return {name:'words',id}
  return region.kind==='words' ? {name:'instructions',id:null,node:line.closest('p,h1,h2,h3,ul,ol')||line} : {name:'question',id}
}
/** Selects a question as one thing: it can be moved, copied or deleted with a key, and nothing is typed into it. */
function selectWhole(id) {
  if (!entryOnPage(id) || !finishEditing('question')) return false
  selectOnPage(id)
  tidyPage(true)
  preview.view.dom.blur()
  pageOverlay.viewport.focus({preventScroll:true})
  wholeQuestion=id
  pageContext.moved()
  refreshSelection()
  return true
}
/** Nothing is selected any more, so nothing is over the page. */
function deselect() {
  if (!finishEditing('page')) return
  tidyPage(true)
  wholeQuestion=null
  preview.view.dom.blur()
  pageOverlay.choose(null)
  pageContext.dismiss()
  refreshSelection()
}
function removeObject() {
  const kind=kindOnPage()
  if (kind?.name==='space') {
    const {question}=entryOnPage(kind.id)
    changeSpace(question,{work:'None',height:question.height})
  } else if (preview.isActive('table') && !(preview.state.selection instanceof NodeSelection)) preview.chain().focus().deleteTable().run()
  else preview.chain().focus().deleteSelection().run()
}
function removeTitleLine() {
  const region=pageWriting.here()
  if (region?.kind!=='title') return
  preview.view.dispatch(preview.state.tr.delete(region.from,region.to))
  deselect()
}
const sectionHere=()=>active.assessment.sections.find(section=>section.id===kindOnPage()?.section)
const partLayoutMenu=({question})=>{
  const {preset}=planSubquestions(question,active.assessment.subquestionDefaults)
  return [...layoutPresets.filter(([key])=>key!=='custom').map(([key,label])=>[label,()=>setPartLayout(question,key),false,preset===key]),
    ['Arrange parts…',()=>subquestionLayoutDialog(question)]]
}
const pageContext=createPageContext({
  overlay:pageOverlay,getEditor:()=>preview,isOn:()=>isWriting() && !isClean(),getKind:kindOnPage,getEntry:entryOnPage,getName:currentName,select:selectOnPage,
  finishEditing,icon:interfaceIcon,openMenu:openMenuBelow,spaceMenuFor,fillSpace:id=>pageSpace.fill(id),changeSpace,
  setMarks:setQuestionMarks,restoreMarks:restoreQuestionMarks,
  addPart(entry) {selectOnPage(entry.question.id);addQuestion(entry.level+1)},
  layoutMenuFor:partLayoutMenu,duplicate:duplicateQuestion,remove:entry=>applyQuestionDeletion(entry),
  move({question,items,section,parent},step) {
    const anchor=items[items.indexOf(question)+step]
    if (anchor) moveQuestion({id:question.id,sectionId:section.id,parentId:parent?.id??null,anchorId:anchor.id,side:step>0?'after':'before'})
  },
  moreFor:entry=>actionsOnPage(entry),
  settings:entry=>{selectOnPage(entry.question.id);layout.toggleInspector('selection')},
  objectSettings:()=>layout.toggleInspector('selection'),removeObject,
  titleSettings:()=>openSetupEditor('title'),sectionSettings:()=>{const section=sectionHere();if (section) sectionDialog(section)},removeLine:removeTitleLine,
  moreMaths:()=>mathBar.open(),fitOffer,makeItFit,
})
mathEditor.listen(pageContext.bar)
layout.share($('selectionTools'),pageContext.objectSlot)
layout.share($('equationActions'),pageContext.equationSlot)
layout.share($('equationMenu'),pageContext.equationSlot)
const mathBar=createMathBar({icon:interfaceIcon,remember:rememberWorkspace,preferences,listen:mathEditor.listen,changed:()=>refitPreview()})
const mountPageSettings=Object.assign(panel=>mountLayoutPanel(panel),{version:()=>JSON.stringify([active.id,active.page,active.assessment.printStyle])})
const pageInspector=createPageInspector({
  isShown:()=>writingOnPage() && layout.inspecting==='selection',getKind:()=>pageContext.dismissed ? null : kindOnPage(),getEntry:entryOnPage,getName:currentName,getEditor:()=>preview,
  icon:interfaceIcon,sides,rowHeights,settings:questionSettings,mountPage:mountPageSettings,openSetup:openSetupEditor,selectQuestion:selectWhole,select:selectOnPage,finishEditing,
  openMenu:openMenuBelow,spaceMenuFor,fillSpace:id=>pageSpace.fill(id),changeSpace,setMarks:setQuestionMarks,restoreMarks:restoreQuestionMarks,
  explainMarks:explainMarksIn,tableActions,runTable:command=>focusedChain()[command]().run(),sizeTable:size=>focusedChain().command(({tr})=>sizeTable(tr,size)).run(),
  editEquation:source=>mathEditor.open(null,null,null,source),editPicture:()=>chooseFile('image'),
})
/** The properties beside the pages follow the selection and every change to the test. */
function refreshSelection() {
  if (writingOnPage()) pageInspector.sync()
}
pageOverlay.viewport.addEventListener('keydown',event=>{
  if (event.target!==pageOverlay.viewport || event.defaultPrevented || !isWriting() || !wholeQuestion) return
  const entry=currentEntry(),command=onMac?event.metaKey:event.ctrlKey
  if (!entry) return
  const list=entries(active.assessment),at=list.findIndex(({question})=>question===entry.question)
  const step={ArrowDown:1,ArrowUp:-1}[event.key],{question}=entry
  if (event.key==='Escape') deselect()
  else if (['Backspace','Delete'].includes(event.key)) applyQuestionDeletion(entry)
  else if (command && event.key.toLowerCase()==='d') duplicateQuestion(entry)
  else if (command || event.ctrlKey) return
  else if (event.key==='Enter') {if (ensurePlace()) preview.view.focus()}
  else if (step && event.altKey) {
    const anchor=entry.items[entry.items.indexOf(question)+step]
    if (anchor) {
      moveQuestion({id:question.id,sectionId:entry.section.id,parentId:entry.parent?.id??null,anchorId:anchor.id,side:step>0?'after':'before'})
      selectWhole(question.id)
    }
  } else if (step) {
    const next=list[at+step]
    if (next) {
      selectWhole(next.question.id)
      preview.view.dom.querySelector(`.question[data-question-id="${CSS.escape(next.question.id)}"]`)?.scrollIntoView({block:'nearest'})
    }
  } else return
  event.preventDefault()
})
// The number of a question is a handle for all of it. The desk around the paper lets go of everything.
pageOverlay.viewport.addEventListener('pointerdown',()=>{if (writingOnPage()) showWorkspacePanel('editor')},true)
pageOverlay.viewport.addEventListener('click',event=>{
  const target=/** @type {any} */(event.target)
  if (!isWriting() || isClean() || pageOverlay.root.contains(target)) return
  const label=target.closest('.question-label')
  if (label) {selectWhole(label.closest('.question').dataset.questionId);return}
  if (!target.closest('#printEditor') && ![...$('sheets').children].some(sheet=>{
    const box=sheet.getBoundingClientRect()
    return event.clientX>=box.left && event.clientX<=box.right && event.clientY>=box.top && event.clientY<=box.bottom
  })) deselect()
})
const pageRunning=createPageRunning({
  overlay:pageOverlay,isOn:()=>isWriting() && !isClean(),getPage:()=>active.page,getFields:runningFields,getPaginator:()=>paginator,getZoom:()=>zoom/100,icon:interfaceIcon,finishEditing,
  // The settings of headers and footers show the same words, and would put back the ones they started with.
  started() {
    if (setupEditor==='running') closeSetupEditor()
    deselect()
  },
  save:(running,group)=>pageChanged({running},group),openSetup:key=>openSetupEditor('running',key),
})

/** What can go between two questions, or between two parts. */
function insertMenu({above,below,level}) {
  const before=above && entryOnPage(above),after=below && entryOnPage(below),near=before||after
  if (!near) return []
  const {items,section}=near,index=before ? items.indexOf(before.question)+1 : items.indexOf(after.question)
  const next=before ? items[index] : after.question
  const into=run=>()=>{
    if (!selectQuestion(near.question.id)) return
    if (!pageWriting.setCursor(near.question)) ensurePlace()
    run()
  }
  const pages=next ? [[next.breakBefore?'Do not start a new page here':'Start a new page here',()=>{next.breakBefore=!next.breakBefore;updateAssessment()}]] : []
  const own=level===1 ? [
    ['Question',()=>addQuestionAt(items,index)],
    ['Question with parts',()=>addQuestionAt(items,index,{group:true})],
    ['From the question bank…',()=>{selectOnPage(near.question.id);questionBankDialog()}],
    ['Section',()=>addSectionAt(section,index)],
    ...pages,
    ...(!before && section===active.assessment.sections[0] && !index ? [
      ...(printedTitle(active.assessment)==='' ? [['Test title',addTitleOnPage]] : []),
      ...(active.assessment.preface.some(block=>block.attrs?.qePart==='instructions') ? [] : [['Instructions for students',addInstructionsOnPage]]),
    ] : []),
  ] : [['Part',()=>addQuestionAt(items,index)],...pages]
  return [...own,'In '+currentName(near.question.id),
    ['Equation',into(()=>mathEditor.open())],['Picture…',into(actions.image)],['Table…',into(actions.table)],
    ['Graph or axes…',into(actions.plane)],['Answer space…',()=>{selectQuestion(near.question.id);pageContext.focusSpace()}]]
}
createPageInsert({
  overlay:pageOverlay,isOn:()=>isWriting() && !isClean(),icon:interfaceIcon,openMenu:openMenuBelow,menuFor:insertMenu,
  startsFor() {
    const rows=entries(active.assessment),only=rows.length===1 && rows[0].question
    if (rows.length && !(only && isPristineQuestion(only))) return null
    return {after:only ? only.id : null,choices:[
      ...(only ? [] : [['Add a question',()=>addQuestion()]]),
      ...(printedTitle(active.assessment)==='' ? [['Add a title',addTitleOnPage]] : []),
      ...(active.assessment.preface.some(block=>block.attrs?.qePart==='instructions') ? [] : [['Add instructions',addInstructionsOnPage]]),
      ...(library.questionBank?.length ? [['Question bank…',questionBankDialog]] : []),
      ['See an example test',actions.sample],['Open a saved copy…',actions.import],
    ]}
  },
})

// What is done to whole pages, from the list of them.
const pagesNow=()=>paginator.getSnapshot().pages
function goToPage(page) {
  showWorkspacePanel('editor')
  paginator.layout()
  navigatePreviewPage(page)
}
function changePages(run) {
  if (!finishEditing('page')) return
  tidyPage(true)
  paginator.layout()
  run(pagesNow())
}
const addPageAfter=page=>changePages(pages=>{
  const question=addPage(active.assessment,pages,page)
  pendingSectionId=null
  selectQuestion(question.id,true)
  updateAssessment()
})
const placePage=(from,to,side)=>changePages(pages=>{
  const before=pages.find(({page})=>page===from)?.questions[0]
  if (!movePage(active.assessment,pages,from,to,side)) return
  updateAssessment()
  paginator.layout()
  const now=pagesNow().find(({questions})=>questions.includes(before))?.page
  if (now) goToPage(now)
  notify(`Page ${from} is now page ${now||to}.`,{label:'Undo',run:()=>changeHistory('undo')})
})
const deletePage=page=>changePages(pages=>{
  const gone=removePage(active.assessment,pages,page)
  if (!gone.length) return notify('There is nothing on this page to delete.')
  if (!currentEntry()) {
    wholeQuestion=null
    selectedId=entries(active.assessment)[0]?.question.id||null
  }
  updateAssessment()
  deselect()
  notify(`Page ${page} deleted, with ${gone.length===1?'1 question':gone.length+' questions'}.`,{label:'Undo',run:()=>changeHistory('undo')})
})
/** @returns {[string,()=>void,boolean?][]} */
function actionsForPage(page) {
  const units=pageUnits(active.assessment,pagesNow()),at=unitOf(units,page),unit=units[at],first=unit?.roots[0]?.question
  const near=(index,end)=>units[index]?.pages.at(end)
  return [
    ['Add page after this',()=>addPageAfter(page)],
    ['Move up',()=>placePage(page,near(at-1,0),'before'),at<=0],
    ['Move down',()=>placePage(page,near(at+1,-1),'after'),at<0 || at===units.length-1],
    ...(first?.breakBefore ? [/** @type {[string,()=>void]} */(['Join to the page before',()=>{first.breakBefore=false;updateAssessment()}])] : []),
    ['Paper & margins…',()=>openSetupEditor('layout')],
    ['Edit header',()=>pageRunning.edit('header',page-1)],['Edit footer',()=>pageRunning.edit('footer',page-1)],
    [`Delete page`,()=>deletePage(page),!unit?.roots.length],
  ]
}
const pageList=createPageList({
  getAssessment:()=>active.assessment,getSnapshot:()=>paginator?.getSnapshot()||{pages:[],currentPage:1},goTo:goToPage,actionsFor:actionsForPage,openMenu:openMenuBelow,move:placePage,
  isShown:()=>writingOnPage() && !review.active,icon:interfaceIcon,
})
$('addPage').onclick=()=>addPageAfter(paginator.getSnapshot().pageCount)
$('sidebarAdd').onclick=()=>addQuestion()
onLayout(()=>{
  pageList.refresh()
  pageInspector.sync()
})
for (const divider of document.querySelectorAll('.panel-resize')) {
  const isOutline=divider.dataset.panel==='outline'
  const workspace=$('assessmentWorkspace')
  const direction=isOutline?1:-1
  const width=()=>currentPanes()[isOutline?'outline':'preview']
  // Returns the width to remember, already within what fits.
  const size=value=>{
    const total=workspace.clientWidth
    const panes=applyPaneWidths(currentPanes(isOutline?{outlineWidth:value}:{previewShare:value/total*100}))
    return isOutline?panes.outline:panes.preview/total*100
  }
  const finish=(value,position)=>{
    if (value!==undefined) rememberWorkspace({[isOutline?'outlineWidth':'previewShare']:value})
    applyPaneWidths()
    refitPreview(position)
  }
  divider.onpointerdown=event=>{
    divider.setPointerCapture(event.pointerId)
    const start=event.clientX,before=width(),position=capturePreviewPosition()
    let value
    draggingPanel=true
    divider.dataset.dragging=''
    const move=pointer=>{
      value=size(before+direction*(pointer.clientX-start))
      refitPreview(position)
    }
    divider.addEventListener('pointermove',move)
    divider.addEventListener('lostpointercapture',()=>{
      divider.removeEventListener('pointermove',move)
      draggingPanel=false
      delete divider.dataset.dragging
      finish(value,position)
      if (previewRequested) paginator.settings()
    },{once:true})
  }
  divider.onkeydown=event=>{
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return
    event.preventDefault()
    const position=capturePreviewPosition()
    finish(size(width()+direction*(event.key==='ArrowLeft'?-16:16)),position)
  }
}
window.addEventListener('resize',()=>{
  applyPaneWidths()
  refitPreview()
})
window.addEventListener('pagehide',()=>{
  mathEditor.finish({reason:'blur'})
  if (!pendingCommits) commitNow()
})
document.addEventListener('visibilitychange',()=>{if (document.hidden) persist()})

showDocument(active)
applyTheme()
applyTextSize()
applyPreferences()
if (transientDrafts.has(active)) focusWriting()
checkRoom()
if (library.damaged?.length) notify('Some saved tests could not be read. Choose My tests, then Open a test, to save them to a file.')
