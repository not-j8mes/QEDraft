# QEDraft: edit on the printed page

**Written on 27 December 2026 for the working tree on top of `6dc093d`. This is only a plan. None of it has been applied to the project.** The plan that was here before is finished and can be read with `git show 6dc093d:PLAN.md`.

**Outcome.** A teacher shapes a test on the page that will print. Going to the bottom edge of a question shows an arrow, and dragging it gives students more room to write. Marks, order, picture sizes and undo work on the page too.

**Phase 2 is what was asked for.** Phase 1 prepares it. Phases 3, 4 and 5 are the other improvements for editing in the preview. Read sections 2, 3 and 4 first, then one phase at a time. Most of the length is complete code.

| Phase | What it adds | Needs |
| --- | --- | --- |
| 1. Groundwork | Tested rules for sizes and pages, and a fix for an empty extra page | |
| 2. The arrow | Drag the bottom edge of a question, a menu for the kind of space, corner handles for pictures and diagrams | 1 |
| 3. Undo | Undo and Redo above the page, and undo that stays on the page | 2 |
| 4. Click to edit | Marks change where they print, a click puts the cursor at the word, equations open | 2 |
| 5. The grip | Drag to reorder, one menu of actions, right-click | 4 |
| 6. Final checks | Everything once more, and a list to go through by hand | all |

**How this was tested.** All code below ran in a throwaway copy of the project, not in the project itself. The phases were then applied from this file to a clean copy, one after another, with the script in section 2. After every phase, lint, types, 122 unit tests, the build and all browser suites passed: 39 suites after Phase 1, then 41, 42, 43 and 44, in Google Chrome on a Mac. Not tried: other browsers, the Linux computer that runs the tests on GitHub, a real touch screen (touch was simulated) and a real printer.

## 1. What the teacher gets

| On the page | What happens |
| --- | --- |
| Go to the bottom edge of a question | An arrow (↕) appears there, with a small ⌄ beside it. The whole edge can be dragged, not only the arrow. |
| Drag it | The page redraws while the pointer moves, and a label says how much room there is, such as "4 lines · 1 in". Alt, or Option on a Mac, gives an exact size. Escape puts it back. |
| Drag a question that has no room yet | It gets **Room for working**. Dragging a space nearly closed takes it away. |
| Drag past the end of the page | The label says "fills the page", then "moves to page 2", or "continues on page 2" for a question that may be split. It only goes there when the button is let go, and the view follows. |
| ⌄, or a click on the arrow | The six kinds of answer space, **Fill the rest of the page**, and for a part **Same space for every part**. |
| ↑ and ↓ on the arrow | The same from the keyboard. |
| Point at a picture or a diagram | A handle on its corner changes its size. |
| Undo and Redo above the page | Also ⌘Z or Ctrl+Z while working on the page, which now stays there. |
| Click the marks | They can be typed right there. Tab goes on to the next question. |
| Click a word, an equation or a picture | The cursor goes to that letter, the equation opens, the picture is selected. |
| ⠿ beside a question | Drag to move it, click for its actions. A right-click anywhere on a question opens the same menu. |

On a touch screen nothing can hover, so the arrow and the grip stay at the selected question. A tap on the end of another question brings the arrow there.

### Choices the owner may want to change

- A new space starts as blank room, not as lines. That is the `'Blank'` in `spaceAt` in `page-space.js`.
- Clicking printed marks used to go to the **Marks** field in the writing panel. Phase 4 changes that, and one existing test with it.
- Phases 3, 4 and 5 are extras. The request is met after Phase 2.

## 2. How to work with this plan

### Before you start

**The project has changes that are not committed, and this plan is written on top of them.** They are the owner's work. Never go back with `git checkout`, `git restore`, `git stash`, `git reset` or `git clean`, because that would delete them. Do not commit or push unless the owner asks.

Check that the files are still the ones this plan was written for:

```sh
git hash-object app.js authoring.js feedback.js index.html pagination.js styles.css
```

```text
3deeebc7e60dfa7a482c060a75f072c4a2787256  app.js
9e17cd66e16c37e8dcf1edc219881adc99812970  authoring.js
1662a863dbb4eb719b4c4add0e52cf9bba9950a1  feedback.js
c088fa08038ce98431f940ee3c4fc5c9e73c359d  index.html
882fff6b31f19ae8a9fd52ee13c763663ec1789d  pagination.js
bee66be11c2868a0c94e52b910690f90ca9f5124  styles.css
```

If one differs, somebody has worked on it since. That is no reason to stop. The edits below are found by their text, not by line number, and the script refuses to change anything when one does not fit. Then read the code around that place and make the same change by hand.

Run the gate below once before Phase 1. On 27 December it gave 104 unit tests and 39 browser suites, all passing. If something fails before you have changed anything, tell the owner instead of working around it.

### Apply a phase

Do one phase at a time, in order, and run its checks before the next one. Every phase leaves a working app.

The code does not have to be retyped. Save this outside the project as `/tmp/apply-plan.mjs`, and run `node /tmp/apply-plan.mjs 1` in the project folder. It creates the new files and makes the edits of that phase, or changes nothing and says which step does not fit.

```js
// Applies one phase of PLAN.md exactly as written. Nothing is changed unless every edit in the phase fits.
// From the project folder: node /tmp/apply-plan.mjs 1
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'

const phase=process.argv[2],files=new Map()
const stop=message=>{console.error(`${message}\nNothing was changed.`);process.exit(1)}
const section=readFileSync('PLAN.md','utf8').split(/^## /m).find(part=>part.startsWith(`Phase ${phase}:`))
if (!section) stop(`PLAN.md has no phase ${phase}.`)
for (const step of section.split(/^### /m).slice(1)) {
  const title=step.split('\n',1)[0],path=title.match(/`([^`]+)`/)?.[1]
  const blocks=[...step.matchAll(/^(Create|Find|From|Through|Delete|Replace with):\n\n```\w*\n([\s\S]*?)^```$/gm)]
  for (let at=0;at<blocks.length;at++) {
    const [,kind,text]=blocks[at]
    if (kind==='Create') {
      if (existsSync(path)) stop(`${title}: the file is already there.`)
      files.set(path,text)
      continue
    }
    const now=files.get(path)??readFileSync(path,'utf8'),start=('\n'+now).indexOf('\n'+text)
    if (start<0 || ('\n'+now).indexOf('\n'+text,start+1)>=0) stop(`${title}: this has to be in ${path} exactly once.\n${text}`)
    let end=start+text.length
    if (kind==='From') {
      const last=blocks[++at][2],line=now.indexOf('\n'+last,end-1)
      if (line<0) stop(`${title}: this has to follow in ${path}.\n${last}`)
      end=line+1+last.length
    }
    files.set(path,now.slice(0,start)+(kind==='Delete'?'':blocks[++at][2])+now.slice(end))
  }
}
const before=mkdtempSync(join(tmpdir(),`qedraft-before-phase-${phase}-`))
for (const [path,text] of files) {
  const old=existsSync(path)
  if (old) {
    mkdirSync(dirname(join(before,path)),{recursive:true})
    copyFileSync(path,join(before,path))
  }
  writeFileSync(path,text)
  console.log(old?'changed':'created',path)
}
console.log(`The files as they were before are in ${before}`)
```

By hand works as well. **Create** is a whole new file. **Find** and **Delete** are whole lines that are in the file exactly once. **From** and **Through** are the first and last lines of a longer block, and everything between them goes too. Copy the code exactly, including the comments.

### Check a phase

This is the gate. All of it has to pass.

```sh
unset QEDRAFT_OUTPUT QEDRAFT_TEST_PDF_DIR QEDRAFT_SCREENSHOTS QEDRAFT_TEST_URL
npm run lint && npm run typecheck && npm test && npm run build && npm run test:browser
```

The browser suites take two to three minutes. One suite: `npm run test:browser -- page-space`. One check in it: put `QEDRAFT_CHECK="Escape"` in front. If a check fails, find out why. Do not loosen the check.

### Go back

The script prints the folder where it kept the files as they were. Copy those back and delete the files the phase created. The folder is a temporary one that a restart can empty, so copy it somewhere safe if you stop halfway. Go back one phase at a time, the last one first. When you work by hand, copy the files somewhere safe before you begin.

## 3. How it works

```text
pointer ─► page-overlay ─► page-space, page-resize ─► draft ─► composeAssessment ─► page ─► layout
             (one drag        (what size is meant)                 (drawn, not saved)        │
              at a time)              ▲                                                      │
                                      └──────── page-fit: is it still on the same page? ◄────┘
button let go ─► saveSpace or saveContent ─► updateAssessment ─► one undo step ─► saved
```

| File | What it is for |
| --- | --- |
| `answer-space.js` | Kinds of space, their limits, where a drag stops, how a size is described. No page. |
| `page-fit.js` | The largest size that leaves a question on its page. No page elements. |
| `page-map.js` | What on the page belongs to what in the prompt. |
| `page-overlay.js` | The layer the tools lie on, and how a press is followed. |
| `page-space.js`, `page-resize.js`, `page-marks.js`, `page-move.js` | One tool each. They know nothing about each other. |
| `app.js` | Hands the tools what they need, and is the only one that changes the test. |

### Rules that hold in every phase

1. **Nothing on the page is a control.** Everything inside `#printEditor` is copied to paper. Tools go into `#pageTools`, beside the page.
2. **Nothing is saved during a drag.** The size is a draft. The test changes once, when the button is let go, and that is one undo step.
3. **A question stays on its page while it is dragged.** It moves when the button is let go.
4. **Every other command puts a drag back first,** through `finishEditing`.
5. **Review and Clean view have no tools.** `isEditing` in `app.js` decides that.
6. **Tools get what they need from `app.js` as options.** They import small helpers, never `app.js`.
7. **Everything has a way without dragging:** arrow keys and ⌄ for space, **Move up** and **Move down** in the menu for order, the fields in the writing panel for pictures.
8. **Words on screen** are plain and short: "answer space", "part", "page", never "node", "block" or "element".

## 4. Traps

All of these happened while this was built. The code below already avoids them. They are listed so that nobody tidies a fix away.

| What went wrong | Why | What prevents it |
| --- | --- | --- |
| The drag froze after its first step | `finishEditing` puts back any drag, including the one that is just starting | In `follow`, `stop` is set only after `finishEditing` and `begin` |
| On a touch screen the drag ended at once | A finger is first held by the icon inside the handle. When the handle takes over, the icon reports a lost pointer | `lostpointercapture` counts only when it comes from the handle itself |
| Escape during a drag opened the menu | The button is still down after Escape, and letting go makes a click | `abandon` waits for that click and swallows it |
| Undo during a drag also undid an older change | The drag was put back, and then history took a step | `changeHistory` stops after putting the drag back |
| Every press of an arrow key was its own undo step | `selectQuestion` starts a new step, even for the question that is already selected | `selectOnPage` selects only when it has to |
| A page too many | The read-only page got an empty last line | `trailingNode:false`, step 1.10 |
| A coordinate plane stopped at 648 of 650 | The size was rounded after the limit | `settleHeight` applies the limit last |
| The cursor always landed at the start of the line | The two editors have different schemas, so their node types are never equal | `placeInPrompt` compares names |
| The tools were gone after the page was closed and opened again | Its size had not changed, so nothing asked them to look again | A `MutationObserver` in `page-overlay.js` |
| A short part beside a long one had no arrow at the bottom | Its cell ends where its words end, not where the row ends | A second edge with `short`, in `readEdges` |
| On a phone, ⌄ was too small to tap while marks were typed | The marks field lay over the arrow of the same question | `.page-tools:has(.page-marks) .resting` in `styles.css` |
| A test passed that should have failed | `#pageTools` has no size of its own, so it never counts as visible | Tests look at `#spaceHandle` |

One more, for the drag: use `paginator.layout()`, not `schedule()`. The next line has to know which page the question is on.

## Phase 1: Groundwork

**Goal.** Put the sums and rules into small files with no page behind them, so they can be tested alone, and let the page draw a size that is not saved yet. Teachers see one difference: a test whose last question ends near the bottom of a page no longer gets an empty extra page.

**Files.** New: `answer-space.js`, `page-fit.js`, `page-map.js` and a `.test.js` for each. Changed: `app.js`, `authoring.js`, `pagination.js`, `styles.css`.

### 1.1 New file `answer-space.js`

The first part moves here from `app.js` unchanged. The rest decides where a drag may stop and how a size is described. In `settleHeight` the largest size is applied last on purpose: 650 is not a whole number of steps, and a coordinate plane has to be able to reach it.

Create:

```js
// The room students get to write in: which kinds there are, how large each can print, and the sizes a drag stops at.

/** Label, saved name and starting height of each kind. */
/** @type {[string,string,number][]} */
export const answerSpaces=[
  ['None','None',96],['One line','Answer line',28],['Lined space','Lined',96],
  ['Room for working','Blank',144],['Graph paper','Graph paper',144],['Coordinate plane','Coordinate plane',144],
]
// How small and how tall each kind can print. A saved height outside this prints at the nearest one.
export const spaceLimits=work=>work==='Coordinate plane'?[65,650]:[16,768]
export const printedHeight=({work,height})=>{
  const [least,most]=spaceLimits(work)
  return Math.max(least,Math.min(most,height))
}
export const inches=pixels=>+(pixels/96).toFixed(2)
// Whole lines and whole squares look right on paper. Other kinds move in eighths of an inch.
export const spaceStep=work=>work==='Lined'?24:work==='Graph paper'?16:12
/** The height a drag asks for, at a size worth printing. Nearly closed means no space at all.
 * @param {string} work @param {number} height @param {boolean} [exact] Skips the steps, not the limits. */
export function settleHeight(work,height,exact=false) {
  const [least,most]=spaceLimits(work)
  if (height<least/2) return 0
  const step=exact?1:spaceStep(work)
  return Math.min(most,Math.max(Math.ceil(least/step)*step,Math.round(height/step)*step))
}
/** One step up or down from the keyboard. */
export function nextHeight(work,height,direction) {
  const step=spaceStep(work)
  const next=(direction>0?Math.floor(height/step)+1:Math.ceil(height/step)-1)*step
  if (next<spaceLimits(work)[0]) return direction>0?settleHeight(work,spaceLimits(work)[0]):0
  return settleHeight(work,next)
}
// The lines are 24 pixels apart and the first one is 23 down.
const lines=height=>Math.max(0,Math.ceil((height-23)/24))
export function describeHeight(work,height) {
  if (work==='None' || !height) return 'No answer space'
  const size=inches(height)+' in'
  return work==='Lined' ? `${lines(height)} ${lines(height)===1?'line':'lines'} · ${size}` : size
}
```

### 1.2 New file `answer-space.test.js`

Create:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import {describeHeight,nextHeight,settleHeight} from './answer-space.js'

