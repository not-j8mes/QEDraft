import {$,actionButton,element} from './dom.js'
import {prepareGraphic} from './graphics.js'
import {loadMath,mathRuntime} from './math-runtime.js'
import {pageOf,printChecks} from './print-checks.js'
import {canPrint} from './review.js'

const longestWait=10_000
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
const pictures='img:not(.ProseMirror-separator)'
const mathItems='.equation-inline,.equation-block'

/**
 * Checks the finished pages and prints them. Nothing can be edited here, and only pages that were prepared from the
 * latest version of this test can be printed:
 *   idle → preparing → ready ⇄ printing, or preparing → failed.
 * Every request has a number. A slow one that finishes after a newer one, or after Review was left, changes nothing.
 * @param {any} options
 */
export function createReviewPanel({
  getDocument,getRevision,getPreview,getPaginator,captureView,restoreView,finishEditing,openDialog,closeDialog,openIssue,
  navigatePreviewPage,setPreviewVisibility,previewExpanded,setCleanPreview,fitPreview,syncOtherTabs,showPictures,continueNumbering,linkTotal,fitOffer,makeItFit,
  checksChanged,
}) {
  /** @type {'idle'|'preparing'|'ready'|'failed'|'printing'} */
  let state='idle'
  let token=0,view=null,verified=null,anchor=null,shownSummary='',recheckTimer,layoutRetries=0
  // With room beside the page the checks stay open; otherwise they start as one line.
  const roomForChecks=matchMedia('(min-width: 901px)')
  const checksPanel=$('pdfPreview').querySelector('.preview-review')
  const active=()=>state!=='idle'
  // A size the teacher chose stays. A page that only filled its small panel is fitted again, to all of the screen.
  const keepsView=()=>active() && view.shown && view.sizing==='manual'
  roomForChecks.addEventListener('change',()=>{if (active()) {checksPanel.open=roomForChecks.matches;if (!keepsView()) fitPreview(true)}})

  // The prepared pages still belong to this test, with every change in them.
  const fresh=()=>Boolean(verified) && verified.document===getDocument() && verified.edits===getRevision() &&
    verified.layout===getPaginator().getSnapshot().revision
  function checks(index) {
    const {assessment}=getDocument()
    if (!fresh()) return printChecks({assessment},index)
    return printChecks({assessment,snapshot:getPaginator().getSnapshot(),assets:verified.assets,edges:verified.edges},index)
  }
  function leaveTo(record,go) {
    anchor={document:getDocument(),questionId:record.questionId,page:record.page}
    leave()
    go()
  }
  // Renumbering and linking a total are finished here, and the pages are prepared again. Anything else is fixed in the test.
  const actionsFor=record=>{
    const {kind,reference,page,canContinue,canLink}=record
    const buttons=[]
    if (page && getPaginator().getSnapshot().pageCount>1) buttons.push(actionButton({label:'See page '+page,variant:'secondary',onClick:()=>navigatePreviewPage(page)}))
    if (canContinue) buttons.push(actionButton({label:'Continue numbering',variant:'secondary',onClick:()=>continueNumbering(record.questionId)}))
    else if (record.target || kind==='empty') {
      const fix=actionButton({label:kind==='empty'?'Add question':kind==='total'?'See the title':'Fix',variant:'secondary',onClick:()=>leaveTo(record,()=>openIssue(record))})
      if (fix.textContent==='Fix') fix.setAttribute('aria-label','Fix '+reference+' '+kind)
      buttons.push(fix)
    }
    if (record.tooTall && fitOffer(record.questionId)) buttons.push(actionButton({label:'Make it fit',variant:'secondary',onClick:()=>makeItFit(record.questionId)}))
    if (canLink) buttons.push(actionButton({label:'Correct the total…',variant:'secondary',onClick:linkTotal}))
    return buttons
  }
  const row=record=>{
    const item=element('div','review-row')
    const buttons=element('div','review-row-actions')
    buttons.append(...actionsFor(record))
    item.append(element('span','',record.reference+' · '+record.message),buttons)
    return item
  }
  function renderSummary(index) {
    const host=$('reviewSummary')
    const assessment=getDocument().assessment
    if (!host || !assessment) return
    const {pageCount}=getPaginator().getSnapshot()
    const records=checks(index)
    const finished=['ready','printing'].includes(state) && fresh()
    const signature=JSON.stringify([state==='printing'?'ready':state,finished,records,pageCount,$('marksStatus').textContent,getDocument().id])
    if (signature===shownSummary) return
    shownSummary=signature
    const list=element('div','review-checks')
    host.replaceChildren(element('div','review-overview',`${pageCount} page${pageCount===1?'':'s'} · ${$('marksStatus').textContent}`),list)
    const issues=records.filter(({severity})=>severity==='warning')
    const suggestions=records.filter(({severity})=>severity==='suggestion')
    if (issues.length) list.append(element('h3','','Items to check'))
    if (issues.some(({kind})=>kind==='hidden')) {
      const item=element('div','review-row')
      item.append(element('span','','Hidden pictures print as an empty box. Showing them tells their websites you opened this test.'),
        actionButton({label:'Show pictures',variant:'secondary',onClick:showPictures}))
      list.append(item)
    }
    list.append(...issues.map(row))
    if (suggestions.length) list.append(element('h3','','Layout suggestions'),...suggestions.map(row))
    $('reviewSummaryHeading').textContent='Checks before printing'+({idle:'',preparing:' · Checking…',failed:' · Not finished'}[state]??
      (!finished?' · Checking…':issues.length?` · ${issues.length} to check`:suggestions.length?' · Suggestions':' · No problems'))
    if (finished && !records.length) list.append(element('p','','This test is ready to print.'))
    else if (state==='idle') list.append(element('p','field-hint','Review & print also checks pictures and page layout.'))
  }
  function setState(next) {
    state=next
    const preparing=state==='preparing'
    // A title with no questions is not worth printing.
    $('reviewPrint').disabled=$('reviewPdf').disabled=state!=='ready' || !canPrint(getDocument().assessment)
    $('reviewPrint').textContent=preparing?'Preparing…':'Print'
    $('reviewProgress').textContent=preparing?'Preparing the printed pages…':''
    if (preparing) $('reviewActions').setAttribute('aria-busy','true')
    else $('reviewActions').removeAttribute('aria-busy')
    $('reviewFailure').textContent=state==='failed'?'The pages could not be prepared. A picture or symbol may still be loading.':''
    $('reviewRetry').hidden=state!=='failed'
    renderSummary()
    checksChanged()
  }
  // Waits for everything a page can show, then lists what is hidden or did not arrive.
  async function gather(live) {
    const preview=getPreview(),{ownPlace}=getPaginator()
    const host=preview.view.dom
    const graphs=[]
    let math=null
    preview.state.doc.descendants(node=>{
      if (!mathRuntime && ['equationInline','equationBlock'].includes(node.type.name)) math ??= loadMath()
      if (node.type.name==='diagram') graphs.push(prepareGraphic(node.attrs))
    })
    await frame()
    await math
    await Promise.allSettled(graphs)
    await frame()
    if (!live()) return []
    const failed=new Set()
    await Promise.all([...host.querySelectorAll(pictures)].map(image=>{
      if (!image.hasAttribute('src') || image.dataset.remoteSrc) return null
      return image.decode().catch(()=>failed.add(image))
    }))
    await document.fonts.ready
    if (!live()) return []
    const list=(type,selector,wrong)=>[...host.querySelectorAll(selector)].filter(wrong).map(item=>({type,...ownPlace(item,selector)}))
    return [
      ...list('hidden',pictures,image=>image.dataset.remoteSrc),
      ...list('picture',pictures,image=>failed.has(image)),
      ...list('diagram','.diagram',diagram=>!diagram.querySelector('svg')),
      ...list('math',mathItems,item=>item.getAttribute('aria-label')!=='Equation: ' && !item.querySelector('.ML__latex')),
    ]
  }
  async function prepare() {
    clearTimeout(recheckTimer)
    const request={token:++token,document:getDocument(),edits:getRevision()}
    const live=()=>request.token===token && active() && getDocument()===request.document && getRevision()===request.edits
    verified=null
    setState('preparing')
    let timer
    try {
      const assets=await Promise.race([gather(live),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('Preparing the pages took too long.')),longestWait)
      })])
      if (!live()) return
      const paginator=getPaginator()
      paginator.preparePrint()
      verified={document:request.document,edits:request.edits,layout:paginator.getSnapshot().revision,assets,edges:paginator.findEdges()}
      setState('ready')
      returnToAnchor()
    } catch (error) {
      if (!live()) return
      console.error(error)
      setState('failed')
    } finally {clearTimeout(timer)}
  }
  // After a fix, shows the same question again, wherever it is now.
  function returnToAnchor() {
    if (!anchor) return
    const {document:owner,questionId,page}=anchor
    anchor=null
    if (owner!==getDocument()) return
    const snapshot=getPaginator().getSnapshot()
    const near=Math.min(page||1,snapshot.pageCount)
    navigatePreviewPage(snapshot.pages[near-1]?.questions.includes(questionId) ? near : pageOf(snapshot,questionId) || near)
  }
  function open() {
    if (!finishEditing()) return
    if (!active()) {
      view=captureView()
      state='preparing'
      layoutRetries=0
      setPreviewVisibility(true,false)
      previewExpanded(true)
      setCleanPreview(true)
      $('cleanPreview').disabled=true
      $('previewHeading').textContent='Review & print'
      $('printFromPreview').hidden=true
      $('reviewActions').hidden=false
      $('printInstructions').hidden=false
      checksPanel.open=roomForChecks.matches
      $('pdfPreview').classList.add('reviewing')
      $('expandPreview').hidden=true
      if (!keepsView()) fitPreview(true)
      $('backToWriting').focus()
    }
    return prepare()
  }
  // Puts the screen back the way it was. The result says what had focus before Review.
  function leave() {
    if (!active()) return null
    token++
    clearTimeout(recheckTimer)
    verified=null
    const before=view
    setState('idle')
    view=null
    $('reviewActions').hidden=true
    $('printInstructions').hidden=true
    $('previewHeading').textContent='Printed page'
    checksPanel.open=false
    $('pdfPreview').classList.remove('reviewing')
    $('expandPreview').hidden=false
    $('cleanPreview').disabled=false
    restoreView(before)
    queueMicrotask(syncOtherTabs)
    return before.opener
  }
  // Something changed while the pages were on screen, such as the name of the test.
  function changed() {
    if (!active()) return
    token++
    layoutRetries=0
    clearTimeout(recheckTimer)
    setState('preparing')
    recheckTimer=setTimeout(prepare,250)
  }
  // A font or picture that arrived late can move the pages. A few tries are enough for them to settle.
  function layoutChanged() {
    if (state==='ready' && !fresh() && layoutRetries++<3) prepare()
    else renderSummary()
  }
  function send(button) {
    if (state!=='ready' || !fresh()) return
    setState('printing')
    try {window.print()}
    finally {
      // Leaving or changing the test while the print window was open has already moved on.
      if (active() && verified) {
        setState('ready')
        button.focus()
      }
    }
  }
  function print(button) {
    if (state!=='ready' || !canPrint(getDocument().assessment) || !finishEditing()) return
    if (!fresh()) {prepare();return}
    const warnings=checks().filter(({severity})=>severity==='warning')
    if (!warnings.length) {send(button);return}
    const body=element('div','dialog-fields')
    const list=element('ul','print-warnings')
    list.append(...warnings.map(record=>{
      const item=element('li')
      item.append(element('span','',record.reference+' · '+record.message))
      if (record.target) {
        const fix=actionButton({label:'Fix',variant:'secondary',onClick:()=>{closeDialog();leaveTo(record,()=>openIssue(record))}})
        fix.setAttribute('aria-label','Fix '+record.reference+' '+record.kind)
        item.append(fix)
      }
      return item
    }))
    body.append(list)
    openDialog(warnings.length===1?'Print with 1 item to check?':`Print with ${warnings.length} items to check?`,body,()=>{
      closeDialog()
      send(button)
    },'Print anyway')
  }
  return {
    open,leave,print,retry:()=>{if (state==='failed') prepare()},changed,layoutChanged,renderSummary,checks,
    get active(){return active()},
    get keepsView(){return keepsView()},
  }
}
