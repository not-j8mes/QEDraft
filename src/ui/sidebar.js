// The pages and the questions of the test, beside the page that is written on.
import {$,element} from './dom.js'
import {icon} from './icons.js'
import {openMenu} from './menu.js'
import {choice,enable,tool,write} from './parts.js'
import {addPage,deletePage,movePage} from '../edit/pages.js'
import {canMove,find,step,wordsOf,writeIn} from '../edit/structure.js'

const marksOf=marks=>`${marks} mark${marks===1?'':'s'}`
const shortLabel=label=>label.replace(/[.)]$/,'')
/** “Questions 1 to 3”, or what else is on a page. */
function pageWords(app,page) {
  const labels=page.questions.map(id=>shortLabel(app.facts.questions.get(id)?.label||'')).filter(Boolean)
  return !labels.length ? 'No questions' : labels.length===1 ? 'Question '+labels[0] : `Questions ${labels[0]}–${labels.at(-1)}`
}
/** Follows a drag from a row of a list. `over` finds the place under the pointer, and `drop` uses it.
 * @param {{host:HTMLElement,start:(target:any)=>any,over:(event:PointerEvent,from:any)=>any,drop:(from:any,to:any)=>void,line:HTMLElement}} options */
function dragRows({host,start,over,drop,line}) {
  host.addEventListener('pointerdown',event=>{
    if (event.button || event.pointerType==='touch') return
    const from=start(event.target)
    if (!from) return
    const {clientX:x,clientY:y}=event,listening=new AbortController(),{signal}=listening
    let moving=false,to=null,scrolling=0
    const end=()=>{
      listening.abort()
      clearInterval(scrolling)
      line.hidden=true
      document.body.classList.remove('dragging')
      from.row.classList.remove('dragged')
    }
    addEventListener('pointermove',next=>{
      if (!moving && Math.hypot(next.clientX-x,next.clientY-y)<5) return
      if (!moving) {
        moving=true
        document.body.classList.add('dragging')
        from.row.classList.add('dragged')
      }
      next.preventDefault()
      const box=host.getBoundingClientRect()
      clearInterval(scrolling)
      const way=next.clientY<box.top+30 ? -1 : next.clientY>box.bottom-30 ? 1 : 0
      if (way) scrolling=window.setInterval(()=>{host.scrollTop+=way*9},16)
      to=over(next,from)
      line.hidden=!to
    },{signal})
    addEventListener('pointerup',()=>{
      end()
      if (!moving) return
      // The press that ends a drag is not a press on the row as well.
      host.addEventListener('click',click=>{click.stopPropagation();click.preventDefault()},{capture:true,once:true})
      setTimeout(()=>host.dispatchEvent(new Event('dragged')),0)
      if (to) drop(from,to)
    },{signal})
    addEventListener('pointercancel',end,{signal})
    addEventListener('keydown',key=>{if (key.key==='Escape') {key.stopPropagation();end()}},{signal,capture:true})
  })
}

