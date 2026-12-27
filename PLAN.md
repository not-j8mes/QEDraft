# QEDraft audit and phased overhaul

Audited 2026-12-26 against the uncommitted working tree on `main` (after `6c9fddb`). No application code was changed.

This part covers the audit, phases and verification. The original product plan is kept word for word under **Product direction** below. Where the two disagree on order, the phases here replace its section 9.

**How findings were checked.** *Measured* means reproduced in Chrome against an isolated copy. *Code* means read from source and not reproduced. All 12 unit tests, the build and all 16 browser suites pass today, so none of these findings is caught by the current tests.

**Assumed context** (the request's context fields were blank). Users are teachers making printable maths tests. The stack is plain JavaScript, Vite, Tiptap, MathLive and docx, with data in `localStorage` and no server, accounts or database. Existing `qedraft.library.v1` data and version 1 `.qedraft` files must keep working.

## A. Usability audit

### Critical: teachers can lose work

| # | Finding | Evidence | Cause |
| --- | --- | --- | --- |
| U1 | Typing right after inserting a picture, diagram or answer line deletes it. Inserting a second picture replaces the first. Undo does bring a deleted diagram back. | Measured | `insert()` leaves the new object selected (`app.js:864`) |
| U2 | Undo moves the cursor to the start of the question. Typing "?" after an undo gave "?What is 6 x 7". | Measured | History stores the question ID but no cursor position, and restoring rebuilds every editor (`app.js:53`, `history.js`) |
| U3 | With two tabs open, showing the preview or switching to dark mode in one tab stops the other from saving. **Try saving again** cannot succeed. | Measured | Preferences and all tests share one key, compared as one string (`storage.js:51`, `app.js:3168`) |
| U4 | After **Save as a separate test**, further typing is not saved until the tab is reloaded. | Measured | The tab keeps its stale library (`app.js:1291`) |
| U5 | One 1.85 MB picture nearly fills browser storage (4.94M characters). A second one in another question fails to save, though the app accepts pictures up to 2 MB. | Measured | Each picture is stored twice, in `doc` and in `assessment` |
| U6 | One unreadable test makes every saved test unavailable. Data is preserved, but nothing can be opened. | Measured | All-or-nothing check (`storage.js:37`) |

### High: main tasks are harder than they should be

| # | Finding | Evidence |
| --- | --- | --- |
| U7 | On a 375 × 740 phone, Review & print leaves 48 px for the page at 20% zoom. At 1366 × 800 the page starts 433 px down and shows at 29%. | Measured |
| U8 | On phones the top bar is 163 px tall and typing starts about 566 px down a 740 px screen. The floating **Preview** tab covers marks, row menus and header fields. | Measured |
| U9 | **Review & print**, the main action, has dark text on blue at 3.02:1 in light mode (4.5:1 needed). A more specific rule at `styles.css:278` overrides the white text set at `ui-refresh.css:17`. | Measured |
| U10 | Clicking the sidebar tab that is already selected switches to the other one. Arrow keys do nothing. | Measured, `app.js:3242` |
| U11 | Find and replace searches only the current question or part, and reports "No matches" for text elsewhere in the test. | Measured, `app.js:1146` |
| U12 | The page title never changes, so browsers that name PDFs after it will suggest the same name for every test. | Title measured, PDF name inferred |
| U13 | Renaming a test does not set its printed heading, and nothing says so. | Measured |

### Medium: consistency, states and accessibility

- **Tap targets.** On touch screens, 31 of 54 visible controls are under 44 px at 320–375 px. Toolbar buttons are 34 px high, and question navigation is 28 × 30. The touch rules at `styles.css:2672` lose to more specific rules in `ui-refresh.css`. **Question options** is 20 px high.
- **Hidden controls.** Header/footer formatting scrolls sideways on phones with no cue. At 375 px, strikethrough, text colour, test title and date are off screen.
- **Keyboard.** With focus reset to the top of the page, the editor is the 49th Tab stop and there is no skip link. Escape does not close a menu while focus is on its button. The preview scroll area cannot be focused.
- **Screen readers.** The outline resizer has no `aria-valuenow` (axe: critical). There is no level-one heading. Several spoken names differ from the visible label, such as "Assessment" for **Test details** and "Insert image" for **Picture**. The test name field is announced as "Rename".
- **Errors.** Import and picture errors vanish after 5 seconds. Dialog errors do not mark or focus the field. Invalid marks show a message without `aria-invalid`.
- **Loading.** Import has no progress state. Review only disables its buttons. Word export relies on a brief notice.
- **Empty states.** My tests says only "No tests found", with no next step. Each click on the sample saves another copy with the same name.
- **Mixed wording.** "Test", "assessment" and "document" are used interchangeably. **Back to writing** shows as the selected tab while already writing. A part can show answer lines while its label says "Answer space · None", because inserted lines and the answer-space setting are separate.
- **Small text.** Save status, section name, totals and the status bar are 10–11 px.
- **Dark mode** had no contrast failures in the screens scanned.

## B. Architecture and code health

| # | Finding | Detail |
| --- | --- | --- |
| C1 | Tangled state | `app.js` is 3,686 lines holding library, selection, history, review, layout and dialogs in shared module variables. `active`, `selectedId`, `editor` and `previewRequested` are changed from many places. |
| C2 | Two copies of content | `active.doc` is derived from `active.assessment` yet saved beside it. This causes U5. |
| C3 | Fragile saves | Every save rewrites the whole library as one string, including templates, the question bank and deleted tests. |
| C4 | Costly history | Undo keeps full copies, pictures included, up to about 12 MB. One large picture would leave only two or three undo steps (*code*). |
| C5 | Repeated full rebuilds (the local version of N+1) | Each keystroke rebuilds the whole printed document, preview, pagination and undo copy, and `entries()` is recalculated many times. It is acceptable now: 32 ms median, or 80 ms median and 136 ms at the 95th percentile with a 6× slower CPU on the 6-page trigonometry test. Leave it until there is evidence of a problem. |
| C6 | Listener leak | Each visit to Headers & footers adds a click handler to `#sheets` that is never removed (6 visits, 6 handlers; `app.js:1729`). |
| C7 | Duplicated logic | Two title field lists (`app.js:1763`, `1933`), three font lists that disagree, two download routines, and repeated title-matching rules. |
| C8 | Dead code | `titleDialogInsert` has no route in the interface, nor do nine other actions (`header`, `number`, `margins`, `tabs`, `numbering`, `wordcount`, `subquestion`, `roman`, `assessmentSettings`). The margin-handle code has no matching markup. |
| C9 | Competing stylesheets | `ui-refresh.css` overrides `styles.css`, with 65 identical selectors in both. This causes U9 and most tap-target failures. Dark colours are defined twice in `theme.css`. |
| C10 | Remote pictures | Opening a `.qedraft` file that links to a web picture contacts that server at once (*measured*). A shared file could reveal who opened it. |
| C11 | Missing safety net | No linter, type check, CI or single command for all browser tests. Four suites have no npm script, and the trigonometry one overwrites files in `output/pdf`. |
| C12 | Large download | The graph engine is 5.4 MB (1.6 MB compressed). It loads only for function graphs, so this is low priority. |

No hardcoded secrets were found, and `npm audit` reports no known production vulnerabilities. Size limits are hardcoded and should move to one place.

## C. Phases

Each numbered step is one commit that can be reverted alone. Stop for review after each phase.

**Never change without separate approval:** the `qedraft.library.v1` key, the version 1 file format, printed output, mark calculations, question numbering, or files in `output/pdf`.

### Phase 0. Baseline and data-loss fixes (done 2026-12-26)

| Step | Files | Done when |
| --- | --- | --- |
| 0.1 Commit the current work on a branch | All modified and untracked files | The tree is clean and all suites pass from the commit |
| 0.2 One command for all browser tests, with fixture output sent to a temporary folder | `package.json`, `tests/trig_fixture.browser.js`, new `tests/run-all.js` | `npm run test:browser` runs all 16 and leaves `git status` clean |
| 0.3 Place the cursor after inserted objects (U1) | `app.js`, new `tests/data-safety.browser.js` | Insert then type keeps the object. Two pictures in a row both remain. Editing an existing object still replaces it |
| 0.4 Restore the cursor on undo and redo (U2) | `history.js`, `app.js`, new `history.test.js` | Undo then type continues at the edit point, including after switching questions |

**Do not change:** appearance, wording or storage format.

### Phase 1. Foundation and design system (done 2026-12-26)

| Step | Files | Done when |
| --- | --- | --- |
| 1.1 Keep preferences under their own key, reading the old location as a fallback | `storage.js`, `app.js`, `index.html` | Preview or theme changes in one tab never affect saving in another (U3) |
| 1.2 Merge saves by test, with a conflict only when the same test changed | `storage.js`, `app.js`, new `storage.test.js` | Different tests edited in two tabs both save. Same-test conflicts lose neither version. Typing after a separate copy is saved (U4) |
| 1.3 Stop storing derived content when `assessment` exists | `storage.js` | Picture tests use about half the space. Older tests without `assessment` are untouched. The previous build can still open the library |
| 1.4 Set aside unreadable tests individually | `storage.js`, `app.js` | Good tests open. The damaged one stays stored and downloadable (U6) |
| 1.5 Merge the two stylesheets, one component at a time | `styles.css`, `ui-refresh.css`, `theme.css`, `index.html` | No selector is defined in both. Before and after screenshots match, apart from listed fixes |
| 1.6 Shared control sizes and primary button | `theme.css`, `styles.css` | Print button is at least 4.5:1. Touch controls are at least 44 × 44 px (U9) |

**Do not change:** print rules, `.document` styles or page layout. Do 1.1–1.4 before any visual work.

**Found while doing this, for step 2.3:** larger touch controls push typing further down on phones, so U8 is slightly worse until then. At 320 px the **My tests** menu runs off the left edge (already so before Phase 1).

### Phase 2. Core flows (done 2026-12-26)

| Step | Files | Done when |
| --- | --- | --- |
| 2.1 Move library, review and header/footer code out of `app.js` with no behaviour change | `app.js`, new `library.js`, `review-panel.js`, `running-panel.js` | All suites pass unchanged. The listener leak is gone (C6) |
| 2.2 Rework Review & print | `index.html`, `review-panel.js`, `styles.css` | The page gets at least half the screen height at 375 × 740 and 1366 × 800. Print stays visible (U7) |
| 2.3 Compact phone layout | `index.html`, `styles.css`, `app.js` | Top bar is at most 112 px at 375 px. Typing starts in the top half. Nothing covers content from 320 to 640 px (U8) |
| 2.4 Fix the sidebar tabs | `app.js`, `index.html` | Clicking the selected tab does nothing. Arrow keys, Home and End work (U10) |
| 2.5 Find across the whole test | `app.js`, new `find.js` | Results name their question. Replace all shows a count first and undoes in one step (U11) |
| 2.6 Connect test name, page title and printed heading | `app.js`, `index.html` | The page title follows the test name. If the names differ, the app offers to match them and never overwrites silently (U12, U13) |

**Do not change:** pagination, mark rules or Word export.

**Page breaks no longer depend on zoom (approved and fixed 2026-12-26).** `pagination.js` used to measure the page at its on-screen zoom, so a long table could break one row earlier at 71% than at 100%. It now always measures at 100%.

**Left as it is:** at 320 px wide, writing starts at 404 px of a 640 px screen. The top-half target is met from 375 px.

### Phase 3. Polish and edge cases (done 2026-12-26)

| Step | Files | Done when |
| --- | --- | --- |
| 3.1 Lasting errors tied to their field | `dialogs.js`, `dom.js`, `app.js` | Errors stay until dismissed or fixed. The invalid field is marked and focused |
| 3.2 Loading and empty states | `library.js`, `review-panel.js`, `app.js`, `styles.css` | Import, review and Word export show progress. My tests offers a next step. The sample opens without saving duplicates |
| 3.3 Keyboard and screen reader fixes | `index.html`, `app.js`, `outline.js`, `styles.css` | Skip link, Escape on menus, resizer values, main heading and matching names. No axe violations on the audited screens |
| 3.4 Consistent wording | `index.html`, `app.js`, `setup-panels.js`, affected tests | "Test" is used throughout. Labels say what is selected. Tests change labels only |
| 3.5 Remove dead code and share duplicates | `app.js`, `dom.js`, `model.js`, `styles.css` | One font list, title list and download routine. Fonts in saved tests still work |

**Do not change:** saved field names, even where the visible wording changes.

**Result:** the axe scan went from 16 kinds of violation to 1. The one left is the power button, which shows the symbol xⁿ and is named "Power". WCAG 2.5.3 exempts symbols, so it stays. A first test can be written, marked, reviewed and printed without a mouse. Printed pages and saved data match the end of Phase 2 at 100% zoom, and each version opens tests saved by the other.

**Also changed:** "part" replaces "subquestion" in labels. The four per-page header and footer menus appear only once a page is chosen, because they did nothing for All pages.

**Left as it is:** the printed default "Assessment" for the title of an older unnamed test, because changing it would change printed output.

### Phase 4. Hardening (done 2026-12-26)

| Step | Files | Done when |
| --- | --- | --- |
| 4.1 Shrink pictures and warn before storage fills | `app.js`, `storage.js`, new `images.js` | Ten typical phone photos save. Existing pictures are not altered. Print stays sharp |
| 4.2 Keep pictures out of undo copies | `history.js` | 50 undo steps remain with a large picture |
| 4.3 Block remote pictures until allowed | `storage.js`, `app.js`, `word-export.js` | Opening a file makes no outside request. Blocked pictures are listed in review |
| 4.4 Linting, type checks and CI | `package.json`, new config files, new `.github/workflows/test.yml` | Every pull request runs the full set |

**Do not change:** the visible workflow approved in Phases 2 and 3.

**Result:** ten generated 12-megapixel photos save in one browser at up to 2000 px each. Fifty undo steps remain beside a large picture, and typing in a test with eight photos is about a quarter faster. No outside request was made by 598 files with a hostile value in each setting. Printed pages match the end of Phase 3 to the pixel for the sample, seven layout tests and both trigonometry files, and each version opens tests saved by the other. Typing at 6× slowdown is 84 ms at the 95th percentile.

**How hidden pictures work:** a test is marked when its file is opened, and the mark follows copies, saved questions, saved headings and pasted content. It is never written to a file. Tests already saved in the browser keep showing their pictures.

**Also fixed:** a damaged divider colour in a file could contact a website and stopped the Word download. On phones and tablets, opening a file whose first question ends with a picture showed a false error, although the test had opened. One web picture that could not be fetched no longer stops the whole Word download.

**Not checked:** the GitHub workflow has not run on GitHub, because nothing has been pushed. Its commands pass on a fresh copy of the repository. Safari cannot make WebP pictures, so it uses JPEG instead. That path works in Chrome with WebP turned off, but has not been run in Safari.

## D. Verification

**Every commit**

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser   # builds to a temporary folder, no dev server needed
```

Add suite names to run only some, such as `npm run test:browser -- data-safety`. To regenerate the committed trigonometry examples on purpose, start `npm run dev`, then run `QEDRAFT_OUTPUT=output/pdf node tests/trig_fixture.browser.js`.

GitHub runs the same commands on every pull request and every push to `main` (`.github/workflows/test.yml`).

**Proof of no regression**

- **Print:** compare page count, page text and page images for both trigonometry files and the sample before and after each phase. Any unplanned difference blocks the phase.
- **Data:** open a saved copy of today's library in the new build, save, then reopen it in the old build.
- **Appearance:** screenshots at 320, 375, 640, 768, 1024 and 1366 px, light and dark.
- **Accessibility:** axe on writing, review, each setup panel and My tests, plus a keyboard-only first session.
- **Speed:** typing on the trigonometry test at 6× CPU slowdown stays under 200 ms at the 95th percentile.

**Edge cases to automate**

- Insert each object type, then type, undo, redo and insert another.
- Undo after switching questions, deleting a part and changing settings.
- Two tabs editing the same test, different tests, and preferences only.
- Full storage, blocked storage, one damaged test and a fully damaged library.
- Wrong file, damaged file, older file and a file with remote pictures.
- Invalid, blank, zero and decimal marks. Parts that disagree with their parent.
- A question longer than a page, a wide equation, a table split across pages and different first-page headers.
- 200% browser zoom, reduced motion, high contrast and an on-screen keyboard.

**Manual checks:** real print dialogs on macOS and Windows, Safari and Firefox, one iPhone, one Android phone and VoiceOver. This audit used Chrome with simulated touch only.

## E. Decisions (settled 2026-12-26)

1. **Current work.** Committed on a branch as the baseline.
2. **Users and devices.** Teachers making tests, usually on computers. Mobile support is welcome but secondary: full editing from 768 px, quick edits and review on phones.
3. **Storage.** Stay with `localStorage` for Phase 1, then revisit using real test sizes.
4. **Same test edited in two tabs.** Keep both versions.
5. **Test name and printed heading.** Two names, with an offer to match them.
6. **Remote pictures.** Block until allowed.
7. **Development tools.** ESLint, TypeScript checking, axe-core and GitHub Actions. None ships to users.
8. **Wording.** "Test" throughout.

---

# Product direction (original plan, unchanged)

# QEDraft overhaul plan

## What success looks like

A teacher who can type, click and print should be able to make a classroom-ready test without learning page layout, file extensions, equation syntax or keyboard shortcuts. The advantage over Word should be most obvious when the teacher changes their mind. Moving a question should move its parts and writing space, renumber the test, update the marks and rearrange the pages automatically.

**Build the experience around one task at a time.** Open directly to writing. Keep the next question, the running total and the printed result within easy reach. Put precise formatting controls beside the thing they change, one level deeper. Use the same workspace for new and experienced teachers so that help, demonstrations and muscle memory transfer.

This is a proposed redesign based on the application source, test scenarios and the two saved trigonometry examples. The usability problems below are hypotheses to check with teachers. No live usability comparison with Word has been conducted.

## 1. Design around this first session

1. On first use, show a blank test with the cursor in **Question 1**. The teacher types “What is 6 × 7?” immediately. A small link above the question offers **Add a title**. No setup form blocks typing.
2. The teacher enters **2** beside **Marks** and picks **One line** under **Answer space**. Show a sample line directly under the question. The running total changes to **2 marks**.
3. They click **Add question**. The cursor moves to Question 2. They type “Show how you worked it out”, enter **3** and choose **Room for working**. The total reads **2 questions · 5 marks**.
4. They click **Add a title**, type “Friday quiz” and return to the same question. The printed heading, name of the saved test and suggested download name now agree. The printed sheet has a student name line and a total of 5 marks.
5. They click **Review & print**. Show the actual student pages and a short list of anything needing attention. They choose **Print** or **Save as PDF**. Both explain what to do in the browser's print window.
6. The next day, **Continue Friday quiz** opens the saved test. **Make a copy** lets them prepare a second version without changing the original.

Use this as the first working prototype and the first end-to-end acceptance test. The flow must work with an ordinary mouse and typing alone.

## 2. Replace competing work areas with one predictable screen

Today the header, Questions and Edit tabs, setup panels, editor toolbar, preview toolbar, bottom status area and several More menus each control part of the task. A wide screen can start with three panes. The first-use screen also offers Start writing inside an already available editor.

Proposed desktop layout, with example content shown after two questions have been entered

```text
My tests     Friday quiz ✎       Saved in this browser     Help    Review & print

Questions                 Test details     Undo    Redo     Show printed page
1   What is 6 × 7?   2    ---------------------------------------------------
2   Show how you…    3    Question 2 of 2                         Options
                          [ Show how you worked it out.                  ]
                          [ Bold   Italic   Equation   Picture   Insert  ]

                          Marks [ 3 ]     Answer space [ Room for working ▾ ]
                          [                 space sample                 ]
                          Add part                              Add question

Add section               Previous question     Next question
Saved questions           2 questions · 5 marks
```

- Use one clear primary button within the writing area, **Add question**. Keep **Review & print** in a stable top corner. Label the title edit action **Rename** for assistive technology. Keep the document name readable even when long.
- Start with the question list and writing area. Allow **Show printed page** beside them when both panes fit. Preserve a returning user's explicit preference. On smaller screens, show a single area with visible **Questions**, **Back to writing** and **Review & print** controls. Never require resizing a divider.
- Make the current question obvious with a heading, highlighted list row and visible focus. Selecting a list entry, clicking a printed question, returning from settings or fixing a warning must all land on the same question and part. Remember cursor and scroll position by stable ID. Reveal a selected item hidden by a search filter.
- Keep everyday controls in consistent places. Remove duplicates such as Image and Table appearing in two insertion routes. Put document actions under **My tests**, test-wide changes under **Test details**, and changes to one question under **Question options**. Keep app preferences in **Settings** beside Help.
- Give the blank editor a short hint, “Type your first question here.” Below it offer **Try an example** and **Open a test**. Hide these links after typing. An example opens as a new, clearly named copy. Avoid accumulating saved blank tests from visits or repeated clicks.

**Check** — At laptop width and at 200% browser zoom, a first-time user can type, add marks, add another question and find Print without closing a panel or interpreting an icon.

## 3. Make writing feel like filling in a test

### Questions, parts and sections

- Keep QEDraft's existing family editor, which shows a question and its parts together. Give each part its own visible prompt, marks and answer space. Use labels such as **Question 3, part b** throughout. Keep the parent prompt visible while editing a part.
- **Add question** inserts after the current whole question in its section, even from part b. **Add part** adds the next letter to the current question. Put **Divide this part into smaller parts** in part options for the third level. Show the resulting numbering before insertion. Never offer a fourth level.
- When a teacher adds a part before writing a shared prompt, show “Shared directions (optional)”. Do not flag an intentionally empty parent with valid parts. Keep Enter for a new paragraph. Repeated clicks on Add question while the current draft is untouched should focus it.
- Show the opening words, number and marks in the list. Use meaningful substitutes such as “Graph” for non-text questions. Indent parts and allow collapsing. Keep Move up, Move down, Move to section, Duplicate, Save for reuse and Delete accessible by labelled buttons. Dragging and right-clicking remain optional.
- Add sections by name with an example such as “Part B — Problem solving”. Show section totals. Keep numbering continuous by default. Offer **Restart at 1** per section and preview the effect. When removing a section, default to keeping its questions and show where they will go.
- On paste from Word, preserve readable paragraphs, emphasis and supported lists while removing conflicting page styles. If several numbered items are detected, offer **Split into questions** with a preview and **Keep together**. Never split automatically. Flag unsupported objects and retain the original until the teacher confirms.

### Marks and answer space

The current main marks input writes to the root question even when a part is active. Part marks have separate controls. A teacher can easily change the wrong value.

- Bind every input to the question or part beside it. For a question with parts, show **Total from parts** by default, for example “2 + 3 = 5 marks”. Keep a deliberate manual total available under options. If an existing 5-mark question gains parts, preserve 5 as the intended total until the teacher chooses how to allocate it.
- Distinguish **Marks needed**, **No marks** and an assigned value. Allow decimals. Reject negative or invalid entries next to the field without discarding the typed value. Explain that hiding marks on paper still counts them. Preserve categories and older allocations in a detailed breakdown.
- For a mismatch, say “Question 3 is worth 6 marks. Its parts add up to 5.” Offer **Use 5 marks**, **Edit parts** or **Keep 6 marks**. Record deliberate exceptions and recheck if values change. Never count both parent and children. Update list, section, test, printed total and breakdown together.
- Replace inches as the first choice with illustrated **None**, **One line**, **Lined space**, **Room for working**, **Graph paper** and **Coordinate plane**. Offer **Less space** and **More space**, with exact height under **Custom size**. Map presets to existing work types and heights. Keep inserted mid-question working blocks under Insert and label them “Here in the text”.
- Keep questions together by default. When space forces a new page, explain why in review. Offer **Start on a new page** and **Allow a split** in options. Show parts vertically by default. Offer illustrated side-by-side layouts, with custom widths and row breaks under layout details.

**Check** — Create parts worth 2 and 3, move the question, duplicate it and delete the copy. Totals must go from 5 to 10 to 5. Undo restores the copy, its contents, numbering, spaces and 10-mark total.

## 4. Make specialist tools approachable

| Task | First view | More control when needed |
| --- | --- | --- |
| Format text | Bold, Italic and a labelled Format menu | Underline, lists, highlight, font, paragraph spacing, alignment, columns, tabs, find and replace |
| Write maths | Equation opens common visual tiles for fractions, powers, roots and symbols | Search by everyday names, recent items, full symbol catalogue, on-screen keyboard, standalone equations and LaTeX |
| Add choices | Show A and B as separate editable rows with Add choice and Remove | Paste one per line, reorder and preview automatic lettering |
| Add a picture | Choose a picture or paste it, then show the result with Small, Medium and Fit page width | Exact size, alignment, replace and remove |
| Add a table | Pick rows and columns with a live sample | Show row, column, header, merge, split and delete actions when inside the table |
| Draw a graph or diagram | Choose a picture of axes, function graph or geometry, then edit a working example | Axis range, tick spacing, labels, dimensions, angles and precise size |
| Number items | Show examples such as 1., a) and (i) | Custom patterns and restart values with a rendered sample |

- For equations, show where to type next and provide clickable **Next box**, **Done** and **Cancel**. Clicking an existing equation reopens it. Cancel restores the original. Keep unfinished input visible if loading fails or a box is empty. Provide **Try again**. A teacher should be able to enter a fraction without knowing Tab or LaTeX.
- Keep the graph preview live. Show only relevant fields. Explain errors in terms of the input, for example “The largest x value must be greater than the smallest.” Keep all other entries.
- Return the cursor to the insertion point after every tool. Make selected objects clearly editable without double-clicking. Preserve existing keyboard shortcuts where they do not interfere with browser accessibility.

## 5. Simplify the printed test

Combine the current title designer, instructions, page settings, running headers and formatting into **Test details** with a live paper sample.

1. **What students see first** contains title, course, student name line, date, linked mark total and instructions. Start new tests with a name line and automatic total. Leave optional fields blank. Never print placeholder text. If the teacher renames the saved copy separately, show both names and offer **Use the same name**.
2. **Every page** offers page numbers, test title and student name with a small example. Put different first pages, custom fields, position and header/footer editing under **Customize**. Preview page 1 and page 2 so teachers can see overrides.
3. **Paper and appearance** starts with the existing paper defaults and a readable print style. Offer Letter/A4, orientation and simple spacing choices first. Keep all other supported paper sizes, exact margins, fonts, title layouts, mark styles, numbering and question defaults available. Explain whether a change affects this test, future questions or future tests.
4. Use **Done** to return to writing. Make live changes undoable as a group and provide **Restore previous settings**. Never rebuild an imported title in a way that silently drops unrecognized introductory material. Show a comparison and keep the original if conversion is uncertain.

## 6. Turn preview into a reliable final check

Currently editing checks omit the selected question, review uses separate checks, and Print can run independently. Use one check routine for the entire test. Delay interruptions while typing, then include the active question in review.

- On **Review & print**, finish pending edits, wait for fonts, images, maths and diagrams, then paginate. Show clean student pages with page count, total marks, **Back to writing**, **Print** and **Save as PDF**. Keep zoom, fit width, fit page and page navigation together. Never print editing controls or warnings.
- List issues in page order with a question reference and **Fix**. Check empty prompts, missing or conflicting marks, incomplete equations, failed images, clipped content, split rows and awkward page breaks. Separate missing content from optional layout suggestions. For problems the teacher can accept, allow **Continue anyway** with a clear explanation.
- Example — “Question 4 continues on page 3.” Offer **See page**, **Reduce answer space** and **Start on a new page**. Preview any change before applying it. Recheck after edits and return to the same page or next unresolved item. Never shrink text silently to fit.
- The existing PDF path uses the browser print dialog. Label it **Save as PDF via Print** and explain how to select the PDF destination or system PDF menu. Do not report a saved PDF just because the print dialog closed. Route the app's print shortcut through review and keep browser printing usable.
- Offer **Download for Word** as a separate choice. Explain that page breaks may change. Detect equations exported as source text by the current Word fallback and list affected questions before download. Offer the print/PDF route for preserving appearance. If export fails, keep the test open and offer retry and editable backup.

**Check** — Print a multi-page test containing maths, a picture, a table, side-by-side parts and different first-page headers. Compare every page with review. Simulate a broken picture and confirm the teacher can locate it before printing.

## 7. Make saving, finding and reusing work safe

The library currently lives in browser storage under `qedraft.library.v1`. Opening a test uses a dropdown of titles. A failed library read can fall back to a blank document, and later saves can overwrite the original data. Address recovery before changing the interface.

- **My tests** shows Continue, New test, Open a backup and recent tests with title, last edited time, question count and marks. Sort by last edit, allow search and show a small preview to distinguish identical names. Give unnamed drafts a friendly date-based name. Keep the printed heading blank until supplied.
- Show **Saving…**, then **Saved in this browser** only after a successful write. Clicking the status explains “Use this browser on this computer to find your tests. Clearing browser data can remove them.” Provide **Download a backup** here and near Print. Keep Ctrl/Cmd+S for a local save with visible feedback.
- On failure, keep a persistent message, “Your latest changes haven’t been saved. Keep this tab open.” Offer **Download a backup** and **Try saving again**. Preserve the in-memory draft, warn before leaving and prevent switching tests from silently losing it. If the saved library cannot be read, suspend automatic writes and offer a download of the untouched data and recovery options. Detect competing edits in two tabs and offer to save a separate copy.
- Explain file choices by purpose. **Edit again in QEDraft** downloads a .qedraft file. **Edit in Word** downloads a .docx. **Print or share a finished test** opens the PDF instructions. State that a test backup contains that test only. Do not suggest Word or PDF files can be reopened as editable QEDraft tests.
- Validate imports before changing the current test. Open a valid backup as a separate copy, including when names match. For a wrong file, say “Choose the file ending in .qedraft that you downloaded from QEDraft.” For damaged data, preserve the current work and offer another file.
- Combine whole-test templates, saved headings and the question bank under **Reuse** with distinct actions **Start from a test**, **Use a heading** and **Insert a saved question**. Offer search, preview, rename and removal. Show what a heading will replace. Insert saved questions after the current question using fresh IDs. Always edit a copy of a template.
- Make **Undo** and **Redo** cover typing, formatting, structural edits, marks, page settings and bulk changes in chronological order within each test. Existing per-editor undo alone cannot cover destroyed editors or model changes. Group continuous typing, record before/after state and selection for structural changes, and avoid applying the same edit twice. Show the next action, such as **Undo move**.
- Move deleted tests into **Recently deleted** with Restore. Confirm permanent removal by name. State when a question deletion includes parts. Keep Undo available beyond a brief notification. Explain that recently deleted items still use browser space.

**Check** — Reopen after closing the browser, restore a deleted test, import a same-name backup, simulate full storage and load a damaged library. Confirm the last readable data survives each case.

## 8. Accessibility, help and visual design

- Use the words **test**, **question**, **part**, **marks**, **answer space** and **printed page** consistently. Replace “preface”, “override” and “allocation” in everyday controls with examples of what changes. Keep specialist terms in advanced settings with explanations.
- Use a readable system font, at least 16 px for ordinary interface text, generous spacing and approximately 44 × 44 px click targets. Keep screen font and printed font independent. Use one accent colour for primary actions. Pair colour with words or shapes for errors, selection and save status. Check light, dark, high-contrast and reduced-motion settings.
- Target WCAG 2.2 AA. Test text contrast of at least 4.5:1 for normal text, clear focus, logical Tab order, keyboard alternatives to dragging, screen reader labels including question numbers, and unobstructed focus at high zoom. Let the browser handle Ctrl/Cmd plus, minus and zero. The current global shortcut handler uses these for preview zoom.
- Every dialog needs a descriptive heading, a specific action such as **Insert table**, and an easy exit. Return focus to the opener on cancel and the edited item on success. Put errors beside their field, focus the first invalid entry and keep all other values. Announce important changes without reading every keystroke.
- Keep **Help** visible. Lead with short illustrated tasks such as “How do I add answer lines?”, “Where is my test?” and “How do I save a PDF?” Each opens the relevant control without changing the test. Put keyboard shortcuts last. Include **Reset workspace** to restore a lost outline or awkward pane size without changing printed content.
- On narrow screens, stack controls and keep the writing area above the on-screen keyboard. Allow the printed sheet to zoom independently. Test at 360, 768, 1024 and 1366 px widths, with mouse, touch and keyboard. No essential action may depend on hover.

## 9. Implementation order and checks for developers

Work in small releases. Keep the existing structured assessment, Tiptap editing, MathLive, pagination and export engines as the starting point. Use one shared source for question order, marks and printed content. Avoid maintaining separate beginner and advanced document formats.

| Order | Work and primary files | Required result before moving on |
| --- | --- | --- |
| 1. Establish a baseline | Review `index.html`, `app.js`, `sample.js`, unit tests and `tests/`. Record the tasks below with the current app and Word. Save copies of representative inputs and expected outputs in an isolated test directory. | Known timings, failure points, page counts, totals and sample printouts for comparison. |
| 2. Protect existing work | Start with `storage.js`, `authoring.js`, `model.js` and save/switch handlers in `app.js`. Add read-failure protection, backup, conflict handling and document history. | Old files open without loss. Failed reads cannot trigger replacement writes. Undo survives changing questions. |
| 3. Build the everyday workflow | Restructure `index.html`, `outline.js`, `dom.js`, `dialogs.js` and workspace handlers in `app.js`. Consolidate overlapping screen rules in `styles.css`, `theme.css` and `ui-refresh.css`. Keep print rules isolated. | Complete the first session, including reopening, on desktop and a narrow screen. Verify focus and browser zoom. |
| 4. Finish question editing | Use `authoring.js`, `numbering.js`, `extensions.js`, `subquestion-layout.js` and question handlers in `app.js`. Add presets, explicit mark ownership, paste review and reuse. | Parts, sections, duplicate, reorder and undo keep the printed order and totals correct. |
| 5. Simplify setup and specialist tools | Update `setup-panels.js`, `running.js`, `graphics.js`, `math-editor.js`, `math-catalog.js`, `math-notation.js`, `math-runtime.js` and related dialogs. | A novice can create a title, fraction and graph. Existing custom settings survive editing and reopening. |
| 6. Unify review and delivery | Connect checks in `app.js` to `pagination.js`, `word-export.js` and print styles. Add question-specific fixes and output warnings. | Preview, print and backup agree on content. Word differences are disclosed. Test cancellation and failed assets. |
| 7. Validate and roll out | Update browser tests, run accessibility checks and repeat the teacher study. Pilot on copies before enabling the new workspace by default. | Meet the release criteria below. Retain a tested route back to the previous display without losing saved work. |

### Engineering safeguards

- Extract library, selection, history, question editing and review responsibilities from `app.js` as each area changes. Route buttons, menus and shortcuts through the same actions. Keep stable IDs separate from displayed numbers. Store interface preferences separately from printable settings.
- Preserve version 1 imports, legacy marks, hidden answer and marking-scheme content, title fields, custom headers, nested layouts and existing templates. Ensure teacher-only content stays off student pages. If new fields require a format change, version it, migrate a copy, verify it and retain the original. Check the effect of added history and deleted items on storage limits.
- Run `npm test`, `npm run build` and all named `test:*` scripts in `package.json` against the development server. Also run the browser files for mark alignment, running overrides, running panels and the trigonometry fixture that lack package shortcuts. Use an isolated working copy for output-generating tests. The fixture writes into `output/pdf`.
- Extend browser coverage for the first session, keyboard-only operation, wrong files, quota errors, lost focus, editing a selected part, review fixes and print cancellation. Update assertions tied to old labels while retaining behavioural checks. Test actual print dialogs manually on Windows and macOS.
- Use both 10-question MCR3U trigonometry .qedraft examples for round-trip checks. Compare images, equations, tables, working space, labels, page numbers and manual breaks with their original outputs. Check linked labels after changing marks. Compare each file with its own baseline. Add a long test and large pictures to check typing responsiveness and page navigation.

## 10. Prove it is easier than Word

Recruit 6–8 teachers who use basic typing and printing but rarely use advanced formatting. Include people unfamiliar with QEDraft. Use the same computer, printer settings and equivalent question sets. Let teachers use their usual Word starting document or template. Alternate which application goes first and swap question sets to reduce practice effects. Give tasks in classroom language without pointing to controls.

| Task | Observable success |
| --- | --- |
| Make a quiz | Add a title, student name line, directions and five questions worth 20 marks. Include two parts, a fraction and room for answers. |
| Revise it | Move question 4 to second place, change a part by 2 marks and remove a duplicated question. Numbering, space and the new 22-mark total are correct. |
| Finish it | Find a poor page break, improve it and save a readable PDF with no clipped content or teacher controls. |
| Return later | Close the application. On a later visit find the test, make a second version and verify the original is unchanged. |
| Recover in QEDraft | Undo an accidental deletion and download an editable copy after a simulated save failure. |

Time each task from the instruction to a correct result. Record assistance, unsuccessful attempts, wrong totals, missing content, time spent fixing layout and ease ratings from 1 to 5. Record failures separately so faster times cannot hide abandoned attempts. Ask “Where do you think your test is saved?” and have each participant demonstrate how to find it.

**Proposed release criteria**

- At least 80% complete creation, revision, PDF and reopening unaided. Completion must be at least as high as Word's for each comparable task.
- For participants completing both workflows, median combined creation, revision and PDF time is at least 25% lower in QEDraft. Report individual results alongside the median for this small pilot.
- At least 80% rate QEDraft 4 or 5 for ease and can find their work again without help.
- No lost originals, incorrect automatic totals, silent missing content or inaccessible essential controls. Treat any such failure as a release blocker.
- If two teachers get stuck at the same step, change that step and retest with fresh participants before adding more instructions.

Prioritize recovery, the first question, marks, answer space and review if the work must be staged. These are the places where QEDraft can save teachers the most repeated effort on every test.
