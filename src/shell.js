// What the window does around the page: modes, zoom, menus, keys and files.
import {EditorState} from '@tiptap/pm/state'
import {Editor} from '@tiptap/core'
import {$,downloadFile,fileName} from './ui/dom.js'
import {closeMenu,openMenu} from './ui/menu.js'
import {editBands,fieldNames} from './page/bands.js'
import {Facts,views} from './page/views.js'
import {find,indent,outdent} from './edit/structure.js'
import {choicePicker,spacePicker} from './ui/responses.js'
import {looksLikeTest} from './edit/recognize.js'
import {wordsOfHTML} from './ui/importer.js'
import {loadMath} from './math/runtime.js'
import {clean,toDoc,writeFile} from './model/file.js'
import {extensions} from './model/schema.js'
import {sample} from './sample.js'

const zooms=[.25,.33,.5,.67,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5,3]

/** @param {any} app */
export function createShell(app) {
  const {editor,commands,settings}=app,canvas=$('canvas')

  app.isTool=target=>Boolean(target?.closest?.('.toolbar,.float,.palette,.mathbar,.inspector,.popover,.ML__keyboard,.header [aria-label=Undo],.header [aria-label=Redo]'))
  app.toggle=name=>app.keepSettings({[name]:!settings[name]})

  // Modes and zoom ------------------------------------------------------------
  app.mainQuestions=()=>[...app.facts.questions.values()].filter(facts=>facts.level===1).map(facts=>facts.id)
  app.setMode=(mode,id='')=>{
    app.equations.finish()
    const now=app.pages.snapshot.focused,wanted=id || app.question()?.node.attrs.id || ''
    if (mode==='question') {
      const main=app.mainOf(wanted)||app.mainQuestions()[0]
      if (!main) {app.addQuestion();return app.setMode(mode)}
      app.pages.focus(main)
      fit()
      canvas.scrollTo(0,0)
      if (app.mainOf(app.question()?.node.attrs.id)!==main) app.goTo(main)
      app.focus()
    } else if (now) {
      app.pages.focus('')
      fit()
      app.reveal(wanted||now)
    }
    app.refresh()
  }
  app.turn=by=>{
    const {focused,current,pages}=app.pages.snapshot
    if (!focused) {app.pages.goTo(Math.max(1,Math.min(pages.length,current+by*app.pages.across)),true);return}
    const ids=app.mainQuestions(),next=ids[ids.indexOf(focused)+by]
    if (next) app.setMode('question',next)
    if (next) app.goTo(next)
  }
  // Undo, a search or a paste can go to another question, and then that is the one to show.
  app.on('update',()=>{
    const {focused}=app.pages.snapshot,main=focused && app.mainOf(app.question()?.node.attrs.id)
    if (main && main!==focused) {app.pages.focus(main);fit()}
  })
  function fit() {
    const {width,height}=app.pages.size,{zoom}=settings,focused=app.pages.snapshot.focused,across=focused ? 1 : Math.min(app.pages.across,app.pages.snapshot.pages.length||1)
    const span=across*width+(across-1)*24,available=canvas.clientWidth
    const room=Math.min(available-48,across===1 && !focused ? available*.77 : available)/span
    const value=focused ? Math.min(1.15,room) : zoom==='width' ? Math.min(1,room) : zoom==='page' ? Math.min(room,(canvas.clientHeight-32)/height) : zoom/100
    app.pages.setZoom(Math.max(.2,Math.round(value*1000)/1000))
  }
  app.setZoom=zoom=>{app.keepSettings({zoom});fit()}
  app.zoomBy=by=>{
    const now=app.pages.zoom,next=by>0 ? zooms.find(value=>value>now+.01) : zooms.findLast(value=>value<now-.01)
    if (next) app.setZoom(Math.round(next*100))
  }
  app.setAcross=across=>{app.keepSettings({across});app.pages.setAcross(across);fit()}
  new ResizeObserver(()=>fit()).observe(canvas)
  let paper=''
  app.on('pages',()=>{
    const {width,height}=app.pages.size,next=`${width} ${height} ${app.pages.snapshot.pages.length>1}`
    if (paper!==next) {paper=next;fit()}
  })
  canvas.addEventListener('wheel',event=>{
    if (!event.ctrlKey) return
    event.preventDefault()
    app.setZoom(Math.round(Math.max(.25,Math.min(3,app.pages.zoom*Math.exp(-event.deltaY/180)))*100))
  },{passive:false})
  // A press on the gray beside the paper puts the cursor away.
  canvas.addEventListener('pointerdown',event=>{
    if (event.target!==canvas && event.target!==$('stage')) return
    if (event.offsetX<=canvas.clientWidth) {app.equations.finish();editor.commands.blur()}
  })

  // Menus -----------------------------------------------------------------------
  app.questionMenu=(anchor,id=app.question()?.node.attrs.id)=>{
    const facts=app.facts.questions.get(id)
    if (!facts) return
    const keyboard=anchor instanceof Element && document.activeElement===anchor,item=name=>commands.item(name,id)
    const ids=app.mainQuestions(),place=find(editor.state.doc,id)
    openMenu(anchor,[
      {label:'Write in this question',icon:'edit',run:()=>app.goTo(id)},
      {label:app.pages.snapshot.focused?'Show the whole test':'Show only this question',icon:'whole',run:()=>app.setMode(app.pages.snapshot.focused?'document':'question',id)},
      {...item('part'),label:facts.level===1 ? 'Add a part' : 'Add a part after this one'},...(facts.level>1 ? [item('partInside')] : []),item('twoColumns'),{line:true},
      item('repeatLayout'),{...item('duplicate'),label:'Duplicate'},item('up'),item('down'),
      facts.level===1 ? {label:'Make it a part of the question before',icon:'indent',disabled:ids[0]===id || place?.parent.maybeChild(place.index-1)?.type.name!=='question',run:()=>indent(editor,id)} :
        {label:facts.level===2 ? 'Make it a question of its own' : 'Move it out of this part',icon:'outdent',run:()=>outdent(editor,id)},
      {line:true},
      {label:'Save in the question bank',icon:'bank',run:()=>app.dialogs.toBank(id)},
      {label:'Settings',icon:'properties',run:()=>{app.goTo(id);app.inspect('selection')}},{line:true},
      {...item('remove'),label:facts.level===1?'Delete question':'Delete part',danger:true},
    ],{label:'Question',keyboard})
  }
  /** What can be put into the test: where the cursor is, or between two blocks. @param {number|null} [at] */
  app.insertItems=(at=null)=>{
    const spot=run=>()=>commands.at(at,run),top=at===null || !editor.state.doc.resolve(at).depth
    const entry=(name,label,...args)=>({label:label||commands[name].label,icon:commands[name].icon,run:spot(()=>commands[name].run(...args))})
    const spaces={label:'Answer space',icon:'lines',sub:[{node:spacePicker(app,{at})}]}
    const choices={label:'Multiple-choice answers',icon:'choices',sub:[{node:choicePicker(app,{at})}]}
    return [
      ...(top ? [entry('question'),entry('paragraphAt','Text'),entry('words','Instructions'),entry('section'),{line:true}] : []),
      ...(at===null ? [{...commands.item('part'),label:'Part'},...(app.question() ? [commands.item('twoColumns')] : []),commands.item('pasteQuestions'),commands.item('importFile'),{line:true}] : []),
      entry('equationBlock'),...(top ? [] : [{label:'Words',icon:'text',run:spot(()=>commands.paragraphAt.run())}]),spaces,choices,
      {label:'Graph',icon:'graph',sub:['Coordinate plane','Function graph','Blank axes','Graph paper','Number line'].map(kind=>({label:kind,icon:'graph',run:spot(()=>commands.diagram.run(kind))}))},
      {label:'Diagram',icon:'shapes',sub:['Triangle','Circle','Rectangle','Polygon','Angle','Arrow','Dashed line'].map(kind=>({label:kind,icon:'shapes',run:spot(()=>commands.diagram.run(kind))}))},
      entry('table'),entry('picture'),
      ...(at===null ? [{line:true},entry('blank'),entry('total'),entry('latex'),...(hasRow() ? [] : [entry('titleRow')])] : []),
      {line:true},entry('pageBreak'),
    ]
  }
  const hasRow=()=>{
    let found=false
    editor.state.doc.forEach(node=>{if (node.type.name==='row') found=true})
    return found
  }
  app.tableItems=()=>{
    const run=(label,name,icon)=>({label,icon,disabled:!editor.can()[name](),run:()=>editor.chain().focus()[name]().run()})
    return [
      run('Add a row above','addRowBefore','up'),run('Add a row below','addRowAfter','down'),run('Add a column to the left','addColumnBefore','chevron-left'),run('Add a column to the right','addColumnAfter','chevron-right'),
      {line:true},run('Merge cells','mergeCells','layout'),run('Split a cell','splitCell','parts'),run('First row is a heading','toggleHeaderRow','heading'),{line:true},
      run('Delete this row','deleteRow','trash'),run('Delete this column','deleteColumn','trash'),run('Delete the table','deleteTable','trash'),
    ]
  }

  // Headers and footers, written on the page --------------------------------------
  const tools=$('header').ownerDocument.createElement('div')
  tools.className='band-tools'
  tools.hidden=true
  tools.dataset.bandTool='true'
  $('overlay').append(tools)
  app.bands=editBands({host:$('bands'),getTest:()=>app,save:(which,cells)=>{app.change({page:{[which]:cells}});app.pages.schedule()},redraw:()=>app.pages.layout(),opened:open=>{
    tools.hidden=!open
    if (!open) return
    const band=/** @type {HTMLElement} */(document.activeElement).closest('.band'),box=band.getBoundingClientRect(),base=$('stage').getBoundingClientRect(),header=band.matches('.band-header')
    tools.style.left=box.left-base.left+app.page.left*app.pages.zoom+'px'
    tools.style.top=(header ? box.bottom+8 : box.top-44)-base.top+'px'
    app.refresh()
  }})
  for (const [field,label] of Object.entries(fieldNames)) {
    const button=document.createElement('button')
    button.type='button'
    button.className='tool'
    button.dataset.bandTool='true'
    button.textContent=label
    button.onmousedown=event=>event.preventDefault()
    button.onclick=()=>app.bands.insert(field)
    tools.append(button)
  }
  app.editBand=which=>{
    app.setMode('document')
    if (!app.page.onFirst && app.pages.snapshot.pages.length<2) app.change({page:{onFirst:true}})
    app.pages.layout()
    app.pages.goTo(app.pages.snapshot.current)
    if (which==='footer') canvas.scrollBy(0,app.pages.size.height*app.pages.zoom)
    const number=!app.page.onFirst && app.pages.snapshot.current===1 ? 2 : app.pages.snapshot.current
    const cell=/** @type {HTMLElement|null} */($('bands').querySelector(`.band-${which}[data-page="${number}"] [data-side=center]`))
    cell?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))
  }

  // Making a question fit on its page -------------------------------------------------
  const spacesIn=id=>{
    const place=find(editor.state.doc,id),found=[]
    place?.node.descendants((node,pos)=>{
      if (node.type.name==='answerSpace') found.push({pos:place.pos+1+pos,height:node.attrs.height,least:Math.min(node.attrs.height,node.attrs.kind==='lines'?48:72),unit:node.attrs.kind==='lines'?24:node.attrs.kind==='grid'?16:1})
      return !node.isTextblock
    })
    return found
  }
  app.canFit=(id,short)=>spacesIn(id).reduce((sum,space)=>sum+space.height-space.least,0)>=short+1
  app.fit=(id,short)=>{
    const spaces=spacesIn(id)
    let left=short
    // The largest space gives up room first, one line at a time.
    while (left>0) {
      const most=spaces.filter(space=>space.height-space.unit>=space.least).sort((a,b)=>b.height-a.height)[0]
      if (!most) break
      const by=Math.max(most.unit,most.unit===1 ? Math.min(left,most.height-most.least,8) : 0)
      most.height-=by
      left-=by
    }
    const {tr}=editor.state
    for (const {pos,height} of spaces) tr.setNodeAttribute(pos,'height',height)
    editor.view.dispatch(tr)
    app.notify('The answer space was made smaller.',{label:'Undo',run:app.undo})
  }

  // Several questions that were pasted onto the page as plain lines can be made into questions.
  app.on('pasted',event=>{
    const html=event.clipboardData?.getData('text/html')||'',plain=event.clipboardData?.getData('text/plain')||''
    if (html.includes('data-qedraft')) return
    const words=html && wordsOfHTML(html)||plain
    if (!looksLikeTest(words)) return
    setTimeout(()=>{
      const {doc}=editor.state
      app.notify('These look like questions.',{label:'Make them questions',run:()=>{
        // What was pasted goes, unless something else was written since.
        if (editor.state.doc.eq(doc)) app.undo()
        app.dialogs.importer(words)
      }})
    })
  })

  // Files ------------------------------------------------------------------------------
  app.download=()=>{app.equations.finish();downloadFile(writeFile(app.snapshot()),fileName(app.title,'.qedraft'))}
  app.exportWord=async()=>{
    app.equations.finish()
    app.notify('Making the Word document…')
    try {
      const {exportWord}=await import('./word.js')
      app.pages.layout()
      downloadFile(await exportWord(app.snapshot(),app.pages.size),fileName(app.title,'.docx'))
      app.notify('The Word document was downloaded. Word breaks pages in its own way, so look through it before you print it.')
    } catch (error) {
      console.error(error)
      app.fail('The Word document could not be made.',app.exportWord)
    }
  }
  app.openExample=async()=>{
    try {await app.open(clean(sample),{example:true})} catch (error) {app.fail(error.message)}
  }
  addEventListener('dragover',event=>{if ([...event.dataTransfer?.items||[]].some(item=>item.kind==='file')) event.preventDefault()})
  addEventListener('drop',event=>{
    const file=[...event.dataTransfer?.files||[]].find(item=>/\.qedraft$/i.test(item.name))
    if (!file) return
    event.preventDefault()
    event.stopPropagation()
    app.openFile(file)
  },true)
  /** Draws a question by itself, for lists. */
  let viewer=null
  app.drawQuestion=(host,node)=>{
    const draw=()=>{
      viewer??=new Editor({element:document.createElement('div'),extensions:[...extensions(views),Facts],editable:false,content:null})
      const doc=viewer.schema.nodeFromJSON(toDoc({title:'',page:app.page,style:app.style,doc:{type:'doc',content:[node]}}).toJSON())
      viewer.view.updateState(EditorState.create({doc,plugins:viewer.state.plugins}))
      const copy=/** @type {HTMLElement} */(viewer.view.dom.firstElementChild.cloneNode(true))
      for (const dom of copy.querySelectorAll('[contenteditable]')) dom.removeAttribute('contenteditable')
      host.replaceChildren(copy)
    }
    host.inert=true
    draw()
    loadMath().then(draw).catch(()=>{})
  }

  // Keys ------------------------------------------------------------------------------
  const {keys}=app
  document.addEventListener('keydown',event=>{
    if (event.defaultPrevented || document.querySelector('dialog[open]')) return
    const found=keys.match(event,['writing','questions','test'])
    if (!found?.run) return
    const typing=/** @type {any} */(event.target).matches?.('input,textarea')
    if (typing && ['undo','redo'].includes(found.id)) return
    event.preventDefault()
    event.stopPropagation()
    closeMenu()
    found.run()
  },true)
  addEventListener('beforeprint',()=>app.preparePrint())
  addEventListener('afterprint',()=>$('print').replaceChildren())

  // Settings of this browser --------------------------------------------------------------
  const dark=matchMedia('(prefers-color-scheme: dark)')
  const applySettings=()=>{
    const {theme,textSize,spelling}=settings,root=document.documentElement
    root.dataset.theme=theme==='system' ? dark.matches ? 'dark' : 'light' : theme
    root.dataset.textSize=textSize
    if (editor.view.dom.getAttribute('spellcheck')!==String(spelling)) editor.view.dom.setAttribute('spellcheck',String(spelling))
  }
  dark.addEventListener('change',applySettings)
  app.on('settings',applySettings)
  applySettings()
  if (settings.across>1) app.pages.setAcross(settings.across)
}
