import {$,bindDisclosure} from './dom.js'

// The writing toolbar: the Insert menu, the Format row and the font controls. What each command does
// is passed in. The stylesheet decides which controls fit, from the width of the writing panel.
/** @param {{icons:Record<string,Element>,setFont:(font:string)=>void,setSize:(size:string)=>void,
 *   setColor:(color:string)=>void,setHighlight:(color:string)=>void}} commands */
export function mountEditorCommands({icons,setFont,setSize,setColor,setHighlight}) {
  const bar=$('editorCommands')
  const listeners=new AbortController()
  const on=(target,type,run)=>target.addEventListener(type,run,{signal:listeners.signal})

  for (const [selector,icon] of Object.entries(icons)) {
    const button=bar.querySelector('.toolbar '+selector)
    button.setAttribute('aria-label',button.title)
    button.replaceChildren(icon)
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
  for (const [id,run] of Object.entries({fontFamily:setFont,fontSize:setSize,textColor:setColor,highlightColor:setHighlight}))
    on($(id),'change',event=>run(event.target.value))

  // A teacher answer holds only text and equations, so everything else waits while one is being written.
  const plain=/^(equation|latex|font|selectall|undo|redo|bold|italic|underline|strikeThrough|superscript|subscript|justify\w+)$/
  const limit=limited=>{
    for (const button of bar.querySelectorAll('[data-action],[data-cmd],#insertMenuToggle,#diagramMenuToggle'))
      button.disabled=limited && !plain.test(button.dataset.action||button.dataset.cmd||'')
  }
  return Object.assign(()=>{
    listeners.abort()
    format()
  },{limit})
}
