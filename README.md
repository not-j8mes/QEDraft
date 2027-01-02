# QEDraft

QEDraft is a browser-based mathematics test editor for teachers. The test is written directly on its printed pages: the title, the questions, their parts and marks, equations, graphs, tables, pictures and answer spaces are all changed where they are on the paper.

Tests are kept in the browser, for the current browser profile and site. Nothing is sent anywhere. Use **Export → QEDraft file** to keep an editable backup, or to move a test to another computer.

## Writing faster

The selected question's tools let you add a sibling or nested part, set marks and preview answer spaces or choices. Use **Add another like this** to repeat its empty layout; **Duplicate** copies its content. In the question bank, select several questions in the order you want, then insert the set in one undoable step. Selections stay while you search.

Function graphs support up to six editable curves, 30 labeled points and optional approximate intersections. Choose **Diagram → Function graph**, then use **Add curve**, **Add labeled point** and **Show intersections** in Properties. Distinct line patterns and a legend identify curves on black-and-white printouts. Intersection detection samples the visible window; it may miss very close or rapidly oscillating roots.

**Import a Word document or a PDF.** **Insert → Import Word or PDF…**, or **My tests → Import Word or PDF**, turns a .docx, .doc or .pdf file into a new test that can be changed like any other. Questions, parts, marks, numbers such as A1., B(ii) and IV., side-by-side layouts, tables, pictures and the empty room for answers are kept, and every line is shown for review first. Questions that stand in two columns are put one under another. A PDF is shown beside what was found in it. Equations made in Word stay equations. In a PDF they are worked out from the page, and those that are pictures stay pictures. Only the words of a .doc file can be read. A scanned PDF cannot be read. Files are read in the browser and are not sent anywhere.

**Paste a whole test.** **Insert → Paste questions…** reads question numbers, parts, answer choices, marks and maths out of text copied from Word, Google Docs, a PDF or a website. Every line is shown for review first, and can be changed, made into something else or left out. All of it goes in as one undoable step. Detection is a guess, so lines that look wrong are marked. Pictures are not brought in. Pasting numbered questions straight onto the page offers the same review.

**Two columns with answer space** puts the parts of a question beside each other with room under each one. Parts that already have a space or choices keep them. The room left on the page is shown at the bottom of the page and of the window.

Triangles, rectangles and polygons can have named corners, side lengths, angle arcs, right-angle marks and dashed lines. Drag the corners, labels and line ends on the page, move them with the arrow keys, or press one to change its words in Properties. Lengths and angles are only labels: they are not measured from the drawing.

## How it works

**A test is one document.** The same ProseMirror document is written in, saved and printed. Its schema is in `src/model/schema.js`. Question numbers, letters, marks and totals are worked out from it in `src/model/derive.js` and are never saved, so they cannot be out of step.

**There is one layout.** `src/page/layout.js` keeps the whole test in one column and puts a gap into it wherever a page ends. Print, the review before printing and the small pages in the sidebar show that same column through a window for each page, so paper always matches the screen. Everything that helps with writing is drawn in a layer of its own over the pages and cannot print.

**Question mode** shows one question of the same document without the rest. It has no data of its own.

| Folder | What is in it |
| --- | --- |
| `src/model/` | The document, its numbers and marks, files, the browser's database and the checks before printing |
| `src/page/` | Pages, headers and footers, how each block is drawn, and the styles that reach the paper |
| `src/edit/` | Changes to questions and pages, what the keys do, and pasting |
| `src/import/` | Reading Word documents and PDFs, and putting what is in them in reading order |
| `src/math/`, `src/graphics/` | Equations and their symbols, graphs and diagrams |
| `src/ui/` | The bars, sidebar, properties, menus, dialogs and the tools over the page |
| `src/styles/` | The look of the window. None of it reaches the paper |

`src/app.js` joins these into one open test, `src/commands.js` has everything that can be done to it, and `src/shell.js` has the modes, zoom, keys and files of the window. `src/word.js` writes Word files.

Tests and `.qedraft` files made before this version have a different format and cannot be opened. Tests that an earlier version saved in the browser are left where they are.

## Local development

Use Node.js 24 to match CI. Run `npm ci` to install the locked dependencies, then `npm run dev` and open the URL Vite prints.

| Command | Purpose |
| --- | --- |
| `npm run check` | Run ESLint, TypeScript checks, unit tests and a production build |
| `npm test` | Run the unit tests beside the code in `src/` |
| `npm run test:browser` | Build in a temporary folder and run all browser suites in Chrome |
| `npm run test:browser -- print writing` | Run only the named suites |
| `npm run build` | Make the static site in `dist/` |

The browser suites are in `tests/`:

| Suite | What it goes through |
| --- | --- |
| `workflow` | Local response controls, layout reuse, bulk bank insertion and keyboard access |
| `pasting` | Pasting a whole test, reviewing it and adding it as questions |
| `importing` | Word documents and PDFs that become tests (`QEDRAFT_SAMPLES` adds files of your own, with `:` between their paths) |
| `resizing` | Answer spaces that change size with their handle, lost releases, the edge of the window and page breaks |
| `reaching` | What is highlighted under the pointer, and that a press beside the words opens just that |
| `columns` | Parts in two columns, room left on a page, the insertion point and the selected question |
| `figures` | Labels, angles and lines on figures, dragging them, print and Word |
| `writing` | A whole test written on the page, mostly with the keys, and equations |
| `arranging` | Moving questions, parts and pages, page breaks and what is too tall for a page |
| `graphs` | Multiple curves, points, intersections, reopening, undo, print and Word |
| `content` | Answer spaces, graphs, pictures, tables, choices, headers, copying and pasting |
| `files` | Saving, My tests, the question bank, templates, files, Word and two open tabs |
| `views` | Window sizes, text sizes, both themes, question mode, zoom and accessibility |
| `print` | That paper matches the screen, and that nothing for editing is on it |

They use the installed Chrome. Set `QEDRAFT_CHROME_PATH` to use another Chrome or Chromium, `QEDRAFT_TEST_JOBS=1` to run one suite at a time, and `QEDRAFT_SHOTS` to an existing folder to get a picture of every step that fails.

To run one suite against the dev server, start `npm run dev` and run `node tests/writing.browser.js`.

`output/pdf/` has reference documents from earlier versions. Keep them when cleaning up build files.
