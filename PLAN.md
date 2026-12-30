## Repo Snapshot

| Area | Details |
| --- | --- |
| Runtime | Node 24, npm, Vite 8, browser ES modules. Tiptap 3 / ProseMirror, MathLive, Compute Engine, docx. |
| Entry and state | `index.html` → `app.js`. Root modules `authoring.js` and `history.js` manage edits. `storage.js` persists `qedraft.library.v1` and separate preferences in localStorage. |
| Output | `pagination.js` and `review-panel.js` prepare student pages. `answer-print.js` prints the private key separately. `word-export.js` creates DOCX. |
| Checks | From repo root, `npm ci` if dependencies are missing. `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test` (root `*.test.js`), `npm run build`. CI uses `.github/workflows/test.yml`. |
| Browser | `npm run test:browser -- two-tabs flow` selects suites in `tests/`. Omit the filter for all. `tests/run-all.js` builds in a temporary directory. Use installed Chrome/Chromium or set `QEDRAFT_CHROME_PATH`. DOCX checks use `unzip`. |
| Audit baseline | Lint, typecheck, unit tests and the temporary production build passed. Browser suites run here were `data-safety`, `flow`, `output-integrity`, `remote-pictures` and `two-tabs`. All five passed. |

## Ordered Tasks

### T-01 Keep one corrupt record from blocking startup

- **Tier** `judgment`
- **Files** `storage.js`, `storage.test.js`, `tests/two-tabs.browser.js`
- **Context to load** `readableTest`, `readLibrary`, `snapshot`, `loadLibrary`, existing unreadable-test cases.
- **Change** Validate before `snapshot`, which crashes on `questionBank:{}`. Use raw recovery for non-array `questionBank`, `titleTemplates` or `damaged`. On load and sync quarantine bad documents and invalid list entries unchanged in `damaged`. Require string IDs and titles, a question tree for bank entries and a block array for saved titles. Give the existing `qa`/`qb` fixtures real `freshQuestion()` values. Reject null nodes, non-string types and non-array content in doc, preface, prompts and present answers/schemes. Reject duplicate question IDs and fourth-level children. Preserve legacy doc-only records.
- **Verify** `node --test storage.test.js` and `npm run test:browser -- two-tabs`. Malformed lists preserve raw bytes. With active prompt `content:[null]`, the good sibling opens, saves edits and permits downloading the damaged record.

### T-02 Distinguish edits made in the same millisecond

- **Tier** `mechanical`
- **Files** `storage.js`, `app.js`, `storage.test.js`
- **Context to load** `saveSoon`, `indexTests`, `snapshot`, `sameTest`, `mergeLibrary`, `twoTabs` test helper.
- **Change** In `saveSoon` also set `active.revision = crypto.randomUUID()`. Index by nonempty revision string, falling back to `updated` for legacy records. Keep numeric `updated` for sorting. Never regenerate on retry, selection, delete or restore. Exclude revisions from v1 downloads.
- **Verify** `node --test storage.test.js`. Save A then B with identical timestamps and different revisions. Assert both texts, B active on its copy, no duplicate on retry. Sync a single edit with the base timestamp.

### T-03 Respect cleared storage and make recovery controls truthful

- **Tier** `judgment`
- **Files** `app.js`, `storage.js`, `storage.test.js`, `tests/two-tabs.browser.js`
- **Context to load** `storage` listener, `persist`, `syncOtherTabs`, `retrySave`, `libraryRecovery`, `saveLibrary`.
- **Change** Latch a cleared state on key removal or a non-null to null read. Keep edits in memory. Block all writes including focus and pagehide until explicit Retry rereads, merges and saves successfully. On initial parse failure hide ineffective Retry, keep raw download and explain reload after repair. For transient sync errors Retry must reread even when clean.
- **Verify** `node --test storage.test.js` and `npm run test:browser -- two-tabs`. Clear in B, focus and edit A. Key stays absent beyond 220 ms. Retry restores once. Invalid JSON remains byte-identical.

### T-04 Serialize cross-tab read, merge and write

