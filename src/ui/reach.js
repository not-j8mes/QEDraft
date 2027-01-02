// What a press on the paper will edit. The highlight under the pointer and the press itself both ask here, so that what is
// shown is always what is opened.

/** `label` chooses a whole question, `mark` changes its marks, `object` is something that is pressed by itself, and `words` is
 * a place to write. `native` says that the pointer is on the words, where the browser finds the letter by itself.
 * @typedef {{kind:'label'|'mark'|'object'|'words',question:HTMLElement|null,block:HTMLElement,native:boolean}} Reach */

const lines='p,h1,h2,h3,.section',objects='.math,.math-block,.diagram,.picture,.answer-space,.answer-blank,.page-break,.total'
/** How far outside of something the pointer is, down and across. */
const away=({left,right,top,bottom},x,y)=>({down:Math.max(top-y,y-bottom,0),across:Math.max(left-x,x-right,0)})
const near=(boxes,x,y)=>boxes.map(({dom,box})=>({dom,box,...away(box,x,y)})).sort((a,b)=>a.down-b.down || a.across-b.across)[0]
const measured=list=>[...list].map(dom=>({dom,box:dom.getBoundingClientRect()})).filter(({box})=>box.height>1 && box.width>1)
/** The blocks of a question or of the page. The parts of a question count each by itself. */
const blocksOf=parent=>measured([...(parent.matches('.question') ? parent.querySelector(':scope > .question-content') : parent).children].flatMap(dom=>dom.matches('.gap') ? [] : dom.matches('.parts') ? [...dom.children].filter(part=>part.matches('.question')) : [dom]))
/** The lines to write on that belong to a question itself, or to one block. */
const linesOf=parent=>parent.matches(lines) ? [parent] : [...parent.querySelectorAll(lines)].filter(dom=>!parent.matches('.question') || dom.closest('.question')===parent)

/** @param {HTMLElement} root The paper. @param {EventTarget|null} target @param {number} x @param {number} y @param {number} zoom @returns {Reach|null} */
export function reachOf(root,target,x,y,zoom) {
  if (!(target instanceof Element) || !root.contains(target)) return null
  const owner=/** @type {HTMLElement|null} */(target.closest('.question')),object=/** @type {HTMLElement|null} */(target.closest(objects))
  const mark=/** @type {HTMLElement|null} */(target.closest('.mark'))
  if (mark && owner) return {kind:'mark',question:owner,block:mark,native:false}
  if (object && root.contains(object)) return {kind:'object',question:owner,block:object,native:true}
  // A number is small, so a little room around it belongs to it.
  const label=measured(root.querySelectorAll('.question-label')).find(({box})=>x>=box.left-7 && x<=box.right+5 && y>=box.top-3 && y<=box.bottom+3)?.dom
  if (label) return {kind:'label',question:label.parentElement,block:label,native:false}
  const line=/** @type {HTMLElement|null} */(target.closest(lines+',li,td,th'))
  if (line && root.contains(line)) return {kind:'words',question:owner,block:line,native:true}
  // Beside the words, the row that the pointer is in counts, all the way to the edges of the paper.
  let question=owner,found=near(blocksOf(owner||root),x,y)
  if (!owner && (!found || found.down>16*zoom || found.across>130*zoom)) return null
  while (found?.dom.matches('.question')) {
    // Left of the letters of its parts, under its number, is the question that they are in.
    const inside=found.dom.parentElement?.matches('.parts') ? measured(found.dom.parentElement.children).filter(({dom})=>dom.matches('.question')) : []
    if (question && inside.length && x<Math.min(...inside.map(({box})=>box.left))-7) {
      const own=near(measured(linesOf(question)),x,y),label=/** @type {HTMLElement|null} */(question.querySelector(':scope > .question-label'))
      // One with no words of its own is chosen as a whole.
      return own ? {kind:'words',question,block:own.dom,native:false} : label && {kind:'label',question,block:label,native:false}
    }
    question=found.dom
    found=near(blocksOf(question),x,y)
  }
  if (!found) return null
  const own=near(measured(linesOf(found.dom)),x,y)||question && near(measured(linesOf(question)),x,y)
  return own ? {kind:'words',question,block:own.dom,native:false} : null
}

/** The letter of a line that is nearest to the pointer. @param {any} view @param {HTMLElement} block @param {number} x @param {number} y */
export function letterAt(view,block,x,y) {
  const first=view.posAtDOM(block,0),last=view.posAtDOM(block,block.childNodes.length),box=block.getBoundingClientRect()
  if (x<=box.left && y<=box.top) return first
  const inside=(value,from,to)=>Math.max(from+2,Math.min(to-2,value)),found=view.posAtCoords({left:inside(x,box.left,box.right),top:inside(y,box.top,box.bottom)})
  return found && found.pos>=first && found.pos<=last ? found.pos : x<box.left+box.width/2 ? first : last
}
