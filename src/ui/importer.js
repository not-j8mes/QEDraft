// Pasted words on their way into a test. The first step takes the words, and the second shows every question that was found
// in them, to be put right before anything goes into the test.
import {element,option,control} from './dom.js'
import {tool} from './parts.js'
import {build,pieces,recognize} from '../edit/recognize.js'
import {insertTest,mainQuestion} from '../edit/structure.js'
import {drawMath} from '../page/views.js'
import {derive} from '../model/derive.js'
import {clean} from '../model/file.js'
import {inches} from './frame.js'

const kinds=[['Question','question'],['Part','part'],['Part of a part','subpart'],['Answer choice','choice'],['More of the one above','more'],['Instructions','words'],['Section','section'],['Title','title'],['Leave out','skip']]
const counted=(number,name)=>`${number} ${name}${number===1?'':'s'}`
const most=200_000

/** The words of a copied page or document. Numbers of its lists and raised numbers would be lost in its plain words. */
export function wordsOfHTML(html) {
  const page=new DOMParser().parseFromString(html,'text/html').body
  if (!page.querySelector('li,sup,sub')) return ''
  let text=''
  const end=()=>{if (text && !text.endsWith('\n')) text+='\n'}
  const letter=(number,style)=>style==='roman' ? ['i','ii','iii','iv','v','vi','vii','viii','ix','x','xi','xii'][number-1]||String(number) : style==='upper' ? String.fromCharCode(64+number) : style==='lower' ? String.fromCharCode(96+number) : String(number)
  const visit=(node,depth)=>{
    if (node.nodeType===Node.TEXT_NODE) {text+=node.data.replace(/\s+/g,' ');return}
    if (node.nodeType!==Node.ELEMENT_NODE || node.matches('style,script,title')) return
    if (node.matches('br')) {text+='\n';return}
    if (node.matches('sup,sub')) {
      const inside=node.textContent.trim()
      // 1st and a note number in brackets are not powers.
      text+=!inside || /^(st|nd|rd|th|\[.*\])$/.test(inside) ? inside : (node.matches('sup')?'^':'_')+(/^(\d+|[a-z])$/i.test(inside) ? inside : `(${inside})`)
      return
    }
    if (node.matches('ol,ul')) {
      const style=(node.getAttribute('type')||'')+' '+(node.style.listStyleType||node.querySelector(':scope > li')?.style.listStyleType||'')
      const kind=/upper-(alpha|latin)|^A /.test(style) ? 'upper' : /lower-(alpha|latin)|^a /.test(style) ? 'lower' : /roman|^i /i.test(style) ? 'roman' : /decimal|^1 /.test(style) || !depth ? 'number' : depth===1 ? 'lower' : 'roman'
      let number=(Number(node.getAttribute('start'))||1)-1
      end()
      for (const child of node.children) {
        if (child.matches('li')) {
          number=Number(child.getAttribute('value'))||number+1
          text+=node.matches('ol') ? letter(number,kind)+(kind==='lower'||kind==='roman' ? ') ' : '. ') : '• '
          for (const inner of child.childNodes) visit(inner,depth+1)
          end()
        } else visit(child,depth+1)
      }
      return
    }
    const block=node.matches('p,div,h1,h2,h3,h4,h5,h6,tr,table,section,article,header')
    // The first line of a list item stays beside its number.
    if (block && !/(?:^|\n)(?:\w{1,4}[.)]|•) $/.test(text)) end()
    for (const inner of node.childNodes) visit(inner,depth)
    if (node.matches('td,th')) text+='\t'
    if (block) {end();if (node.matches('p,h1,h2,h3') && !node.closest('li')) text+='\n'}
  }
  for (const node of page.childNodes) visit(node,0)
  return text.replace(/\n{3,}/g,'\n\n').trim()
}