- **Tier** `judgment`
- **Files** `app.js`, `storage.js`, `library.js`, `tests/two-tabs.browser.js`
- **Context to load** `saveLibrary`, `persist`, `canSwitchTest`, `switchDocument`, `addDocument`, `titleDialog`, callers testing save results.
- **Change** After T-02/T-03 extract `commitNow(): boolean` in `app.js`. Have `persist()` return `Promise<boolean>` through a `storage.js` helper wrapping `navigator.locks.request(storageKey, commitNow)`. Check dirty/cleared/busy flags and run `saveLibrary` inside the lock. Keep dirty on error. Await success before switch, delete, dialog close or success notices. Propagate promises through `titleDialog` and picker callbacks. Recheck originating test after waits. Flush when hidden. Use guarded synchronous `commitNow` as best effort on final pagehide or without Web Locks.
- **Verify** `npm run test:browser -- two-tabs flow data-safety`. Hold the lock in a third page. Save different tests in A/B. Both stay dirty until release, then survive reload. Repeat on one test for one conflict copy.

### T-05 Invalidate stale undo history for inactive tests

- **Tier** `mechanical`
- **Files** `app.js`, `tests/two-tabs.browser.js`
- **Context to load** `applyMerge`, `switchDocument`, `selectionByTest`, `history.js` methods `reset` and `open` (read only).
- **Change** For every `updated` ID in `documents` and `deleted`, call `history.reset(item)` and `selectionByTest.delete(item)` before the active-only branch. Clear `selectionByQuestion` for its current question IDs. Preserve local conflict-copy history. Rebuild the active editor only if the queued callback still owns that document.
- **Verify** `npm run test:browser -- two-tabs`. Edit Alpha in A, switch A to Beta, edit Alpha in B, reopen Alpha in A. Undo starts disabled. Type once and undo to B’s text. Beta retains its history.

### T-06 Reject stale library and reuse selections

- **Tier** `judgment`
- **Files** `library.js`, `app.js`, `tests/two-tabs.browser.js`
- **Context to load** `chooseDocument`, `recentlyDeleted`, `reuseDialog`, `saveHeading`, `syncOtherTabs`.
- **Change** Captured rows can autosave edits into Recently deleted. Before open, copy, restore, purge, reuse, rename or replace, sync and resolve the ID against the live collection and template flag. On a missing or moved ID abort, refresh the list, announce the change and focus a remaining control. Never splice at -1 or restore twice.
- **Verify** `npm run test:browser -- two-tabs progress`. B deletes Alpha while A views the picker from Beta. A stays on Beta. Two restores yield one Alpha. Remote bank removal prevents stale insertion.

### T-07 Stop reporting failed library writes as saved

- **Tier** `judgment`
- **Files** `app.js`, `library.js`, `tests/flow.browser.js`
- **Context to load** `persist` catch, `applyMerge`, `saveHeading.store`, `recentlyDeleted`, `saveLibraryChange`, flow’s quota stub.
- **Change** After T-04 gate success notices and restored-item Open buttons on a successful write. A failed merge can still change the ID and title. Refresh them without “Both versions are saved”. Keep changes dirty, show “Changes unsaved” inside covering dialogs and retry the staged write without repeating mutations. Clear feedback on success.
- **Verify** `npm run test:browser -- flow two-tabs`. Force `QuotaExceededError` on title save, restore and a conflict. Assert no success message, then restore writes, retry and reload. Each item exists exactly once.

### T-08 Protect unconfirmed instruction edits

- **Tier** `judgment`
- **Files** `app.js`, `setup-panels.js`, `tests/flow.browser.js`, `tests/two-tabs.browser.js`
- **Context to load** `mountInstructionsPanel`, `instructionsDraft`, `busyTest`, `finishEditing`, `leaveSetup`, `closeSetupEditor`, `beforeunload`, flow’s “formatted instructions”.
- **Change** While the replacement choice is pending, hold the test against sync, prevent unload and guard Done, panel switches, New, undo (including `undoSetup`), print and export before mutation. Focus the existing Replace/Cancel choice. Keep typing available. Replace commits once. Cancel restores the rich original. Queue sync after either decision.
- **Verify** `npm run test:browser -- flow two-tabs`. Edit a bold run. Done, New and remote edits preserve the draft. `beforeunload` is prevented. Cancel accepts remote data. Replace preserves both versions.