test('a drag stops at whole lines, whole squares and eighths of an inch',()=>{
  assert.equal(settleHeight('Lined',107),96)
  assert.equal(settleHeight('Lined',109),120)
  assert.equal(settleHeight('Graph paper',150),144)
  assert.equal(settleHeight('Blank',100),96)
})
test('an exact drag keeps the pixel but not a size that cannot print',()=>{
  assert.equal(settleHeight('Blank',101.4,true),101)
  assert.equal(settleHeight('Blank',9000,true),768)
  assert.equal(settleHeight('Blank',10,true),16)
})
test('nearly closed is no space at all',()=>{
  assert.equal(settleHeight('Blank',7),0)
  assert.equal(settleHeight('Lined',-40),0)
  assert.equal(settleHeight('Coordinate plane',30),0)
})
test('every size a drag gives can print',()=>{
  for (const work of ['Lined','Blank','Graph paper','Coordinate plane'])
    for (let height=0;height<1000;height+=7) {
      const settled=settleHeight(work,height)
      const [least,most]=work==='Coordinate plane'?[65,650]:[16,768]
      assert(settled===0 || settled>=least && settled<=most,`${work} ${height} gives ${settled}`)
    }
  // The largest plane is not a whole number of steps, and it can still be reached.
  assert.equal(settleHeight('Coordinate plane',900),650)
})
test('the arrow keys go one step at a time and close the space at the end',()=>{
  assert.equal(nextHeight('Lined',96,1),120)
  assert.equal(nextHeight('Lined',100,1),120)
  assert.equal(nextHeight('Lined',100,-1),96)
  assert.equal(nextHeight('Blank',0,1),24)
  assert.equal(nextHeight('Blank',24,-1),0)
  assert.equal(nextHeight('Coordinate plane',650,1),650)
})
test('a size is described the way a teacher would say it',()=>{
  assert.equal(describeHeight('Lined',96),'4 lines · 1 in')
  assert.equal(describeHeight('Lined',47),'1 line · 0.49 in')
  assert.equal(describeHeight('Blank',144),'1.5 in')
  assert.equal(describeHeight('None',96),'No answer space')
  assert.equal(describeHeight('Blank',0),'No answer space')
})
```

### 1.3 `app.js`: use the helpers from the new file

Add the import below the one for `shortcuts.js`, then take the old copy out. `drawSpace`, which follows it, stays.

Find:

```js
import {createShortcuts,scopeNames} from './shortcuts.js'
```

Replace with:

```js
import {createShortcuts,scopeNames} from './shortcuts.js'
import {answerSpaces,inches,printedHeight,spaceLimits} from './answer-space.js'
```

Delete:

```js
const answerSpaces=[
  ['None','None',96],['One line','Answer line',28],['Lined space','Lined',96],
  ['Room for working','Blank',144],['Graph paper','Graph paper',144],['Coordinate plane','Coordinate plane',144],
]
// How small and how tall each kind can print. A saved height outside this prints at the nearest one.
const spaceLimits=work=>work==='Coordinate plane'?[65,650]:[16,768]
const printedHeight=({work,height})=>{
  const [least,most]=spaceLimits(work)
  return Math.max(least,Math.min(most,height))
}
const inches=pixels=>+(pixels/96).toFixed(2)
```

### 1.4 New file `page-fit.js`

While the button is down a question must not jump to another page, because the page would run away from the pointer. `createFit` draws the size asked for, and when that would move the question it looks for the nearest size that does not. It looks once in each direction and remembers the answer, so a long drag stays quick.

Create:

```js
// How far a size can go on the page before its question has to leave it.

/** The first and last page with this question on it. @returns {[number,number]} */
export function pagesOf({pages},id) {
  const found=pages.filter(page=>page.questions.includes(id)).map(({page})=>page)
  return [found[0]??1,found.at(-1)??1]
}
export function describeMove([first,last],[toFirst,toLast]) {
  if (toFirst!==first) return `moves to page ${toFirst}`
  return toLast>last ? `continues on page ${toLast}` : `moves to page ${toLast}`
}
/**
 * Draws sizes one after another while a pointer is held down. A size that would send the question to another page is
 * not drawn, because the page would jump away from the pointer. The nearest size that leaves it in place is drawn instead.
 * @param {{id:string,original:number,grain?:number,draw:(size:number)=>void,getSnapshot:()=>any}} options
 *   `grain` is the step a limit is rounded to, such as one line.
 */
export function createFit({id,original,grain=1,draw,getSnapshot}) {
  const read=()=>pagesOf(getSnapshot(),id)
  const home=read()
  let low=original,high=original,lowest=false,highest=false,drawn=original,away=''
  const show=size=>{
    if (size===drawn) return
    drawn=size
    draw(size)
  }
  const stays=size=>{show(size);return String(read())===String(home)}
  // Halves the distance between a size that stays and one that does not, both counted in whole steps.
  const last=(good,bad)=>{
    while (Math.abs(bad-good)>1) {
      const middle=Math.round((good+bad)/2)
      if (stays(middle*grain)) good=middle
      else bad=middle
    }
    return good*grain
  }
  return {
    /** @returns {{drawn:number,away:string}} What is on the page now, and where the size asked for would go instead. */
    draw(size) {
      if (size>high && highest) show(high)
      else if (size<low && lowest) show(low)
      else if (stays(size)) {low=Math.min(low,size);high=Math.max(high,size)}
      else {
        away=describeMove(home,read())
        if (size>high) {high=Math.max(high,last(Math.floor(high/grain),Math.ceil(size/grain)));highest=true;show(high)}
        else {low=Math.min(low,last(Math.ceil(low/grain),Math.floor(size/grain)));lowest=true;show(low)}
      }
      return {drawn,away:drawn===size?'':away}
    },
  }
}
```

### 1.5 New file `page-fit.test.js`

Create:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import {createFit,describeMove,pagesOf} from './page-fit.js'

// A page with `room` for this question. With `split`, a larger one continues on the next page. Otherwise it moves there.
function setup({room,original=96,grain=1,split=false}) {
  const drawn=[]
  let size=original
  const getSnapshot=()=>({pages:size<=room ? [{page:1,questions:['q']},{page:2,questions:['other']}]
    : [{page:1,questions:split?['q']:[]},{page:2,questions:['q','other']}]})
  return {drawn,fit:createFit({id:'q',original,grain,getSnapshot,draw:value=>{size=value;drawn.push(value)}})}
}
test('sizes that fit are drawn as asked',()=>{
  const {fit,drawn}=setup({room:300})
  assert.deepEqual(fit.draw(120),{drawn:120,away:''})
  assert.deepEqual(fit.draw(60),{drawn:60,away:''})
  assert.deepEqual(drawn,[120,60])
})
test('a size that would leave the page stops at the largest one that stays',()=>{
  const {fit}=setup({room:300})
  assert.deepEqual(fit.draw(500),{drawn:300,away:'moves to page 2'})
  assert.deepEqual(fit.draw(300),{drawn:300,away:''})
  assert.deepEqual(fit.draw(200),{drawn:200,away:''})
})
test('the limit is a whole number of lines',()=>{
  const {fit}=setup({room:300,grain:24})
  assert.equal(fit.draw(480).drawn,288)
})
test('the limit is looked for only once',()=>{
  const {fit,drawn}=setup({room:300})
  fit.draw(500)
  const looked=drawn.length
  for (const size of [510,540,600]) assert.equal(fit.draw(size).drawn,300)
  assert.equal(drawn.length,looked)
})
test('a question that can split says where it continues',()=>{
  const {fit}=setup({room:300,split:true})
  assert.equal(fit.draw(500).away,'continues on page 2')
})
test('a smaller size that would bring the question to an earlier page is held back too',()=>{
  let size=400
  const getSnapshot=()=>({pages:size<250 ? [{page:1,questions:['q']}] : [{page:1,questions:['other']},{page:2,questions:['q']}]})
  const fit=createFit({id:'q',original:400,getSnapshot,draw:value=>{size=value}})
  assert.deepEqual(fit.draw(100),{drawn:250,away:'moves to page 1'})
})
test('pages are read from the first one to the last one with the question on it',()=>{
  const pages=[{page:1,questions:['a']},{page:2,questions:['a','b']},{page:3,questions:['b']}]
  assert.deepEqual(pagesOf({pages},'a'),[1,2])
  assert.deepEqual(pagesOf({pages},'b'),[2,3])
  assert.equal(describeMove([1,2],[1,1]),'moves to page 1')
})
```

### 1.6 New file `page-map.js`

Finds the nth picture, diagram or working space in a prompt, and the place in the prompt that belongs to a place on the page. The page and the writing panel are two editors with two schemas, so node types are compared by name. `placeInPrompt` is used from Phase 4 on.

Create:

```js
// Finds what is on the printed page in the test it was made from.

function nodesOf(content,type,found=[]) {
  for (const node of content||[]) {
    if (node.type===type) found.push(node)
    nodesOf(node.content,type,found)
  }
  return found
}
/** The settings of the numbered picture, diagram or working space in a prompt. */
export const blockAt=(doc,type,index)=>nodesOf(doc.content,type)[index]?.attrs||null
/** The same prompt with that one changed. The original is left alone. */
export function changeBlock(doc,type,index,attrs) {
  const next=structuredClone(doc)
  const node=nodesOf(next.content,type)[index]
  if (node) node.attrs={...node.attrs,...attrs}
  return next
}
/**
 * Where a place on the printed page is in the prompt it was made from. The page adds marks to a prompt, and puts an
 * equation that stands alone inside a paragraph. Everything else has the same length on both sides.
 * @param {any} page The document of the printed page.
 * @param {number} pos
 * @param {string} id The question that was pressed.
 * @param {any} prompt The document in the writing panel.
 * @returns {number|null}
 */
export function placeInPrompt(page,pos,id,prompt) {
  const at=page.resolve(pos)
  let depth=at.depth
  while (depth && at.node(depth).attrs.qeId!==id) depth--
  if (!depth || at.node(depth).type.name!=='question') return null
  const question=at.node(depth),index=at.index(depth)
  const added=node=>node.attrs.qePart==='mark'
  let block=0,start=0
  for (let before=0;before<Math.min(index,question.childCount);before++) if (!added(question.child(before))) block++
  if (index>=question.childCount || added(question.child(index)) || block>=prompt.childCount) return null
  for (let before=0;before<block;before++) start+=prompt.child(before).nodeSize
  const from=question.child(index),to=prompt.child(block)
  // Each document has its own schema, so only the names can be compared.
  if (at.depth===depth || from.type.name!==to.type.name) return start
  let offset=pos-at.start(depth+1)
  // Marks at the right margin are the first thing in the line. Marks at the end come after everything that was typed.
  if (from.firstChild?.type.name==='assessmentMark') offset=Math.max(0,offset-1)
  return start+1+Math.min(offset,to.content.size)
}
```

### 1.7 New file `page-map.test.js`

Create:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import {Schema} from '@tiptap/pm/model'
import {blockAt,changeBlock,placeInPrompt} from './page-map.js'

const nodes={text:{group:'inline'},paragraph:{group:'block',content:'inline*',attrs:{qePart:{default:null},qeId:{default:null}}},
  assessmentMark:{group:'inline',inline:true,atom:true,attrs:{qeId:{default:null}}}}
// The page and the writing panel never share a schema, so the test does not either.
const page=new Schema({nodes:{doc:{content:'question+'},question:{content:'(block|question)+',attrs:{qeId:{default:null}}},...nodes}})
const writing=new Schema({nodes:{doc:{content:'block+'},...nodes}})
const words=(schema,text,...before)=>schema.node('paragraph',null,[...before,schema.text(text)])
const prompt=writing.node('doc',null,[words(writing,'Find x.'),words(writing,'Show your work.')])
const onPage=(...content)=>page.node('doc',null,[page.node('question',{qeId:'q'},content)])
const find=(doc,text)=>{
  let found
  doc.descendants((node,pos)=>{if (node.isText && node.text.includes(text)) found=pos+node.text.indexOf(text)})
  return found
}
const letters=(doc,at)=>doc.textBetween(at,at+4)

test('a letter on the page is the same letter in the prompt',()=>{
  const doc=onPage(words(page,'Find x.'),words(page,'Show your work.'))
  for (const text of ['Find','x.','Show','work']) {
    const at=placeInPrompt(doc,find(doc,text),'q',prompt)
    assert.equal(letters(prompt,at).slice(0,text.length),text)
  }
})
test('marks in the line do not move the cursor',()=>{
  const doc=onPage(words(page,'Find x.',page.node('assessmentMark')),words(page,'Show your work.'))
  assert.equal(letters(prompt,placeInPrompt(doc,find(doc,'Find'),'q',prompt)),'Find')
})
test('a line that only holds marks is skipped',()=>{
  const doc=onPage(words(page,'Find x.'),page.node('paragraph',{qePart:'mark'},[page.node('assessmentMark')]),words(page,'Show your work.'))
  assert.equal(letters(prompt,placeInPrompt(doc,find(doc,'work'),'q',prompt)),'work')
})
test('a place outside the prompt has no match',()=>{
  const doc=onPage(words(page,'Find x.'),words(page,'Show your work.'),words(page,'Answer space'))
  assert.equal(placeInPrompt(doc,find(doc,'Answer'),'q',prompt),null)
  assert.equal(placeInPrompt(doc,find(doc,'Find'),'another',prompt),null)
})
test('one picture of several is read and changed, and the old prompt is left alone',()=>{
  const image=width=>({type:'image',attrs:{src:'a',width}})
  const doc={type:'doc',content:[image(100),{type:'columns',content:[image(200)]}]}
  assert.equal(blockAt(doc,'image',1).width,200)
  assert.equal(blockAt(doc,'image',2),null)
  const next=changeBlock(doc,'image',1,{width:250})
  assert.deepEqual(blockAt(next,'image',1),{src:'a',width:250})
  assert.equal(blockAt(doc,'image',1).width,200)
  assert.equal(blockAt(next,'image',0).width,100)
})
```

### 1.8 `authoring.js`: a draft can hold an answer space

`composeAssessment(data,draft)` already draws an open equation from a draft. Now the draft may also hold `work` and `height`. Nothing else about the draft changes.

Find:

```js
    const content=draft?.questionId===question.id ? draft.content : question.content
```

Replace with:

```js
    // A draft holds what is being changed right now, such as an open equation or an answer space being dragged.
    const {content,work,height}=draft?.questionId===question.id ? {...question,...draft} : question
```

Find:

```js
    if (question.work==='Coordinate plane') children.push({type:'diagram',attrs:{...graphicDefaults,qeId:question.id,height:Math.max(65,Math.min(650,question.height))}})
    else if (question.work!=='None') children.push({type:'workingSpace',attrs:{kind:question.work,height:question.height,qeId:question.id}})
```

Replace with:

```js
    if (work==='Coordinate plane') children.push({type:'diagram',attrs:{...graphicDefaults,qeId:question.id,height:Math.max(65,Math.min(650,height))}})
    else if (work!=='None') children.push({type:'workingSpace',attrs:{kind:work,height,qeId:question.id}})
