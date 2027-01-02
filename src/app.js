// The test that is open, and everything that happens to it as a whole: writing in it, saving it and opening another one.
import {Editor} from '@tiptap/core'
import {EditorState,NodeSelection,Selection} from '@tiptap/pm/state'
import {redoDepth,undoDepth} from '@tiptap/pm/history'
import {addQuestion,current,find,insertBlock,mainQuestion} from './edit/structure.js'
import {setQuiet,Writing} from './edit/writing.js'
import {Found} from './find.js'
import {pictureSource} from './images.js'
import {createEquations,Equations} from './math/equations.js'
import {clean,defaultPage,defaultStyle,freshTest,fromDoc,newId,toDoc} from './model/file.js'
import {extensions} from './model/schema.js'
import {Changed,clearUnsaved,keepUnsaved,readSettings,readTest,saveTest,takeUnsaved,writeSettings} from './model/store.js'
import {drawBand} from './page/bands.js'
import {createPages,Layout} from './page/layout.js'
import {Facts,factsOf,views} from './page/views.js'
import {plainMessage} from './ui/dom.js'
import {endPress} from './ui/press.js'

/** @param {{element:HTMLElement,canvas:HTMLElement,stage:HTMLElement,scaled:HTMLElement,sheets:HTMLElement,bands:HTMLElement,print:HTMLElement}} parts */
export function createApp(parts) {
  const listeners=new Map(),settings=readSettings()
  let working=''
  let id=newId(),revision=0,dirty=false,saving=null,timer=0,frame=0,example=false
  /** @type {{kind:string,message:string}} */
  let saved={kind:'new',message:'Not changed yet'}
  const emit=(name,value)=>{for (const run of listeners.get(name)||[]) run(value)}
  /** @type {any} */
  const app={
    settings,
    on(name,run) {listeners.set(name,[...listeners.get(name)||[],run])},
    emit,
    notify:(_message,_action)=>{},
    fail:(_message,_again)=>{},
    isTool:_target=>false,
  }

  const editor=new Editor({
    element:parts.element,
    extensions:[...extensions(views),Facts,Layout,Equations,Found,Writing.configure({
      addPicture:(file,at)=>app.addPicture(file,at),
      droppedPictures:count=>app.notify(`${count===1?'A picture was':count+' pictures were'} left out. Copy ${count===1?'it':'each one'} by itself and paste it.`),
      openMath:(pos,options)=>app.equations.openAt(pos,options),
      pageBreak:()=>app.pageBreak(),
      editMarks:id=>app.emit('marks',id),
      pasted:event=>app.emit('pasted',event),
    })],
    content:null,enableInputRules:false,injectCSS:true,
    editorProps:{attributes:{class:'page-text','aria-label':'Test','aria-multiline':'true',role:'textbox',spellcheck:String(settings.spelling)}},
    parseOptions:{preserveWhitespace:'full'},
  })
  app.editor=editor
  const attrs=()=>editor.state.doc.attrs
  Object.defineProperties(app,{
    id:{get:()=>id},
    title:{get:()=>attrs().title},
    page:{get:()=>attrs().page||defaultPage()},
    style:{get:()=>attrs().style||defaultStyle()},
    facts:{get:()=>factsOf(editor.state)},
    saved:{get:()=>saved},
    dirty:{get:()=>dirty},
  })
  app.pages=createPages({...parts,editor,getTest:()=>app,drawBand:(...args)=>drawBand(app,...args),changed:snapshot=>emit('pages',snapshot)})
  app.equations=createEquations({editor,changed:()=>refresh(),isTool:target=>app.isTool(target),
    failed:(message,again)=>app.fail(message,again)})

  // Everything around the page is drawn once for all that happened in a frame.
  function refresh() {if (!frame) frame=requestAnimationFrame(()=>{frame=0;emit('update')})}
  app.refresh=refresh
  editor.on('transaction',({transaction})=>{
    if (transaction.docChanged) {
      app.pages.schedule()
      if (!transaction.getMeta('loading')) changed()
      emit('doc')
    }
    refresh()
    // The properties are about another question at once, and not a frame later.
    const {selection}=editor.state,now=(current(editor.state)?.node.attrs.id||'')+(selection instanceof NodeSelection ? ' '+selection.node.type.name+selection.from : '')
    if (now!==working) {working=now;emit('selection')}
  })
  editor.on('focus',refresh)
  editor.on('blur',refresh)

  // Saving -------------------------------------------------------------------
  const channel='BroadcastChannel' in globalThis ? new BroadcastChannel('qedraft') : null
  const show=(kind,message)=>{saved={kind,message};emit('saved',saved)}
  function changed() {
    dirty=true
    example=false
    if (saved.kind!=='error') show('saving','Saving…')
    clearTimeout(timer)
    timer=window.setTimeout(save,700)
  }
  app.snapshot=()=>fromDoc(editor.state.doc,id)
  async function save() {
    clearTimeout(timer)
    if (saving) {await saving;return dirty ? save() : undefined}
    if (!dirty) return
    dirty=false
    const test=app.snapshot()
    saving=(async()=>{
      try {
        revision=await saveTest(test,revision)
        clearUnsaved()
        settings.last=id
        writeSettings(settings)
        try {sessionStorage.setItem('qedraft-open',id)} catch {}
        channel?.postMessage({id,revision})
        if (!dirty) show('saved','Saved in this browser')
      } catch (error) {
        dirty=true
        if (error instanceof Changed) {
          // Another window saved this test first. Both versions stay.
          id=newId()
          revision=0
          change({title:app.title.replace(/ \(this window\)$/,'')+' (this window)'})
          app.notify('This test was also changed in another window, so this version is now a test of its own.')
        } else {
          console.error(error)
          show('error',error?.name==='QuotaExceededError' ? 'Not saved: this browser has no room left' : 'Not saved')
          app.fail('This test could not be saved in this browser. Download a copy of it to be safe.',save)
        }
      }
    })()
    await saving
    saving=null
  }
  app.save=save
  const leaving=()=>{if (dirty) {keepUnsaved(app.snapshot(),revision);save()}}
  addEventListener('pagehide',leaving)
  document.addEventListener('visibilitychange',()=>{if (document.visibilityState==='hidden') leaving()})
  if (channel) channel.onmessage=async({data})=>{
    if (data.id!==id || dirty || saving || data.revision<=revision) return
    const found=await readTest(id)
    if (!found || dirty) return
    load(found.test,{revision:found.revision,stay:true})
    app.notify('This test was changed in another window, and this is the newest version.')
  }

  /** Changes the name, the page setup or the style of the test. */
  function change(next) {
    const {state}=editor,tr=state.tr
    for (const [name,value] of Object.entries(next)) {
      const old=app[name],merged=typeof value==='object' ? {...old,...value} : value
      if (JSON.stringify(old)!==JSON.stringify(merged)) tr.setDocAttribute(name,merged)
    }
    if (tr.docChanged) editor.view.dispatch(tr)
  }
  app.change=change

  // Opening ------------------------------------------------------------------
  function load(test,{revision:known=0,stay=false,unsaved=false}={}) {
    endPress()
    app.equations.finish()
    const doc=editor.schema.nodeFromJSON(toDoc(test).toJSON()),at=stay ? Math.min(editor.state.selection.from,doc.content.size) : 0
    id=test.id
    revision=known
    dirty=false
    clearTimeout(timer)
    const state=EditorState.create({doc,plugins:editor.state.plugins,selection:Selection.near(doc.resolve(at),1)})
    editor.view.updateState(state)
    app.pages.focus('')
    app.pages.layout()
    if (!stay) parts.canvas.scrollTo(0,0)
    try {sessionStorage.setItem('qedraft-open',known ? id : '')} catch {}
    show(known ? 'saved' : 'new',known ? 'Saved in this browser' : example ? 'Example, not saved' : 'Not changed yet')
    if (unsaved) changed()
    emit('loaded')
    emit('doc')
    refresh()
  }
  /** Opens a test after the one that is open has been saved. */
  async function open(test,options={}) {
    app.equations.finish()
    await save()
    if (dirty) throw new Error('The test that is open could not be saved, so it stays open. Download a copy of it first.')
    example=Boolean(options.example)
    load(test,options)
  }
  app.open=open
  app.openSaved=async wanted=>{
    const found=await readTest(wanted)
    if (!found || found.deleted) throw new Error('This test is no longer in this browser.')
    await open(clean(found.test),{revision:found.revision})
  }
  app.newTest=async(title='Untitled test')=>{
    await open(freshTest(title))
    begin()
  }
  /** The cursor of a new test is in its first question. */
  function begin() {
    const first=find(editor.state.doc,firstQuestion())
    if (first) editor.view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(first.pos+1),1)))
  }
  const firstQuestion=()=>app.facts.questions.keys().next().value||''
  app.forget=()=>{dirty=false;clearTimeout(timer)}
  /** What was open before, or a new test. */
  app.start=async()=>{
    const left=takeUnsaved()
    let wanted=settings.last
    try {wanted=sessionStorage.getItem('qedraft-open')??wanted} catch {}
    try {
      if (left) {
        clearUnsaved()
        const kept=await readTest(left.test.id)
        // The window closed before this was saved.
        if (!kept || kept.revision===left.revision) {load(clean(left.test),{revision:kept?.revision||0,unsaved:true});return}
      }
      const found=wanted && await readTest(wanted)
      if (found && !found.deleted) {load(clean(found.test),{revision:found.revision});return}
    } catch (error) {app.fail(plainMessage(error,'The test that was open before could not be opened. It is still in My tests.'))}
    load(freshTest())
    begin()
    app.focus()
  }

  // Things that several parts of the window do -------------------------------
  app.focus=()=>editor.view.focus()
  app.undo=()=>{if (!app.equations.step('undo')) editor.chain().focus().undo().run()}
  app.redo=()=>{if (!app.equations.step('redo')) editor.chain().focus().redo().run()}
  app.canUndo=()=>app.equations.canStep('undo')??undoDepth(editor.state)>0
  app.canRedo=()=>app.equations.canStep('redo')??redoDepth(editor.state)>0
  /** Brings a question, or any place in the test, into view. */
  app.reveal=(target,{smooth=false}={})=>{
    const pos=typeof target==='number' ? target : find(editor.state.doc,target)?.pos
    if (pos===undefined) return
    if (app.pages.snapshot.focused && typeof target==='string') {app.pages.focus(mainOf(target));parts.canvas.scrollTo(0,0);return}
    if (app.pages.waiting) app.pages.layout()
    const dom=editor.view.nodeDOM(pos)||editor.view.domAtPos(pos).node,shown=dom instanceof Element ? dom : dom.parentElement
    const label=shown.querySelector(':scope > .question-label'),box=(label||shown).getBoundingClientRect(),view=parts.canvas.getBoundingClientRect()
    const height=Math.min(shown.getBoundingClientRect().height,view.height*.6)
    if (box.top>=view.top+60 && box.top+height<=view.bottom-20) return
    parts.canvas.scrollBy({top:box.top-view.top-Math.max(70,(view.height-height)*.3),behavior:smooth?'smooth':'instant'})
  }
  /** The main question that a part belongs to. */
  const mainOf=wanted=>{
    let facts=app.facts.questions.get(wanted)
    while (facts?.parent) facts=app.facts.questions.get(facts.parent)
    return facts?.id||''
  }
  app.mainOf=mainOf
  app.question=()=>current(editor.state)
  app.pageBreak=()=>{
    const {state}=editor,{$from,empty}=state.selection,place=current(state)
    // At the very start of a question, all of it goes to the next page.
    if (place?.level===1 && empty && $from.depth && !$from.parentOffset && $from.before()===place.pos+1)
      return editor.commands.command(({tr})=>{tr.insert(place.pos,state.schema.nodes.pageBreak.create()).scrollIntoView();return true})
    const done=insertBlock(editor,{type:'pageBreak'},{select:false})
    if (done) {
      const at=editor.state.selection
      if (at instanceof NodeSelection) editor.view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(at.to),1)))
    }
    return true
  }
  /** Makes a picture small enough to keep, and says how wide it is to begin with. */
  const readPicture=async blob=>{
    const src=await pictureSource(blob),image=new Image()
    image.src=src
    await image.decode()
    return {src,width:Math.min(360,image.naturalWidth)}
  }
  /** Pictures that came with pasted words are treated like any other. */
  const settlePictures=async()=>{
    const pasted=node=>node.type.name==='image' && node.attrs.width===null,sources=new Set()
    editor.state.doc.descendants(node=>{if (pasted(node)) sources.add(node.attrs.src)})
    for (const given of sources) {
      const ready=await fetch(given).then(answer=>answer.blob()).then(readPicture).catch(()=>null),{tr}=editor.state
      if (ready) tr.doc.descendants((node,pos)=>{
        if (pasted(node) && node.attrs.src===given) tr.setNodeAttribute(pos,'src',ready.src).setNodeAttribute(pos,'width',ready.width)
      })
      if (tr.docChanged) editor.view.dispatch(tr.setMeta('addToHistory',false))
    }
  }
  editor.on('paste',()=>setTimeout(settlePictures))
  app.addPicture=async(file,at=null,spot=null)=>{
    try {
      const {src,width}=await readPicture(file)
      const place=at===null ? null : editor.state.doc.resolve(at)
      if (place?.depth) editor.view.dispatch(editor.state.tr.setSelection(Selection.near(place)))
      if (!insertBlock(editor,{type:'image',attrs:{src,alt:'',width}},{at:spot})) throw new Error('A picture cannot go here. Choose a place in the test first.')
      app.focus()
    } catch (error) {app.fail(plainMessage(error,'This picture could not be added.'))}
  }
  app.addQuestion=()=>{
    const added=addQuestion(editor,{after:mainQuestion(editor.state)})
    if (app.pages.snapshot.focused) app.pages.focus(added)
    app.focus()
    return added
  }
  /** Draws the pages for print, with nothing on them that is only for writing. */
  app.preparePrint=()=>{
    app.equations.finish()
    setQuiet(editor,true)
    app.pages.preparePrint()
    setQuiet(editor,false)
    app.pages.layout()
  }
  app.quietly=run=>{
    setQuiet(editor,true)
    app.pages.layout()
    try {return run()} finally {setQuiet(editor,false);app.pages.schedule()}
  }
  app.keepSettings=next=>{
    Object.assign(settings,next)
    writeSettings(settings)
    emit('settings')
  }
  return app
}