### T-09 Require consent for remote pictures pasted or dropped into prompts

- **Tier** `judgment`
- **Files** `app.js`, `tests/remote-pictures.browser.js`
- **Context to load** `SmartImage`, `createQuestionEditor` paste handlers, `pasteSmaller`, `keptHidden`, `refreshPictureWarning`, `showPictures`.
- **Change** Inspect accepted slices for HTTP(S) images before rendering, including drops, split and deferred paste. Replace the HTML-marker-only side effect with `picturesBlocked=true` on insertion. Clear `keptHidden` for new addresses. Render placeholders until Show pictures. Keep URLs in backups. Cancelled paste, local images and internal moves must leave consent unchanged.
- **Verify** `npm run test:browser -- remote-pictures pictures`. Paste and drop plain `<img>` HTML pointing at intercepted `pictures.test`. Zero requests through reload, preview and Word. Show pictures triggers loading. Cancelled mixed paste changes nothing.

### T-10 Bound imported drawing and layout attributes before rendering

- **Tier** `judgment`
- **Files** `storage.js`, `graphics.js`, `word-export.js`, `tests/errors.browser.js`
- **Context to load** `validateDocument`, `validateGraphic`, `drawWork`, Word `render` cases `diagram`, `workingSpace`, `subquestionRow` and `table`.
- **Change** Reuse `validateGraphic`’s synchronous bounds on import. Require string expressions ≤180 characters, finite work heights 12–800 px, 1–4 positive finite weights and integer cells with `start >= 0`, `span >= 1`, `start + span <= weights.length`. Require integer table spans 1–1,000 with rowspan ≤ remaining rows. Apply existing style allowlists to every marked node, rejecting non-string non-null values. Before Word drawing run full diagram validation after engine load and clamp work height as in the editor.
- **Verify** `npm run test:browser -- errors pagination remote-pictures`. Reject invalid polygon, height, weights and fractional span fixtures without replacing the open test. Valid legacy tables, graphs and private answers still import.

### T-11 Keep downloaded backups reopenable

- **Tier** `mechanical`
- **Files** `storage.js`, `library.js`, `app.js`, `storage.test.js`, `tests/flow.browser.js`
- **Context to load** `nativeFile`, `storedTest`, `readNative`, `downloadEditable`, file input’s import size check.
- **Change** Share a 12,000,000-byte inclusive limit. Serialize compact v1 JSON. If larger and an assessment exists, substitute `emptyDoc` for the redundant top-level `doc` and remeasure UTF-8 bytes. Preserve legacy docs, answers and schemes. If still oversized, deliver the recovery file with an explicit warning that import exceeds the limit.
- **Verify** `node --test storage.test.js` and `npm run test:browser -- flow teacher-answers`. Compose 160 questions × 160 alternating bold/italic “class ” runs. Pretty JSON measured 12,874,595 bytes. Assert compact output fits, reimports and preserves the last run. Test multibyte text and oversized fallback.

### T-12 Stop late imports from switching away from newer work

- **Tier** `judgment`
- **Files** `app.js`, `tests/progress.browser.js`
- **Context to load** `chooseFile`, `fileInput.onchange`, `editRevision`, `addDocument`, `switchDocument`.
- **Change** Capture an incrementing import ID, active object and `editRevision` before waiting. Recheck after reading and after saves, just before switching. Ignore superseded results and errors. On edits, switches or an open modal stay put and offer “Open imported test” for the parsed result. Revalidate on acceptance. Always finish progress. Preserve image insertion guards.
- **Verify** `npm run test:browser -- progress pictures`. Defer `File.prototype.text`, start import, create another test, type and resolve. New text remains visible and saved. Explicit acceptance opens one copy.

### T-13 Plot only real function values

