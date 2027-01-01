# QEDraft

QEDraft is a browser-based mathematics test editor. The printed pages are where a test is written: the title, the questions, their marks, answer spaces, equations and graphs are all changed in place.

It saves the library in local storage for the current browser profile and site. Use **Export → QEDraft file** to keep an editable backup.

## Two editors, one test

| | Document Editor | Question Editor |
| --- | --- | --- |
| For | The whole test, on its pages | One question at a time |
| Opens with | The switch in the header, or `?view=document` | The switch in the header, or `?view=question` |

Both change the same saved test and share one undo history, so going from one to the other changes nothing. The browser remembers which one was open last. Tests saved by earlier versions open as they are. The saved format has two optional additions, `rich` and `plain` in the lines of the title, for formatting that is given to a title on the page.

### How a page is written on

- `authoring.js` composes the test into one document, and `pagination.js` lays that out on pages. The pages on screen, in Review & print and on paper come from the same layout.
- `page-regions.js` knows which parts of that document are words of the test. `page-writing.js` lets only those change, and puts them back into the test. Numbers, letters, marks and totals stay generated.
- Everything drawn over the page (`page-overlay.js`, `page-context.js`, `page-space.js`, `page-move.js`, `page-insert.js`, `page-running.js`) is in `#pageTools`, outside the document. Printing uses clean copies of the pages, so none of it can print.
- `view-layout.js` arranges the sidebar, the properties and the maths bar around the pages. `page-list.js` draws the list of pages, and `page-inspector.js` the properties.

## Local development

Use Node.js 24 to match CI. Run `npm ci` to install the locked dependencies, then `npm run dev` and open the URL Vite prints.

| Command | Purpose |
| --- | --- |
| `npm run check` | Run ESLint, TypeScript checks, Node tests and a production build |
| `npm run test:browser` | Build in a temporary directory and run all Chrome suites |
| `npm run test:browser -- large-test math-editor` | Run selected suites against a temporary build |
| `npm run build` | Generate the static site in `dist/` |

The `document-*` suites test the Document Editor. The other suites open the Question Editor unless they ask for something else.

Browser tests use Chrome or Chromium. Set `QEDRAFT_CHROME_PATH` if the executable is in a custom location. Set `QEDRAFT_TEST_JOBS=1` to run suites sequentially when investigating timing issues.

The files in `output/pdf/` include reference documents used by the tests. Keep them when cleaning generated build files. To inspect new exports, point `QEDRAFT_OUTPUT` at a separate, existing temporary directory.

## Performance checks

A blank document loads the app and editor scripts. Equation rendering loads MathLive and its stylesheet on demand. Function graphs load Compute Engine, and Word export loads the document writer. Check the browser network panel on a fresh profile when changing these imports.

To inspect typing latency, start the dev server on port 5173 and run `node tests/large-test.browser.js` in another terminal. This reports median and 95th percentile input-to-frame times. Compare runs on the same machine with other tests stopped.
