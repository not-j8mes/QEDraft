// The two ways to write a test share their controls. Writing on the pages puts them around the pages, and writing one
// question at a time puts them around that question. This file moves them, and looks after the sidebar and the properties.
import {Columns2,PanelLeftOpen,Plus,Redo2,Sigma,SlidersHorizontal,Undo2,X,RectangleVertical} from 'lucide'
import {$} from './dom.js'
import {compactWidth} from './workspace-layout.js'

const sidebarRange=[190,420]
const railWidth=60
/** How wide the properties are, with larger text taken into account by the style sheet. */
const inspectorWidth=304
const clamp=(value,least,most)=>Math.max(least,Math.min(most,value))

/** @param {any} options */
export function createViewLayout({isDocument,setView,icon,remember,preferences,inspectorChanged,inspectorShown,arranged,hideSidebar,inSetup,leaveSetup,closeSetup,isSetupOpen}) {
  const workspace=$('assessmentWorkspace'),shell=workspace.closest('.app-shell'),inspector=$('inspector')
  const switches=[...document.querySelectorAll('.view-switch [data-view]')]
  const tabs=[$('pagesHeading'),$('questionsHeading')]
  /** @type {'pages'|'questions'} */
  let tab=preferences.sidebarTab==='questions' ? 'questions' : 'pages'
  /** @type {'selection'|'test'} */
  let inspecting='selection'
  const chosen=()=>isDocument() ? tab : 'questions'

  // Where each shared control goes while the pages are written on. A mark is left where it came from.
  const bar=$('editorCommands')
  const moves=[
    [bar,$('documentCommands')],[$('assessmentSettingsList'),$('inspectorTest')],[$('setupPanel'),$('inspectorTest')],
    [document.querySelector('.preview-controls'),$('statusView')],[$('questionSettings'),$('inspectorSelection')],
  ].map(([node,host])=>{
    const home=document.createComment('')
    node.before(home)
    return {node,host,home}
  })
  /** Adds a control that both ways to write use, in different places. */
  function share(node,host) {
    const home=document.createComment('')
    node.before(home)
    moves.push({node,host,home})
  }
  const insertGroup=bar.querySelector('.editor-insert-group'),textTools=$('textTools')
  function arrange() {
    const onPages=isDocument()
    shell.dataset.view=workspace.dataset.view=onPages?'document':'question'
    for (const button of switches) button.setAttribute('aria-pressed',String(button.dataset.view===workspace.dataset.view))
    for (const {node,host,home} of moves) {
      if (onPages && node.parentNode!==host) host.append(node)
      else if (!onPages && node.parentNode===host) home.after(node)
    }
    // Letters come first over a document, and equations first over a single question.
    if (onPages) bar.insertBefore(textTools,insertGroup)
    else bar.insertBefore(textTools,$('formatToggle'))
    $('documentBar').hidden=$('sidebarRail').hidden=!onPages
    $('pagesHeading').hidden=!onPages
    inspector.hidden=!onPages || !preferences.inspector
    arranged(onPages)
    showTabs()
    showInspecting()
  }
  /** Shows the list that the sidebar is on. */
  function showTabs() {
    const settings=!isDocument() && inSetup(),now=chosen()
    tabs.forEach(button=>{
      const on=!settings && button.id===now+'Heading'
      button.setAttribute('aria-selected',String(on))
      button.tabIndex=on || settings && button===tabs[1] ? 0 : -1
    })
    $('pagesList').hidden=settings || now!=='pages'
    $('questionsList').hidden=settings || now!=='questions'
    $('assessmentSettingsList').hidden=isDocument() ? isSetupOpen() : !settings
  }
  function openTab(next) {
    if (!isDocument()) {
      if (inSetup()) leaveSetup()
      return
    }
    tab=next
    remember({sidebarTab:next})
    showTabs()
  }
  tabs.forEach((button,index)=>{
    button.onclick=()=>openTab(index?'questions':'pages')
    button.addEventListener('keydown',event=>{
      const shown=tabs.filter(item=>!item.hidden),last=shown.length-1,at=shown.indexOf(button)
      const next={ArrowLeft:at?at-1:last,ArrowRight:at===last?0:at+1,Home:0,End:last}[event.key]
      if (next===undefined) return
      event.preventDefault()
      shown[next].focus()
      if (isDocument()) shown[next].click()
    })
  })

  function showInspecting() {
    const open=!inspector.hidden,test=inspecting==='test'
    $('inspectSelection').setAttribute('aria-selected',String(!test))
    $('inspectTest').setAttribute('aria-selected',String(test))
    $('inspectSelection').tabIndex=test?-1:0
    $('inspectTest').tabIndex=test?0:-1
    $('inspectorSelection').hidden=test
    $('inspectorTest').hidden=!test
    $('inspectorToggle').setAttribute('aria-expanded',String(open && !test))
    if (isDocument()) $('assessmentSettings').setAttribute('aria-expanded',String(open && test))
    shell.classList.toggle('inspector-open',open)
    if (open && !test) inspectorShown()
  }
  /** Opens the properties at what is selected, or at the settings of the whole test. */
  function showInspector(what=inspecting) {
    const opened=inspector.hidden
    if (what==='selection' && inspecting==='test' && isSetupOpen()) closeSetup()
    inspecting=what
    inspector.hidden=false
    showInspecting()
    showTabs()
    if (opened) {
      remember({inspector:true})
      inspectorChanged()
    }
  }
  function hideInspector() {
    if (inspector.hidden) return
    const inside=inspector.contains(document.activeElement)
    if (isSetupOpen()) closeSetup()
    inspector.hidden=true
    remember({inspector:false})
    showInspecting()
    inspectorChanged()
    if (inside) $(inspecting==='test'?'assessmentSettings':'inspectorToggle').focus({preventScroll:true})
  }
  const toggleInspector=what=>{
    if (!inspector.hidden && inspecting===what) hideInspector()
    else showInspector(what)
  }
  $('inspectorToggle').onclick=()=>toggleInspector('selection')
  $('closeInspector').onclick=hideInspector
  $('inspectSelection').onclick=()=>showInspector('selection')
  $('inspectTest').onclick=()=>showInspector('test')
  for (const button of [$('inspectSelection'),$('inspectTest')]) button.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return
    event.preventDefault()
    const other=$(button.id==='inspectTest'?'inspectSelection':'inspectTest')
    other.click()
    other.focus()
  })
  for (const button of switches) button.onclick=()=>setView(button.dataset.view)
  $('openSidebar').onclick=$('compactPages').onclick=hideSidebar

  for (const [id,glyph,size] of /** @type {[string,any,number][]} */([['topUndo',Undo2,17],['topRedo',Redo2,17],['openSidebar',PanelLeftOpen,17],
    ['closeInspector',X,16],['onePage',RectangleVertical,16],['twoPages',Columns2,16]])) $(id).replaceChildren(icon(glyph,size))
  for (const [id,glyph] of /** @type {[string,any][]} */([['mathBarToggle',Sigma],['inspectorToggle',SlidersHorizontal],['addPage',Plus],['sidebarAdd',Plus]])) $(id).prepend(icon(glyph,16))

  return {
    arrange,share,showTabs,openTab,showInspector,hideInspector,toggleInspector,
    get inspecting() {return inspector.hidden ? null : inspecting},
    /** The widths of the sidebar and the pages, in the same words as the other way to write. */
    panes({outlineOpen,outlineWidth}) {
      const width=workspace.clientWidth,compact=width<=compactWidth
      const scale=parseFloat(getComputedStyle(document.documentElement).fontSize)/16
      const most=Math.max(sidebarRange[0],Math.min(sidebarRange[1],width*.4))
      const outline=outlineOpen ? clamp(outlineWidth??clamp(width*.17,228,272)*scale,sidebarRange[0],most) : 0
      const side=compact ? 0 : (outlineOpen?outline:railWidth)+(inspector.hidden?0:inspectorWidth*scale)
      return {compact,outline:compact?Math.min(320,width-48):outline,editor:0,preview:width-side,outlineRange:[sidebarRange[0],most],previewRange:[0,width]}
    },
  }
}
