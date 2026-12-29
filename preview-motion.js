// Opening or closing the printed page is one movement: the page slides at the right while the writing panel gives
// up, or takes back, the same room, so the gap between them never changes.
//
// Everything is laid out for where it will end before anything moves. The page is only shifted, so it is never
// fitted or paginated on the way. The header and the tools of the writing panel are arranged by its width, so they
// change once, at the start, and then each control travels from its old place to its new one.
import {$} from './dom.js'
import {separatorWidth} from './workspace-layout.js'

const lessMotion=matchMedia('(prefers-reduced-motion: reduce)')
// What travels as one piece. A piece inside another goes with it.
const piece='h2,button,select,label,p,#questionTrail,.mark-problem,.question-navigation,.quick-math,.menu-wrap,.insert-menu,.tool-group,.font-tools'
const words='.header-action-label,.insert-label,.format-label'
const indented='#questionEditors .question-part :is(.part-number,.question-document,.answer-space,.part-answer-space)'
const block='#questionEditors > *,#teacherAnswer,#questionFooter,.setup-form > *'

const box=node=>node.getBoundingClientRect()
// Where a piece is. For a heading that is where its words are, without the slash in front of them.
const spot=node=>{
  if (node.localName!=='h2') return box(node)
  const range=document.createRange()
  range.selectNodeContents(node)
  return range.getBoundingClientRect()
}
// Words that give way to an icon can keep a box one pixel wide, for people who use a screen reader.
const shown=node=>box(node).width>1
const editorPanel=workspace=>[...workspace.querySelectorAll('.question-panel')].find(shown)
const bandsOf=panel=>[...panel.querySelectorAll(':scope > .panel-heading,.editor-command-bar')].filter(shown)
const piecesOf=band=>[...band.querySelectorAll(piece)]
  .filter(node=>shown(node) && !node.closest('.math-popover') && !band.contains(node.parentElement.closest(piece)))

/** Where the page and the writing panel are, even in the middle of a movement. */
function look(panel,page) {
  const style=getComputedStyle(panel),paper=getComputedStyle(page)
  const column=box(panel).left+parseFloat(style.getPropertyValue('--column-start'))
  return {
    indents:new Map([...panel.querySelectorAll(indented)].map(node=>[node,box(node).left-column])),
    panel:box(panel),sidebar:box($('outlinePanel')).width,start:style.getPropertyValue('--column-start'),end:style.getPropertyValue('--column-end'),
    opacity:paper.visibility==='hidden'?0:Number(paper.opacity),
    words:new Set([...panel.querySelectorAll(words)].filter(shown)),
    bands:new Map(bandsOf(panel).map(band=>{
      const edge=box(band),{paddingLeft,paddingRight}=getComputedStyle(band)
      /** @returns {[Element,{x:number,y:number}]} */
      const place=(node,origin)=>[node,{x:spot(node).left-origin.left,y:spot(node).top-origin.top}]
      // The arrow after a word closes up to the icon when the word goes, so it also moves inside its button.
      const arrows=[...band.querySelectorAll('.menu-chevron')].filter(shown)
      return [band,{height:edge.height,paddingLeft,paddingRight:parseFloat(paddingRight),
        pieces:new Map([...piecesOf(band).map(node=>place(node,edge)),...arrows.map(node=>place(node,box(node.parentElement)))])}]
    })),
  }
}

/** Keeps what is at the top of the writing in place while its lines wrap to another width. @param {Element} panel */
function holdScroll(panel) {
  const scroller=panel.querySelector('.question-scroll,.setup-content')
  if (!scroller?.scrollTop) return ()=>{}
  const top=()=>box(scroller).top
  const anchor=[...scroller.querySelectorAll(block)].find(node=>shown(node) && box(node).bottom>top()+90)
  if (!anchor) return ()=>{}
  const place=box(anchor).top-top()
  return ()=>{
    const drift=box(anchor).top-top()-place
    if (Math.abs(drift)>.5) scroller.scrollTop+=drift
  }
}

