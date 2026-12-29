# QEDraft: easier for everyone, and more professional

**Written on 28 December 2026 for the working tree on top of `71e81e8`. This is only a plan. None of it has been applied to the project.** The plan before this one is finished and can be read with `git show 1926c45:PLAN.md`.

**Outcome.** Somebody who is unsure with computers can open QEDraft, write a test, print it and save it without help. The words on the screen can be read at arm's length, every button says what it does in the words of a teacher, and the app looks finished.

Section 1 is the audit. Sections 2 and 3 are for whoever does the work. Then there is one section for each phase. Most of the length is complete, tested code. A script applies it, so nobody has to read all of it or retype it.

| Phase | What the teacher gets |
| --- | --- |
| 1. Repair what is broken | Lists that show their choice, a page that fills the room in Review, a close button that is not covered |
| 2. Larger type and buttons | Nothing smaller than 14 px, taller buttons, and **Text size** in Settings |
| 3. Plain words | "Export" becomes **Save a copy**, "backup" becomes "saved copy", and so on through every menu, field and message |
| 4. A calm first session | Three steps for the first test, and no warnings before anything is written |
| 5. Test details | The title comes first, every choice is explained, and one button undoes the visit |
| 6. Reviewing, saving and pictures | Print, then what to check, then the copies. A saved file says where it is |
| 7. A professional finish | An icon, the name on the screen, and main buttons that look alike |
| 8. Final checks | Everything once more, by hand, and with two real teachers |

**Do them in this order.** Each phase is written for the files the one before it leaves behind. Every phase ends with an app that works, so the owner can stop after any of them. Phases 1 to 4 help the most.

**How this was tested.** All code ran in a throwaway copy of the project, not in the project itself. The phases were then applied from this file to a clean copy, one after another, with the script in section 2. After every phase lint, types, 122 unit tests, the build and all browser suites passed: 47 suites after Phase 1, then 48, 49, 50, 51, 52 and 53, in Google Chrome on a Mac.

**The printed page is the same.** Five tests, among them the real six-page test in `output/pdf`, were made into a PDF and a Word file with the old and with the finished version, also with the largest text on the screen. Nothing differs but the date inside the PDF. The printed answer key is the same too.

**Not tried:** other browsers, the Linux computer that runs the tests on GitHub, a real phone, a real printer, a screen reader, and real teachers. The last one matters most, and step 8.3 is about it.

## 1. Audit

**How it was done.** The first start, the menus, every settings panel, the dialogs and Review were opened at 1440 × 900 as somebody would who has never seen the app. The main screens were also opened at 1024, 768 and 390 px wide and in the dark. Sizes, contrast and buttons were measured on the page. The verdicts are a judgement based on that. No teacher was watched.

**In short.** The app is tidy, calm and consistent, and it already looks better than most school software. It is not yet easy for somebody who is unsure with computers. The words are small, many of them come from word processors and programming, and the first screen warns before it helps.

| Area | Today | Why |
| --- | --- | --- |
| Look | Good, not finished | One style everywhere, in light and dark. No icon, no name, and a few uneven panels |
| Writing a question | Good | The cursor is in the right place, equations are easy to build, undo always works |
| The first five minutes | Weak | Warnings about a question nobody has written yet, and no word about what comes after it |
| Reading the screen | Weak | Almost every word on the first screen is smaller than 14 px, and no setting makes it larger |
| Understanding the words | Weak | Export, backup, prompt, Typography, Tab interval, Insert variable |
| Finding a setting | Fair | Everything is there, but panels have other names than the buttons that open them |
| Printing and saving | Fair | The checks are very good and stand too low. A saved file says nothing |
| Making a mistake | Good | Undo, deleted tests that come back, a question before anything is lost |
| A narrow window or a phone | Good | Everything can be reached at 390 px |

### What is good and has to stay

- **The printed page.** It looks like a real examination paper. No phase changes it.
- **The quiet look.** One typeface, one accent colour, white panels, the same in the dark. The phases make it larger and more even. They do not add colours, shadows or pictures.
- **Safety.** Tests save themselves, undo works everywhere, and deleted tests wait in **Recently deleted**.
- **Access.** All text has a contrast of at least 4.5 to 1, and everything works with the keyboard and on touch screens. The 46 browser suites protect that.

### Broken today

| What | How to see it | Step |
| --- | --- | --- |
| **Name alignment** and **Date alignment** are empty lists on a new test. Unticking and ticking **Place Name and Date on the same row** then moves the printed Date line from 55% to 51% of the page width | New test, **Test details**, **Test title** | 1.2 |
| **Review & print** shows the page at 50% on an almost empty screen | Open **Preview** first, then **Review & print** | 1.3 |
| **Clean view** covers the button that closes Review | The same in a window 1024 px wide | 1.4 |
| "1 questions" | **My tests**, **Find a test…** | 1.5 |
| An error meant for programmers can be shown to the teacher word for word | Notices show `error.message` whatever the error is | 1.1 |

### Hard for somebody who is not used to computers

| What | Phase |
| --- | --- |
| 45 of the 48 texts on the first screen are 12 or 13 px. Most buttons are 32 px high and many are smaller. The app has no setting for it | 2 |
| Words from computers: Export, backup, .qedraft, Typography, prompt, Tab interval, grid row gap, Insert variable, Page override, Toggle keep with next, Start number (0 continues), px, pt | 3 |
| The same thing has different names. A menu says "Test title", its panel says "Test title & student information". "Paper & margins" opens "Page layout & formatting" | 3 |
| Messages say what is wrong and not what to do: "Marks are unassigned.", "Enter a prompt." | 3 |
| A new test starts with "Marks needed" and an amber 0. The first screen offers "Open a backup" to somebody who has none. "Main section /" stands above a question when there are no sections | 3, 4 |
| "Type your first question here" is the only guidance. Nothing says what comes after it, or that the work saves itself | 4 |
| 14 buttons on the first screen are pictures without a word, and 26 once the page is open | 4, 7 |
| **Restore previous settings** is the first button on every settings panel, even when nothing was changed | 5 |
| The title of the test is the fifth field in its own panel, below the lower edge of the screen. The note "It prints without a title" has no button | 5 |
| **Templates** is a stack of seven buttons under one sentence. None of them says whether it replaces what is there | 5 |
| In Review the copies come first, and the checks begin below the middle of a laptop screen | 6 |
| Saving a file gives no sign that it worked, or where the file is | 6 |
| The width of a picture has to be typed in inches | 6 |
| Tests are only in this browser. Whoever clears its data loses them. The app says so in one dialog, and step 6.1 puts **Save a copy** where a test is finished. More than that is a decision for the owner, see the end of this file | 6 |

### What makes it look unfinished

| What | Phase |
| --- | --- |
| The words are 12 and 13 px, so the tools look like fine print beside the page | 2 |
| The lines of the title are separate cards of different heights. Where Name and Date stand is set in two places | 5 |
| **Done** in the settings floats apart from the rest of its bar and looks like any other button | 5 |
| While Review prepares the page, "Back to writing" breaks over two lines. The buttons jump when "Preparing…" becomes "Print" | 6 |
| The browser tab has no icon, and the name QEDraft is nowhere on the screen | 7 |
| Main buttons are sometimes round and sometimes square | 7 |

### Before and after, measured

At 1440 × 900, with a new test. "Page open" is the writing panel with the printed page beside it.

| | Today | After all phases |
| --- | --- | --- |
| Texts smaller than 14 px, first screen | 45 of 48 | 0 of 56 |
| Texts smaller than 14 px, page open | 44 of 54 | 0 of 61 |
| Texts smaller than 14 px, Review & print | 29 of 38 | 0 of 40 |
| Usual size of the words | 12 and 13 px | 15 px, and almost 19 px with **Largest** |
| Buttons and fields less than 32 px high, on the same three screens | 10, 23 and 14 | 1, 4 and 3 |
| Buttons without a word, first screen | 14 | 9: eight for bold, lists and alignment, and **Hide sidebar** |
| Buttons without a word, page open | 26 | 23 |
| Texts with a contrast below 4.5 to 1 | None | None |

### Choices the owner may want to change

- **Larger type.** The redesign in `71e81e8` chose 13 px on purpose, for a compact look. Phase 2 changes that. The seven sizes are at the top of `theme.css`. The new suite `text-size` fails below 14 px.
- **The words.** Phase 3 has the whole list. "Question bank", "template", "Preview" and "LaTeX" stayed.
- **Two ways to the printed page.** **Show on page** and **Preview** both open it. Both stayed, because the new suite `preview-toggle` uses them. With one button fewer the bar above the question would be calmer, and **Show on page** is also in **More**.
- **The printed answer key** says "Marks needed" for a question without marks, and the screen now says "No marks yet". The printed words stayed, because nothing on paper changes without your word.
- **"Preview" opens a panel called "Printed page".** Both names are good. One of them would be better.
- **Review shows the whole page.** On a laptop with a screen 768 px high that is about half its size. **Full width** is easier to read, but then the page has to be scrolled. It stayed as it is.
- **Undo is there twice** while the page is open, above the writing and above the page.
- **The icon** is drawn from the wordmark. If there is a real logo, it replaces `icon.svg`.
## 2. How to work with this plan

### Before you start

**The project has changes that are not committed, and this plan is written on top of them.** They are the owner's work. Never go back with `git checkout`, `git restore`, `git stash`, `git reset` or `git clean`, because that would delete them. Do not commit or push unless the owner asks.

This file is about 280 KB, and most of it is code. Read it up to **Phase 1**, and do not load the rest. Take the script out of it with this command in the project folder. It can print each phase without the code:

```sh
awk '/^```js$/ && !done {on=1;next} /^```$/ && on {on=0;done=1} on' PLAN.md > /tmp/apply-plan.mjs
node /tmp/apply-plan.mjs read 1
```

Check that the files are still the ones this plan was written for. This prints the name of every file that has changed since, and nothing when all is well:

```sh
sed -n '/^### Before you start/,/^### One phase/p' PLAN.md | grep -E '^[0-9a-f]{40}  ' |
  while read -r sum file; do [ "$(git hash-object "$file")" = "$sum" ] || echo "$file"; done
```

```text
28ed3b156b562d069b3ae397a4eb3ed85fed2a54  answer-panel.js
4834f4dd77ddbf86047ee17df032d15479d6f363  app.js
0993ae3914bdfd46c58d624dbf48354f7f5580c8  authoring.js
6a52100f22e570c6c4bd145aa1626985f4750296  components.css
be718c221231219dcb4a39638a43303415103ec1  dialogs.js
ac37cc95f2123e20fa458561aea707cd10828931  dom.js
9d35df9fbec5057ee31295a8bb9b0dd8151b1997  editor-commands.js
d4f7274d28e0f4a1514424b108ed94b78f1f3e6f  find.js
898dbea28ac46e92c8dae0f493324c2bc30e6c79  graphics.js
7d8d3a7efd2e3f84a73f59205ad538d0c30437ba  index.html
9de506bb571f911644f1dcf7d064e95184b7767c  library.js
511d85b643b2969cc03f570524ff68d06cf776d7  mark-controls.js
79d0c26cf4e82368b844ab0edb99f43ac57da048  marks.test.js
2a8d44b97315b4661552c29ba3702a1fe068f657  model.js
503235c9463abddde91e7dfdd51db6c90f26b724  outline.js
83f65875194a08088ec89cb175c3f041dd42cacd  print-checks.test.js
cce0318dc2a16c37aa8b624da2880294c1bc9927  question-order.js
87169016d8c0c708b8304bcd3c377e7996cedf4e  review-panel.js
aa83ce2adce2b60017e8cde08e6d8eeedf449fba  review.js
a9d45b0a17964031b9690936968cdf76f85fd6f5  running-panel.js
2f57d931676298b4c5a169e2605afd984e135d56  setup-panels.js
2890a26dce1a3cc17eea1b3fc6717bb944f5bd0d  shortcuts.js
ab867440bd255ce3c23384973c8289de8dc0a258  styles.css
92c50ac0f40c81489b323f4a533c06d3e9632271  subquestion-layout.js
39ffc442f23b9ad7c37f4c7af767e8fcc6844182  test-name.js
ba8ce4b2d1081535e0cbef1d58962da019ec7ed6  tests/accessibility-forms.browser.js
42eec8aeeb7f3310fb2c421b9d8cf06b98c27e11  tests/assessment.browser.js
157c5eb84b0728a725e9fafe078ab8d0a93ba202  tests/authoring-safety.browser.js
47d4c14d6095a65e39f21308ac6266d563435b24  tests/authoring.browser.js
d6f0f05e202dac873b7341f31251e357da4763de  tests/context-controls.browser.js
ff752294eaba8d4f617c29650a8e68c1a8cbfac9  tests/errors.browser.js
7334c9c639f13cbb2c5b891916eef52adddbd741  tests/find.browser.js
cae676d80860ec91067075b33905823468b2fecb  tests/first-session.browser.js
37ddebd534833683d15dc1d737b596362e0033f0  tests/flow.browser.js
cdd1ddbf5f77a76253087c52dc295cd9bafe4782  tests/fonts.browser.js
1817b98408ebdeafa43fbb1d1212cce0a815fca0  tests/keyboard.browser.js
dd2e5e83359fe3f43f630afb07816605583b4bbd  tests/mark-display.browser.js
eaa332e33eafe6087a09dc7bdcc9d61b12ab2ede  tests/math-editor.browser.js
02d38ee013b3ab8c0bbc2e66a457a0d91c71ba01  tests/math-exits.browser.js
79f2a310ca6fc3ea0206c0e27c3899e6db5870cd  tests/organization.browser.js
5037f10002d8c6e42a2b0c0b451a6b2d3cb6c9c6  tests/output-integrity.browser.js
6be1ed7f5ad4fcdcd0201b3bd6e8f5611f10aae7  tests/page-move.browser.js
945b76a111a731bbc1e6e1d94dcdcc1619ef8770  tests/progress.browser.js
10bd5a0ad7b8618a95aefcb74754dbfc5f7654bc  tests/redesign.browser.js
0de26adde4944f1e4a65b4b1c88f044267da9c51  tests/remote-pictures.browser.js
a99ea79ece96c97075522b810435982838831a67  tests/review-safety.browser.js
7ea9a3e508210bfa7a91aa1c692b48a8bf3041e6  tests/running-overrides.browser.js
468073f991d86b108ddfbae77767c31334fa3b9e  tests/running-panel.browser.js
34562c623b8bf03daaaca42960822baff4ad3985  tests/subquestions.browser.js
eee7a5184ec367b8157d013fe5e0ec34ec9aa882  tests/teacher-answers.browser.js
78352fd699ed0eebeab45f46eab7c8a38d11ca2a  tests/touch-targets.browser.js
14cd94ef7b3a7f918015ba5a2c948967cd1ef559  tests/trig-headers.js
c406d8f7fc21c05e3963728159e57853ae08ef17  tests/trig-layout.js
7f32ab47052c982b9fa65d7956148c8e9e46566d  tests/trig_fixture.browser.js
3f9bffa0077207797bc542e1c02e84e068ece868  tests/two-tabs.browser.js
f4d6b48e5e04369642ffee41bdc45d2116038b5d  tests/usability.browser.js
912620220834fcaaead6d8123128ab3b4ffe1120  tests/workspace-modes.browser.js
24ee834629cf4205885905ab7c0f1a6e91029a95  tests/workspace.browser.js
02c5c1211ed21a9d4a984506a34722a227a9d553  theme.css
e0a512d68ee96275d7e6e0db83ee7ce46f2d011c  workspace-layout.js
b1784785e3c5b1dba878b2c4c90be9beae90c9fb  workspace-layout.test.js
```

If a file has changed, somebody has worked on it since. That is no reason to stop, see "When something does not fit".

Then run the gate below once, before Phase 1. On 28 December it gave 122 unit tests and 46 browser suites, all passing. If something fails before you have changed anything, tell the owner instead of working around it.

### One phase

```sh
node /tmp/apply-plan.mjs read 1     # what the phase is for, and what not to touch
node /tmp/apply-plan.mjs check 1    # does every edit fit? Changes nothing
node /tmp/apply-plan.mjs apply 1    # all of the phase, or nothing
```

After that run the gate, do the check by hand at the end of the phase, and tell the owner what changed. Only then start the next phase. "Before" and "After" in the tables mean before and after that phase.

An edit in this file looks like this. The words after `-` are in the file exactly once and are replaced by the words after `+`. They can be part of a line. All edits of a phase belong to the files as they were before that phase, so never apply half of one. New files are printed whole.

    **`theme.css`**

    ```diff
    @@
    -  --text-xs: 12px;
    +  --text-xs: .875rem;
    ```

This is the script:

```js
// Works with PLAN.md in the project folder. Nothing is changed unless every edit of a phase fits.
//   node /tmp/apply-plan.mjs read       the plan without its code        node /tmp/apply-plan.mjs read 3    one phase of it
//   node /tmp/apply-plan.mjs check 3    says whether phase 3 fits        node /tmp/apply-plan.mjs apply 3   makes its changes
import {createHash} from 'node:crypto'
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'

const [command,phase]=process.argv.slice(2),plan=readFileSync('PLAN.md','utf8')
const stop=message=>{console.error(message);process.exit(1)}
const section=phase?plan.split(/^(?=## )/m).find(part=>part.startsWith(`## Phase ${phase}:`)):plan
if (!section || !['read','check','apply'].includes(command) || (command!=='read' && !phase)) stop('Use read, check 3 or apply 3, with the number of a phase in PLAN.md.')
const blocks=/^\*\*`([^`\n]+)`\*\*( \(new file\))?\n\n(`{3,})\w+\n([\s\S]*?)\n\3$/gm
if (command==='read') {
  console.log(section.replace(blocks,(all,path,isNew,fence,text)=>`[${path}: ${isNew?`new file, ${text.split('\n').length} lines`:text.split(/^@@/m).length===2?'1 edit':`${text.split(/^@@/m).length-1} edits`}]`))
  process.exit()
}
const hash=text=>createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex')
const tested=new Map([...section.matchAll(/^([0-9a-f]{40}) {2}(\S+)$/gm)].map(([,sum,path])=>[path,sum]))
const now=path=>existsSync(path)?readFileSync(path,'utf8'):''
if (tested.size && [...tested].every(([path,sum])=>hash(now(path))===sum)) stop(`Phase ${phase} has been applied already.`)
const side=(edit,sign)=>edit.split('\n').filter(line=>line[0]===sign).map(line=>line.slice(1)).join('\n')
const files=new Map(),wrong=[]
for (const [,path,isNew,,text] of section.matchAll(blocks)) {
  if (isNew && existsSync(path)) wrong.push(`${path} is there already.`)
  if (!isNew && !existsSync(path)) {wrong.push(`${path} is not there.`);continue}
  const file=files.get(path) ?? {old:isNew?'':now(path),edits:[]}
  files.set(path,file)
  if (isNew) {file.edits.push({at:0,end:0,text:text+'\n'});continue}
  for (const edit of text.split(/^@@\n/m).slice(1)) {
    const find=side(edit,'-'),at=file.old.indexOf(find)
    if (at<0 || file.old.indexOf(find,at+1)>=0) wrong.push(`${path}: this has to be in the file exactly once:\n${find}`)
    file.edits.push({at,end:at+find.length,text:side(edit,'+')})
  }
}
for (const [path,file] of files) {
  file.edits.sort((a,b)=>a.at-b.at)
  file.edits.forEach((edit,i)=>{if (i && edit.at<file.edits[i-1].end) wrong.push(`${path}: two edits touch the same words:\n${edit.text}`)})
  file.text=file.edits.reduce((text,edit,i)=>text+file.old.slice(i?file.edits[i-1].end:0,edit.at)+edit.text,'')+file.old.slice(file.edits.at(-1).end)
}
if (wrong.length) stop(`${wrong.join('\n\n')}\n\nPhase ${phase} does not fit in ${wrong.length} ${wrong.length===1?'place':'places'}. Nothing was changed.`)
if (command==='check') {console.log(`Phase ${phase} fits. It changes ${files.size} files.`);process.exit()}
const before=mkdtempSync(join(tmpdir(),`qedraft-before-phase-${phase}-`))
for (const [path,file] of files) {
  const isNew=!existsSync(path)
  if (!isNew) {
    mkdirSync(dirname(join(before,path)),{recursive:true})
    copyFileSync(path,join(before,path))
  }
  writeFileSync(path,file.text)
  console.log(isNew?'created':'changed',path,tested.get(path)===hash(file.text)?'':'(not the tested version, because it was different before)')
}
console.log(`The files as they were before are in ${before}`)
```

### Check a phase

This is the gate. All of it has to pass.

```sh
unset QEDRAFT_OUTPUT QEDRAFT_TEST_PDF_DIR QEDRAFT_SCREENSHOTS QEDRAFT_TEST_URL
npm run lint && npm run typecheck && npm test && npm run build && npm run test:browser
```

One suite: `npm run test:browser -- text-size`. If a check fails, find out why. Do not loosen the check, and do not go on with the next phase.

At the end of each phase are the `git hash-object` values of its files after the change. When they match, you have exactly what was tested.

### When something does not fit

`check` names every edit whose words are not in the file, and nothing has been changed. Read the code around that place. Then correct the edit **in this file**: put the words that are there now after `-`, and what they have to become after `+`. Run `check` again. That way the rest of the phase is still applied by the script, and the owner can see what was decided. When a file is not the tested version afterwards, the script says so.

### Go back

The script prints the folder where it kept the files as they were. Copy those back, and delete the files listed as new at the top of the phase:

```sh
cp -R /the/folder/it/printed/. .
```

Go back one phase at a time, the last one first. The folder is a temporary one that a restart can empty, so copy it somewhere safe if you stop halfway.

## 3. Rules and traps

### Rules that hold in every phase

1. **The printed page stays as it is.** Nothing in `document.css`, `document-layout.css`, `#printEditor` or `#printRoot` changes. The one exception is step 1.2, which repairs a line.
2. **Old tests open.** The key `qedraft.library.v1`, the file format with version 1 and every saved name and value stay. Only the words on the screen change. New settings go into `qedraft.preferences.v1`.
3. **Say it as a teacher would.** Test, question, part, marks, answer space, printed page, saved copy. A button says what happens when it is pressed, and ends in "…" when it asks something first. A message says what to do next. British spelling.
4. **One thing has one name,** in the menu, above the panel, in messages, in Help, in the tooltip and for a screen reader.
5. **A button without a word needs a name:** a `title` for the pointer and an `aria-label` for a screen reader. If there is room for the word, show the word.
6. **Sizes are `rem` or come from `theme.css`,** also in `@container`. Nothing is smaller than 14 px.
7. **Nothing warns before there is something to warn about,** and nothing is deleted without saying what goes and how it comes back.
8. **Tests get the new words, never weaker checks.**

### Traps

All of these happened while this was built. The code below already avoids them. They are listed so that nobody tidies a fix away.

| What went wrong | Why | What prevents it |
| --- | --- | --- |
| `npm test` failed after a new browser suite was added | Node runs every file named `test-….js` as a unit test | Suites are called `tests/….browser.js` and never start with `test-` |
| With larger text, words were cut off although the window was wide | The width at which a panel changes was in px, so the words grew and the limit did not | `@container` in `rem`, and the suite `text-size` |
| A heading opened a menu | `.menu-wrap` takes its first child as the button | "Save a copy" in Review stands in `.review-copies`, outside the menu |
| On a phone the page in Review was much too small | "Preparing…" pushed a button onto a second line just while the room for the page was measured | The copies are hidden while the page is prepared, and **Print** keeps its width |
| The settings button left the screen on phones | "Save a copy" is longer than "Export" | The bar has two lines below 860 px |
| `accessibility-forms` failed on an empty test | A list without entries has no role, so its label belongs to nothing | `role="group"` on `#outlineItems` |
| After **Undo changes** the focus was not on **Done** in the headers panel | That panel puts the cursor in its first box each time it opens | The suite `details` expects it there |
| `math-exits` failed now and then, on the old version too | It pressed a button while the page was still sliding over it | It waits for `[data-moving]` to go, step 1.7 |

## Phase 1: Repair what is broken

**Goal.** Five faults found in the audit. They are small, and everything after this builds on a page that works.

New: `tests/repairs.browser.js`. Changed: `app.js`, `dialogs.js`, `dom.js`, `library.js`, `review-panel.js`, `running-panel.js`, `styles.css`, `tests/math-exits.browser.js`.

### 1.1 Teachers never see an error meant for programmers

Notices and dialogs show `error.message` whatever the error is. The app throws plain `Error`s with sentences written for teachers. A `TypeError` or a `DOMException` comes from the browser or from a mistake in the code. The new `plainMessage` tells them apart. The first kind is shown. The second goes to the console, and the teacher gets a sentence that says what to do.

**`dom.js`**

```diff
@@
-  return wrapper
-}
-// An error that belongs to one field, given as the input or its name.
+  return wrapper
+}
+// The app's own errors are plain `Error`s, written for teachers. Any other kind comes from the browser or from a
+// mistake in the code. Those go to the console, and the teacher gets `fallback`.
+/** @param {any} error */
+export function plainMessage(error,fallback='Something went wrong. Try again.') {
+  if (error?.constructor===Error && error.message) return error.message
+  console.error(error)
+  return fallback
+}
+// An error that belongs to one field, given as the input or its name.
```

**`dialogs.js`**

```diff
@@
-import {$,element,markField} from './dom.js'
+import {$,element,markField,plainMessage} from './dom.js'
@@
-      const note=markField(input,error.message)
+      const note=markField(input,plainMessage(error))
@@
-    const message=element('div','',error.message)
+    const message=element('div','',plainMessage(error))
```

**`running-panel.js`**

```diff
@@
-import {$,element,option,control,explainInvalid,onListChange,showOption} from './dom.js'
+import {$,element,option,control,explainInvalid,onListChange,plainMessage,showOption} from './dom.js'
@@
-        status.textContent=error.message
+        status.textContent=plainMessage(error)
```

**`app.js`**

```diff
@@
-import {$,actionButton,element,option,control,downloadFile,explainInvalid,fields,field,fieldError,fileName,markField,num,showOption} from './dom.js'
+import {$,actionButton,element,option,control,downloadFile,explainInvalid,fields,field,fieldError,fileName,markField,num,plainMessage,showOption} from './dom.js'
@@
-    showError(error.message,'file')
+    showError(plainMessage(error,'The picture could not be added. Try again.'),'file')
@@
-        preview.textContent=error.message
+        preview.textContent=plainMessage(error,'This graph could not be drawn.')
@@
-    showError(error.message,'file',{label:'Choose another file',run:()=>chooseFile(mode)})
+    showError(plainMessage(error,mode==='image'?'The picture could not be added. Try again.':'The file could not be opened. Try again.'),
+      'file',{label:'Choose another file',run:()=>chooseFile(mode)})
```

### 1.2 The Name and Date lists are not empty

A new test saves `auto` as the alignment of Name and Date, and the two lists have no such choice, so they look empty. Unticking and ticking **Place Name and Date on the same row** then saves an empty value, which moves the printed Date line from 55% to 51% of the page width. This step gives the lists the same four choices as the rest of the title. Tests that already hold an empty value print in the usual place again.

**`app.js`**

```diff
@@
-  const attrs={textAlign:item.alignment==='auto'?auto:item.alignment,qePart:'title'}
+  // Tests changed before December 2026 can hold an empty alignment, which means the usual place.
+  const attrs={textAlign:!item.alignment||item.alignment==='auto'?auto:item.alignment,qePart:'title'}
@@
-  sameLine.querySelector('input').onchange=event=>{design.courseWithTitle=event.target.checked;design.legacyPreface=false;applyTitleDesign(design)}
+  sameLine.querySelector('input').onchange=event=>{design.courseWithTitle=event.target.checked;design.legacyPreface=false;applyTitleDesign(design)}
+  const nameAndDate=key=>design.items.find(item=>item.key===key)?.alignment||'auto'
@@
-    field('studentAlignment','Name alignment',design.items.find(item=>item.key==='student')?.alignment||'left',[['Left','left'],['Right','right']]),
-    field('dateAlignment','Date alignment',design.items.find(item=>item.key==='date')?.alignment||'right',[['Left','left'],['Right','right']]),
+    field('studentAlignment','Name alignment',nameAndDate('student'),[['Default','auto'],['Left','left'],['Centre','center'],['Right','right']]),
+    field('dateAlignment','Date alignment',nameAndDate('date'),[['Default','auto'],['Left','left'],['Centre','center'],['Right','right']]),
```

### 1.3 Review & print uses the room it has

When the preview is open in its narrow panel, Review keeps that zoom and shows the page at 50% on an almost empty screen. After this step only a zoom the teacher chose is kept (`sizing==='manual'`). Anything else is fitted to the new room.

**`review-panel.js`**

```diff
@@
-  roomForChecks.addEventListener('change',()=>{if (active()) {checksPanel.open=roomForChecks.matches;if (!view.shown) fitPreview(true)}})
+  // A size the teacher chose stays. A page that only filled its small panel is fitted again, to all of the screen.
+  const keepsView=()=>active() && view.shown && view.sizing==='manual'
+  roomForChecks.addEventListener('change',()=>{if (active()) {checksPanel.open=roomForChecks.matches;if (!keepsView()) fitPreview(true)}})
@@
-      if (!view.shown) fitPreview(true)
+      if (!keepsView()) fitPreview(true)
@@
-    // A preview that was already open keeps the zoom the teacher chose.
-    get keepsView(){return active() && view.shown},
+    get keepsView(){return keepsView()},
```

### 1.4 The bar of Review & print never covers its close button

**Clean view** has no effect in Review, where the page is always clean, and at 1024 px it lies over the ×. This step hides it there. Between 901 and 1040 px the zoom slider makes room as well. The percentage and the − and + buttons stay.

**`styles.css`**

```diff
@@
-/* Review changes nothing, so there is nothing to undo there. */
-.preview-panel.reviewing :is(#previewUndo, #previewRedo) { display: none; }
+/* Review changes nothing, so there is nothing to undo there, and its pages are always clean. */
+.preview-panel.reviewing :is(#previewUndo, #previewRedo, #cleanPreview) { display: none; }
@@
-  .preview-panel.reviewing #reviewSummary { max-height: none; }
-}
-
-.preview-context { flex: none; color: var(--text-secondary); font-size: var(--text-xs); }
+  .preview-panel.reviewing #reviewSummary { max-height: none; }
+}
+
+/* Just wide enough for the checks beside the page: the slider gives its room to the buttons, so none reaches the ×. */
+@media (min-width: 901px) and (max-width: 1040px) {
+  .preview-panel.reviewing #zoomSlider { display: none; }
+}
+
+.preview-context { flex: none; color: var(--text-secondary); font-size: var(--text-xs); }
```

### 1.5 "1 question", and the test that is open

The list of tests says "1 questions". It also puts "Continue" or "Open" in front of each name, which reads as part of the title. After this step the name stands alone, and the open test has a small tag.

**`library.js`**

```diff
@@
-        const verb=item.template?'Copy ':item===getDocument()?'Continue ':'Open '
-        row.append(element('strong','',verb+item.title),element('span','',
+        const name=element('strong','',item.title)
+        if (item===getDocument()) name.append(' ',element('em','test-open-now','Open now'))
+        row.append(name,element('span','',
@@
-          ' · '+questions.length+' questions · '+marksText(totals(assessment).total)))
+          ' · '+questions.length+(questions.length===1?' question · ':' questions · ')+marksText(totals(assessment).total)))
```

**`styles.css`**

```diff
@@
--size: var(--text-sm); }
-.test-library-row
+-size: var(--text-sm); }
+.test-open-now { margin-inline-start: 4px; padding: 2px 8px; border-radius: var(--radius-pill); background: var(--accent-soft); font-size: var(--text-xs); font-style: normal; font-weight: var(--weight-medium); }
+.test-library-row
```

### 1.6 The test

**`tests/repairs.browser.js`** (new file)

```js
// Things that were wrong on screen in December 2026: empty lists, a small page in Review, a covered close button,
// "1 questions", and an error message meant for programmers.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
  return page
}
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const stored=page=>saved(page).then(()=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return library.documents.find(item=>item.id===library.active).assessment
}))
const review=async page=>{
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
}
const view=page=>page.evaluate(()=>({
  zoom:parseInt(document.querySelector('#zoomValue').textContent),
  whole:document.querySelector('#fitPage').getAttribute('aria-pressed')==='true',
}))
const openTitle=async page=>{
  await page.locator('#assessmentSettings').click()
  await page.locator('#setupPanel [name=titleLayout]').waitFor()
}

const checks=[
  async()=>{ // Every list in the title settings shows a choice, and changing one thing there changes nothing else
    const page=await start()
    await openTitle(page)
    await page.getByLabel('Date',{exact:true}).check()
    const before=await stored(page)
    assert.deepEqual(await page.locator('#setupPanel select').evaluateAll(lists=>lists.filter(list=>list.selectedIndex<0).map(list=>list.name)),[])
    const row=page.locator('[name=studentDateSameRow]')
    await row.uncheck()
    await row.check()
    const after=await stored(page)
    assert.deepEqual(after.titleDesign,before.titleDesign)
    assert.deepEqual(after.preface,before.preface)
    await page.context().close()
  },
  async()=>{ // A test that saved the empty choice prints its date where dates belong
    const page=await start()
    await openTitle(page)
    await page.getByLabel('Date',{exact:true}).check()
    const good=(await stored(page)).preface
    await page.evaluate(()=>{
      const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
      for (const item of library.documents[0].assessment.titleDesign.items) if (['student','date'].includes(item.key)) item.alignment=''
      localStorage.setItem('qedraft.library.v1',JSON.stringify(library))
    })
    await page.reload()
    await openTitle(page)
    await page.locator('[name=studentDateSameRow]').uncheck()
    await page.locator('[name=studentDateSameRow]').check()
    assert.deepEqual((await stored(page)).preface,good)
    await page.context().close()
  },
  async()=>{ // Review uses its room, whatever size the page had beside the writing
    const page=await start()
    await review(page)
    const alone=await view(page)
    assert.equal(alone.whole,true)
    await page.locator('#backToWriting').click()
    await page.locator('#previewToggle').click()
    const beside=await view(page)
    await review(page)
    assert.deepEqual(await view(page),alone)
    await page.locator('#backToWriting').click()
    assert.deepEqual(await view(page),beside)
    // A size the teacher chose stays.
    await page.locator('#zoomPlus').click()
    const chosen=await view(page)
    await review(page)
    assert.deepEqual(await view(page),chosen)
    await page.context().close()
  },
  async()=>{ // Nothing lies over the button that closes Review
    const page=await start()
    await review(page)
    for (const width of [901,1024,1200,1440]) {
      await page.setViewportSize({width,height:768})
      const covered=await page.evaluate(()=>{
        const close=document.querySelector('#closePreview').getBoundingClientRect()
        return [...document.querySelectorAll('#pdfPreview button,#pdfPreview input,#pdfPreview select')].filter(node=>node.id!=='closePreview' && node.checkVisibility()).filter(node=>{
          const box=node.getBoundingClientRect()
          return box.right>close.left+1 && box.left<close.right-1 && box.bottom>close.top+1 && box.top<close.bottom-1
        }).map(node=>node.id)
      })
      assert.deepEqual(covered,[],`${width}`)
    }
    await page.context().close()
  },
  async()=>{ // My tests counts in plain English and says which test is open
    const page=await start()
    await saved(page)
    await page.evaluate(()=>document.querySelector('[data-action=duplicate]').click())
    if (await page.locator('#modalBackdrop').isVisible()) await page.locator('#modalApply').click()
    await page.evaluate(()=>document.querySelector('[data-action=open]').click())
    const rows=page.locator('.test-library-row')
    assert.equal(await rows.count(),2)
    assert.match(await rows.first().innerText(),/· 1 question · 0 marks/)
    assert.equal(await page.locator('.test-open-now').count(),1)
    assert.doesNotMatch(await rows.first().innerText(),/Continue/)
    await page.context().close()
  },
  async()=>{ // A mistake in the code is told in words for teachers
    const page=await start()
    await page.locator('#fileInput').setInputFiles({name:'dot.png',mimeType:'image/png',
      buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64')})
    const notice=page.locator('#appError')
    await notice.getByRole('button',{name:'Dismiss'}).waitFor()
    assert.match(await notice.innerText(),/could not be opened\. Try again\./)
    await page.context().close()
  },
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:3},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('Title lists, the size of the page in Review, its close button, counts and error messages passed.')
} finally {
  await browser.close()
}
```

