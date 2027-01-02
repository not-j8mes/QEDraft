// The windows that open over the page.
import {$,control,downloadFile,element,fileName,markField,plainMessage} from './dom.js'
import {icon} from './icons.js'
import {openMenu} from './menu.js'
import {choice,tool} from './parts.js'
import {check} from '../model/check.js'
import {clean,newId,readFile,writeFile} from '../model/file.js'
import {
  changeTest,daysKept,eraseTest,listBank,listTemplates,listTests,removeFromBank,removeTemplate,saveTemplate,saveTest,saveToBank,
} from '../model/store.js'
import {foundIn,goToMatch,lookFor,nearest,replaceAll,replaceOne} from '../find.js'
import {addQuestions,find,mainQuestion,wordsOf} from '../edit/structure.js'
import {scopeNames} from '../shortcuts.js'
import {openFileImporter,openImporter} from './importer.js'

const counted=(number,name)=>`${number} ${name}${number===1?'':'s'}`
/** @param {{title:string,content:any,className?:string,actions?:{label:string,primary?:boolean,danger?:boolean,icon?:string,run:()=>any}[],closed?:()=>void}} options */
function openDialog({title,content,className='',actions=[],closed}) {
  const before=/** @type {HTMLElement} */(document.activeElement),dialog=element('dialog','dialog '+className),form=element('form'),head=element('header'),body=element('div','dialog-body'),foot=element('footer')
  const name=element('h2','',title),shut=tool({label:'Close',icon:'close',run:()=>close()})
  name.id='dialog-'+newId()
  dialog.setAttribute('aria-labelledby',name.id)
  head.append(name,shut)
  body.append(...[content].flat())
  form.append(head,body)
  const buttons=actions.map(action=>{
    const made=element('button',action.danger ? 'danger-button' : action.primary ? 'primary-button' : 'plain-button',action.label)
    made.type=action.primary || action.danger ? 'submit' : 'button'
    if (action.icon) made.prepend(icon(action.icon))
    if (made.type==='button') made.onclick=()=>run(action,made)
    return made
  })
  if (buttons.length) {foot.append(...buttons);form.append(foot)}
  dialog.append(form)
  document.body.append(dialog)
  function close() {
    if (!dialog.isConnected) return
    dialog.close()
    // What it still has to say goes on in the window behind it.
    const behind=[...document.querySelectorAll('dialog[open]')].at(-1)||$('app')
    behind.append(...dialog.querySelectorAll(':scope > .notices, :scope > .errors'))
    dialog.remove()
    if (before?.isConnected) before.focus({preventScroll:true})
    closed?.()
  }
  async function run(action,button) {
    body.querySelector('.form-error')?.remove()
    button.disabled=true
    try {if (await action.run()!==false) close()} catch (error) {
      const note=element('p','form-error',plainMessage(error))
      note.setAttribute('role','alert')
      body.append(note)
      note.scrollIntoView({block:'nearest'})
    } finally {button.disabled=false}
  }
  form.onsubmit=event=>{
    event.preventDefault()
    const at=actions.findIndex(action=>action.primary || action.danger)
    if (at>=0) run(actions[at],buttons[at])
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()})
  dialog.addEventListener('pointerdown',event=>{if (event.target===dialog) close()})
  dialog.showModal()
  ;/** @type {any} */(body.querySelector('[autofocus],input:not([type=checkbox]),select,textarea')||buttons.at(-1)||shut).focus()
  return {dialog,body,close}
}
const when=time=>{
  const date=new Date(time),today=new Date()
  return date.toDateString()===today.toDateString() ? 'Today, '+date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}) :
    date.toLocaleDateString(undefined,{month:'short',day:'numeric',...(date.getFullYear()===today.getFullYear()?{}:{year:'numeric'})})
}

