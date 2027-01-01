# QEDraft

QEDraft is a browser-based mathematics test editor. It saves the library in local storage for the current browser profile and site. Use **Save a copy → QEDraft file** to keep an editable backup.

## Local development

Use Node.js 24 to match CI. Run `npm ci` to install the locked dependencies, then `npm run dev` and open the URL Vite prints.

| Command | Purpose |
| --- | --- |
| `npm run check` | Run ESLint, TypeScript checks, Node tests and a production build |
| `npm run test:browser` | Build in a temporary directory and run all Chrome suites |
| `npm run test:browser -- large-test math-editor` | Run selected suites against a temporary build |
| `npm run build` | Generate the static site in `dist/` |

Browser tests use Chrome or Chromium. Set `QEDRAFT_CHROME_PATH` if the executable is in a custom location. Set `QEDRAFT_TEST_JOBS=1` to run suites sequentially when investigating timing issues.

The files in `output/pdf/` include reference documents used by the tests. Keep them when cleaning generated build files. To inspect new exports, point `QEDRAFT_OUTPUT` at a separate, existing temporary directory.

## Performance checks

A blank document loads the app and editor scripts. Equation rendering loads MathLive and its stylesheet on demand. Function graphs load Compute Engine, and Word export loads the document writer. Check the browser network panel on a fresh profile when changing these imports.

To inspect typing latency, start the dev server on port 5173 and run `node tests/large-test.browser.js` in another terminal. This reports median and 95th percentile input-to-frame times. Compare runs on the same machine with other tests stopped.