/** @param {any} app */
export function createSidebar(app) {
  const host=$('sidebar'),{commands,settings}=app
  const tabs=choice('Show',[{value:'pages',label:'Pages'},{value:'questions',label:'Questions'}],value=>app.keepSettings({sidebarTab:value}),'tabs')
  const fold=tool({label:'Hide the sidebar',icon:'panel-left',run:()=>app.keepSettings({sidebar:!settings.sidebar})})
  const top=element('div','side-top'),pages=element('div','side-body pages'),questions=element('div','side-body questions'),foot=element('div','side-foot')
  const rail=element('div','rail'),edge=element('div','side-edge')
  top.append(tabs,fold)
  host.append(top,pages,questions,foot,rail,edge)

  // Pages --------------------------------------------------------------------
  const list=element('div','page-list'),pageLine=element('div','drop-line')
  pages.append(list,pageLine)
  pageLine.hidden=true
  list.setAttribute('role','list')
  list.setAttribute('aria-label','Pages')
  let drawn=-1,drawing=0
  function pageMenu(anchor,number) {
    const {pages:all}=app.pages.snapshot
    openMenu(anchor,[
      {label:'Add a page after this one',icon:'file-plus',run:()=>addPage(app,number)},{line:true},
      {label:'Move up',icon:'up',disabled:number===1,run:()=>movePage(app,number,number-1)},
      {label:'Move down',icon:'down',disabled:number===all.length,run:()=>movePage(app,number,number+1)},{line:true},
      {label:'Delete page',icon:'trash',danger:true,run:()=>{
        const count=deletePage(app,number)
        app.notify(`Page ${number} was deleted${count ? `, with ${count} question${count===1?'':'s'}` : ''}.`,{label:'Undo',run:app.undo})
      }},
    ],{label:`Page ${number}`,keyboard:true})
  }
  const card=number=>{
    const row=element('div','page-card'),shown=element('button','page-open'),small=element('div','thumb'),words=element('div','page-words')
    row.setAttribute('role','listitem')
    shown.type='button'
    shown.append(small,words)
    shown.onclick=()=>{app.setMode('document');app.pages.goTo(number)}
    const more=tool({label:`Page ${number} actions`,icon:'more',className:'row-more',run:()=>pageMenu(more,number)})
    row.append(shown,more)
    row.dataset.page=number
    row.oncontextmenu=event=>{event.preventDefault();pageMenu({left:event.clientX,top:event.clientY},number)}
    return row
  }
  /** Draws the small pages again a moment after the writing stops. */
  function drawThumbs() {
    clearTimeout(drawing)
    if (!settings.sidebar || settings.sidebarTab!=='pages' || app.pages.snapshot.focused) return
    drawing=window.setTimeout(()=>{
      const {revision}=app.pages.snapshot
      if (drawn===revision || app.pages.waiting) return
      drawn=revision
      const view=pages.getBoundingClientRect(),{width}=app.pages.size
      for (const row of list.children) {
        const box=row.getBoundingClientRect(),small=row.querySelector('.thumb')
        // Pages that are far out of view are drawn when they are scrolled to.
        if (box.bottom<view.top-600 || box.top>view.bottom+600) {small.dataset.old='true';continue}
        delete small.dataset.old
        const page=app.pages.copyPage(Number(row.dataset.page))
        page.style.transform=`scale(${small.clientWidth/width})`
        page.setAttribute('aria-hidden','true')
        page.inert=true
        small.replaceChildren(page)
      }
    },drawn<0 ? 30 : 250)
  }
  pages.addEventListener('scroll',()=>{if (list.querySelector('.thumb[data-old]')) {drawn=-1;drawThumbs()}},{passive:true})
  function showPages() {
    const {pages:all,current}=app.pages.snapshot,{width,height}=app.pages.size
    while (list.children.length>all.length) list.lastElementChild.remove()
    while (list.children.length<all.length) list.append(card(list.children.length+1))
    list.style.setProperty('--shape',`${width} / ${height}`)
    all.forEach((page,index)=>{
      const row=/** @type {any} */(list.children[index]),text=`${pageWords(app,page)}|${marksOf(page.marks)}`
      row.classList.toggle('current',page.number===current)
      const shown=row.querySelector('.page-open')
      shown.setAttribute('aria-current',page.number===current ? 'page' : 'false')
      if (row.dataset.text===text) return
      row.dataset.text=text
      row.querySelector('.page-words').replaceChildren(element('b','',String(page.number)),element('span','',pageWords(app,page)),element('small','',marksOf(page.marks)))
      shown.setAttribute('aria-label',`Page ${page.number}, ${pageWords(app,page)}, ${marksOf(page.marks)}`)
    })
  }
  let last=0
  app.on('pages',({current})=>{
    showPages()
    drawThumbs()
    showRail()
    if (current!==last && !pages.matches(':hover')) list.children[current-1]?.scrollIntoView({block:'nearest'})
    last=current
  })
  dragRows({host:pages,line:pageLine,
    start:target=>{const row=target.closest('.page-card');return row && !target.closest('.row-more') ? {row,number:Number(row.dataset.page)} : null},
    over(event,from) {
      const rows=[...list.children],at=rows.findIndex(row=>{const box=row.getBoundingClientRect();return event.clientY<box.top+box.height/2})
      const index=at<0 ? rows.length : at,box=(rows[index]||rows.at(-1)).getBoundingClientRect(),view=pages.getBoundingClientRect()
      Object.assign(pageLine.style,{top:(rows[index] ? box.top : box.bottom)-view.top+pages.scrollTop-2+'px',left:'12px',right:'12px'})
      const to=index+1>from.number ? index : index+1
      return to===from.number ? null : to
    },
    drop:(from,to)=>movePage(app,from.number,to),
  })

  // Questions ----------------------------------------------------------------
  const searchBox=element('label','search-box'),search=element('input','search'),tree=element('div','tree'),treeLine=element('div','drop-line')
  search.type='search'
  search.placeholder='Search questions'
  search.setAttribute('aria-label','Search questions')
  searchBox.append(icon('search'),search)
  tree.setAttribute('role','tree')
  tree.setAttribute('aria-label','Questions')
  treeLine.hidden=true
  questions.append(searchBox,tree,treeLine)
  const closed=new Set()
  let signature=''
  const rows=()=>[...tree.querySelectorAll('.tree-row')]
  function goTo(id,write=true) {
    if (app.pages.snapshot.focused) {app.pages.focus(app.mainOf(id));app.reveal(id)}
    if (write) writeIn(app.editor,id,true)
    app.reveal(id)
  }
  function line(node,facts) {
    const row=element('div','tree-row'),words=wordsOf(node),section=node.type.name==='section'
    row.dataset.id=node.attrs.id
    row.tabIndex=-1
    row.setAttribute('role','treeitem')
    row.style.setProperty('--level',String(section ? 0 : facts.level-1))
    if (section) {
      row.classList.add('tree-section')
      row.append(element('span','tree-words',node.textContent||'Section'))
      return row
    }
    row.setAttribute('aria-level',String(facts.level))
    const fold=element('button','tree-fold')
    fold.type='button'
    fold.tabIndex=-1
    if (facts.children.length) {
      const open=!closed.has(facts.id)
      fold.append(icon(open ? 'chevron-down' : 'chevron-right'))
      fold.setAttribute('aria-label',open ? 'Hide the parts' : 'Show the parts')
      fold.onclick=event=>{
        event.stopPropagation()
        if (open) closed.add(facts.id);else closed.delete(facts.id)
        signature=''
        showTree()
      }
      row.setAttribute('aria-expanded',String(open))
    } else fold.disabled=true
    const text=element('span','tree-words',words||'Not written yet'),marks=element('span','tree-marks',facts.assigned ? String(facts.marks) : '–')
    text.classList.toggle('empty',!words)
    text.title=words
    marks.title=facts.assigned ? marksOf(facts.marks) : 'No marks yet'
    const more=tool({label:`Question ${facts.path} actions`,icon:'more',className:'row-more',run:event=>{event.stopPropagation();app.questionMenu(more,facts.id)}})
    more.tabIndex=-1
    row.append(fold,element('span','tree-label',facts.label),text,marks,more)
    return row
  }
  function showTree() {
    if (!settings.sidebar || settings.sidebarTab!=='questions') return
    const {doc}=app.editor.state,{questions:facts}=app.facts,query=search.value.trim().toLowerCase(),made=[]
    const visit=(node,shown)=>{
      const own=facts.get(node.attrs.id)
      if (!own) return
      const matches=!query || wordsOf(node).toLowerCase().includes(query) || own.label.toLowerCase().startsWith(query)
      if (shown && matches) made.push({node,own})
      const inner=node.lastChild?.type.name==='parts' ? node.lastChild : null
      inner?.forEach(part=>visit(part,query ? true : shown && !closed.has(own.id)))
    }
    doc.forEach(node=>{
      if (node.type.name==='section' && !query) made.push({node,own:null})
      else if (node.type.name==='question') visit(node,true)
    })
    const next=JSON.stringify(made.map(({node,own})=>[node.attrs.id,wordsOf(node),own?.label,own?.marks,own?.assigned,own?.children.length,closed.has(node.attrs.id)]))+query
    if (next!==signature) {
      signature=next
      const held=tree.contains(document.activeElement) ? /** @type {any} */(document.activeElement).closest('.tree-row')?.dataset.id : ''
      tree.replaceChildren(...made.length ? made.map(({node,own})=>line(node,own)) : [element('p','quiet-note',query ? 'No question has these words.' : 'This test has no questions yet.')])
      if (held) tree.querySelector(`[data-id="${held}"]`)?.focus()
    }
    const now=app.question()?.node.attrs.id||''
    let current=null
    for (const row of rows()) {
      const on=row.dataset.id===now
      if (on) current=row
      if (row.classList.contains('current')!==on) {row.classList.toggle('current',on);if (on && !tree.matches(':hover')) row.scrollIntoView({block:'nearest'})}
      row.setAttribute('aria-selected',String(on))
      if (row!==document.activeElement) row.tabIndex=-1
    }
    if (!tree.contains(document.activeElement)) (current||rows()[0])?.setAttribute('tabindex','0')
  }
  search.oninput=showTree
  tree.addEventListener('click',event=>{const row=/** @type {any} */(event.target).closest('.tree-row');if (row) goTo(row.dataset.id)})
  tree.addEventListener('dblclick',event=>{const row=/** @type {any} */(event.target).closest('.tree-row');if (row && !row.matches('.tree-section')) app.setMode('question',row.dataset.id)})
  tree.addEventListener('contextmenu',event=>{
    const row=/** @type {any} */(event.target).closest('.tree-row:not(.tree-section)')
    if (!row) return
    event.preventDefault()
    app.questionMenu({left:event.clientX,top:event.clientY},row.dataset.id)
  })
  tree.addEventListener('keydown',event=>{
    const row=/** @type {any} */(document.activeElement).closest('.tree-row'),shown=rows(),at=shown.indexOf(row)
    if (!row) return
    const {id}=row.dataset
    const to=next=>{event.preventDefault();if (next) {row.tabIndex=-1;next.tabIndex=0;next.focus()}}
    if (event.altKey && event.shiftKey && ['ArrowUp','ArrowDown'].includes(event.key)) {
      event.preventDefault()
      step(app.editor,id,event.key==='ArrowUp'?-1:1)
      requestAnimationFrame(()=>requestAnimationFrame(()=>tree.querySelector(`[data-id="${id}"]`)?.focus()))
    } else if (event.key==='ArrowDown') to(shown[at+1])
    else if (event.key==='ArrowUp') to(shown[at-1])
    else if (event.key==='Home') to(shown[0])
    else if (event.key==='End') to(shown.at(-1))
    else if (['ArrowLeft','ArrowRight'].includes(event.key) && row.hasAttribute('aria-expanded')) {
      event.preventDefault()
      if (event.key==='ArrowLeft') closed.add(id);else closed.delete(id)
      signature=''
      showTree()
      tree.querySelector(`[data-id="${id}"]`)?.focus()
    } else if (event.key==='Enter') {event.preventDefault();goTo(id)}
    else if (event.key==='Delete' || event.key==='Backspace') {event.preventDefault();commands.remove.run(id)}
    else if (event.key==='F10' && event.shiftKey || event.key==='ContextMenu') {event.preventDefault();app.questionMenu(row,id)}
  })
  dragRows({host:questions,line:treeLine,
    start:target=>{const row=target.closest('.tree-row');return row && !target.closest('.row-more,.tree-fold') ? {row,id:row.dataset.id} : null},
    over(event,from) {
      const {doc}=app.editor.state,view=questions.getBoundingClientRect()
      for (const row of rows()) {
        const box=row.getBoundingClientRect()
        if (event.clientY<box.top || event.clientY>box.bottom) continue
        const part=(event.clientY-box.top)/box.height,id=row.dataset.id
        const wanted=part<.28 ? ['before','inside'] : part>.72 ? ['after','inside'] : ['inside',part<.5?'before':'after']
        const where=wanted.find(where=>canMove(doc,from.id,{target:id,where:/** @type {any} */(where)}))
        if (!where) return null
        treeLine.classList.toggle('inside',where==='inside')
        const indent=row.style.getPropertyValue('--level')*16+10
        Object.assign(treeLine.style,{left:indent+'px',right:'10px',top:(where==='after' ? box.bottom : box.top)-view.top+questions.scrollTop-1+'px',height:where==='inside' ? box.height+'px' : ''})
        return {target:id,where}
      }
      return null
    },
    drop:(from,to)=>{commands.move.run(from.id,to);app.reveal(from.id)},
  })

  // The foot, the rail and the size -----------------------------------------
  const add=tool({label:'Add a page',icon:'plus',text:true,className:'outlined',run:()=>settings.sidebarTab==='pages' ? addPage(app,app.pages.snapshot.current) : commands.question.run()})
  const bank=tool({label:'Question bank',icon:'bank',text:'Bank',className:'outlined',run:()=>app.dialogs.bank()})
  foot.append(add,bank)
  const open=tool({label:'Show the sidebar',icon:'panel-left',run:()=>app.keepSettings({sidebar:true})}),numbers=element('div','rail-pages')
  rail.append(open,numbers)
  function showRail() {
    if (settings.sidebar) return
    const {pages:all,current}=app.pages.snapshot
    if (numbers.children.length!==all.length) numbers.replaceChildren(...all.map(page=>{
      const button=element('button','rail-page',page.number)
      button.type='button'
      button.onclick=()=>{app.setMode('document');app.pages.goTo(page.number)}
      return button
    }))
    all.forEach((page,index)=>{
      const button=numbers.children[index]
      button.setAttribute('aria-current',page.number===current ? 'page' : 'false')
      button.setAttribute('aria-label',`Page ${page.number}`)
      button.title=`${pageWords(app,page)}, ${marksOf(page.marks)}`
    })
  }
  const width=value=>Math.max(208,Math.min(420,value))
  edge.setAttribute('role','separator')
  edge.setAttribute('aria-orientation','vertical')
  edge.setAttribute('aria-label','Width of the sidebar')
  edge.tabIndex=0
  edge.onpointerdown=event=>{
    edge.setPointerCapture(event.pointerId)
    // The sidebar grows with the size of the words in the window.
    const scale=parseFloat(getComputedStyle(document.documentElement).fontSize)/16,start=settings.sidebarWidth*scale-event.clientX
    edge.onpointermove=next=>{settings.sidebarWidth=width((start+next.clientX)/scale);resize()}
    edge.onpointerup=edge.onpointercancel=()=>{edge.onpointermove=null;app.keepSettings({});drawn=-1;drawThumbs()}
  }
  edge.onkeydown=event=>{
    const by={ArrowLeft:-16,ArrowRight:16}[event.key]
    if (by) {event.preventDefault();app.keepSettings({sidebarWidth:width(settings.sidebarWidth+by)});drawn=-1;drawThumbs()}
  }
  const resize=()=>{
    $('app').style.setProperty('--side',(settings.sidebar ? settings.sidebarWidth : 46)/16+'rem')
    edge.setAttribute('aria-valuenow',String(settings.sidebarWidth))
  }
  function show() {
    const {sidebar,sidebarTab}=settings
    resize()
    host.classList.toggle('folded',!sidebar)
    top.hidden=foot.hidden=edge.hidden=!sidebar
    rail.hidden=sidebar
    pages.hidden=!sidebar || sidebarTab!=='pages'
    questions.hidden=!sidebar || sidebarTab!=='questions'
    tabs.show(sidebarTab)
    write(add,sidebarTab==='pages' ? 'Add page' : 'Add question',sidebarTab==='pages' ? 'Add page, after this one' : 'Add question, after this one')
    drawn=-1
    showPages()
    showRail()
    drawThumbs()
    signature=''
    showTree()
  }
  app.on('settings',show)
  app.on('update',()=>{showTree();enable(add,true)})
  app.on('loaded',()=>{closed.clear();search.value='';signature='';drawn=-1})
  show()
  app.goTo=goTo
  app.hasQuestion=id=>Boolean(find(app.editor.state.doc,id))
}
