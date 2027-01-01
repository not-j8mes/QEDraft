// Every keyboard command, written once. Help, tooltips, the keys shown on screen, `aria-keyshortcuts` and
// the handlers all read this list. `Mod` is Command on a Mac and Control elsewhere.

/** @typedef {'writing'|'questions'|'math'|'list'|'test'} Scope */
/**
 * @typedef {object} Shortcut
 * @property {string} id
 * @property {string} label
 * @property {string[]} keys
 * @property {Scope} scope
 * @property {boolean} [native] The editor or the browser handles it, so it is only described here.
 * @property {boolean} [enabled]
 * @property {()=>any} [run]
 */

/** @type {Shortcut[]} */
const definitions=[
  {id:'bold',label:'Bold',keys:['Mod-b'],scope:'writing',native:true},
  {id:'italic',label:'Italic',keys:['Mod-i'],scope:'writing',native:true},
  {id:'underline',label:'Underline',keys:['Mod-u'],scope:'writing',native:true},
  {id:'equation',label:'Start an equation',keys:['Mod-Alt-e'],scope:'writing'},
  {id:'marks',label:'Change the marks',keys:['Mod-Alt-m'],scope:'writing'},
  {id:'pageBreak',label:'Start a new page',keys:['Mod-Enter'],scope:'writing',native:true},
  {id:'question',label:'Add a question',keys:['Mod-Alt-q'],scope:'questions'},
  {id:'part',label:'Add a part',keys:['Mod-Alt-p'],scope:'questions'},
  {id:'next',label:'Next question, from an empty last line',keys:['Enter'],scope:'questions',native:true},
  {id:'indent',label:'Make a question a part, from its start',keys:['Tab'],scope:'questions',native:true},
  {id:'outdent',label:'Make a part a question',keys:['Shift-Tab'],scope:'questions',native:true},
  {id:'choose',label:'Select the whole question',keys:['Escape'],scope:'questions',native:true},
  {id:'nextSlot',label:'Go through the boxes of an equation',keys:['Tab','ArrowLeft','ArrowRight'],scope:'math',native:true},
  {id:'acceptMath',label:'Finish the equation',keys:['Enter'],scope:'math',native:true},
  {id:'cancelMath',label:'Put the equation back as it was',keys:['Escape'],scope:'math',native:true},
  {id:'listRows',label:'Go through the questions',keys:['ArrowUp','ArrowDown'],scope:'list',native:true},
  {id:'listOpen',label:'Write in a question',keys:['Enter'],scope:'list',native:true},
  {id:'listMenu',label:'What to do with a question',keys:['Shift-F10'],scope:'list',native:true},
  {id:'listUp',label:'Move a question up',keys:['Alt-Shift-ArrowUp'],scope:'list',native:true},
  {id:'listDown',label:'Move a question down',keys:['Alt-Shift-ArrowDown'],scope:'list',native:true},
  {id:'undo',label:'Undo',keys:['Mod-z'],scope:'test'},
  {id:'redo',label:'Redo',keys:['Mod-Shift-z','Mod-y'],scope:'test'},
  {id:'find',label:'Find and replace',keys:['Mod-f'],scope:'test'},
  {id:'save',label:'Save now',keys:['Mod-s'],scope:'test'},
  {id:'print',label:'Review and print',keys:['Mod-p'],scope:'test'},
  {id:'open',label:'My tests',keys:['Mod-o'],scope:'test'},
]
/** @type {Record<Scope,string>} */
export const scopeNames={writing:'Writing',questions:'Questions',math:'In an equation',list:'In the list of questions',test:'Anywhere'}

const macNames={Mod:'⌘',Alt:'⌥',Shift:'⇧',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'}
const otherNames={...macNames,Mod:'Ctrl',Alt:'Alt',Shift:'Shift'}
/** @param {string} keys @param {boolean} mac */
export function keyText(keys,mac) {
  const names=mac?macNames:otherNames
  const parts=keys.split('-').map(part=>names[part]||(part.length===1?part.toUpperCase():part))
  // On a Mac the signs run together, except before a word such as Enter.
  return mac ? parts.reduce((text,part)=>text+(text && part.length>1?' ':'')+part) : parts.join('+')
}
/** @param {string} keys @param {boolean} mac */
export const ariaKeys=(keys,mac)=>keys.replace('Mod',mac?'Meta':'Control').split('-')
  .map(part=>part.length===1?part.toUpperCase():part).join('+')

const composing=event=>event.isComposing || event.keyCode===229 || Boolean(event.getModifierState?.('AltGraph'))
/** Whether a key press is these keys and nothing more. Text being composed, and AltGr, never are.
 * @param {any} event @param {string} keys @param {boolean} mac */
export function matchesKeys(event,keys,mac) {
  if (composing(event)) return false
  const parts=keys.split('-'),key=parts.pop()
  const held=name=>parts.includes(name)
  if (held('Mod')!==Boolean(mac?event.metaKey:event.ctrlKey) || (mac?event.ctrlKey:event.metaKey)) return false
  if (held('Alt')!==Boolean(event.altKey) || held('Shift')!==Boolean(event.shiftKey)) return false
  if (key.length>1) return event.key===key
  // Option types a symbol on a Mac, so the letter comes from the key itself. The code follows the keyboard's layout.
  const letter=mac && event.altKey && event.keyCode>=65 && event.keyCode<=90 ? String.fromCharCode(event.keyCode) : event.key||''
  return letter.toLowerCase()===key
}

/** Joins the list to what each command does here.
 * @param {Record<string,()=>any>} commands @param {{mac:boolean,enabled?:(id:string)=>boolean}} options */
export function createShortcuts(commands,{mac,enabled=()=>true}) {
  const list=definitions.map(item=>({...item,run:commands[item.id],get enabled() {return Boolean(commands[item.id]) && enabled(item.id)}}))
  /** @param {string} id */
  const find=id=>list.find(item=>item.id===id)
  return {
    list,
    /** @param {string} id */
    text:id=>keyText(find(id).keys[0],mac),
    /** @param {string} id */
    texts:id=>find(id).keys.map(keys=>keyText(keys,mac)),
    /** Says the keys on a control: in its tooltip and to assistive technology. @param {any} control @param {string} id */
    describe(control,id,title=find(id).label) {
      control.title=`${title} (${keyText(find(id).keys[0],mac)})`
      control.setAttribute('aria-keyshortcuts',find(id).keys.map(keys=>ariaKeys(keys,mac)).join(' '))
    },
    /** The command a key press asks for, from the scopes that apply where it was pressed.
     * @param {any} event @param {Scope[]} scopes */
    match:(event,scopes)=>list.find(item=>!item.native && scopes.includes(item.scope) &&
      item.keys.some(keys=>matchesKeys(event,keys,mac)))||null,
    /** Handlers for the text editors, keyed the way their keymap expects. @param {string[]} ids */
    keymap:ids=>Object.fromEntries(ids.flatMap(id=>find(id).keys.map(keys=>[keys,()=>{
      const result=find(id).run()
      return result===undefined || Boolean(result)
    }]))),
  }
}
