import {downloadFile,element,fileName} from './dom.js'
import {migrateAssessment,totals} from './authoring.js'
import {nativeFile,nativeTooLarge} from './storage.js'

// My tests, templates, recently deleted tests and saved copies.
export function createLibrary({
  library,getDocument,openDialog,closeDialog,finishEditing,offerCommitted,addDocument,switchDocument,copyDocument,run,
  saveLibraryChange,sync,canOpen,questionText,marksText,notify,
}) {
  // An empty list says why it is empty and offers what to do next.
  function emptyState(message,...actions) {
    const empty=element('div','test-library-empty')
    const buttons=element('div','modal-tools')
    for (const [label,action] of actions) {
      const button=element('button','secondary',label)
      button.type='button'
      button.onclick=action
      buttons.append(button)
    }
    empty.append(element('p','',message),buttons)
    return empty
  }
  const leaveFor=action=>()=>{closeDialog();run(action)}
  function chooseDocument(templatesOnly=false,message='') {
    const content=element('div','test-library')
    const search=element('input')
    search.type='search'
    search.placeholder='Search by test name'
    search.setAttribute('aria-label','Search tests')
    const list=element('div','test-library-list')
    const documents=()=>library.documents.filter(item=>Boolean(item.template)===templatesOnly && canOpen(item)).sort((a,b)=>b.updated-a.updated)
    const changed=()=>{
      render()
      status.textContent='The library changed in another tab. Choose another item.'
      const next=list.querySelector('button')||document.getElementById('modalApply')
      next.focus()
    }
    const resolve=id=>sync() && documents().find(item=>item.id===id)
    const status=element('p','field-hint')
    status.setAttribute('role','status')
    function render() {
      list.replaceChildren()
      const current=documents()
      search.hidden=!current.length
      const matches=current.filter(item=>item.title.toLowerCase().includes(search.value.trim().toLowerCase()))
      for (const item of matches) {
        const assessment=item.assessment||migrateAssessment(item.doc)
        const questions=assessment.sections.flatMap(section=>section.questions)
        const row=element('button','test-library-row')
        row.type='button'
        const name=element('strong','',item.title)
        if (item===getDocument()) name.append(' ',element('em','test-open-now','Open now'))
        row.append(name,element('span','',
          new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(item.updated||0))+
          ' · '+questions.length+(questions.length===1?' question · ':' questions · ')+marksText(totals(assessment).total)))
        if (questions.length) row.append(element('span','',questionText(questions[0])))
        let copy
        row.onclick=async()=>{
          const live=resolve(item.id)
          if (!live) {changed();return}
          row.disabled=true
          try {
            if (live.template ? await addDocument(copy ??= copyDocument(live,live.title)) :
                live===getDocument() || await switchDocument(live)) {if (list.isConnected) closeDialog()}
          } finally {row.disabled=false}
        }
        if (templatesOnly) {
          const remove=element('button','secondary','Delete template…')
          remove.type='button'
          remove.setAttribute('aria-label','Delete template “'+item.title+'”…')
          remove.onclick=()=>{
            const live=resolve(item.id)
            if (!live) {changed();return}
            let staged=false
            closeDialog()
            openDialog('Delete template',element('p','',`Move “${live.title}” to Recently deleted?`),async()=>{
              if (!staged) {
                const template=resolve(item.id)
                if (!template) {closeDialog();chooseDocument(true,'The template list changed in another tab.');return false}
                library.documents=library.documents.filter(test=>test!==template)
                library.deleted=[...(library.deleted||[]),template]
                staged=true
              }
              return saveLibraryChange()
            },'Delete')
          }
          const controls=element('div','test-library-template')
          controls.append(row,remove)
          list.append(controls)
        } else list.append(row)
      }
      if (matches.length) return
      if (current.length) list.append(emptyState(`No ${templatesOnly?'templates':'tests'} match “${search.value.trim()}”.`,
        ['Clear search',()=>{search.value='';render();search.focus()}]))
      else if (templatesOnly) list.append(emptyState('No templates yet. Save a test as a template to start new tests from it.',
        ['Save this test as a template…',leaveFor('saveTemplate')]))
      else list.append(emptyState('No saved tests yet. A test is saved here as soon as you change it.',
        ['Start writing',()=>closeDialog()],['See an example test',leaveFor('sample')],['Open a saved copy…',leaveFor('import')]))
    }
    search.oninput=render
    status.textContent=message
    content.append(status,search,list)
    if (library.damaged?.length) {
      const count=library.damaged.length
      const note=element('div','test-library-damaged')
      const download=element('button','secondary','Save the unread '+(count===1?'test':'tests')+' to a file')
      download.type='button'
      download.onclick=()=>downloadFile(JSON.stringify(library.damaged,null,2),'qedraft-unreadable-tests.json')
      note.append(element('p','',count===1
        ? '1 saved test could not be read. It is still kept in this browser.'
        : count+' saved tests could not be read. They are still kept in this browser.'),download)
      content.append(note)
    }
    render()
    openDialog(templatesOnly?'Start from a template':'My tests',content,()=>{},'Done')
  }
  // The browser decides where the file goes, and that is nearly always Downloads. `say` is for an open dialog, which would cover the notice.
  function downloadEditable(say=message=>notify(message,null,10000)) {
    const save=()=>{
      const source=nativeFile(getDocument())
      downloadFile(source,fileName(getDocument().title,'.qedraft'))
      if (nativeTooLarge(source)) {say('Recovery file saved. It exceeds the 12 MB import limit.');return}
      say('QEDraft file saved. Look in your Downloads folder. To open it again, choose My tests, then Open a saved copy.')
    }
    if (finishEditing()) save()
    else offerCommitted(save)
  }
  function recentlyDeleted(message='') {
    const host=element('div','test-library-list')
    const status=element('p','field-hint',message)
    status.setAttribute('role','status')
    host.append(status)
    const resolve=item=>sync() && library.deleted?.find(test=>test.id===item.id && Boolean(test.template)===Boolean(item.template))
    const refresh=()=>{
      closeDialog()
      recentlyDeleted('Recently deleted changed in another tab.')
    }
    host.append(element('p','',library.deleted?.length
      ? 'Tests you delete stay here until you remove them. They still take up room in this browser.'
      : 'Nothing here. Tests you delete stay here until you permanently remove them.'))
    for (const item of library.deleted||[]) {
      const row=element('div','test-library-row')
      const name=element('strong','',item.title)
      const restore=element('button','','Restore '+item.title)
      const remove=element('button','','Permanently remove…')
      restore.type=remove.type='button'
      let staged=false
      restore.onclick=async()=>{
        if (!staged) {
          const live=resolve(item)
          if (!live) {refresh();return}
          library.deleted=library.deleted.filter(test=>test!==live)
          library.documents.push(live)
          staged=true
          remove.disabled=true
        }
        restore.disabled=true
        if (!await saveLibraryChange()) {restore.disabled=false;restore.focus();return}
        if (!host.isConnected) return
        name.textContent=`“${item.title}” is back in ${item.template?'your templates':'My tests'}.`
        name.setAttribute('role','status')
        restore.remove()
        remove.remove()
        if (!item.template) {
          const open=element('button','','Open '+item.title)
          open.type='button'
          open.onclick=async()=>{
            const live=sync() && library.documents.find(test=>test.id===item.id && !test.template)
            if (!live) {refresh();return}
            if (await switchDocument(live) && host.isConnected) closeDialog()
          }
          row.append(open)
          open.focus()
        } else {
          (host.querySelector('button')||document.getElementById('modalApply')).focus()
        }
      }
      remove.onclick=()=>{
        if (!resolve(item)) {refresh();return}
        closeDialog()
        let purged=false
        openDialog('Permanently remove test',element('p','',`Permanently remove “${item.title}”?`),()=>{
          if (!purged) {
            const live=resolve(item)
            if (!live) {refresh();return false}
            library.deleted=library.deleted.filter(test=>test!==live)
            purged=true
          }
          return saveLibraryChange()
        },'Delete')
      }
      row.append(name,restore,remove)
      host.append(row)
    }
    openDialog('Recently deleted',host,()=>{},'Done')
  }
  return {chooseDocument,downloadEditable,recentlyDeleted}
}
