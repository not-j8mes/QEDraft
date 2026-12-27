import {$,element} from './dom.js'

export function createDialogs({getEditor,finishEditing}) {
  const dialog=$('modalBackdrop')
  const form=$('modalForm')
  const applyButton=$('modalApply')
  let apply, selection, opener, generation=0

  function open(title,content,onApply,button='Apply') {
    if (!finishEditing()) return
    generation++
    opener=document.activeElement
    selection=getEditor().state.selection
    $('modalTitle').textContent=title
    $('modalBody').replaceChildren(content)
    applyButton.textContent=button
    applyButton.classList.toggle('primary',button!=='Delete')
    applyButton.classList.toggle('destructive',button==='Delete')
    applyButton.disabled=false
    $('modalCancel').hidden=button==='Done'
    apply=onApply
    dialog.showModal()
  }

  function close(cancel=false) {
    generation++
    dialog.close()
    if (cancel && opener?.isConnected && opener.getClientRects().length) opener.focus()
    else getEditor().view.focus()
  }

  form.addEventListener('submit',async event=>{
    event.preventDefault()
    if (applyButton.disabled) return
    $('formError')?.remove()
    const opened=generation
    try {
      let result=apply(new FormData(form))
      if (result?.then) {
        applyButton.disabled=true
        result=await result
      }
      if (result!==false && dialog.open && opened===generation) close()
    } catch (error) {
      if (opened!==generation || !dialog.open) return
      const message=element('div','',error.message)
      message.id='formError'
      message.setAttribute('role','alert')
      $('modalBody').append(message)
    } finally {
      if (opened===generation) applyButton.disabled=false
    }
  })
  $('modalClose').onclick=$('modalCancel').onclick=()=>close(true)
  dialog.addEventListener('cancel',event=>{event.preventDefault();close(true)})

  return {dialog,open,close,
    // After the dialog moves to another question, closing should land there, not where it was opened.
    returnToEditor() {opener=null},
    value:name=>form.elements.namedItem(name).value,get selection(){return selection}}
}
