// The header, the writing tools under it and the line at the bottom of the window.
import {$,element} from './dom.js'
import {icon} from './icons.js'
import {closeMenu,openMenu,openPanel} from './menu.js'
import {choice,enable,group,press,tool,write} from './parts.js'
import {fonts} from '../model/file.js'
import {quickMath,symbolGroups} from '../math/catalog.js'
import {graphicKinds,graphs,sizes,spaceIcons,spaceNames} from '../commands.js'
import {createPalette,mathTile} from './palette.js'

// Words that were copied have their colour as rgb().
const hex=color=>color.replace(/^rgb\((\d+), (\d+), (\d+)\)$/,(_,...parts)=>'#'+parts.slice(0,3).map(part=>Number(part).toString(16).padStart(2,'0')).join(''))
const colors=[['Black',''],['Gray','#5f6b7a'],['Red','#b91f2b'],['Orange','#b45309'],['Green','#15803d'],['Blue','#1f5ca8'],['Purple','#6d28d9']]
const count=(number,name)=>`${number} ${name}${number===1?'':'s'}`

/** @param {any} app */
export function createHeader(app) {
  const {commands,keys}=app,host=$('header')
  const logo=element('div','logo')
  logo.append('QEDraft',element('span','','.'))
  const title=element('input','test-title')
  title.setAttribute('aria-label','Name of the test')
  title.maxLength=200
  title.spellcheck=false
  title.onchange=()=>app.change({title:title.value.trim()||'Untitled test'})
  title.onkeydown=event=>{
    if (event.key==='Enter') {title.blur();app.focus()}
    if (event.key==='Escape') {title.value=app.title;title.blur()}
  }
  const saved=element('button','saved')
  saved.type='button'
  saved.onclick=()=>app.saved.kind==='error' ? app.save() : app.dialogs.library()
  const totals=element('div','totals')
  const undo=tool({...commands.undo,keys:keys.text('undo')}),redo=tool({...commands.redo,keys:keys.text('redo')})
  const mode=choice('View',[{value:'document',label:'Document'},{value:'question',label:'Question'}],value=>app.setMode(value),'mode')
  mode.children[0].title='The whole test, as it prints'
  mode.children[1].title='One question at a time'
  const tests=tool({label:'My tests',icon:'open',text:true,className:'wide',run:()=>app.dialogs.library()})
  const exporting=tool({label:'Export',icon:'download',text:true,menu:true,className:'wide',run:()=>openMenu(exporting,[
    {label:'PDF',icon:'print',hint:'Choose “Save as PDF”',run:()=>app.dialogs.review()},
    {label:'Word document',icon:'file-text',run:()=>app.exportWord()},
    {label:'QEDraft file',icon:'file-down',hint:'To keep or share',run:()=>app.download()},
    {line:true},
    {label:'Save as a template',icon:'copy',run:()=>app.dialogs.saveTemplate()},
  ],{side:'end',label:'Export'})})
  const settings=tool({label:'Settings',icon:'settings',menu:false,run:()=>openMenu(settings,[
    {label:'Settings',icon:'settings',run:()=>app.dialogs.settings()},
    {label:'Page setup and style',icon:'properties',run:()=>app.inspect('test')},
    {label:'Keyboard shortcuts',icon:'keyboard',run:()=>app.dialogs.shortcuts()},
    {line:true},
    {label:'Open the example',icon:'book',run:()=>app.openExample()},
  ],{side:'end',label:'Settings'})})
  settings.setAttribute('aria-haspopup','menu')
  const print=tool({label:'Print',icon:'print',text:true,className:'primary',keys:keys.text('print'),run:()=>app.dialogs.review()})
  const left=element('div','header-left'),right=element('div','header-right')
  left.append(logo,title,saved)
  right.append(tests,exporting,settings,print)
  const middle=element('div','header-middle')
  middle.append(mode,totals,group('Undo and redo',undo,redo))
  host.append(left,middle,right)

  const showSaved=({kind,message})=>{
    if (saved.title===message) return
    saved.dataset.kind=kind
    saved.replaceChildren(element('i'),element('span','',message.startsWith('Saved') ? 'Saved' : message))
    saved.title=message
    saved.setAttribute('aria-label',message)
  }
  app.on('saved',showSaved)
  showSaved(app.saved)
  app.on('update',()=>{
    if (document.activeElement!==title && title.value!==app.title) {
      title.value=app.title
      document.title=app.title+' – QEDraft'
    }
    const {count:questions,total}=app.facts,text=`${count(questions,'question')}|${count(total,'mark')}`
    if (totals.dataset.text!==text) {
      totals.dataset.text=text
      totals.replaceChildren(element('span','',count(questions,'question')),element('strong','',count(total,'mark')))
    }
    enable(undo,app.canUndo())
    enable(redo,app.canRedo())
    mode.show(app.pages.snapshot.focused ? 'question' : 'document')
  })
}

