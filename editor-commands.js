import {$,bindDisclosure,onListChange} from './dom.js'

const isList=node=>node instanceof HTMLSelectElement
/** Makes a group of buttons one Tab stop. The arrow keys, Home and End move inside it, and Tab leaves.
 * The stop is the button used last, or `start` when there is one, as long as it can be seen and used.
 * The arrows also reach a list, which then keeps all its own keys, and Tab goes on from it to the next one.
 * @param {any} host @param {{buttons?:()=>any[],start?:any}} options */
export function bindRoving(host,{buttons=()=>[...host.querySelectorAll('button')],start}={}) {
  const listeners=new AbortController()
  let current=start,frame=0
  const usable=()=>buttons().filter(button=>!button.disabled && button.getClientRects().length)
  function update() {
    cancelAnimationFrame(frame)
    frame=0
    const items=usable()
    if (!items.includes(current)) current=items.includes(start)?start:items.find(item=>!isList(item))
    const inList=isList(document.activeElement) && items.includes(document.activeElement)
    for (const button of buttons()) {
      const tabIndex=button===current || inList && isList(button) ? 0 : -1
      if (button.tabIndex!==tabIndex) button.tabIndex=tabIndex
    }
  }
  // What is shown depends on the width of the panel and on the open equation, so watch both.
  const later=()=>{frame ||= requestAnimationFrame(update)}
  const changes=new MutationObserver(later)
  changes.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','disabled','class']})
  const resized=new ResizeObserver(later)
  resized.observe(host)
  host.addEventListener('focusin',event=>{
    if (!buttons().includes(event.target)) return
    if (!isList(event.target)) current=event.target
    update()
  },{signal:listeners.signal})
  host.addEventListener('focusout',event=>{
    if (host.contains(event.relatedTarget)) return
    if (start) current=start
    later()
  },{signal:listeners.signal})
  host.addEventListener('keydown',event=>{
    if (event.defaultPrevented || isList(event.target) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const items=usable(),index=items.indexOf(event.target),last=items.length-1
    if (index<0) return
    const next={ArrowRight:index===last?0:index+1,ArrowLeft:index?index-1:last,Home:0,End:last}[event.key]
    if (next===undefined) return
    event.preventDefault()
    items[next].focus()
  },{signal:listeners.signal})
  update()
  return ()=>{
    listeners.abort()
    changes.disconnect()
    resized.disconnect()
    cancelAnimationFrame(frame)
  }
}

// The writing toolbar: the Insert menu, the Format row and the font controls. What each command does
// is passed in. The stylesheet decides which controls fit, from the width of the writing panel.
/** @param {{icons:Record<string,Element>,setFont:(font:string,stepping:boolean)=>void,setSize:(size:string,stepping:boolean)=>void,
 *   setColor:(color:string)=>void,setHighlight:(color:string)=>void}} commands */
export function mountEditorCommands({icons,setFont,setSize,setColor,setHighlight}) {
  const bar=$('editorCommands')
  const listeners=new AbortController()
  const on=(target,type,run)=>target.addEventListener(type,run,{signal:listeners.signal})

  for (const [selector,icon] of Object.entries(icons)) {
    const button=bar.querySelector('.toolbar '+selector)
    const label=button.querySelector('.insert-label')
    button.setAttribute('aria-label',button.title)
    button.replaceChildren(icon,...(label?[label]:[]))
  }
  const format=bindDisclosure($('formatToggle'),$('formatTools'),{onChange:open=>bar.classList.toggle('show-format',open)})

  const menu=$('questionInsertMenu'),trigger=$('insertMenuToggle')
  const items=()=>[...menu.querySelectorAll('button')].filter(button=>button.getClientRects().length)
  const showMenu=open=>{
    menu.hidden=!open
    trigger.setAttribute('aria-expanded',open)
  }
  on(trigger,'click',event=>{
    const opening=menu.hidden
    showMenu(opening)
    if (opening && event.detail===0) items()[0]?.focus()
  })
  on(menu,'keydown',event=>{
    if (!['ArrowDown','ArrowUp'].includes(event.key)) return
    const buttons=items()
    const index=buttons.indexOf(document.activeElement)
    buttons[(index+buttons.length+(event.key==='ArrowDown'?1:-1))%buttons.length].focus()
    event.preventDefault()
  })
  on(document,'click',event=>{if (!event.target.closest('#insertMenuToggle')) showMenu(false)})
  on(document,'keydown',event=>{
    if (event.key!=='Escape' || menu.hidden) return
    showMenu(false)
    trigger.focus()
  })
  onListChange($('fontFamily'),setFont,{signal:listeners.signal})
  onListChange($('fontSize'),setSize,{signal:listeners.signal})
  for (const [id,run] of Object.entries({textColor:setColor,highlightColor:setHighlight}))
    on($(id),'change',event=>run(event.target.value))

  // The toolbar is one Tab stop and an open equation's own buttons are another. Menus and the maths palette have their own keys.
  const all=(host,selector='button')=>[...host.querySelectorAll(selector)]
  const groups=[
    // In the order they appear on screen: inserting, history, fonts, the common styles, Format, and the row it opens.
    bindRoving(bar,{buttons:()=>[...all(bar.querySelector('.editor-insert-group')),...all(bar.querySelector('.history-tools')),
      ...all(bar.querySelector('.font-tools'),'select'),...all(bar.querySelector('.format-quick')),$('formatToggle'),...all($('formatTools'),'button,input[type=color]')].filter(button=>!button.closest('.menu-pop,.math-popover'))}),
    bindRoving($('equationActions')),
  ]
  // A teacher answer holds only text and equations, so everything else waits while one is being written.
  // Undo and redo follow the history instead.
  const own=/^(undo|redo)$/
  const plain=/^(equation|latex|font|selectall|bold|italic|underline|strikeThrough|superscript|subscript|justify\w+)$/
  const limit=limited=>{
    for (const button of bar.querySelectorAll('[data-action],[data-cmd],#insertMenuToggle,#diagramMenuToggle'))
      if (!own.test(button.dataset.cmd||'')) button.disabled=limited && !plain.test(button.dataset.action||button.dataset.cmd||'')
  }
  return Object.assign(()=>{
    listeners.abort()
    for (const dispose of groups) dispose()
    format()
  },{limit})
}
