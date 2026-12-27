import {$,element} from './dom.js'
import {prepareGraphic} from './graphics.js'
import {loadMath,mathRuntime} from './math-runtime.js'
import {canPrint,testIssues} from './review.js'
import {indexQuestions} from './question-order.js'

// Checks the finished pages and prints them.
export function createReviewPanel({
  getDocument,getPreview,getPaginator,previewShown,finishEditing,openDialog,closeDialog,showError,clearError,openIssue,
  navigatePreviewPage,setPreviewVisibility,previewExpanded,dismissExpandedPreview,setCleanPreview,fitPreview,syncOtherTabs,showPictures,continueNumbering,linkTotal,
}) {
  let reviewing=false, preparing=false, checked=false, assetIssue=''
  let previewBeforeReview=false, cleanBeforeReview=false
  // With room beside the page the checks stay open; otherwise they start as one line.
  const roomForChecks=matchMedia('(min-width: 901px)')
  const checks=$('pdfPreview').querySelector('.preview-review')
  roomForChecks.addEventListener('change',()=>{if (reviewing) {checks.open=roomForChecks.matches;if (!previewBeforeReview) fitPreview(true)}})
  function renderReviewSummary() {
    const host=$('reviewSummary')
    const assessment=getDocument().assessment
    if (!host||!assessment) return
    const pageCount=$('pageCount').textContent.replace('of ','')
    const validation=element('div','review-checks')
    host.replaceChildren(element('div','review-overview',`${pageCount} page${pageCount==='1'?'':'s'} · ${$('marksStatus').textContent}`),validation)
    const issues=testIssues(assessment)
    const broken=new Set()
    for (const image of $('printEditor').querySelectorAll('img[src]:not(.ProseMirror-separator)')) {
      if (image.complete && !image.naturalWidth) broken.add(image.closest('[data-question-id]')?.dataset.questionId)
    }
    const {rows:positions,byId}=indexQuestions(assessment)
    for (const id of broken) {
      const entry=byId.get(id)
      if (entry) issues.push({question:entry.question,reference:entry.path,kind:'image',message:'A picture could not be loaded.'})
    }
    const hidden=[...$('printEditor').querySelectorAll('img[data-remote-src]')].map(image=>image.closest('[data-question-id]')?.dataset.questionId)
    for (const id of new Set(hidden)) {
      const entry=byId.get(id)
      const count=hidden.filter(item=>item===id).length
      issues.push({question:entry?.question,reference:entry?entry.path:'Title or instructions',kind:'picture',
        message:count===1?'A picture from another website is hidden.':`${count} pictures from other websites are hidden.`})
    }
    issues.sort((a,b)=>positions.findIndex(item=>item.question===a.question)-positions.findIndex(item=>item.question===b.question))
    if (issues.length) validation.append(element('h3','','Items to check'))
    if (hidden.length) {
      const row=element('div','review-row')
      const show=element('button','secondary','Show pictures')
      show.onclick=showPictures
      row.append(element('span','','Hidden pictures print as an empty box. Showing them tells their websites you opened this test.'),show)
      validation.append(row)
    }
    for (const issue of issues) {
      const {question,setup,reference,kind,message,canContinue,canLink}=issue
      const row=element('div','review-row')
      const fix=element('button','secondary',kind==='empty'?'Add question':canContinue?'Continue numbering':kind==='total'?'Inspect':'Fix')
      if (!['empty','total'].includes(kind) && !canContinue) fix.setAttribute('aria-label','Fix '+reference+' '+kind)
      fix.onclick=()=>canContinue?continueNumbering(question):openIssue(issue)
      row.append(element('span','',reference+' · '+message),...(question||setup||kind==='empty'?[fix]:[]))
      if (canLink) {
        const link=element('button','secondary','Link to total')
        link.onclick=linkTotal
        row.append(link)
      }
      validation.append(row)
    }
    if (assetIssue) validation.append(element('p','',assetIssue))
    const splitRows=$('printEditor').querySelectorAll('.subquestion-row.pagination-wide').length
    if (splitRows) {
      validation.append(element('h3','','Layout suggestions'),
        element('p','',`${splitRows} row${splitRows===1?' continues':'s continue'} across pages.`))
    }
    const pagePositions=new Map()
    if (reviewing) [...$('sheets').children].forEach((sheet,index)=>{
      const ids=new Set([...sheet.querySelectorAll('[data-question-id]')].map(node=>node.dataset.questionId))
      for (const id of ids) {
        if (!pagePositions.has(id)) pagePositions.set(id,[])
        pagePositions.get(id).push(index+1)
      }
    })
    const continues=positions.filter(({question,parent})=>!parent && pagePositions.get(question.id)?.length>1)
    if (continues.length && !splitRows) validation.append(element('h3','','Layout suggestions'))
    for (const {path,question} of continues) {
      const page=pagePositions.get(question.id)[1]
      const row=element('div','review-row')
      const see=element('button','secondary','See page '+page)
      see.onclick=()=>navigatePreviewPage(page)
      row.append(element('span','',`${path} continues on page ${page}.`),see)
      validation.append(row)
    }
    const overflowing=reviewing?[...$('sheets').children].flatMap((sheet,index)=>{
      const content=sheet.querySelector('.print-content')
      return content && content.scrollWidth>content.clientWidth+2?[index+1]:[]
    }):[]
    if (overflowing.length) validation.append(element('p','','Check content width on page '+overflowing.join(', ')+'.'))
    const count=issues.length+(overflowing.length?1:0)+(assetIssue?1:0)
    $('reviewSummaryHeading').textContent='Marks and layout checks'+(!reviewing?'':!checked?' · Checking…':count?` · ${count} to check`:splitRows||continues.length?' · Suggestions':' · No problems')
    if (!issues.length&&!splitRows&&!continues.length&&!overflowing.length&&!assetIssue&&(checked||!reviewing)) validation.append(element('p','','No issues found.'))
  }
  function leaveReview() {
    if (!reviewing) return
    reviewing=false
    $('reviewActions').hidden=true
    $('previewHeading').textContent='Printed page'
    assetIssue=''
    checks.open=false
    $('pdfPreview').classList.remove('reviewing')
    $('expandPreview').hidden=false
    setCleanPreview(cleanBeforeReview)
    setPreviewVisibility(previewBeforeReview,false)
    dismissExpandedPreview()
    queueMicrotask(syncOtherTabs)
  }
  async function prepareReview() {
    const target=getDocument()
    const pending=[]
    getPreview().state.doc.descendants(node=>{
      if (!mathRuntime && ['equationInline','equationBlock'].includes(node.type.name)) pending.push(loadMath())
      if (node.type.name==='diagram') {
        const ready=prepareGraphic(node.attrs)
        if (ready) pending.push(ready)
      }
    })
    const assets=await Promise.allSettled([
      ...pending,
      ...[...$('printEditor').querySelectorAll('img[src]:not(.ProseMirror-separator)')].map(image=>image.decode()),
      document.fonts.ready,
    ])
    if (getDocument()!==target) return
    assetIssue=assets.some(result=>result.status==='rejected')?
      'Some images, equations or diagrams could not load. Check the printed pages before continuing.':''
    getPaginator().preparePrint()
    checked=true
    renderReviewSummary()
  }
  function setPreparing(value) {
    preparing=value
    // A title with no questions is not worth printing.
    $('reviewPrint').disabled=$('reviewPdf').disabled=value || !canPrint(getDocument().assessment)
    $('reviewPrint').textContent=value?'Preparing…':'Print'
    $('reviewProgress').textContent=value?'Preparing the printed pages…':''
    if (value) $('reviewActions').setAttribute('aria-busy','true')
    else $('reviewActions').removeAttribute('aria-busy')
  }
  async function openReview() {
    if (preparing || !finishEditing()) return
    if (!reviewing) {
      previewBeforeReview=previewShown()
      cleanBeforeReview=$('cleanPreview').getAttribute('aria-pressed')==='true'
    }
    reviewing=true
    setPreviewVisibility(true,false)
    previewExpanded(true)
    setCleanPreview(true)
    $('previewHeading').textContent='Review & print'
    $('printFromPreview').hidden=true
    $('reviewActions').hidden=false
    checks.open=roomForChecks.matches
    $('pdfPreview').classList.add('reviewing')
    $('expandPreview').hidden=true
    if (!previewBeforeReview) fitPreview(true)
    $('backToWriting').focus()
    checked=false
    setPreparing(true)
    renderReviewSummary()
    try {
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      await prepareReview()
      clearError('print')
    }
    catch {showError('The printed pages could not be prepared. Return to writing and try again.','print')}
    finally {setPreparing(false)}
  }
  async function print() {
    if (preparing || !finishEditing()) return
    setPreparing(true)
    try {
      await prepareReview()
      clearError('print')
      setPreparing(false)
      window.print()
    } catch {showError('The printed pages could not be prepared. Try again or download a backup.','print')}
    finally {setPreparing(false)}
  }
  function printWithInstructions(pdf) {
    const message=pdf
      ? 'In the print window, select Save as PDF as the destination or choose Save as PDF from the system PDF menu.'
      : 'In the print window, choose your printer and confirm. You can continue with any issues listed in review.'
    openDialog(pdf?'Save as PDF via Print':'Print test',element('p','',message),async()=>{
      closeDialog()
      await print()
      $('backToWriting').focus()
    },'Open print window')
  }
  return {
    open:openReview,leave:leaveReview,print:printWithInstructions,renderSummary:renderReviewSummary,
    get active(){return reviewing},
    get busy(){return reviewing || preparing},
    // A preview that was already open keeps the zoom the teacher chose.
    get keepsView(){return reviewing && previewBeforeReview},
  }
}
