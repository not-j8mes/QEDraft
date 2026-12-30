import {$,actionButton,element} from './dom.js'
import {prepareKey} from './answer-print.js'
import {answerDoc,buildAnswerKey,canWriteAnswer,hasAnswer} from './answer-key.js'
import {marksText} from './mark-controls.js'

export const privateNote='Only for you. It never prints with the test and is not in the Word document. A QEDraft file does have it.'
const states={answered:'',missing:'Answer missing',unfinished:'An equation is not finished'}

/**
 * The teacher's own answer to the selected question. It is closed until asked for, and closing removes its editor,
 * so nothing private stays on the page.
 * @param {{createEditor:(element:any,question:any)=>any,createViewer:(element:any,content:any)=>any,canLeave:()=>boolean,
 *   closed:()=>void,getAssessment:()=>any,getPrintDetails:()=>{title:string,paper:string,orientation:string,font:string},openQuestion:(id:string)=>boolean,openDialog:any,closeDialog:()=>void,dialog:any}} options
 */
export function createAnswerPanel({createEditor,createViewer,canLeave,closed,getAssessment,getPrintDetails,openQuestion,openDialog,closeDialog,dialog}) {
  const host=$('teacherAnswer'),toggle=$('answerToggle'),body=$('answerBody'),surface=$('answerEditor')
  let current=null,open=false,editor=null,viewer=null
  $('answerNote').textContent=privateNote
  const remove=()=>{
    editor?.destroy()
    viewer?.destroy()
    editor=viewer=null
    surface.replaceChildren()
  }
  function build() {
    remove()
    const content=answerDoc(current)
    const editable=canWriteAnswer(content)
    $('answerViewOnly').hidden=editable
    if (editable) editor=createEditor(surface,current)
    else viewer=createViewer(surface,content)
  }
  const label=()=>{$('answerState').textContent=current && hasAnswer(current) ? '· Written' : ''}
  function show(value) {
    open=value
    body.hidden=!value
    toggle.setAttribute('aria-expanded',value)
    if (value) build()
    else {
      remove()
      closed()
    }
  }
  function close() {if (open) show(false)}
  toggle.onclick=()=>{
    if (!canLeave()) return
    show(!open)
    if (editor) editor.commands.focus('end')
    else toggle.focus()
  }
  // Escape in the editor, and in an answer that is only shown, goes back to the button.
  function leave() {
    if (!open || !canLeave()) return
    close()
    toggle.focus()
  }
  body.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || event.defaultPrevented) return
    event.preventDefault()
    leave()
  })
  // Two ways into the same print window. The key is prepared as soon as the list opens, so one press prints it.
  // What prints is always the whole key, whichever rows the list is showing.
  function printControls({rows,total,answered}) {
    const host=element('div','answer-print')
    const missing=rows.length-answered
    const status=element('p','field-hint')
    status.setAttribute('role','status')
    const which=missing?'incomplete key':'teacher key'
    const send=event=>{
      if (!prepared) return
      pressed=event.currentTarget
      try {prepared.print()} catch {fail()}
    }
    const buttons=['Print '+which,`Save ${which} as PDF…`].map(label=>actionButton({label,variant:'secondary',onClick:send}))
    const retry=actionButton({label:'Try again',variant:'secondary',onClick:()=>prepare()})
    let prepared=null,work=null,pressed=null,closedList=false
    const show=(message,ready,failed=false)=>{
      status.textContent=message
      retry.hidden=!failed
      for (const button of buttons) button.disabled=!ready
    }
    const note=`Prints apart from the test. To save a PDF, choose Save as PDF in the print window.${missing?` ${missing} of ${rows.length} answers ${missing===1?'is':'are'} missing.`:''}`
    const fail=()=>{
      work?.remove()
      prepared=work=null
      show('The key could not be prepared for printing. You can still read it here.',false,true)
    }
    async function prepare() {
      const current=work=prepareKey({...getPrintDetails(),rows,total,createViewer,finished:()=>{
        prepared=work=null
        if (closedList) return
        prepare().then(()=>{if (pressed?.isConnected && !pressed.disabled) pressed.focus();pressed=null})
      }})
      prepared=null
      show('Preparing the key…',false)
      try {
        await current.ready
        if (work!==current) return
        prepared=current
        show(note,true)
      } catch (error) {
        if (work!==current) return
        console.error(error)
        fail()
      }
    }
    host.append(...buttons,retry,status)
    if (answered) prepare()
    else {
      for (const button of buttons) button.hidden=true
      show('Once there is an answer, you can print the key here.',false)
    }
    return {host,dispose() {
      closedList=true
      work?.remove()
      prepared=work=null
    }}
  }
  return {
    get editor() {return editor},
    get shown() {return open},
    close,leave,label,
    // Follows the selected question. Another question starts closed, and undo shows the restored answer.
    sync(row) {
      const question=row?.question||null
      if (open && question?.id!==current?.id) close()
      const replaced=open && question!==current
      current=question
      host.hidden=!question
      if (!row) return
      $('answerContext').textContent=row.description
      if (replaced) build()
      label()
    },
    openHere() {
      if (!open) show(true)
      if (editor) editor.commands.focus('end')
      else toggle.focus()
    },
    // Lists the answers for checking. It is made again each time it opens.
    list() {
      const answerKey=buildAnswerKey(getAssessment())
      const {rows,total,answered}=answerKey
      const content=element('div','answer-list')
      const viewers=[]
      const edit=id=>{
        closeDialog()
        if (openQuestion(id)) this.openHere()
      }
      content.append(element('p','field-hint',privateNote),
        element('p','answer-count',`${answered} of ${rows.length} answered · ${marksText(total)}`))
      const missing=rows.filter(row=>row.state!=='answered')
      const addFirst=actionButton({label:'Add first answer',variant:'secondary',onClick:()=>edit(missing[0].id)})
      if (!answered && rows.length) content.append(addFirst)
      const printing=rows.length ? printControls(answerKey) : null
      if (printing) content.append(printing.host)
      if (!rows.length) content.append(element('p','','Add a question first.'))
      const items=element('ol','answer-rows')
      if (missing.length && answered) {
        const filter=element('label','answer-filter')
        const input=element('input')
        input.type='checkbox'
        input.onchange=()=>{for (const item of items.children) item.hidden=input.checked && item.dataset.state==='answered'}
        filter.append(input,' Only questions without an answer')
        content.append(filter)
      }
      for (const row of rows) {
        const item=element('li')
        item.dataset.state=row.state
        const heading=element('div','answer-row-heading')
        const button=actionButton({label:row.state==='missing'?'Add':'Edit',variant:'secondary',onClick:()=>edit(row.id)})
        button.setAttribute('aria-label',`${button.textContent} answer for ${row.description}`)
        heading.append(element('strong','',row.reference),element('span','',row.marked?marksText(row.marks):row.unmarked?'No marks':'No marks yet'),button)
        item.append(heading)
        if (states[row.state]) item.append(element('p','answer-missing',states[row.state]))
        if (row.state!=='missing') {
          const place=element('div','answer-text')
          item.append(place)
          viewers.push(createViewer(place,row.answer))
        }
        items.append(item)
      }
      content.append(items)
      openDialog('Teacher answer key',content,()=>{},'Done')
      const dispose=()=>{
        printing?.dispose()
        for (const view of viewers) view.destroy()
      }
      if (dialog.open) dialog.addEventListener('close',dispose,{once:true})
      else dispose()
    },
  }
}
