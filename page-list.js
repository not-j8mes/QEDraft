// The pages of the test in the sidebar: what each one looks like, which questions are on it and the marks it holds.
// Pressing one goes there. Dragging one moves its questions.
import {GripVertical,MoreHorizontal} from 'lucide'
import {$,element} from './dom.js'
import {describePages,pageMarks} from './page-order.js'

/**
 * @param {{getAssessment:()=>any,getSnapshot:()=>any,goTo:(page:number)=>void,actionsFor:(page:number)=>any[],openMenu:(items:any[],opener:any)=>void,
 *   move:(from:number,to:number,side:'before'|'after')=>void,isShown:()=>boolean,icon:(icon:any,size?:number)=>any}} options
 */
export function createPageList({getAssessment,getSnapshot,goTo,actionsFor,openMenu,move,isShown,icon}) {
  const list=$('pageItems'),rail=$('railPages')
  /** @type {{host:any,thumb:any,caption:any,marks:any,small:any,html:string}[]} */
  let items=[]
  let timer=0,dragged=0
  const sheetOf=index=>/** @type {any} */($('sheets').children[index])
  const control=(tag,className)=>{
    const node=element(tag,className)
    if (tag==='button') node.type='button'
    return node
  }
  function create(index) {
    const page=index+1,host=element('div','page-item'),thumb=control('button','page-thumb'),caption=element('span','page-questions'),marks=element('span','page-marks-total')
    const line=element('div','page-caption'),more=control('button','page-more'),number=element('span','page-number',String(page)),grip=element('span','page-grip')
    const small=control('button','rail-page')
    host.dataset.page=small.dataset.page=String(page)
    host.draggable=true
    grip.append(icon(GripVertical,14))
    more.append(icon(MoreHorizontal,16))
    more.setAttribute('aria-haspopup','menu')
    more.setAttribute('aria-expanded','false')
    more.setAttribute('aria-label','Actions for page '+page)
    more.title='Page actions'
    more.onclick=()=>openMenu(actionsFor(page),more)
    thumb.onclick=small.onclick=()=>goTo(page)
    thumb.onkeydown=event=>{
      const step={ArrowDown:1,ArrowUp:-1}[event.key]
      if (!step) return
      event.preventDefault()
      const other=items[index+step]
      if (!event.altKey) other?.thumb.focus()
      else if (other) {
        move(page,page+step,step>0?'after':'before')
        // The pages are drawn again with the questions in their new places.
        requestAnimationFrame(()=>items[index+step]?.thumb.focus())
      }
    }
    host.oncontextmenu=event=>{
      event.preventDefault()
      openMenu(actionsFor(page),more)
    }
    line.append(number,caption,marks,more)
    host.append(grip,thumb,line)
    return {host,thumb,caption,marks,small,html:''}
  }
  // A small copy of what prints. It is only made again when that page changed.
  function picture(index) {
    const sheet=sheetOf(index)
    if (!sheet) return
    const html=sheet.innerHTML,item=items[index]
    if (item.html===html) return
    item.html=html
    for (const host of [item.thumb,item.small]) {
      const copy=sheet.cloneNode(true)
      copy.removeAttribute('style')
      copy.removeAttribute('role')
      copy.removeAttribute('aria-label')
      copy.setAttribute('aria-hidden','true')
      copy.className='thumb-sheet'
      const number=host===item.small ? element('span','rail-number',String(index+1)) : null
      host.replaceChildren(copy,...(number?[number]:[]))
    }
  }
  // The copies are as large as paper, and drawn smaller.
  function fit() {
    const style=getComputedStyle(document.documentElement),[width,height]=['--pw','--ph'].map(name=>parseFloat(style.getPropertyValue(name))||1)
    for (const host of [list,rail]) host.style.setProperty('--page-shape',`${width} / ${height}`)
    for (const [host,node] of [[list,items[0]?.thumb],[rail,items[0]?.small]]) if (node?.clientWidth) host.style.setProperty('--page-scale',String(node.clientWidth/width))
  }
  new ResizeObserver(fit).observe(list)
  function mark() {
    const {currentPage}=getSnapshot()
    items.forEach((item,index)=>{
      const current=index+1===currentPage
      for (const node of [item.thumb,item.small]) {
        if (current) node.setAttribute('aria-current','page')
        else node.removeAttribute('aria-current')
      }
      item.host.classList.toggle('current',current)
    })
    if (currentPage===shownPage) return
    shownPage=currentPage
    if (!list.contains(document.activeElement)) items[currentPage-1]?.host.scrollIntoView({block:'nearest'})
  }
  function draw() {
    clearTimeout(timer)
    timer=0
    if (!isShown()) return
    const {pages}=getSnapshot(),described=describePages(getAssessment(),pages)
    const old=items.length
    while (items.length<described.length) items.push(create(items.length))
    items.splice(described.length)
    if (items.length!==old) {
      list.replaceChildren(...items.map(({host})=>host))
      rail.replaceChildren(...items.map(({small})=>small))
    }
    described.forEach((page,index)=>{
      const item=items[index],marks=pageMarks(page)
      picture(index)
      item.caption.textContent=item.caption.title=page.label
      item.marks.textContent=marks
      item.thumb.setAttribute('aria-label',`Page ${page.page}. ${page.label}. ${marks}.`)
      item.small.setAttribute('aria-label','Page '+page.page)
      item.small.title=`Page ${page.page} · ${page.label} · ${marks}`
    })
    fit()
    mark()
  }
  let shownPage=0
  // Typing changes a page many times a second, and a small picture of it can wait.
  function refresh() {
    mark()
    timer ||= window.setTimeout(draw,items.length?220:0)
  }
  const overItem=event=>event.target.closest?.('.page-item')
  const sideOf=(event,node)=>{
    const box=node.getBoundingClientRect()
    return event.clientY>box.top+box.height/2?'after':'before'
  }
  const clear=()=>{for (const {host} of items) delete host.dataset.drop}
  list.addEventListener('dragstart',event=>{
    const host=overItem(event)
    if (!host) return
    dragged=Number(host.dataset.page)
    event.dataTransfer.effectAllowed='move'
    event.dataTransfer.setData('text/plain','Page '+dragged)
    host.classList.add('dragging')
  })
  list.addEventListener('dragover',event=>{
    const host=overItem(event)
    if (!dragged || !host) return
    event.preventDefault()
    clear()
    host.dataset.drop=sideOf(event,host)
  })
  list.addEventListener('drop',event=>{
    const host=overItem(event)
    if (!dragged || !host) return
    event.preventDefault()
    move(dragged,Number(host.dataset.page),sideOf(event,host))
  })
  list.addEventListener('dragend',()=>{
    dragged=0
    clear()
    list.querySelector('.dragging')?.classList.remove('dragging')
  })
  return {refresh,draw}
}
