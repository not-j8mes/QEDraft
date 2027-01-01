// Headers and footers, written where they print. A press on the words of one, or two presses in the margin it belongs in,
// opens its three places over the page. A small bar beside them adds page numbers and the like.
import {Check,Minus,SlidersHorizontal} from 'lucide'
import {element,plainMessage} from './dom.js'
import {cleanRunning,createRunningEditor,runningPositions,runningSettings,runningStyle} from './running.js'

const names={header:'Header',footer:'Footer',firstHeader:'First page header',firstFooter:'First page footer'}
const dividers={header:'headerDivider',footer:'footerDivider',firstHeader:'firstHeaderDivider',firstFooter:'firstFooterDivider'}
/** @type {[string,any][]} */
const additions=[
  ['Page number',{type:'pageNumber'}],['Page 1 of 4',{type:'pageNumber',attrs:{format:'total'}}],
  ['Test title',{type:'runningField',attrs:{kind:'title'}}],['Date',{type:'runningField',attrs:{kind:'date'}}],
]

/** @param {any} options */
export function createPageRunning({overlay,isOn,getPage,getFields,getPaginator,getZoom,icon,finishEditing,started,save,openSetup}) {
  const {root,viewport}=overlay
  const cue=element('button','running-cue')
  cue.type='button'
  cue.tabIndex=-1
  cue.hidden=true
  root.append(cue)
  /** @type {any} */
  let open=null
  let cued=null,session=0
  const sheets=()=>/** @type {any[]} */([...document.querySelectorAll('#sheets > .sheet')])
  const length=name=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name))||0
  const inside=({clientX:x,clientY:y},box)=>x>=box.left && x<=box.right && y>=box.top && y<=box.bottom
  /** Which margin of which page a press is in, and whether there are words in it there. */
  /** @returns {{region:'header'|'footer',index:number,words:boolean,place:number}|null} */
  function bandAt(event) {
    const list=sheets(),index=list.findIndex(sheet=>inside(event,sheet.getBoundingClientRect()))
    if (index<0) return null
    const box=list[index].getBoundingClientRect(),zoom=getZoom()
    const region=event.clientY<box.top+length('--mt')*zoom ? 'header' : event.clientY>box.bottom-length('--mb')*zoom ? 'footer' : null
    if (!region) return null
    const words=[...list[index].querySelectorAll(`.running.${region}:not([hidden]) .running-slot > p`)].some(line=>{
      const range=document.createRange()
      range.selectNodeContents(line)
      return [...range.getClientRects()].some(rect=>rect.width && inside(event,{left:rect.left-4,right:rect.right+4,top:rect.top-4,bottom:rect.bottom+4}))
    })
    const third=(event.clientX-box.left)/box.width
    return {region,index,words,place:third<1/3 ? 0 : third<2/3 ? 1 : 2}
  }
  const button=(label,glyph,run,text)=>{
    const node=element('button','tool')
    node.type='button'
    node.title=label
    node.setAttribute('aria-label',label)
    if (glyph) node.append(icon(glyph,15))
    if (text) node.append(text)
    node.onpointerdown=event=>event.preventDefault()
    node.onclick=run
    return node
  }
  function close(toPage=false) {
    if (!open) return
    const {host,bar,editors,leave}=open
    open=null
    leave.abort()
    editors.forEach(item=>item.destroy())
    host.remove()
    bar.remove()
    document.querySelector('#sheets').removeAttribute('data-writing')
    if (toPage) viewport.focus({preventScroll:true})
  }
  /** @param {'header'|'footer'} region @param {number} index The page, from 0. @param {number} [place] Left, centre or right. */
  function edit(region,index,place=region==='footer'?2:0) {
    if (!finishEditing('running')) return
    close()
    const settings=structuredClone(runningSettings(getPage())),own=settings.pageOverrides?.[index+1]
    // A page without one is set up in the panel, because there is nothing to write in.
    if (own?.[region]==='hidden') return openSetup(region)
    const alone=own?.[region]==='custom' && Array.isArray(own[region+'Content'])
    const key=index===0 && settings.differentFirst && !alone ? (region==='header'?'firstHeader':'firstFooter') : region
    const cells=alone ? own[region+'Content'] : settings[key],name=alone ? `${names[region]} of page ${index+1}` : names[key]
    started()
    session++
    const host=element('div','page-running '+region),bar=element('div','page-toolbar running-bar'),leave=new AbortController(),problem=element('p','running-problem')
    host.setAttribute('role','group')
    host.setAttribute('aria-label',name)
    bar.setAttribute('role','toolbar')
    bar.setAttribute('aria-label',name)
    problem.setAttribute('role','status')
    Object.assign(host.style,runningStyle(settings))
    let focused=place
    const change=()=>{
      const content=editors.map(item=>item.getJSON())
      if (alone) own[region+'Content']=content
      else settings[key]=content
      store()
    }
    const store=()=>{
      try {
        const next=cleanRunning(settings)
        getPaginator().validateRunning(next)
        save(next,'running:'+session)
        problem.textContent=''
      } catch (error) {problem.textContent=plainMessage(error,'This does not fit on the page.')}
      problem.hidden=!problem.textContent
      showLine()
      overlay.refresh()
    }
    const shown=node=>{
      const number=index+1
      if (node.type.name==='pageNumber') return node.attrs.format==='total' ? `Page ${number} of ${getPaginator().getSnapshot().pageCount}` : String(number)
      return getFields()[node.attrs.kind]||''
    }
    const editors=runningPositions.map((label,at)=>{
      const slot=element('div','page-running-slot')
      slot.style.textAlign=['left','center','right'][at]
      slot.dataset.name=label==='Centre'?'Middle':label
      host.append(slot)
      const item=createRunningEditor(slot,cells[at],`${name}, ${label.toLowerCase()}`,()=>{focused=at;slot.classList.add('used')},shown)
      const empty=()=>slot.classList.toggle('empty',item.isEmpty)
      item.on('blur',()=>slot.classList.remove('used'))
      item.on('update',()=>{empty();change()})
      empty()
      return item
    })
    const line=button(region==='header'?'Line under the header':'Line above the footer',Minus,()=>{
      if (alone) {
        const on=line.getAttribute('aria-pressed')!=='true'
        own[region+'DividerMode']=on?'custom':'hidden'
        own[region+'Divider']=on
      } else settings[dividers[key]]=!settings[dividers[key]]
      store()
    },'Line')
    const showLine=()=>{
      const on=alone && own[region+'DividerMode'] ? own[region+'DividerMode']==='custom' : settings[alone?dividers[region]:dividers[key]]===true
      line.setAttribute('aria-pressed',String(on))
      host.dataset.divider=String(on)
    }
    const set=(...nodes)=>{
      const node=element('div','tool-set')
      node.append(...nodes)
      return node
    }
    bar.append(element('span','tool-name running-name',name),
      set(...additions.map(([label,node])=>button('Add '+label.toLowerCase(),null,()=>editors[focused].chain().focus().insertContent(node).run(),label))),
      set(line,button('More choices for headers and footers',SlidersHorizontal,()=>{close();openSetup(key)}),button('Done',Check,()=>close(true),'Done')),problem)
    problem.hidden=true
    showLine()
    root.append(host,bar)
    document.querySelector('#sheets').setAttribute('data-writing',`${region}-${index+1}`)
    open={region,index,host,bar,editors,leave}
    host.addEventListener('keydown',event=>{
      if (event.key==='Escape') {
        event.preventDefault()
        event.stopPropagation()
        close(true)
      } else if (event.key==='Tab') {
        const next=editors[focused+(event.shiftKey?-1:1)]
        if (!next) return
        event.preventDefault()
        next.commands.focus('end')
      }
    },true)
    document.addEventListener('pointerdown',event=>{
      const target=/** @type {any} */(event.target)
      if (!host.contains(target) && !bar.contains(target)) close()
    },{signal:leave.signal,capture:true})
    overlay.place()
    editors[place].commands.focus('end')
  }
  function placeOpen() {
    const sheet=sheets()[open.index]
    if (!sheet || !isOn()) return close()
    // The band was just hidden under these boxes. They are as wide as it is, and as large as the page is now.
    const box=overlay.measure(sheet),zoom=getZoom(),settings=runningSettings(getPage()),seen=overlay.visible()
    const {host,bar,region}=open,left=box.left+length('--ml')*zoom,width=length('--pw')-length('--ml')-length('--mr')
    Object.assign(host.style,{left:left+'px',width:width+'px',transform:`scale(${zoom})`})
    const tall=host.offsetHeight*zoom,edge=settings[region+'Distance']*zoom
    const top=region==='header' ? box.top+edge : box.bottom-edge-tall
    host.style.top=top+'px'
    const {offsetWidth,offsetHeight}=bar,under=region==='header' ? top+tall+8 : top-offsetHeight-8
    bar.style.left=Math.max(seen.left+8,Math.min(seen.right-offsetWidth-8,left))+'px'
    bar.style.top=Math.max(seen.top+6,Math.min(seen.bottom-offsetHeight-6,under))+'px'
  }
  overlay.add({name:'running',place(on) {
    if (!on || overlay.dragging || open) cue.hidden=true
    if (open) placeOpen()
  },changed() {cue.hidden=true}})

  // A small name in the margin says that something can be written there.
  viewport.addEventListener('pointermove',event=>{
    if (!isOn() || open || overlay.dragging || event.buttons || event.pointerType==='touch') {cue.hidden=true;return}
    if (cue.contains(event.target)) return
    const band=root.contains(event.target) ? null : bandAt(event)
    cued=band
    cue.hidden=!band
    if (!band) return
    const box=overlay.measure(sheets()[band.index])
    cue.textContent='Edit '+band.region
    cue.style.left=box.right-cue.offsetWidth-8+'px'
    cue.style.top=band.region==='header' ? box.top+6+'px' : box.bottom-cue.offsetHeight-6+'px'
  },{passive:true})
  viewport.addEventListener('pointerleave',()=>{cue.hidden=true})
  cue.onpointerdown=event=>event.preventDefault()
  cue.onclick=()=>{if (cued) edit(cued.region,cued.index)}
  // The text of the test is under the whole page, so a press on a header would put the cursor in the first line.
  viewport.addEventListener('mousedown',event=>{
    if (!isOn() || event.button || root.contains(/** @type {any} */(event.target))) return
    if (bandAt(event)?.words) {event.preventDefault();event.stopPropagation()}
  },true)
  viewport.addEventListener('click',event=>{
    if (!isOn() || root.contains(/** @type {any} */(event.target))) return
    const band=bandAt(event)
    if (!band || !band.words && event.detail<2) return
    event.stopPropagation()
    edit(band.region,band.index,band.place)
  },true)
  return {edit,close}
}