/** @param {any} app */
export function createDialogs(app) {
  const {editor}=app
  const guarded=run=>async(...args)=>{try {return await run(...args)} catch (error) {app.fail(plainMessage(error))}}
  const searchBox=(label,input)=>{const box=element('label','search-box');input.type='search';input.placeholder=label;input.setAttribute('aria-label',label);box.append(icon('search'),input);return box}

  /** Asks for one line of words. */
  const ask=({title,label,value='',button='Save',run})=>{
    const field=control({key:'name',label,value}),input=field.querySelector('input')
    input.maxLength=200
    openDialog({title,className:'small',content:field,actions:[{label:'Cancel',run:()=>{}},{label:button,primary:true,run:()=>{
      const text=input.value.trim()
      if (!text) {markField(input,'Give it a name.');input.focus();return false}
      return run(text)
    }}]})
    input.select()
  }
  const confirm=({title,text,button='Delete',run})=>openDialog({title,className:'small',content:element('p','',text),actions:[{label:'Cancel',run:()=>{}},{label:button,danger:true,run}]})

  // My tests ---------------------------------------------------------------------
  async function library(start='tests') {
    await app.save()
    let shown=start,tests=[],templates=[],query=''
    const search=element('input','search'),list=element('div','rows'),note=hintLine()
    const tabs=choice('Show',[{value:'tests',label:'My tests'},{value:'templates',label:'Templates'},{value:'deleted',label:'Recently deleted'}],value=>{shown=value;draw()},'tabs')
    const fresh=tool({label:'New test',icon:'plus',text:true,className:'outlined',run:guarded(async()=>{opened.close();await app.newTest();app.focus()})})
    const bring=tool({label:'Open a file',icon:'upload',text:true,className:'outlined',run:()=>app.pickTest(()=>opened.close())})
    const taken=tool({label:'Import Word or PDF',icon:'file-text',text:true,className:'outlined',run:()=>app.pickTest(()=>opened.close(),documents)})
    const top=element('div','dialog-tools')
    top.append(tabs,searchBox('Search by name',search),fresh,bring,taken)
    search.oninput=()=>{query=search.value.trim().toLowerCase();draw()}
    const opened=openDialog({title:'My tests',className:'large',content:[top,list,note]})
    search.focus()
    const again=async()=>{[tests,templates]=await Promise.all([listTests(),listTemplates()]);draw()}
    const copyOf=async item=>{
      const test=clean({...item.test,id:'',title:item.title+' (copy)',updated:Date.now()})
      await saveTest(test,0)
      await again()
    }
    function row(item) {
      const open=element('button','row-open'),line=element('div','row'),now=item.id===app.id
      open.type='button'
      open.append(icon(shown==='templates'?'copy':'file-text'),element('b','',item.title),element('span','row-note',now ? 'Open now' : ''),
        element('span','row-note',`${counted(item.questions,'question')}, ${counted(item.marks,'mark')}`),element('span','row-note row-date',shown==='deleted' ? `Deleted ${when(item.deleted)}` : shown==='templates' ? '' : when(item.updated)))
      const actions=[]
      if (shown==='deleted') {
        open.disabled=true
        actions.push(tool({label:'Put back',icon:'restore',text:true,className:'outlined',run:guarded(async()=>{await changeTest(item.id,old=>({...old,deleted:null}));await again()})}),
          tool({label:'Delete for good',icon:'trash',run:()=>confirm({title:'Delete for good?',text:`“${item.title}” cannot be put back after this.`,run:async()=>{await eraseTest(item.id);await again()}})}))
      } else if (shown==='templates') {
        open.onclick=guarded(async()=>{opened.close();await app.open(clean({...item.test,id:'',title:item.title}),{unsaved:true});app.focus()})
        actions.push(tool({label:'Delete this template',icon:'trash',run:()=>confirm({title:'Delete this template?',text:`“${item.title}” will be deleted. Tests made from it stay.`,run:async()=>{await removeTemplate(item.id);await again()}})}))
      } else {
        open.onclick=guarded(async()=>{opened.close();if (!now) await app.openSaved(item.id);app.focus()})
        const more=tool({label:`${item.title} actions`,icon:'more',run:()=>openMenu(more,[
          {label:'Rename',icon:'edit',run:()=>ask({title:'Rename this test',label:'Name',value:item.title,run:async title=>{
            if (now) {app.change({title});await app.save()} else await changeTest(item.id,old=>({...old,title,test:{...old.test,title}}))
            await again()
          }})},
          {label:'Make a copy',icon:'duplicate',run:guarded(()=>copyOf(item))},
          {label:'Download',icon:'download',run:()=>downloadFile(writeFile(item.test),fileName(item.title,'.qedraft'))},{line:true},
          {label:'Delete',icon:'trash',danger:true,run:guarded(async()=>{
            if (now) app.forget()
            await changeTest(item.id,old=>({...old,deleted:Date.now()}))
            if (now) await app.newTest()
            await again()
            app.notify(`“${item.title}” was deleted. It stays in Recently deleted for ${daysKept} days.`)
          })},
        ],{side:'end',keyboard:true})})
        actions.push(more)
      }
      line.append(open,...actions)
      return line
    }
    function draw() {
      tabs.show(shown)
      const all=shown==='templates' ? templates : tests.filter(item=>Boolean(item.deleted)===(shown==='deleted')),found=all.filter(item=>item.title.toLowerCase().includes(query))
      list.replaceChildren(...found.map(row))
      note.textContent=found.length ? shown==='deleted' ? `Tests stay here for ${daysKept} days.` : shown==='tests' ? 'Tests are kept in this browser, on this computer. Download the ones you want to keep safe or share.' : '' :
        query ? 'No name has these words.' : {tests:'There are no saved tests yet. What you write is saved as you go.',templates:'Save a test as a template from Export, and start new tests from it here.',deleted:'Nothing was deleted.'}[shown]
    }
    draw()
    await again()
  }
  const hintLine=()=>element('p','quiet-note')

  // The question bank ----------------------------------------------------------------
  async function bank() {
    app.equations.finish()
    let items=[],query=''
    const selected=new Map(),after=mainQuestion(editor.state),facts=app.facts.questions.get(after)
    const insertion=facts ? `After question ${facts.label.replace(/[.)]$/,'')}` : 'At the end of the test'
    const search=element('input','search'),list=element('div','rows'),note=hintLine(),top=element('div','dialog-tools'),summary=element('div','bank-selection')
    summary.setAttribute('role','status')
    const keep=tool({label:'Save the question I am in',icon:'plus',text:true,className:'outlined',run:()=>{const id=app.question()?.node.attrs.id;if (id) toBank(id,again)}})
    keep.disabled=!app.question()
    top.append(searchBox('Search by words or category',search),keep)
    search.oninput=()=>{query=search.value.trim().toLowerCase();draw()}
    const insert=tool({label:'Insert selected questions',text:true,className:'primary',run:()=>insertSet([...selected.values()])})
    const clear=tool({label:'Clear selection',text:true,run:()=>{selected.clear();draw()}})
    const controls=element('div','dialog-tools')
    controls.append(insert,clear)
    const opened=openDialog({title:'Question bank',className:'large',content:[top,summary,controls,list,note]})
    search.focus()
    function insertSet(chosen) {
      const nodes=chosen.map(item=>editor.schema.nodeFromJSON(item.node))
      // Close before moving the caret, so dialog focus restoration cannot steal it.
      opened.close()
      const ids=addQuestions(editor,nodes,{after})
      if (!ids.length) return
      app.reveal(ids.at(-1))
      app.focus()
      app.notify(`${counted(ids.length,'question')} added.`,{label:'Undo',run:app.undo})
    }
    const again=async()=>{
      items=await listBank()
      for (const id of selected.keys()) if (!items.some(item=>item.id===id)) selected.delete(id)
      draw()
    }
    function row(item) {
      const line=element('div','row'),open=element('button','row-open bank-row'),face=element('div','bank-face sheet-text'),check=element('input'),label=element('label','bank-check'),order=element('span','bank-order')
      check.type='checkbox'
      check.checked=selected.has(item.id)
      check.setAttribute('aria-label','Select '+(item.words||'question'))
      const at=[...selected.keys()].indexOf(item.id)
      order.textContent=at<0 ? '' : String(at+1)
      order.setAttribute('aria-label',at<0 ? 'Not selected' : `Selection order ${at+1}`)
      label.append(check,order)
      check.onchange=()=>{
        if (check.checked) selected.set(item.id,item)
        else selected.delete(item.id)
        // Keep the checkbox focused after the list is redrawn.
        draw(item.id)
      }
      open.type='button'
      open.title='Add this question to the test'
      const facts=item.marks ? counted(item.marks,'mark') : 'No marks'
      app.drawQuestion(face,item.node)
      open.append(face,element('span','row-note',[item.category,facts].filter(Boolean).join(', ')))
      open.onclick=()=>insertSet([item])
      line.dataset.bankId=item.id
      line.append(label,open,tool({label:'Delete from the bank',icon:'trash',run:()=>confirm({title:'Delete from the bank?',text:'Tests that have this question keep it.',run:async()=>{await removeFromBank(item.id);await again()}})}))
      return line
    }
    function draw(focusId='') {
      const found=items.filter(item=>`${item.words} ${item.category}`.toLowerCase().includes(query))
      list.replaceChildren(...found.map(row))
      insert.disabled=clear.disabled=!selected.size
      const marks=Number([...selected.values()].reduce((sum,item)=>sum+(item.marks||0),0).toFixed(6))
      summary.replaceChildren(element('p','',`${insertion}. ${counted(selected.size,'question')} selected · ${counted(marks,'mark')}.`))
      if (selected.size) {
        const order=element('ol','bank-selected-order')
        for (const item of selected.values()) order.append(element('li','',item.words||'Question'))
        summary.append(order)
      }
      note.textContent=found.length ? 'Press a question to add it immediately, or select several and insert them in selection order. Selections stay when searching.' : query ? 'No question has these words.' : 'The bank is empty. Save a question here to use it in other tests.'
      if (focusId) [...list.children].find(line=>/** @type {HTMLElement} */(line).dataset.bankId===focusId)?.querySelector('input')?.focus({preventScroll:true})
    }
    await again()
  }
  const toBank=guarded(async(id,then)=>{
    const place=find(editor.state.doc,id),facts=app.facts.questions.get(id)
    if (!place) return
    await saveToBank({id:newId(),added:Date.now(),node:place.node.toJSON(),words:wordsOf(place.node)+' '+place.node.textContent,category:place.node.attrs.category,marks:facts?.marks||0})
    app.notify('Saved in the question bank.',{label:'Open the bank',run:bank})
    await then?.()
  })

  // Review and print --------------------------------------------------------------------
  function review() {
    app.equations.finish()
    app.setMode('document')
    const pages=app.quietly(()=>app.pages.snapshot.pages.map(page=>app.pages.copyPage(page.number))),{pages:all,overflows}=app.pages.snapshot
    const problems=check(editor.state.doc,overflows),shown=element('div','review-pages'),side=element('div','review-side'),content=element('div','review')
    shown.append(...pages.map((page,index)=>{
      const sheet=element('div','review-page'),hold=element('div','review-sheet')
      page.inert=true
      hold.append(page)
      hold.style.aspectRatio=`${app.pages.size.width} / ${app.pages.size.height}`
      sheet.append(hold,element('span','',`Page ${index+1}`))
      return sheet
    }))
    const facts=element('p','review-facts',[counted(all.length,'page'),counted(app.facts.count,'question'),counted(app.facts.total,'mark')].join(', ')),list=element('ul','problems')
    const state=element('h3','',problems.length ? counted(problems.length,'thing')+' to look at' : 'Ready to print')
    state.prepend(icon(problems.length ? 'alert' : 'done'))
    state.classList.toggle('good',!problems.length)
    list.append(...problems.map(item=>{
      const line=element('li'),show=element('button','link-button','Show')
      show.type='button'
      show.setAttribute('aria-label','Show: '+item.text)
      show.onclick=()=>{opened.close();if (item.id && app.hasQuestion(item.id)) app.goTo(item.id);else {app.reveal(item.pos);app.focus()}}
      line.append(element('span','',item.text),show)
      return line
    }))
    const print=element('button','primary-button','Print'),hint=element('p','quiet-note','To save a PDF, choose “Save as PDF” in the print window. Set margins to “None” or “Default” and scale to 100%.')
    print.type='button'
    print.prepend(icon('print'))
    print.onclick=()=>window.print()
    const others=element('div','review-others')
    others.append(tool({label:'Word document',icon:'file-text',text:true,className:'outlined',run:()=>app.exportWord()}),tool({label:'QEDraft file',icon:'file-down',text:true,className:'outlined',run:()=>app.download()}))
    side.append(facts,state,list,print,hint,element('h3','','Save a copy'),others)
    content.append(shown,side)
    const opened=openDialog({title:'Review and print',className:'full',content})
    const fit=()=>{for (const hold of shown.querySelectorAll('.review-sheet')) hold.firstElementChild.style.transform=`scale(${hold.clientWidth/app.pages.size.width})`}
    const sizes=new ResizeObserver(fit)
    sizes.observe(shown)
    fit()
    print.focus()
  }

  // Settings, keys and templates --------------------------------------------------------
  function settings() {
    const {settings:now}=app,rows=element('div','dialog-fields')
    const pick=(label,options,name)=>{
      const host=element('div','setting'),buttons=choice(label,options,value=>{app.keepSettings({[name]:value});buttons.show(value)})
      buttons.show(now[name])
      host.append(element('span','',label),buttons)
      return host
    }
    const spelling=control({key:'spelling',label:'Check spelling',type:'checkbox',value:now.spelling})
    spelling.classList.add('check')
    spelling.querySelector('input').onchange=event=>app.keepSettings({spelling:event.target.checked})
    rows.append(pick('Colors',[{value:'system',label:'As on this computer',icon:'system',text:true},{value:'light',label:'Light',icon:'light',text:true},{value:'dark',label:'Dark',icon:'dark',text:true}],'theme'),
      pick('Size of the buttons and words',[{value:'normal',label:'Normal'},{value:'large',label:'Large'},{value:'largest',label:'Largest'}],'textSize'),
      pick('Measurements',[{value:'in',label:'Inches'},{value:'cm',label:'Centimeters'}],'unit'),spelling,
      element('p','quiet-note','These are for this browser. They do not change your tests, and the page always prints black on white.'))
    openDialog({title:'Settings',className:'medium',content:rows})
  }
  function shortcuts() {
    const host=element('div','keys'),groups=new Map()
    for (const item of app.keys.list) groups.set(item.scope,[...groups.get(item.scope)||[],item])
    for (const [scope,items] of groups) {
      const part=element('section'),rows=element('dl')
      for (const item of items) {
        const keys=element('dd')
        keys.append(...app.keys.texts(item.id).map(text=>element('kbd','',text)))
        rows.append(element('dt','',item.label),keys)
      }
      part.append(element('h3','',scopeNames[scope]),rows)
      host.append(part)
    }
    openDialog({title:'Keyboard shortcuts',className:'large',content:host})
  }
  const askTemplate=()=>ask({title:'Save as a template',label:'Name',value:app.title,run:async title=>{
    const test=app.snapshot()
    await saveTemplate({id:newId(),title,test:{...test,title},questions:app.facts.count,marks:app.facts.total})
    app.notify('The template is in My tests, under Templates.',{label:'Show',run:()=>library('templates')})
  }})

  // Find and replace, above the page ------------------------------------------------------
  const finder=$('find'),words=element('input'),other=element('input'),count=element('span','find-count')
  words.setAttribute('aria-label','Find')
  words.placeholder='Find'
  other.setAttribute('aria-label','Replace with')
  other.placeholder='Replace with'
  const goBy=by=>{
    const {at,matches}=foundIn(editor.state)
    if (!matches.length) return
    lookFor(editor,words.value,at+by)
    const match=goToMatch(editor)
    if (match) app.reveal(match.from)
  }
  const look=()=>{
    lookFor(editor,words.value,nearest(editor,words.value))
    const match=foundIn(editor.state).matches[foundIn(editor.state).at]
    if (match) app.reveal(match.from)
  }
  const closeFind=()=>{finder.hidden=true;lookFor(editor,'');app.focus()}
  const replace=tool({label:'Replace',text:true,className:'outlined',run:()=>{if (replaceOne(editor,other.value)) goBy(0)}})
  const every=tool({label:'Replace all',text:true,className:'outlined',run:()=>{const number=replaceAll(editor,other.value);app.notify(number ? `${counted(number,'place')} changed.` : 'Nothing was found.',number ? {label:'Undo',run:app.undo} : undefined)}})
  finder.append(words,count,tool({label:'Previous',icon:'chevron-up',run:()=>goBy(-1)}),tool({label:'Next',icon:'chevron-down',run:()=>goBy(1)}),other,replace,every,tool({label:'Close',icon:'close',run:closeFind}))
  words.oninput=look
  finder.addEventListener('keydown',event=>{
    if (event.key==='Escape') {event.preventDefault();closeFind()}
    if (event.key==='Enter') {event.preventDefault();if (event.target===other) replace.click();else goBy(event.shiftKey?-1:1)}
  })
  app.on('update',()=>{
    if (finder.hidden) return
    const {matches,at}=foundIn(editor.state)
    count.textContent=!words.value ? '' : matches.length ? `${at+1} of ${matches.length}` : 'Nothing found'
    replace.disabled=every.disabled=!matches.length
  })
  function findWords() {
    const {state}=editor,selected=state.doc.textBetween(state.selection.from,state.selection.to,' ').trim()
    app.equations.finish()
    app.setMode('document')
    finder.hidden=false
    if (selected && selected.length<80 && !app.question()?.node.eq(state.selection.node)) words.value=selected
    words.focus()
    words.select()
    look()
  }

  /** Opens a test from a file. */
  const documents='.docx,.doc,.pdf'
  app.pickTest=(then,kinds='.qedraft,application/json,'+documents)=>{
    const input=element('input')
    input.type='file'
    input.accept=kinds
    input.onchange=()=>{if (input.files[0]) {then?.();app.openFile(input.files[0])}}
    input.click()
  }
  app.openFile=guarded(async file=>{
    if (/\.(docx?|pdf)$/i.test(file.name) || /pdf|msword|wordprocessing/.test(file.type)) return openFileImporter(app,openDialog,file)
    const test=readFile(await file.text())
    await app.open(test,{unsaved:true})
    app.notify(`“${test.title}” was opened.`)
  })
  const importer=guarded(async(given='')=>openImporter(app,openDialog,given))
  return {importer,importFile:()=>app.pickTest(null,documents),library:guarded(library),bank:guarded(bank),toBank,review,settings,shortcuts,saveTemplate:askTemplate,find:findWords,confirm,ask}
}
