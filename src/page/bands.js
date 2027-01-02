// The header and the footer. Each has a left, a middle and a right part, made of words and of fields such as the page number.
export const fieldNames={page:'Page number',pages:'Number of pages',title:'Name of the test',date:"Today's date"}
const element=(tag,className)=>{
  const node=document.createElement(tag)
  node.className=className
  return node
}
const valueOf=(field,{page,pages,title})=>({page:String(page),pages:String(pages),title,
  date:new Date().toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'})})[field]||''
function chip(field,facts) {
  const dom=element('span','field')
  dom.dataset.field=field
  dom.contentEditable='false'
  dom.textContent=valueOf(field,facts)
  return dom
}
/** @param {any} test @param {'header'|'footer'} which @param {number} page @param {number} pages */
export function drawBand(test,which,page,pages) {
  const band=element('div','band band-'+which),off=page===1 && !test.page.onFirst
  band.dataset.which=which
  band.classList.toggle('off',off)
  test.page[which].forEach((items,index)=>{
    const cell=element('div','band-cell')
    cell.dataset.side=['left','center','right'][index]
    if (!off) cell.append(...items.map(item=>typeof item==='string' ? document.createTextNode(item) : chip(item.field,{page,pages,title:test.title})))
    band.append(cell)
  })
  return band
}
const readCell=cell=>[...cell.childNodes].flatMap(node=>{
  const field=node instanceof HTMLElement ? node.dataset.field : ''
  if (field) return [{field}]
  const text=node.textContent.replace(/\s+/g,' ')
  return text ? [text] : []
}).reduce((items,item)=>{
  // Typing can leave several pieces of text beside each other.
  if (typeof item==='string' && typeof items.at(-1)==='string') items[items.length-1]+=item
  else items.push(item)
  return items
},[])

/** Writing in a header or footer, on the page itself. Every page shows the same words.
 * @param {{host:HTMLElement,getTest:()=>any,save:(which:string,cells:any[][])=>void,redraw:()=>void,opened:(open:boolean)=>void}} options */
export function editBands({host,getTest,save,redraw,opened}) {
  let active=null
  function start(cell) {
    if (active===cell) return
    if (active) end()
    active=cell
    const band=cell.closest('.band')
    band.classList.add('editing')
    cell.contentEditable='true'
    cell.setAttribute('role','textbox')
    cell.setAttribute('aria-label',`${band.dataset.which==='header'?'Header':'Footer'}, ${cell.dataset.side}`)
    cell.focus()
    getSelection()?.selectAllChildren(cell)
    getSelection()?.collapseToEnd()
    opened(true)
  }
  function end(keep=true) {
    if (!active) return
    const cell=active,band=cell.closest('.band'),{which}=band.dataset
    active=null
    cell.removeAttribute('contenteditable')
    band.classList.remove('editing')
    const index=[...band.children].indexOf(cell),cells=structuredClone(getTest().page[which])
    cells[index]=keep ? readCell(cell) : cells[index]
    opened(false)
    save(which,cells)
  }
  host.addEventListener('pointerdown',event=>{
    const cell=/** @type {HTMLElement} */(event.target).closest('.band-cell')
    if (!cell || active===cell) return
    event.preventDefault()
    start(cell)
  })
  host.addEventListener('keydown',event=>{
    if (!active) return
    event.stopPropagation()
    if (event.key==='Enter' || event.key==='Escape') {event.preventDefault();end(event.key==='Enter')}
    if (event.key==='Tab') {
      const cells=[...active.closest('.band').children],next=cells[cells.indexOf(active)+(event.shiftKey?-1:1)]
      event.preventDefault()
      if (!next) return
      const {page,which}=/** @type {HTMLElement} */(active.closest('.band')).dataset,{side}=next.dataset
      end()
      // At once, so what is typed next is in the next part already.
      redraw()
      const again=host.querySelector(`.band-${which}[data-page="${page}"] [data-side=${side}]`)
      if (again) start(again)
    }
  })
  host.addEventListener('paste',event=>{
    event.preventDefault()
    document.execCommand('insertText',false,(event.clipboardData?.getData('text/plain')||'').replace(/\s+/g,' '))
  })
  host.addEventListener('focusout',event=>{
    const next=/** @type {HTMLElement|null} */(event.relatedTarget)
    if (active && !active.contains(next) && !next?.closest?.('[data-band-tool]')) end()
  })
  return {
    get open() {return Boolean(active)},
    end,
    /** Puts a field where the cursor is in the header that is open. */
    insert(field) {
      if (!active) return
      const dom=chip(field,{page:1,pages:1,title:getTest().title}),selection=getSelection()
      active.focus()
      if (selection?.rangeCount && active.contains(selection.anchorNode)) {
        const range=selection.getRangeAt(0)
        range.deleteContents()
        range.insertNode(dom)
      } else active.append(dom)
      selection?.setPosition(active,[...active.childNodes].indexOf(dom)+1)
    },
    start(which,side='center') {
      const cell=host.querySelector(`.band-${which}:not(.off) [data-side=${side}]`)
      if (cell) start(cell)
    },
  }
}