### 1.7 A check that waits until the page has arrived

On a busy computer `math-exits` fails in about one run of three, also without this plan. The printed page slides over the buttons on its way in, and the check presses one of them too early. The app is right, so only the check changes.

**`tests/math-exits.browser.js`**

```diff
@@
-      await page.locator('#previewToggle').click()
+      await page.locator('#previewToggle').click()
+      // The page slides over the buttons on its way in.
+      await page.waitForFunction(()=>!document.querySelector('[data-moving]'))
```

### Do not touch

- `titleNode` still reads an empty alignment. Old files can hold one, and they must keep opening.
- `plainMessage` compares `error.constructor` with `Error`, not `instanceof`. Every built-in error is an instance of `Error`.

### Check

The gate in section 2, then by hand: a new test, **Test details**, **Test title**. Both lists show a choice.

Tested files after this phase:

```text
cf42c3bf3b3b16826935557ea8615aa3841eb8da  app.js
94a6f0dd8086ef7e9a52b43185008e1fbbd0d277  dialogs.js
4a402f37d45f82d6444be17e3c61a95a8a4192a9  dom.js
f941bccb595f552afd5858d48503cfe1ef013ce5  library.js
5293878748ed8df2a8124ad3848037ec2956c52e  review-panel.js
56db9aed8b3ca29001ac259f2b6d1204f859c61b  running-panel.js
5a29d63d77ad94220416cc2f000bd2874bc2405d  styles.css
87218910947133950d23f834a2a426e83b0812cb  tests/math-exits.browser.js
7867d23a23a61b82ade264ba3e0fdec9eeea61da  tests/repairs.browser.js
```

## Phase 2: Larger type and buttons, and a text size setting

**Goal.** Nothing in the interface is smaller than 14 px. Most buttons and fields are 36 px high instead of 32, and the small ones 32 instead of 26 to 30. **Settings** starts with **Text size**: Standard, Large, Largest. The printed page does not change by a pixel.

New: `tests/text-size.browser.js`. Changed: `app.js`, `components.css`, `index.html`, `styles.css`, `theme.css`, `workspace-layout.js`, `workspace-layout.test.js`.

**How it works.** Type sizes, control heights and the widths at which a panel changes its layout are all in `rem` now. One `rem` is 16 px, 18 px with Large (`font-size:112.5%` on the root) and 20 px with Largest (125%). So the whole interface grows together, and a panel that becomes too narrow for its larger words changes its layout exactly as it does on a smaller window. A larger font size chosen in the browser works the same way.

The paper keeps its size because `body` has `font-size:16px` and `document.css` has sizes of its own. Never remove that line.

### 2.1 The sizes

**`theme.css`**

```diff
@@
-     Strong is for titles, medium for things to press, regular for everything else. */
+     Strong is for titles, medium for things to press, regular for everything else.
+     Nothing is smaller than 14 pixels, because many teachers read this at arm's length.
+     All of it is in rem, and so are the controls and the widths at which a panel changes its layout. That way Text size
+     in Settings, or a larger size chosen in the browser, makes everything larger together. */
@@
-  --text-xs: 12px;
-  --text-sm: 13px;
-  --text-base: 14px;
-  --text-md: 15px;
-  --text-lg: 16px;
-  --text-xl: 18px;
-  --text-2xl: 22px;
+  --text-xs: .875rem;
+  --text-sm: .9375rem;
+  --text-base: 1rem;
+  --text-md: 1.0625rem;
+  --text-lg: 1.125rem;
+  --text-xl: 1.25rem;
+  --text-2xl: 1.5rem;
@@
-  --control-h: 32px;
-  --control-sm: 28px;
+  --control-h: 2.25rem;
+  --control-sm: 2rem;
@@
-  :root { --control-h: 44px; --control-sm: 44px; }
-}
-
-/* The page and app always set data-theme, following the system unless a theme was chosen. */
+  :root { --control-h: 2.75rem; --control-sm: 2.75rem; }
+}
+
+/* Text size in Settings. */
+:root[data-text-size="large"] { font-size: 112.5%; }
+:root[data-text-size="largest"] { font-size: 125%; }
+
+/* The page and app always set data-theme, following the system unless a theme was chosen. */
```

**`components.css`**

```diff
@@
-body {
-  margin: 0;
-  background: var(--bg-canvas);
+body {
+  margin: 0;
+  /* What is drawn without a size of its own, on paper too, does not follow Text size. */
+  font-size: 16px;
+  background: var(--bg-canvas);
@@
-  flex: none;
-  width: 16px;
-  height: 16px;
-  margin: 0;
+  flex: none;
+  width: 1.25rem;
+  height: 1.25rem;
+  margin: 0;
@@
-  content: "";
-  width: 13px;
-  height: 13px;
-  background: var(--on-accent);
+  content: "";
+  width: 1rem;
+  height: 1rem;
+  background: var(--on-accent);
@@
-input[type="radio"]::before { width: 6px; height: 6px; border-radius: 50%; mask: none; -webkit-mask: none; }
+input[type="radio"]::before { width: .5rem; height: .5rem; border-radius: 50%; mask: none; -webkit-mask: none; }
@@
-  min-width: 232px;
+  min-width: 17rem;
@@
-.numbering-menu { position: fixed; z-index: 60; min-width: 220px; }
+.numbering-menu { position: fixed; z-index: 60; min-width: 16rem; }
@@
-  min-height: 32px;
+  min-height: var(--control-h);
@@
-  -webkit-mask: var(--icon-check) center / contain no-repeat;
-}
-#themeToggle::after { content: "Off"; color: var(--text-secondary); font-size: var(--text-xs); font-weight: var(--weight-medium); }
+  -webkit-mask: var(--icon-check) center / contain no-repeat;
+}
+.text-size { display: grid; gap: 6px; padding: 8px 10px; font-size: var(--text-sm); font-weight: var(--weight-medium); }
+.text-size .segmented button { flex: 1; justify-content: center; width: auto; min-height: var(--control-sm); padding: 0 10px; border-radius: var(--radius-pill); }
+#themeToggle::after { content: "Off"; color: var(--text-secondary); font-size: var(--text-xs); font-weight: var(--weight-medium); }
@@
-  max-width: min(88vw, 500px);
+  max-width: min(88vw, 34rem);
@@
-.notice-action { flex: none; min-height: 32px; padding: 0 12px; background: rgba(255, 255, 255, .12); color: #ffd9cd; font-weight: var(--weight-strong); }
+.notice-action { flex: none; min-height: var(--control-h); padding: 0 12px; background: rgba(255, 255, 255, .12); color: #ffd9cd; font-weight: var(--weight-strong); }
@@
-  width: min(660px, calc(100% - 28px));
-  max-height: min(88dvh, 820px);
+  width: min(44rem, calc(100% - 28px));
+  max-height: min(90dvh, 56rem);
@@
-#modalForm { display: flex; flex-direction: column; min-height: 0; max-height: min(88dvh, 820px); }
+#modalForm { display: flex; flex-direction: column; min-height: 0; max-height: min(90dvh, 56rem); }
@@
-.modal footer button { min-height: max(36px, var(--control-h)); padding: 0 18px; font-size: var(--text-sm); }
+.modal footer button { min-height: max(2.5rem, var(--control-h)); padding: 0 18px; font-size: var(--text-sm); }
@@
-; min-height: max(36px, var(--control-
+; min-height: max(2.5rem, var(--control-
```

### 2.2 The layout follows the size of the type

Three kinds of change: fixed heights become `rem` or the control variables, the `@container` thresholds become `rem` and are about 14% wider because the words are, and the narrowest question header drops its locate button, which is also in the ··· menu.

**`styles.css`**

```diff
@@
-  min-height: 52px;
+  min-height: 3.5rem;
@@
-  max-width: 460px;
+  max-width: 28rem;
@@
-  min-height: 28px;
+  min-height: var(--control-sm);
@@
-  min-height: 34px;
+  min-height: var(--control-h);
@@
-.top-actions svg { width: 16px; height: 16px; }
+.top-actions svg { width: 1.125rem; height: 1.125rem; }
@@
-.top-actions > .print-button { min-height: 36px; margin-inline: 8px; padding-inline: 17px; border-radius: var(--radius-pill); font-weight: var(--weight-medium); }
+.top-actions > .print-button { min-height: 2.5rem; margin-inline: 8px; padding-inline: 17px; border-radius: var(--radius-pill); font-weight: var(--weight-medium); }
@@
-.workspace-switcher button { min-height: 34px; }
+.workspace-switcher button { min-height: var(--control-h); }
@@
-  min-height: 26px;
+  min-height: 1.875rem;
@@
-check { min-height: 20px; padding: 0 8px
+check { min-height: 1.5rem; padding: 0 8px
@@
-2); min-height: 48px; padding: 8px var
+2); min-height: 3.375rem; padding: 8px var
@@
-none; place-items: center; min-width: 30px; min-height: 30px; padding: 0; color: var(--text-secondary); }
+none; place-items: center; min-width: var(--control-sm); min-height: var(--control-sm); padding: 0; color: var(--text-secondary); }
@@
-.panel-toggle svg { width: 16px; height: 16px; }
+.panel-toggle svg { width: 1.125rem; height: 1.125rem; }
@@
-.assessment-workspace { --toggle-size: 30px; --toggle-inset: 10px; --toggle-open: 88px; --heading-middle: 24px; }
+.assessment-workspace { --toggle-size: var(--control-sm); --toggle-icon: 1.125rem; --toggle-inset: 10px; --toggle-open: 6.25rem; --heading-middle: 1.6875rem; }
@@
-  padding-right: calc((var(--toggle-size) - 16px) / 2 - 1px);
+  padding-right: calc((var(--toggle-size) - var(--toggle-icon)) / 2 - 1px);
@@
-.preview-toggle-label { position: absolute; right: calc((var(--toggle-size) + 16px) / 2 + 6px); }
+.preview-toggle-label { position: absolute; right: calc((var(--toggle-size) + var(--toggle-icon)) / 2 + 6px); }
@@
-  .assessment-workspace { --toggle-size: 44px; --toggle-open: 102px; --heading-middle: 29px; }
+  .assessment-workspace { --toggle-size: 2.75rem; --toggle-open: 7rem; --heading-middle: 1.875rem; }
@@
-.sidebar-switch-track > button { min-height: 30px; padding: 0 8px; overflow: hidden; }
-.sidebar-switch-track > button svg { width: 15px; height: 15px; }
-@container outline (max-width: 284px) {
-  .sidebar-switch-track > button svg { display: none; }
-}
-
-.sidebar-pane { flex: 1; min-height: 0; overflow: auto; }
+.sidebar-switch-track > button { min-height: var(--control-sm); padding: 0 8px; overflow: hidden; }
+.sidebar-switch-track > button svg { width: 1.0625rem; height: 1.0625rem; }
+@container outline (max-width: 20.25rem) {
+  .sidebar-switch-track > button svg { display: none; }
+}
+@container outline (max-width: 15rem) {
+  /* A name that does not fit ends in dots, and does not lose both its ends. */
+  .sidebar-switch-track > button { display: block; padding: 0 4px; font-size: var(--text-xs); text-overflow: ellipsis; }
+}
+
+.sidebar-pane { flex: 1; min-height: 0; overflow: auto; }
@@
-.outline-create .menu-pop { right: -5px; left: auto; min-width: 176px; }
+.outline-create .menu-pop { right: -5px; left: auto; min-width: 12.5rem; }
@@
-.outline-items { --arrow: 24px; --number: 26px; --step: 19px; flex: 1; min-height: 0; overflow: hidden auto; padding: 0 8px 12px; }
-.outline-section { display: flex; align-items: center; min-height: 32px; margin-top: 4px; padding: 0 8px 0 0; border-radius: var(--radius-md); }
+.outline-items { --arrow: 1.5rem; --number: 1.875rem; --step: 1.3125rem; flex: 1; min-height: 0; overflow: hidden auto; padding: 0 8px 12px; }
+.outline-section { display: flex; align-items: center; min-height: var(--control-h); margin-top: 4px; padding: 0 8px 0 0; border-radius: var(--radius-md); }
@@
-arrow); min-height: 26px; padding: 0; border
+arrow); min-height: 1.875rem; padding: 0; border
@@
-: 0; min-height: 26px; padding: 0 5px
+: 0; min-height: 1.875rem; padding: 0 5px
@@
-center; min-height: 32px; margin-top: 1px
+center; min-height: var(--control-h); margin-top: 1px
@@
-.outline-row:not([data-level="1"]) { min-height: 28px; }
+.outline-row:not([data-level="1"]) { min-height: var(--control-sm); }
@@
-arrow); min-height: 24px; padding: 0; border
+arrow); min-height: 1.75rem; padding: 0; border
@@
-.outline-row .outline-select { flex: 1; min-width: 0; min-height: 28px; padding: 3px 0; font-size: var(--text-sm); line-height: 1.35; text-align: left; }
+.outline-row .outline-select { flex: 1; min-width: 0; min-height: var(--control-sm); padding: 3px 0; font-size: var(--text-sm); line-height: 1.35; text-align: left; }
@@
-.outline-row[data-level="1"] .outline-select { min-height: 32px; font-weight: var(--weight-medium); }
+.outline-row[data-level="1"] .outline-select { min-height: var(--control-h); font-weight: var(--weight-medium); }
@@
-none; min-width: 22px; color: var(--text
+none; min-width: 1.5rem; color: var(--text
@@
-: center; width: 26px; min-height: 26px; padding: 0; border
+: center; width: 1.875rem; min-height: 1.875rem; padding: 0; border
@@
-.outline-bottom { flex: none; display: flex; align-items: center; min-height: 52px; padding: 8px 12px; border-top: 1px solid var(--border-subtle); }
-.outline-bottom button { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 34px; font-size: var(--text-sm); }
-.outline-bottom svg { width: 16px; height: 16px; color: var(--text-secondary); }
+.outline-bottom { flex: none; display: flex; align-items: center; min-height: 3.5rem; padding: 8px 12px; border-top: 1px solid var(--border-subtle); }
+.outline-bottom button { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: var(--control-h); font-size: var(--text-sm); }
+.outline-bottom svg { width: 1.125rem; height: 1.125rem; color: var(--text-secondary); }
@@
-100%; min-height: 34px; padding: 0 12px
+100%; min-height: 2.375rem; padding: 0 12px
@@
-.setup-nav-group button svg { width: 16px; height: 16px; color: var(--text-secondary); }
+.setup-nav-group button svg { width: 1.125rem; height: 1.125rem; color: var(--text-secondary); }
@@
-questionMarks { width: 70px; height: var(--
+questionMarks { width: 5rem; height: var(--
@@
-  #propertyTotal button, #numberProblem button, .mark-problem button { min-height: 26px; margin-left: 4px; padding: 0 9px; font-size: var(--text-xs); }
+  #propertyTotal button, #numberProblem button, .mark-problem button { min-height: 1.875rem; margin-left: 4px; padding: 0 9px; font-size: var(--text-xs); }
@@
-.question-header-actions button svg { width: 16px; height: 16px; }
+.question-header-actions button svg { width: 1.125rem; height: 1.125rem; }
@@
-questionPosition { min-width: 42px; color: var(--text
+questionPosition { min-width: 3.125rem; color: var(--text
@@
-@container question-panel (min-width: 1000px) {
+@container question-panel (min-width: 71.25rem) {
@@
-@container question-panel (min-width: 860px) {
+@container question-panel (min-width: 61.25rem) {
@@
-}
-@container question-panel (max-width: 520px) {
-  /* The name and what its marks add up to, beside the marks. Then the title beside the actions. */
+}
+@container question-panel (max-width: 37rem) {
+  /* The name and what its marks add up to, beside the marks. Then the title beside the actions. */
@@
-  #questionPanel .mark-problem { grid-column: 1 / -1; grid-row: auto; }
-}
-@container question-panel (max-width: 340px) {
-  .question-header-actions { gap: 0; }
-  #startTitle { min-width: 0; max-width: 60px; margin: 0; padding-inline: 4px; }
-  #questionPosition { min-width: 38px; }
+  #questionPanel .mark-problem { grid-column: 1 / -1; grid-row: auto; }
+}
+@container question-panel (max-width: 24.25rem) {
+  .question-header-actions { gap: 0; }
+  /* The menu beside it has the same command. */
+  #locateQuestion { display: none; }
+  #startTitle { min-width: 0; max-width: 5rem; margin: 0; padding-inline: 4px; }
+  #questionPosition { min-width: 2.75rem; }
@@
-  @container question-panel (min-width: 380px) {
+  @container question-panel (min-width: 27rem) {
@@
-  min-width: 32px;
+  min-width: var(--control-h);
@@
-#editorCommands svg { width: 16px; height: 16px; }
+#editorCommands svg { width: 1.125rem; height: 1.125rem; }
@@
-math); font-size: 15px; font-weight: var
+math); font-size: 1.0625rem; font-weight: var
@@
-#moreMath::before { content: "Σ" / ""; font-size: 16px; }
+#moreMath::before { content: "Σ" / ""; font-size: 1.125rem; }
@@
-#editorCommands .quick-math button { padding-inline: 5px; font-family: var(--font-math); font-size: 16px; }
+#editorCommands .quick-math button { padding-inline: 5px; font-family: var(--font-math); font-size: 1.125rem; }
@@
-@container question-panel (min-width: 760px) {
+@container question-panel (min-width: 54.25rem) {
@@
-@container question-panel (max-width: 859.98px) {
+@container question-panel (max-width: 61.249rem) {
@@
-@container question-panel (min-width: 545px) and (max-width: 699.98px) {
+@container question-panel (min-width: 38.75rem) and (max-width: 49.749rem) {
@@
-center; min-width: 30px; padding: 0; border
+center; min-width: 2.125rem; padding: 0; border
@@
-.font-select { width: 118px; }
-.size-select { width: 56px; }
-.format-more .menu-pop { right: 0; left: auto; min-width: 250px; }
+.font-select { width: 8.25rem; }
+.size-select { width: 4.125rem; }
+.format-more .menu-pop { right: 0; left: auto; min-width: 18rem; }
@@
-@container question-panel (max-width: 719.98px) {
-  .font-select { width: 100px; }
+@container question-panel (max-width: 51.249rem) {
+  .font-select { width: 7rem; }
@@
-@container question-panel (max-width: 645.98px) {
+@container question-panel (max-width: 45.999rem) {
@@
-@container question-panel (max-width: 617.98px) {
+@container question-panel (max-width: 41.499rem) {
@@
-  @container question-panel (max-width: 899.98px) {
+  @container question-panel (max-width: 64.249rem) {
@@
-@container question-panel (max-width: 544.98px) {
+@container question-panel (max-width: 38.749rem) {
@@
-  #questionInsertMenu { right: -52px; left: auto; }
-}
-@container question-panel (max-width: 340px) {
-  .editor-command-bar { padding-inline: 6px; }
+  #questionInsertMenu { right: -52px; left: auto; }
+}
+@container question-panel (max-width: 24.25rem) {
+  .editor-command-bar { padding-inline: 6px; }
@@
-  width: min(560px, 100% - var(--column-start) - var(--column-end) + 18px);
-  max-height: min(380px, 50vh);
+  width: min(38rem, 100% - var(--column-start) - var(--column-end) + 18px);
+  max-height: min(27rem, 54vh);
@@
-.math-search { width: 100%; min-height: 34px; margin-block-end: 8px; padding: 0 11px; font-size: var(--text-sm); }
+.math-search { width: 100%; min-height: var(--control-h); margin-block-end: 8px; padding: 0 11px; font-size: var(--text-sm); }
@@
-.math-categories { flex: 0 0 min(39%, 168px); padding-right: 8px; border-right: 1px solid var(--border-subtle); }
+.math-categories { flex: 0 0 min(39%, 12rem); padding-right: 8px; border-right: 1px solid var(--border-subtle); }
@@
-100%; min-height: 32px; padding: 5px 10px
+100%; min-height: var(--control-h); padding: 5px 10px
@@
-center; min-width: 38px; min-height: 38px; padding: 5px 9px
+center; min-width: 2.625rem; min-height: 2.625rem; padding: 5px 9px
@@
-.equation-menu { width: min(210px, 100%); }
+.equation-menu { width: min(15rem, 100%); }
@@
-.selection-tools input { max-width: 72px; }
+.selection-tools input { max-width: 5.5rem; }
@@
-  min-height: 24px;
+  min-height: 1.75rem;
@@
-width: 0; height: 22px; margin: 0 0 0 -
+width: 0; height: 1.625rem; margin: 0 0 0 -
@@
-start; min-height: 24px; margin-left: -
+start; min-height: 1.75rem; margin-left: -
@@
-); }
-@container question-panel (max-width: 520px) {
-  .question-
+); }
+@container question-panel (max-width: 37rem) {
+  .question-
@@
-button { min-height: 34px; padding: 0 13px
+button { min-height: var(--control-h); padding: 0 13px
@@
-#propertyFields .quick-properties select { min-width: 140px; max-width: 100%; }
-#propertyFields input[type="number"] { width: 84px; }
+#propertyFields .quick-properties select { min-width: 10.5rem; max-width: 100%; }
+#propertyFields input[type="number"] { width: 6rem; }
@@
-.page-choices .field-hint { flex-basis: 100%; }
-@container question-panel (max-width: 520px) {
-  .question-footer:has(.question-structure:not([hidden])) { grid-template-columns: minmax(0, 1fr); }
+.page-choices .field-hint { flex-basis: 100%; }
+@container question-panel (max-width: 37rem) {
+  .question-footer:has(.question-structure:not([hidden])) { grid-template-columns: minmax(0, 1fr); }
@@
-10px; min-height: 52px; padding: 8px var
+10px; min-height: 3.5rem; padding: 8px var
@@
-7px; min-height: 34px; padding: 0 14px
+7px; min-height: 2.5rem; padding: 0 14px
@@
-.writing-actions svg { width: 16px; height: 16px; }
+.writing-actions svg { width: 1.125rem; height: 1.125rem; }
@@
-#setupPanel > .panel-heading { min-height: 56px; padding: 5px max(var(--column-end), var(--heading-end)) 13px var(--column-start); }
+#setupPanel > .panel-heading { min-height: 3.75rem; padding: 5px max(var(--column-end), var(--heading-end)) 13px var(--column-start); }
@@
-center; min-width: 32px; min-height: 32px; padding: 0; color
+center; min-width: var(--control-h); min-height: var(--control-h); padding: 0; color
@@
-9px; min-height: 28px; white-space: nowrap
+9px; min-height: var(--control-sm); white-space: nowrap
@@
-button { width: 32px; min-height: calc
+button { width: var(--control-h); min-height: calc
@@
-none; min-height: 30px; padding: 0 12px
+none; min-height: var(--control-sm); padding: 0 12px
@@
-offset input { width: 78px; height: 30px; min-height: 30px; padding: 2px 8px
+offset input { width: 5.5rem; height: var(--control-sm); min-height: var(--control-sm); padding: 2px 8px
@@
-.setup-form .running-card-options select { width: auto; height: 30px; min-height: 30px; padding: 2px 9px; font-size: var(--text-xs); }
+.setup-form .running-card-options select { width: auto; height: var(--control-sm); min-height: var(--control-sm); padding: 2px 9px; font-size: var(--text-xs); }
@@
-9px; min-height: 74px; padding: 10px 8px
+9px; min-height: 5.25rem; padding: 10px 8px
@@
-.layout-reset { grid-column: 1 / -1; justify-self: start; min-height: 34px; font-size: var(--text-sm); }
+.layout-reset { grid-column: 1 / -1; justify-self: start; min-height: var(--control-h); font-size: var(--text-sm); }
@@
-.layout-order button { min-width: 30px; min-height: 28px; padding: 0 6px; }
+.layout-order button { min-width: var(--control-sm); min-height: var(--control-sm); padding: 0 6px; }
@@
-#modalBody .layout-live-cell select { width: auto; min-width: 60px; min-height: 30px; padding: 2px 8px; font-size: var(--text-xs); }
+#modalBody .layout-live-cell select { width: auto; min-width: 4.25rem; min-height: var(--control-sm); padding: 2px 8px; font-size: var(--text-xs); }
@@
-.preview-heading { min-height: 44px; padding: 6px 10px 2px var(--pane-inset); }
+.preview-heading { min-height: 3.125rem; padding: 6px 10px 2px var(--pane-inset); }
@@
-grid; place-items: center; min-width: 30px; min-height: 30px; padding: 0; color: var(--text-secondary); }
+grid; place-items: center; min-width: var(--control-sm); min-height: var(--control-sm); padding: 0; color: var(--text-secondary); }
@@
-.preview-heading button svg { width: 16px; height: 16px; }
+.preview-heading button svg { width: 1.125rem; height: 1.125rem; }
@@
-6px; min-width: 28px; min-height: 28px; padding: 0 5px
+6px; min-width: var(--control-sm); min-height: var(--control-sm); padding: 0 5px
@@
-.preview-controls button svg { width: 15px; height: 15px; }
+.preview-controls button svg { width: 1.0625rem; height: 1.0625rem; }
@@
-select { height: 28px; margin-inline:
+select { height: var(--control-sm); margin-inline:
@@
-#zoomValue { min-width: 42px; color: var(--text-primary); }
+#zoomValue { min-width: 3rem; color: var(--text-primary); }
@@
-.preview-view .segmented button { min-height: 24px; border-radius: var(--radius-sm); }
+.preview-view .segmented button { min-height: 1.75rem; border-radius: var(--radius-sm); }
@@
-@container preview-panel (max-width: 719.98px) {
+@container preview-panel (max-width: 51.249rem) {
@@
-@container preview-panel (max-width: 519.98px) {
+@container preview-panel (max-width: 36.999rem) {
@@
-@container preview-panel (max-width: 419.98px) {
+@container preview-panel (max-width: 29.999rem) {
@@
-  #zoomPlus { order: 2; }
-}
-@container preview-panel (max-width: 359.98px) {
+  #zoomPlus { order: 2; }
+}
+/* Scrolling and the list go to another page as well, and Review shows the clean pages. */
+@container preview-panel (max-width: 24.25rem) {
+  .preview-controls :is(#previousPage, #nextPage) { display: none; }
+}
+@container preview-panel (max-width: 20.25rem) {
+  #cleanPreview { display: none; }
+}
+@container preview-panel (max-width: 25.749rem) {
+  .preview-context { display: none; }
@@
-  #zoomValue { min-width: 38px; padding-inline: 2px; }
+  #zoomValue { min-width: 2.75rem; padding-inline: 2px; }
@@
-.preview-review > summary { display: flex; align-items: center; min-height: 32px; color: var(--text-secondary); font-size: var(--text-xs); }
+.preview-review > summary { display: flex; align-items: center; min-height: var(--control-h); color: var(--text-secondary); font-size: var(--text-xs); }
@@
-.preview-review > button svg { width: 15px; height: 15px; }
+.preview-review > button svg { width: 1.0625rem; height: 1.0625rem; }
@@
-trigger { min-height: max(36px, var(--control-h)); padding: 0 14px
+trigger { min-height: 2.5rem; padding: 0 14px
@@
-  .preview-panel.reviewing { display: grid; grid-template: 52px auto minmax(0, 1fr) / 300px minmax(0, 1fr) auto; align-items: center; }
+  .preview-panel.reviewing { display: grid; grid-template: 3.5rem auto minmax(0, 1fr) / min(19.5rem, 34vw) minmax(0, 1fr) auto; align-items: center; }
@@
-/* Just wide enough for the checks beside the page: the slider gives its room to the buttons, so none reaches the ×. */
-@media (min-width: 901px) and (max-width: 1040px) {
-  .preview-panel.reviewing #zoomSlider { display: none; }
+/* The slider gives its room to the buttons first, and then the arrows do, so that nothing reaches the ×. */
+.preview-panel.reviewing > .preview-controls { container: review-controls / inline-size; }
+@container review-controls (max-width: 43.5rem) {
+  #zoomSlider { display: none; }
+}
+@container review-controls (max-width: 36.75rem) {
+  .page-picker > span, #previousPage, #nextPage { display: none; }
@@
-marks input { width: 64px; min-height: 30px; padding: 4px 8px
+marks input { width: 4.75rem; min-height: var(--control-sm); padding: 4px 8px
@@
-start; min-height: 34px; padding: 0 14px
+start; min-height: var(--control-h); padding: 0 14px
@@
-.choice-row > button { min-height: 40px; padding: 0 14px; color: var(--text-secondary); font-size: var(--text-sm); font-weight: var(--weight-medium); }
+.choice-row > button { min-height: 2.5rem; padding: 0 14px; color: var(--text-secondary); font-size: var(--text-sm); font-weight: var(--weight-medium); }
@@
-.answer-print button, .answer-list > button { min-height: 36px; font-size: var(--text-sm); }
+.answer-print button, .answer-list > button { min-height: var(--control-h); font-size: var(--text-sm); }
@@
-.answer-row-heading button { min-height: 32px; font-size: var(--text-sm); }
+.answer-row-heading button { min-height: var(--control-h); font-size: var(--text-sm); }
@@
-button { min-height: 32px; margin-left: -
+button { min-height: var(--control-h); margin-left: -
@@
-.guide-content > button { justify-self: start; min-height: 36px; font-size: var(--text-sm); }
+.guide-content > button { justify-self: start; min-height: var(--control-h); font-size: var(--text-sm); }
```

### 2.3 The setting

`index.html` sets the size before the first drawing, next to the theme, so the page never jumps. The choice is saved with the other preferences in `qedraft.preferences.v1`. Panels get wider with the text through `scale`.

**`index.html`**

```diff
@@
-      const theme = (read('qedraft.preferences.v1') || read('qedraft.library.v1')?.preferences)?.theme
+      const { theme, textSize } = read('qedraft.preferences.v1') || read('qedraft.library.v1')?.preferences || {}
+      if (textSize === 'large' || textSize === 'largest') document.documentElement.dataset.textSize = textSize
@@
-<div class="menu-pop"><button type="button" id="themeToggle"
+<div class="menu-pop"><div class="text-size" role="group" aria-labelledby="textSizeLabel"><span id="textSizeLabel">Text size</span><div class="segmented"><button type="button" data-text-size="standard" aria-pressed="true">Standard</button><button type="button" data-text-size="large" aria-pressed="false">Large</button><button type="button" data-text-size="largest" aria-pressed="false">Largest</button></div></div><hr><button type="button" id="themeToggle"
```

**`app.js`**

```diff
@@
-  closeMenus()
-}
-matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{
+  closeMenus()
+}
+// Text size makes the words and buttons larger, never the printed page. index.html sets it before anything is drawn.
+const textSizeButtons=document.querySelectorAll('.text-size [data-text-size]')
+function applyTextSize() {
+  const root=document.documentElement
+  const size=['large','largest'].includes(preferences.textSize)?preferences.textSize:'standard'
+  if (size==='standard') delete root.dataset.textSize
+  else root.dataset.textSize=size
+  for (const button of textSizeButtons) button.setAttribute('aria-pressed',String(button.dataset.textSize===size))
+}
+for (const button of textSizeButtons) button.onclick=()=>{
+  rememberWorkspace({textSize:button.dataset.textSize})
+  applyTextSize()
+  applyPaneWidths()
+  if (previewRequested) requestAnimationFrame(fitAutomaticPreview)
+}
+matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{
@@
-    outlineWidth:preferences.outlineWidth,previewShare:preferredShare(width,outlineOpen),...changes})
+    outlineWidth:preferences.outlineWidth,previewShare:preferredShare(width,outlineOpen),
+    scale:parseFloat(getComputedStyle(document.documentElement).fontSize)/16,...changes})
@@
-switchDocument(active)
-applyTheme()
+switchDocument(active)
+applyTheme()
+applyTextSize()
```

**`workspace-layout.js`**

