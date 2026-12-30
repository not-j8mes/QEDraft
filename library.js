import {downloadFile,element,fileName} from './dom.js'
import {migrateAssessment,totals} from './authoring.js'
import {nativeFile} from './storage.js'

// My tests, templates, recently deleted tests and saved copies.
export function createLibrary({
  library,getDocument,openDialog,closeDialog,finishEditing,offerCommitted,addDocument,switchDocument,copyDocument,run,
  saveLibraryChange,questionText,marksText,notify,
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
  function chooseDocument(templatesOnly=false) {
    const content=element('div','test-library')
    const search=element('input')
    search.type='search'
    search.placeholder='Search by test name'
    search.setAttribute('aria-label','Search tests')
    const list=element('div','test-library-list')
    const current=library.documents.filter(item=>Boolean(item.template)===templatesOnly).sort((a,b)=>b.updated-a.updated)
    function render() {
      list.replaceChildren()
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
        row.onclick=()=>{
          if (item.template ? addDocument(copyDocument(item,item.title)) : item===getDocument()||switchDocument(item)) closeDialog()
        }
        list.append(row)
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
    search.hidden=!current.length
    content.append(search,list)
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
      downloadFile(nativeFile(getDocument()),fileName(getDocument().title,'.qedraft'))
      say('QEDraft file saved. Look in your Downloads folder. To open it again, choose My tests, then Open a saved copy.')
    }
    if (finishEditing()) save()
    else offerCommitted(save)
  }
  function recentlyDeleted() {
    const host=element('div','test-library-list')
    const note=element('p','','Tests you delete stay here until you remove them. They still take up room in this browser.')
    const showEmpty=()=>{
      if (!library.deleted?.length) note.textContent='Nothing here. Tests you delete stay here until you permanently remove them.'
    }
    host.append(note)
    showEmpty()
    for (const item of library.deleted||[]) {
      const row=element('div','test-library-row')
      const name=element('strong','',item.title)
      const restore=element('button','','Restore '+item.title)
      restore.type='button'
      restore.onclick=()=>{
        library.deleted=library.deleted.filter(test=>test!==item)
        library.documents.push(item)
        saveLibraryChange()
        showEmpty()
        const open=element('button','','Open '+item.title)
        open.type='button'
        open.onclick=()=>{if (switchDocument(item)) closeDialog()}
        name.textContent=`“${item.title}” is back in ${item.template?'your templates':'My tests'}.`
        name.setAttribute('role','status')
        restore.remove()
        remove.remove()
        if (!item.template) {row.append(open);open.focus()}
      }
      const remove=element('button','','Permanently remove…')
      remove.type='button'
      remove.onclick=()=>{
        closeDialog()
        openDialog('Permanently remove test',element('p','',`Permanently remove “${item.title}”?`),()=>{
          library.deleted=library.deleted.filter(test=>test!==item)
          saveLibraryChange()
        },'Delete')
      }
      row.append(name,restore,remove)
      host.append(row)
    }
    openDialog('Recently deleted',host,()=>{},'Done')
  }
  return {chooseDocument,downloadEditable,recentlyDeleted}
}