/** @type {Animation[]} */
let moving=[]
let settled=Promise.resolve()
/** Resolves once the page has arrived. */
export const previewSettled=()=>settled

/** Runs `change`, which opens or closes the page, and moves the panels from where they were to where they are now.
 * Another call in the middle of a movement goes on from there. @param {HTMLElement} workspace @param {()=>void} change */
export function movePreview(workspace,change) {
  const panel=editorPanel(workspace),page=$('pdfPreview')
  // On a small screen the page covers the writing, and on a full one there is no writing to move.
  if (lessMotion.matches || !panel || !shown($('previewToggle'))) return change()
  const before=look(panel,page)
  const hold=holdScroll(panel)
  workspace.dataset.moving=''
  change()
  for (const animation of moving) animation.cancel()
  const after=look(panel,page)
  const style=getComputedStyle(workspace)
  const length=style.getPropertyValue('--dur-panel').trim()
  const timing={duration:parseFloat(length)*(length.endsWith('ms')?1:1000),easing:style.getPropertyValue('--ease').trim()}
  /** @type {Animation[]} */
  const started=[]
  const play=(node,...steps)=>{started.push(node.animate(steps,timing))}
  // By position and not by a transform, which browsers draw a frame ahead of the edge that everything travels with.
  const slide=(node,x,y=0)=>play(node,{position:'relative',left:x+'px',top:y+'px'},{position:'relative',left:'0px',top:'0px'})
  // What is new waits until the rest has moved out of its way.
  const appear=node=>play(node,{opacity:0},{opacity:0,offset:.85},{opacity:1})

  const width=after.panel.width,spare=Math.max(0,before.panel.width-width)
  const frame=(view,shift)=>({width:view.panel.width+'px','--column-start':view.start,'--column-end':view.end,
    ...(before.panel.left===after.panel.left?{}:{transform:`translateX(${shift}px)`})})
  play(panel,frame(before,before.panel.left-after.panel.left),frame(after,0))

  // In a narrow window the sidebar gives up some room as well. Its margin makes up the difference, so that what is
  // beside it stays laid out for the end.
  if (before.sidebar && after.sidebar && before.sidebar!==after.sidebar)
    play($('outlinePanel'),{flexBasis:before.sidebar+'px',marginRight:after.sidebar-before.sidebar+'px'},{flexBasis:after.sidebar+'px',marginRight:'0px'})

  const open=workspace.dataset.preview==='shown'
  const rest=box(page).left
  const paper=(view,opacity)=>({visibility:'visible',opacity,right:rest-view.panel.right-separatorWidth+'px'})
  play(page,paper(before,before.opacity),paper(after,open?1:0))

  for (const [band,now] of after.bands) {
    const was=before.bands.get(band)
    if (!was) continue
    // The band is as wide as the panel, but what is in it already has the room it will have at the end.
    const size=(height,extra)=>({height:height+'px',minWidth:width+'px',paddingLeft:now.paddingLeft,paddingRight:now.paddingRight+extra+'px'})
    play(band,size(was.height,spare),size(now.height,0))
    for (const [node,to] of now.pieces) {
      const from=was.pieces.get(node)
      if (!from) appear(node)
      else if (Math.hypot(from.x-to.x,from.y-to.y)>.5) slide(node,from.x-to.x,from.y-to.y)
    }
  }
  // Parts step in by less in a narrow panel.
  for (const [node,to] of after.indents) {
    const from=before.indents.get(node)
    if (Math.abs(from-to)>.5) slide(node,from-to)
  }
  for (const node of after.words) if (!before.words.has(node)) appear(node)

  moving=started
  const follow=()=>{
    if (moving!==started) return
    hold()
    requestAnimationFrame(follow)
  }
  follow()
  settled=Promise.allSettled(started.map(animation=>animation.finished)).then(()=>{
    if (moving!==started) return
    moving=[]
    delete workspace.dataset.moving
    hold()
  })
}