```diff
@@
-// The sidebar starts at a fifth of the window, so a large screen shows more of each question.
-const defaultOutline=width=>clamp(Math.round(width*.2),268,336)
+// The sidebar starts at a fifth of the window, so a large screen shows more of each question. Larger text needs more.
+const defaultOutline=(width,scale)=>Math.round(clamp(Math.round(width*.2),268,336)*scale)
@@
- * @param {{width:number,outlineOpen:boolean,previewOpen:boolean,outlineWidth?:number,previewShare?:number}} request
- * `outlineWidth` is in pixels and `previewShare` a percentage of the workspace, as saved in preferences.
+ * @param {{width:number,outlineOpen:boolean,previewOpen:boolean,outlineWidth?:number,previewShare?:number,scale?:number}} request
+ * `outlineWidth` is in pixels and `previewShare` a percentage of the workspace, as saved in preferences.
+ * `scale` is how much larger the text is than usual.
@@
-export function paneBounds({width,outlineOpen,previewOpen,outlineWidth,previewShare}) {
+export function paneBounds({width,outlineOpen,previewOpen,outlineWidth,previewShare,scale=1}) {
@@
-  const outlineMax=Math.max(outlineRange[0],Math.min(outlineRange[1],spare-(previewOpen?previewMinimum:0)))
-  const outline=outlineOpen?clamp(pick(outlineWidth,defaultOutline(width)),outlineRange[0],outlineMax):0
+  const outlineMax=Math.max(outlineRange[0],Math.min(outlineRange[1]*scale,spare-(previewOpen?previewMinimum:0)))
+  const outline=outlineOpen?clamp(pick(outlineWidth,defaultOutline(width,scale)),outlineRange[0],outlineMax):0
```

**`workspace-layout.test.js`**

```diff
@@
-  assert.equal(writing.editor,1366-273-30)
+  assert.equal(writing.editor,1366-273-30)
+  assert.equal(paneBounds({width:1366,outlineOpen:true,previewOpen:false,scale:1.25}).outline,341)
+  assert.equal(split(951,{scale:1.25}).editor,400)
```

### 2.4 The test

It opens every panel at every size and looks for words under 14 px, controls that leave their bar, and controls that lie on each other. It also compares the printed page before and after, element by element.

**`tests/text-size.browser.js`** (new file)

```js
// The interface is large enough to read, Text size makes all of it larger, and neither one touches the printed page.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const linked=fileURLToPath(new URL('../output/pdf/MCR3U Trigonometry Part 1 - linked labels.qedraft',import.meta.url))
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const choose=async(page,size)=>{
  await page.locator('#appSettings').click()
  await page.locator('.text-size').getByRole('button',{name:size,exact:true}).click()
  await page.keyboard.press('Escape')
}
const act=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
// Words of the interface below 14 pixels. What prints, and maths, has sizes of its own.
const small=page=>page.evaluate(()=>{
  const found=new Set()
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const {data,parentElement:host}=walker.currentNode
    if (!data.trim() || !host.checkVisibility() || host.closest('script,style,.document,#sheets,#printRoot,.pagination-measure,.question-document,.ML__latex,.outline-equation-unit,.running-zones,.running-mini-body,.graphic-preview,svg,.sr-only')) continue
    if (parseFloat(getComputedStyle(host).fontSize)<14) found.add(data.trim().slice(0,40)+' '+getComputedStyle(host).fontSize)
  }
  return [...found]
})
// Controls in a bar that leave it, or cover each other.
const crowded=page=>page.evaluate(()=>{
  const found=[]
  if (document.documentElement.scrollWidth>innerWidth+1) found.push('the page scrolls sideways')
  for (const bar of document.querySelectorAll('.topbar,.sidebar-switch,.outline-tools,.outline-bottom,#questionPanel > .panel-heading,.editor-command-bar,.writing-actions,.preview-heading,.preview-controls,.review-actions,.statusbar')) {
    if (!bar.checkVisibility({visibilityProperty:true})) continue
    const edge=bar.getBoundingClientRect()
    const shown=[...bar.querySelectorAll('button,input,select,h2')].filter(node=>node.checkVisibility({visibilityProperty:true}) && !node.closest('.menu-pop,.math-popover'))
    for (const node of shown) {
      const box=node.getBoundingClientRect(),name=node.id||node.textContent.trim()
      if (box.right>edge.right+1 || box.left<edge.left-1) found.push(`${name} leaves ${bar.className}`)
      for (const other of shown) {
        if (other===node || other.contains(node) || node.contains(other)) continue
        const next=other.getBoundingClientRect()
        if (box.left<next.right-1 && next.left<box.right-1 && box.top<next.bottom-1 && next.top<box.bottom-1) found.push(`${name} covers ${other.id||other.textContent.trim()}`)
      }
    }
  }
  return found
})

const checks=[
  async()=>{ // Nothing in the interface is smaller than 14 pixels
    const page=await start()
    const look=async place=>assert.deepEqual(await small(page),[],place)
    await look('first screen')
    await act(page,'sample')
    await page.locator('#previewToggle').click()
    await look('with the page open')
    for (const menu of ['#fileBtn','#exportBtn','#appSettings']) {
      await page.locator(menu).click()
      await look(menu)
      await page.keyboard.press('Escape')
    }
    for (const button of await page.locator('[data-assessment-editor]').evaluateAll(nodes=>nodes.map(node=>node.dataset.assessmentEditor))) {
      await page.evaluate(name=>document.querySelector(`[data-assessment-editor="${name}"]`).click(),button)
      await look(button)
    }
    await page.locator('#backToQuestion').click()
    for (const action of ['open','openTemplate','deleted','answerKey','choices','table','graph','working','find','line','rename']) {
      await act(page,action)
      await page.locator('#modalBackdrop[open]').waitFor()
      await look(action)
      await page.keyboard.press('Escape')
    }
    await page.locator('#subquestionLayout').click()
    await look('part layout')
    await page.keyboard.press('Escape')
    await page.locator('#helpButton').click()
    await look('help')
    await page.keyboard.press('Escape')
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    await look('review')
    await page.context().close()
  },
  async()=>{ // A choice works at once, stays after a reload, and is there before anything is drawn
    const page=await start()
    const size=()=>page.evaluate(()=>[getComputedStyle(document.documentElement).fontSize,getComputedStyle(document.querySelector('#addQuestion')).fontSize])
    assert.deepEqual(await size(),['16px','15px'])
    await choose(page,'Largest')
    assert.deepEqual(await size(),['20px','18.75px'])
    await page.context().addInitScript(()=>addEventListener('DOMContentLoaded',()=>{window.early=document.documentElement.dataset.textSize}))
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await page.evaluate(()=>window.early),'largest')
    assert.deepEqual(await size(),['20px','18.75px'])
    assert.equal(await page.locator('.text-size [aria-pressed=true]').textContent(),'Largest')
    await choose(page,'Standard')
    assert.deepEqual(await size(),['16px','15px'])
    await page.context().close()
  },
  async()=>{ // Paper is the same at every size, to the pixel
    const page=await start()
    await act(page,'import')
    await page.locator('#fileInput').setInputFiles(linked)
    await page.waitForFunction(()=>document.querySelectorAll('.outline-row').length===23)
    const paper=async()=>{
      await page.locator('#printBtn').click()
      await page.locator('#reviewPrint:enabled').waitFor()
      // Read at one zoom, because the space for the page does change with the text around it.
      await page.locator('#zoomSlider').evaluate(node=>{node.value='100';node.dispatchEvent(new Event('input'))})
      const read=await page.evaluate(()=>{
        const sheets=[...document.querySelectorAll('#sheets .sheet')]
        return sheets.map(sheet=>{
          const from=sheet.getBoundingClientRect()
          return [...sheet.querySelectorAll('p,h1,.mark,.ML__latex,img,svg,.running')].filter(node=>node.getClientRects().length).map(node=>{
            const box=node.getBoundingClientRect()
            return [node.textContent.slice(0,12),box.left-from.left,box.top-from.top,box.width,box.height].map(value=>typeof value==='number'?Math.round(value*10)/10:value).join(' ')
          })
        })
      })
      await page.locator('#backToWriting').click()
      return read
    }
    const usual=await paper()
    assert(usual.length===6 && usual.flat().length>60,`${usual.length} pages, ${usual.flat().length} pieces`)
    for (const size of ['Large','Largest']) {
      await choose(page,size)
      assert.deepEqual(await paper(),usual,size)
    }
    await page.context().close()
  },
  ...[[1366,768],[1200,768],[1024,768]].map(([width,height])=>async()=>{ // Everything still has its place in a laptop's window
    const page=await start({viewport:{width,height}})
    await act(page,'sample')
    for (const size of ['Standard','Large','Largest']) {
      await choose(page,size)
      assert.deepEqual(await crowded(page),[],`${width} ${size}`)
      await page.locator('#previewToggle').click()
      assert.deepEqual(await crowded(page),[],`${width} ${size} with the page open`)
      await page.locator('#printBtn').click()
      await page.locator('#reviewPrint:enabled').waitFor()
      assert.deepEqual(await crowded(page),[],`${width} ${size} in review`)
      await page.locator('#backToWriting').click()
      await page.locator('#previewToggle').click()
    }
    await page.context().close()
  }),
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:3},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('Type is 14 pixels or more everywhere, Text size works and is kept, paper stays the same, and nothing is crowded.')
} finally {
  await browser.close()
}
```

### Do not touch

- `document.css`, `document-layout.css` and anything inside `#printEditor` or `#printRoot`.
- Write new sizes in `rem` or with the variables of `theme.css`. A size in `px` stays behind when the text grows. Borders, radii and gaps may be in `px`.

### Check

The gate, then by hand: **Settings**, **Largest**, at 1366 px and at 390 px wide. Nothing overlaps, and the printed page is the same.

Tested files after this phase:

```text
35d873d3f137a804b8e77eb5e244c9b097ca17ba  app.js
e95781ff97a373ff62f74750ed61412b610326ce  components.css
ccf8beebaba703a13611a2ffedf4c6efbf5cccd7  index.html
780449c34e5c0f51abaceead2eab95a44ccc7b7f  styles.css
3ab75da08d62582f5690f83fa6d8bd7b318f3c6c  tests/text-size.browser.js
665e886e81107d897056eed72bd8deec1c8e90ee  theme.css
d80fb485f971e6a4790f65d412ff879d3d3fb878  workspace-layout.js
7803e56fe063fabcbdff8c46517f909613f732ae  workspace-layout.test.js
```

## Phase 3: Plain words everywhere

**Goal.** Every button, field, hint and message says what it does in words a teacher uses, and a thing has the same name everywhere. A panel is called what its button says.

New: `tests/plain-words.browser.js`. Changed: `answer-panel.js`, `app.js`, `authoring.js`, `graphics.js`, `index.html`, `library.js`, `mark-controls.js`, `marks.test.js`, `model.js`, `outline.js`, `print-checks.test.js`, `review-panel.js`, `review.js`, `running-panel.js`, `setup-panels.js`, `shortcuts.js`, `styles.css`, `tests/accessibility-forms.browser.js`, `tests/assessment.browser.js`, `tests/authoring-safety.browser.js`, `tests/authoring.browser.js`, `tests/context-controls.browser.js`, `tests/errors.browser.js`, `tests/first-session.browser.js`, `tests/flow.browser.js`, `tests/fonts.browser.js`, `tests/mark-display.browser.js`, `tests/math-editor.browser.js`, `tests/math-exits.browser.js`, `tests/organization.browser.js`, `tests/output-integrity.browser.js`, `tests/page-move.browser.js`, `tests/progress.browser.js`, `tests/redesign.browser.js`, `tests/remote-pictures.browser.js`, `tests/review-safety.browser.js`, `tests/running-overrides.browser.js`, `tests/running-panel.browser.js`, `tests/subquestions.browser.js`, `tests/teacher-answers.browser.js`, `tests/text-size.browser.js`, `tests/touch-targets.browser.js`, `tests/trig-headers.js`, `tests/trig-layout.js`, `tests/trig_fixture.browser.js`, `tests/two-tabs.browser.js`, `tests/usability.browser.js`, `tests/workspace-modes.browser.js`, `tests/workspace.browser.js`.

The most important changes:

| Before | After |
| --- | --- |
| Export, with "Download editable file (.qedraft)" first | **Save a copy**: PDF…, Word document, QEDraft file, Teacher answer key… Each says what it is good for |
| Find a test… / Open a backup… / Download a backup | Open a test… / Open a saved copy… / Save a copy to this computer |
| Test title, headed "Test title & student information" | **Title, name & date**, in the menu and above the panel |
| Paper & margins, headed "Page layout & formatting" | **Paper & margins**, twice |
| Typography / Question defaults / Reuse | Fonts & text size / Layout of parts / Use again |
| + More | + Add: Question with parts, Section… |
| Structures / Inline / Standalone | Fill-in formulas / In the sentence / On its own line |
| Expand / Restore | Wider writing area / Usual writing area |
| Selected text columns… / Toggle keep with next | Put selected text in columns… / Keep with the next paragraph |
| Start number (0 continues) | Start numbering at, empty means automatic |
| Column gap (px) | Space between columns (pt) |
| Fit width / Fit page / Clean view | Full width / Whole page / As printed |
| Marks and layout checks / Link to total / Continue anyway | Checks before printing / Correct the total… / Print anyway |
| Marks are unassigned. / Enter a prompt. | Has no marks yet. / Nothing is written yet. |
| No issues found. | This test is ready to print. |
| Application preferences / Reset workspace | Screen options… / Put the panels back |
| Remove this question and its parts from the test? | "Question 1, “Solve for x”, will be deleted with its 2 parts. You can undo this." |

Kept on purpose: "Question bank", "template", "Preview", "Printed page", "Dark mode" and "LaTeX". Teachers know the first five, and those who type LaTeX look for that word.

**Only words change.** What is saved keeps its old names, so every file still opens. For example `sides` shows "Centre" and saves `Center`. Three fields change their unit as well: the space between columns and rows, the thickness of a line and the space around a paragraph are shown in points like all other sizes, and are still saved in pixels, through `/ .75`.

### 3.1 The menus and the writing panel

**PDF…** is new in **Save a copy**. It opens Review & print, because that is where a PDF is made. Teachers looked for it in the menu that has Word.

**`index.html`**

```diff
@@
-data-action="open">Find a test…</button
+data-action="open">Open a test…</button
@@
-"import">Open a backup…</button><hr><button
+"import">Open a saved copy…</button><hr><button
@@
-saveTemplate">Save as template…</button
+saveTemplate">Save as a template…</button
@@
-action="sample">Open the sample test</button><hr
+action="sample">See an example test</button><hr
@@
-" id="exportBtn">Export</button><div class="menu-pop"><button data-action="export" aria-describedby="exportPrivate">Download editable file (.qedraft)</button><p id="exportPrivate" class="menu-note">Includes private teacher data</p><button data
+" id="exportBtn">Save a copy</button><div class="menu-pop"><button data-action="print" aria-describedby="exportPdfNote">PDF…</button><p id="exportPdfNote" class="menu-note">Opens Review &amp; print, where you save it</p><button data
@@
-exportWordLimits">Download as Word (.docx)</button><p id="
+exportWordLimits">Word document</button><p id="
@@
-class="menu-note">Editable Word document · page breaks may change</p><p id="exportWordLimits
+class="menu-note">You can change it in Word. Page breaks may move.</p><p id="exportWordLimits
@@
-limits" hidden></p><hr><button data-
+limits" hidden></p><button data-action="export" aria-describedby="exportPrivate">QEDraft file</button><p id="exportPrivate" class="menu-note">Opens again in QEDraft, on any computer. It has your private answers in it.</p><hr><button data-
@@
-amp; Help" title="Application preferences and help">Settings
+amp; Help" title="Text size, dark mode and help">Settings
@@
-preferencesButton">Application preferences</button><button
+preferencesButton">Screen options…</button><button
@@
-resetWorkspace">Reset workspace</button><button
+resetWorkspace">Put the panels back</button><button
@@
-      <button data-action="export">Download a backup</button><button id="retrySave">Try saving again</button>
-      <button id="downloadLibrary" hidden>Download saved library data</button>
+      <button data-action="export">Save a copy to this computer</button><button id="retrySave">Try saving again</button>
+      <button id="downloadLibrary" hidden>Save the unread tests to a file</button>
@@
-      <button data-action="export">Download a backup</button><button data-action="deleted">Recently deleted…</button>
+      <button data-action="export">Save a copy to this computer</button><button data-action="deleted">Recently deleted…</button>
@@
-nav-group"><span>Test details</span><button data-assessment-editor="title">Test title</button><button
+nav-group"><span>Words on the test</span><button data-assessment-editor="title">Title, name &amp; date</button><button
@@
-nav-group"><span>Printed test</span><button
+nav-group"><span>Look of the test</span><button
@@
-editor="typography">Typography</button><button
+editor="typography">Fonts &amp; text size</button><button
@@
-editor="defaults">Question defaults</button></div>
-          <div class="setup-nav-group"><span>Reuse</span><button data-assessment-editor="templates">Templates</button></div>
+editor="defaults">Layout of parts</button></div>
+          <div class="setup-nav-group"><span>Use again</span><button data-assessment-editor="templates">Templates</button></div>
@@
-"Add a question group or section" aria-label="More"><span class="more-label">More</span></button>
+"Add a question with parts, or a section" aria-label="Add"><span class="more-label">Add</span></button>
@@
-addQuestionGroup" title="Add a question with parts">Add question group</button><button id="addSection">Add section</button></div><
+addQuestionGroup">Question with parts</button><button id="addSection">Section…</button></div><
@@
-hidden aria-label="Expand editor" aria-pressed="false" title="Expand question editor"><span class="header-action-label">Expand</span></button>
+hidden aria-label="Wider writing area" aria-pressed="false" title="Wider writing area"><span class="header-action-label">Wider</span></button>
@@
-marks" title="Leave blank to use the total from parts. Hiding marks on paper still counts them." placeholder="Auto"></label><p id="
+marks" title="Leave this empty to add up the marks of the parts. Marks that are not printed still count."></label><p id="
@@
-              <button type="button" data-math-mode="structures" aria-pressed="false">Structures</button>
+              <button type="button" data-math-mode="structures" aria-pressed="false">Fill-in formulas</button>
@@
-            <button type="button" data-equation-placement="inline" aria-pressed="true">Inline</button>
-            <button type="button" data-equation-placement="block" aria-pressed="false">Standalone</button>
+            <button type="button" data-equation-placement="inline" aria-pressed="true">In the sentence</button>
+            <button type="button" data-equation-placement="block" aria-pressed="false">On its own line</button>
@@
-options…</button><button data-action="total">Test mark total</button><button data-action="pagebreak">Page break</button><button data-action="working">Custom working-space block…</button><button data-action="latex">LaTeX equation</button>
-            <p class="menu-label">At the cursor</p>
+options…</button>
+            <p class="menu-label">Room to write, at the cursor</p>
+            <button data-action="answerline">One answer line</button><button data-action="graphpaper">Graph paper</button><button data-action="working">Other room for working…</button>
+            <p class="menu-label">For the page</p>
@@
-button data-action="answerline">Answer lines</button><button data-action="graphpaper">Graph paper</button>
+button data-action="pagebreak">Start a new page here</button><button data-action="total">Total marks of the test</button><button data-action="latex">LaTeX equation</button>
@@
-outdent" title="Outdent">⇤</button><button
+outdent" title="Decrease indent">⇤</button><button
@@
-"indent" title="Indent">⇥</button></div
+"indent" title="Increase indent">⇥</button></div
@@
-data-action="font">Custom font size…</button><button data-action="heading">Paragraph style…</button><button data-action="keep">Toggle keep with next</button><button
+data-action="font">Other font or size…</button><button data-action="heading">Heading or normal text…</button><button data-action="keep">Keep with the next paragraph</button><button
@@
-          <div class="start-links"><button data-action="sample">Try an example</button><button data-action="import">Open a backup</button></div>
+          <div class="start-links"><button data-action="sample">See an example test</button><button data-action="import">Open a saved copy</button></div>
@@
-zoomValue" title="Reset zoom" aria-label="100%, reset zoom">100%</button><
+zoomValue" title="Show at actual size" aria-label="100%, show at actual size">100%</button><
@@
-fitPreview" title="Fit width"><span class="view-label">Fit width</span></button><button id="fitPage" title="Fit entire page"><span class="view-label">Fit page</span></button
+fitPreview" title="Show the full width of the page"><span class="view-label">Full width</span></button><button id="fitPage" title="Show the whole page"><span class="view-label">Whole page</span></button
@@
-false" title="Hide editing indicators and show the print layout"><span class="view-label">Clean view</span></button>
+false" title="Hide everything that does not print"><span class="view-label">As printed</span></button>
@@
-          <div class="menu-wrap review-more"><button class="menu-trigger" id="reviewMore">Save or download</button><div class="menu-pop">
+          <div class="menu-wrap review-more"><button class="menu-trigger" id="reviewMore">Save a copy</button><div class="menu-pop">
@@
-button id="reviewPdf">Save as PDF via Print</button><button data-action="export" aria-describedby="backupPrivate">Download a backup</button><p id="backupPrivate" class="menu-note">Includes private teacher data</p>
+button id="reviewPdf" aria-describedby="reviewPdfNote">PDF…</button><p id="reviewPdfNote" class="menu-note">Choose Save as PDF in the print window</p>
@@
-reviewWordLimits">Download for Word</button><p id="
+reviewWordLimits">Word document</button><p id="
@@
-class="menu-note">Editable Word document · page breaks may change</p><p id="reviewWordLimits
+class="menu-note">You can change it in Word. Page breaks may move.</p><p id="reviewWordLimits
@@
--limits" hidden></p>
-          </div
+-limits" hidden></p>
+            <button data-action="export" aria-describedby="backupPrivate">QEDraft file</button><p id="backupPrivate" class="menu-note">Opens again in QEDraft, on any computer. It has your private answers in it.</p>
+          </div
@@
-reviewSummaryHeading">Marks and layout checks</summary><div id
+reviewSummaryHeading">Checks before printing</summary><div id
@@
-editor="totals">Mark breakdown</button></details
+editor="totals">Mark totals</button></details
```

### 3.2 `app.js`

Labels, dialogs, messages, Help and the hints under the settings headings.

**`app.js`**

