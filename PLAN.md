# QEDraft upgrade plan

Reviewed January 1, 2027 · First release implemented · Richer native graphs implemented; remaining milestones planned

**Main goal — make writing and arranging a math test faster and easier.** A teacher should be able to type a question, add parts and math, set marks, leave writing space and check the printed result without repeatedly switching panels or losing the cursor.

**Out of scope for now** — automatic answer keys and grading, shuffled or alternate test versions, onboarding and changes to template access. Leave existing features intact.

## Comparison and evidence

[Paper Builder’s interactive overview](https://builder.vertexmath.org/welcome/) describes its editing, layout and printing tools. Its [FAQ](https://builder.vertexmath.org/welcome/) covers storage, sharing, offline use and import limitations. This comparison uses the vendor’s public descriptions, not a hands-on test of signed-in features. The [dashboard](https://builder.vertexmath.org/dashboard) exposed no readable controls in the research view. The vendor lists its core layout tools in the free tier.

The QEDraft baseline comes from the current working tree, including the existing uncommitted UI changes, browser test definitions and local desktop screenshot. No live usability study was performed. Priorities are recommendations based on recurring teacher tasks. “Missing” means no corresponding workflow was found in the reviewed implementation.

| Teacher task | Paper Builder offers | QEDraft today | Upgrade |
| --- | --- | --- | --- |
| Arrange questions | Independent questions side by side, adjustable divider, grid transpose and equal space per block | **Partial.** Reordering, one to four columns of parts, spacing, borders and drag resizing. Main questions flow in one column | 3 |
| Format responses | Aligned side boxes and preset choice layouts | **Partial.** Lettered lists in columns, resizable blank, lined, grid and axes spaces plus inline boxes. No aligned side column for responses | 1, 3 |
| Enter math quickly | Dollar-delimited LaTeX in prose, backslash lookup and 43 formula shortcuts | **Partial.** Searchable symbols and structures, quadratic formula, shortcuts and LaTeX editing. No equivalent prose-to-formula workflow found | 2 |
| Build complex figures | Reopenable Desmos graphs and geometry constructions, pictures beside prompts | **Partial.** Editable native function graphs, axes, number lines, shapes and resizable images. No comparable construction workspace | 3, 5 |
| Save paper | Two identical half sheets, duplex cut sets, two consecutive pages on one sheet | **Partial.** Paper size, orientation, margins and browser print/PDF. No built-in sheet arrangement preview | 4 |
| Reuse existing materials | Paste from other editors, no direct Word import per the FAQ | **Opportunity.** QEDraft has paste, a searchable question bank and Word export. Bank insertion closes the dialog and Word files cannot be opened directly | 1, 5 |

**Preserve the existing strengths.** Keep editing directly on printed pages, focused question editing, nested marks, the reusable question bank, Word export, account-free local use and clickable print warnings. Keep one source document and one pagination engine. A feature omitted from Paper Builder’s overview is not evidence that it lacks it.

## Delivery order

### 1. Write a test without losing your place · First release

Start with the controls teachers already use. The selected question has a floating toolbar, a properties panel and an actions menu. Make their roles clear and avoid adding another permanent toolbar.

- **Add the next item in place.** Give the existing insertion control between questions a visible **+ Question** label on hover or keyboard focus. Show exactly where the new question will appear. Focus its first line and scroll only enough to keep it visible. Keep **Add part** beside the current prompt and clearly distinguish a sibling part from a nested part.
- **Make common edits local.** Keep marks, parts and writing space within reach on the selected question. Use the side panel for precise sizing, numbering and pagination. Match labels across both surfaces. Keep floating controls clear of the current line and suppress them while typing. Retain shortcuts and show them in tooltips.
- **Reduce repeated formatting.** Offer **Add another like this** to reuse the current question’s part layout, choice arrangement and writing space with fresh numbering, empty text and unset marks. Keep **Duplicate** for copying content. Make both actions reversible in one undo.
- **Make response layouts visual.** Preview lined, blank, grid and axes areas before inserting. Show line count or height while resizing. Offer printable lettered choices and true/false layouts directly from the choice control. Allow changing columns without retyping options.
- **Reuse multiple questions in one visit.** Add checkboxes to the question bank while keeping single-click insertion. Show selected order, total marks and insertion point. Insert the set together and return focus after it. One undo removes the set.

**Done when** a teacher can write a multipart question, set marks, add four lines of work space, repeat the layout and insert two bank questions without opening test-wide settings. Check cursor position, numbering, marks, undo and redo after every step.

### 2. Make math entry feel like ordinary writing · Next

- Extend the existing math search with recent items, rendered formula previews, common names and personal shortcuts. Let a backslash open search at the cursor. Enter inserts the highlighted result and Escape restores the original text and caret.
- Support optional dollar-delimited LaTeX in prose and paste. Preserve prices, escaped delimiters and incomplete input. Show a preview when conversion is ambiguous. One undo restores the source.
- Make the next editable slot obvious in fractions, roots and powers. Test keyboard movement into and out of nested expressions and back to prose. Preserve existing shortcuts and avoid intercepting ordinary text navigation.

**Done when** a teacher can type a sentence containing a fraction and an exponent, continue the sentence, then edit the numerator without using the mouse. Pasting a price alongside an equation must preserve both.

### 3. Fit questions on the page with less trial and error

- **Start with spacing.** Add **Distribute remaining space** for selected questions on the current page. Respect minimum writing space, manual breaks and locked heights. Preview the result and undo it in one step. If it cannot fit, identify the blocking item and offer to move it to the next page.
- **Make layout changes visible.** Preview part grids before applying them. Offer **Swap rows and columns** and aligned response boxes. Show where content will land during a move, including whether a question will cross a page boundary.
- **Then add side-by-side placement.** Put **Place beside** in the move menu. Support two independently numbered questions or a picture beside a prompt. Provide a draggable divider, keyboard width controls and **Stack again**. Keep reading order consistent in the outline, print and Word.
- **Make overflow actionable.** Extend the existing print checks with an on-page warning next to clipped content. Offer an appropriate fix such as resizing a figure, reducing excess blank space or allowing a split. Never silently shrink text or remove working space.

**Done when** a teacher can fit two short questions alongside one another, move a tall diagram and resolve a spill onto the next page. Undo must restore the original layout. Check marks, numbering and reading order after each move.

### 4. Make print review predictable

Keep full-size output as the default. Combine the existing Print and PDF routes into **Review & print**, with clear browser PDF instructions. Keep Word and editable file downloads distinct. Preserve the current selection and scroll position when closing review. When a teacher follows a warning, return to the affected item.

Later, add illustrated **Two identical copies** and **Two different pages** options. Preview the physical sheet, cut guide, effective text size, duplex order and sheet count. Leave unused space blank on odd final pages.

**Done when** the editor, thumbnails, review and full-size PDF agree on page breaks. Verify Letter and A4, a two-sided half-sheet quiz and a four-page packet printed on two sheets.

### 5. Test larger improvements against time saved

- **Word import.** Pilot local DOCX import, including exports from Google Docs. Preview detected questions, marks, choices, images and editable equations. Allow splitting and merging before insertion. Flag unsupported content at its source. Compare correction time against pasting and retyping on ten teacher-supplied tests.
- **Richer diagrams.** Start with multiple curves, labeled points and intersections in the native graph tool. Test whether teachers can reopen and edit one curve without rebuilding the figure. Consider more complex geometry tools only after validating demand.

Defer cloud sync, sharing, offline installation and library reorganization while the core editing workflow is the priority.

## Implementation and validation notes

- **Document model** — start in [schema](src/model/schema.js), [file validation](src/model/file.js) and [derived marks](src/model/derive.js). Preserve existing question IDs, remap duplicates and bank insertions, and migrate version 2 files without changing their printed appearance. Test old templates and bank records as well as files.
- **Output** — extend [review](src/ui/dialogs.js), [checks](src/model/check.js), [page layout](src/page/layout.js) and [Word export](src/word.js). Derive each output from the same saved content and question order. Arrange physical sheets only after pagination.
- **Interaction** — reuse [header](src/ui/bars.js), [selection controls](src/ui/frame.js), [properties](src/ui/inspector.js) and [math catalog](src/math/catalog.js). Keep frequent actions beside the selected question. Provide a keyboard alternative to every drag and text cues for every color indicator.
- **Usability test** — record a baseline with five teachers on the current editor. Ask each to create a three-question test with a multipart equation, a choice list and a diagram, adjust writing space, move a question and check the PDF. Repeat with equivalent content after each milestone. Record time, wrong insertions, unexpected cursor jumps, panel switches and requests for help.
- **Proposed release targets** — at least four of five teachers complete the task unaided, with a 25% reduction in median completion time from baseline. Reject changes that lose content, alter marks unexpectedly or clip printed material. These are targets, not measured results.
- **Regression coverage** — run the existing unit and [browser suites](tests/) for future implementation changes. Add cases for keyboard-only editing, narrow screens, large text, both themes, nested parts, bulk insertion, repeated layouts, undo and print fidelity. Verify older files still open and print correctly.

## First-release implementation record

Delivery 1 is implemented: labeled insertion points with keyboard access, local sibling and nested part controls, shared visual answer-space and choice pickers, layout reuse, and ordered bank selection. Layout reuse clears prompts and marks while retaining parts, choice columns, tables and writing-space sizes. Duplicate retains content. Both actions and bulk insertion have isolated undo boundaries.

No saved document attributes or file version changed in this release. Existing files, bank records and templates continue through the same schema and pagination engine. Deliveries 2–4 and the Word-import and geometry research pilots remain future work. Delivery 5 now includes native graphs with multiple editable curves, labeled points and optional numerical intersections; teacher validation of time saved remains pending.

Automated coverage includes the first-release workflow, cursor placement, numbering, nested marks, ordered bank insertion across searches, undo/redo, keyboard insertion, and response controls at narrow widths with large text and dark colors. The existing print, file, layout, writing and accessibility suites remain regression checks. The five-teacher baseline and usability targets above require a separate study; no completion-time improvement has been measured.
