import './styles/theme.css'
import './styles/fonts.css'
import './page/page.css'
import './styles/workspace.css'
import './styles/app.css'
import {createApp} from './app.js'
import {createCommands} from './commands.js'
import {createShell} from './shell.js'
import {createShortcuts} from './shortcuts.js'
import {$} from './ui/dom.js'
import {createHeader,createStatus,createToolbar} from './ui/bars.js'
import {createDialogs} from './ui/dialogs.js'
import {createFrame} from './ui/frame.js'
import {createInspector} from './ui/inspector.js'
import {createNotices} from './ui/notices.js'
import {createMathbar} from './ui/palette.js'
import {createSidebar} from './ui/sidebar.js'

const app=createApp({element:$('paper'),canvas:$('canvas'),stage:$('stage'),scaled:$('scaled'),sheets:$('sheets'),bands:$('bands'),print:$('print')})
createNotices(app)
app.commands=createCommands(app)
app.keys=createShortcuts({
  equation:()=>app.commands.equation.run(),marks:()=>{const place=app.question();if (place) app.emit('marks',place.node.attrs.id)},
  question:()=>app.commands.question.run(),part:()=>app.commands.part.run(),
  undo:app.undo,redo:app.redo,find:()=>app.dialogs.find(),save:()=>app.save(),print:()=>app.dialogs.review(),open:()=>app.dialogs.library(),
},{mac:/Mac|iP(hone|ad|od)/.test(navigator.platform)})
app.dialogs=createDialogs(app)
createShell(app)
createHeader(app)
createToolbar(app)
createSidebar(app)
createInspector(app)
createMathbar(app,$('mathbar'))
createStatus(app)
createFrame(app)
app.start().then(()=>document.documentElement.dataset.ready='true')
// The browser tests read the test through this.
if (import.meta.env.MODE!=='production') Object.assign(globalThis,{qedraft:app})