- **Tier** `mechanical`
- **Files** `graphics.js`, `graphics.test.js` (new)
- **Context to load** `prepareGraphic`, `parseFunction`, `drawGraphic` function sampling loop.
- **Change** Using only `.re` draws a false zero line for negative square roots. Extract a sampler returning `number | null`. Return null for nonzero imaginary parts, non-finite or out-of-range results and evaluation errors. Reset `previous` on null so preview and Word start a new SVG subpath.
- **Verify** `node --test graphics.test.js`. Load the engine through `prepareGraphic`. For JS string `'\\sqrt{x}'` assert null at −4, 0 at 0 and 2 at 4. For `1/x` assert a gap at 0 and two separate runs.

### T-14 Preserve code and question labels in Word

- **Tier** `judgment`
- **Files** `word-export.js`, `tests/output-integrity.browser.js`
- **Context to load** `exportWordFile` helpers `inline`, `paragraph`, `render` and test helpers `file`, `word`, `parts`.
- **Change** Default recursion drops `codeBlock` text and can repeat labels. Emit a Word paragraph preserving spaces, line breaks and tabs. Consume `pendingLabel` once on the first eligible paragraph or separate leading line. Clear inherited labels before descending into tables, lists and wrappers. Preserve grouped parent/part labels.
- **Verify** `npm run test:browser -- output-integrity subquestions`. Unzip `word/document.xml` for a normal paragraph, a two-line code block and a table. Both code lines and the question number occur once in order. No answers or schemes appear.

### T-15 Recover Word exports from unreadable remote images

- **Tier** `judgment`
- **Files** `word-export.js`, `tests/remote-pictures.browser.js`
- **Context to load** `render` image case, `png`, test route handler and `word` helper.
- **Change** Abort each remote fetch including body read after 10 seconds. On HTTP failure, timeout, decode or conversion error call `leaveOut()` once and emit the existing alt-text placeholder. Never fetch blocked URLs. Revoke object URLs and clear timers in `finally`. Local conversion failures remain export errors.
- **Verify** `npm run test:browser -- remote-pictures`. Mock a 200 text response, a stalled request and a valid PNG. The DOCX contains two placeholders and one drawing, reports two omissions and re-enables export.

### T-16 Keep delayed Word dialogs tied to the originating test

- **Tier** `mechanical`
- **Files** `app.js`, `tests/flow.browser.js`
- **Context to load** `downloadWord`, `wordLimits`, `saveCopyHere`, flow’s delayed `word-export` route.
- **Change** Snapshot test object, `editRevision`, title and limitations. Show fallback/error dialogs only for that test and revision with no other modal open. Otherwise release progress and the export guard, naming the original test in a nonmodal notice. Approved downloads may finish under the original filename. Never retry against another test.
- **Verify** `npm run test:browser -- flow progress`. Delay the Word chunk, switch tests, open Add a table, then abort the chunk. The table dialog retains its fields, no wrong-test recovery action appears and another export can start.

### T-17 Preserve inherited part spacing through import and font edits

- **Tier** `mechanical`
- **Files** `storage.js`, `setup-panels.js`, `tests/details.browser.js`
- **Context to load** `validateAssessment.printStyle`, `mountTypographyPanel`, `mountLayoutPanel`, `authoring.js` stacked gap calculation (read only).
- **Change** Cleaning every print field forces 6 pt, overriding inherited `subquestionDefaults.rowGap`. Import `printStyle.subquestionGap` only if finite, including zero. In `liveFields` pass the changed field to typography. Update only that property and skip unchanged values so rounded tab widths and inherited gaps survive.
- **Verify** `npm run test:browser -- details subquestions`. Import two stacked parts with row gap 24 px, change font and reopen a backup. The first row stays 24 px. Repeat with explicit gaps 0 and 9 pt and expect 0 and 12 px.

### T-18 Reuse the question index within each render

- **Tier** `judgment`
- **Files** `question-order.js`, `app.js`, `review.js`, `print-checks.js`, `question-order.test.js`
- **Context to load** `sectionNames`, `indexQuestions`, `refreshStats`, `renderQuestionEditors.visit`, `testIssues`, `printChecks`.
- **Change** Count section names once. Compute sibling indices with Map counters keyed by sibling array. Replace repeated scans with `byId` for selection and `byQuestion` for children. Pass the index from `printChecks` to `testIssues(assessment, index = indexQuestions(assessment))` for positions and paths. Never cache across mutations.
- **Verify** `node --test question-order.test.js print-checks.test.js` and `npm run test:browser -- large-test organization`. Assert repeated section names, nested indices and duplicate-label descriptions before and after a move. Unchanged outline rows retain identity.