```diff
@@
-MoveHorizontal, Scan, Eye, ExternalLink, Plus, X, Type,
+MoveHorizontal, Scan, Eye, Download, Plus, X, Type,
@@
-    transient:transientDrafts.has(active) ? samples.has(active)?'Sample, not saved':'New test' : '',
+    transient:transientDrafts.has(active) ? samples.has(active)?'Example, not saved':'New test' : '',
@@
-  if (low) $('storageMessage').textContent='This browser’s storage is almost full. Download backups of tests you want to keep. '+freeRoom()
+  if (low) $('storageMessage').textContent='This browser’s storage is almost full. Save copies of the tests you want to keep. '+freeRoom()
@@
-      ? 'This browser’s storage is full, so your latest changes aren’t saved. Keep this tab open and download a backup. '+freeRoom()
+      ? 'This browser’s storage is full, so your latest changes aren’t saved. Keep this tab open and save a copy to this computer. '+freeRoom()
@@
-  catch {showSaveProblem('The saved tests could not be read after a change in another tab. Download a backup to keep this test.')}
+  catch {showSaveProblem('The saved tests could not be read after a change in another tab. Save a copy to this computer to keep this test.')}
@@
-const pictureAddress=el=>el.dataset.remoteSrc||el.getAttribute('src')
+const pictureAddress=el=>el.dataset.remoteSrc||el.getAttribute('src')
+// Saved names of the places a picture or graph can have, with the words shown for them.
+const sides=[['Left','Left'],['Centre','Center'],['Right','Right']]
@@
-          else notify('This question has saved details. Use Question actions to delete it.')
+          else notify('This question has marks or other details. To delete it, choose Delete question in its ··· menu.')
@@
-children.length?'Shared directions (optional)':index
+children.length?'Directions for all the parts (optional)':index
@@
-question here.':'Type the prompt here.'
+question here.':part?'Type this part here.':'Type the question here.'
@@
-moveRefusals={depth:'Questions support up to three numbering levels',cycle:'A question can’t move inside itself'}
+moveRefusals={depth:'There is no room for another level there. A question can have parts, and a part can have smaller parts.',cycle:'A question can’t move inside itself.'}
@@
-    openDialog('Change its level?',element('p','',`“${from}” becomes “${to}”.`),()=>{moveQuestion(move,true)},'Move')
+    openDialog('Move it here?',element('p','',`“${from}” becomes “${to}”.`),()=>{moveQuestion(move,true)},'Move')
@@
-  const labels={image:'Picture',diagram:'Diagram',workingSpace:'Working space',table:'Table'}
+  const labels={image:'Picture',diagram:'Diagram',workingSpace:'Room for working',table:'Table'}
@@
-        const options=image?['Left','Center','Right']:['Blank','Lined','Graph paper','Answer line']
+        const options=image?sides:['Blank','Lined','Graph paper','Answer line']
@@
-      button(type==='image'?'Picture options…':type==='diagram'?'Edit graph or diagram…':'Working space options…',()=>editableAtoms[type]())
+      button(type==='image'?'Picture options…':type==='diagram'?'Edit graph or diagram…':'Change this space…',()=>editableAtoms[type]())
@@
-element('p','','The clipboard contains an object QEDraft cannot paste. You can paste the readable content, or cancel and keep the original on the clipboard.'),()=>{
+element('p','','Part of what you copied cannot be pasted here, such as a drawing. You can paste the rest, or cancel.'),()=>{
@@
-          },'Paste readable content')
+          },'Paste the rest')
@@
-        const keep=element('button','secondary','Keep together')
+        const keep=element('button','secondary','Keep as one question')
@@
-  openDialog('Set numbering value',fields([num('start','Number',start,1,9999)]),form=>
+  openDialog('Choose a number',fields([num('start','Number',start,1,9999)]),form=>
@@
-    ['Restart numbering',()=>setNumbering(editor,target,1)],
-    ['Set numbering value…',()=>numberingDialog(target)],
+    ['Start again at 1',()=>setNumbering(editor,target,1)],
+    ['Choose a number…',()=>numberingDialog(target)],
@@
-  $('zoomValue').setAttribute('aria-label',percent+', reset zoom')
+  $('zoomValue').setAttribute('aria-label',percent+', show at actual size')
@@
-// When saving has failed, a backup matters more than the open equation. Say plainly that it is left out.
+// When saving has failed, a copy matters more than the open equation. Say plainly that it is left out.
@@
-  showError('The open equation isn’t finished, so it can’t go in a backup.','backup',{label:'Download a backup without it',run:()=>{
+  showError('The equation you are writing isn’t finished, so it can’t go in the copy.','backup',{label:'Save a copy without it',run:()=>{
@@
-  if (edit && !selected) return notify('Select a working space first')
+  if (edit && !selected) return notify('Select the space first.')
@@
-  openDialog(edit?'Edit working space':'Insert working space',fields([
+  openDialog(edit?'Change this space':'Add room for working',fields([
@@
-    field('kind','Graphic',spec.kind,graphicKinds),
+    field('kind','What to draw',spec.kind,graphicKinds),
@@
-    num('sides','Polygon sides',spec.sides,3,12),
+    num('sides','Number of sides',spec.sides,3,12),
@@
-    num('xmin','X minimum',spec.xmin,-100000,100000,'any'),
-    num('xmax','X maximum',spec.xmax,-100000,100000,'any'),
-    num('ymin','Y minimum',spec.ymin,-100000,100000,'any'),
-    num('ymax','Y maximum',spec.ymax,-100000,100000,'any'),
-    num('step','Tick increment',spec.step,.000001,100000,'any'),
-    field('label','Graphic label',spec.label),
+    num('xmin','x starts at',spec.xmin,-100000,100000,'any'),
+    num('xmax','x ends at',spec.xmax,-100000,100000,'any'),
+    num('ymin','y starts at',spec.ymin,-100000,100000,'any'),
+    num('ymax','y ends at',spec.ymax,-100000,100000,'any'),
+    num('step','Axis numbers go up by',spec.step,.000001,100000,'any'),
+    field('label','Title above it',spec.label),
@@
-    field('position','Alignment',spec.position||'Left',['Left','Center','Right']),
+    field('position','Alignment',spec.position||'Left',sides),
@@
-    field('dimensions','Dimensions or caption',spec.dimensions),
+    field('dimensions','Caption below it',spec.dimensions),
@@
-element('p','','Use this browser on this computer to find your tests. Clearing browser data can remove them. A backup contains this test and can be opened again in QEDraft.'))
-  const backup=element('button','','Download a backup')
+element('p','','Your tests are saved by themselves, in this browser on this computer. Another browser or computer does not have them, and clearing the browser’s data removes them.'),
+    element('p','','To be safe, save a copy. It is a file that opens again in QEDraft.'))
+  const backup=element('button','','Save a copy to this computer')
@@
-  const task=progress('Preparing Word file…',{controls:document.querySelectorAll('[data-action=exportWord]')})
+  const task=progress('Making the Word document…',{controls:document.querySelectorAll('[data-action=exportWord]')})
@@
-    const backup=element('button','','Download a backup')
+    const backup=element('button','','Save a copy to this computer')
@@
-    body.append(element('p','','The Word file could not be prepared. Your test is still open.'),backup)
-    openDialog('Word download failed',body,()=>{closeDialog();downloadWord()},'Try again')
+    body.append(element('p','','Nothing is lost, and your test is still open. Try again, or save a copy that opens in QEDraft.'),backup)
+    openDialog('The Word document could not be made',body,()=>{closeDialog();downloadWord()},'Try again')
@@
-        if (!leftOut) notify('Word file ready')
+        if (!leftOut) notify('Word document saved. Look in your Downloads folder.')
@@
-else notify(`Word file ready. ${leftOut===1?
+else notify(`Word document saved. ${leftOut===1?
@@
-element('p','','Word will show some equations as editable source text. Page breaks may change. Use Review & print to preserve the printed appearance.'),
+element('p','','Word cannot draw some of the equations, so it will show how they were typed. Page breaks may move too. For the exact pages, use Review & print.'),
@@
-    openDialog('Check Word download',body,()=>{
+    openDialog('Before you save for Word',body,()=>{
@@
-    },'Download for Word')
+    },'Save the Word document')
@@
-      if (!/\.qedraft$/i.test(file.name)) throw new Error('Choose the file ending in .qedraft that you downloaded from QEDraft.')
+      if (!/\.qedraft$/i.test(file.name)) throw new Error('Choose the file ending in .qedraft that you saved from QEDraft.')
@@
-      catch {throw new Error('This backup could not be read. Your current test is still open. Choose another backup.')}
+      catch {throw new Error('This file could not be read. Your current test is still open. Choose another file.')}
@@
-  titleDialog('Save this heading','Test title',title=>{
+  titleDialog('Save this title','Test title',title=>{
@@
-element('p','',`A heading called “${title
+element('p','',`A title called “${title
@@
-  },'Save','Heading name')
+  },'Save','Name for this title')
@@
-    heading:'Use a heading',label:'Saved heading',key:'titleTemplates',applyLabel:'Use heading',
-    empty:['No saved headings yet. Save the title of this test to use it again.','Save this title as a template…',saveHeading],
+    heading:'Use a saved title',label:'Saved title',key:'titleTemplates',applyLabel:'Use this title',
+    empty:['No saved titles yet. Save the title of this test to use it again.','Save this title…',saveHeading],
@@
-    warning:'The questions stay as they are. Undo brings this heading back.',
+    warning:'The questions stay as they are. Undo brings this title back.',
@@
-      if (!item.content.length) throw new Error('This heading is empty. Choose another one.')
+      if (!item.content.length) throw new Error('This title is empty. Choose another one.')
@@
-    fitAutomaticPreview,applyAssessmentStyle,styleChanged,layoutChoices})
+    fitAutomaticPreview,applyAssessmentStyle,styleChanged,layoutChoices})
+// The heading of each panel is the name of the button that opens it.
@@
-setupTitles={typography:'Typography',templates:'Templates
+setupTitles={typography:'Fonts & text size',templates:'Templates
@@
-totals',defaults:'Question defaults',title:'Test title & student information',running:'Page headers & footers',layout:'Page layout & formatting',instructions:'
+totals',defaults:'Layout of parts',title:'Title, name & date',running:'Headers & footers',layout:'Paper & margins',instructions:'
@@
-    templates:'Start a test from a template, or reuse just a title block.',
-    title:'Choose what students see first. Turn fields on or off and use the arrows to reorder them.',
-    running:'Customize what appears at the top and bottom of printed pages.',
-    layout:'Choose the paper size, orientation, and margins used in print.',
-    instructions:'Write the directions students should see before the questions.',
-    markDisplay:'Choose how questions, parts, and marks appear on the printed test.',
-    typography:'Set the default typeface and size for the test.',
-    totals:'Review totals by section and category.',
-    defaults:'Choose how the parts of new questions are laid out.',
+    templates:'Keep a test, a title or a question to use again.',
+    title:'Choose what prints at the top of the first page. Tick a line to print it, and use the arrows to move it.',
+    running:'Choose what prints at the top and bottom of every page.',
+    layout:'Choose the paper, the empty edges around it and the space between questions.',
+    instructions:'Write what students should read before the questions.',
+    markDisplay:'Choose how questions are numbered and how their marks print.',
+    typography:'Choose the letters used for the whole test.',
+    totals:'The marks of each section and category.',
+    defaults:'Choose how parts a), b) and c) sit on the page. A question can still have its own layout.',
@@
-    ['Use a heading…',()=>useHeading()],
+    ['Use a saved title…',()=>useHeading()],
@@
-    ['Save this title as a template…',saveHeading],
-    ['Open the sample test',actions.sample],
+    ['Save this title…',saveHeading],
+    ['See an example test',actions.sample],
@@
-  body.append(element('p','','The number will follow the questions. Everything else on the cover stays as it is.'))
+  body.append(element('p','','From now on the number follows the questions. The rest of the title stays as it is.'))
@@
-  openDialog('Link the printed total',body,()=>{
+  openDialog('Correct the printed total',body,()=>{
@@
-  },'Link to total')
+  },'Correct it')
@@
-  note.append(`Cover says ${found.stated} marks. Questions total ${found.total}. `)
-  if (found.link) note.append(actionButton({label:'Link to total',variant:'secondary',onClick:linkTotal}))
+  note.append(`The title says ${found.stated} marks, but the questions add up to ${found.total}. `)
+  if (found.link) note.append(actionButton({label:'Correct the total…',variant:'secondary',onClick:linkTotal}))
@@
-  templateButtons.append(actionButton({label:'Save title template…',variant:'secondary',onClick:saveHeading}))
+  templateButtons.append(actionButton({label:'Save this title…',variant:'secondary',onClick:saveHeading}))
@@
-    const saved=control(field('savedDesign','Use a template','',[['Choose…',''],...library.titleTemplates.map(item=>[item.title,item.id])]))
+    const saved=control(field('savedDesign','Use a saved title','',[['Choose…',''],...library.titleTemplates.map(item=>[item.title,item.id])]))
@@
-        const linked=control({key:'linked',label:'Use calculated total',type:'checkbox',value:item.linked})
+        const linked=control({key:'linked',label:'Add up the marks for me',type:'checkbox',value:item.linked})
@@
-  const settings=fields([{...field('name','Section name',section?.title||''),placeholder:'Part B — Problem solving'},
-    {key:'restart',label:'Restart at 1 in this section',type:'checkbox',value:section?.restartNumbering}])
+  const settings=fields([{...field('name','Section name',section?.title||''),placeholder:'Part B: Problem solving'},
+    {key:'restart',label:'Start the question numbers again at 1',type:'checkbox',value:section?.restartNumbering}])
@@
-  openDialog('Delete question',element('p','','Remove this question and its parts from the test?'),()=>{
+  const {question,level}=entry
+  const parts=question.children.length
+  openDialog(level===1?'Delete question':'Delete part',element('p','',`${currentName(question.id)}, “${questionText(question)}”, will be deleted`+
+    (parts?` with its ${parts===1?'part':parts+' parts'}`:'')+'. You can undo this.'),()=>{
@@
-    ['Duplicate question',()=>duplicateQuestion(entry)],
+    ['Make a copy',()=>duplicateQuestion(entry)],
@@
-    [question.breakBefore?'Remove page break':'Start on new page',()=>{question.breakBefore=!question.breakBefore;updateAssessment()}],
+    [question.breakBefore?'Do not start on a new page':'Start on a new page',()=>{question.breakBefore=!question.breakBefore;updateAssessment()}],
@@
-      num('columnGap','Column gap (px)',layout.columnGap,0,64),
-      num('rowGap','Row gap (px)',layout.rowGap,0,96),
-      field('alignment','Row height',layout.alignment,[['Independent heights, top aligned','independent'],['Equal height within each row','equal']]),
-      {key:'separators',label:'Show column separators',type:'checkbox',value:layout.separators},
-      num('dividerWeight','Divider weight (px)',layout.dividerWeight,.25,8,'any'),
-      {key:'dividerColor',label:'Divider colour',type:'color',value:layout.dividerColor},
-      {key:'borders',label:'Show cell borders',type:'checkbox',value:layout.borders},
+      num('columnGap','Space between columns (pt)',layout.columnGap*.75,0,48,'any'),
+      num('rowGap','Space between rows (pt)',layout.rowGap*.75,0,72,'any'),
+      field('alignment','Height of parts',layout.alignment,[['As tall as each part needs','independent'],['The same across a row','equal']]),
+      {key:'separators',label:'Lines between columns',type:'checkbox',value:layout.separators},
+      num('dividerWeight','Line thickness (pt)',layout.dividerWeight*.75,.1875,6,'any'),
+      {key:'dividerColor',label:'Line colour',type:'color',value:layout.dividerColor},
+      {key:'borders',label:'Box around each part',type:'checkbox',value:layout.borders},
@@
-      commit({...layout,[key]:input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value})
+      // Sizes are shown in points and saved in pixels.
+      const number=Number(input.value)/(key==='columns'?1:.75)
+      commit({...layout,[key]:input.type==='checkbox'?input.checked:input.type==='number'?number:input.value})
@@
-element('h3','','Column proportions'),element('p','field-hint','Drag the divider or enter relative widths. Equal values make equal columns
+element('h3','','Width of the columns'),element('p','field-hint','Drag the line between two columns, or type a number for each. Equal numbers make equal columns
@@
-            field('span','Span',String(config.span),[...Array.from({length:layout.columns},(_,i)=>[String(i+1),String(i+1)]),['Full width','full']]),
+            field('span','Width in columns',String(config.span),[...Array.from({length:layout.columns},(_,i)=>[String(i+1),String(i+1)]),['Full width','full']]),
@@
-      const reset=layoutButton('Use the test default',()=>commit(null))
+      const reset=layoutButton('Use the usual layout of this test',()=>commit(null))
@@
-    const result={start:0,format:'',...question,height:inches(printedHeight(question)),marks:question.marks??''}
+    const result={format:'',...question,start:question.start||'',height:inches(printedHeight(question)),marks:question.marks??''}
@@
-      ...[['keep','Keep together'],['breakBefore','Start on a new page']].map(([key,label])=>control({key,label,type:'checkbox',value:data[key]})),hint)
+      ...[['keep','Keep on one page'],['breakBefore','Start on a new page']].map(([key,label])=>control({key,label,type:'checkbox',value:data[key]})),hint)
@@
-    additional.append(element('summary','','Question options'),fields([
+    additional.append(element('summary','','More options'),fields([
@@
-      num('start','Start number (0 continues)',question.start||0,0,9999),
+      {...num('start','Start numbering at',data.start,1,9999),placeholder:'Automatic'},
@@
-        ['Continue',''],['1.','%1.'],['a)','%a)'],['(i)','(%i)'],['Custom…','custom'],
+        ['Same as the test',''],['1.','%1.'],['a)','%a)'],['(i)','(%i)'],['Your own…','custom'],
@@
-      {...field('format','Custom numbering',question.format||''),placeholder:'%1. or %a)'},
+      {...field('format','Your own numbering',question.format||''),placeholder:'%1. prints 1. and %a) prints a)'},
@@
-      field('markFormat','Printed marks',String(question.markFormat),markStyles),
-      field('markPlacement','Marks position',question.markPlacement,markPositions),
+      field('markFormat','How marks look',String(question.markFormat),markStyles),
+      field('markPlacement','Where marks print',question.markPlacement,markPositions),
@@
-    const columns=element('button','secondary','Selected text columns…')
+    const columns=element('button','secondary','Put selected text in columns…')
@@
-          input.setCustomValidity('Enter a numbering placeholder such as %1 or %a.')
+          input.setCustomValidity('Use %1 for 1, 2, 3 or %a for a, b, c.')
@@
-  $('answerSpaceNote').textContent=!sample.hidden ? `Below the prompt · ${inches(height)} in tall`
-    : hasSpaceInText(question) ? 'In the text. Select it in the prompt to change it.' : ''
+  $('answerSpaceNote').textContent=!sample.hidden ? `Below the question · ${inches(height)} in tall`
+    : hasSpaceInText(question) ? 'In the text of the question. Click it there to change it.' : ''
@@
-    openDialog('Remove '+label.toLowerCase(),element('p','',`Remove “${item.title}” from Reuse?`),()=>{
+    openDialog('Remove '+label.toLowerCase(),element('p','',`Remove “${item.title}” from what you saved? Tests that already use it stay as they are.`),()=>{
@@
-    empty:['No saved questions yet. To keep one, open Question actions beside the question and choose Save to question bank.'],
+    empty:['No saved questions yet. To keep one, choose ··· beside a question, then Save to question bank.'],
@@
-  const pairs=[['Test total',summary.total],...active.assessment.sections.map(section=>[section.title||mainSection,summary.sections.get(section.id).total]),
-    ...Object.entries(summary.categories),['Uncategorized',Math.max(0,summary.total-Object.values(summary.categories).reduce((a,b)=>a+b,0))]]
+  const pairs=[['Whole test',summary.total],...active.assessment.sections.map(section=>[section.title||mainSection,summary.sections.get(section.id).total]),
+    ...Object.entries(summary.categories),['No category',Math.max(0,summary.total-Object.values(summary.categories).reduce((a,b)=>a+b,0))]]
@@
-  const lines=control({key:'options',label:'Options, one per line',type:'textarea'})
+  const lines=control({key:'options',label:'Choices, one on each line',type:'textarea'})
@@
-  openDialog('Insert multiple-choice options',content,()=>{
+  openDialog('Add multiple-choice options',content,()=>{
@@
-    if (options.length<2) throw fieldError('Enter at least two options.',(both?chosen==='lines':pasted)?'options':
+    if (options.length<2) throw fieldError('Enter at least two choices.',(both?chosen==='lines':pasted)?'options':
@@
-  },'Insert choices')
+  },'Add choices')
@@
-    {key:'header',label:'Header row',type:'checkbox',value:true}],true)
+    {key:'header',label:'Bold top row for headings',type:'checkbox',value:true}],true)
@@
-  openDialog('Insert table',body,form=>{
+  openDialog('Add a table',body,form=>{
@@
-  },'Insert table')
+  },'Add table')
@@
-  'Toggle header row':'toggleHeaderRow','Merge selected cells':'mergeCells','Split cell':'splitCell','Delete table':'deleteTable',
+  'Bold top row on or off':'toggleHeaderRow','Merge selected cells':'mergeCells','Split cell':'splitCell','Delete table':'deleteTable',
@@
-    openDialog('Picture size and position',fields([
+    openDialog('Picture options',fields([
@@
-Position',position,['Left','Center','Right']),field('alt','Alternative text',alt),
+Position',position,sides),field('alt','Description for students who cannot see it',alt),
@@
-    field('family','Family',$('fontFamily').value,[...new Set([...fonts,$('fontFamily').value])]),
+    field('family','Font',$('fontFamily').value,[...new Set([...fonts,$('fontFamily').value])]),
@@
-  heading:()=>openDialog('Paragraph style',fields([field('kind','Style',String(editor.getAttributes('heading').level||0),
+  heading:()=>openDialog('Heading or normal text',fields([field('kind','Kind of text',String(editor.getAttributes('heading').level||0),
@@
-    else if (!chain.setHeading({level}).run()) throw fieldError('Headings are available outside question paragraphs.','kind')
+    else if (!chain.setHeading({level}).run()) throw fieldError('This line cannot be a heading. Put the cursor on a line of its own.','kind')
@@
-    openDialog('Line and paragraph spacing',fields([
-      num('lineHeight','Line spacing',attrs.lineHeight||1.25,.8,4,.05),
-      num('marginTop','Before (px)',attrs.marginTop||0,0,96),
-      num('marginBottom','After (px)',attrs.marginBottom??8,0,96),
-    ]),form=>paragraphAttrs(Object.fromEntries([...form].map(([key,value])=>[key,Number(value)]))))
+    // The space around a paragraph is shown in points, like every other size, and saved in pixels.
+    openDialog('Line spacing',fields([
+      num('lineHeight','Space between lines (1 is single)',attrs.lineHeight||1.25,.8,4,.05),
+      num('marginTop','Space above (pt)',(attrs.marginTop||0)*.75,0,72,'any'),
+      num('marginBottom','Space below (pt)',(attrs.marginBottom??8)*.75,0,72,'any'),
+    ]),form=>paragraphAttrs(Object.fromEntries([...form].map(([key,value])=>[key,Number(value)/(key==='lineHeight'?1:.75)]))))
@@
-  fileBtn:FileText,exportBtn:ExternalLink,printBtn:Printer,helpButton:CircleHelp,assessmentSettings:FileText,questionsHeading:Layers,openBank:Layers,
+  fileBtn:FileText,exportBtn:Download,printBtn:Printer,helpButton:CircleHelp,assessmentSettings:FileText,questionsHeading:Layers,openBank:Layers,
@@
-  const label=expanded?'Restore editor':'Expand editor'
+  const label=expanded?'Usual writing area':'Wider writing area'
@@
-write a fraction?','Try ½: choose the Fraction tile, type 1, press Tab
+write a fraction?','Choose Fraction above the question. To write ½, type 1, press Tab
@@
-my own answers?','Teacher answer is private. It never prints with the test. Print it from Export, Teacher answer key
+my own answers?','Write them under Teacher answer, below the question. They are private and never print with the test. To print them, choose Save a copy, then Teacher answer key
@@
-text('moveDown')}. Question actions also has Move.`,()=>{
+text('moveDown')}. The ··· menu beside it can move it too.`,()=>{
@@
-change by itself?','A linked total follows the marks of the questions. Turn on Use calculated total under Total marks to link it.',()=>{
+change by itself?','QEDraft adds up the marks of the questions and prints the total. To type your own total, turn off Add up the marks for me.',()=>{
@@
-Where is my test?','Open My tests in this browser on this computer. Download a backup to open an editable copy elsewhere.',()=>chooseDocument
+Where is my test?','Your tests are saved in this browser on this computer. Choose My tests to see them. To work on another computer, choose Save a copy, then QEDraft file.',()=>chooseDocument
@@
-I save a PDF?','Open Review & print, then choose Save as PDF via Print. In the print window, choose the PDF destination or system PDF menu.',()=>review.open
+I save a PDF?','Choose Review & print, then Print. In the print window, choose Save as PDF in the list of printers. On a Mac it can be under PDF at the bottom.',()=>review.open
@@
-  const sample=element('button','secondary','Open the sample test')
+  const sample=element('button','secondary','See an example test')
@@
-  notify('Workspace reset.')
+  notify('The panels are back in their usual places.')
@@
-$('preferencesButton').onclick=()=>openDialog('Application preferences',fields([
-  field('previewFit','Default preview zoom',preferences.previewFit||'width',[
-    ['Fit width','width'],['Fit page','page'],['Actual size','actual'],
+$('preferencesButton').onclick=()=>openDialog('Screen options',fields([
+  field('previewFit','Show the printed page at',preferences.previewFit||'width',[
+    ['Full width','width'],['Whole page','page'],['Actual size','actual'],
@@
-  {key:'showOutline',label:'Show the sidebar on computers',type:'checkbox',value:preferences.showOutline!==false},
+  {key:'showOutline',label:'Show the list of questions at the side',type:'checkbox',value:preferences.showOutline!==false},
@@
-},'Save preferences')
+},'Save')
@@
-  const label=expanded?'Restore side preview':'Full-screen preview'
+  const label=expanded?'Leave full screen':'Full-screen preview'
@@
-if (library.damaged?.length) notify('Some saved tests could not be read. Open My tests, then Find a test, to download them.')
+if (library.damaged?.length) notify('Some saved tests could not be read. Choose My tests, then Open a test, to save them to a file.')
```

### 3.3 Settings panels, marks and sizes

**`setup-panels.js`**

```diff
@@
-export const markPositions=[['Right margin','right'],['After question text','end'],['Separate line','line']]
-export const markStyles=[...markFormats,'Hidden'].map((label,index)=>[label.replace('4','X'),String(index)])
+export const markPositions=[['At the right edge','right'],['After the text','end'],['On a line of their own','line']]
+// Each choice shows how 4 marks print.
+export const markStyles=[...markFormats,'Not printed'].map((label,index)=>[label,String(index)])
@@
-    const tiers=['Main question totals','Marks for parts','Marks for smaller parts']
+    const tiers=['Marks for questions','Marks for parts','Marks for smaller parts']
@@
-        {key:'enabled',label:'Show marks',type:'checkbox',value:rule.enabled},
-        field('format','Printed format',String(rule.format),markStyles),
-        field('placement','Position',rule.placement,markPositions),
+        {key:'enabled',label:'Print these marks',type:'checkbox',value:rule.enabled},
+        field('format','How they look',String(rule.format),markStyles),
+        field('placement','Where they print',rule.placement,markPositions),
@@
-    advanced.append(element('summary','','Advanced spacing'),
+    advanced.append(element('summary','','More spacing'),
@@
-      group('Spacing',everyday.map(spacing),'Applies to all parts using the default layout.'),advanced)
+      group('Spacing',everyday.map(spacing),'1 pt is a very small step: 72 pt make an inch. Parts with their own layout keep their own space.'),advanced)
@@
-      field('font','Default font',data.font,fonts),
-      num('size','Default text size (pt)',data.size,6,36),
-      num('mathScale','Math size (% of body text)',cleanPrintStyle(data.printStyle).mathScale,80,180),
-      num('tab','Tab interval (inches)',+(getDocument().page.tab/96).toFixed(2),.125,2.39,'any'),
+      field('font','Font',data.font,fonts),
+      num('size','Text size (pt)',data.size,6,36),
+      num('mathScale','Size of equations (% of the text)',cleanPrintStyle(data.printStyle).mathScale,80,180),
+      num('tab','Space for each Tab (inches)',+(getDocument().page.tab/96).toFixed(2),.125,2.39,'any'),
@@
-    panel.append(element('h3','','Default part layout'),presets)
+    panel.append(element('h3','','How parts sit on the page'),presets)
@@
-    const gaps=fields([num('columnGap','Default column gap (pt)',defaults.columnGap*.75,0,48,'any'),
-      num('rowGap','Default grid row gap (pt)',defaults.rowGap*.75,0,72,'any')],true)
+    const gaps=fields([num('columnGap','Space between columns (pt)',defaults.columnGap*.75,0,48,'any'),
+      num('rowGap','Space between rows (pt)',defaults.rowGap*.75,0,72,'any')],true)
```

**`mark-controls.js`**

```diff
@@
-  else if (differs) text=`Manual ${formatMarks(total)} · parts ${formatMarks(calculated)}`
+  else if (differs) text=`You set ${formatMarks(total)}. The parts add up to ${formatMarks(calculated)}.`
@@
-  } else if (!total) text=question.unmarked ? 'No marks' : assigned ? 'Zero marks' : 'Marks needed'
+  } else if (!total) text=question.unmarked ? 'No marks' : assigned ? 'Worth 0 marks' : 'Marks needed'
@@
-  if (hidden && assigned && total && !conflict) text+=(text?' · ':'')+'Hidden in print'
+  if (hidden && assigned && total && !conflict) text+=(text?' · ':'')+'Not printed'
@@
-      input.placeholder=total ? String(formatMarks(total)) : 'Auto'
+      input.placeholder=total ? String(formatMarks(total)) : ''
```

**`running-panel.js`**

```diff
@@
-    const pageOverride=element('select'); pageOverride.setAttribute('aria-label','Page override'); pageOverride.name='overridePage'
+    const pageOverride=element('select'); pageOverride.setAttribute('aria-label','Pages to change'); pageOverride.name='overridePage'
@@
-      select.append(option(`Same ${region} as other pages`,'inherit'),option(`Hide ${region}`,'hidden'),option(`Custom ${region}`,'custom'))
+      select.append(option(`Same ${region} as other pages`,'inherit'),option(`No ${region}`,'hidden'),option(`Its own ${region}`,'custom'))
@@
-region.slice(1)} divider on selected page
+region.slice(1)} line on selected page
@@
-append(option(`Same ${region} divider as other pages`,'inherit'),option(`Hide ${region} divider`,'hidden'),option(`Show ${region} divider`,'custom'))
+append(option(`Same line as other pages`,'inherit'),option(`No line`,'hidden'),option(region==='header'?'Line under the header':'Line above the footer','custom'))
@@
-      input.placeholder=`${runningPositions[index]} slot · tokens: {{page}}, {{pages}}, {{course}}, {{title}}, {{date}}`
+      input.placeholder=`${runningPositions[index]}. You can use {{page}}, {{pages}}, {{course}}, {{title}} and {{date}}`
@@
-    tabs.setAttribute('aria-label','Pages to customize')
+    tabs.setAttribute('aria-label','First page or other pages')
@@
-    variables.setAttribute('aria-label','Insert variable')
-    variables.append(element('span','running-variables-label','Insert variable:'))
-    for (const [label,name,node] of [
-      ['+ Page #','Insert page number',{type:'pageNumber'}],
-      ['+ Page X of Y','Insert page X of Y',{type:'pageNumber',attrs:{format:'total'}}],
-      ['+ Course code','Course code',{type:'runningField',attrs:{kind:'course'}}],
-      ['+ Test title','Test title',{type:'runningField',attrs:{kind:'title'}}],
-      ['+ Date','Insert date',{type:'runningField',attrs:{kind:'date'}}],
+    variables.setAttribute('aria-label','Add where you are writing')
+    variables.append(element('span','running-variables-label','Add:'))
+    for (const [label,node] of [
+      ['Page number',{type:'pageNumber'}],
+      ['Page 1 of 4',{type:'pageNumber',attrs:{format:'total'}}],
+      ['Course code',{type:'runningField',attrs:{kind:'course'}}],
+      ['Test title',{type:'runningField',attrs:{kind:'title'}}],
+      ['Today’s date',{type:'runningField',attrs:{kind:'date'}}],
@@
-      button.type='button'
-      button.setAttribute('aria-label',name)
+      button.type='button'
@@
-      editing.textContent=`Editing: ${first?'First page ':''}${region} — ${runningPositions[focusedIndex]}`
+      editing.textContent=`Writing in: ${first?'First page ':''}${region}, ${runningPositions[focusedIndex].toLowerCase()}`
@@
-      const divider=switchControl(region+'Divider','Show divider line',config[region+'Divider'])
-      divider.querySelector('input').setAttribute('aria-label',title+' divider line')
+      const divider=switchControl(region+'Divider',region==='header'?'Line under the header':'Line above the footer',config[region+'Divider'])
@@
-    content.append(runningSection('header','Header','headerDistance','Top margin'),runningSection('footer','Footer','footerDistance','Bottom margin'))
+    content.append(runningSection('header','Header','headerDistance','From the top edge'),runningSection('footer','Footer','footerDistance','From the bottom edge'))
```

**`model.js`**

```diff
@@
-  ['mathScale','Math size (% of body text)',112,80,180],
-  ['labelWidth','Main number gutter (em)',2.35,1.5,8],
-  ['partLabelWidth','Part number gutter (em)',1.85,1.25,8],
-  ['levelIndent','Extra indent per level (em)',.45,0,4],
-  ['titleLineGap','Space between title fields (pt)',2.25,0,36],
-  ['runningGap','Minimum space between page body and header or footer (pt)',9,4,48],
+  ['mathScale','Size of equations (% of the text)',112,80,180],
+  ['labelWidth','Room for question numbers (em)',2.35,1.5,8],
+  ['partLabelWidth','Room for part letters (em)',1.85,1.25,8],
+  ['levelIndent','Extra indent for smaller parts (em)',.45,0,4],
+  ['titleLineGap','Space between title lines (pt)',2.25,0,36],
+  ['runningGap','Space kept free beside headers and footers (pt)',9,4,48],
@@
-  ['subquestionGap','Space between stacked parts (pt)',6,0,72],
-  ['mathGap','Space around display math (pt)',3.75,0,48],
-  ['graphicGap','Space around graphics (pt)',5.25,0,48],
+  ['subquestionGap','Space between parts (pt)',6,0,72],
+  ['mathGap','Space around equations on their own line (pt)',3.75,0,48],
+  ['graphicGap','Space around graphs and diagrams (pt)',5.25,0,48],
```

### 3.4 Checks, answers, tests and shortcuts

**`review.js`**

```diff
@@
-    message:`Cover says ${cover.stated} marks. Questions total ${cover.total}.`})
+    message:`It says ${cover.stated} marks, but the questions add up to ${cover.total}.`})
@@
-    if (emptyPrompt(question)) add('prompt','Enter a prompt.')
+    if (emptyPrompt(question)) add('prompt','Nothing is written yet.')
```

**`review-panel.js`**

```diff
@@
-kind==='total'?'Inspect':'Fix',variant:
+kind==='total'?'See the title':'Fix',variant:
@@
-    if (canLink) buttons.push(actionButton({label:'Link to total',variant:'secondary',onClick:linkTotal}))
+    if (canLink) buttons.push(actionButton({label:'Correct the total…',variant:'secondary',onClick:linkTotal}))
@@
-    $('reviewSummaryHeading').textContent='Marks and layout checks'+({idle:'',preparing:' · Checking…',failed:' · Not finished'}[state]??
+    $('reviewSummaryHeading').textContent='Checks before printing'+({idle:'',preparing:' · Checking…',failed:' · Not finished'}[state]??
@@
-    if (finished && !records.length) list.append(element('p','','No issues found.'))
+    if (finished && !records.length) list.append(element('p','','This test is ready to print.'))
@@
-    },'Continue anyway')
+    },'Print anyway')
```

**`authoring.js`**

```diff
@@
-    return `Manual total ${formatMarks(total)} differs from calculated total ${formatMarks(calculated)} marks.`
+    return `Says ${formatMarks(total)} marks, but its parts add up to ${formatMarks(calculated)}.`
@@
-    return manual || question.allocations.length ? 'Zero marks assigned.' : 'Marks are unassigned.'
+    return manual || question.allocations.length ? 'Is worth 0 marks.' : 'Has no marks yet.'
```

**`answer-panel.js`**

```diff
@@
-export const privateNote='Private. Included in editable backups. Excluded from student print and Word.'
+export const privateNote='Only for you. It never prints with the test and is not in the Word document. A QEDraft file does have it.'
@@
-    const buttons=['Print '+which,`Save ${which} as PDF via Print`].map(label=>actionButton({label,variant:'secondary',onClick:send}))
+    const buttons=['Print '+which,`Save ${which} as PDF…`].map(label=>actionButton({label,variant:'secondary',onClick:send}))
@@
-const note=`Prints separately from the student test. Page breaks follow the answers.${missing?` ${missing
+const note=`Prints apart from the test. To save a PDF, choose Save as PDF in the print window.${missing?` ${missing
@@
-        filter.append(input,' Unanswered only')
+        filter.append(input,' Only questions without an answer')
```

**`library.js`**

```diff
@@
-// My tests, templates, recently deleted tests and backups.
+// My tests, templates, recently deleted tests and saved copies.
@@
-        ['Start writing',()=>closeDialog()],['Open the sample test',leaveFor('sample')],['Open a backup…',leaveFor('import')]))
+        ['Start writing',()=>closeDialog()],['See an example test',leaveFor('sample')],['Open a saved copy…',leaveFor('import')]))
@@
-      const download=element('button','secondary','Download unreadable '+(count===1?'test':'tests'))
+      const download=element('button','secondary','Save the unread '+(count===1?'test':'tests')+' to a file')
@@
-    const note=element('p','','Recently deleted tests still use browser storage.')
+    const note=element('p','','Tests you delete stay here until you remove them. They still take up room in this browser.')
```

**`outline.js`**

```diff
@@
-  return label.slice(0,75)||(question.children.length?'Question group':'Untitled question')
+  return label.slice(0,75)||(question.children.length?'Question with parts':'Untitled question')
```

**`graphics.js`**

```diff
@@
-  if (!graphicKinds.includes(spec.kind)) throw fieldError('Choose a graphic type.','kind')
+  if (!graphicKinds.includes(spec.kind)) throw fieldError('Choose what to draw.','kind')
@@
-    throw fieldError('Use a larger tick increment. The axes can have up to 80 divisions.','step')
+    throw fieldError('Make the axis numbers go up by more. An axis can have up to 80 steps.','step')
```

**`shortcuts.js`**

```diff
@@
-  {id:'pagebreak',label:'Insert a page break',keys:['Mod-Enter'],scope:'prompt'},
-  {id:'selectall',label:'Select all in the editor',keys:['Mod-a'],scope:'prompt',native:true},
+  {id:'pagebreak',label:'Start a new page',keys:['Mod-Enter'],scope:'prompt'},
+  {id:'selectall',label:'Select all the text',keys:['Mod-a'],scope:'prompt',native:true},
@@
-  {id:'nextSlot',label:'Move between equation slots',keys:['Tab','ArrowLeft','ArrowRight'],scope:'math',native:true},
+  {id:'nextSlot',label:'Move between the boxes of an equation',keys:['Tab','ArrowLeft','ArrowRight'],scope:'math',native:true},
@@
-  {id:'open',label:'Find a test',keys:['Mod-o'],scope:'test'},
+  {id:'open',label:'Open a test',keys:['Mod-o'],scope:'test'},
```

### 3.5 Room for the longer words on a phone

"Save a copy" is longer than "Export" and pushed the settings button out of the bar on phones. The bar now goes onto a second line below 860 px, and the name of the test keeps its room longest. `tests/text-size.browser.js` checks this at 390, 360 and 320 px in all three text sizes.

**`styles.css`**

```diff
@@
-  display: block;
-  flex: 0 1 auto;
-  min-width: 28px;
+  display: block;
+  /* The name of the test keeps its room longest. */
+  flex: 0 4 auto;
+  min-width: 28px;
@@
-  .topbar .top-actions { justify-content: space-between; }
+  .topbar .top-actions { flex-wrap: wrap; justify-content: space-between; }
@@
-  .top-actions > button, .top-actions > .menu-wrap > .menu-trigger { min-height: 44px; padding-inline: 10px; font-size: var(--text-sm); }
+  .topbar .top-actions { gap: 0; }
+  .top-actions > button, .top-actions > .menu-wrap > .menu-trigger { min-height: 44px; padding-inline: 6px; font-size: var(--text-sm); }
+  .top-actions > .print-button { margin-inline: 2px; padding-inline: 13px; }
+  .top-actions > .settings-wrap { margin-inline-start: auto; }
@@
-  .writing-actions { min-height: 0; padding-block: 6px; }
+  .writing-actions { flex-wrap: wrap; gap: 6px; min-height: 0; padding-block: 6px; }
+  .writing-actions .adding-to:empty { display: none; }
+  .writing-actions .primary { margin-inline-start: auto; }
+  .workspace-switcher button { flex: 1 1 auto; padding-inline: 6px; }
@@
-@media (max-width: 400px) {
-  .preview-controls :is(#previousPage, #nextPage) { display: none; }
-}
-/* A short window, such as one with an on-screen keyboard, scrolls all of the panel instead. */
+@media (max-width: 400px) {
+  .preview-controls :is(#previousPage, #nextPage) { display: none; }
+  .top-actions > button, .top-actions > .menu-wrap > .menu-trigger { font-size: var(--text-xs); }
+}
+/* A short window, such as one with an on-screen keyboard, scrolls all of the panel instead. */
```

**`tests/text-size.browser.js`**

```diff
@@
-  }),
+  }),
+  ...[390,360,320].map(width=>async()=>{ // And on a phone, where a bar that is too long becomes two
+    const page=await start({viewport:{width,height:800}})
+    await act(page,'sample')
+    for (const size of ['Standard','Large','Largest']) {
+      await choose(page,size)
+      assert.deepEqual(await crowded(page),[],`${width} ${size}`)
+    }
+    await page.context().close()
+  }),
```

### 3.6 The new test

It opens every screen, menu, panel and dialog and looks for a list of technical words, also in tooltips, labels and placeholders. Add a word to `jargon` when you find another one. It also checks that points are saved as the same pixels as before.

**`tests/plain-words.browser.js`** (new file)

```js
// The interface says things the way a teacher would, a panel is called what its button says, and sizes shown in
// points are saved as exactly the same pixels as before.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async()=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const act=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const stored=async page=>{
  await page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
  return page.evaluate(()=>{
    const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
    return library.documents.find(item=>item.id===library.active).assessment
  })
}
// Words from programming, printing shops and older versions. "LaTeX" stays, for the teachers who type it.
const jargon=/\b(?:backups?|exports?|typography|px|toggle|prompts?|override|tokens?|slots?|unassigned|via print|preferences|workspace|gutter|inline|standalone|reset|widget|metadata|alternative text|reuse|issues?|insert variable|tick increment)\b|\(0 continues\)|\[X|—/i
// Everything on screen that can be read, heard or pointed at. The words of the test itself are left out.
const words=page=>page.evaluate(()=>{
  const own='script,style,.document,#sheets,#printRoot,.pagination-measure,.question-document,.ML__latex,.outline-select,svg'
  const found=[]
  for (const node of document.querySelectorAll('body *')) {
    if (node.closest(own) || !node.checkVisibility({visibilityProperty:true})) continue
    for (const child of node.childNodes) if (child.nodeType===Node.TEXT_NODE && child.data.trim()) found.push(child.data.trim())
    for (const name of ['title','aria-label','placeholder','aria-description']) if (node.getAttribute(name)) found.push(node.getAttribute(name))
  }
  return found
})

const checks=[
  async()=>{ // No screen, menu, dialog or setting uses a word that has to be explained first
    const page=await start()
    const look=async place=>assert.deepEqual([...new Set((await words(page)).filter(text=>jargon.test(text)))],[],place)
    await look('first screen')
    await act(page,'sample')
    await page.locator('#previewToggle').click()
    await look('with the page open')
    for (const menu of ['#fileBtn','#exportBtn','#appSettings','.outline-create .menu-trigger','#questionActions','#insertMenuToggle','#diagramMenuToggle','#moreMath']) {
      await page.locator(menu).click()
      await look(menu)
      await page.keyboard.press('Escape')
    }
    await page.locator('#formatToggle').click()
    await page.locator('.format-more .menu-trigger').click()
    await look('styles')
    await page.keyboard.press('Escape')
    await page.locator('#propertyFields .more-properties summary').click()
    await look('more options')
    for (const name of await page.locator('[data-assessment-editor]').evaluateAll(nodes=>nodes.map(node=>node.dataset.assessmentEditor))) {
      await page.evaluate(key=>document.querySelector(`[data-assessment-editor="${key}"]`).click(),name)
      await page.locator('#setupContent').evaluate(host=>{for (const part of host.querySelectorAll('details')) part.open=true})
      await look(name)
      const button=await page.evaluate(key=>document.querySelector(`[data-assessment-editor="${key}"]`).textContent,name)
      assert.equal(await page.locator('#setupHeading').textContent(),button,'a panel is called what its button says')
    }
    await page.locator('#backToQuestion').click()
    for (const action of ['open','openTemplate','deleted','answerKey','choices','table','graph','working','find','font','heading','line','rename','duplicate','delete','saveTemplate']) {
      await act(page,action)
      await page.locator('#modalBackdrop[open]').waitFor()
      await page.locator('#modalBody').evaluate(host=>{for (const part of host.querySelectorAll('details')) part.open=true})
      await look(action)
      await page.keyboard.press('Escape')
    }
    for (const id of ['subquestionLayout','helpButton','preferencesButton','saveState','addSection','startTitle','openBank']) {
      await page.evaluate(name=>document.getElementById(name).click(),id)
      await look(id)
      if (await page.locator('#modalBackdrop[open]').count()) await page.keyboard.press('Escape')
      else await page.locator('#backToQuestion').click()
    }
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    // On a wide screen these buttons are always in view, without a menu.
    if (await page.locator('#reviewMore').isVisible()) await page.locator('#reviewMore').click()
    await look('review')
    await page.context().close()
  },
  async()=>{ // A PDF is looked for under Save a copy, and found in Review
    const page=await start()
    await page.locator('#editor .ProseMirror').fill('Simplify the fraction.')
    await page.locator('#exportBtn').click()
    await page.locator('.menu-wrap.open').getByRole('button',{name:'PDF…',exact:true}).click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await page.locator('#previewHeading').textContent(),'Review & print')
    assert.match(await page.locator('#printInstructions').textContent(),/choose Save as PDF/)
    await page.context().close()
  },
  async()=>{ // Points on screen, the same pixels in the test
    const page=await start()
    await act(page,'sample')
    await page.locator('#subquestionLayout').click()
    const dialog=page.locator('#modalBody')
    assert.equal(await dialog.getByLabel('Space between columns (pt)').inputValue(),'15')
    assert.equal(await dialog.getByLabel('Space between rows (pt)').inputValue(),'6')
    assert.equal(await dialog.getByLabel('Line thickness (pt)').inputValue(),'0.75')
    await dialog.getByLabel('Space between columns (pt)').fill('18')
    await dialog.getByLabel('Space between columns (pt)').press('Tab')
    let layout=(await stored(page)).sections[0].questions[0].subquestionLayout
    assert.deepEqual([layout.columnGap,layout.rowGap,layout.dividerWeight],[24,8,1])
    await page.keyboard.press('Escape')
    await page.locator('#editor .ProseMirror').click()
    await act(page,'line')
    assert.deepEqual([await dialog.getByLabel('Space above (pt)').inputValue(),await dialog.getByLabel('Space below (pt)').inputValue()],['0','6'])
    await dialog.getByLabel('Space above (pt)').fill('9')
    await page.locator('#modalApply').click()
    const paragraph=(await stored(page)).sections[0].questions[0].content.content[0]
    assert.deepEqual([paragraph.attrs.lineHeight,paragraph.attrs.marginTop,paragraph.attrs.marginBottom],[1.25,12,8])
    await page.context().close()
  },
  async()=>{ // An empty number means the next one, and deleting says what goes and that it can come back
    const page=await start()
    await act(page,'sample')
    await page.locator('#propertyFields .more-properties summary').click()
    const number=page.getByLabel('Start numbering at',{exact:true})
    assert.equal(await number.inputValue(),'')
    await number.fill('7')
    assert.equal((await stored(page)).sections[0].questions[0].start,7)
    assert.equal(await page.locator('.outline-number').first().textContent(),'7.')
    await number.fill('')
    assert.equal((await stored(page)).sections[0].questions[0].start,0)
    assert.equal(await page.locator('.outline-number').first().textContent(),'1.')
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Delete question…',exact:true}).click()
    assert.equal(await page.locator('#modalBody').textContent(),'Question 1, “Simplify each expression. State any restrictions.”, will be deleted with its 2 parts. You can undo this.')
    await page.context().close()
  },
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:2},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('Plain words on every screen, panels named like their buttons, points saved as the same pixels, and clear deleting passed.')
} finally {
  await browser.close()
}
```

### 3.7 The existing tests ask for the new words

Only the words change in these. No check becomes weaker.

**`marks.test.js`**

```diff
@@
-  assert.match(markIssue(third),/Zero marks/)
+  assert.match(markIssue(third),/0 marks/)
@@
-  assert.match(markIssue(question),/6 differs from calculated total 8/)
+  assert.match(markIssue(question),/6 marks, but its parts add up to 8/)
@@
-  assert.deepEqual(explainMarks(parent),{text:'Manual 6 · parts 2.3',warning:true,differs:true,conflict:false})
+  assert.deepEqual(explainMarks(parent),{text:'You set 6. The parts add up to 2.3.',warning:true,differs:true,conflict:false})
@@
-  assert.equal(say(first,true),'Hidden in print')
+  assert.equal(say(first,true),'Not printed')
```

**`print-checks.test.js`**

```diff
@@
-    'Question 1 | 1 | Marks are unassigned.',
+    'Question 1 | 1 | Has no marks yet.',
@@
-    'Question 3 | 2 | Enter a prompt.',
+    'Question 3 | 2 | Nothing is written yet.',
```

**`tests/accessibility-forms.browser.js`**

```diff
@@
-    await page.getByRole('button',{name:'Save this title as a template…'}).click()
+    await page.getByRole('button',{name:'Save this title…'}).click()
@@
-    await page.getByRole('button',{name:'Use a heading…'}).click()
+    await page.getByRole('button',{name:'Use a saved title…'}).click()
```

**`tests/assessment.browser.js`**

```diff
@@
-    await page.getByRole('menuitem',{name:'Restart numbering'}).click()
+    await page.getByRole('menuitem',{name:'Start again at 1'}).click()
```

**`tests/authoring-safety.browser.js`**

```diff
@@
-      await page.locator('#appNotice').getByText('This question has saved details. Use Question actions to delete it.').waitFor()
+      await page.locator('#appNotice').getByText('This question has marks or other details. To delete it, choose Delete question in its ··· menu.').waitFor()
@@
-  async()=>{ // Keep together pastes into the protected question without touching its details
+  async()=>{ // Keep as one question pastes into the protected question without touching its details
@@
-    await page.getByRole('button',{name:'Keep together'}).click()
+    await page.getByRole('button',{name:'Keep as one question'}).click()
@@
-    await operate('Toggle header row')
+    await operate('Bold top row on or off')
```

**`tests/authoring.browser.js`**

```diff
@@
-  await page.locator('.outline-create').getByRole('button',{name:'More',exact:true}).click()
+  await page.locator('.outline-create').getByRole('button',{name:'Add',exact:true}).click()
@@
-  await page.getByText('Marks and layout checks',{exact:true}).click()
+  await page.getByText('Checks before printing',{exact:true}).click()
@@
-  await menu('Export','exportWord')
+  await menu('Save a copy','exportWord')
@@
-  await menu('Export','export')
+  await menu('Save a copy','export')
```

**`tests/context-controls.browser.js`**

```diff
@@
-  await page.getByRole('button',{name:'Standalone',exact:true}).click()
+  await page.getByRole('button',{name:'On its own line',exact:true}).click()
@@
-  await page.getByRole('button',{name:'Application preferences'}).click()
+  await page.getByRole('button',{name:'Screen options…'}).click()
@@
-  await page.getByRole('button',{name:'Save preferences'}).click()
+  await page.getByRole('button',{name:'Save',exact:true}).click()
```

**`tests/errors.browser.js`**

```diff
@@
-      assert.deepEqual(await marked(page),[{name:'option',focused:true,reason:'Enter at least two options.'}])
+      assert.deepEqual(await marked(page),[{name:'option',focused:true,reason:'Enter at least two choices.'}])
```

**`tests/first-session.browser.js`**

```diff
@@
-    assert.match(await page.locator('#reviewSummary').textContent(),/1 page · 5 marks.*No issues found/)
+    assert.match(await page.locator('#reviewSummary').textContent(),/1 page · 5 marks.*This test is ready to print/)
@@
-  await page.getByRole('menuitem',{name:'Duplicate question',exact:true}).click()
+  await page.getByRole('menuitem',{name:'Make a copy',exact:true}).click()
@@
-  await page.locator('#modalBody').getByRole('button',{name:'Download a backup'}).click()
+  await page.locator('#modalBody').getByRole('button',{name:'Save a copy to this computer'}).click()
```

**`tests/flow.browser.js`**

```diff
@@
-    await button('Use a heading…').click()
-    assert.match(await body.textContent(),/No saved headings yet/)
-    await body.getByRole('button',{name:'Save this title as a template…'}).click()
+    await button('Use a saved title…').click()
+    assert.match(await body.textContent(),/No saved titles yet/)
+    await body.getByRole('button',{name:'Save this title…'}).click()
@@
-      await button('Save title template…').click()
+      await button('Save this title…').click()
@@
-      await page.getByLabel('Use a template').selectOption('School')
+      await page.locator('[name=savedDesign]').selectOption('School')
@@
-    assert.match(await page.locator('#modalBody').textContent(),/Question actions.*Save to question bank/)
+    assert.match(await page.locator('#modalBody').textContent(),/choose ··· beside a question, then Save to question bank/)
@@
-    await page.locator('#appNotice').getByText('Preparing Word file…').waitFor()
+    await page.locator('#appNotice').getByText('Making the Word document…').waitFor()
@@
-    await page.locator('#appNotice').getByText('Word file ready').waitFor()
+    await page.locator('#appNotice').getByText('Word document saved').waitFor()
```

**`tests/fonts.browser.js`**

```diff
@@
-  assert.equal(await chosen('Default font'),'Cambria')
-  assert.deepEqual(await list('Default font'),offered)
+  assert.equal(await chosen('Font'),'Cambria')
+  assert.deepEqual(await list('Font'),offered)
```

**`tests/mark-display.browser.js`**

```diff
@@
-  assert.match(await page.locator('#propertyTotal').textContent(),/^Manual 7 · parts 6/)
+  assert.match(await page.locator('#propertyTotal').textContent(),/^You set 7\. The parts add up to 6\./)
@@
-  await page.locator('.outline-create').getByRole('button',{name:'More',exact:true}).click()
+  await page.locator('.outline-create').getByRole('button',{name:'Add',exact:true}).click()
@@
-  const main=page.getByRole('group',{name:'Main question totals',exact:true})
+  const main=page.getByRole('group',{name:'Marks for questions',exact:true})
@@
-  await page.getByRole('button',{name:'Export',exact:true}).click()
+  await page.getByRole('button',{name:'Save a copy',exact:true}).click()
@@
-  await page.getByRole('button',{name:'Download as Word (.docx)'}).click()
+  await page.locator('.menu-wrap.open').getByRole('button',{name:'Word document'}).click()
```

**`tests/math-editor.browser.js`**

```diff
@@
-    await button('Structures',palette).click()
+    await button('Fill-in formulas',palette).click()
@@
-  await button('Standalone',page.locator('#equationMenu')).click()
+  await button('On its own line',page.locator('#equationMenu')).click()
```

**`tests/math-exits.browser.js`**

```diff
@@
-    await page.getByRole('menuitem',{name:'Duplicate question'}).click()
+    await page.getByRole('menuitem',{name:'Make a copy',exact:true}).click()
@@
-    const without=page.getByRole('button',{name:'Download a backup without it'})
+    const without=page.getByRole('button',{name:'Save a copy without it'})
```

**`tests/organization.browser.js`**

```diff
@@
-    await page.locator('#appNotice').getByText('up to three numbering levels').waitFor()
+    await page.locator('#appNotice').getByText('There is no room for another level there.').waitFor()
@@
-      await page.locator('.outline-create').getByRole('button',{name:'More',exact:true}).click()
+      await page.locator('.outline-create').getByRole('button',{name:'Add',exact:true}).click()
@@
-  await page.locator('#reviewSummary').getByText('Cover says 64 marks. Questions total 66.').waitFor()
+  await page.locator('#reviewSummary').getByText('It says 64 marks, but the questions add up to 66.').waitFor()
@@
-  await page.locator('#reviewSummary').getByRole('button',{name:'Inspect'}).click()
-  await page.locator('.cover-note').getByText('Cover says 64 marks. Questions total 66.').waitFor()
+  await page.locator('#reviewSummary').getByRole('button',{name:'See the title'}).click()
+  await page.locator('.cover-note').getByText('The title says 64 marks, but the questions add up to 66.').waitFor()
@@
-    assert.equal(await page.getByRole('button',{name:'Link to total'}).count(),0)
+    assert.equal(await page.getByRole('button',{name:'Correct the total…'}).count(),0)
@@
-  await page.locator('.cover-note').getByRole('button',{name:'Link to total'}).click()
+  await page.locator('.cover-note').getByRole('button',{name:'Correct the total…'}).click()
@@
-  assert.match(await why.textContent(),/^Manual 6 · parts 5 /)
+  assert.match(await why.textContent(),/^You set 6\. The parts add up to 5\. /)
@@
-  assert.equal(await why.textContent(),'Manual 6 · parts 5')
+  assert.equal(await why.textContent(),'You set 6. The parts add up to 5.')
@@
-  assert.equal(await why.textContent(),'Zero marks')
+  assert.equal(await why.textContent(),'Worth 0 marks')
@@
-  await page.locator('#propertyFields [name=markFormat]').selectOption({label:'Hidden'})
-  assert.equal(await why.textContent(),'Hidden in print')
+  await page.locator('#propertyFields [name=markFormat]').selectOption({label:'Not printed'})
+  assert.equal(await why.textContent(),'Not printed')
```

**`tests/output-integrity.browser.js`**

```diff
@@
-    await page.getByRole('button',{name:'Save teacher key as PDF via Print',exact:true}).click()
+    await page.getByRole('button',{name:'Save teacher key as PDF…',exact:true}).click()
@@
-    await ask()
-    await dialog.getByText('Check Word download').waitFor()
-    assert.match(await dialog.textContent(),/Part A, Question 1 part a, Part A, Question 1 part b/)
+    await ask()
+    await dialog.getByText('Before you save for Word').waitFor()
+    assert.match(await dialog.textContent(),/Part A, Question 1 part a, Part A, Question 1 part b/)
@@
-    await ask()
-    await dialog.getByText('Check Word download').waitFor()
-    const download=page.waitForEvent('download')
+    await ask()
+    await dialog.getByText('Before you save for Word').waitFor()
+    const download=page.waitForEvent('download')
@@
-    await page.locator('#appNotice').getByText('Word file ready').waitFor()
-    await ask()
-    await dialog.getByText('Check Word download').waitFor()
-  },
+    await page.locator('#appNotice').getByText('Word document saved').waitFor()
+    await ask()
+    await dialog.getByText('Before you save for Word').waitFor()
+  },
```

**`tests/page-move.browser.js`**

```diff
@@
-    for (const name of ['Edit question','Change marks','Add question below','Start on new page','Delete question…']) assert(actions.includes(name),name)
+    for (const name of ['Edit question','Change marks','Add question below','Start on a new page','Delete question…']) assert(actions.includes(name),name)
@@
-    await choose(page,'Start on new page')
+    await choose(page,'Start on a new page')
```

**`tests/progress.browser.js`**

```diff
@@
-      assert.match(await page.locator('#saveState').textContent(),/Sample, not saved/)
+      assert.match(await page.locator('#saveState').textContent(),/Example, not saved/)
@@
-      assert.match(review,/Marks and layout checks · Checking…/)
+      assert.match(review,/Checks before printing · Checking…/)
@@
-      await notice.getByText('Preparing Word file…').waitFor()
+      await notice.getByText('Making the Word document…').waitFor()
@@
-      assert.equal(await notice.textContent(),'Preparing Word file…')
+      assert.equal(await notice.textContent(),'Making the Word document…')
@@
-      await notice.getByText('Word file ready').waitFor()
+      await notice.getByText('Word document saved').waitFor()
```

**`tests/redesign.browser.js`**

```diff
@@
-  await page.getByRole('button',{name:'Insert page number'}).click()
+  await page.getByRole('button',{name:'Page number',exact:true}).click()
@@
-  await page.getByLabel('Show column separators').check()
+  await page.getByLabel('Lines between columns').check()
```

**`tests/remote-pictures.browser.js`**

```diff
@@
-  const notice=page.locator('#appNotice').getByText('Word file ready')
+  const notice=page.locator('#appNotice').getByText('Word document saved')
@@
-      assert.equal(whole.notice,'Word file ready')
+      assert.equal(whole.notice,'Word document saved. Look in your Downloads folder.')
```

**`tests/review-safety.browser.js`**

```diff
@@
-    // Mark breakdown leaves Review, so its settings are not behind the pages.
+    // Mark totals leaves Review, so its settings are not behind the pages.
@@
-    assert.equal(await said.textContent(),'Below the prompt · 6.77 in tall')
+    assert.equal(await said.textContent(),'Below the question · 6.77 in tall')
@@
-    assert.doesNotMatch(await page.locator('#reviewSummary').textContent(),/No issues found/)
+    assert.doesNotMatch(await page.locator('#reviewSummary').textContent(),/ready to print/)
@@
-    assert.doesNotMatch(await page.locator('#pdfPreview').innerText(),/No issues found|No problems/)
+    assert.doesNotMatch(await page.locator('#pdfPreview').innerText(),/ready to print|No problems/)
@@
-    assert.match(await page.locator('#reviewSummary').textContent(),/No issues found/)
+    assert.match(await page.locator('#reviewSummary').textContent(),/ready to print/)
@@
-    assert.match(await dialog.textContent(),/Question 1 · Marks are unassigned\./)
-    assert.match(await dialog.textContent(),/Question 2 · Enter a prompt\./)
+    assert.match(await dialog.textContent(),/Question 1 · Has no marks yet\./)
+    assert.match(await dialog.textContent(),/Question 2 · Nothing is written yet\./)
@@
-    await dialog.getByRole('button',{name:'Continue anyway'}).click()
+    await dialog.getByRole('button',{name:'Print anyway'}).click()
@@
-    const row=summary.locator('.review-row').filter({hasText:'Marks are unassigned'})
-    assert.match(await row.textContent(),/Question 7 · .*unassigned/)
+    const row=summary.locator('.review-row').filter({hasText:'Has no marks yet'})
+    assert.match(await row.textContent(),/Question 7 · Has no marks yet/)
```

**`tests/running-overrides.browser.js`**

```diff
@@
-await panel.getByLabel('Page override').selectOption(String
+await panel.getByLabel('Pages to change').selectOption(String
@@
-  await panel.getByLabel('Page override').selectOption('2')
+  await panel.getByLabel('Pages to change').selectOption('2')
@@
-  await panel.getByLabel('Header divider on selected page').selectOption('hidden')
+  await panel.getByLabel('Header line on selected page').selectOption('hidden')
@@
-  await page.getByRole('button',{name:'Download editable file (.qedraft)'}).click()
+  await page.locator('.menu-wrap.open').getByRole('button',{name:'QEDraft file'}).click()
@@
-  await page.locator('#setupPanel').getByLabel('Page override').selectOption('1')
+  await page.locator('#setupPanel').getByLabel('Pages to change').selectOption('1')
```

**`tests/running-panel.browser.js`**

```diff
@@
-  const tabs=panel.getByRole('tablist',{name:'Pages to customize'})
-  assert.equal(await page.locator('#setupHint').textContent(),'Customize what appears at the top and bottom of printed pages.')
+  const tabs=panel.getByRole('tablist',{name:'First page or other pages'})
+  assert.equal(await page.locator('#setupHint').textContent(),'Choose what prints at the top and bottom of every page.')
@@
-  assert.equal(await panel.locator('.running-editing').textContent(),'Editing: Header — Centre')
+  assert.equal(await panel.locator('.running-editing').textContent(),'Writing in: Header, centre')
@@
-  await chip('Insert date').click()
+  await chip('Today’s date').click()
@@
-  assert.equal(await panel.locator('.running-editing').textContent(),'Editing: Footer — Right')
+  assert.equal(await panel.locator('.running-editing').textContent(),'Writing in: Footer, right')
@@
-  await panel.getByLabel('Top margin',{exact:true}).fill('0.5')
-  await panel.getByLabel('Bottom margin',{exact:true}).fill('0.4')
-  await panel.getByRole('switch',{name:'Header divider line',exact:true}).check()
-  await panel.getByRole('switch',{name:'Footer divider line',exact:true}).check()
+  await panel.getByLabel('From the top edge',{exact:true}).fill('0.5')
+  await panel.getByLabel('From the bottom edge',{exact:true}).fill('0.4')
+  await panel.getByRole('switch',{name:'Line under the header',exact:true}).check()
+  await panel.getByRole('switch',{name:'Line above the footer',exact:true}).check()
@@
-  await page.getByRole('button',{name:'Download as Word (.docx)',exact:true}).click()
+  await page.locator('.menu-wrap.open').getByRole('button',{name:'Word document',exact:true}).click()
@@
-  await page.getByRole('button',{name:'Download editable file (.qedraft)',exact:true}).click()
+  await page.locator('.menu-wrap.open').getByRole('button',{name:'QEDraft file',exact:true}).click()
```

**`tests/subquestions.browser.js`**

```diff
@@
-  await page.locator('#modalBody [name=columnGap]').fill('37')
+  // The dialog shows points. The page and the saved test have pixels.
+  await page.locator('#modalBody [name=columnGap]').fill('27.75')
@@
-  await page.locator('#modalBody [name=rowGap]').fill('30')
+  await page.locator('#modalBody [name=rowGap]').fill('22.5')
```

**`tests/teacher-answers.browser.js`**

```diff
@@
-    // The filter changes what is on screen, not what prints.
-    await page.getByLabel('Unanswered only').check()
-    const print=page.getByRole('button',{name:'Print incomplete key',exact:true})
+    // The filter changes what is on screen, not what prints.
+    await page.getByLabel('Only questions without an answer').check()
+    const print=page.getByRole('button',{name:'Print incomplete key',exact:true})
@@
-    await page.locator('#answerNote').getByText('Private. Included in editable backups. Excluded from student print and Word.').waitFor()
+    await page.locator('#answerNote').getByText('Only for you. It never prints with the test and is not in the Word document. A QEDraft file does have it.').waitFor()
@@
-    await act(page,'Duplicate question')
+    await act(page,'Make a copy')
@@
-    assert.doesNotMatch(await page.locator('.answer-list').textContent(),/SCHEME42/)
-    await page.getByLabel('Unanswered only').check()
-    assert.equal(await page.locator('.answer-rows > li:visible').count(),2)
+    assert.doesNotMatch(await page.locator('.answer-list').textContent(),/SCHEME42/)
+    await page.getByLabel('Only questions without an answer').check()
+    assert.equal(await page.locator('.answer-rows > li:visible').count(),2)
@@
-    await page.getByText('Includes private teacher data').first().waitFor()
+    await page.getByText('It has your private answers in it.').first().waitFor()
@@
-    await page.getByRole('button',{name:'Download editable file (.qedraft)',exact:true}).click()
+    await page.locator('.menu-wrap.open').getByRole('button',{name:'QEDraft file',exact:true}).click()
@@
-    await page.getByRole('button',{name:'Download as Word (.docx)'}).click()
+    await page.locator('.menu-wrap.open').getByRole('button',{name:'Word document'}).click()
```

**`tests/touch-targets.browser.js`**

```diff
@@
-    await check('Question options')
+    await check('More options')
```

**`tests/trig-headers.js`**

```diff
@@
-  const pageSelect=setup.getByLabel('Page override')
+  const pageSelect=setup.getByLabel('Pages to change')
@@
-  const divider=setup.getByLabel('Header divider on selected page')
+  const divider=setup.getByLabel('Header line on selected page')
```

**`tests/trig-layout.js`**

```diff
@@
-    const separators=page.getByLabel('Show column separators')
+    const separators=page.getByLabel('Lines between columns')
@@
-    const weight=page.getByLabel('Divider weight (px)')
-    await weight.fill('1')
+    const weight=page.getByLabel('Line thickness (pt)')
+    await weight.fill('0.75')
@@
-    const colour=page.getByLabel('Divider colour')
+    const colour=page.getByLabel('Line colour')
```

**`tests/trig_fixture.browser.js`**

```diff
@@
- await page.getByRole('button',{name:'Open a backup…',exact:true}).click()
+ await page.getByRole('button',{name:'Open a saved copy…',exact:true}).click()
@@
-.waitForEvent('download'); await page.locator('.top-actions').getByRole('button',{name:'Export',exact:true}).click(); await page.locator('.menu-wrap.open [data-action="export"
+.waitForEvent('download'); await page.locator('.top-actions').getByRole('button',{name:'Save a copy',exact:true}).click(); await page.locator('.menu-wrap.open [data-action="export"
@@
-waitForEvent('download'); await page.locator('.top-actions').getByRole('button',{name:'Export',exact:true}).click(); await page.locator('.menu-wrap.open [data-action="exportWord
+waitForEvent('download'); await page.locator('.top-actions').getByRole('button',{name:'Save a copy',exact:true}).click(); await page.locator('.menu-wrap.open [data-action="exportWord
```

**`tests/two-tabs.browser.js`**

```diff
@@
-      await page.getByRole('button',{name:'Download unreadable test'}).click()
+      await page.getByRole('button',{name:'Save the unread test to a file'}).click()
```

**`tests/usability.browser.js`**

```diff
@@
-  assert.equal(await page.getByRole('button',{name:'Try an example'}).isVisible(),true)
+  assert.equal(await page.getByRole('button',{name:'See an example test'}).isVisible(),true)
@@
-  assert.match(await page.locator('#setupHint').textContent(),/Turn fields on or off/)
+  assert.match(await page.locator('#setupHint').textContent(),/Tick a line to print it/)
@@
-  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Test mark total')
+  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'One answer line')
@@
-  assert.equal(await foreground(menu.getByRole('button',{name:'Reset workspace',exact:true})),'rgb(244, 241, 238)')
+  assert.equal(await foreground(menu.getByRole('button',{name:'Put the panels back',exact:true})),'rgb(244, 241, 238)')
```

**`tests/workspace-modes.browser.js`**

```diff
@@
-  assert.equal(await props.locator('[name=category]').isVisible(),false)
-  await props.getByText('Question options',{exact:true}).click()
-  assert(await props.locator('[name=category]').isVisible())
-  await props.locator('[name=category]').selectOption('Thinking')
-  await props.getByText('Question options',{exact:true}).click()
-  const widthBefore=(await outline.boundingBox()).width
+  assert.equal(await props.locator('[name=category]').isVisible(),false)
+  await props.getByText('More options',{exact:true}).click()
+  assert(await props.locator('[name=category]').isVisible())
+  await props.locator('[name=category]').selectOption('Thinking')
+  await props.getByText('More options',{exact:true}).click()
+  const widthBefore=(await outline.boundingBox()).width
@@
-  await page.getByRole('button',{name:'Restore side preview'}).click()
+  await page.getByRole('button',{name:'Leave full screen'}).click()
@@
-    assert.equal(await typography.getAttribute('aria-current'),'page')
-    assert.equal(await page.locator('#setupHeading').textContent(),'Typography')
-    assert.equal(await page.locator('#setupPanel').isVisible(),true)
+    assert.equal(await typography.getAttribute('aria-current'),'page')
+    assert.equal(await page.locator('#setupHeading').textContent(),'Fonts & text size')
+    assert.equal(await page.locator('#setupPanel').isVisible(),true)
@@
-    await page.locator('#assessmentSettingsMenu').click()
-    assert.equal(await page.locator('#setupHeading').textContent(),'Typography')
-    await page.locator('#backToQuestion').click()
+    await page.locator('#assessmentSettingsMenu').click()
+    assert.equal(await page.locator('#setupHeading').textContent(),'Fonts & text size')
+    await page.locator('#backToQuestion').click()
```

**`tests/workspace.browser.js`**

```diff
@@
-  await page.locator('#assessmentSettings').click()
-  await nav.getByRole('button',{name:'Test title'}).click()
-  await setup.getByRole('checkbox',{name:'Test title',exact:true}).check()
+  await page.locator('#assessmentSettings').click()
+  await nav.getByRole('button',{name:'Title, name & date'}).click()
+  await setup.getByRole('checkbox',{name:'Test title',exact:true}).check()
@@
-  await setup.getByRole('button',{name:'Save title template…'}).click()
+  await setup.getByRole('button',{name:'Save this title…'}).click()
@@
-  await setup.getByRole('button',{name:'Insert page number'}).click()
+  await setup.getByRole('button',{name:'Page number',exact:true}).click()
@@
-  await page.getByRole('menuitem',{name:'Duplicate question'}).click()
+  await page.getByRole('menuitem',{name:'Make a copy',exact:true}).click()
@@
-  await page.locator('#assessmentSettings').click()
-  await nav.getByRole('button',{name:'Test title'}).click()
-  assert.equal(await setup.getByRole('textbox',{name:'Test title text'}).inputValue(),'Quadratic expressions')
+  await page.locator('#assessmentSettings').click()
+  await nav.getByRole('button',{name:'Title, name & date'}).click()
+  assert.equal(await setup.getByRole('textbox',{name:'Test title text'}).inputValue(),'Quadratic expressions')
@@
-  assert.equal(await setup.getByLabel('Use a template').locator('option').count(),2)
+  assert.equal(await setup.locator('[name=savedDesign] option').count(),2)
```

### Do not touch

- Values that are saved: `Center`, `independent`, `equal`, `Blank`, `Lined`, the number of a mark format, and all `key` names of fields.
- The accessible name "Question rich-text editor". Many tests find the editor by it.

### Check

The gate, then by hand: read each menu aloud. Every entry should make sense to somebody who has never seen the app.

Tested files after this phase:

```text
b0278600e59e058ddf3831eafd84000e1964d604  answer-panel.js
8da2e2d21cfe3640b2397114ec4cfd4aa4453a0e  app.js
a79b9ef840c06a22bcf7fadc78eafd1770a995f8  authoring.js
43ed849f52d838228c7e70956040c595849b331e  graphics.js
9ac141a4429cf5de57e2c1d820fa6401b25f305f  index.html
b0602bb12566184eeb893d6393772f63640f28b2  library.js
7f1631a8a0083603a0b8cbc7a8c90e425f11cf60  mark-controls.js
7a99173d97d519b59ad0cc4b596ac8df438e839a  marks.test.js
38d77500ad19fcf51b88cda828a53dae0d2986ee  model.js
0cb50f0d428446b66f8879de8872c09d895ca71c  outline.js
74b9e9d9d87e78e218156de92d8824dc76f95d57  print-checks.test.js
16c5a9d6d631a32c5c2dfe01b53a185296db63e0  review-panel.js
15a328ae353dfdaffaba640a1ee9a10a75786825  review.js
0fed5c5494dd4ea9f33b4b99b5b2803f1ffca6c3  running-panel.js
3710cb5ca0c92e78c099c8e453e251c4cd891fca  setup-panels.js
ec77e9368ebaa196f3d5f58725e4116a3829d2f2  shortcuts.js
4688e1681176c6eed74b38fa754ebf9bcdabc3f8  styles.css
06b965142d57154500b92bb8f7c8dcc064bafa6c  tests/accessibility-forms.browser.js
fa3103ec4ba1ada4e8a98859ba1086a1036fe408  tests/assessment.browser.js
fbdf00b795841446de9d9b1db284035067cdd44d  tests/authoring-safety.browser.js
c86d60e46cf0efa8d0cd98d10732c762b9274f03  tests/authoring.browser.js
8e83b0c0b5721de02456ded20bb6165cf1be6067  tests/context-controls.browser.js
e70b5ce9cdb5ae39fda5030768889b38795d4e68  tests/errors.browser.js
36740fb837fe2bde655260d2996775dff9d22474  tests/first-session.browser.js
524936fcf36f5cdcf953bf973a5dc806316eb98e  tests/flow.browser.js
0fde2d102d1d84233eac1dd9591c7167241800ca  tests/fonts.browser.js
cf06744454e9936383227136102205a1473cd44b  tests/mark-display.browser.js
5f0b8100b4f412244da43df23856a661d10b31b7  tests/math-editor.browser.js
668751ed056d26136b929e2e6c9a612225da63c9  tests/math-exits.browser.js
7f8ef7d2f8ccc7647c394957ab2653f0abfba5d6  tests/organization.browser.js
e485088fab6b3c080d507219ef52cda9cc35d5c8  tests/output-integrity.browser.js
f29068d0faef1d0e9dc41a2bcfa9cd7e0286d4d1  tests/page-move.browser.js
f44df4b36e95260d3216bcf91041cf963ca1cefe  tests/plain-words.browser.js
cc49d5ea3b475bf57ab10c03e0d513797c691a83  tests/progress.browser.js
def2c783013c870bc1bcb4ac5e2765192efaffb0  tests/redesign.browser.js
ec7dd38a54b6e3ba91cce773d50a53f6a86d1709  tests/remote-pictures.browser.js
0c39d427ea970db592edfdda1fde7c2bb43d99f5  tests/review-safety.browser.js
a9f92663d4e299be4c8473c5e2b51ea1f7fb83dc  tests/running-overrides.browser.js
05b422dd7cd87592c94df0dd37a62fa7e1e890fe  tests/running-panel.browser.js
5f5d18d0ad7663a8bde3e9908af17dee9eecc51e  tests/subquestions.browser.js
32722a129efde4a565b3ab8931c226109cd63f33  tests/teacher-answers.browser.js
dbb62ce762d61f282dd8104ed8e74336277ac801  tests/text-size.browser.js
fcba259606fb12bf3b2fd7fb06a50bdbc068d9d8  tests/touch-targets.browser.js
285a5a00603c62d0f0294188ec31f3b99b9a9ff1  tests/trig-headers.js
900f23d4319917278bc60a4ee12eccf0ae930215  tests/trig-layout.js
ff247fccc78761ca62b1300729f05a6c04002c77  tests/trig_fixture.browser.js
27c97a29dd70b5665113f16b01877d215d595600  tests/two-tabs.browser.js
1ef58d69d2be5c6becab95dbc78bbacab10a55a6  tests/usability.browser.js
52c30fa22d2fa0d5b1f35199bfa612685ae9621e  tests/workspace-modes.browser.js
842135c1fb43ed639418b66404e9499513462eea  tests/workspace.browser.js
```

## Phase 4: A calm first session

**Goal.** Somebody who opens the app for the first time sees an empty question, three steps and no warnings. What a small test does not need yet stays out of sight until it is needed.

New: `tests/first-steps.browser.js`. Changed: `answer-panel.js`, `app.js`, `index.html`, `mark-controls.js`, `outline.js`, `question-order.js`, `styles.css`, `tests/authoring.browser.js`, `tests/mark-display.browser.js`, `tests/organization.browser.js`, `tests/redesign.browser.js`, `tests/usability.browser.js`, `tests/workspace-modes.browser.js`.

| Before | After |
| --- | --- |
| "Marks needed" and an amber 0 on a question nobody has written | Nothing. Once something is written: "No marks yet", in grey |
| The list shows "Main section" and "Empty question" in black | No section heading while there is one section without a name, and "Empty question" in grey |
| "Main section /" above the question | Nothing with one section |
| The arrows for the previous and next question, with one question | They appear with the second question |
| **+ Add** starts with "Question with parts" | It starts with **Question** |
| ··· beside the question | **More**, where there is room for the word |
| Below 1200 px Settings is a gear without a word, and Help is hidden in its menu | **Settings** has its word from 1000 px, and **Help** everywhere but on a phone |
| No guidance | A card **Your first test** with three steps that tick themselves off |

**The card.** It shows in the first question of the first test. It says that the work is saved by itself, and it goes away for good with the second question, with **Review & print** or with **Hide these steps**. That is remembered as `knowsSteps` in `qedraft.preferences.v1`. A teacher who already has tests never sees it. The example test does not change it.

### 4.1 One section without a name has no heading

`hasSections` says whether the sections of a test mean anything to the teacher.

**`question-order.js`**

```diff
@@
-    names.filter(name=>name===names[index]).length>1 ? `${names[index]} (section ${index+1})` : names[index]]))
-}
-/**
+    names.filter(name=>name===names[index]).length>1 ? `${names[index]} (section ${index+1})` : names[index]]))
+}
+// One section without a name is not worth mentioning.
+export const hasSections=assessment=>assessment.sections.length>1 || Boolean(assessment.sections[0]?.title?.trim())
+/**
@@
-  const simple=assessment.sections.length===1 && !assessment.sections[0].title?.trim()
+  const simple=!hasSections(assessment)
```

**`outline.js`**

```diff
@@
-import {formatMarks,markIssue,questionMarks} from './authoring.js'
+import {formatMarks,markIssue,questionMarks} from './authoring.js'
+import {emptyPrompt} from './review.js'
@@
-  return label.slice(0,75)||(question.children.length?'Question with parts':'Untitled question')
+  return label.slice(0,75)||(question.children.length?'Question with parts':'Empty question')
@@
-    }
-  })
-  if (!firstExpression) {container.textContent=shortRules(questionText(question,schema));return}
+    }
+  })
+  // Only a question with something in it gets the full weight of the list.
+  container.classList.toggle('waiting',emptyPrompt(question))
+  if (!firstExpression) {container.textContent=shortRules(questionText(question,schema));return}
@@
-  const focused=focusedControl(list)
+  const focused=focusedControl(list)
+  // One section without a name needs no heading, and then nothing could open it again once it is closed.
+  const headings=documentSections.length>1 || Boolean(documentSections[0]?.title?.trim())
@@
-    const closed=collapsedSections.has(section.id)&&!filter
+    const closed=headings&&collapsedSections.has(section.id)&&!filter
@@
-    part.append(heading)
+    if (headings) part.append(heading)
@@
-      const marks=element('small','',String(formatMarks(questionMarks(question).total)))
-      const issue=markIssue(question)
-      marks.title=issue||marks.textContent+' marks'
+      // A question nobody has written yet has nothing wrong with it.
+      const total=questionMarks(question).total,waiting=!total&&emptyPrompt(question)
+      const marks=element('small','',waiting?'':String(formatMarks(total)))
+      const issue=waiting?'':markIssue(question)
+      marks.title=waiting?'':issue||marks.textContent+' marks'
```

### 4.2 Marks

**`mark-controls.js`**

```diff
@@
-import {cleanMarkDisplay,formatMarks,markIssue,questionMarks} from './authoring.js'
+import {cleanMarkDisplay,formatMarks,markIssue,questionMarks} from './authoring.js'
+import {emptyPrompt} from './review.js'
@@
-  } else if (!total) text=question.unmarked ? 'No marks' : assigned ? 'Worth 0 marks' : 'Marks needed'
+  } else if (!total) text=question.unmarked ? 'No marks' : assigned ? 'Worth 0 marks' : emptyPrompt(question) ? '' : 'No marks yet'
```

**`answer-panel.js`**

```diff
@@
-        heading.append(element('strong','',row.reference),element('span','',row.marked?marksText(row.marks):row.unmarked?'No marks':'Marks needed'),button)
+        heading.append(element('strong','',row.reference),element('span','',row.marked?marksText(row.marks):row.unmarked?'No marks':'No marks yet'),button)
```

### 4.3 The steps, the menus and the words on buttons

**`index.html`**

```diff
@@
-        <div class="outline-search" id="outlineSearch" hidden><input id="questionFilter" type="search" placeholder="Find a question…" aria-label="Find a question"></div>
+        <div class="outline-search" id="outlineSearch" hidden><input id="questionFilter" type="search" placeholder="Find a question" aria-label="Find a question"></div>
@@
-"Add a question with parts, or a section" aria
+"Add a question or a section" aria
@@
-pop"><button id="addQuestionGroup
+pop"><button id="addPlainQuestion">Question</button><button id="addQuestionGroup
@@
-        <div id="outlineItems" class="outline-items" aria-label="Questions in this test"></div>
+        <div id="outlineItems" class="outline-items" role="group" aria-label="Questions in this test"></div>
@@
-question-navigation" role="group" aria
+question-navigation" id="questionNavigation" role="group" aria
@@
-question" aria-label="Question actions"><span class="sr-only">Question actions</span></button>
+question" aria-label="More question actions"><span class="header-action-label">More</span></button>
@@
-div>
-        </section>
-        <div id
+div>
+        </section>
+        <section id="firstSteps" class="first-steps" aria-labelledby="firstStepsHeading" hidden>
+          <header><h3 id="firstStepsHeading">Your first test</h3><p>It is saved by itself as you type.</p><button type="button" id="hideSteps">Hide these steps</button></header>
+          <ol>
+            <li data-step="write"><p><span class="sr-only" hidden>Done. </span><strong>Type a question</strong> above. The buttons over it add equations, pictures and tables.</p></li>
+            <li data-step="marks"><p><span class="sr-only" hidden>Done. </span><strong>Give it marks</strong> at the top, then choose <strong>Add question</strong> for the next one.</p></li>
+            <li data-step="print"><p><span class="sr-only" hidden>Done. </span><strong>Choose Review &amp; print</strong> when it is ready. You can print it or save it as a PDF.</p></li>
+          </ol>
+        </section>
+        <div id
```

**`app.js`**

```diff
@@
-import {indexQuestions,mainSection,moveInAssessment,numberIssues,pathAfter,planMove,shortLabel} from './question-order.js'
+import {emptyPrompt} from './review.js'
+import {hasSections,indexQuestions,mainSection,moveInAssessment,numberIssues,pathAfter,planMove,shortLabel} from './question-order.js'
@@
-  if (!review.active) editor.view.focus()
-}
-function refreshStats() {
+  if (!review.active) editor.view.focus()
+}
+// Three steps stand below the first question of somebody's first test. They go when a second question is added,
+// when Review & print is opened or when they are hidden, and they never come back.
+const knowSteps=()=>{if (!preferences.knowsSteps) rememberWorkspace({knowsSteps:true})}
+function showFirstSteps(positions) {
+  const [first,second]=positions
+  const own=!samples.has(active)
+  if (second && own) knowSteps()
+  $('firstSteps').hidden=!first || Boolean(second) || !own || Boolean(preferences.knowsSteps) ||
+    library.documents.some(item=>item!==active && !item.template)
+  if ($('firstSteps').hidden) return
+  const done={write:!emptyPrompt(first.question),marks:questionMarks(first.question).total>0}
+  for (const step of $('firstSteps').querySelectorAll('li')) {
+    const finished=Boolean(done[step.dataset.step])
+    step.classList.toggle('done',finished)
+    step.querySelector('.sr-only').hidden=!finished
+  }
+}
+$('hideSteps').onclick=()=>{
+  knowSteps()
+  refreshStats()
+  focusWriting()
+}
+function refreshStats() {
@@
-  $('questionTrail').textContent=root ? root.sectionName : ''
+  $('questionTrail').textContent=root && hasSections(active.assessment) ? root.sectionName : ''
@@
-  $('locateQuestion').disabled=index<0
+  $('locateQuestion').disabled=index<0
+  // With one question there is nowhere to go, and it is at the top of the page.
+  $('questionNavigation').hidden=$('locateQuestion').hidden=count<2
@@
-  $('addFirst').hidden=Boolean(current)
+  $('addFirst').hidden=Boolean(current)
+  showFirstSteps(positions)
@@
-  return marks.assigned?marksText(marks.total):question.unmarked?'No marks':question.children.length?'Total from parts':'Marks needed'
+  return marks.assigned?marksText(marks.total):question.unmarked?'No marks':question.children.length?'Total from parts':'Add marks'
@@
-  marks.setAttribute('aria-label',`${text}, edit marks for part ${label}`)
+  marks.setAttribute('aria-label',text==='Add marks'?`Add marks for part ${label}`:`${text}, edit marks for part ${label}`)
@@
-,element('p','',`${currentName(question.id)}, “${questionText(question)}”, will be deleted`+
+,element('p','',currentName(question.id)+(emptyPrompt(question)?'':`, “${questionText(question)}”,`)+' will be deleted'+
@@
-      library.questionBank.push({id:crypto.randomUUID(),title,question:cloneQuestion(question),...blockedPictures(question)})
-      saveLibraryChange()
-      refreshStats()
+      library.questionBank.push({id:crypto.randomUUID(),title,question:cloneQuestion(question),...blockedPictures(question)})
+      if (saveLibraryChange()) notify('Saved. You can find it under Question bank.')
+      refreshStats()
@@
-  print:()=>review.active ? review.print($('reviewPrint')) : review.open(),
+  print:()=>{
+    knowSteps()
+    return review.active ? review.print($('reviewPrint')) : review.open()
+  },
@@
-$('addQuestion').onclick=$('addFirst').onclick=()=>addQuestion()
+$('addQuestion').onclick=$('addFirst').onclick=()=>addQuestion()
+$('addPlainQuestion').onclick=()=>{closeMenus();addQuestion()}
```

**`styles.css`**

```diff
@@
-/* With no room for its own button, Help is in the settings menu. */
+/* Help always has its word. Only a phone has no room for it, and there it is in the settings menu. */
@@
-@media (min-width: 1200px) {
-  .top-actions > #helpButton { display: inline-flex; }
-  .settings-help-label { display: inline; }
-  .menu-pop #guideButton { display: none; }
-}
-.menu-pop button.assessment-settings-menu { display: none; }
+@media (min-width: 641px) {
+  .top-actions > #helpButton { display: inline-flex; }
+  .menu-pop #guideButton { display: none; }
+}
+/* Settings too, except where the bar has one line and the name of the test needs the room. */
+@media (min-width: 1000px), (min-width: 641px) and (max-width: 860px) {
+  .settings-help-label { display: inline; }
+}
+.menu-pop button.assessment-settings-menu { display: none; }
@@
-/* Finding a question and adding a group share one row. With too few questions to search, adding has it all. */
+/* Finding a question and adding one share a row. With too few questions to search, adding has it all. */
@@
--search input { display: block; width
+-search input { text-overflow: ellipsis; display: block; width
@@
-.outline-create .menu-trigger:hover { color: var(--text-primary); }
-.outline-search:not([hidden]) + .outline-create .more-label { display: none; }
+.outline-create .menu-trigger:hover { color: var(--text-primary); }
@@
-  -webkit-mask-image: linear-gradient(to left, transparent 2px, #000 16px);
-}
-.outline-equation-unit { display: inline-block; vertical-align: baseline; white-space: nowrap; }
+  -webkit-mask-image: linear-gradient(to left, transparent 2px, #000 16px);
+}
+.outline-label.waiting { color: var(--text-secondary); font-weight: var(--weight-regular); }
+.outline-equation-unit { display: inline-block; vertical-align: baseline; white-space: nowrap; }
@@
-#questionTrail { flex: 0 1 auto; min-width: 0; overflow: hidden; color: var(--text-secondary); font-size: var(--text-sm); text-overflow: ellipsis; white-space: nowrap; }
+#questionTrail { flex: 0 1 auto; min-width: 0; overflow: hidden; color: var(--text-secondary); font-size: var(--text-sm); text-overflow: ellipsis; white-space: nowrap; }
+#questionTrail:empty { display: none; }
@@
-  .question-header-actions button:has(.header-action-label) { padding: 0 9px; }
-}
-/* With the room, the marks move up beside the name and the header is one line. A warning needs its own. */
+  .question-header-actions button:has(.header-action-label) { padding: 0 9px; }
+}
+/* A test without sections has no name in front of the question, which leaves room for these words sooner. */
+@container question-panel (min-width: 66rem) {
+  .question-heading:has(#questionTrail:empty) ~ .question-header-actions {
+    & .header-action-label { display: inline; }
+    & button:has(.header-action-label) { padding: 0 9px; }
+  }
+}
+/* With the room, the marks move up beside the name and the header is one line. A warning needs its own. */
@@
-display: none; }
-
-/* Settings for
+display: none; }
+
+/* What to do, for somebody's first test */
+.first-steps { max-width: 44rem; margin: 2px var(--column-end) 10px var(--column-start); padding: 14px 20px 16px; border-radius: var(--radius-lg); background: var(--bg-panel); font-size: var(--text-sm); }
+.first-steps header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; margin-bottom: 10px; }
+.first-steps h3 { margin: 0; font-size: var(--text-base); font-weight: var(--weight-strong); }
+.first-steps header p { flex: 1 1 14rem; color: var(--text-secondary); }
+.first-steps ol { display: grid; gap: 10px; margin: 0; padding: 0; counter-reset: step; list-style: none; }
+.first-steps li { display: grid; grid-template-columns: 1.75rem minmax(0, 1fr); align-items: baseline; gap: 10px; counter-increment: step; }
+.first-steps li::before { content: counter(step); display: grid; place-items: center; width: 1.75rem; height: 1.75rem; border-radius: 50%; background: var(--bg-surface); box-shadow: var(--shadow-control); font-weight: var(--weight-strong); font-variant-numeric: tabular-nums; }
+.first-steps li.done::before { content: "✓" / ""; background: var(--accent-soft); color: var(--accent-ink); box-shadow: none; }
+.first-steps p { margin: 0; line-height: 1.5; }
+.first-steps button { min-height: var(--control-sm); margin: -4px -10px -4px 0; padding: 0 10px; color: var(--text-secondary); font-size: var(--text-sm); font-weight: var(--weight-medium); }
+.first-steps button:hover { color: var(--text-primary); }
+
+/* Settings for
```

### 4.4 The new test

**`tests/first-steps.browser.js`** (new file)

```js
// Somebody's first test: nothing looks wrong before they have begun, three steps say what to do, and what a small
// test does not need yet, such as sections and moving between questions, stays out of sight.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const act=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')
const visible=(page,selector)=>page.locator(selector).isVisible()
const done=page=>page.locator('#firstSteps li').evaluateAll(steps=>steps.map(step=>step.classList.contains('done')))
const rows=page=>page.locator('.outline-row').evaluateAll(nodes=>nodes.map(node=>[node.querySelector('.outline-label').textContent,node.querySelector('small').textContent]))
const notice=(page,text)=>page.locator('#appNotice').getByText(text,{exact:false}).waitFor()

const checks=[
  async()=>{ // The first screen has no warning, no zeros to put right and nothing that only a longer test needs
    const page=await start()
    assert.deepEqual(await rows(page),[['Empty question','']])
    assert.equal(await page.locator('.mark-warning:visible').count(),0)
    for (const selector of ['#propertyTotal','#checkStatus','.outline-section','#questionNavigation','#locateQuestion','#outlineSearch']) assert.equal(await visible(page,selector),false,selector)
    assert.equal(await page.locator('#questionTrail').textContent(),'')
    assert.equal(await page.locator('body').getByText('Main section').count(),0)
    assert.equal(await page.evaluate(()=>localStorage.getItem('qedraft.library.v1')),null,'looking saves nothing')
    // Marks are asked for once there is a question to give them to.
    await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
    await page.locator('#questionMarks').focus()
    assert.equal(await page.locator('#propertyTotal').textContent(),'No marks yet')
    await page.context().close()
  },
  async()=>{ // The steps tick themselves off, survive a reload, and go for good with the second question
    const page=await start()
    assert.deepEqual(await done(page),[false,false,false])
    await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
    assert.deepEqual(await done(page),[true,false,false])
    await page.locator('#questionMarks').fill('2')
    assert.deepEqual(await done(page),[true,true,false])
    assert.match(await page.locator('#firstSteps li').first().innerText(),/^Done\./,'a screen reader hears it too')
    await saved(page)
    await page.reload()
    await page.locator('#firstSteps').waitFor()
    assert.deepEqual(await done(page),[true,true,false])
    await page.locator('#addQuestion').click()
    assert.equal(await visible(page,'#firstSteps'),false)
    assert.equal(await visible(page,'#questionNavigation'),true)
    await act(page,'new')
    assert.equal(await page.locator('#questionStatus').textContent(),'1 question')
    assert.equal(await visible(page,'#firstSteps'),false)
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await visible(page,'#firstSteps'),false)
    await page.context().close()
  },
  async()=>{ // They can be hidden, and Review & print ends them as well. The example changes nothing
    const page=await start()
    await act(page,'sample')
    assert.equal(await visible(page,'#firstSteps'),false)
    await act(page,'new')
    assert.equal(await visible(page,'#firstSteps'),true)
    await page.locator('#hideSteps').click()
    assert.equal(await visible(page,'#firstSteps'),false)
    assert(await page.evaluate(()=>Boolean(document.activeElement.closest('#editor'))),'writing goes on')
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    assert.equal(await visible(page,'#firstSteps'),false)
    await page.context().close()
    const other=await start()
    await other.locator('#editor .ProseMirror').fill('What is 6 × 7?')
    await other.locator('#printBtn').click()
    await other.locator('#reviewPrint:enabled').waitFor()
    await other.locator('#backToWriting').click()
    await act(other,'new')
    assert.equal(await visible(other,'#firstSteps'),false)
    await other.context().close()
  },
  async()=>{ // Teachers who already have tests are not told how to begin
    const page=await start()
    for (const text of ['ONE','TWO']) {
      await page.locator('#editor .ProseMirror').fill(text)
      await saved(page)
      await act(page,'new')
    }
    await page.evaluate(()=>localStorage.removeItem('qedraft.preferences.v1'))
    await page.reload()
    await page.locator('#editor .ProseMirror').waitFor()
    await act(page,'new')
    assert.equal(await visible(page,'#firstSteps'),false)
    await page.context().close()
  },
  async()=>{ // Section names appear with the second section, and a closed section can never hide the only questions
    const page=await start()
    await page.locator('#editor .ProseMirror').fill('ALPHA')
    await page.locator('.outline-create .menu-trigger').click()
    await page.locator('#addSection').click()
    await page.locator('#modalBody [name=name]').fill('Part B')
    await page.locator('#modalApply').click()
    assert.deepEqual(await page.locator('.outline-section .section-name').allTextContents(),['Main section','Part B'])
    assert.equal(await page.locator('#questionTrail').textContent(),'Main section')
    await page.locator('.outline-section .section-toggle').first().click()
    assert.deepEqual(await rows(page),[])
    await page.locator('.toolbar [data-cmd=undo]').click()
    assert.equal(await page.locator('.outline-section').count(),0)
    assert.deepEqual((await rows(page)).map(([label])=>label),['ALPHA'])
    assert.equal(await page.locator('#questionTrail').textContent(),'')
    await page.context().close()
  },
  ...[[1366,768],[390,844]].map(([width,height])=>async()=>{ // Add in the list of questions adds a question, and writing goes on there
    const page=await start({viewport:{width,height}})
    await page.locator('#editor .ProseMirror').fill('ALPHA')
    const list=async()=>{if (width<951) await page.locator('[data-workspace-panel=outline]').click()}
    await list()
    const add=page.locator('.outline-create').getByRole('button',{name:'Add',exact:true})
    await add.click()
    await page.locator('#addPlainQuestion').click()
    await page.keyboard.type('BRAVO')
    await page.locator('#subquestionQuick').click()
    await page.keyboard.type('CHARLIE')
    await page.locator('#addQuestion').click()
    await page.keyboard.type('DELTA')
    await list()
    assert.deepEqual((await rows(page)).map(([label])=>label),['ALPHA','BRAVO','CHARLIE','DELTA'])
    // With the search beside it the button still says what it does.
    assert.equal(await visible(page,'#outlineSearch'),true)
    assert.equal(await add.locator('.more-label').isVisible(),true)
    await page.context().close()
  }),
  async()=>{ // A part offers its marks instead of asking for them
    const page=await start()
    await page.locator('#editor .ProseMirror').fill('ALPHA')
    await page.locator('#subquestionQuick').click()
    await page.keyboard.type('BRAVO')
    const marks=page.getByRole('button',{name:'Add marks for part a)',exact:true})
    assert.equal(await marks.textContent(),'Add marks')
    await marks.click()
    await page.keyboard.type('3')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('.part-marks:visible').textContent(),'3 marks')
    // Saving a question says where it went.
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Save to question bank…'}).click()
    await page.locator('#modalApply').click()
    await notice(page,'You can find it under Question bank.')
    await page.locator('#questionActions').click()
    await page.getByRole('menuitem',{name:'Delete question…'}).click()
    assert.equal(await page.locator('#modalBody').innerText(),'Question 1 part a, “BRAVO”, will be deleted. You can undo this.')
    await page.context().close()
  },
  async()=>{ // Settings and Help have their words wherever there is room, and Help is in the settings menu on a phone
    const page=await start()
    await page.locator('#docName').fill('Grade 10 mathematics: functions, trigonometry and exact values')
    for (const [width,size] of [641,768,860,861,951,999,1000,1024,1199,1200,1440].flatMap(width=>[[width,''],[width,'largest']])) {
      await page.setViewportSize({width,height:768})
      await page.evaluate(value=>{if (value) document.documentElement.dataset.textSize=value;else delete document.documentElement.dataset.textSize},size)
      assert.equal(await visible(page,'#helpButton'),true,`Help at ${width} ${size}`)
      assert.equal(await visible(page,'.settings-help-label'),width<=860 || width>=1000,`Settings at ${width} ${size}`)
      assert((await page.locator('#docName').boundingBox()).width>=72,`the name of the test at ${width} ${size}`)
      assert.equal(await page.evaluate(()=>{
        const bar=document.querySelector('.topbar').getBoundingClientRect()
        return [...document.querySelectorAll('.top-actions button')].filter(node=>node.checkVisibility()).every(node=>node.getBoundingClientRect().right<=bar.right && node.getBoundingClientRect().left>=bar.left)
      }),true,`${width} ${size} fits`)
    }
    await page.evaluate(()=>{delete document.documentElement.dataset.textSize})
    await page.setViewportSize({width:390,height:844})
    assert.equal(await visible(page,'#helpButton'),false)
    await page.locator('#appSettings').click()
    await page.locator('#guideButton').click()
    assert.equal(await page.getByRole('heading',{name:'Using QEDraft'}).isVisible(),true)
    await page.context().close()
  },
]
try {
  const queue=[...checks]
  await Promise.all(Array.from({length:3},async()=>{while (queue.length) await queue.shift()()}))
  assert.deepEqual(problems,[])
  console.log('A first test begins calmly, with three steps that go away for good.')
} finally {
  await browser.close()
}
```

### 4.5 Existing tests

They look for the new words, give the first section a name where the test is about sections, and hide parts instead of collapsing the main section.

**`tests/authoring.browser.js`**

```diff
@@
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
```

**`tests/mark-display.browser.js`**

```diff
@@
-  assert.equal(await page.locator('#questionFooter h3').allTextContents().then(values=>values.join('|')),'Structure|On the page')
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
-  const partMarks=page.getByRole('spinbutton',{name:'Marks for part a)',exact:true})
+  assert.equal(await page.locator('#questionFooter h3').allTextContents().then(values=>values.join('|')),'Structure|On the page')
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
+  const partMarks=page.getByRole('spinbutton',{name:'Marks for part a)',exact:true})
@@
-  await partMarks.press('Tab')
-  assert.equal(await page.getByRole('button',{name:/edit marks for part a\)$/}).textContent(),'5 marks')
-  assert.equal(await marks.inputValue(),'5')
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
-  await partMarks.fill('9')
-  await partMarks.press('Escape')
-  assert.equal(await page.getByRole('button',{name:/edit marks for part a\)$/}).textContent(),'5 marks')
-  assert.equal(await marks.inputValue(),'5')
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
-  await partMarks.fill('')
+  await partMarks.press('Tab')
+  assert.equal(await page.getByRole('button',{name:/marks for part a\)$/}).textContent(),'5 marks')
+  assert.equal(await marks.inputValue(),'5')
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
+  await partMarks.fill('9')
+  await partMarks.press('Escape')
+  assert.equal(await page.getByRole('button',{name:/marks for part a\)$/}).textContent(),'5 marks')
+  assert.equal(await marks.inputValue(),'5')
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
+  await partMarks.fill('')
@@
-  assert.equal(await page.getByRole('button',{name:/edit marks for part a\)$/}).textContent(),'3 marks')
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
-  await partMarks.fill('1')
+  assert.equal(await page.getByRole('button',{name:/marks for part a\)$/}).textContent(),'3 marks')
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
+  await partMarks.fill('1')
@@
-  assert.equal(await page.getByRole('button',{name:/edit marks for part a\)$/}).textContent(),'1 mark')
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
-  await partMarks.fill('5')
+  assert.equal(await page.getByRole('button',{name:/marks for part a\)$/}).textContent(),'1 mark')
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
+  await partMarks.fill('5')
@@
-  await outline.locator('.outline-row').last().getByRole('button',{name:'Untitled question',exact:true}).click()
-  await editor.fill('Find x.')
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
-  await partMarks.fill('4')
+  await outline.locator('.outline-row').last().getByRole('button',{name:'Empty question',exact:true}).click()
+  await editor.fill('Find x.')
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
+  await partMarks.fill('4')
@@
-  await page.getByRole('button',{name:/edit marks for part b\)$/}).click()
+  await page.getByRole('button',{name:/marks for part b\)$/}).click()
```

**`tests/organization.browser.js`**

```diff
@@
-    if (!await input.count()) await page.getByRole('button',{name:/edit marks for part b\)$/}).click()
+    if (!await input.count()) await page.getByRole('button',{name:/marks for part b\)$/}).click()
@@
-  assert.equal(await why.textContent(),'Marks needed')
+  assert.equal(await why.textContent(),'No marks yet')
```

**`tests/redesign.browser.js`**

```diff
@@
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
@@
-  await page.getByRole('button',{name:/edit marks for part b\)$/}).click()
+  await page.getByRole('button',{name:/marks for part b\)$/}).click()
```

**`tests/usability.browser.js`**

```diff
@@
-  await page.getByRole('button',{name:/edit marks for part a\)$/}).click()
+  await page.getByRole('button',{name:/marks for part a\)$/}).click()
```

**`tests/workspace-modes.browser.js`**

```diff
@@
-  await outline.getByRole('button',{name:'Collapse main section'}).click()
-  assert.equal(await outline.locator('.outline-row').count(),0)
-  await outline.getByRole('button',{name:'Expand main section'}).click()
-  assert((await outline.locator('.outline-row').count())>2)
+  const rows=outline.locator('.outline-row'),all=await rows.count()
+  await outline.getByRole('button',{name:'Hide parts'}).first().click()
+  assert.equal(await rows.count(),all-2)
+  await outline.getByRole('button',{name:'Show parts'}).click()
+  assert.equal(await rows.count(),all)
```

### Do not touch

- The sections themselves. A test still has one section without a name in its file. Only its heading is not drawn.
- The checks in Review & print. A question without marks is still listed there.
- `answer-print.js`. The printed answer key still says "Marks needed", because nothing that is printed changes in this plan.

### Check

The gate, then by hand in a private window: type a question, give it marks, press **Add question**. The steps tick themselves off and disappear.

Tested files after this phase:

```text
3b4f6c86b1d67f44425796bbc41979aca779ce88  answer-panel.js
cf7dc4117c90229b233a0a8aed9f6f562815c7f9  app.js
4c9a606504959ba8b5bb508726b82f292bc34cda  index.html
7df57460958543caedcb39cc4d785e1fc3f5aaa4  mark-controls.js
cc730c1c664a4e20e04acb403917640aad92b7ca  outline.js
8dcb51c361b789c43d40a9e0c6e9b81eff000590  question-order.js
7fff515dd0f79c3b58ba89fb882b234bbdd2ffc0  styles.css
4b7c0247e8f696aa496e1eca1dd93dba93ea9cef  tests/authoring.browser.js
8f42bb15a88f75115579d036b175ce4cd251cc51  tests/first-steps.browser.js
a530e1d783c1cab2c7f83760c7273cb623678f94  tests/mark-display.browser.js
fcb7762847902c6a4e016216f02141650ad81c22  tests/organization.browser.js
08bcfcdb45a332629d54fe6e8901cdb987cca7b3  tests/redesign.browser.js
41a2bca1ed040cec34d4d170c2599c2b5c593cff  tests/usability.browser.js
dd3e66cb662011b8bfe933423d6d4acca684bf4b  tests/workspace-modes.browser.js
```

## Phase 5: Test details that explain themselves

**Goal.** Somebody who opens **Test details** for the first time finds the title at once, sees what each choice does, and can undo everything with one button.

New: `tests/details.browser.js`. Changed: `app.js`, `index.html`, `running-panel.js`, `setup-panels.js`, `styles.css`, `subquestion-layout.js`, `test-name.js`, `tests/redesign.browser.js`, `tests/review-safety.browser.js`, `tests/running-panel.browser.js`, `tests/subquestions.browser.js`, `tests/usability.browser.js`.

| Before | After |
| --- | --- |
| **Restore previous settings** is the first button on every panel, even when nothing changed | **Undo changes** beside **Done**, only while something is different from when Test details was opened |
| The lines of the title are tall cards. The title itself is the fifth and below the fold | One row each. All eleven fit at 1440 × 900, and nine at 1366 × 768. A line that does not print shows only its name |
| "It prints without a title." without a button | **Add a title** ticks the line and puts the cursor in it |
| Formatting opens in every line, and alignment of Name and Date is in two places | **Style** opens size, bold and place. Name and Date have their place in one group, **How it looks** |
| "Classic", "Stacked", "Compact" | "Title in the centre", "Title in the centre, one line for each", "Everything at the left" |
| Templates: a stack of buttons under one sentence for all of them | Whole tests, Titles, Questions. Each says what it is for |
| "Writing in: Header, left" at the top and "Add:" lower down | "Add to the header, left:" in front of the buttons that add something |
| Three wide lists for numbering | One group, **Numbering**: Questions, Parts, Smaller parts |
| Done is one of several white buttons | Done is the main button |

**What is saved stays the same.** The layouts are still saved as `Classic`, `Stacked` and `Compact`, and the lines of the title keep their keys and their order.

### 5.1 One button that undoes the visit

`setupState` holds everything Test details can change, without the questions. `showSetupUndo` compares it with the state at the start of the visit. It runs after every change (`saveSoon`) and each time a panel opens.

**`app.js`**

```diff
@@
-  activeDirty=true
-  feedback.refresh()
-  clearTimeout(saveTimer)
+  activeDirty=true
+  feedback.refresh()
+  showSetupUndo()
+  clearTimeout(saveTimer)
@@
-let lastSetupSection='title'
+let lastSetupSection='title'
+// All that Test details can change. The questions are not part of it.
+const setupState=()=>JSON.stringify([{...active.assessment,sections:null},active.page])
+const showSetupUndo=()=>{$('undoSetup').hidden=!setupEditor || !setupSnapshot || setupState()===setupSnapshot.state}
@@
-    setupSnapshot={assessment:structuredClone(active.assessment),page:structuredClone(active.page)}
+    setupSnapshot={assessment:structuredClone(active.assessment),page:structuredClone(active.page),state:setupState()}
@@
-  const restore=element('button','secondary','Restore previous settings')
-  restore.type='button'
-  restore.onclick=()=>{
+  $('undoSetup').onclick=()=>{
@@
-  else disposeSetup=mountInstructionsPanel(panel)
+  else disposeSetup=mountInstructionsPanel(panel)
+  showSetupUndo()
```

**`index.html`**

```diff
@@
-button><button id="backToQuestion">Done</button></
+button><button id="undoSetup" title="Puts Test details back to how they were when you opened them" hidden>Undo changes</button><button id="backToQuestion" class="primary">Done</button></
```

### 5.2 The title, the templates and the hints

**`app.js`**

```diff
@@
-fileName,markField,num,plainMessage,showOption
+fileName,markField,num,bindDisclosure,plainMessage,showOption
@@
-    title:'Choose what prints at the top of the first page. Tick a line to print it, and use the arrows to move it.',
-    running:'Choose what prints at the top and bottom of every page.',
+    title:'Tick what should print at the top of the first page. The arrows change the order.',
+    running:'Prints at the top and bottom of every page. Click a box, then type or add something.',
@@
-    openSetupEditor(kind,variant)
-  }
-  panel.append(restore)
+    openSetupEditor(kind,variant)
+    $('backToQuestion').focus()
+    notify('Test details are back to how they were.')
+  }
@@
-  const pages=[
-    ['Start from a template…',actions.openTemplate],
-    ['Save this test as a template…',actions.saveTemplate],
-    ['Use a saved title…',()=>useHeading()],
-    ['Insert a saved question…',questionBankDialog],
-    ['Save this title…',saveHeading],
-    ['See an example test',actions.sample],
+  /** @type {[string,string,[string,()=>void][]][]} */
+  const kinds=[
+    ['Whole tests','A template is a test you start from again, with its title, instructions, paper and questions.',
+      [['Save this test as a template…',actions.saveTemplate],['Start from a template…',actions.openTemplate]]],
+    ['Titles','The lines at the top of the first page, such as the course, the title and the place for a name.',
+      [['Save this title…',saveHeading],['Use a saved title…',()=>useHeading()]]],
+    ['Questions','To keep a question for other tests, choose ··· beside it, then Save to question bank.',
+      [['Open the question bank…',questionBankDialog]]],
@@
-  for (const [label,run] of pages) {
-    const button=element('button','secondary template-action',label)
-    button.type='button'
-    button.onclick=run
-    panel.append(button)
+  for (const [name,about,buttons] of kinds) {
+    const group=element('fieldset','settings-group template-group')
+    const tools=element('div','modal-tools')
+    tools.append(...buttons.map(([label,onClick])=>actionButton({label,variant:'secondary',onClick})))
+    group.append(element('legend','',name),element('p','field-hint',about),tools)
+    panel.append(group)
@@
-  return note
-}
-function mountTitlePanel(panel) {
+  return note
+}
+const titlePlaces=[['Automatic','auto'],['Left','left'],['Centre','center'],['Right','right']]
+function mountTitlePanel(panel) {
@@
-  const match=testName.matchNote(()=>openSetupEditor('title'))
+  const match=testName.matchNote(()=>openSetupEditor('title'),()=>{
+    const row=list.querySelector('[data-key="assessmentTitle"]'),tick=row.querySelector('[name=enabled]')
+    if (!tick.checked) tick.click()
+    row.querySelector('[name=value]').focus()
+  })
@@
-  const layout=control(field('titleLayout','Title layout',design.layout,['Classic','Stacked','Compact']))
+  const layout=control(field('titleLayout','Title layout',design.layout,[['Title in the centre','Classic'],
+    ['Title in the centre, one line for each','Stacked'],['Everything at the left','Compact']]))
@@
-      const tools=element('div','title-field-heading')
-      const enabled=control({key:'enabled',label,type:'checkbox',value:item.enabled})
-      enabled.querySelector('input').onchange=event=>{item.enabled=event.target.checked;design.legacyPreface=false;applyTitleDesign(design);setDisabled()}
-      tools.append(enabled)
+      row.dataset.key=item.key
+      const tools=element('div','title-field-order')
+      const enabled=control({key:'enabled',label,type:'checkbox',value:item.enabled})
+      enabled.classList.add('title-field-name')
+      enabled.querySelector('input').onchange=event=>{item.enabled=event.target.checked;design.legacyPreface=false;applyTitleDesign(design);setDisabled()}
@@
-        button.setAttribute('aria-label',`Move ${label} ${direction}`)
+        button.setAttribute('aria-label',`Move ${label} ${direction}`)
+        button.title='Move '+direction
@@
-      const properties=element('div','title-field-values')
-      const value=item.key==
+      const value=item.key==
@@
-(field('value','Permission',item.value,[['
+(field('value','',item.value,[['
@@
-(field('value','Text',item.value))
+(field('value','',item.value))
+      value.classList.add('title-field-text')
@@
-      const alignment=control(field('alignment','Alignment',item.alignment,[['Default','auto'],['Left','left'],['Centre','center'],['Right','right']]))
+      const alignment=control(field('alignment','Where it prints',item.alignment,titlePlaces))
@@
-      const size=control(num('fieldSize','Size (pt)',item.size,6,72))
+      const size=control({...num('fieldSize','Size (pt)',item.size,6,72),placeholder:'Automatic'})
@@
-      const formatting=element('details','title-field-format')
-      formatting.append(element('summary','','Formatting'),alignment,size,bold)
-      properties.append(value,formatting)
+      const formatting=element('div','title-field-format')
+      // Where Name and Date go is chosen for the two together, below the list.
+      if (!['student','date'].includes(item.key)) formatting.append(alignment)
+      formatting.append(size,bold)
+      formatting.hidden=true
+      const style=element('button','title-field-style','Style')
+      style.type='button'
+      style.setAttribute('aria-label','Style of '+label)
+      bindDisclosure(style,formatting)
+      row.append(enabled,value,style,tools)
@@
-        properties.append(linked)
-      }
-      function setDisabled() {
-        properties.querySelectorAll('input,select').forEach(control=>{control.disabled=!item.enabled})
-        if (item.key==='marks' && item.linked) input.disabled=true
+        const total=element('div','title-field-total')
+        total.append(linked,pattern)
+        row.append(total)
+      }
+      row.append(formatting)
+      function setDisabled() {
+        row.classList.toggle('off',!item.enabled)
+        row.querySelectorAll('input:not([name=enabled]),select').forEach(control=>{control.disabled=!item.enabled})
+        if (item.key==='marks') {
+          if (item.linked) input.disabled=true
+          input.placeholder=item.linked?'Added up for you':''
+        }
@@
-      setDisabled()
-      row.append(tools,properties)
+      setDisabled()
@@
-  const sameLine=control({key:'courseWithTitle',label:'Print course code and title on the same line',type:'checkbox',value:design.courseWithTitle})
+  const sameLine=control({key:'courseWithTitle',label:'Course code and title on the same line',type:'checkbox',value:design.courseWithTitle})
@@
-    {key:'studentDateSameRow',label:'Place Name and Date on the same row',type:'checkbox',value:design.studentDateSameRow!==false},
-    field('studentAlignment','Name alignment',nameAndDate('student'),[['Default','auto'],['Left','left'],['Centre','center'],['Right','right']]),
-    field('dateAlignment','Date alignment',nameAndDate('date'),[['Default','auto'],['Left','left'],['Centre','center'],['Right','right']]),
+    {key:'studentDateSameRow',label:'Name and Date on the same line',type:'checkbox',value:design.studentDateSameRow!==false},
+    field('studentAlignment','Where Name prints',nameAndDate('student'),titlePlaces),
+    field('dateAlignment','Where Date prints',nameAndDate('date'),titlePlaces),
@@
-  const pattern=control(field('totalPattern','Total marks format',design.totalPattern||'Total marks: {total}',[
+  const pattern=control(field('totalPattern','How the total looks',design.totalPattern||'Total marks: {total}',[
@@
-  panel.append(coverNote(),match,layout,studentDate,sameLine,pattern,templateButtons,list)
+  const looks=element('fieldset','settings-group title-looks')
+  looks.append(element('legend','','How it looks'),layout,sameLine,studentDate)
+  panel.append(coverNote(),match,list,looks,templateButtons)
@@
-    heading:'Insert a saved question',label:'Saved question',key:'questionBank',applyLabel:'Insert question',
+    heading:'Question bank',label:'Saved question',key:'questionBank',applyLabel:'Insert question',
```

**`test-name.js`**

```diff
@@
-  function matchNote(refresh) {
+  function matchNote(refresh,addTitle) {
@@
-      }
+      }
+      if (!printed && unnamed(title)) {
+        const add=element('button','secondary','Add a title')
+        add.type='button'
+        add.onclick=addTitle
+        note.replaceChildren(element('p','','This test prints without a title.'),add)
+        return
+      }
```

### 5.3 Headers, numbering and the layout of parts

**`running-panel.js`**

```diff
@@
-    top.append(different,editing)
+    top.append(different)
@@
-    variables.append(element('span','running-variables-label','Add:'))
+    variables.append(editing)
@@
-      editing.textContent=`Writing in: ${first?'First page ':''}${region}, ${runningPositions[focusedIndex].toLowerCase()}`
+      editing.textContent=`Add to the ${first?'first page ':''}${region.toLowerCase()}, ${runningPositions[focusedIndex].toLowerCase()}:`
```

**`setup-panels.js`**

```diff
@@
-    const numbering=control(field('numbering','Question numbering',data.numbering,[
+    const numbering=control(field('numbering','Questions',data.numbering,[
@@
-    panel.append(numbering)
+    const group=element('fieldset','settings-group numbering-group')
+    group.append(element('legend','','Numbering'),numbering)
+    panel.append(group)
@@
-      [0,'Part numbering',[['a)  b)  c)','%a)'],['a.  b.  c.','%a.'],['(a)  (b)  (c)','(%a)']]],
-      [1,'Smaller part numbering',[['i)  ii)  iii)','%i)'],['i.  ii.  iii.','%i.'],['(i)  (ii)  (iii)','(%i)']]],
+      [0,'Parts',[['a)  b)  c)','%a)'],['a.  b.  c.','%a.'],['(a)  (b)  (c)','(%a)']]],
+      [1,'Smaller parts',[['i)  ii)  iii)','%i)'],['i.  ii.  iii.','%i.'],['(i)  (ii)  (iii)','(%i)']]],
@@
-      panel.append(setting)
+      group.append(setting)
@@
-    panel.append(element('h3','','How parts sit on the page'),presets)
+    panel.append(presets)
@@
-    panel.append(fields([{key:'assessmentInstructions',label:'Instructions printed before the questions',type:'textarea',value:readInstructions(data()).text}],true))
+    panel.append(fields([{key:'assessmentInstructions',label:'Instructions printed before the questions',type:'textarea',value:readInstructions(data()).text,
+      placeholder:'For example: Show all your work. Calculators are not permitted.'}],true))
```

**`subquestion-layout.js`**

```diff
@@
-  ['stacked','Stacked'],['two','Two columns'],['three','Three columns'],['four','Four columns'],
-  ['two-full','Two columns, then full width'],['full-two','Full width, then two columns'],['custom','Custom'],
+  ['stacked','One under another'],['two','Two columns'],['three','Three columns'],['four','Four columns'],
+  ['two-full','Two columns, then full width'],['full-two','Full width, then two columns'],['custom','Your own'],
```

### 5.4 Styles

In a narrow panel the words of a line go below its name.

**`styles.css`**

```diff
@@
-padding-inline: 14px; background: var(--bg-surface); box-shadow: var(--shadow-control); font-size: var(--text-sm); font-weight: var(--weight-medium); }
+padding-inline: 14px; font-size: var(--text-sm); font-weight: var(--weight-medium); }
+#setupPanel > .panel-heading button:not(.primary) { background: var(--bg-surface); box-shadow: var(--shadow-control); }
+#setupPanel > .panel-heading > div { gap: var(--space-2); }
@@
-.setup-form label:has(> textarea) { grid-column: 1 / -1; }
+.setup-form label:has(> textarea) { grid-column: 1 / -1; }
+.setup-form textarea[name] { min-height: 8.5rem; }
+/* Fields without a heading get the same card as the groups that have one. */
+.setup-form > .form-grid { padding: 18px; border-radius: var(--radius-lg); background: var(--bg-surface); box-shadow: var(--shadow-card); }
@@
-.title-field-list { display: grid; gap: 8px; }
-.title-field { padding: 10px 12px 12px 16px; border-radius: var(--radius-lg); background: var(--bg-surface); box-shadow: var(--shadow-card); }
-.title-field:has(.title-field-heading input:not(:checked)) { background: transparent; box-shadow: inset 0 0 0 1px var(--border-subtle); }
-.title-field-heading { display: flex; align-items: center; gap: 2px; }
-.setup-form .title-field-heading label { margin-right: auto; font-size: var(--text-base); font-weight: var(--weight-strong); }
-.title-field-heading button { display: inline-grid; place-items: center; min-width: var(--control-h); min-height: var(--control-h); padding: 0; color: var(--text
+/* Each line of the title is one row: its name, its words, how it looks and where it goes. */
+.title-field-list { padding: 4px 8px 4px 18px; border-radius: var(--radius-lg); background: var(--bg-surface); box-shadow: var(--shadow-card); }
+.title-field { display: grid; grid-template-columns: 13rem minmax(0, 1fr) auto auto; align-items: center; gap: 0 10px; padding-block: 3px; }
+.title-field + .title-field { border-top: 1px solid var(--border-subtle); }
+.setup-form .title-field-name { min-height: var(--control-h); font-size: var(--text-base); font-weight: var(--weight-medium); }
+.title-field.off .title-field-name { color: var(--text-secondary); font-weight: var(--weight-regular); }
+.title-field.off > :is(.title-field-text, .title-field-style, .title-field-total, .title-field-format) { display: none; }
+.setup-form .title-field-text :is(input, select) { min-height: var(--control-h); }
+.title-field button { min-height: var(--control-h); color: var(--text
@@
-.title-field-heading button:hover:not(:disabled) { color: var(--text-primary); }
-.title-field-values { display: flex; flex-wrap: wrap; align-items: end; gap: 10px var(--space-3); margin-top: 12px; }
-.title-field-values label:first-child { flex: 1 1 200px; }
-.title-field-values label:has([name="fieldSize"]) { width: 92px; }
-.title-field:has(.title-field-heading input:not(:checked)) .title-field-values { display: none; }
-.title-field-format { display: grid; flex: 0 0 auto; grid-template-columns: auto auto auto; align-items: end; gap: 10px; }
-.title-field-format summary { grid-column: 1 / -1; padding: 10px 0; color: var(--text-secondary); font-size: var(--text-sm); font-weight: var(--weight-medium); }
-.title-field-format[open] { flex: 1 1 100%; }
+.title-field button:hover:not(:disabled), .title-field-style[aria-expanded="true"] { color: var(--text-primary); }
+.title-field-style { padding-inline: 12px; font-size: var(--text-sm); font-weight: var(--weight-medium); }
+.title-field-style[aria-expanded="true"] { background: var(--accent-soft); }
+.title-field-order { display: flex; grid-column: 4; }
+.title-field-order button { display: inline-grid; place-items: center; min-width: var(--control-h); padding: 0; }
+.title-field > :is(.title-field-total, .title-field-format:not([hidden])) { display: flex; flex-wrap: wrap; grid-column: 2 / -1; align-items: end; gap: 10px var(--space-4); padding: 6px 0 12px; }
+.title-field-total { align-items: center !important; }
+.setup-form .title-field-total label:has(select) { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 9px; font-weight: var(--weight-regular); }
+.setup-form .title-field-total select { width: auto; max-width: 100%; min-height: var(--control-h); }
+.setup-form .title-field-format :is(select, [name="fieldSize"]) { width: 8.5rem; }
+.title-field-format label:has([name="bold"]) { min-height: var(--control-h); }
+.settings-group:is(.title-looks, .template-group, .numbering-group) { display: grid; gap: var(--space-3) var(--space-4); }
+.settings-group:is(.title-looks, .template-group, .numbering-group) > legend { margin: 0; }
+.title-looks label:has([name="studentDateSameRow"]) { grid-column: 1 / -1; }
+.numbering-group { grid-template-columns: repeat(auto-fit, minmax(min(100%, 12.5rem), 1fr)); }
+.numbering-group > legend { grid-column: 1 / -1; }
+@container question-panel (max-width: 44rem) {
+  .title-field { grid-template-columns: minmax(0, 1fr) auto auto; }
+  .title-field > :is(.title-field-name, .title-field-style, .title-field-order) { grid-row: 1; }
+  .title-field-order { grid-column: 3; }
+  .title-field > :is(.title-field-text, .title-field-total, .title-field-format:not([hidden])) { grid-column: 1 / -1; }
+  .title-field-text { padding-bottom: 8px; }
+}
@@
-.running-section-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); min-width: 0; }
+.running-section-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-2); min-width: 0; }
@@
-.running-editing { color: var(--text-secondary); font-size: var(--text-xs); white-space: nowrap; }
+.running-editing { flex: none; color: var(--text-secondary); font-size: var(--text-xs); white-space: nowrap; }
@@
-.running-variables { display: flex; align-items: center; gap: 6px; padding: 2px 2px 8px; overflow-x: auto; }
-.running-variables-label { flex: none; color: var(--text-secondary); font-size: var(--text-xs); }
+.running-variables { display: flex; align-items: center; gap: 6px; padding: 2px 2px 8px; overflow-x: auto; }
@@
-offset { display: inline-flex; align-items: center;
+offset { display: inline-flex; flex-wrap: wrap; align-items: center;
```

### 5.5 The new test

Do not name a suite `test-….js`. Node runs every file with such a name as a unit test, and `npm test` fails.

**`tests/details.browser.js`** (new file)

```js
// Test details for somebody who has never opened them: one short row for each line of the title, one button to undo
// everything, and templates that say what they are for.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
  return page
}
const panels=['title','instructions','running','layout','typography','markDisplay','defaults','templates']
const open=async(page,name='title')=>{
  await page.evaluate(()=>document.querySelector('#assessmentSettings').click())
  await page.evaluate(key=>document.querySelector(`.setup-navigation [data-assessment-editor=${key}]`).click(),name)
}
const row=(page,name)=>page.locator('.title-field').filter({has:page.getByRole('checkbox',{name,exact:true})})
const text=(page,name)=>page.getByRole('textbox',{name:name+' text',exact:true})
const undo=page=>page.locator('#undoSetup')
const printed=page=>page.locator('#printEditor')
const stored=page=>page.evaluate(()=>{
  const library=JSON.parse(localStorage.getItem('qedraft.library.v1'))
  return library.documents.find(item=>item.id===library.active)
})
const saved=page=>page.waitForFunction(()=>document.querySelector('#saveState').dataset.state==='saved')

const checks=[
  async()=>{ // Looking through every panel changes nothing, and offers nothing to undo
    const page=await start()
    await saved(page)
    const before=await stored(page)
    for (const name of panels) {
      await open(page,name)
      assert.equal(await undo(page).isVisible(),false,name)
      assert.equal(await page.getByRole('button',{name:'Restore previous settings'}).count(),0)
      assert.equal(await page.locator('#backToQuestion').textContent(),'Done')
    }
    await page.waitForTimeout(400)
    const after=await stored(page)
    assert.deepEqual([after.assessment,after.page],[before.assessment,before.page])
    await page.context().close()
  },
  async()=>{ // One button puts every panel back, and keeps the questions
    const page=await start()
    await saved(page)
    const before=await stored(page)
    await open(page)
    await row(page,'Date').getByRole('checkbox',{name:'Date',exact:true}).check()
    assert.equal(await undo(page).isVisible(),true)
    await open(page,'layout')
    assert.equal(await undo(page).isVisible(),true,'it follows from panel to panel')
    await page.locator('[name=paper]').selectOption('A4')
    await open(page,'typography')
    await page.locator('[name=size]').fill('14')
    await open(page,'running')
    await page.getByRole('switch',{name:'Show page numbers'}).check()
    await undo(page).click()
    assert.equal(await undo(page).isVisible(),false)
    assert.equal(await page.evaluate(()=>document.querySelector('#setupPanel').contains(document.activeElement)),true,'the keyboard stays in the panel')
    await page.locator('#appNotice').getByText('Test details are back to how they were.').waitFor()
    assert.equal(await page.getByRole('switch',{name:'Show page numbers'}).isChecked(),false,'the open panel shows it too')
    await saved(page)
    const after=await stored(page)
    assert.deepEqual([after.assessment,after.page],[before.assessment,before.page])
    // Changing something and changing it back leaves nothing to undo.
    await open(page,'layout')
    await page.locator('[name=paper]').selectOption('A4')
    assert.equal(await undo(page).isVisible(),true)
    await page.locator('[name=paper]').selectOption('Letter')
    assert.equal(await undo(page).isVisible(),false)
    await page.locator('[name=paper]').selectOption('Legal')
    await undo(page).click()
    assert.equal(await page.locator('[name=paper]').inputValue(),'Letter')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'backToQuestion')
    // It covers one visit. What was there on coming back is the new start.
    await page.locator('[name=paper]').selectOption('A4')
    await page.locator('#backToQuestion').click()
    assert.equal(await undo(page).isVisible(),false)
    await open(page,'layout')
    assert.equal(await undo(page).isVisible(),false)
    await page.context().close()
  },
  async()=>{ // A test without a title offers one, and the cursor is where the words go
    const page=await start()
    await open(page)
    const note=page.locator('.title-match')
    assert.equal(await note.locator('p').textContent(),'This test prints without a title.')
    await page.getByRole('button',{name:'Add a title'}).click()
    assert.equal(await row(page,'Test title').getByRole('checkbox',{name:'Test title',exact:true}).isChecked(),true)
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Test title text')
    await page.keyboard.type('Unit 3 quiz')
    await page.waitForFunction(()=>document.querySelector('#printEditor h1')?.textContent==='Unit 3 quiz')
    await note.getByRole('button',{name:'Rename the test to match'}).click()
    assert.equal(await page.locator('#docName').inputValue(),'Unit 3 quiz')
    assert.equal(await note.isVisible(),false)
    await page.context().close()
  },
  async()=>{ // Every line is one row that fits: ticked lines show their words, the others only their name
    const page=await start({viewport:{width:1440,height:900}})
    await open(page)
    const box=await page.locator('.title-field-list').boundingBox(),room=await page.locator('#setupContent').boundingBox()
    assert(box.y+box.height<=room.y+room.height+1,`the whole list is in view, ${box.y+box.height} in ${room.y+room.height}`)
    assert.equal(await page.locator('.title-field').count(),11)
    assert.equal(await text(page,'Student name').isVisible(),true)
    for (const name of ['Date','Course code','Test title','Teacher name']) {
      assert.equal(await text(page,name).isVisible(),false,name)
      assert.equal(await page.getByRole('button',{name:'Style of '+name,exact:true}).isVisible(),false,name)
      assert.equal(await page.getByRole('button',{name:`Move ${name} up`,exact:true}).isVisible(),true,name)
    }
    // The total is added up, and says so.
    assert.equal(await text(page,'Total marks').isDisabled(),true)
    assert.equal(await text(page,'Total marks').getAttribute('placeholder'),'Added up for you')
    await page.getByLabel('How the total looks').selectOption('{total} marks')
    await page.waitForFunction(()=>document.querySelector('#printEditor').textContent.includes('0 marks'))
    await page.getByRole('checkbox',{name:'Add up the marks for me'}).uncheck()
    await text(page,'Total marks').fill('25')
    await page.waitForFunction(()=>document.querySelector('#printEditor').textContent.includes('25 marks'))
    await page.context().close()
  },
  async()=>{ // How one line looks is behind Style. Name and Date share their places below the list
    const page=await start()
    await open(page)
    await row(page,'Subtitle').getByRole('checkbox',{name:'Subtitle',exact:true}).check()
    await text(page,'Subtitle').fill('Spring')
    const style=page.getByRole('button',{name:'Style of Subtitle',exact:true}),inside=row(page,'Subtitle').locator('.title-field-format')
    assert.equal(await inside.isVisible(),false)
    await style.click()
    assert.equal(await style.getAttribute('aria-expanded'),'true')
    await inside.getByLabel('Where it prints').selectOption('right')
    await inside.getByLabel('Size (pt)').fill('20')
    await inside.getByLabel('Bold').check()
    const line=printed(page).locator('p').filter({hasText:'Spring'})
    await page.waitForFunction(()=>[...document.querySelectorAll('#printEditor p')].some(node=>node.textContent==='Spring' && getComputedStyle(node).textAlign==='right'))
    assert.equal(await line.locator('strong').count(),1)
    await page.keyboard.press('Escape')
    assert.equal(await inside.isVisible(),false)
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Style of Subtitle')
    await page.getByRole('button',{name:'Style of Student name',exact:true}).click()
    assert.equal(await row(page,'Student name').getByLabel('Where it prints').count(),0)
    await row(page,'Date').getByRole('checkbox',{name:'Date',exact:true}).check()
    await page.getByLabel('Where Name prints').selectOption('right')
    await page.waitForFunction(()=>[...document.querySelectorAll('#printEditor p')].some(node=>node.textContent.startsWith('Name:') && getComputedStyle(node).textAlign==='right'))
    // The words of the layouts are new. What is saved is not.
    assert.deepEqual(await page.locator('[name=titleLayout] option').evaluateAll(items=>items.map(item=>item.value)),['Classic','Stacked','Compact'])
    await page.context().close()
  },
  async()=>{ // Templates say what each kind is for, and the header boxes say where a button adds something
    const page=await start()
    await open(page,'templates')
    assert.deepEqual(await page.locator('.template-group legend').allTextContents(),['Whole tests','Titles','Questions'])
    assert.equal(await page.locator('.template-group .field-hint').count(),3)
    for (const name of ['Save this test as a template…','Start from a template…','Save this title…','Use a saved title…','Open the question bank…'])
      assert.equal(await page.locator('#setupPanel').getByRole('button',{name,exact:true}).isVisible(),true,name)
    await page.getByRole('button',{name:'Open the question bank…'}).click()
    assert.equal(await page.locator('#modalTitle').textContent(),'Question bank','a panel is called what its button says')
    await page.keyboard.press('Escape')
    await open(page,'running')
    const where=page.locator('.running-editing')
    assert.equal(await where.textContent(),'Add to the header, left:')
    await page.locator('[aria-label="Footer right running text"]').click()
    assert.equal(await where.textContent(),'Add to the footer, right:')
    await page.getByRole('button',{name:'Page 1 of 4'}).click()
    await page.waitForFunction(()=>document.querySelector('#sheets .footer')?.textContent.includes('Page 1 of 1'))
    await open(page,'markDisplay')
    assert.deepEqual(await page.locator('.numbering-group label').evaluateAll(items=>items.map(item=>item.firstChild.data)),['Questions','Parts','Smaller parts'])
    await page.context().close()
  },
  async()=>{ // Nothing is cut off on a phone, in a narrow panel or with the largest letters
    const cut=[]
    for (const [options,size] of [[{viewport:{width:390,height:844},hasTouch:true},'standard'],[{viewport:{width:320,height:640},hasTouch:true},'largest'],[{viewport:{width:1024,height:768}},'largest']]) {
      const page=await start(options)
      await page.evaluate(value=>document.documentElement.dataset.textSize=value,size)
      for (const name of panels) {
        await open(page,name)
        const wide=await page.evaluate(()=>{
          const box=document.querySelector('#setupContent'),edge=box.getBoundingClientRect().right+1
          const scrolls=node=>{for (let at=node.parentElement;at!==box;at=at.parentElement) if (['auto','scroll'].includes(getComputedStyle(at).overflowX)) return true;return false}
          return [...box.querySelectorAll('button,input,select,textarea,legend,label')].filter(node=>node.checkVisibility() && node.getBoundingClientRect().right>edge && !scrolls(node))
            .map(node=>(node.getAttribute('aria-label')||node.name||node.textContent).slice(0,40))
        })
        if (wide.length) cut.push(`${name} at ${options.viewport.width}, ${size}: ${wide.join(', ')}`)
      }
      await page.context().close()
    }
    assert.deepEqual(cut,[])
  },
]
try {
  await Promise.all(checks.map(check=>check()))
  assert.deepEqual(problems,[])
  console.log(`${checks.length} checks of Test details passed.`)
} finally {
  await browser.close()
}
```

### 5.6 Existing tests

They look for the new words. Nothing they check becomes weaker.

**`tests/redesign.browser.js`**

```diff
@@
-  await page.getByLabel('Print course code and title on the same line').check()
+  await page.getByLabel('Course code and title on the same line').check()
@@
-  await page.getByLabel('Total marks format').selectOption('/{total} marks')
+  await page.getByLabel('How the total looks').selectOption('/{total} marks')
```

**`tests/review-safety.browser.js`**

```diff
@@
-    await panel.getByRole('button',{name:'Restore previous settings'}).click()
+    await page.getByRole('button',{name:'Undo changes'}).click()
```

**`tests/running-panel.browser.js`**

```diff
@@
-  assert.equal(await page.locator('#setupHint').textContent(),'Choose what prints at the top and bottom of every page.')
+  assert.equal(await page.locator('#setupHint').textContent(),'Prints at the top and bottom of every page. Click a box, then type or add something.')
@@
-  assert.equal(await panel.locator('.running-editing').textContent(),'Writing in: Header, centre')
+  assert.equal(await panel.locator('.running-editing').textContent(),'Add to the header, centre:')
@@
-  assert.equal(await panel.locator('.running-editing').textContent(),'Writing in: Footer, right')
+  assert.equal(await panel.locator('.running-editing').textContent(),'Add to the footer, right:')
```

**`tests/subquestions.browser.js`**

```diff
@@
-  await preset('Stacked')
+  await preset('One under another')
@@
-  await preset('Custom')
+  await preset('Your own')
```

**`tests/usability.browser.js`**

```diff
@@
-  assert.match(await page.locator('#setupHint').textContent(),/Tick a line to print it/)
+  assert.match(await page.locator('#setupHint').textContent(),/Tick what should print/)
```

### Do not touch

- `applyStudentDate` does not set `design.legacyPreface=false`. All other changes to the title do. Tests from before December 2026 depend on it.
- The headers panel puts the cursor in its first box when it opens. That is why the focus is not on **Done** after undoing there.

### Check

The gate, then by hand: open **Test details**, press **Add a title**, type, change the paper, press **Undo changes**. The title and the paper are as before, and the button is gone.

Tested files after this phase:

```text
4a8b8cd1e21b2d256450ab5b20b9253e5e8959c4  app.js
060ae64dc46f5935fa5505962879d8404d7994de  index.html
a117b5c3ddb78ada125ba35a4ce645f04466a2a0  running-panel.js
7f20779acf4802244d859a988a4bad36493bf940  setup-panels.js
c4607ccff84a6e92be333a0708cbee86acdfe2ef  styles.css
2befad48ccc160deb5695669590b2098a28750b3  subquestion-layout.js
e50178a77cbe5955ae7396f13744e65b54f47d59  test-name.js
a264def9f3dffc1d67b069b68960e3be1fb992da  tests/details.browser.js
03051bc0ef07241e00d905029da0fd77b313e03c  tests/redesign.browser.js
c6ae5f1e7efdd006ab75965c04b74bbdd93f0e6d  tests/review-safety.browser.js
b4c91f042c4dc0a39af3d01c7afefb797dc63948  tests/running-panel.browser.js
7216be47582922274e98fd75e64bda2354023adb  tests/subquestions.browser.js
0a9cbce3a4cdcaabe0b7f4219eedb741679e5056  tests/usability.browser.js
```

## Phase 6: Reviewing, saving and pictures

**Goal.** Finishing a test takes one look and one press: print, what to check, then the copies. A saved file says where it is.

New: `tests/saving-review.browser.js`. Changed: `answer-panel.js`, `app.js`, `components.css`, `find.js`, `index.html`, `library.js`, `styles.css`, `tests/context-controls.browser.js`, `tests/find.browser.js`, `tests/first-session.browser.js`, `tests/flow.browser.js`, `tests/math-editor.browser.js`, `tests/math-exits.browser.js`, `tests/redesign.browser.js`, `tests/teacher-answers.browser.js`.

| Before | After |
| --- | --- |
| Review shows the copies first. On a laptop the checks start below the middle of the screen. | **Print**, the hint, **Checks before printing**, then **Save a copy** |
| "Back to writing" breaks over two lines, and the buttons jump when "Preparing…" becomes "Print" | One line, and nothing moves |
| Saving a QEDraft file says nothing | "QEDraft file saved. Look in your Downloads folder. To open it again, choose My tests, then Open a saved copy." In a dialog it stands under the button |
| The width of a picture is typed in inches | **Size**: Small, Medium, Large, Full width. The exact width is still in **Picture options…** |
| A picture has an "Alignment" above the writing and a "Position" in its options | **Position** in both |
| **Replace all** is the main button of Find and replace | **Done** is. **Replace all** stands beside **Replace** |
| **LaTeX source** is always in the equation bar | It is behind **···**, and "LaTeX equation" has its own place at the end of **Insert** |
| The answer key offers **Print incomplete key** before anything has been answered, and nothing prints when it is pressed | No print buttons until there is an answer |

### 6.1 Review

The copies leave `#reviewActions` and come after the checks. `.menu-wrap` needs its button as the first child, so the heading "Save a copy" stands outside it. At 900 px and below, the copies are a menu beside **Print**.

**`index.html`**

```diff
@@
-            <button type="button" id="equationKeyboard" aria-pressed="false">On-screen keyboard</button>
+            <button type="button" id="equationKeyboard" aria-pressed="false">On-screen keyboard</button>
+            <button type="button" id="equationSource" aria-pressed="false">LaTeX source</button>
@@
-the test</button><button data-action
+the test</button>
+            <p class="menu-label">Equations</p>
+            <button data-action
@@
-type="button" id="equationSource" aria-pressed="false">LaTeX source</button><button type="button" id="equationOptions"
+type="button" id="equationOptions"
@@
-        <section id="reviewActions" class="review-actions" hidden aria-label="Print and download">
+        <section id="reviewActions" class="review-actions" hidden aria-label="Print">
@@
-"status"></span>
-          <div class="menu-wrap review-more"><button class="menu-trigger" id="reviewMore">Save a copy</button><div class="menu-pop">
-            <button id="reviewPdf" aria-describedby="reviewPdfNote">PDF…</button><p id="reviewPdfNote" class="menu-note">Choose Save as PDF in the print window</p>
-            <button data-action="exportWord" aria-describedby="reviewWordNote reviewWordLimits">Word document</button><p id="reviewWordNote" class="menu-note">You can change it in Word. Page breaks may move.</p><p id="reviewWordLimits" class="menu-note word-limits" hidden></p>
-            <button data-action="export" aria-describedby="backupPrivate">QEDraft file</button><p id="backupPrivate" class="menu-note">Opens again in QEDraft, on any computer. It has your private answers in it.</p>
-          </div></div>
+"status"></span>
@@
-button></details>
+button></details>
+        <div class="review-copies"><h3>Save a copy</h3><div class="menu-wrap review-more"><button class="menu-trigger" id="reviewMore">Save a copy</button><div class="menu-pop">
+          <button id="reviewPdf" aria-describedby="reviewPdfNote">PDF…</button><p id="reviewPdfNote" class="menu-note">The exact pages, to send or to print later. Choose Save as PDF in the print window.</p>
+          <button data-action="exportWord" aria-describedby="reviewWordNote reviewWordLimits">Word document</button><p id="reviewWordNote" class="menu-note">You can change it in Word. Page breaks may move.</p><p id="reviewWordLimits" class="menu-note word-limits" hidden></p>
+          <button data-action="export" aria-describedby="backupPrivate">QEDraft file</button><p id="backupPrivate" class="menu-note">Opens again in QEDraft, on any computer. It has your private answers in it.</p>
+        </div></div></div>
```

**`styles.css`**

```diff
@@
-.review-actions > .primary { min-width: 80px; margin-left: auto; border-radius: var(--radius-pill); }
-.review-more .menu-pop { right: 0; left: auto; width: min(290px, calc(100vw - 24px)); }
+.review-actions > .primary { min-width: 80px; margin-left: auto; border-radius: var(--radius-pill); }
+.preview-panel:not(.reviewing) .review-copies { display: none; }
+.review-more .menu-pop { right: 0; left: auto; width: min(290px, calc(100vw - 24px)); }
+.review-copies > h3 { margin: 0 0 2px; font-size: var(--text-sm); font-weight: var(--weight-strong); }
@@
-  .preview-panel.reviewing .preview-heading { display: none; }
+  .preview-panel.reviewing .preview-heading { display: none; }
+  /* The copies are a menu beside Print, and everything else has a line of its own. */
+  .preview-panel.reviewing .review-side { display: flex; flex-wrap: wrap; align-items: center; }
+  .preview-panel.reviewing .review-side > :not(.review-actions, .review-copies) { flex: 1 0 100%; order: 1; }
+  .preview-panel.reviewing .review-actions { flex: 1 0 auto; padding-right: 8px; }
+  .review-copies { padding-right: 12px; }
+  .review-copies > h3 { display: none; }
+}
+/* On a phone the three buttons keep to one line, so the page has at least half of the screen. */
+@media (max-width: 480px) {
+  .review-actions, .review-copies { padding-inline: 8px; }
+  .review-actions > button, .review-more > .menu-trigger { padding-inline: 10px; }
+  .review-actions > .primary { min-width: 64px; }
+  /* "Preparing…" needs that room for a moment. A second line would leave the page fitted to a smaller space. */
+  .review-actions[aria-busy="true"] ~ .review-copies { display: none; }
@@
-  .preview-panel.reviewing .review-actions > button { flex: 1; }
-  .preview-panel.reviewing .review-actions > .primary { margin: 0; }
-  .preview-panel.reviewing .review-more { flex-basis: 100%; }
+  .preview-panel.reviewing .review-actions > button { flex: 1 0 auto; white-space: nowrap; }
+  /* Wide enough for "Preparing…", so nothing moves when that becomes "Print". */
+  .preview-panel.reviewing .review-actions > .primary { flex-basis: 7.5rem; margin: 0; }
+  .preview-panel.reviewing .review-note { padding-inline: 16px; }
+  .review-copies { margin: 4px 16px 0; padding: 14px 0; border-top: 1px solid var(--border-subtle); }
@@
-static; width: auto; padding: 4px 0; background
+static; width: auto; margin-inline: -10px; padding: 4px 0; background
```

**`components.css`**

```diff
@@
-.menu-note { margin: 0; padding: 0 10px 6px; color: var(--text-secondary); font-size: var(--text-xs); line-height: 1.45; }
+.menu-note { margin: 0; padding: 0 10px 6px; color: var(--text-secondary); font-size: var(--text-xs); line-height: 1.45; text-wrap: pretty; }
```

### 6.2 A saved file says where it is

`downloadEditable` takes a function that shows the message. Without one it uses the notice. An open dialog covers the notice, so `saveCopyHere` puts the message in the dialog.

**`library.js`**

```diff
@@
-  saveLibraryChange,questionText,marksText,
+  saveLibraryChange,questionText,marksText,notify,
@@
-  function downloadEditable() {
-    const save=()=>downloadFile(nativeFile(getDocument()),fileName(getDocument().title,'.qedraft'))
+  // The browser decides where the file goes, and that is nearly always Downloads. `say` is for an open dialog, which would cover the notice.
+  function downloadEditable(say=message=>notify(message,null,10000)) {
+    const save=()=>{
+      downloadFile(nativeFile(getDocument()),fileName(getDocument().title,'.qedraft'))
+      say('QEDraft file saved. Look in your Downloads folder. To open it again, choose My tests, then Open a saved copy.')
+    }
```

**`app.js`**

```diff
@@
-import {categories,cleanPrintStyle,fonts,titleSpecs} from './model.js'
+import {categories,cleanPrintStyle,fonts,pageSizes,titleSpecs} from './model.js'
@@
-true)},'Move')
-}
-function refreshSelectionTools
+true)},'Move')
+}
+// A new picture is Medium. The widest is as wide as the text on this paper.
+function pictureSizes() {
+  const {paper,orientation,left,right}=active.page
+  const [short,long]=pageSizes[paper]
+  return [['Small',160],['Medium',320],['Large',480],['Full width',(orientation==='Landscape'?long:short)-left-right]].map(([name,width])=>[name,String(Math.round(+width))])
+}
+function refreshSelectionTools
@@
-        const key=image?'width':'height'
-        const size=control(num(key,image?'Width (inches)':'Height (inches)','',image ? .25 : .13,image ? 12.5 : 8,'any'))
-        size.querySelector('input').oninput=event=>{
-          if (event.target.value&&event.target.validity.valid)
-            editor.commands.updateAttributes(type,{[key]:Number(event.target.value)*96})
+        const size=control(image?field('width','Size','',[]):num('height','Height (inches)','',.13,8,'any'))
+        const input=size.querySelector('input,select')
+        if (image) input.onchange=()=>editor.commands.updateAttributes('image',{width:Number(input.value)})
+        else input.oninput=()=>{
+          if (input.value&&input.validity.valid) editor.commands.updateAttributes('workingSpace',{height:Number(input.value)*96})
@@
-        const setting=control(field(name,image?'Alignment':'Style','',options))
+        const setting=control(field(name,image?'Position':'Style','',options))
@@
-    input.value=['width','height'].includes(input.name)?+((value??320)/96).toFixed(3):value
+    if (input.name==='width') {
+      const width=Math.round(value??320)
+      input.replaceChildren(...pictureSizes().map(size=>option(...size)))
+      showOption(input,String(width),+(width/96).toFixed(2)+' inches')
+    } else input.value=input.name==='height'?+((value??320)/96).toFixed(3):value
@@
-  saveLibraryChange,questionText,marksText,
+  saveLibraryChange,questionText,marksText,notify,
@@
-  },button)
-}
-$('saveState').onclick=()=>{
+  },button)
+}
+// Saves a copy from inside a dialog, and says there where the file went.
+function saveCopyHere() {
+  const status=element('p','field-hint')
+  status.setAttribute('role','status')
+  return [actionButton({label:'Save a copy to this computer',variant:'secondary',onClick:()=>downloadEditable(message=>{status.textContent=message})}),status]
+}
+$('saveState').onclick=()=>{
@@
-    element('p','','To be safe, save a copy. It is a file that opens again in QEDraft.'))
-  const backup=element('button','','Save a copy to this computer')
-  backup.type='button'
-  backup.onclick=downloadEditable
-  body.append(backup)
+    element('p','','To be safe, save a copy. It is a file that opens again in QEDraft.'),...saveCopyHere())
@@
-    const backup=element('button','','Save a copy to this computer')
-    backup.type='button'
-    backup.onclick=downloadEditable
-    body.append(element('p','','Nothing is lost, and your test is still open. Try again, or save a copy that opens in QEDraft.'),backup)
+    body.append(element('p','','Nothing is lost, and your test is still open. Try again, or save a copy that opens in QEDraft.'),...saveCopyHere())
```

The rest of `app.js` in this phase is the sizes of pictures. They are 160, 320 and 480 px, and the width of the text on this paper. A new picture is 320 px wide, as before.

### 6.3 Find and replace, and the answer key

**`find.js`**

```diff
@@
-import {$,element,field,fields} from './dom.js'
+import {element,field,fields} from './dom.js'
@@
-    const steps=[button('Previous',()=>go(current-1)),button('Next',()=>go(current+1)),button('Replace',replaceOne)]
+    const steps=[button('Previous',()=>go(current-1)),button('Next',()=>go(current+1)),button('Replace',replaceOne)]
+    const everywhere=button('Replace all',replaceAll)
@@
-      for (const step of steps) step.disabled=!matches.length
-      const apply=$('modalApply')
-      apply.disabled=!matches.length
-      apply.textContent=matches.length ? (dialogValue('replace')?'Replace all ':'Remove all ')+matches.length : 'Replace all'
+      for (const step of [...steps,everywhere]) step.disabled=!matches.length
+      everywhere.textContent=matches.length ? (dialogValue('replace')?'Replace all ':'Remove all ')+matches.length : 'Replace all'
@@
-      else render('Replaced. No more matches.')
-    }
-    const find=content.querySelector('[name=find]')
+      else render('Replaced. No more matches.')
+    }
+    function replaceAll() {
+      const message=`Replaced ${summary()}. Undo reverses them together.`
+      contentChanged(replaceMatches(getAssessment(),matches,dialogValue('replace')))
+      search()
+      current=0
+      render(message)
+      find.focus()
+    }
+    const find=content.querySelector('[name=find]')
@@
-    openDialog('Find and replace',content,()=>{
-      if (!matches.length) return false
-      const message=`Replaced ${summary()}. Undo reverses them together.`
-      contentChanged(replaceMatches(getAssessment(),matches,dialogValue('replace')))
-      search()
-      current=0
-      render(message)
-      return false
-    },'Replace all')
+    openDialog('Find and replace',content,()=>{},'Done')
```

**`answer-panel.js`**

```diff
@@
-  function printControls({rows,total,answered},addFirst) {
+  function printControls({rows,total,answered}) {
@@
-    const send=event=>{
-      if (!answered) {addFirst.focus();return}
+    const send=event=>{
@@
-    else show('Write an answer to print a key.',true)
+    else {
+      for (const button of buttons) button.hidden=true
+      show('Once there is an answer, you can print the key here.',false)
+    }
@@
-      const printing=rows.length ? printControls(answerKey,addFirst) : null
+      const printing=rows.length ? printControls(answerKey) : null
```

### 6.4 The new test

**`tests/saving-review.browser.js`** (new file)

```js
// Finishing a test: what to check comes before the copies, a saved file says where it is, pictures come in sizes,
// and nothing in a dialog looks more important than it is.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  await page.locator('#editor .ProseMirror').fill('What is 6 × 7?')
  return page
}
const act=(page,action)=>page.evaluate(name=>document.querySelector(`[data-action="${name}"]`).click(),action)
const review=async page=>{
  await page.locator('#printBtn').click()
  await page.locator('#reviewPrint:enabled').waitFor()
}
const top=(page,selector)=>page.locator(selector).evaluate(node=>node.getBoundingClientRect().top)
const where='Look in your Downloads folder. To open it again, choose My tests, then Open a saved copy.'

const checks=[
  async()=>{ // Print, what it asks, what to check, and only then the copies. No button breaks over two lines
    const page=await start()
    await review(page)
    const order=await Promise.all(['#reviewPrint','#printInstructions','#reviewSummaryHeading','.review-copies h3','#reviewPdf'].map(selector=>top(page,selector)))
    assert.deepEqual(order,[...order].sort((a,b)=>a-b))
    for (const id of ['backToWriting','reviewPrint']) {
      const [height,line]=await page.locator('#'+id).evaluate(node=>{
        const range=document.createRange()
        range.selectNodeContents(node)
        return [range.getBoundingClientRect().height,parseFloat(getComputedStyle(node).fontSize)]
      })
      assert(height<line*2,`${id} is one line, ${height}`)
    }
    // The first thing to check is on the screen without scrolling.
    const fix=await page.locator('.review-row').first().boundingBox()
    assert(fix.y+fix.height<768)
    assert.deepEqual(await page.locator('.review-more .menu-pop > button').allTextContents(),['PDF…','Word document','QEDraft file'])
    // Outside Review the copies are only in the menu at the top.
    await page.locator('#backToWriting').click()
    await page.locator('#previewToggle').click()
    assert.equal(await page.locator('.review-copies').isVisible(),false)
    await page.context().close()
  },
  async()=>{ // A phone keeps the three buttons on one line, and the copies are a menu
    const page=await start({viewport:{width:375,height:740},hasTouch:true})
    await review(page)
    const tops=await Promise.all(['#backToWriting','#reviewPrint','#reviewMore'].map(selector=>top(page,selector)))
    assert.equal(new Set(tops.map(Math.round)).size,1,tops.join())
    assert.equal(await page.locator('.review-copies h3').isVisible(),false)
    await page.locator('#reviewMore').click()
    assert.equal(await page.locator('#reviewPdf').isVisible(),true)
    await page.context().close()
  },
  async()=>{ // A saved file says where to look and how to open it, also inside a dialog
    const page=await start()
    let pending=page.waitForEvent('download')
    await act(page,'export')
    assert.match((await pending).suggestedFilename(),/\.qedraft$/)
    await page.locator('#appNotice').getByText(where,{exact:false}).waitFor()
    await page.locator('#saveState').click()
    pending=page.waitForEvent('download')
    await page.locator('#modalBody').getByRole('button',{name:'Save a copy to this computer'}).click()
    await pending
    await page.locator('#modalBody').getByText(where,{exact:false}).waitFor()
    await page.context().close()
  },
  async()=>{ // Pictures come in four sizes. Any other width is shown as it is, and the exact one is in the options
    const page=await start()
    const editor=page.locator('#editor .ProseMirror'),image=editor.locator('img'),tools=page.locator('#selectionTools')
    const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l94AAAAASUVORK5CYII=','base64')
    await page.evaluate(()=>document.querySelector('[data-action=image]').click())
    await page.locator('#fileInput').setInputFiles({name:'dot.png',mimeType:'image/png',buffer:pixel})
    await image.click()
    const size=tools.getByLabel('Size'),chosen=()=>size.evaluate(list=>list.selectedOptions[0].text)
    assert.deepEqual(await size.locator('option').allTextContents(),['Small','Medium','Large','Full width'])
    assert.equal(await chosen(),'Medium')
    for (const [name,width] of [['Small','160'],['Large','480'],['Full width','672']]) {
      await size.selectOption(name)
      assert.equal(await image.getAttribute('width'),width)
    }
    await tools.getByRole('button',{name:'Picture options…'}).click()
    assert.equal(await page.locator('#modalBody [name=width]').inputValue(),'7')
    await page.locator('#modalBody [name=width]').fill('2.5')
    await page.locator('#modalApply').click()
    assert.equal(await image.getAttribute('width'),'240')
    assert.equal(await chosen(),'2.5 inches')
    await size.selectOption('Medium')
    assert.deepEqual(await size.locator('option').allTextContents(),['Small','Medium','Large','Full width'],'the old width is not kept as a choice')
    // The widest follows the paper.
    await page.evaluate(()=>document.querySelector('.setup-navigation [data-assessment-editor=layout]').click())
    await page.locator('[name=orientation]').selectOption('Landscape')
    await page.locator('#backToQuestion').click()
    await image.click()
    await size.selectOption('Full width')
    assert.equal(await image.getAttribute('width'),'912')
    await page.context().close()
  },
  async()=>{ // Finding words changes nothing by itself. The main button only closes
    const page=await start()
    await act(page,'find')
    assert.equal(await page.locator('#modalApply').textContent(),'Done')
    assert.equal(await page.locator('#modalCancel').isVisible(),false)
    await page.locator('[name=find]').fill('What')
    await page.locator('[name=replace]').fill('Which')
    await page.locator('#modalApply').click()
    assert.equal(await page.locator('#editor .ProseMirror').textContent(),'What is 6 × 7?')
    assert.equal(await page.evaluate(()=>getSelection().toString()),'What')
    await page.context().close()
  },
  async()=>{ // LaTeX is there for those who look for it, and not in the way of the others
    const page=await start()
    await page.locator('#startEquation').click()
    await page.locator('#editor math-field').waitFor()
    assert.equal(await page.locator('#equationSource').isVisible(),false)
    await page.getByRole('button',{name:'Equation options',exact:true}).click()
    await page.locator('#equationSource').click()
    const source=page.getByRole('textbox',{name:'LaTeX expression'})
    await source.fill(String.raw`\frac{1}{2}`)
    await page.locator('#equationDone').click()
    assert.equal(await page.locator('#editor .equation-inline').count(),1)
    await act(page,'latex')
    assert.equal(await source.isVisible(),true)
    await page.locator('#equationCancel').click()
    await page.context().close()
  },
]
try {
  await Promise.all(checks.map(check=>check()))
  assert.deepEqual(problems,[])
  console.log(`${checks.length} checks of reviewing and saving passed.`)
} finally {
  await browser.close()
}
```

### 6.5 Existing tests

They open the equation menu before **LaTeX source**, choose a size instead of typing a width, and press **Replace all** where it is now.

**`tests/context-controls.browser.js`**

```diff
@@
-  await selection.getByLabel('Width (inches)').fill('1.5625')
-  await selection.getByLabel('Alignment').selectOption('Right')
-  assert.equal(await editor.locator('img').getAttribute('width'),'150')
+  assert.equal(await selection.getByLabel('Size').evaluate(list=>list.selectedOptions[0].text),'Medium')
+  await selection.getByLabel('Size').selectOption('Small')
+  await selection.getByLabel('Position').selectOption('Right')
+  assert.equal(await editor.locator('img').getAttribute('width'),'160')
```

**`tests/find.browser.js`**

```diff
@@
-  const apply=page.locator('#modalApply')
+  const apply=page.getByRole('button',{name:/^(Replace|Remove) all/})
@@
-  // Closing the dialog lands on the match.
-  await page.locator('#modalCancel').click()
-  assert.equal(await editor.textContent(),'Colour the triangle. Then draw another triangle.')
+  // Closing the dialog lands on the match.
+  await page.getByRole('button',{name:'Done',exact:true}).click()
+  assert.equal(await editor.textContent(),'Colour the triangle. Then draw another triangle.')
@@
-  assert.equal(await status.textContent(),'Replaced 3 matches in 2 places. Undo reverses them together.')
-  await page.locator('#modalCancel').click()
-  assert.match(await printed(),/Draw a square\..*Measure one side\..*Colour the squares\. Then draw another square\./s)
+  assert.equal(await status.textContent(),'Replaced 3 matches in 2 places. Undo reverses them together.')
+  assert.equal(await page.evaluate(()=>document.activeElement.name),'find')
+  await page.getByRole('button',{name:'Done',exact:true}).click()
+  assert.match(await printed(),/Draw a square\..*Measure one side\..*Colour the squares\. Then draw another square\./s)
```

**`tests/first-session.browser.js`**

```diff
@@
-    await fixture.locator('#reviewActions [data-action=export]').click()
+    await fixture.locator('.review-more [data-action=export]').click()
```

**`tests/flow.browser.js`**

```diff
@@
-    await page.locator('[name=replace]').fill('pencil')
-    await page.locator('#modalApply').click()
-    await page.locator('[name=find]').fill('pencil')
+    await page.locator('[name=replace]').fill('pencil')
+    await page.getByRole('button',{name:/^Replace all/}).click()
+    await page.locator('[name=find]').fill('pencil')
```

**`tests/math-editor.browser.js`**

```diff
@@
-  await button('Equation').click()
-  await button('LaTeX source').click()
-  const source=page.getByRole('textbox',{name:'LaTeX expression'})
+  await button('Equation').click()
+  await options()
+  await button('LaTeX source',page.locator('#equationMenu')).click()
+  const source=page.getByRole('textbox',{name:'LaTeX expression'})
@@
-  await button('Equation').click()
-  await button('LaTeX source').click()
-  const longExpression=Array.from({length:28},(_,index)=>'x^{'+(index+1)+'}').join('+')
+  await button('Equation').click()
+  await options()
+  await button('LaTeX source',page.locator('#equationMenu')).click()
+  const longExpression=Array.from({length:28},(_,index)=>'x^{'+(index+1)+'}').join('+')
```

**`tests/math-exits.browser.js`**

```diff
@@
-    for (const id of ['equationNext','equationDone','equationCancel','equationSource','equationOptions'])
+    for (const id of ['equationNext','equationDone','equationCancel','equationOptions'])
```

**`tests/redesign.browser.js`**

```diff
@@
-  await editor.locator('math-field').waitFor()
+  await editor.locator('math-field').waitFor()
+  await page.getByRole('button',{name:'Equation options',exact:true}).click()
```

**`tests/teacher-answers.browser.js`**

```diff
@@
-    // With nothing to print, the button leads to the first answer.
+    // With nothing to print there is no print button, only the first answer to write.
@@
-    await page.getByRole('button',{name:'Print incomplete key',exact:true}).click()
-    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Add first answer')
-    assert.equal(await page.locator('iframe').count(),0)
-    await page.keyboard.press('Enter')
-    await page.waitForFunction(()=>document.activeElement?.closest('#answerEditor'))
+    assert.equal(await page.getByRole('button',{name:/incomplete key|teacher key/}).count(),0)
+    await page.locator('.answer-print').getByText('Once there is an answer, you can print the key here.').waitFor()
+    assert.equal(await page.locator('iframe').count(),0)
+    await page.getByRole('button',{name:'Add first answer',exact:true}).click()
+    await page.waitForFunction(()=>document.activeElement?.closest('#answerEditor'))
```

### Do not touch

- What happens on **Print** and **PDF…**. Both open the same print window, on purpose. Teachers look for both words.
- `text-wrap: pretty` is not known to every browser. Without it the hints wrap as before.

### Check

The gate, then by hand at 1366 × 768: open **Review & print** on a test with a question without marks. The first thing to check is on the screen without scrolling.

Tested files after this phase:

```text
4c5c455d4e8489c48eb5131a178a8463d92041f7  answer-panel.js
f7cecc3680b7b5fc0793f7e070ac8b81aeba8192  app.js
055dfdd80e0f3ada3734a318ec9d12a3dec64d8c  components.css
1be69020d3461a0166a8b4d7dbb1fa4555809b73  find.js
c57c7e715c87d81f8082790df19a29878ab45f25  index.html
b37344478ce6c3d0ddb7774be1051e6a15b7d32c  library.js
d9ca45d1e6093aff22b3605d706d03e9aaf4f0f6  styles.css
f6e39a675f9ab6f7415ce414b0f8b4b3d1b13bb6  tests/context-controls.browser.js
af2f2efbe008f7dd0d513078e49725dbb86b51ee  tests/find.browser.js
d87eeb05d560f717577d72dc40214827b52f707b  tests/first-session.browser.js
637a3627432d77e2d53adcb10e22de7e74ce2685  tests/flow.browser.js
1d1f792204a1ce50653ddc6006337a583a920ac5  tests/math-editor.browser.js
6beed8faedcef3d72794e7e16aebe5eb6969effe  tests/math-exits.browser.js
5d2d5b276ae1d9e1148f1ebd00e6a2c21955823b  tests/redesign.browser.js
72e6f907cacdb279a14033342aa78c2c0add8c17  tests/saving-review.browser.js
8dd4561d1716bc6d370386672c642d21daa47395  tests/teacher-answers.browser.js
```

## Phase 7: A professional finish

**Goal.** The app has a face: an icon in the browser tab, its name in the bar, and main buttons that all look alike.

New: `icon.svg`, `tests/finish.browser.js`. Changed: `editor-commands.js`, `index.html`, `styles.css`, `tests/keyboard.browser.js`.

| Before | After |
| --- | --- |
| The browser tab shows the grey picture of a page without an icon | A dark tile with the Q of the wordmark and its orange dot. It can be read on light and on dark tabs |
| The name QEDraft is nowhere on the screen, only "Q." | "QEDraft." on windows from 1280 px, or from 1440 px with larger text. Below that "Q.", because the name of the test needs the room more |
| Undo and Redo are two arrows | The arrows with their words, wherever the writing panel has room for them |
| **Done** in an equation is a square button. All other main buttons are round | They have one shape and one colour |
| "Mathematics templates" and "Find a symbol or template" | "Symbols and formulas" and "Find a symbol or formula". A template is now only a saved test, title or question |
| Without JavaScript the app is an empty frame | A sentence that says what to do |

### 7.1 The icon

It is a file of its own. Vite puts it in the build because the page links to it, and nothing has to be configured.

**`icon.svg`** (new file)

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="#1b2127"/>
  <circle cx="14" cy="15.2" r="7" fill="none" stroke="#fff" stroke-width="3.4"/>
  <path d="M15.6 17l5.2 5.4" fill="none" stroke="#fff" stroke-width="3.4"/>
  <circle cx="25" cy="22.3" r="2" fill="#e8805f"/>
</svg>
```

### 7.2 The name, undo and the main button

`mountEditorCommands` replaces what is in a tool button by its icon. It now keeps the word behind it.

**`index.html`**

```diff
@@
-  <link rel="icon" href="data:,">
+  <link rel="icon" href="./icon.svg" type="image/svg+xml">
@@
-<body>
+<body>
+  <noscript><p class="no-script">QEDraft needs JavaScript. Turn it on for this page in the settings of your browser, then load the page again.</p></noscript>
@@
-      <h1 class="brand-mark" aria-label="QEDraft">Q<span>.</span></h1>
+      <h1 class="brand-mark" aria-label="QEDraft">Q<span class="brand-rest">EDraft</span><span>.</span></h1>
@@
-="false" title="Duplicate, delete, or save this question" aria
+="false" title="Copy, move, save or delete this question" aria
@@
-            <span class="quick-math" id="quickMath" aria-label="Common math templates"></span>
+            <span class="quick-math" id="quickMath" aria-label="Common formulas"></span>
@@
-          <section id="mathPalette" class="math-popover" aria-label="Mathematics templates" hidden>
-            <input type="search" id="mathSearch" class="math-search" placeholder="Find, such as square root" aria-label="Find a symbol or template" autocomplete="off">
+          <section id="mathPalette" class="math-popover" aria-label="Symbols and formulas" hidden>
+            <input type="search" id="mathSearch" class="math-search" placeholder="Find, such as square root" aria-label="Find a symbol or formula" autocomplete="off">
@@
-" title="Undo">↶</button><button class
+" title="Undo">↶<span class="insert-label">Undo</span></button><button class
@@
-" title="Redo">↷</button></div>
+" title="Redo">↷<span class="insert-label">Redo</span></button></div>
@@
-id="equationDone">Done</button><button
+id="equationDone" class="primary">Done</button><button
```

**`editor-commands.js`**

```diff
@@
-    const button=bar.querySelector('.toolbar '+selector)
+    const button=bar.querySelector('.toolbar '+selector)
+    const label=button.querySelector('.insert-label')
@@
-    button.replaceChildren(icon)
+    button.replaceChildren(icon,...(label?[label]:[]))
```

**`styles.css`**

```diff
@@
-  user-select: none;
-}
-.topbar .doc-heading {
+  user-select: none;
+}
+/* The whole name, where the bar has room for it. */
+.brand-rest { display: none; }
+@media (min-width: 1280px) {
+  :root:not([data-text-size]) .brand-rest { display: inline; }
+}
+@media (min-width: 1440px) {
+  .brand-rest { display: inline; }
+}
+.no-script { margin: 0; padding: var(--space-4); background: var(--bg-surface); font-size: var(--text-lg); text-align: center; }
+.topbar .doc-heading {
@@
-.tool-icon[aria-pressed="true"] { background: var(--accent-soft); }
+.tool-icon[aria-pressed="true"] { background: var(--accent-soft); }
+.tool-icon:has(.insert-label) { gap: 6px; }
+@container question-panel (min-width: 54.25rem) {
+  .tool-icon:has(.insert-label) { padding: 0 8px; font-weight: var(--weight-medium); }
+}
@@
-#equationDone { background-color: var(--accent); color: var(--on-accent); }
-#equationDone:hover { background-color: var(--accent-hover); }
+.equation-draft-actions .primary { padding: 0 15px; border-radius: var(--radius-pill); font-weight: var(--weight-strong); }
```

### 7.3 The new test

**`tests/finish.browser.js`** (new file)

```js
// The finish: the app has an icon and a name, undo is a word where there is room, and the main buttons look alike.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'

const binary=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
const browser=await chromium.launch({executablePath:process.env.QEDRAFT_CHROME_PATH||binary})
const origin=process.env.QEDRAFT_TEST_URL||'http://127.0.0.1:5173/'
const problems=[]
const start=async(options={})=>{
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',...options})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>problems.push(error.message))
  await page.goto(origin)
  await page.locator('#editor .ProseMirror').waitFor()
  return page
}
const history=page=>page.locator('.history-tools .insert-label').evaluateAll(labels=>labels.map(label=>label.checkVisibility()))

const checks=[
  async()=>{ // The tab has an icon, and it is a picture
    const page=await start()
    const address=await page.locator('link[rel=icon]').evaluate(link=>link.href)
    const icon=await page.request.get(address)
    assert.equal(icon.status(),200)
    assert.match(icon.headers()['content-type'],/svg/)
    assert(await page.evaluate(src=>new Promise(done=>{const image=new Image();image.onload=()=>done(image.naturalWidth>0);image.onerror=()=>done(false);image.src=src}),address))
    // The tab still has the name of the test, which is also the name of a PDF.
    assert.equal(await page.title(),await page.locator('#docName').inputValue())
    await page.context().close()
  },
  async()=>{ // The whole name shows where the bar has room, and the name of a test always keeps its place
    const page=await start()
    const whole=()=>page.locator('.brand-rest').isVisible()
    await page.locator('#docName').fill('Grade 10 mathematics: functions, trigonometry and exact values')
    for (const [width,size,expected] of [[1440,'',true],[1280,'',true],[1279,'',false],[1366,'largest',false],[1440,'largest',true],[390,'',false]]) {
      await page.setViewportSize({width,height:800})
      await page.evaluate(value=>{if (value) document.documentElement.dataset.textSize=value;else delete document.documentElement.dataset.textSize},size)
      assert.equal(await whole(),expected,`${width} ${size}`)
      const [name,actions,bar]=await Promise.all(['#docName','.top-actions','.topbar'].map(selector=>page.locator(selector).boundingBox()))
      assert(name.width>=72,`the name has ${name.width} at ${width} ${size}`)
      if (width>860) assert(name.x+name.width<=actions.x,`nothing overlaps at ${width} ${size}`)
      assert(actions.x+actions.width<=bar.x+bar.width+1)
    }
    assert.equal(await page.getByRole('heading',{name:'QEDraft',exact:true}).count(),1)
    await page.context().close()
  },
  async()=>{ // Undo and redo are words on a wide panel and pictures on a narrow one, with one name for both
    const page=await start()
    assert.deepEqual(await history(page),[true,true])
    const undo=page.locator('#textTools').getByRole('button',{name:'Undo',exact:true})
    await page.locator('#editor .ProseMirror').click()
    await page.keyboard.type('What is 6 × 7?')
    await undo.click()
    assert.equal(await page.locator('#editor .ProseMirror').textContent(),'')
    await page.locator('#textTools').getByRole('button',{name:'Redo',exact:true}).click()
    assert.equal(await page.locator('#editor .ProseMirror').textContent(),'What is 6 × 7?')
    await page.locator('#previewToggle').click()
    assert.deepEqual(await history(page),[false,false])
    assert.equal(await undo.locator('svg').isVisible(),true)
    await page.context().close()
  },
  async()=>{ // Every main button has the same shape and colour
    const page=await start()
    const look=selector=>page.locator(selector).evaluate(node=>{
      const {borderTopLeftRadius,backgroundColor,backgroundImage,color}=getComputedStyle(node)
      return [borderTopLeftRadius,backgroundColor,backgroundImage,color].join(' ')
    })
    const shape=await look('#addQuestion')
    await page.locator('#startEquation').click()
    await page.locator('#editor math-field').waitFor()
    assert.equal(await look('#equationDone'),shape)
    await page.locator('#equationCancel').click()
    await page.evaluate(()=>document.querySelector('#assessmentSettings').click())
    assert.equal(await look('#backToQuestion'),shape)
    await page.locator('#printBtn').click()
    await page.locator('#reviewPrint:enabled').waitFor()
    assert.equal(await look('#reviewPrint'),shape)
    await page.context().close()
  },
]
try {
  await Promise.all(checks.map(check=>check()))
  assert.deepEqual(problems,[])
  console.log(`${checks.length} checks of the finish passed.`)
} finally {
  await browser.close()
}
```

### 7.4 An existing test

It reads the wordmark, which is the whole name now.

**`tests/keyboard.browser.js`**

```diff
@@
-      assert.deepEqual(await page.getByRole('heading',{level:1}).allTextContents(),['Q.'])
+      assert.deepEqual(await page.getByRole('heading',{level:1}).allTextContents(),['QEDraft.'])
```

### Do not touch

- `document.title` stays the name of the test. The browser suggests it as the file name of a PDF.
- `aria-label="QEDraft"` on the wordmark. Its letters are in three pieces, and a screen reader would read them one by one.

### Check

The gate, then by hand: look at the browser tab, and make the window slowly narrower. The name of the test never disappears.

Tested files after this phase:

```text
a38432a4985feca1f474f1bb2799b2b10f245772  editor-commands.js
58c0eaa6f647b16a0eda84b4fee2739a278848b2  icon.svg
00c0821b2f878dbaba4d68baa822baef18f36509  index.html
ff8bfefa640a2f0e6308375700f39417ce3022ce  styles.css
9b74110d71bf5b7178cd58230bb1cda14e947499  tests/finish.browser.js
609d28757fd6064fddb1028019437445d16cdf5e  tests/keyboard.browser.js
```

## Phase 8: Final checks

**Goal.** Make sure the whole works together, and find out whether it is easy for real teachers. No new code.

### 8.1 Everything once more

Run the gate. Expect 122 unit tests and 53 browser suites. Then run `git status --short`. Besides what was there before, it should list only files named in the phases, and `git diff --check` should say nothing.

### 8.2 By hand

| Do this | It is right when |
| --- | --- |
| Open the app in a private window at 1366 × 768. Write a question, give it marks, add another | The three steps tick themselves off. Nothing warns before there is something to warn about |
| **Settings**, **Largest**. Open **Test details**, **Insert**, **Review & print** and a dialog | Nothing is cut off, and nothing lies on something else |
| Print a test made before Phase 1, on paper and as a PDF, and lay it beside an older print | They are the same. One exception: a Date line whose place was saved empty (step 1.2) is back where it was |
| Open a QEDraft file saved before Phase 1 | Everything is there |
| Use each entry of **Save a copy** | The files open, and a message says where they are |
| Press **Tab** through the first screen, a settings panel and Review | The focus is always visible, and the order makes sense |
| Turn on a screen reader (VoiceOver on a Mac, NVDA on Windows) and do the same | Every button says a name in the words of this plan |
| Dark mode, a phone, a window 1024 px wide | Everything can be read and reached |
| Safari, Firefox and Edge | The same. The browser suites only use Chrome |

### 8.3 Let two teachers try it

This is the check that counts most, and a model cannot do it. Give this list to the owner. Ask one or two teachers who do not like computers. Give them the tasks on paper, do not help, and write down where they stop.

| Task | They found it when they used |
| --- | --- |
| Write a question with a fraction in it, for 3 marks | **Equation** and **Marks** |
| Put a title and a line for the student's name at the top of the test | **Add a title** or **Test details** |
| Give the students six lines to write on | **Answer space**, or the arrow on the printed page |
| Add a second question with parts a and b | **+ Add**, **Question with parts** |
| Delete a question, then get it back | **More**, then **Undo** |
| Make everything on the screen larger | **Settings**, **Text size** |
| See how the test looks on paper, and print it | **Review & print** |
| Take the test to another computer | **Save a copy**, **QEDraft file** |

When two people stop at the same place, the app is wrong and not they. Change that place first, and write it into this file.

### 8.4 Report

Tell the owner which phases were applied, what the gate printed, what was checked by hand and what was not. Do not commit unless the owner asks.

## 4. Left out on purpose

- **A guided tour or a video.** It stands in front of the first question, and it is gone when somebody needs it. The three steps stay beside the work until they are done.
- **A simple and an expert mode.** Two teachers who help each other would see two different screens. What is rarely needed is behind **More**, **···** and **Style** instead.
- **Fewer functions.** Everything that can be done today can still be done afterwards.
- **A new look.** The audit found no reason for other colours, another typeface or another layout.
- **A word on every button.** Bold, lists and alignment look as they do in every word processor. Each has its name in the tooltip.

### For the owner to decide

These would help too. Each is a plan of its own, because it changes more than words and sizes.

1. **Tests that get lost.** All tests are in one browser on one computer. A quiet line in **Save a copy**, such as "Last saved on this computer: 3 weeks ago", would remind people without stopping them. One file with all tests would let them move to a new computer in one step. This matters most of the four.
2. **An icon on the desktop.** Many people do not use bookmarks. The browser can install the app when it has a manifest, and the files should then work without the internet too.
3. **Pictures in Help.** Help is text only. Small pictures of the five most common tasks would help people who do not know the words for them.
4. **Other languages.** The words are in about 30 files. They would first have to be collected in one place.