const isSpace=block=>block.type==='answerSpace' && block.attrs.kind==='blank'
/** The pages of the file beside the list, each drawn when it comes into view. */
function original({count,draw}) {
  const pane=element('div','import-original'),pages=Array.from({length:count},(_,index)=>{
    const sheet=element('div','import-page')
    sheet.setAttribute('role','img')
    sheet.setAttribute('aria-label',`Page ${index+1} of the file`)
    return sheet
  })
  const seen=new IntersectionObserver(entries=>{for (const {target,isIntersecting} of entries) if (isIntersecting) {
    seen.unobserve(target)
    draw(pages.indexOf(/** @type {any} */(target))+1,1.6).then(canvas=>target.replaceChildren(canvas)).catch(()=>{})
  }},{root:pane,rootMargin:'300px'})
  pane.tabIndex=0
  pane.setAttribute('role','group')
  pane.setAttribute('aria-label','The file')
  pane.append(...pages)
  pages.forEach(page=>seen.observe(page))
  let now=1
  return {pane,stop:()=>seen.disconnect(),show:number=>{
    if (!pages[number-1] || number===now) return
    now=number
    pane.scrollTo({top:pages[number-1].offsetTop-pane.offsetTop-8})
  }}
}
/** Reads a Word document or a PDF, and shows what was found in it. @param {any} app @param {any} openDialog @param {File} file */
export async function openFileImporter(app,openDialog,file) {
  let left=false
  const note=element('p','import-wait','Reading the file…'),waiting=openDialog({title:'Import a test',className:'small',content:note,actions:[{label:'Cancel',run:()=>{}}],closed:()=>{left=true}})
  note.setAttribute('role','status')
  try {
    const {readTestFile}=await import('../import/read.js')
    const reading=await readTestFile(file,{progress:(page,count)=>{note.textContent=`Reading page ${page} of ${count}…`}})
    if (left) {reading.close?.();return}
    waiting.close()
    openImporter(app,openDialog,'',reading)
  } catch (error) {
    if (left) return
    waiting.close()
    throw error
  }
}

/** @param {any} app @param {(options:any)=>{dialog:HTMLDialogElement,body:HTMLElement,close:()=>void}} openDialog @param {string} [given]
 * @param {any} [reading] What was read from a file. It becomes a test of its own. */