### T-19 Remove the duplicate end-mark branch

- **Tier** `mechanical`
- **Files** `authoring.js`, `marks.test.js`
- **Context to load** `composeAssessment.render` placement `end`, `appendMark`, existing end-mark test.
- **Change** Delete `promptEnd` and its identical branches. Call `appendMark(prompt,total,format,placement)` once and push prompt, structural remainder and tail once in that order. Preserve the empty-prompt fallback, authored nodes and child layout.
- **Verify** `node --test marks.test.js`. Add diagram-first and grouped-parts cases. Exactly one parent mark precedes the structural content and composing twice leaves the input unchanged.

### T-20 Flag prompts containing only layout objects

- **Tier** `mechanical`
- **Files** `review.js`, `authoring-safety.test.js`
- **Context to load** `emptyPrompt`, `testIssues`, protected-blank test.
- **Change** A page break alone currently passes the prompt check. Treat `pageBreak`, `workingSpace`, `tabCharacter`, `hardBreak` and whitespace alone as empty. Recurse into text containers including `codeBlock`. Preserve meaningful pictures, diagrams, tables, equations and parents with children. Keep private answers and schemes out of student checks.
- **Verify** `node --test authoring-safety.test.js print-checks.test.js`. Each layout-only leaf gets one prompt warning even with marks or an answer. An image-only leaf and a parent with parts get none.

### T-21 Let teachers remove whole-test templates to recover space

- **Tier** `judgment`
- **Files** `library.js`, `styles.css`, `tests/progress.browser.js`
- **Context to load** `chooseDocument(true)`, `recentlyDeleted`, `.test-library-row`, progress’s empty-list test.
- **Change** Templates currently only create copies. Add a sibling “Delete template…” button named for each template. Confirm with Cancel focused. Move by ID to Recently deleted using T-06/T-07. Preserve `template:true`, current test, copies and private data. Restore announces destination and focuses the next action or Done.
- **Verify** `npm run test:browser -- progress keyboard accessibility-forms`. Save, cancel deletion, delete, restore and permanently remove a template. Verify collection membership after each reload and unchanged source test.

### T-22 Restore keyboard focus when dismissing menu dialogs

- **Tier** `mechanical`
- **Files** `app.js`, `dialogs.js`, `tests/keyboard.browser.js`
- **Context to load** top-bar `menus` keydown/click handlers, `createDialogs.open`, `close`, `returnToEditor`, keyboard “Menus” case.
- **Change** Before `closeMenus()` hides a keyboard-selected command, capture its trigger. Return to that enabled, connected trigger on dismissal. Preserve mouse-initiated editor focus and successful question navigation. Arrow keys should wrap among visible enabled buttons only.
- **Verify** `npm run test:browser -- keyboard flow`. From `#fileBtn` press Down, Down, Enter, Escape. Focus returns to `#fileBtn`. A disabled Word item cannot trap arrows. Mouse dismissal still restores the editor.

### T-23 Fail fast on misspelled browser suite names

- **Tier** `mechanical`
- **Files** `tests/run-all.js`
- **Context to load** `wanted`, `suites`, temporary build and cleanup.
- **Change** A mixed valid and invalid filter silently runs only the valid suite. Compare all requested basenames against discovered `*.browser.js` names before building. Report every unknown name and exit nonzero. Deduplicate valid names and retain unfiltered discovery. Move build and preview startup under the cleanup guard so either failure removes only the runner’s temporary directory.
- **Verify** `npm run test:browser -- flow misspelled` fails before build and names `misspelled`. `npm run test:browser -- flow flow` runs one suite and exits zero.

## Do Not Touch

- Keep `output/pdf/` fixtures, `dist/`, `node_modules/`, `package-lock.json`, `package.json` and `.github/workflows/test.yml` unchanged.
- Preserve v1 file compatibility, existing storage keys and separation of teacher answers from student print and Word output. No unrelated editor, pagination, theme or dependency rewrites.