/** A small grid to choose how many rows and columns a table has. */
function tablePicker(pick) {
  const host=element('div','table-picker'),grid=element('div','table-cells'),label=element('p','','Choose a size')
  const show=(rows,cols)=>{
    label.textContent=rows ? `${rows} × ${cols}` : 'Choose a size'
    for (const cell of grid.children) cell.classList.toggle('on',Number(cell.dataset.row)<=rows && Number(cell.dataset.col)<=cols)
  }
  for (let row=1;row<=6;row++) for (let col=1;col<=8;col++) {
    const cell=element('button')
    cell.type='button'
    cell.dataset.row=row
    cell.dataset.col=col
    cell.setAttribute('aria-label',`${row} rows and ${col} columns`)
    cell.onpointerenter=cell.onfocus=()=>show(row,col)
    cell.onclick=()=>pick(row,col)
    grid.append(cell)
  }
  grid.addEventListener('keydown',event=>{
    const at=[...grid.children].indexOf(document.activeElement),go={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[event.key]
    if (go) {event.preventDefault();/** @type {any} */(grid.children[at+go])?.focus()}
  })
  host.append(grid,label)
  return host
}

/** @param {any} app */
export function createToolbar(app) {
  const {commands,keys,editor}=app,host=$('toolbar')
  const watched=[]
  /** A tool that stays pressed while its command applies where the cursor is. */
  const button=(name,options={})=>{
    const made=tool({label:commands[name].label,icon:commands[name].icon,run:()=>commands[name].run(),...options})
    watched.push(()=>{
      if (commands[name].on) press(made,commands[name].on())
      if (commands[name].can) enable(made,commands[name].can())
    })
    return made
  }
  const item=(name,...args)=>({...commands.item(name,...args),checked:commands[name].on?.()})
  const font=tool({label:'Font',text:'Arial',menu:true,className:'font',run:event=>openMenu(font,[
    ...fonts.map(name=>{
      const line={label:name,checked:commands.fontNow===name,run:()=>commands.font.run(name)}
      return line
    }),{line:true},{label:'Font of the whole test…',icon:'properties',run:()=>app.inspect('test')},
  ],{label:'Font',keyboard:!event.detail})})
  const size=tool({label:'Text size',text:'12',menu:true,className:'size',run:event=>openMenu(size,[
    ...sizes.map(value=>({label:String(value),checked:commands.sizeNow===value,run:()=>commands.size.run(value)})),
  ],{label:'Text size',keyboard:!event.detail})})
  const textMore=tool({label:'More text tools',icon:'text',menu:true,run:event=>openMenu(textMore,[
    item('paragraph'),item('title'),item('heading'),item('subheading'),{line:true},
    item('superscript'),item('subscript'),item('strike'),item('highlight'),
    {label:'Color',icon:'edit',sub:colors.map(([label,value])=>({label,checked:hex(editor.getAttributes('textStyle').color||'')===value,run:()=>commands.color.run(value)}))},
    {line:true},item('clearText'),
  ],{label:'Text',keyboard:!event.detail})})
  const alignment=tool({label:'Alignment',icon:'align-left',menu:true,run:event=>openMenu(alignment,[item('left'),item('center'),item('right'),item('justify')],{label:'Alignment',keyboard:!event.detail})})
  const spacing=tool({label:'Lists and spacing',icon:'list',menu:true,run:event=>openMenu(spacing,[
    item('bullets'),item('numbers'),{line:true},item('indent'),item('outdent'),{line:true},
    {label:'Space between lines',icon:'height',sub:[1,1.15,1.25,1.5,2].map(value=>({label:String(value),
      checked:(editor.getAttributes('paragraph').lineHeight||1.25)===value,run:()=>commands.spacing.run({lineHeight:value===1.25?null:value})}))},
  ],{label:'Lists and spacing',keyboard:!event.detail})})

  const equation=button('equation',{text:true,className:'equation',keys:keys.text('equation')})
  const quick=quickMath.slice(0,3).map(entry=>mathTile(entry,()=>app.equations.insert(entry)))
  const palette=(label,options)=>{
    const made=tool({label,text:options.text,icon:options.icon,menu:true,className:'maths',run:event=>{
      const panel=createPalette(app,options)
      const opened=openPanel(made,panel.host,{keep:target=>target.closest?.('.editing')})
      if (opened && !event.detail) panel.focus()
    }})
    return made
  }
  const symbols=palette('Symbols',{text:true,icon:'sigma',start:'Symbols'})
  const greek=palette('Greek letters',{text:'αβγ',only:symbolGroups['Greek letters']})

  const table=tool({...commands.table,menu:true,run:()=>{
    if (editor.isActive('table')) {openMenu(table,app.tableItems(),{label:'Table'});return}
    const opened=openPanel(table,tablePicker((rows,cols)=>{opened?.close();commands.table.run(rows,cols)}))
  }})
  const diagram=tool({label:'Graphs and diagrams',icon:'triangle',menu:true,run:event=>openMenu(diagram,[
    {title:'Graphs'},...graphs.map(kind=>({label:kind,icon:kind==='Graph paper'?'grid':kind==='Number line'?'width':'graph',run:()=>commands.diagram.run(kind)})),
    {title:'Diagrams'},...graphicKinds.filter(kind=>!graphs.includes(kind)).map(kind=>({label:kind,icon:kind==='Triangle'?'triangle':'shapes',run:()=>commands.diagram.run(kind)})),
  ],{label:'Graphs and diagrams',keyboard:!event.detail})})
  const space=tool({label:'Answer space',icon:'lines',menu:true,text:'Answer space',className:'wide',run:event=>openMenu(space,
    Object.entries(spaceNames).map(([kind,label])=>({label,icon:spaceIcons[kind],run:()=>commands.space.run(kind)})),{label:'Answer space',keyboard:!event.detail})})
  const insert=tool({label:'Insert',icon:'plus',text:true,menu:true,run:event=>openMenu(insert,app.insertItems(),{label:'Insert',keyboard:!event.detail})})
  const question=button('question',{label:'Add a question',text:'Question',className:'wide',keys:keys.text('question')})
  const part=button('part',{label:'Add a part',text:'Part',className:'wide',run:()=>commands.part.run()})

  const mathbar=tool({label:'Maths bar',icon:'panel-bottom',text:true,className:'panel wide',run:()=>app.toggle('mathbar')})
  const inspector=tool({label:'Properties',icon:'panel-right',text:true,className:'panel wide',run:()=>app.toggle('inspector')})
  const panels=group('Panels',mathbar,inspector)
  panels.classList.add('panels')
  host.append(
    group('Font',font,size),
    group('Text',button('bold',{keys:keys.text('bold')}),button('italic',{keys:keys.text('italic')}),button('underline',{keys:keys.text('underline')}),alignment,spacing,textMore),
    group('Maths',equation,...quick,symbols,greek),
    group('Insert',table,button('picture'),diagram,space),
    group('Questions',question,part,insert),
    panels,
  )
  // Arrow keys go through the tools, so Tab does not have to.
  host.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
    const tools=[...host.querySelectorAll('button:not(:disabled)')].filter(button=>button.checkVisibility()),at=tools.indexOf(document.activeElement)
    event.preventDefault()
    tools[{ArrowLeft:(at-1+tools.length)%tools.length,ArrowRight:(at+1)%tools.length,Home:0,End:tools.length-1}[event.key]]?.focus()
  })
  // With less room, the names of some tools go, the ones with the clearest pictures first.
  const order=[[mathbar,inspector],[space],[symbols],[part,question],[insert],[equation]]
  const fit=()=>{
    const names=order.map(tools=>tools.map(made=>made.querySelector('.tool-text')))
    for (const label of names.flat()) label.hidden=false
    for (const labels of names) {
      if (host.scrollWidth<=host.clientWidth) break
      for (const label of labels) label.hidden=true
    }
  }
  new ResizeObserver(fit).observe(host)
  app.on('settings',fit)
  document.fonts.ready.then(fit)
  app.on('update',()=>{
    for (const check of watched) check()
    write(font,commands.fontNow)
    write(size,commands.sizeNow)
    const now=['center','right','justify'].find(name=>commands[name].on())||'left'
    if (alignment.dataset.now!==now) {
      alignment.dataset.now=now
      alignment.querySelector('.icon').replaceWith(icon('align-'+now))
    }
    press(table,commands.table.on())
    press(mathbar,app.settings.mathbar)
    press(inspector,app.settings.inspector)
  })
}