```

### 1.9 `pagination.js`: lay out at once

`schedule()` waits for the next frame. A drag has to know straight away which page a size ends up on, so `layout`, which is already there, is handed out as well.

Find:

```js
  return {settings,schedule,updateStatus,preparePrint,findEdges,ownPlace,getSnapshot:()=>snapshot,validateRunning,destroy(){
```

Replace with:

```js
  return {settings,schedule,layout,updateStatus,preparePrint,findEdges,ownPlace,getSnapshot:()=>snapshot,validateRunning,destroy(){
```

### 1.10 `app.js`: no empty last line on the printed page

Tiptap's StarterKit keeps an empty paragraph after the last block, so there is always somewhere to type. The printed page is a read-only editor and nobody types in it, but the empty line still takes room. When the last question ends at the bottom margin, that line gets a page of its own. Filling the rest of a page would run into this every time.

Find:

```js
    StarterKit.configure({link:false,...(editable?{undoRedo:false}:{})}),TextStyleKit,Highlight.configure({multicolor:true}),
```

Replace with:

```js
    // The empty last line that helps while writing would print, and can take a page of its own.
    StarterKit.configure({link:false,...(editable?{undoRedo:false}:{trailingNode:false})}),TextStyleKit,Highlight.configure({multicolor:true}),
```

### 1.11 `app.js`: a menu can show the current choice

`openContextMenu` is the one menu used for questions, lists and tables. An item may now have a fourth value. When it is `true` or `false` the item is a choice with a check mark. When it is left out nothing changes.

Find:

```js
/** @param {[string,()=>void,boolean?][]} items @param {number} x @param {number} y @param {any} opener */
```

Replace with:

```js
/** @param {[string,()=>void,boolean?,boolean?][]} items Label, action, whether it is unavailable, and whether it is the current choice.
 * @param {number} x @param {number} y @param {any} opener */
```

Find:

```js
  numberingMenu.replaceChildren(...items.map(([label,run,disabled])=>{
    const button=element('button',label.startsWith('Delete')?'menu-danger':'',label)
    button.type='button'
    button.setAttribute('role','menuitem')
```

Replace with:

```js
  numberingMenu.replaceChildren(...items.map(([label,run,disabled,checked])=>{
    const button=element('button',label.startsWith('Delete')?'menu-danger':'',label)
    button.type='button'
    button.setAttribute('role',checked===undefined?'menuitem':'menuitemradio')
    if (checked!==undefined) button.setAttribute('aria-checked',checked)
```

### 1.12 `styles.css`: the check mark

Find:

```css
.numbering-menu[hidden] { display: none; }
```

Replace with:

```css
.numbering-menu[hidden] { display: none; }
.numbering-menu:has([aria-checked]) button { padding-inline-start: 30px; }
.numbering-menu [aria-checked] { position: relative; }
.numbering-menu [aria-checked="true"]::before { content: "✓"; position: absolute; inset-inline-start: 12px; }
```

### Do not touch in this phase

The saved file format, `history.js`, `drawSpace` and `showAnswerSpace` in `app.js`, and anything in `pagination.js` other than the one line above. The old drag on the page stays as it is until Phase 2.

### Check

Run the gate from section 2. Expect 122 unit tests and 39 browser suites. By hand: give the last question of a test enough room to reach the bottom of its page, and see that the page count stays the same.

## Phase 2: The arrow, and handles for pictures

**Goal.** What the owner asked for. Going to the bottom edge of a question shows an arrow, and dragging it adds or removes room. The same machinery resizes pictures and diagrams from their corner, because the code it replaces did both.

**Files.** New: `page-overlay.js`, `page-space.js`, `page-resize.js`, `tests/page-tools.js`, `tests/page-space.browser.js`, `tests/page-resize.browser.js`. Changed: `app.js`, `index.html`, `styles.css`, `tests/flow.browser.js`, `tests/accessibility.browser.js`, `tests/touch-targets.browser.js`.

### 2.1 New file `page-overlay.js`

The layer that all tools lie on, and the one way to follow a press. It is a neighbour of the page inside the same scrolling box, so its tools scroll with the page and never end up on paper.

Read `follow` before changing it. The order in it matters: the app's own `finishEditing` puts back any drag, so a drag may only register itself as the current one after `finishEditing` and `begin` have both said yes.

Create:

```js
import {$,element} from './dom.js'

// A press that moves less than this is a click.
const still=3
// Holding the pointer this close to the top or bottom scrolls the page.
const scrollZone=28

/**
 * The layer over the printed page that holds its tools. It lies beside the page and never inside it, because everything
 * inside the page is copied to paper.
 * @param {{isEditing:()=>boolean,finishEditing:(reason:string)=>boolean}} options
 */
export function createPageOverlay({isEditing,finishEditing}) {
  const viewport=$('printEditor').closest('.workspace')
  const root=element('div','page-tools')
  root.id='pageTools'
  viewport.append(root)
  /** @type {{place:(on:boolean)=>void,changed?:()=>void,hover?:(event:PointerEvent|null)=>void}[]} */
  const tools=[]
  let frame=0,dragging=false,swallow=false,stop=()=>{}

  // Measured from the top left of everything that scrolls, so a tool stays in its place while the page scrolls.
  function origin() {
    const box=viewport.getBoundingClientRect()
    return {x:box.left+viewport.clientLeft-viewport.scrollLeft,y:box.top+viewport.clientTop-viewport.scrollTop}
  }
  function measure(node) {
    const {x,y}=origin(),box=node.getBoundingClientRect()
    return {left:box.left-x,right:box.right-x,top:box.top-y,bottom:box.bottom-y}
  }
  function point(event) {
    const {x,y}=origin()
    return {x:event.clientX-x,y:event.clientY-y}
  }
  function placeAll() {
    cancelAnimationFrame(frame)
    frame=0
    const on=isEditing()
    for (const tool of tools) tool.place(on)
  }
  /** Something moved the page. Every tool forgets what it measured and finds its place again. */
  function refresh() {
    for (const tool of tools) tool.changed?.()
    if (dragging) placeAll()
    else frame ||= requestAnimationFrame(placeAll)
  }
  // Letting go also makes a click, which would open whatever is under the pointer.
  function skipClick() {
    swallow=true
    setTimeout(()=>{swallow=false})
  }
  /**
   * Follows a press until it is let go. `begin` runs once the pointer has really moved, and can refuse. `move` gets the
   * distance in screen pixels, with what the page scrolled. Escape, a lost pointer or any other command ends in `cancel`.
   * @param {PointerEvent} event
   * @param {{handle:any,begin:()=>boolean,move:(by:{dx:number,dy:number,x:number,y:number,exact:boolean})=>void,drop:()=>void,cancel:()=>void}} job
   */
  function follow(event,{handle,begin,move,drop,cancel}) {
    if (event.button || dragging || !isEditing()) return
    const from={x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop}
    const pointer={x:from.x,y:from.y,exact:event.altKey}
    const listeners=new AbortController(),{signal}=listeners
    let begun=false,tick=0
    const own=next=>next.pointerId===event.pointerId
    const read=next=>{pointer.x=next.clientX;pointer.y=next.clientY;pointer.exact=next.altKey}
    const end=()=>{
      listeners.abort()
      cancelAnimationFrame(tick)
      viewport.classList.remove('page-dragging')
      dragging=false
      stop=()=>{}
    }
    const abandon=()=>{
      const started=begun
      end()
      if (!started) return
      // The button is still down after Escape, so the click from letting go is still to come.
      const later=new AbortController()
      document.addEventListener('pointerup',()=>{later.abort();skipClick()},{signal:later.signal,capture:true})
      document.addEventListener('pointerdown',()=>later.abort(),{signal:later.signal,capture:true})
      cancel()
    }
    const send=()=>move({...pointer,dx:pointer.x-from.x+viewport.scrollLeft-from.left,dy:pointer.y-from.y+viewport.scrollTop-from.top})
    // Once a frame is enough, and laying out a long test takes most of one.
    const step=()=>{
      tick=0
      const {top,bottom}=viewport.getBoundingClientRect(),before=viewport.scrollTop
      const past=Math.max(0,pointer.y-bottom+scrollZone)+Math.min(0,pointer.y-top-scrollZone)
      if (past) viewport.scrollTop+=Math.max(-14,Math.min(14,past/2))
      send()
      if (viewport.scrollTop!==before) tick=requestAnimationFrame(step)
    }
    document.addEventListener('pointermove',next=>{
      if (!own(next)) return
      read(next)
      if (!begun) {
        if (Math.hypot(pointer.x-from.x,pointer.y-from.y)<=still) return
        // Closing an open equation cancels any drag, so this one only counts as started afterwards.
        if (!isEditing() || !finishEditing('page') || !begin()) {end();return}
        begun=dragging=true
        stop=abandon
        handle.setPointerCapture(event.pointerId)
        viewport.classList.add('page-dragging')
      }
      tick ||= requestAnimationFrame(step)
    },{signal})
    document.addEventListener('pointerup',next=>{
      if (!own(next)) return
      if (!begun) {end();return}
      read(next)
      send()
      end()
      skipClick()
      drop()
    },{signal})
    document.addEventListener('pointercancel',next=>{if (own(next)) abandon()},{signal})
    // A finger is first held by whatever it landed on, such as the icon, and that one losing it is not the end.
    handle.addEventListener('lostpointercapture',next=>{if (next.target===handle && own(next)) abandon()},{signal})
    document.addEventListener('keydown',key=>{
      if (key.key!=='Escape' || !begun) return
      key.preventDefault()
      key.stopPropagation()
      abandon()
    },{signal,capture:true})
  }
  viewport.addEventListener('click',event=>{
    if (!swallow) return
    event.preventDefault()
    event.stopPropagation()
  },true)
  viewport.addEventListener('pointermove',event=>{
    if (dragging || event.pointerType==='touch' || root.contains(event.target)) return
    const seen=isEditing()?event:null
    for (const tool of tools) tool.hover?.(seen)
  })
  viewport.addEventListener('pointerleave',()=>{if (!dragging) for (const tool of tools) tool.hover?.(null)})
  new ResizeObserver(refresh).observe(viewport)
  // The tools are gone while the page is closed, in Clean view and in Review. Afterwards they find their places again.
  new MutationObserver(refresh).observe($('pdfPreview'),{attributeFilter:['class','inert']})
  return {
    viewport,root,measure,point,refresh,follow,place:placeAll,
    add(tool) {tools.push(tool)},
    /** Puts back whatever is being dragged. */
    cancel:()=>stop(),
    get dragging() {return dragging},
  }
}
```

### 2.2 New file `page-space.js`

The arrow. `readEdges` measures every place where room ends or could begin, `edgeAt` picks the one under the pointer, `press` follows a drag, and `save` is the only way out. `short` is for a part beside a longer one: the arrow is also at the end of the row, and dragging from there fills the column down to the pointer.

Create:

```js
import {ChevronDown,MoveVertical} from 'lucide'
import {$,element} from './dom.js'
import {answerSpaces,describeHeight,nextHeight,printedHeight,settleHeight,spaceLimits,spaceStep} from './answer-space.js'
import {createFit} from './page-fit.js'
import {blockAt,changeBlock} from './page-map.js'

// How far above and below the end of a question the arrow appears, for a pointer and for a finger.
const near=[8,10]
const nearFinger=[14,18]
// How far past a full page the pointer has to go before the question leaves it.
const hold=36
const fromText='""'

/**
 * The arrow at the end of every question on the printed page. Dragging it gives students more or less room to write.
 * Each size is drawn on the page while the pointer moves, and the test changes once, when it is let go.
 * @param {any} options
 */
export function createPageSpace({overlay,getPaginator,getZoom,getSelected,getEntry,getName,select,finishEditing,draw,saveSpace,saveContent,openMenu,notify,icon}) {
  const {viewport,root}=overlay
  const area=element('div','space-area')
  const pill=element('div','space-tools')
  const handle=element('div','space-handle')
  const options=element('button','space-options')
  const size=element('span','space-size')
  handle.id='spaceHandle'
  handle.tabIndex=0
  handle.title='Drag to change the answer space'
  handle.setAttribute('role','separator')
  handle.setAttribute('aria-orientation','horizontal')
  handle.setAttribute('aria-valuemin','0')
  handle.append(icon(MoveVertical,16))
  options.id='spaceOptions'
  options.type='button'
  options.title='Answer space options'
  options.setAttribute('aria-haspopup','menu')
  options.setAttribute('aria-expanded','false')
  options.append(icon(ChevronDown,14))
  size.setAttribute('aria-hidden','true')
  area.hidden=pill.hidden=size.hidden=true
  pill.append(handle,options,size)
  root.append(area,pill)

  // `edges` holds every place where answer space ends or could start. `shown` is the one the arrow is at.
  let edges=null,hovered=null,tapped=null,shown=null,drag=null,finger=false
  const keyOf=id=>'space:'+id
  function readEdges() {
    const found=[]
    const add=(kind,question,block,index=0)=>{
      const box=overlay.measure(block),whole=overlay.measure(question)
      if (box.right<=box.left) return null
      const id=question.dataset.questionId,key=kind==='inserted'?`block:${id}:${index}`:keyOf(id)
      const edge={kind,id,index,question,key,own:key,short:0,level:Number(question.dataset.level),
        ...box,from:kind==='inserted'?box.left:whole.left,to:kind==='inserted'?box.right:whole.right}
      found.push(edge)
      return edge
    }
    for (const question of $('printEditor').querySelectorAll('.question[data-question-id]')) {
      const id=question.dataset.questionId
      if (!id) continue
      const blocks=[...question.querySelector(':scope > .question-content').children].filter(block=>!block.matches('.pagination-gap'))
      // Working space placed in the text itself keeps its own size.
      const inserted=[...question.querySelectorAll('.working-space')].filter(block=>block.dataset.qeid===fromText && block.closest('.question')===question)
      inserted.forEach((block,index)=>add('inserted',question,block,index))
      const space=blocks.find(block=>block.dataset.qeid===JSON.stringify(id))
      const parts=blocks.findIndex(block=>block.matches('.subquestion-row'))
      const last=(parts<0?blocks:blocks.slice(0,parts)).at(-1)
      // Room goes under the words, before any parts. Under text that already ends in space, that space grows instead.
      const edge=space ? add('space',question,space) : last && !inserted.includes(last) ? add('none',question,last) : null
      // Beside a longer part, the empty paper under this one is its own too, so the arrow is also at the end of the row.
      const row=edge && parts<0 && question.parentElement.matches('.subquestion-cell') ? question.closest('.subquestion-row') : null
      const short=row ? overlay.measure(row).bottom-edge.bottom : 0
      if (short>near[1]) found.push({...edge,key:edge.key+':row',bottom:edge.bottom+short,short})
    }
    return found
  }
  const all=()=>edges ??= readEdges()
  const find=key=>all().find(edge=>edge.key===key)||null
  function edgeAt(event) {
    const {x,y}=overlay.point(event),[above,under]=finger?nearFinger:near
    const over=event.target.closest?.('[data-question-id]')
    let best=null
    for (const edge of all()) {
      const below=y-edge.bottom
      if (x<edge.from-4 || x>edge.to+4 || below>under || below<-Math.min(above,(edge.bottom-edge.top)/3)) continue
      // The first line of the next question is not the end of this one.
      if (over && over!==edge.question && !over.contains(edge.question)) continue
      const distance=Math.abs(below)
      if (!best || distance<best.distance-.5 || distance<best.distance+.5 && edge.level>best.edge.level) best={edge,distance}
    }
    return best?.edge||null
  }
  /** @returns {{question:any,work:string,height:number}|null} */
  function spaceAt({kind,id,index}) {
    const question=getEntry(id)?.question
    if (!question) return null
    if (kind==='inserted') {
      const attrs=blockAt(question.content,'workingSpace',index)
      return attrs && {question,work:attrs.kind||'Blank',height:Number(attrs.height)||96}
    }
    return question.work==='None' ? {question,work:'Blank',height:0} : {question,work:question.work,height:printedHeight(question)}
  }
  function place(on) {
    const resting=!hovered && !drag
    if (tapped?.id!==getSelected()) tapped=null
    const edge=on ? find(drag?.key) || find(hovered) || find(tapped?.key) || find(keyOf(getSelected())) : null
    const space=edge && spaceAt(edge)
    shown=space?edge:null
    pill.hidden=!shown
    area.hidden=!shown || resting && !pill.contains(document.activeElement)
    if (!shown) return
    const empty=edge.kind==='none'
    const height=drag?drag.value:space.height
    pill.classList.toggle('resting',resting)
    pill.style.left=(edge.left+edge.right)/2+'px'
    pill.style.top=edge.bottom+'px'
    area.style.left=edge.left+'px'
    area.style.width=edge.right-edge.left+'px'
    area.style.top=(empty?edge.bottom-edge.short:edge.top)+'px'
    area.style.height=(empty?edge.short:edge.bottom-edge.top)+'px'
    options.hidden=edge.kind==='inserted'
    const name=getName(edge.id)
    handle.setAttribute('aria-label',`Answer space for ${name}`)
    handle.setAttribute('aria-valuemax',spaceLimits(space.work)[1])
    handle.setAttribute('aria-valuenow',Math.round(height))
    handle.setAttribute('aria-valuetext',describeHeight(height?space.work:'None',height))
    options.setAttribute('aria-label',`Answer space options for ${name}`)
  }
  const draftOf=({edge,question,work},height)=>edge.kind==='inserted'
    ? {questionId:edge.id,content:changeBlock(question.content,'workingSpace',edge.index,{height})}
    : height ? {questionId:edge.id,work,height} : {questionId:edge.id,work:'None'}
  function save({edge,question,work},height,group) {
    if (edge.kind==='inserted') saveContent(question,changeBlock(question.content,'workingSpace',edge.index,{height}),group)
    else saveSpace([question],height?{work,height}:{work:'None',height:answerSpaces[0][2]},group)
  }
  const wholeStep=work=>['Lined','Graph paper'].includes(work)?spaceStep(work):1
  function fitFor(target) {
    return createFit({id:target.edge.id,original:target.height,grain:wholeStep(target.work),getSnapshot:()=>getPaginator().getSnapshot(),
      draw:height=>draw(height===target.height?null:draftOf(target,height))})
  }
  function press(event,edge) {
    let target=null,fit=null
    overlay.follow(event,{
      handle,
      begin() {
        const space=spaceAt(edge)
        if (!space) return false
        target={edge,...space}
        fit=fitFor(target)
        drag={key:edge.own,value:space.height}
        size.hidden=false
        return true
      },
      move({dy,exact}) {
        const asked=target.height+(edge.short+dy)/getZoom()
        const least=edge.kind==='inserted'?spaceLimits(target.work)[0]:0
        const wanted=Math.max(least,settleHeight(target.work,asked,exact))
        const {drawn,away}=fit.draw(wanted)
        // The end of the page holds on to the pointer for a moment, so filling a page needs no aim.
        const full=Boolean(away) && wanted>drawn && asked<=drawn+hold/getZoom()
        drag.value=full?drawn:wanted
        size.textContent=describeHeight(drag.value?target.work:'None',drag.value)+(full?' · fills the page':away?' · '+away:'')
        overlay.refresh()
      },
      drop() {
        const {value}=drag
        drag=null
        size.hidden=true
        if (value===target.height) {draw(null);return}
        save(target,value)
        handle.focus({preventScroll:true})
        keepInView(edge.own)
      },
      cancel() {
        drag=hovered=null
        size.hidden=true
        draw(null)
      },
    })
  }
  // The question may have gone to another page.
  function keepInView(key) {
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      edges=null
      const edge=find(key)
      if (!edge) return
      const top=viewport.scrollTop,bottom=top+viewport.clientHeight
      if (edge.bottom>bottom-24 || edge.bottom<top+24) viewport.scrollTop=Math.max(0,edge.bottom-viewport.clientHeight*.6)
    }))
  }
  function changeKind(question,work) {
    if (work===question.work) return
    const starting=answerSpaces.find(([,key])=>key===work)[2]
    // Another kind keeps the size already chosen. A single line, or none, has a size of its own.
    const keeps=![question.work,work].some(kind=>['None','Answer line'].includes(kind))
    saveSpace([question],{work,height:keeps && settleHeight(work,printedHeight(question)) || starting})
  }
  function fillPage(edge) {
    const target={edge,...spaceAt(edge)}
    const {drawn}=fitFor(target).draw(spaceLimits(target.work)[1])
    if (drawn<=target.height || drawn<spaceLimits(target.work)[0]) {
      draw(null)
      notify('There is no more room on this page.')
      return
    }
    save(target,drawn)
    keepInView(edge.own)
  }
  options.onclick=()=>{
    const edge=shown,entry=edge && getEntry(edge.id)
    if (!entry) return
    const {question,parent,items}=entry
    const alike=parent ? items.filter(part=>!part.children.length) : []
    openMenu([
      ...answerSpaces.map(([label,work])=>[work==='None'?'No answer space':label,()=>changeKind(question,work),false,question.work===work]),
      ['Fill the rest of the page',()=>fillPage(edge),question.work==='Answer line'],
      ...(alike.length>1 && alike.includes(question) ? [['Same space for every part',
        ()=>saveSpace([question,...alike.filter(part=>part!==question)],{work:question.work,height:question.height})]] : []),
    ],options)
  }
  handle.addEventListener('pointerdown',event=>{
    event.preventDefault()
    if (shown) press(event,shown)
  })
  handle.onclick=()=>{if (!options.hidden) options.click()}
  // A finger has no hover. A tap on the end of a question brings the arrow there, and stays on the page.
  viewport.addEventListener('pointerdown',event=>{finger=event.pointerType==='touch'},true)
  viewport.addEventListener('click',event=>{
    const edge=finger && $('printEditor').contains(event.target) ? edgeAt(event) : null
    if (!edge) return
    event.stopPropagation()
    select(edge.id)
    tapped=edge
    overlay.place()
  },true)
  $('printEditor').addEventListener('pointerdown',event=>{
    if (finger || event.button) return
    const edge=edgeAt(event)
    if (!edge) return
    event.preventDefault()
    press(event,edge)
  })
  handle.addEventListener('keydown',event=>{
    const direction={ArrowDown:1,ArrowUp:-1}[event.key]
    if (!direction || !shown || overlay.dragging) return
    event.preventDefault()
    const edge=shown
    if (!finishEditing('page')) return
    const space=spaceAt(edge)
    if (!space) return
    const height=Math.max(edge.kind==='inserted'?spaceLimits(space.work)[0]:0,nextHeight(space.work,space.height,direction))
    if (height===space.height) return
    save({edge,...space},height,edge.own)
    keepInView(edge.own)
  })
  pill.addEventListener('focusin',overlay.refresh)
  pill.addEventListener('focusout',overlay.refresh)
  overlay.add({
    place,
    changed() {edges=null},
    hover(event) {
      const next=event && edgeAt(event)?.key || null
      viewport.classList.toggle('on-edge',Boolean(next))
      if (next===hovered) return
      hovered=next
      overlay.place()
    },
  })
}
```

### 2.3 New file `page-resize.js`

The corner handle for pictures and for diagrams in the words. Both keep their shape. A coordinate plane that is the answer space has the arrow instead. The free corner is on the left for things that sit on the right, and a centred picture grows on both sides, so its width changes by twice the distance.

Create:

```js
import {MoveDiagonal2} from 'lucide'
import {$,element} from './dom.js'
import {inches} from './answer-space.js'
import {createFit} from './page-fit.js'
import {blockAt,changeBlock} from './page-map.js'

const pictures='img:not(.ProseMirror-separator)'
// A drawn plane that is the answer space belongs to the arrow, so only diagrams from the text are resized here.
const diagrams='.diagram[data-qeid=\'""\']'
const limits={image:[24,1200],diagram:[100,1200]}

/**
 * A handle on the corner of the picture or diagram under the pointer. It keeps the shape, and draws each size on the page.
 * @param {any} options
 */
export function createPageResize({overlay,getPaginator,getZoom,getEntry,draw,saveContent,icon}) {
  const {root}=overlay
  const frame=element('div','object-frame')
  const handle=element('div','object-handle')
  const size=element('span','space-size')
  handle.id='objectHandle'
  handle.title='Drag to resize'
  handle.append(icon(MoveDiagonal2,14))
  // The same setting has a field in the writing panel, so assistive technology is not told about this one.
  handle.setAttribute('aria-hidden','true')
  size.hidden=frame.hidden=handle.hidden=true
  handle.append(size)
  root.append(frame,handle)

  let hovered=null,drag=null
  const typeOf=node=>node.matches('img')?'image':'diagram'
  const selectorOf=type=>type==='image'?pictures:diagrams
  const own=(question,type)=>[...question.querySelectorAll(selectorOf(type))].filter(node=>node.closest('.question')===question)
  // Redrawing the page can replace the element, so it is found again by its place in the question.
  function nodeOf({id,type,index}) {
    const question=$('printEditor').querySelector(`.question[data-question-id="${CSS.escape(id)}"]`)
    return question ? own(question,type)[index]||null : null
  }
  function targetOf(node) {
    const question=node?.closest('.question[data-question-id]')
    if (!question) return null
    const type=typeOf(node)
    return {id:question.dataset.questionId,type,index:own(question,type).indexOf(node)}
  }
  const same=(a,b)=>a===b || Boolean(a && b) && a.id===b.id && a.type===b.type && a.index===b.index
  function place(on) {
    const target=on ? drag||hovered : null
    const node=target && nodeOf(target)
    frame.hidden=handle.hidden=!node
    if (!node) return
    const box=overlay.measure(node)
    // On the right of the page the free corner is the left one.
    const flipped=node.dataset.position==='Right' || node.dataset.graphicAlignment==='Right'
    handle.classList.toggle('flipped',flipped)
    handle.style.left=(flipped?box.left:box.right)+'px'
    handle.style.top=box.bottom+'px'
    Object.assign(frame.style,{left:box.left+'px',top:box.top+'px',width:box.right-box.left+'px',height:box.bottom-box.top+'px'})
  }
  handle.addEventListener('pointerdown',event=>{
    event.preventDefault()
    const target=hovered
    if (!target) return
    let question,original,shape,most,factor,fit,wanted
    const least=limits[target.type][0]
    const change=width=>changeBlock(question.content,target.type,target.index,target.type==='image'
      ? {width} : {width,height:Math.max(65,Math.min(650,Math.round(width*shape)))})
    const reset=()=>{drag=null;size.hidden=true}
    overlay.follow(event,{
      handle,
      begin() {
        const node=nodeOf(target)
        question=getEntry(target.id)?.question
        const attrs=question && blockAt(question.content,target.type,target.index)
        if (!node || !attrs) return false
        const box=overlay.measure(node),room=overlay.measure(node.parentElement)
        // The size on the page, which a narrow column can hold below the saved one.
        original=wanted=Math.round((box.right-box.left)/getZoom())
        shape=target.type==='diagram' ? attrs.height/attrs.width : 1
        most=Math.max(least,Math.min(limits[target.type][1],Math.floor((room.right-room.left)/getZoom())))
        const position=attrs.position||'Left'
        factor=position==='Right'?-1:position==='Center'?2:1
        fit=createFit({id:target.id,original,getSnapshot:()=>getPaginator().getSnapshot(),
          draw:width=>draw(width===original?null:{questionId:target.id,content:change(width)})})
        drag=target
        size.hidden=false
        return true
      },
      move({dx}) {
        wanted=Math.max(least,Math.min(most,Math.round(original+dx*factor/getZoom())))
        const {away}=fit.draw(wanted)
        size.textContent=`${inches(wanted)} in wide`+(away?' · '+away:'')
        overlay.refresh()
      },
      drop() {
        reset()
        if (wanted===original) draw(null)
        else saveContent(question,change(wanted))
      },
      cancel() {reset();draw(null)},
    })
  })
  overlay.add({
    place,
    hover(event) {
      const node=event?.target.closest?.(`${pictures},${diagrams}`)
      const next=node ? targetOf(node) : null
      if (same(next,hovered)) return
      hovered=next
      overlay.place()
    },
  })
}
```

### 2.4 `app.js`: imports

Find:

```js
import {answerSpaces,inches,printedHeight,spaceLimits} from './answer-space.js'
```

Replace with:

```js
import {answerSpaces,inches,printedHeight,spaceLimits} from './answer-space.js'
import {createPageOverlay} from './page-overlay.js'
import {createPageSpace} from './page-space.js'
import {createPageResize} from './page-resize.js'
```

### 2.5 `app.js`: any other command puts a drag back

Everything that leaves or changes a question already asks `finishEditing` first, so this one place covers Review, another test, a dialog and every menu. Printing has its own way in. Undo during a drag only puts the drag back, because there is nothing newer to undo.

Find:

```js
const finishEditing=reason=>mathEditor.finish({reason})
```

Replace with:

```js
const finishEditing=reason=>{
  pageOverlay.cancel()
  return mathEditor.finish({reason})
}
```

Find:

```js
window.addEventListener('beforeprint',()=>{
```

Replace with:

```js
window.addEventListener('beforeprint',()=>{
  pageOverlay.cancel()
```

Find:

```js
function changeHistory(direction) {
```

Replace with:

```js
function changeHistory(direction) {
  // During a drag there is nothing newer to undo than the drag itself.
  if (pageOverlay.dragging) {pageOverlay.cancel();return}
```

### 2.6 `app.js`: draw a size without saving it

`pageDraft` is what is being dragged. It is drawn in place of an open equation, which `finishEditing` has closed by then. `paintSelection` runs after every change to the page or the selection, so the tools find their places again there.

Find:

```js
function renderPreview() {
  const draft=previewRequested&&!printingCommitted?mathEditor.project():null
```

Replace with:

```js
// A size being dragged on the page. It is only drawn: the test itself changes once, when the pointer is let go.
let pageDraft=null
function drawOnPage(draft) {
  pageDraft=draft
  renderPreview()
  paginator.layout()
}
function renderPreview() {
  const draft=pageDraft||(previewRequested&&!printingCommitted?mathEditor.project():null)
```

Find:

```js
    node.classList.toggle('preview-selected',node.dataset.questionId===selectedId)
  })
}
```

Replace with:

```js
    node.classList.toggle('preview-selected',node.dataset.questionId===selectedId)
  })
  pageOverlay.refresh()
}
```

### 2.7 `app.js`: take out the old drag and put in the new tools

The old code could only resize room that was already there. It saved from inside the handler and wrote to the page's own elements. The first two edits remove what the rest of the app knew about it. The third replaces the old handler with the new tools.

The position matters. `pageOverlay` is a `const` that functions far above it use, so it has to be made before the last lines of `app.js` open the first test.

Find:

```js
    if (!finishEditing('review')) return false
    cancelDrag()
```

Replace with:

```js
    if (!finishEditing('review')) return false
```

Find:

```js
let suppressPreviewClick=false
// Puts back an answer space or diagram that is still being dragged.
let cancelDrag=()=>{}
$('printEditor').addEventListener('click',event=>{
  if (suppressPreviewClick) return
  if (review.active) return
```

Replace with:

```js
$('printEditor').addEventListener('click',event=>{
  if (review.active) return
```

From:

```js
$('printEditor').addEventListener('pointerdown',event=>{
```

Through:

```js
  document.addEventListener('pointercancel',cancel,{once:true})
})
```

Replace with:

```js
const pageOverlay=createPageOverlay({
  isEditing:()=>previewRequested && !review.active && cleanPreview.getAttribute('aria-pressed')!=='true',finishEditing,
})
const entryOnPage=id=>entries(active.assessment).find(({question})=>question.id===id)
// Selecting starts a new undo step, so a held arrow key selects only once.
const selectOnPage=id=>{if (selectedId!==id) selectQuestion(id)}
createPageSpace({
  overlay:pageOverlay,getPaginator:()=>paginator,getZoom:()=>zoom/100,getSelected:()=>selectedId,
  getEntry:entryOnPage,getName:currentName,select:selectOnPage,
  finishEditing,draw:drawOnPage,openMenu:openMenuBelow,notify,icon:interfaceIcon,
  // The first question is the one the teacher used. The others get the same space.
  saveSpace(questions,space,group=null) {
    pageDraft=null
    selectOnPage(questions[0].id)
    for (const question of questions) Object.assign(question,space)
    updateAssessment(group)
  },
  saveContent:saveOnPage,
})
function saveOnPage(question,content,group=null) {
  pageDraft=null
  selectOnPage(question.id)
  question.content=content
  const writing=questionEditors.get(question)?.editor
  if (writing) {
    const cursor=writing.state.selection.toJSON()
    writing.commands.setContent(content,{emitUpdate:false})
    restoreCursor(writing,cursor)
  }
  updateAssessment(group)
}
createPageResize({
  overlay:pageOverlay,getPaginator:()=>paginator,getZoom:()=>zoom/100,getEntry:entryOnPage,draw:drawOnPage,saveContent:saveOnPage,icon:interfaceIcon,
})
onLayout(pageOverlay.refresh)
```

### 2.8 `app.js`: Help explains it

Like the other headings in Help, this one goes to the control it is about and changes nothing.

Find:

```js
    ['Where do I keep my own answers?','Teacher answer is private. It never prints with the test. Print it from Export, Teacher answer key.',write(()=>$('answerToggle').focus())],
```

Replace with:

```js
    ['How do I give a question more room?','On the printed page, point at the bottom of a question and drag the arrow. The menu beside it has lines, graph paper and more.',()=>{
      leaveSetup()
      locateQuestion()
      // The arrow has a place only once the page has been laid out.
      paginator.layout()
      pageOverlay.place()
      ;($('spaceHandle').checkVisibility()?$('spaceHandle'):pageOverlay.viewport).focus({preventScroll:true})
    }],
    ['Where do I keep my own answers?','Teacher answer is private. It never prints with the test. Print it from Export, Teacher answer key.',write(()=>$('answerToggle').focus())],
```

### 2.9 `index.html`: the line above the page says it too

Find:

```html
        <div class="preview-context" id="previewContext">Click a question or the title on the page to edit it.</div><div class="workspace" role="region" aria-label="Printed pages" tabindex="0"><div class="page-stage"><div id="sheets" aria-hidden="true"></div><article id="printEditor" class="document" aria-label="Test as it will print"></article></div></div>
```

Replace with:

```html
        <div class="preview-context" id="previewContext">Click anything to edit it. Drag the bottom edge of a question for more answer space.</div><div class="workspace" role="region" aria-label="Printed pages" tabindex="0"><div class="page-stage"><div id="sheets" aria-hidden="true"></div><article id="printEditor" class="document" aria-label="Test as it will print"></article></div></div>
```

### 2.10 `styles.css`: the tools

The three old rules gave room and diagrams a hint of their own on hover. The arrow and the corner replace them. The new block also has the rules for the marks field and the grip of Phases 4 and 5, so it only has to be added once. Until then they match nothing.

Find:

```css
#assessmentWorkspace .working-space[data-qeid]:not([data-qeid='""']):hover { box-shadow: 0 2px rgba(0, 102, 204, 0.45); cursor: ns-resize; }
#assessmentWorkspace .document :is(.working-space, .diagram) { position: relative; }
#assessmentWorkspace .document :is(.working-space, .diagram):hover::after { content: ""; position: absolute; right: 1px; bottom: 1px; width: 20px; height: 5px; border-radius: 3px; background: var(--accent); pointer-events: none; }
```

Replace with:

```css

/* Tools over the page. They are beside it, so nothing here can reach paper. */
.page-tools { position: absolute; left: 0; top: 0; z-index: 2; }
.clean-preview .page-tools { display: none; }
.space-area { position: absolute; box-sizing: border-box; border: 1px dashed var(--accent); border-bottom: 2px solid var(--accent); background: rgba(0, 102, 204, .06); pointer-events: none; }
.space-tools { position: absolute; display: flex; transform: translate(-50%, -50%); border-radius: var(--radius-pill); background: var(--accent); color: #fff; box-shadow: var(--shadow-popover); }
.space-tools[hidden], .space-area[hidden] { display: none; }
.space-handle, .space-options { display: grid; place-items: center; width: 32px; height: 24px; color: inherit; border-radius: var(--radius-pill); }
.space-handle { cursor: ns-resize; touch-action: none; }
.space-options { width: 24px; border-inline-start: 1px solid rgba(255, 255, 255, .4); border-start-start-radius: 0; border-end-start-radius: 0; }
.space-options[hidden] { display: none; }
.space-size { position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%); padding: 3px 8px; border-radius: var(--radius-sm); background: var(--accent); color: #fff; font: 600 var(--text-xs)/1.4 var(--font-ui); white-space: nowrap; }
.space-size[hidden] { display: none; }
.question-grip { position: absolute; display: grid; place-items: center; width: 24px; height: 28px; padding: 0; transform: translateY(-50%); border-radius: var(--radius-sm); background: var(--bg-surface); color: var(--text-secondary); box-shadow: 0 0 0 1px var(--border), var(--shadow-xs); cursor: grab; touch-action: none; }
.question-grip:hover { color: var(--text-primary); }
.move-line { position: absolute; border-radius: 1px; background: var(--accent); pointer-events: none; }
.move-name { position: absolute; left: 0; bottom: 6px; padding: 3px 8px; border-radius: var(--radius-sm); background: var(--accent); color: #fff; font: 600 var(--text-xs)/1.4 var(--font-ui); white-space: nowrap; }
.move-lifted { position: absolute; background: rgba(0, 102, 204, .1); outline: 1px dashed var(--accent); pointer-events: none; }
:is(.question-grip, .move-line, .move-lifted)[hidden] { display: none; }
.question-grip:active { cursor: grabbing; }
.object-frame { position: absolute; outline: 1px solid var(--accent); pointer-events: none; }
.object-handle { position: absolute; display: grid; place-items: center; width: 24px; height: 24px; transform: translate(-50%, -50%); border-radius: var(--radius-pill); background: var(--accent); color: #fff; box-shadow: var(--shadow-popover); cursor: nwse-resize; touch-action: none; }
.object-handle.flipped { cursor: nesw-resize; }
.object-handle.flipped > svg { transform: scaleX(-1); }
:is(.object-frame, .object-handle)[hidden] { display: none; }
.page-marks { position: absolute; display: flex; flex-wrap: wrap; width: max-content; align-items: center; gap: 6px; max-width: 220px; padding: 4px 8px 4px 4px; transform: translateY(-50%); border-radius: var(--radius-md); background: var(--bg-surface); color: var(--text-primary); box-shadow: 0 0 0 1px var(--border), var(--shadow-popover); font: 500 var(--text-sm)/1.4 var(--font-ui); }
.page-marks input { width: 64px; min-height: 30px; padding: 4px 8px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-surface); text-align: right; }
.page-marks .mark-problem { flex-basis: 100%; }
/* On a small page the marks field would lie over an arrow that only waits there. */
.page-tools:has(.page-marks) .resting { display: none; }
@media screen and (pointer: coarse) {
  .space-handle, .space-options, .question-grip { width: 44px; height: 44px; }
  /* The buttons stay large enough to touch. Only a slimmer shape is drawn, so it hides less of the page. */
  .space-tools { background: none; box-shadow: none; }
  .space-tools::before { content: ''; position: absolute; inset: 9px 0; z-index: -1; border-radius: inherit; background: var(--accent); box-shadow: var(--shadow-popover); }
  .space-options { border: 0; }
  .page-marks input { min-height: 44px; }
}
@media (hover: hover) {
  .space-tools.resting:not(:focus-within), .question-grip.resting:not(:focus-visible) { opacity: 0; pointer-events: none; }
}
.on-edge :is(#printEditor, #printEditor *) { cursor: ns-resize !important; }
.page-dragging { user-select: none; -webkit-user-select: none; }
```

### 2.11 New file `tests/page-tools.js`

What the new suites share. It is not a suite itself, and the runner skips it because of its name.

Create:

```js
// What the suites for the tools on the printed page share: opening a test, pressing and dragging, and reading what was saved.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||chrome})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
export const mod=process.platform==='darwin'?'Meta':'Control'
export const phone={viewport:{width:390,height:800},hasTouch:true,isMobile:true}

const doc=(...content)=>({type:'doc',content:content.length?content:[{type:'paragraph'}]})
export const line=(...content)=>({type:'paragraph',content:content.map(item=>typeof item==='string'?{type:'text',text:item}:item)})
/** A question. Plain words become a paragraph. */
export const question=(content,{children=[],marks=2,...rest}={})=>({content:doc(...[content].flat().map(item=>typeof item==='string'?line(item):item)),
  children,marks,answer:doc(),scheme:doc(),...rest})
export const lined=height=>({work:'Lined',height})
export const blank=height=>({work:'Blank',height})

export const frames=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
/** The questions as they were saved. */
export async function stored(page) {
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
  return page.evaluate(()=>{
    const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
    return library.documents.find(item=>item.id===library.active).assessment.sections[0].questions
  })
}
export const words=({content})=>content.content.map(block=>(block.content||[]).map(item=>item.text||'').join('')).join(' ')
/** Opens the app with these questions and shows the printed page. */
export async function open(questions,options={}) {
  const page=await browser.newPage({viewport:{width:1480,height:950},...options})
  page.setDefaultTimeout(10_000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  const value={format:'qedraft',version:1,title:'On the page',page:{},doc:doc(),assessment:{preface:[],numbering:'%1.',sections:[{title:'',questions}]}}
  await page.evaluate(()=>document.querySelector('[data-action=import]').click())
  await page.locator('#fileInput').setInputFiles({name:'page.qedraft',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))})
  await page.waitForFunction(()=>document.querySelector('#docName').value==='On the page')
  await stored(page)
  await showPage(page)
  return page
}
export async function showPage(page) {
  const tab=page.locator('[data-workspace-panel=preview]')
  if (await tab.isVisible()) await tab.click()
  else if (await page.locator('#previewToggle').getAttribute('aria-expanded')==='false') await page.locator('#previewToggle').click()
  // The page opens at full size and is fitted in the next frame, so nothing on it can be measured before then.
  await frames(page)
  await frames(page)
}
/** Where something on the printed page is. */
export async function find(page,selector,index=0) {
  const {x,y,width,height}=await page.locator('#printEditor '+selector).nth(index).boundingBox()
  return {x,y,width,height,right:x+width,bottom:y+height,middle:x+width/2}
}
/** Presses at a place and moves away from it, and leaves the button down. */
export async function hold(page,x,y,{dx=0,dy=0}) {
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+dy,{steps:5})
  await frames(page)
}
export async function drag(page,x,y,by) {
  await hold(page,x,y,by)
  await page.mouse.up()
  await frames(page)
}
export const focused=page=>page.evaluate(()=>document.activeElement.id||document.activeElement.className)
export const choose=async(page,name)=>{
  await page.locator('.numbering-menu').getByText(name,{exact:true}).click()
  await frames(page)
}
/** Runs the checks four at a time. More would slow the waits on a busy computer. */
export async function run(checks) {
  const queue=Object.entries(checks).filter(([name])=>name.includes(process.env.QEDRAFT_CHECK||'')),count=queue.length,failures=[]
  try {
    await Promise.all(Array.from({length:4},async()=>{
      for (let next=queue.shift();next;next=queue.shift()) {
        try {await next[1]()}
        catch (error) {failures.push(`${next[0]}: ${error.stack||error}`)}
      }
    }))
    if (failures.length) throw new Error(`${failures.length} of ${count} failed\n`+failures.join('\n\n'))
    assert.deepEqual(problems,[])
    console.log(`${count} checks passed.`)
  } finally {
    await browser.close()
  }
}
```

### 2.12 New file `tests/page-space.browser.js`

Create:

```js
// The arrow at the end of each question on the printed page gives students more or less room to write.
import assert from 'node:assert/strict'
import {blank,choose,drag,find,focused,frames,hold,line,lined,mod,open,phone,question,run,showPage,stored} from './page-tools.js'

const sizes=async page=>(await stored(page)).map(({work,height})=>[work,height])
const spaces=page=>page.locator('#printEditor .working-space').evaluateAll(nodes=>nodes.map(node=>Number(node.dataset.height)))
const label=page=>page.locator('.space-tools .space-size').textContent()
const zoom=page=>page.locator('#zoomValue').textContent().then(text=>parseInt(text)/100)
const arrow=page=>page.evaluate(()=>{
  const pill=document.querySelector('.space-tools'),handle=document.querySelector('#spaceHandle'),box=pill.getBoundingClientRect()
  return {shown:!pill.hidden && getComputedStyle(pill).opacity==='1',x:box.left+box.width/2,y:box.top+box.height/2,
    name:handle.getAttribute('aria-label'),size:handle.getAttribute('aria-valuetext')}
})
const page1=page=>page.locator('#sheets .sheet').first().textContent()

const checks={
  async 'the arrow waits at the end of a question'() {
    const page=await open([question('One'),question('Two',lined(96))])
    const words=await find(page,'.question p'),space=await find(page,'.working-space')
    await page.mouse.move(words.middle,words.y+2)
    assert.equal((await arrow(page)).shown,false,'not over the words')
    for (const [box,name,size] of [[words,'Answer space for Question 1','No answer space'],[space,'Answer space for Question 2','4 lines · 1 in']]) {
      await page.mouse.move(box.x+20,box.bottom+1)
      const at=await arrow(page)
      assert.deepEqual([at.shown,at.name,at.size],[true,name,size])
      assert(Math.abs(at.x-box.middle)<2 && Math.abs(at.y-box.bottom)<2,`${name} is at its end`)
    }
    await page.mouse.move(space.middle,space.bottom+120)
    assert.equal((await arrow(page)).shown,false,'not on empty paper')
    await page.locator('#cleanPreview').click()
    assert.equal(await page.locator('#spaceHandle').isVisible(),false)
    await page.locator('#cleanPreview').click()
    await page.mouse.move(space.middle,space.bottom)
    assert.equal((await arrow(page)).shown,true)
  },
  async 'a drag adds room and is one step to undo'() {
    const page=await open([question('One'),question('Two')])
    const before=await stored(page),words=await find(page,'.question p')
    await hold(page,words.middle,words.bottom+1,{dy:60})
    const [height]=await spaces(page)
    assert(height>60 && height%12===0,`the page shows ${height}`)
    assert.deepEqual(await stored(page),before,'nothing is saved before the button is let go')
    await page.mouse.up()
    assert.deepEqual(await sizes(page),[['Blank',height],['None',96]])
    assert.equal(await focused(page),'spaceHandle')
    await page.keyboard.press(mod+'+z')
    assert.deepEqual(await sizes(page),[['None',96],['None',96]])
    await page.keyboard.press(mod+'+Shift+z')
    assert.deepEqual(await sizes(page),[['Blank',height],['None',96]])
  },
  async 'each kind has steps of its own'() {
    const page=await open([question('Lines',lined(96)),question('Squares',{work:'Graph paper',height:144}),question('Room',blank(96))])
    for (const [index,step] of [[0,24],[1,16]]) {
      const [,start]=(await sizes(page))[index],space=await find(page,'.working-space',index)
      await drag(page,space.x+30,space.bottom-2,{dy:37})
      const [,height]=(await sizes(page))[index]
      assert(height>start && height%step===0,`${start} became ${height}`)
    }
    // Alt skips the steps.
    const space=await find(page,'.working-space',2)
    await page.keyboard.down('Alt')
    await drag(page,space.x+30,space.bottom-2,{dy:37})
    await page.keyboard.up('Alt')
    assert.equal((await sizes(page))[2][1],Math.round(96+37/await zoom(page)))
  },
  async 'dragging it closed takes it away'() {
    const page=await open([question('One',lined(96))])
    const space=await find(page,'.working-space')
    await hold(page,space.x+30,space.bottom-2,{dy:-space.height})
    assert.equal(await label(page),'No answer space')
    await page.mouse.up()
    assert.deepEqual(await sizes(page),[['None',96]])
    assert.deepEqual(await spaces(page),[])
  },
  async 'Escape, undo and other commands put it back'() {
    const page=await open([question('One',lined(96)),question('Two')])
    const pull=async(act,dy)=>{const space=await find(page,'.working-space');await act(page,space.x+30,space.bottom-2,{dy})}
    await pull(drag,40)
    const before=await stored(page)
    for (const keys of ['Escape',mod+'+z']) {
      await pull(hold,60)
      assert.notDeepEqual(await spaces(page),[before[0].height])
      await page.keyboard.press(keys)
      await frames(page)
      assert.deepEqual(await spaces(page),[before[0].height],keys)
      await page.mouse.up()
      assert.equal(await focused(page),'spaceHandle','letting go afterwards is not a click on the page')
      assert.deepEqual(await stored(page),before,keys)
    }
  },
  async 'an open equation is finished first, and half of one stops the drag'() {
    const page=await open([question('One'),question('Two')])
    const pull=async()=>{const words=await find(page,'.question p',1);await drag(page,words.x+40,words.bottom+1,{dy:60})}
    await page.locator('#editor .ProseMirror').press('End')
    await page.locator('#quickMath').getByRole('button',{name:'Fraction'}).click()
    await page.waitForFunction(()=>document.activeElement?.matches('math-field'))
    await page.keyboard.type('1')
    await page.waitForFunction(()=>document.querySelector('#equationStatus').textContent==='Equation not yet saved')
    await pull()
    assert.equal(await page.locator('#equationProblem').textContent(),'Fill each equation box, or choose Cancel.')
    assert.equal(await page.locator('#questionEditors math-field').count(),1)
    assert.deepEqual(await spaces(page),[])
    await page.keyboard.press('Tab')
    await page.keyboard.type('2')
    await page.waitForFunction(()=>!document.querySelector('#questionEditors math-field').value.includes('placeholder'))
    await pull()
    const [one,two]=await stored(page)
    assert.match(JSON.stringify(one.content),/frac/)
    assert.equal(two.work,'Blank')
  },
  async 'a question leaves its page only when it is meant to'() {
    const page=await open([question('One',blank(500)),question('Two'),question('Three',lined(96))],{viewport:{width:1480,height:1300}})
    const words=await find(page,'.question p',1),x=words.middle,y=words.bottom+1
    await hold(page,x,y,{dy:60})
    let moved=60
    const until=async pattern=>{
      while (!pattern.test(await label(page))) {
        moved+=20
        assert(moved<900,`the label never said ${pattern}`)
        await page.mouse.move(x,y+moved)
        await frames(page)
      }
    }
    await until(/fills the page$/)
    const full=(await spaces(page))[1]
    assert.match(await page1(page),/Two/)
    await until(/moves to page 2$/)
    assert.match(await page1(page),/Two/,'it stays under the pointer until the button is let go')
    assert.equal((await spaces(page))[1],full)
    await page.mouse.up()
    assert((await sizes(page))[1][1]>full)
    await frames(page)
    await frames(page)
    assert.doesNotMatch(await page1(page),/Two/)
    const handle=await page.locator('#spaceHandle').boundingBox(),view=await page.locator('#pdfPreview .workspace').boundingBox()
    assert(handle.y>=view.y && handle.y+handle.height<=view.y+view.height,'the view follows')
  },
  async 'a short part has its arrow at the end of the row too'() {
    const page=await open([question('Parts',{marks:null,subquestionLayout:{preset:'two'},children:[question('short'),question('long',lined(192))]}),question('Next')])
    const short=await find(page,'.question[data-level="2"]'),row=await find(page,'.subquestion-row')
    assert(row.bottom-short.bottom>60)
    await page.mouse.move(short.x+40,row.bottom)
    const at=await arrow(page)
    assert.deepEqual([at.shown,at.name],[true,'Answer space for Question 1 part a'])
    assert(Math.abs(at.y-row.bottom)<2)
    await drag(page,short.x+40,row.bottom,{dy:30})
    const [part]=(await stored(page))[0].children,space=await find(page,'.working-space')
    assert.equal(part.work,'Blank')
    assert(Math.abs(space.bottom-row.bottom-30)<12,'it fills its column down to the pointer')
  },
  async 'space in the words grows where it is'() {
    const page=await open([question([line('Show it.'),{type:'workingSpace',attrs:{kind:'Blank',height:96}},line('Then explain.')])])
    const space=await find(page,'.working-space')
    await page.mouse.move(space.middle,space.bottom)
    assert.equal(await page.locator('#spaceOptions').isVisible(),false,'its kind is chosen where it was written')
    await drag(page,space.x+30,space.bottom,{dy:40})
    const [{work,content}]=await stored(page),{height}=content.content[1].attrs
    assert.equal(work,'None')
    assert(height>96)
    assert.deepEqual(await spaces(page),[height])
    assert.equal(await page.locator('#editor .working-space').getAttribute('data-height'),String(height))
  },
  async 'the menu changes the kind, copies it and fills the page'() {
    const page=await open([question('Parts',{marks:null,subquestionLayout:{preset:'two'},children:['a','b','c'].map(text=>question(text))}),question('Last')])
    const part=await find(page,'.question[data-level="2"] p',1)
    await drag(page,part.middle,part.bottom+1,{dy:50})
    const {height}=(await stored(page))[0].children[1]
    const menu=()=>page.locator('#spaceOptions').click()
    await menu()
    assert.equal(await page.getByRole('menuitemradio',{checked:true}).textContent(),'Room for working')
    await choose(page,'Graph paper')
    const grid=(await stored(page))[0].children[1]
    assert.equal(grid.work,'Graph paper')
    assert(grid.height%16===0 && Math.abs(grid.height-height)<=8,'it keeps the size')
    await menu()
    await choose(page,'Same space for every part')
    assert.deepEqual((await stored(page))[0].children.map(({work,height})=>[work,height]),Array(3).fill(['Graph paper',grid.height]))
    const last=await find(page,'.question p',4)
    await page.mouse.move(last.middle,last.bottom+1)
    await menu()
    await choose(page,'Fill the rest of the page')
    const filled=(await sizes(page))[1]
    assert(filled[1]>200)
    assert.equal(await page.locator('#sheets .sheet').count(),1,'no empty page follows')
    await menu()
    await choose(page,'Fill the rest of the page')
    assert.equal(await page.locator('#appNotice').textContent(),'There is no more room on this page.')
    assert.deepEqual((await sizes(page))[1],filled)
  },
  async 'the arrow keys do the same'() {
    const page=await open([question('One')])
    await page.locator('#spaceHandle').focus()
    assert.equal((await arrow(page)).shown,true)
    for (let press=0;press<3;press++) await page.keyboard.press('ArrowDown')
    assert.deepEqual(await sizes(page),[['Blank',48]])
    assert.deepEqual([(await arrow(page)).size,await focused(page)],['0.5 in','spaceHandle'])
    await page.keyboard.press(mod+'+z')
    assert.deepEqual(await sizes(page),[['None',96]],'presses close together are one step')
  },
  async 'nothing of it reaches paper'() {
    const page=await open([question('One',lined(96)),question('Two',blank(96))])
    const space=await find(page,'.working-space')
    await page.mouse.move(space.middle,space.bottom)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await page.locator('#spaceHandle').isVisible(),false)
    assert.equal(await page.locator(':is(#sheets, #printRoot) :is(button, input, .space-tools, .space-area)').count(),0)
    await page.locator('#backToWriting').click()
    await frames(page)
    assert.equal(await page.locator('#spaceHandle').isVisible(),true)
  },
  async 'a finger brings the arrow to a question and drags it'() {
    const page=await open([question('One'),question('Two',lined(96))],phone)
    assert.equal((await arrow(page)).name,'Answer space for Question 1')
    const space=await find(page,'.working-space')
    await page.touchscreen.tap(space.middle,space.bottom+4)
    await frames(page)
    const {shown,name,y}=await arrow(page)
    assert.deepEqual([shown,name],[true,'Answer space for Question 2'])
    const client=await page.context().newCDPSession(page)
    const touch=(type,...points)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:points})
    const at=(await page.locator('#spaceHandle').boundingBox()).x+22
    await touch('touchStart',{x:at,y})
    for (let step=1;step<=5;step++) {
      await touch('touchMove',{x:at,y:y+step*10})
      await frames(page)
    }
    await touch('touchEnd')
    const [,[work,height]]=await sizes(page)
    assert.equal(work,'Lined')
    assert(height>150,`it grew to ${height}`)
    assert.equal(await page.locator('#printEditor').isVisible(),true)
    // A tap on the words opens the question. Back on the page, the arrow is there again.
    const words=await find(page,'.question p')
    await page.touchscreen.tap(words.x+20,words.y+3)
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await page.locator('#printEditor').isVisible(),false)
    await showPage(page)
    assert.equal((await arrow(page)).name,'Answer space for Question 1')
    assert.equal(await page.locator('#spaceHandle').isVisible(),true)
  },
}
await run(checks)
```

### 2.13 New file `tests/page-resize.browser.js`

Create:

```js
// The corner of a picture or diagram on the printed page changes its size.
import assert from 'node:assert/strict'
import {drag,find,frames,hold,line,mod,open,question,run,stored} from './page-tools.js'

const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const picture=(position,width=160)=>({type:'image',attrs:{src,alt:'Dot',width,position}})
const diagram=(position,width=300,height=200)=>({type:'diagram',attrs:{kind:'Triangle',width,height,xmin:-5,xmax:5,ymin:-5,ymax:5,step:1,
  xLabel:'x',yLabel:'y',label:'',dimensions:'',expression:'x^2',sides:5,angle:45,position}})
const objects=':is(img:not(.ProseMirror-separator), .diagram)'
const attrs=async(page,index)=>(await stored(page))[index].content.content[1].attrs
// Points at the picture and gives the middle of the handle that appears.
const corner=async(page,index)=>{
  await page.locator('#printEditor '+objects).nth(index).scrollIntoViewIfNeeded()
  const box=await find(page,objects,index)
  await page.mouse.move(box.middle,box.y+box.height/2)
  await frames(page)
  const {x,y,width,height}=await page.locator('#objectHandle').boundingBox()
  return {box,x:x+width/2,y:y+height/2}
}

const checks={
  async 'the corner follows the pointer'() {
    const page=await open([question(['Left',picture('Left')]),question(['Middle',picture('Center')]),question(['Right',picture('Right')]),
      question(['Drawn',diagram('Left')]),question(['Drawn right',diagram('Right',200,100)])],{viewport:{width:1700,height:1300}})
    for (const [index,dx,side] of [[0,40,'right'],[1,40,'right'],[2,-40,'x'],[3,50,'right'],[4,-50,'x']]) {
      const {box,x,y}=await corner(page,index),before=await attrs(page,index)
      assert(Math.abs(x-box[side])<2 && Math.abs(y-box.bottom)<2,`handle ${index} is on the free corner`)
      await drag(page,x,y,{dx})
      const after=await find(page,objects,index),saved=await attrs(page,index)
      assert(Math.abs(after[side]-box[side]-dx)<2,`${index}: the corner moved ${after[side]-box[side]}, not ${dx}`)
      assert(saved.width>before.width)
      if (before.height) assert(Math.abs(saved.height/saved.width-before.height/before.width)<.01,'it keeps its shape')
    }
    const {width}=await attrs(page,4)
    await page.keyboard.press(mod+'+z')
    assert.notEqual((await attrs(page,4)).width,width,'one step to undo')
    assert.equal((await attrs(page,4)).width,200)
  },
  async 'it stops at the end of its column'() {
    const page=await open([question('Columns',{marks:null,subquestionLayout:{preset:'two'},children:[question(['p',diagram('Left',200,130)]),question('q')]})])
    const {x,y}=await corner(page,0)
    await drag(page,x,y,{dx:600})
    const box=await find(page,objects),part=await find(page,'.question[data-level="2"]')
    assert(box.right<=part.right+1,'it stays in its column')
    const [{children:[{content}]}]=await stored(page)
    assert(content.content[1].attrs.width>200)
  },
  async 'Escape puts it back'() {
    const page=await open([question(['Left',picture('Left')])]),before=await stored(page)
    const {box,x,y}=await corner(page,0)
    await hold(page,x,y,{dx:60})
    assert((await find(page,objects)).width>box.width+50)
    assert.match(await page.locator('#objectHandle .space-size').textContent(),/ in wide$/)
    await page.keyboard.press('Escape')
    await frames(page)
    await page.mouse.up()
    assert(Math.abs((await find(page,objects)).width-box.width)<1)
    assert.deepEqual(await stored(page),before)
  },
  async 'a plane to answer on has the arrow instead'() {
    const page=await open([question(line('Graph it.'),{work:'Coordinate plane',height:144})])
    const plane=await find(page,'.diagram')
    await page.mouse.move(plane.middle,plane.y+plane.height/2)
    await frames(page)
    assert.equal(await page.locator('#objectHandle').isVisible(),false)
    await drag(page,plane.x+30,plane.bottom-2,{dy:700})
    assert.equal((await stored(page))[0].height,650)
  },
}
await run(checks)
```

### 2.14 `tests/flow.browser.js`: Help has one more heading

Find:

```js
    for (const [heading,target] of [['How do I write a fraction?','Fraction'],['How do I add a part?','subquestionQuick'],['How do I add answer lines?','work'],
```

Replace with:

```js
    for (const [heading,target] of [['How do I write a fraction?','Fraction'],['How do I add a part?','subquestionQuick'],['How do I add answer lines?','work'],['How do I give a question more room?','spaceHandle'],
```

### 2.15 `tests/accessibility.browser.js`: the arrow and its menu are checked in light, dark and on a phone

Find:

```js
const screens={
```

Replace with:

```js
const showPage=async page=>{
  const tab='[data-workspace-panel=preview]'
  await click(page,await page.locator(tab).isVisible()?tab:'#previewToggle')
  await page.locator('#spaceHandle').waitFor()
}
const screens={
```

Find:

```js
  review:async page=>{await click(page,'#printBtn');await page.locator('#reviewPrint:not([disabled])').waitFor()},
```

Replace with:

```js
  'answer space on the page':async page=>{await showPage(page);await page.locator('#spaceHandle').focus();await click(page,'#spaceOptions')},
  review:async page=>{await click(page,'#printBtn');await page.locator('#reviewPrint:not([disabled])').waitFor()},
```

### 2.16 `tests/touch-targets.browser.js`: the arrow is large enough for a finger

Find:

```js
      await check('Question list')
```

Replace with:

```js
      await check('Question list')
      await press('[data-workspace-panel=preview]')
      await check('Printed page')
      await press('#spaceOptions')
      await check('Answer space menu')
      await page.keyboard.press('Escape')
```

### Do not touch in this phase

- `selectQuestion(id,true)` and what a click on the page does. That changes in Phase 4.
- The answer space controls in the writing panel, and **Custom size**. They stay as another way to do the same.
- `drawWork`, `drawGraphic` and everything else that draws paper.
- `review.active` checks in `app.js`. Review stays read-only.

### Check

Run the gate. Expect 122 unit tests and 41 browser suites. The two new suites alone: `npm run test:browser -- page-space page-resize`.

By hand, with `npm run dev`:

1. Go to the bottom edge of a question with no answer space. The arrow appears. Drag it down slowly: the page redraws, the label counts, and the other questions make room.
2. Press Escape while dragging. Everything is back, and letting go opens nothing.
3. Drag down past the end of the page. The label says it fills the page, then that it moves to page 2. Let go, and the view follows.
4. Open ⌄ and choose **Graph paper**, then **Fill the rest of the page**. The page count stays the same.

## Phase 3: Undo and Redo on the page

**Goal.** Undo works where the change was made. Until now it always went to the writing panel, and that closed a full-screen page, or the page on a phone.

**Files.** New: `tests/page-undo.browser.js`. Changed: `index.html`, `feedback.js`, `app.js`, `styles.css`.

### 3.1 `index.html`: two buttons above the page

They use `data-step`, not `data-cmd`. Three existing suites look for the one button with `data-cmd=undo`, and the app's click handler for toolbar buttons would answer as well.

Find:

```html
        <div class="panel-heading preview-heading"><h2 id="previewHeading">Printed page</h2><div><button id="printFromPreview" hidden>Print</button><button id="expandPreview" title="Full-screen preview" aria-label="Full-screen preview">⛶</button><button id="closePreview" title="Hide preview" aria-label="Hide preview">×</button></div></div>
```

Replace with:

```html
        <div class="panel-heading preview-heading"><h2 id="previewHeading">Printed page</h2><div><button id="previewUndo" type="button" data-step="undo" aria-label="Undo">↶</button><button id="previewRedo" type="button" data-step="redo" aria-label="Redo">↷</button><button id="printFromPreview" hidden>Print</button><button id="expandPreview" title="Full-screen preview" aria-label="Full-screen preview">⛶</button><button id="closePreview" title="Hide preview" aria-label="Hide preview">×</button></div></div>
```

### 3.2 `feedback.js`: both pairs of buttons follow what can be undone

Find:

```js
      document.querySelector(`#textTools [data-cmd=${direction}]`).disabled=!canStep(direction)
```

Replace with:

```js
      for (const button of document.querySelectorAll(`#textTools [data-cmd=${direction}], #pdfPreview [data-step=${direction}]`)) button.disabled=!canStep(direction)
```

### 3.3 `app.js`: undo on the page stays on the page

`selectQuestion(id,true)` puts the cursor in the writing panel, and to show it, closes a page that fills the screen. When the focus was on the page, the question is selected without that.

Find:

```js
  const inAnswer=answerFocus,answersBefore=answerTexts()
```

Replace with:

```js
  // Undo on the page stays on the page. When it fills the screen there is no writing panel to go to.
  const onPage=previewRequested && $('pdfPreview').contains(document.activeElement)
  const inAnswer=answerFocus && !onPage,answersBefore=answerTexts()
```

Find:

```js
  selectQuestion(selectedId,true)
  if (inAnswer && answers.editor) {
```

Replace with:

```js
  selectQuestion(selectedId,!onPage)
  if (inAnswer && answers.editor) {
```

### 3.4 `app.js`: shortcuts, icons and clicks

Find:

```js
for (const [selector,id] of Object.entries({'[data-cmd=undo]':'undo','[data-cmd=redo]':'redo','#addQuestion':'question','#printBtn':'print'}))
```

Replace with:

```js
for (const [selector,id] of Object.entries({'[data-cmd=undo]':'undo','[data-cmd=redo]':'redo','#previewUndo':'undo','#previewRedo':'redo','#addQuestion':'question','#printBtn':'print'}))
```

Find:

```js
  ['zoomMinus',Minus,15],['zoomPlus',Plus,15],
```

Replace with:

```js
  ['zoomMinus',Minus,15],['zoomPlus',Plus,15],['previewUndo',Undo2,16],['previewRedo',Redo2,16],
```

Find:

```js
$('expandPreview').onclick=()=>{
```

Replace with:

```js
for (const button of document.querySelectorAll('#pdfPreview [data-step]')) button.onclick=()=>{
  // Some browsers leave the focus where it was, and undo stays wherever that is.
  button.focus({preventScroll:true})
  if (!mathEditor.runHistory(button.dataset.step)) changeHistory(button.dataset.step)
}
$('expandPreview').onclick=()=>{
```

### 3.5 `styles.css`: the buttons

The rule that hides them in Review needs its two classes. The rule above it names ids inside `:is()`, and a plain class would lose against that.

Find:

```css
.preview-heading button:is(#expandPreview, #closePreview) {
```

Replace with:

```css
.preview-heading button:is(#expandPreview, #closePreview, #previewUndo, #previewRedo) {
```

Find:

```css
.preview-heading button:is(#expandPreview, #closePreview):hover {
```

Replace with:

```css
/* Review changes nothing, so there is nothing to undo there. */
.preview-panel.reviewing :is(#previewUndo, #previewRedo) { display: none; }
.preview-heading button:is(#expandPreview, #closePreview, #previewUndo, #previewRedo):hover:not(:disabled) {
```

### 3.6 New file `tests/page-undo.browser.js`

Create:

```js
// Undo pressed on the printed page stays on the page, even when it fills the screen.
import assert from 'node:assert/strict'
import {drag,find,focused,frames,mod,open,phone,question,run,stored} from './page-tools.js'

const kinds=async page=>(await stored(page)).map(({work})=>work).join()
const grow=async page=>{
  const words=await find(page,'.question p')
  await drag(page,words.middle,words.bottom+1,{dy:60})
  assert.equal(await kinds(page),'Blank,None')
}
const questions=()=>[question('One'),question('Two')]

const checks={
  async 'the buttons follow what can be undone'() {
    const page=await open(questions()),undo=page.locator('#previewUndo'),redo=page.locator('#previewRedo')
    assert.deepEqual([await undo.isDisabled(),await redo.isDisabled()],[true,true])
    await grow(page)
    assert.deepEqual([await undo.isDisabled(),await redo.isDisabled()],[false,true])
    await undo.click()
    assert.equal(await kinds(page),'None,None')
    assert.deepEqual([await undo.isDisabled(),await redo.isDisabled()],[true,false])
    await redo.click()
    assert.equal(await kinds(page),'Blank,None')
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await undo.isVisible(),false,'Review changes nothing')
  },
  async 'a full-screen page stays open'() {
    const page=await open(questions())
    await page.locator('#expandPreview').click()
    await frames(page)
    await frames(page)
    await grow(page)
    await page.keyboard.press(mod+'+z')
    assert.equal(await kinds(page),'None,None')
    assert.equal(await page.locator('#assessmentWorkspace.preview-expanded').count(),1)
    await page.locator('#previewRedo').click()
    assert.equal(await kinds(page),'Blank,None')
    assert.equal(await page.locator('#assessmentWorkspace.preview-expanded').count(),1)
  },
  async 'a phone stays on the page'() {
    const page=await open(questions(),phone)
    await page.locator('#spaceHandle').focus()
    await page.keyboard.press('ArrowDown')
    assert.equal(await kinds(page),'Blank,None')
    await page.locator('#previewUndo').click()
    assert.equal(await kinds(page),'None,None')
    assert.equal(await page.locator('#printEditor').isVisible(),true)
  },
  async 'undo while writing goes back to the writing'() {
    const page=await open(questions())
    await grow(page)
    await page.locator('#editor .ProseMirror').click()
    await page.keyboard.press(mod+'+z')
    assert.equal(await kinds(page),'None,None')
    assert.match(await focused(page),/ProseMirror/)
  },
}
await run(checks)
```

### Do not touch in this phase

`history.js`, the undo buttons in the writing toolbar, and `mathEditor.runHistory`, which undoes inside an open equation.

### Check

Run the gate. Expect 42 browser suites. By hand: open the page in full screen, drag an arrow and press Ctrl+Z or ⌘Z. The space goes back and the page still fills the screen. Then type in the writing panel and undo there: the cursor stays in the writing.

## Phase 4: Click something to edit exactly that

**Goal.** Clicking marks changes them on the page. Clicking a word puts the cursor at that letter in the writing panel, clicking an equation opens it, and clicking a picture selects it. Until now a click on the words only opened the question, with the cursor wherever it last was.

**Files.** New: `page-marks.js`, `tests/page-marks.browser.js`. Changed: `app.js`, `tests/workspace.browser.js`, `tests/accessibility.browser.js`.

### 4.1 New file `page-marks.js`

A small field over the printed marks. It uses `bindMarkInput`, like every other marks field, so a wrong value, Escape and Revert behave the same everywhere.

Create:

```js
import {$,element} from './dom.js'
import {bindMarkInput} from './mark-controls.js'

/**
 * Changes marks where they are printed. Enter keeps them, Escape puts the old ones back, and Tab goes on to the next question.
 * @param {any} options
 */
export function createPageMarks({overlay,getEntry,getName,getOrder,select,change,restore}) {
  let open=null
  const questionOf=id=>$('printEditor').querySelector(`.question[data-question-id="${CSS.escape(id)}"]`)
  const markOf=node=>[...node.querySelectorAll('.mark')].find(mark=>mark.closest('.question')===node)
  function close(toPage=false) {
    if (!open) return
    const {box,control}=open
    open=null
    control.dispose()
    box.remove()
    if (toPage) overlay.viewport.focus({preventScroll:true})
  }
  function place(on) {
    if (!open) return
    const node=on ? questionOf(open.id) : null
    if (!node) {close();return}
    const mark=markOf(node),line=overlay.measure(mark||node.querySelector(':scope > .question-label'))
    // Marks that are not set yet go where they usually print.
    const right=mark && !mark.classList.contains('mark-right') ? Math.max(line.right,line.left+open.box.offsetWidth) : overlay.measure(node).right
    open.box.style.left=Math.max(4,right-open.box.offsetWidth)+'px'
    open.box.style.top=(line.top+line.bottom)/2+'px'
  }
  function edit(id) {
    if (open?.id===id) {open.input.focus();return}
    close()
    const entry=getEntry(id)
    if (!entry || !questionOf(id)) return
    select(id)
    const box=element('div','page-marks'),input=element('input')
    Object.assign(input,{type:'number',min:'0',max:'9999',step:'any',id:'pageMarks'})
    input.setAttribute('aria-label',`Marks for ${getName(id)}`)
    box.append(input,element('span','','marks'))
    overlay.root.append(box)
    const control=bindMarkInput(input,{
      getQuestion:()=>getEntry(id)?.question,change,restore,place:note=>box.append(note),
      leave:keyboard=>{if (open?.input===input) close(keyboard)},
    })
    open={id,box,input,control}
    control.sync(entry.question)
    input.addEventListener('keydown',event=>{
      if (event.key!=='Tab' || control.wrong) return
      const order=getOrder(),next=order[order.indexOf(id)+(event.shiftKey?-1:1)]
      if (!next) return
      event.preventDefault()
      edit(next)
    })
    overlay.place()
    input.focus({preventScroll:true})
    input.select()
    box.scrollIntoView({block:'nearest'})
  }
  overlay.add({place})
  return {edit}
}
```

### 4.2 `app.js`: imports

Find:

```js
import {createPageResize} from './page-resize.js'
```

Replace with:

```js
import {createPageResize} from './page-resize.js'
import {createPageMarks} from './page-marks.js'
import {placeInPrompt} from './page-map.js'
```

### 4.3 `app.js`: what a click does

The place under the pointer is read before the question is selected. Selecting moves the outline and can close the page, and then the place would be somewhere else.

Find:

```js
  const atom=event.target.closest('.mark,.working-space,.diagram')
  const generated=atom?.dataset.qeid ? JSON.parse(atom.dataset.qeid) : ''
  const id=generated||event.target.closest('[data-question-id]')?.dataset.questionId
  if (!id) return
  selectQuestion(id,true)
  if (!atom) return
  if (atom.classList.contains('mark')) {
    focusQuestionProperty('marks')
  } else if (generated) focusQuestionProperty('height')
  else if (atom.classList.contains('diagram') && previewAtom(atom,'diagram')) actions.graphicEdit()
  else if (atom.classList.contains('working-space') && previewAtom(atom,'workingSpace')) actions.workingEdit()
})
```

Replace with:

```js
  const atom=event.target.closest('.mark,.working-space,.diagram,.equation-inline,.equation-block,img:not(.ProseMirror-separator)')
  const generated=atom?.dataset.qeid ? JSON.parse(atom.dataset.qeid) : ''
  const id=generated||event.target.closest('[data-question-id]')?.dataset.questionId
  if (!id) return
  if (atom?.classList.contains('mark')) {pageMarks.edit(id);return}
  const point=preview.view.posAtCoords({left:event.clientX,top:event.clientY})
  const {occurrence}=paginator.ownPlace(atom||event.target,atom?.matches('img')?'img:not(.ProseMirror-separator)':'.equation-inline,.equation-block')
  if (!selectQuestion(id,true)) return
  if (generated) focusQuestionProperty('height')
  else if (!atom) writeAt(id,point)
  else if (atom.classList.contains('diagram')) {if (previewAtom(atom,'diagram')) actions.graphicEdit()}
  else if (atom.classList.contains('working-space')) {if (previewAtom(atom,'workingSpace')) actions.workingEdit()}
  else if (atom.matches('img')) selectNth(['image'],occurrence)
  else if (selectNth(['equationInline','equationBlock'],occurrence)) mathEditor.open()
})
// The cursor goes to the letter that was pressed on the page.
function writeAt(id,point) {
  const at=point && placeInPrompt(preview.state.doc,point.pos,id,editor.state.doc)
  if (at===null || at===undefined) return
  editor.view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(at))).scrollIntoView())
}
```

### 4.4 `app.js`: put the marks field in

Find:

```js
onLayout(pageOverlay.refresh)
```

Replace with:

```js
const pageMarks=createPageMarks({
  overlay:pageOverlay,getEntry:entryOnPage,getName:currentName,select:selectOnPage,change:setQuestionMarks,restore:restoreQuestionMarks,
  // A question with parts adds them up, so Tab goes past it.
  getOrder:()=>entries(active.assessment).filter(({question})=>!question.children.length).map(({question})=>question.id),
})
onLayout(pageOverlay.refresh)
```

### 4.5 New file `tests/page-marks.browser.js`

Create:

```js
// Clicking something on the printed page edits exactly that: its marks, the word, the equation or the picture.
import assert from 'node:assert/strict'
import {find,focused,frames,line,open,question,run,stored} from './page-tools.js'

const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const maths=latex=>({type:'equationInline',attrs:{latex}})
const marks=async page=>{
  const read=({marks,children})=>children.length?children.map(read):marks
  return (await stored(page)).map(read)
}
const field=page=>page.evaluate(()=>[document.activeElement.id,document.activeElement.getAttribute('aria-label'),document.activeElement.value])
const parts=()=>question('Two',{marks:null,children:[question('a'),question('b',{marks:null})]})

const checks={
  async 'marks change where they print'() {
    const page=await open([question('One',{marks:5}),parts(),question('Three',{marks:3})])
    await page.locator('#printEditor .mark').first().click()
    assert.deepEqual(await field(page),['pageMarks','Marks for Question 1','5'])
    await page.keyboard.type('8')
    await frames(page)
    assert.match(await page.locator('#printEditor .mark').first().textContent(),/8 marks/,'the page follows')
    assert.equal(await page.locator('#questionMarks').inputValue(),'8','and so does the writing panel')
    // Tab goes from question to question, past the one that adds up its parts.
    for (const [name,value] of [['Question 2 part a','4'],['Question 2 part b','6'],['Question 3','7']]) {
      await page.keyboard.press('Tab')
      assert.equal((await field(page))[1],'Marks for '+name)
      await page.keyboard.type(value)
    }
    await page.keyboard.press('Shift+Tab')
    assert.deepEqual(await field(page),['pageMarks','Marks for Question 2 part b','6'])
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('.page-marks').count(),0)
    assert.equal(await focused(page),'workspace')
    assert.deepEqual(await marks(page),[8,[4,6],7])
  },
  async 'Escape puts the marks back, and a wrong value says why'() {
    const page=await open([question('One',{marks:5})])
    const open1=()=>page.locator('#printEditor .mark').first().click()
    await open1()
    await page.keyboard.type('99')
    await page.keyboard.press('Escape')
    assert.deepEqual(await marks(page),[5])
    await open1()
    await page.keyboard.type('-3')
    assert.match(await page.locator('.page-marks').textContent(),/Enter a number from 0 to 9999/)
    // Leaving a wrong value keeps it in sight, the same as in the writing panel.
    await page.keyboard.press('Tab')
    await page.locator('.page-marks').getByRole('button',{name:'Revert'}).click()
    assert.deepEqual(await field(page),['pageMarks','Marks for Question 1','5'])
    assert.deepEqual(await marks(page),[5])
  },
  async 'a click puts the cursor at the letter'() {
    const content=()=>[line('Find the ',maths('x^2'),' value of this expression now'),line('Second paragraph words here'),
      {type:'orderedList',attrs:{type:'A',start:1},content:['alpha beta','gamma delta'].map(item=>({type:'listItem',content:[line(item)]}))},line('closing sentence')]
    const page=await open([{},{markOverride:true,markPlacement:'end'},{markOverride:true,markPlacement:'line'},{marks:null}].map(extra=>question(content(),extra)))
    for (let index=0;index<4;index++) for (const word of ['Find','expression','paragraph','delta','closing']) {
      // Between the second and the third letter, as they are drawn on the page.
      const at=await page.evaluate(([index,word])=>{
        const walker=document.createTreeWalker(document.querySelectorAll('#printEditor .question')[index],NodeFilter.SHOW_TEXT)
        for (let node;(node=walker.nextNode());) {
          const start=node.data.indexOf(word)
          if (start<0) continue
          node.parentElement.scrollIntoView({block:'center'})
          const range=document.createRange()
          range.setStart(node,start+2)
          range.setEnd(node,start+3)
          const {left,top,height}=range.getBoundingClientRect()
          return {x:left+.5,y:top+height/2}
        }
      },[index,word])
      await page.mouse.click(at.x,at.y)
      const [before,after]=await page.evaluate(()=>{
        const {anchorNode,anchorOffset}=getSelection()
        return anchorNode?.nodeType===3 ? [anchorNode.data.slice(0,anchorOffset),anchorNode.data.slice(anchorOffset)] : ['','']
      })
      assert(before.endsWith(word.slice(0,2)) && after.startsWith(word.slice(2)),`question ${index+1}, ${word}: ${before}|${after}`)
    }
  },
  async 'an equation opens and a picture is selected'() {
    const page=await open([question([line('Solve ',maths('x^2=9'),' and ',maths('y=4')),{type:'image',attrs:{src,alt:'Dot',width:80}}])])
    await page.locator('#printEditor .equation-inline').nth(1).click()
    await page.waitForFunction(()=>document.querySelector('#questionEditors math-field'))
    assert.equal(await page.locator('#questionEditors math-field').evaluate(node=>node.value),'y=4')
    await page.keyboard.press('Escape')
    const picture=await find(page,'img:not(.ProseMirror-separator)')
    await page.mouse.click(picture.middle,picture.y+picture.height/2)
    assert.equal(await page.locator('#editor .ProseMirror-selectednode').count(),1)
  },
}
await run(checks)
```

### 4.6 `tests/workspace.browser.js`: marks open on the page

The one existing check that changes its mind. It used to expect the **Marks** field in the writing panel.

Find:

```js
  assert.equal(await page.locator('#questionMarks').evaluate(input=>document.activeElement===input),true)
```

Replace with:

```js
  assert.equal(await page.locator('#pageMarks').evaluate(input=>document.activeElement===input),true)
```

### 4.7 `tests/accessibility.browser.js`: the marks field is checked too

Find:

```js
  'answer space on the page':async page=>{await showPage(page);await page.locator('#spaceHandle').focus();await click(page,'#spaceOptions')},
```

Replace with:

```js
  'answer space on the page':async page=>{await showPage(page);await page.locator('#spaceHandle').focus();await click(page,'#spaceOptions')},
  'marks on the page':async page=>{await showPage(page);await page.locator('#printEditor .mark').first().click();await page.locator('#pageMarks').waitFor()},
```

### Do not touch in this phase

- `mark-controls.js`. If the field on the page seems to need a rule of its own, it does not.
- Clicks on the title and the instructions, which open their settings, and on an answer space, which goes to its size.
- `selectNth`, `previewAtom` and `paginator.ownPlace`. They are used as they are.

### Check

Run the gate. Expect 43 browser suites. By hand: click the marks of Question 1, type a number, press Tab and go on through the test without the mouse. Click in the middle of a word and type. Click an equation, change it and choose **Done**.

## Phase 5: The grip

**Goal.** Questions can be moved on the page. A grip beside the number drags the question, and a click on it opens the same actions as the question list. So does a right-click anywhere on a question.

**Files.** New: `page-move.js`, `tests/page-move.browser.js`. Changed: `app.js`.

### 5.1 New file `page-move.js`

Every place the question could go is worked out once, when the drag starts, by asking the app's own `previewMove`. Only places on the same level are offered. Turning a question into a part changes numbering and marks, and that belongs in **Move…**, where it is spelled out.

Create:

```js
import {GripVertical} from 'lucide'
import {$,element} from './dom.js'

/**
 * The grip beside each question on the printed page. Dragging it moves the question, and a click opens its actions.
 * A line shows where it will go. Only places on the same level are offered, so a drag never turns a question into a part.
 * @param {any} options
 */
export function createPageMove({overlay,getSelected,getEntry,getName,previewMove,moveQuestion,nameAfter,openMenu,actionsFor,icon}) {
  const {root}=overlay
  const grip=element('button','question-grip')
  const line=element('div','move-line')
  const label=element('span','move-name')
  const lifted=element('div','move-lifted')
  grip.id='questionGrip'
  grip.type='button'
  grip.title='Drag to move. Click for actions.'
  grip.setAttribute('aria-haspopup','menu')
  grip.setAttribute('aria-expanded','false')
  grip.append(icon(GripVertical,16))
  label.setAttribute('aria-hidden','true')
  line.append(label)
  grip.hidden=line.hidden=lifted.hidden=true
  root.append(lifted,line,grip)

  let hovered=null,shown=null,drag=null
  const nodeOf=id=>id ? $('printEditor').querySelector(`.question[data-question-id="${CSS.escape(id)}"]`) : null
  function place(on) {
    const node=on ? nodeOf(drag?.id) || nodeOf(hovered) || nodeOf(getSelected()) : null
    shown=node?.dataset.questionId||null
    grip.hidden=!node
    if (!node) return
    grip.classList.toggle('resting',shown!==hovered && !drag)
    grip.setAttribute('aria-label',`Move or change ${getName(shown)}`)
    if (drag) return
    const number=overlay.measure(node.querySelector(':scope > .question-label'))
    grip.style.left=Math.max(0,number.left-grip.offsetWidth-2)+'px'
    grip.style.top=(number.top+number.bottom)/2+'px'
  }
  /** Every place this question could go: before or after each question on its own level. */
  function placesFor(id) {
    const {level}=getEntry(id),places=[],own=nodeOf(id)
    for (const node of $('printEditor').querySelectorAll(`.question[data-level="${level}"]`)) {
      if (node===own || !node.dataset.questionId) continue
      const box=overlay.measure(node),{question,section,parent}=getEntry(node.dataset.questionId)
      // Parts printed side by side are ordered from left to right.
      const beside=node.closest('.subquestion-row')?.children.length>1
      for (const side of /** @type {const} */ (['before','after'])) {
        const move={id,sectionId:section.id,parentId:parent?.id??null,anchorId:question.id,side}
        if (previewMove(move).reason) continue
        const at=side==='before' ? (beside?box.left-4:box.top-4) : (beside?box.right+4:box.bottom+4)
        places.push({move,...(beside?{left:at,right:at,top:box.top,bottom:box.bottom}:{left:box.left,right:box.right,top:at,bottom:at})})
      }
    }
    return places
  }
  const away=({left,right,top,bottom},x,y)=>Math.hypot(Math.max(left-x,0,x-right),Math.max(top-y,0,y-bottom))
  grip.addEventListener('pointerdown',event=>{
    const id=shown
    if (!id) return
    let places=[],target=null
    const reset=()=>{drag=null;line.hidden=lifted.hidden=true;overlay.refresh()}
    overlay.follow(event,{
      handle:grip,
      begin() {
        places=placesFor(id)
        if (!places.length) return false
        drag={id}
        const box=overlay.measure(nodeOf(id))
        Object.assign(lifted.style,{left:box.left+'px',top:box.top+'px',width:box.right-box.left+'px',height:box.bottom-box.top+'px'})
        lifted.hidden=false
        return true
      },
      move(pointer) {
        const {x,y}=overlay.point({clientX:pointer.x,clientY:pointer.y})
        grip.style.left=x-grip.offsetWidth/2+'px'
        grip.style.top=y+'px'
        const best=places.reduce((near,item)=>away(item,x,y)<away(near,x,y)?item:near)
        if (best===target) return
        target=best
        line.hidden=false
        Object.assign(line.style,{left:best.left+'px',top:best.top+'px',width:Math.max(2,best.right-best.left)+'px',height:Math.max(2,best.bottom-best.top)+'px'})
        label.textContent='Becomes '+nameAfter(best.move)
      },
      drop() {
        reset()
        if (target) moveQuestion(target.move)
      },
      cancel:reset,
    })
  })
  grip.onclick=()=>{
    const entry=shown && getEntry(shown)
    if (entry) openMenu(actionsFor(entry),grip)
  }
  overlay.add({
    place,
    hover(event) {
      // The grip stays at the last question, so the pointer can cross the margin to reach it.
      const next=event ? event.target.closest?.('.question[data-question-id]')?.dataset.questionId || hovered : null
      if (next===hovered) return
      hovered=next
      overlay.place()
    },
  })
}
```

### 5.2 `app.js`: import

Find:

```js
import {placeInPrompt} from './page-map.js'
```

Replace with:

```js
import {placeInPrompt} from './page-map.js'
import {createPageMove} from './page-move.js'
```

### 5.3 `app.js`: the grip and the right-click menu

The actions come from `questionActionsFor`, so the page and the question list cannot drift apart. The page leaves out **Show on page** and adds two of its own.

Find:

```js
onLayout(pageOverlay.refresh)
```

Replace with:

```js
// The question list has the same actions. Here one of them would only show the page that is already open.
/** @returns {[string,()=>void,boolean?][]} */
const actionsOnPage=entry=>{
  const {question,level}=entry
  const [edit,...others]=questionActionsFor(entry).filter(([label])=>label!=='Show on page')
  return [edit,['Change marks',()=>pageMarks.edit(question.id)],[level===1?'Add question below':'Add part below',()=>{selectOnPage(question.id);addQuestion(level)}],...others]
}
createPageMove({
  overlay:pageOverlay,getSelected:()=>selectedId,getEntry:entryOnPage,getName:currentName,previewMove,moveQuestion,
  nameAfter:move=>pathAfter(active.assessment,move),openMenu:openMenuBelow,actionsFor:actionsOnPage,icon:interfaceIcon,
})
$('printEditor').addEventListener('contextmenu',event=>{
  const entry=entryOnPage(event.target.closest('.question[data-question-id]')?.dataset.questionId)
  if (!entry || review.active) return
  event.preventDefault()
  openContextMenu(actionsOnPage(entry),event.clientX,event.clientY,pageOverlay.viewport)
})
onLayout(pageOverlay.refresh)
```

### 5.4 New file `tests/page-move.browser.js`

Create:

```js
// The grip beside a question on the printed page moves it, and opens its actions.
import assert from 'node:assert/strict'
import {blank,choose,find,focused,frames,mod,open,question,run,stored,words} from './page-tools.js'

const order=async page=>(await stored(page)).map(item=>words(item)+(item.children.length?`(${item.children.map(words)})`:'')).join(' ')
const text=(level,index)=>[`.question[data-level="${level}"] > .question-label`,index]
// Points at a question and gives the middle of its grip.
const grip=async(page,level,index)=>{
  const number=await find(page,...text(level,index))
  await page.mouse.move(number.right+20,number.y+number.height/2)
  await frames(page)
  const {x,y,width,height}=await page.locator('#questionGrip').boundingBox()
  return {x:x+width/2,y:y+height/2}
}
const lift=async(page,from,x,y)=>{
  await page.mouse.move(from.x,from.y,{steps:3})
  await page.mouse.down()
  await page.mouse.move(x,y,{steps:6})
  await frames(page)
}
const parts=()=>question('Two',{marks:null,subquestionLayout:{preset:'two'},children:['a','b','c','d'].map(item=>question(item,blank(60)))})

const checks={
  async 'dragging the grip moves the question'() {
    const page=await open([question('One'),parts(),question('Three'),question('Four')]),before=await order(page)
    const from=await grip(page,1,3),two=await find(page,...text(1,1))
    assert.equal(await page.locator('#questionGrip').getAttribute('aria-label'),'Move or change Question 4')
    await lift(page,from,two.x+40,two.y-2)
    assert.equal(await page.locator('.move-name').textContent(),'Becomes Question 2')
    assert.equal(await order(page),before,'nothing changes before the button is let go')
    await page.mouse.up()
    assert.equal(await order(page),'One Four Two(a,b,c,d) Three')
    assert.equal(await page.locator('.move-line').isVisible(),false)
    await page.keyboard.press(mod+'+z')
    assert.equal(await order(page),before)
  },
  async 'parts beside each other move sideways and stay parts'() {
    const page=await open([question('One'),parts(),question('Three')])
    const from=await grip(page,2,3),first=await find(page,...text(2,0))
    await lift(page,from,first.x-4,first.y+20)
    const line=await page.locator('.move-line').boundingBox()
    assert(line.height>line.width,'the line stands between the parts')
    await page.mouse.up()
    assert.equal(await order(page),'One Two(d,a,b,c) Three')
    // Far above every part, the nearest place among the parts is still the one that is offered.
    const again=await grip(page,2,1),one=await find(page,...text(1,0))
    await lift(page,again,one.x+30,one.y)
    assert.match(await page.locator('.move-name').textContent(),/^Becomes Question 2 part [ab]$/)
    await page.mouse.up()
    assert.match(await order(page),/^One Two\(a,d,b,c\) Three$/)
  },
  async 'Escape leaves the order alone'() {
    const page=await open([question('One'),question('Two'),question('Three')]),before=await order(page)
    const from=await grip(page,1,0)
    await lift(page,from,from.x,from.y+200)
    assert.equal(await page.locator('.move-line').isVisible(),true)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await frames(page)
    assert.equal(await order(page),before)
    assert.equal(await page.locator('.move-line').isVisible(),false)
    assert.equal(await page.locator('.numbering-menu').isVisible(),false,'letting go afterwards is not a click')
  },
  async 'a click and a right click open the same actions'() {
    const page=await open([question('One'),question('Two')])
    const names=()=>page.locator('.numbering-menu [role=menuitem]').allTextContents()
    const from=await grip(page,1,0)
    await page.mouse.click(from.x,from.y)
    const actions=await names()
    for (const name of ['Edit question','Change marks','Add question below','Start on new page','Delete question…']) assert(actions.includes(name),name)
    assert(!actions.includes('Show on page'))
    await page.keyboard.press('Escape')
    assert.equal(await focused(page),'questionGrip')
    const two=await find(page,...text(1,1))
    await page.mouse.click(two.right+20,two.y+two.height/2,{button:'right'})
    assert.equal((await names()).length,actions.length)
    await choose(page,'Start on new page')
    assert.equal(await page.locator('#sheets .sheet').count(),2)
    await page.keyboard.press(mod+'+z')
    const back=await grip(page,1,0)
    await page.mouse.click(back.x,back.y)
    await choose(page,'Add question below')
    assert.equal((await stored(page)).length,3)
    assert.match(await focused(page),/ProseMirror/,'the new question is ready to write')
  },
  async 'a question with no marks gets them from its menu'() {
    const page=await open([question('One',{marks:null}),question('Two')])
    await page.locator('#printEditor .question').first().click({button:'right',position:{x:60,y:5}})
    await choose(page,'Change marks')
    assert.equal(await focused(page),'pageMarks')
    await page.keyboard.type('4')
    await page.keyboard.press('Enter')
    assert.deepEqual((await stored(page)).map(({marks})=>marks),[4,2])
    await page.keyboard.press(mod+'+z')
    assert.deepEqual((await stored(page)).map(({marks})=>marks),[null,2])
  },
}
await run(checks)
```

### Do not touch in this phase

`questionActionsFor`, `moveQuestion`, `previewMove`, the question list's own drag, and `pathAfter`.

### Check

Run the gate. Expect 44 browser suites. By hand: drag Question 3 above Question 1, and see the line say what it becomes. Drag a part that has another part beside it: the line stands upright between them. Press Escape during a drag, and nothing opens. Right-click a question and choose **Start on new page**.

## Phase 6: Final checks

**Goal.** Make sure the whole works together. No new code.

Run the gate once more. Expect 122 unit tests and 44 browser suites. Then run `git status --short`. Besides what was there before, it should list only the files named in the phases, and `git diff --check` should say nothing.

Go through this by hand, with a real test that has parts, pictures and more than one page:

1. **Space.** Add room to a question, to a part, and to a part beside another one. Take it away again. Undo everything.
2. **End of the page.** Fill a page, and push a question to the next one. Print to PDF and compare the page breaks with the screen.
3. **Space in the words.** Use **Insert** to put lines inside a question, then drag their edge on the page. There must still be one space, not two.
4. **Half-finished work.** Leave an equation open and drag an arrow. The equation is kept or explained, and never lost. Do the same with half-typed instructions.
5. **Keyboard only.** Tab into the page. Change a space with the arrow keys, open ⌄, open the grip's menu and move a question. The focus is always visible.
6. **Touch.** On a phone or tablet, tap the end of a question, drag the arrow, and scroll the page with a finger that starts beside the arrow.
7. **Dark theme, full screen and a narrow window.** The arrow, the menu and the marks field can be read and reached in each.
8. **Clean view and Review.** No tools, and nothing can be changed. They come back afterwards.
9. **A long test.** With 100 questions the page follows the pointer without stopping. In the throwaway copy it drew about 30 times a second.

When all of that is right, tell the owner what was built, what was checked by hand and what was not.

## 5. Left out on purpose

- **Typing straight onto the page.** The page is made from the test. It has numbers, marks and page breaks that are not in the words. Typing there would need a second editor that writes to the same questions. Clicking a word already puts the cursor in the right place next to it.
- **Dragging a question into another one.** That changes numbering and marks. **Move…** asks about it.
- **Resizing pictures with a finger.** The corner appears on hover. A tap selects the picture, and its size is in the writing panel.
- **New settings.** Nothing here is saved in a new format, so tests made before open as they are, and tests made afterwards open in the old version.