export function openImporter(app,openDialog,given='',reading=null) {
  app.equations.finish()
  const {editor}=app,after=mainQuestion(editor.state),facts=app.facts.questions.get(after)
  let untitled=Boolean(reading),keepRoom=true
  editor.state.doc.forEach(node=>{if (node.type.name==='heading' && node.attrs.level===1 && !node.content.size) untitled=true})
  /** @type {import('../edit/recognize.js').Item[]} */
  let items=[]
  let reviewing=false,read=''

  const first=element('div','dialog-fields'),words=control({key:'source',label:'The questions',type:'textarea',placeholder:'1. Solve 2x + 3 = 11. [2 marks]\n2. Given f(x) = x^2, find\n   a) f(3) [1 mark]\n   b) the vertex [2 marks]'}),source=words.querySelector('textarea')
  words.classList.add('import-source')
  source.spellcheck=false
  source.value=given
  const maths=control({key:'maths',label:'Turn maths into equations',type:'checkbox',value:true}),problem=element('p','field-error')
  maths.classList.add('check')
  problem.setAttribute('role','alert')
  first.append(element('p','quiet-note','Paste a test or a part of one from Word, Google Docs, a PDF or a website. Nothing goes into your test until you have looked it over. Pictures are left out.'),words,maths,problem)
  source.addEventListener('paste',event=>{
    const html=event.clipboardData?.getData('text/html'),text=html && wordsOfHTML(html)
    if (!text) return
    event.preventDefault()
    source.setRangeText(text,source.selectionStart,source.selectionEnd,'end')
    source.dispatchEvent(new Event('input'))
  })
  source.oninput=()=>{problem.textContent=''}

  const beside=reading?.draw ? original(reading) : null
  const second=element('div','import-review'),summary=element('p','import-summary'),list=element('ol','import-list')
  summary.setAttribute('role','status')
  second.append(summary,list)
  second.hidden=true

  const made=()=>build(keepRoom ? items : items.map(item=>({...item,blocks:item.blocks?.filter(block=>!isSpace(block))}))),said=reading ? reading.said : null
  /** Numbers, sums and what is found, which follow every change. */
  function count() {
    const {nodes,ids}=made(),{questions,total,count}=derive({type:'doc',content:nodes},app.style)
    let equations=0,parts=0,looks=0
    items.forEach((item,index)=>{
      const row=/** @type {HTMLElement} */(list.children[index]),own=ids[index] && questions.get(ids[index])
      row.dataset.kind=item.kind
      row.style.setProperty('--level',String(item.kind==='choice' ? 2 : own ? own.level-1 : item.kind==='more' ? 1 : 0))
      row.querySelector('.import-number').textContent=own ? own.label : item.kind==='choice' ? '•' : ''
      const marks=/** @type {any} */(row.querySelector('.marks-field'))
      marks.parentElement.hidden=!own
      if (own) marks.placeholder=own.parts===null ? '–' : String(own.parts)
      const warning=item.kind==='skip' ? '' : item.note || (own?.differs ? `Its parts add up to ${own.parts}.` : '')
      row.querySelector('.import-note').textContent=warning
      if (warning) looks++
      if (own && own.level>1) parts++
      if (item.kind!=='skip') equations+=pieces(item.words).filter(piece=>piece.latex!==undefined).length
    })
    summary.replaceChildren(element('b','',[counted(count,'question'),counted(parts,'part'),counted(total,'mark'),counted(equations,'equation')].join(' · ')),
      element('span','',reading ? ' They become a new test. The one that is open stays in My tests.' : ` ${fillsBlank() ? 'They go into this empty test.' : facts ? `They go after question ${facts.label.replace(/[.)]$/,'')}.` : 'They go at the end of the test.'}`),...(looks ? [element('span','import-look',` ${counted(looks,'line')} to check.`)] : []),
      ...(said!==null && said!==total ? [element('span','import-look',` The file says it is out of ${said}, and the marks that were found add up to ${total}.`)] : []))
    button.textContent=reading ? 'Create the test' : count ? `Add ${counted(count,'question')}` : 'Add to the test'
    button.disabled=!nodes.length
  }
  const fillsBlank=()=>app.facts.count===1 && !editor.state.doc.textBetween(0,editor.state.doc.content.size,' ').replace(/Name:|Date:|Total marks:|[_\s]/g,'') && app.facts.total===0
  /** A picture, a table or room to answer, which can be left out. */
  function piece(item,block,draw) {
    const line=element('div','import-piece'),{kind,height}=block.attrs||{}
    if (block.type==='image') {
      const image=element('img')
      image.src=block.attrs.src
      image.alt='Picture from the file'
      line.append(image)
    } else if (block.type==='table') {
      const table=element('table')
      table.append(...block.content.map(row=>{
        const made=element('tr')
        made.append(...row.content.map(cell=>{
          const box=element('td')
          for (const paragraph of cell.content) for (const part of paragraph.content||[]) {
            if (part.type==='text') {box.append(part.text);continue}
            const math=element('span','math')
            drawMath(math,part.attrs.latex)
            box.append(math)
          }
          return box
        }))
        return made
      }))
      line.append(table)
    } else {
      line.append(element('span','import-lines',kind==='axes' ? 'Axes to draw on' : kind==='grid' ? 'Graph paper' : kind==='lines' ? `${counted(Math.round(height/24),'line')} to write on` : `Room to answer, ${inches(height,app.settings.unit)}`))
      if (isSpace(block)) line.classList.add('import-room')
    }
    line.append(tool({label:'Leave this out',icon:'close',run:()=>{
      item.blocks=item.blocks.filter(other=>other!==block)
      if (/picture/.test(item.note)) item.note=''
      draw()
      count()
    }}))
    return line
  }
  function row(item) {
    const line=element('li','import-row'),number=element('b','import-number'),face=element('div','import-face sheet-text'),note=element('span','import-note'),edit=element('textarea','import-words'),marks=element('input','marks-field'),label=element('label','marks-label'),kind=element('select','import-kind')
    kind.setAttribute('aria-label','What this is')
    kind.append(...kinds.filter(([,value])=>value!=='title' || untitled || item.kind==='title').map(([name,value])=>option(name,value)))
    kind.value=item.kind
    kind.onchange=()=>{item.kind=/** @type {any} */(kind.value);item.note='';count()}
    marks.inputMode='decimal'
    marks.maxLength=6
    marks.setAttribute('aria-label','Marks')
    marks.value=item.marks??''
    marks.oninput=()=>{
      const value=marks.value.trim().replace(',','.'),number=Number(value),good=Number.isFinite(number) && number>=0 && number<=9999
      marks.toggleAttribute('aria-invalid',!good)
      if (!good) return
      item.marks=value ? Number(number.toFixed(2)) : null
      count()
    }
    label.append(marks,'marks')
    edit.setAttribute('aria-label','Words, with maths between dollar signs')
    edit.value=item.words
    edit.hidden=true
    edit.rows=Math.min(6,item.words.split('\n').length+1)
    const draw=()=>{
      face.replaceChildren(...pieces(item.words).map(({text,latex})=>{
        if (latex===undefined) return document.createTextNode(text)
        const math=element('span','math')
        drawMath(math,latex)
        return math
      }))
      if (item.lines) face.append(element('span','import-lines',`${item.words ? '\n' : ''}${counted(item.lines,'line')} to write on`))
      for (const block of item.blocks||[]) face.append(piece(item,block,draw))
      if (!item.words && !item.lines && !item.blocks?.length) face.append(element('span','import-lines','No words'))
    }
    edit.oninput=()=>{item.words=edit.value;draw();count()}
    const change=tool({label:'Change the words',icon:'edit',run:()=>{
      edit.hidden=!edit.hidden
      change.setAttribute('aria-expanded',String(!edit.hidden))
      if (!edit.hidden) edit.focus()
    }})
    change.setAttribute('aria-expanded','false')
    const main=element('div','import-main'),tools=element('div','import-tools')
    main.append(face,edit,note)
    tools.append(kind,label,change)
    line.append(number,main,tools)
    if (beside && item.page) for (const event of ['focusin','pointerdown']) line.addEventListener(event,()=>beside.show(item.page))
    draw()
    return line
  }
  function review() {
    const now=source.value+maths.querySelector('input').checked
    // Going back and forth without a change keeps what was put right.
    if (now!==read) {
      items=recognize(reading ? reading.lines : source.value.slice(0,most),{title:untitled,maths:maths.querySelector('input').checked}).slice(0,600)
      if (!reading && !items.some(item=>['question','part'].includes(item.kind))) {
        problem.textContent=source.value.trim() ? 'No question numbers were found. Begin each question with its number, such as “1.” or “Question 1”.' : 'Paste the questions here first.'
        source.focus()
        return
      }
      read=now
      list.replaceChildren(...items.map(row))
    }
    show(true)
    count()
  }
  function show(next) {
    reviewing=next
    first.hidden=next
    second.hidden=!next
    back.hidden=!next || Boolean(reading)
    if (!next) {button.textContent='Look for questions';button.disabled=false;source.focus()}
    else button.focus()
    opened.body.scrollTop=0
  }
  const opened=openDialog({title:reading ? `Import “${reading.name}”` : 'Paste questions',className:beside ? 'full import-beside' : 'large',content:[first,second,...(beside?[beside.pane]:[])],closed:()=>{beside?.stop();reading?.close?.()},actions:[{label:'Back',icon:'chevron-left',run:()=>{show(false);return false}},{label:'Look for questions',primary:true,run:async()=>{
    if (!reviewing) {review();return false}
    const {nodes,title}=made()
    if (reading) {
      const test=clean(reading.make(nodes,title))
      opened.close()
      await app.open(test,{unsaved:true})
      app.focus()
      app.notify(`“${test.title}” is ready to change. ${counted(app.facts.count,'question')} came in.`)
      return false
    }
    // The same check that a file goes through, so nothing gets in that could not be opened again.
    const {doc}=clean({doc:{type:'doc',content:nodes}})
    opened.close()
    const ids=insertTest(editor,doc.content.map(node=>editor.schema.nodeFromJSON(node)),{after,title})
    if (ids.length) app.reveal(ids[0])
    app.focus()
    app.notify(`${counted(ids.length,'question')} added.`,{label:'Undo',run:app.undo})
    return false
  }}]})
  const [back,button]=/** @type {any} */(opened.dialog.querySelectorAll('footer button'))
  button.classList.add('import-go')
  back.hidden=true
  if (reading) {
    const room=control({key:'room',label:'Keep the empty room that was left for answers',type:'checkbox',value:true})
    room.classList.add('check')
    room.querySelector('input').onchange=event=>{keepRoom=/** @type {any} */(event.target).checked;second.classList.toggle('no-room',!keepRoom);count()}
    const lost=reading.kind==='doc' ? 'Only the words of a .doc file can be read. For its equations and pictures, save it in Word as .docx and import that.' :
      reading.missed.includes('object') ? 'Equations from older programs, such as MathType, were left out. Type them again where a line says so.' : ''
    second.prepend(...(lost ? [element('p','import-lost',lost)] : []),room)
    review()
  } else if (given.trim()) review()
  else source.focus()
}
