import {$,element} from './dom.js'

const textOf=node=>node.type==='text' ? node.text : (node.content||[]).map(textOf).join('')
const heading=assessment=>assessment.preface?.find(node=>node.type==='heading' && node.attrs?.qePart!=='instructions')
const designed=assessment=>{
  const design=assessment.titleDesign
  return design && !design.legacyPreface ? design.items.find(item=>item.key==='assessmentTitle') : null
}

// The heading students see. It is separate from the name the test is saved under.
// Returns null when an older test has title lines typed by hand, because any of them could be the title.
export function printedTitle(assessment) {
  const item=designed(assessment)
  if (item) return item.enabled ? String(item.value||'').trim() : ''
  const block=heading(assessment)
  const title=(block ? textOf(block) : assessment.titleFields?.assessmentTitle||'').trim()
  const typed=assessment.preface?.some(node=>node.attrs?.qePart!=='instructions' && textOf(node).trim())
  return title || (typed ? null : '')
}
export const unnamed=title=>/^Untitled (test|assessment)\b/.test(title)

// Keeps the saved name, the page title and the printed heading in step, asking before either is changed to match.
export function createTestName({getDocument,titleDesign,applyTitleDesign,updateAssessment,openTitleSettings,saveSoon,notify}) {
  function show() {
    const {title}=getDocument()
    $('docName').value=title
    document.title=title
  }
  function rename(title) {
    getDocument().title=title
    show()
    saveSoon()
  }
  function print(title) {
    const {assessment}=getDocument()
    if (designed(assessment)) {
      const design=titleDesign()
      Object.assign(design.items.find(item=>item.key==='assessmentTitle'),{value:title,enabled:true})
      applyTitleDesign(design)
      return
    }
    const block=heading(assessment)
    if (!block) {openTitleSettings();return}
    // Older tests keep their own heading block, so only its words change.
    let first=block
    while (first?.content?.length) first=first.content[0]
    block.content=[{...(first?.type==='text'?first:{type:'text'}),text:title}]
    if (assessment.titleFields?.assessmentTitle) assessment.titleFields.assessmentTitle=title
    updateAssessment()
  }
  // Both names changed separately: say so once, with one click to match them.
  function offerPrinted() {
    const {title,assessment}=getDocument()
    const printed=printedTitle(assessment)
    if (unnamed(title) || printed===title) return
    if (printed===null) {
      notify('This test has its own printed title lines, which keep their wording.',{label:'Check them',run:openTitleSettings},12000)
      return
    }
    notify(printed ? `The printed title is still “${printed}”.` : 'This name is not printed on the test.',
      {label:printed?'Change it to match':'Print it as the title',run:()=>print(title)},12000)
  }
  function titleChanged(previous) {
    const {title,assessment}=getDocument()
    const printed=printedTitle(assessment)
    if (!printed || printed===title) return
    if (unnamed(title) || title===previous) rename(printed)
    else notify(`This test is still saved as “${title}”.`,{label:'Rename it to match',run:()=>rename(printed)},12000)
  }
  // Shown in the title settings for as long as the two differ.
  function matchNote(refresh,addTitle) {
    const note=element('div','title-match')
    note.setAttribute('role','status')
    note.update=()=>{
      const {title,assessment}=getDocument()
      const printed=printedTitle(assessment)
      const names=JSON.stringify([title,printed])
      // Redrawing between press and release would swallow a click on these buttons.
      if (note.dataset.names===names) return
      note.dataset.names=names
      note.hidden=printed===title || printed===null
      if (note.hidden) return
      const button=(label,run)=>{
        const item=element('button','secondary',label)
        item.type='button'
        item.onclick=()=>{run();refresh()}
        return item
      }
      if (!printed && unnamed(title)) {
        const add=element('button','secondary','Add a title')
        add.type='button'
        add.onclick=addTitle
        note.replaceChildren(element('p','','This test prints without a title.'),add)
        return
      }
      note.replaceChildren(element('p','',`This test is saved as “${title}”. `+(printed?`It prints as “${printed}”.`:'It prints without a title.')),
        ...(printed?[button('Rename the test to match',()=>rename(printed))]:[]),
        ...(unnamed(title)?[]:[button('Print the saved name',()=>print(title))]))
    }
    note.update()
    return note
  }
  return {show,rename,offerPrinted,titleChanged,matchNote}
}