/** @param {any} app */
export function createStatus(app) {
  const host=$('status')
  const paper=tool({label:'Page setup',text:'Letter',className:'quiet',run:()=>app.inspect('test')})
  const words=element('span','status-words')
  words.setAttribute('role','status')
  const before=tool({label:'Previous page',icon:'chevron-left',run:()=>app.turn(-1)}),after=tool({label:'Next page',icon:'chevron-right',run:()=>app.turn(1)})
  const page=tool({label:'Go to a page',text:'Page 1 of 1',className:'quiet',run:event=>{
    const {focused,pages,current}=app.pages.snapshot
    if (focused) {app.questionMenu(page);return}
    openMenu(page,pages.map(item=>({label:'Page '+item.number,checked:item.number===current,run:()=>app.pages.goTo(item.number)})),{label:'Pages',keyboard:!event.detail})
  }})
  const less=tool({label:'Zoom out',icon:'minus',run:()=>app.zoomBy(-1)}),more=tool({label:'Zoom in',icon:'plus',run:()=>app.zoomBy(1)})
  const zoom=tool({label:'Zoom',text:'100%',menu:true,className:'quiet zoom',run:event=>openMenu(zoom,[
    {label:'Page width',checked:app.settings.zoom==='width',run:()=>app.setZoom('width')},
    {label:'Whole page',checked:app.settings.zoom==='page',run:()=>app.setZoom('page')},{line:true},
    ...[50,75,90,100,125,150,200].map(value=>({label:value+'%',checked:app.settings.zoom===value,run:()=>app.setZoom(value)})),
  ],{side:'end',label:'Zoom',keyboard:!event.detail})})
  const fit=choice('Fit',[{value:'width',label:'Page width',icon:'width'},{value:'page',label:'Whole page',icon:'whole'}],value=>app.setZoom(value))
  const across=choice('Pages beside each other',[{value:1,label:'One page',icon:'file'},{value:2,label:'Two pages',icon:'columns'}],value=>app.setAcross(value))
  const middle=element('div','status-middle'),right=element('div','status-right')
  middle.append(before,page,after)
  right.append(less,zoom,more,fit,across)
  host.append(paper,words,middle,right)
  function update() {
    const {pages,current,focused}=app.pages.snapshot
    write(paper,`${app.page.paper}, ${app.page.landscape?'landscape':'portrait'}`)
    if (focused) {
      const ids=app.mainQuestions(),at=ids.indexOf(focused)
      write(page,`Question ${at+1} of ${ids.length}`)
      before.title='Previous question'
      after.title='Next question'
      enable(before,at>0)
      enable(after,at<ids.length-1)
    } else {
      write(page,`Page ${current} of ${Math.max(1,pages.length)}`)
      before.title='Previous page'
      after.title='Next page'
      enable(before,current>1)
      enable(after,current<pages.length)
    }
    before.setAttribute('aria-label',before.title)
    after.setAttribute('aria-label',after.title)
    write(zoom,Math.round(app.pages.zoom*100)+'%')
    fit.show(app.settings.zoom)
    across.show(app.pages.across)
    for (const button of across.children) enable(button,!focused)
    const note=app.equations.open ? 'Enter finishes the equation, Esc puts it back' : ''
    if (words.textContent!==note) words.textContent=note
  }
  app.on('pages',update)
  app.on('update',update)
  app.on('settings',update)
}
export {closeMenu}
