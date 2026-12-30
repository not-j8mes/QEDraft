import {$,element,markField,plainMessage} from './dom.js'

export function createDialogs({getEditor,finishEditing}) {
  const dialog=$('modalBackdrop')
  const form=$('modalForm')
  const applyButton=$('modalApply')
  let apply, selection, opener, menuTrigger, menuOpened, wrongField, generation=0

  function clearError() {
    $('formError')?.remove()
    if (wrongField) markField(wrongField)
    wrongField=null
  }
  function showError(error) {
    const field=error.field
    const input=typeof field==='string'?form.querySelector(`[name="${field}"]`):field
    if (input) {
      wrongField=input
      const note=markField(input,plainMessage(error))
      note.setAttribute('role','alert')
      const group=input.closest('details')
      if (group) group.open=true
      input.focus()
      note.scrollIntoView({block:'nearest'})
      return
    }
    const message=element('div','',plainMessage(error))
    message.id='formError'
    message.setAttribute('role','alert')
    $('modalBody').append(message)
    message.scrollIntoView({block:'nearest'})
  }

  // `focus` picks the control to start on. Otherwise that is the first field, then the safe button.
  function open(title,content,onApply,button='Apply',focus='') {
    if (!finishEditing()) return
    generation++
    wrongField=null
    menuOpened=Boolean(menuTrigger)
    opener=menuTrigger||document.activeElement
    menuTrigger=null
    selection=getEditor().state.selection
    $('modalTitle').textContent=title
    $('modalBody').replaceChildren(content)
    applyButton.textContent=button
    applyButton.classList.toggle('primary',button!=='Delete')
    applyButton.classList.toggle('destructive',button==='Delete')
    applyButton.disabled=false
    applyButton.removeAttribute('aria-busy')
    $('modalCancel').hidden=button==='Done'
    apply=onApply
    dialog.showModal()
    const body=$('modalBody')
    const fields=[...body.querySelectorAll('input,select,textarea,[contenteditable="true"]')]
    const first=(focus && body.querySelector(focus)) || fields.find(field=>!field.disabled && field.checkVisibility()) ||
      ($('modalCancel').hidden?applyButton:$('modalCancel'))
    first.focus()
  }

  function close(cancel=false) {
    generation++
    dialog.close()
    if (cancel && opener?.isConnected && !opener.disabled && opener.getClientRects().length) opener.focus()
    else getEditor().view.focus()
  }

  form.addEventListener('submit',async event=>{
    event.preventDefault()
    if (applyButton.disabled) return
    clearError()
    const opened=generation
    let waiting=false
    try {
      let result=apply(new FormData(form))
      if (result?.then) {
        waiting=true
        applyButton.disabled=true
        applyButton.setAttribute('aria-busy','true')
        result=await result
      }
      if (result!==false && dialog.open && opened===generation) close(menuOpened && applyButton.textContent==='Done')
    } catch (error) {
      if (opened!==generation || !dialog.open) return
      showError(error)
    } finally {
      if (waiting && opened===generation) {
        applyButton.disabled=false
        applyButton.removeAttribute('aria-busy')
      }
    }
  })
  // An error about one field stays until that field is changed.
  form.addEventListener('input',event=>{if (event.target===wrongField) clearError()})
  $('modalClose').onclick=$('modalCancel').onclick=()=>close(true)
  dialog.addEventListener('cancel',event=>{event.preventDefault();close(true)})

  return {dialog,open,close,
    rememberTrigger(trigger) {menuTrigger=trigger;queueMicrotask(()=>{menuTrigger=null})},
    // After the dialog moves to another question, closing should land there, not where it was opened.
    returnToEditor() {opener=null},
    value:name=>form.elements.namedItem(name).value,get selection(){return selection}}
}
