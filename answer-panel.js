import {$,actionButton,element} from './dom.js'
import {answerDoc,buildAnswerKey,canWriteAnswer,hasAnswer} from './answer-key.js'
import {marksText} from './mark-controls.js'

export const privateNote='Private. Included in editable backups. Excluded from student print and Word.'
const states={answered:'',missing:'Answer missing',unfinished:'An equation is not finished'}

/**
 * The teacher's own answer to the selected question. It is closed until asked for, and closing removes its editor,
 * so nothing private stays on the page.
 * @param {{createEditor:(element:any,question:any)=>any,createViewer:(element:any,content:any)=>any,canLeave:()=>boolean,
 *   closed:()=>void,getAssessment:()=>any,openQuestion:(id:string)=>boolean,openDialog:any,closeDialog:()=>void,dialog:any}} options
 */
export function createAnswerPanel({createEditor,createViewer,canLeave,closed,getAssessment,openQuestion,openDialog,closeDialog,dialog}) {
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
      const {rows,total,answered}=buildAnswerKey(getAssessment())
      const content=element('div','answer-list')
      const viewers=[]
      const edit=id=>{
        closeDialog()
        if (openQuestion(id)) this.openHere()
      }
      content.append(element('p','field-hint',privateNote),
        element('p','answer-count',`${answered} of ${rows.length} answered · ${marksText(total)}`))
      const missing=rows.filter(row=>row.state!=='answered')
      if (!answered && rows.length) content.append(actionButton({label:'Add first answer',variant:'secondary',onClick:()=>edit(missing[0].id)}))
      if (!rows.length) content.append(element('p','','Add a question first.'))
      const items=element('ol','answer-rows')
      if (missing.length && answered) {
        const filter=element('label','answer-filter')
        const input=element('input')
        input.type='checkbox'
        input.onchange=()=>{for (const item of items.children) item.hidden=input.checked && item.dataset.state==='answered'}
        filter.append(input,' Unanswered only')
        content.append(filter)
      }
      for (const row of rows) {
        const item=element('li')
        item.dataset.state=row.state
        const heading=element('div','answer-row-heading')
        const button=actionButton({label:row.state==='missing'?'Add':'Edit',variant:'secondary',onClick:()=>edit(row.id)})
        button.setAttribute('aria-label',`${button.textContent} answer for ${row.description}`)
        heading.append(element('strong','',row.reference),element('span','',row.marked?marksText(row.marks):row.unmarked?'No marks':'Marks needed'),button)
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
      const dispose=()=>{for (const view of viewers) view.destroy()}
      if (dialog.open) dialog.addEventListener('close',dispose,{once:true})
      else dispose()
    },
  }
}
