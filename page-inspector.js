// The properties of whatever is selected on the page, beside the pages. A question brings its settings, a picture its
// size, a graph its axes, and with nothing selected it is about the paper itself. Everything is saved as it changes.
import {$,actionButton,control,element,explainInvalid,field,num,showOption} from './dom.js'
import {bindMarkInput} from './mark-controls.js'
import {createSpaceControl} from './space-control.js'
import {createGraphicForm} from './graphic-form.js'
import {answerSpaces,spaceOf} from './answer-space.js'
import {formatMarks,questionMarks} from './authoring.js'

const spaceKinds=answerSpaces.filter(([,kind])=>!['None','Coordinate plane'].includes(kind)).map(([label,kind])=>[label,kind])
const typeNames={image:'Picture',diagram:'Graph or diagram',workingSpace:'Room for working',table:'Table',equationInline:'Equation',equationBlock:'Equation'}

/** @param {any} options */
export function createPageInspector({isShown,getKind,getEntry,getName,getEditor,icon,sides,rowHeights,settings,mountPage,openSetup,selectQuestion,select,finishEditing,
  openMenu,spaceMenuFor,fillSpace,changeSpace,setMarks,restoreMarks,explainMarks,tableActions,runTable,sizeTable,editEquation,editPicture}) {
  const host=$('inspectorSelection')
  const about=element('header','inspect-about'),back=element('button','inspect-back'),name=element('h3'),form=element('div','inspect-form'),quick=element('div','inspect-quick')
  back.type='button'
  name.id='inspectName'
  about.append(back,name)
  host.prepend(about,form,quick)
  let id='',shown=''
  const entry=()=>getEntry(id)
  back.onclick=()=>{if (id) selectQuestion(id)}

  // Marks and answer space are changed most, so they come before every other setting.
  const row=(label,...nodes)=>{
    const line=element('div','setting-row'),title=element('span','setting-name',label),controls=element('div','setting-controls')
    controls.append(...nodes)
    line.append(title,controls)
    return line
  }
  const marks=element('input'),marksNote=element('p','field-hint inspect-marks')
  Object.assign(marks,{type:'number',min:'0',max:'9999',step:'any',id:'inspectMarks',title:'Leave this empty to add up the marks of the parts.'})
  marks.setAttribute('aria-label','Marks')
  const marksHost=element('div','inspect-marks-field')
  marksHost.append(marks)
  const marksControl=bindMarkInput(marks,{getQuestion:()=>entry()?.question,change:setMarks,restore:restoreMarks,place:node=>marksHost.after(node)})
  const space=createSpaceControl({
    select:()=>Boolean(entry()) && (select(id),true) && finishEditing('controls'),icon,describedBy:name.id,
    openMenu:opener=>openMenu(spaceMenuFor(entry(),()=>fillSpace(id)),opener),
    resize:height=>{
      const {question}=entry()
      changeSpace(question,{work:spaceOf(question).work,height},'space:'+question.id)
    },
  })
  quick.append(row('Marks',marksHost,marksNote),row('Answer space',space.host))

  const attrsOf=()=>{
    const {selection}=getEditor().state
    return selection.node?.attrs||{}
  }
  // Each change of one property is a step to undo, however many keys it took.
  const change=(type,attrs,group)=>getEditor().chain().setMeta('qedraftGroup',`object:${type}:${group}`).updateAttributes(type,attrs).run()
  const fit=(input,least,most)=>Math.max(least,Math.min(most,Number(input.value)*96))
  const fieldOf=definition=>{
    const node=control(definition)
    node.classList.add('inspect-field')
    return node
  }
  /** What can be changed about each kind of object. `show` puts in the values it has now. */
  const makers={
    image() {
      const width=fieldOf(num('width','Width (inches)','',.25,12.5,'any')),position=fieldOf(field('position','Position','',sides)),
        alt=fieldOf({key:'alt',label:'Description for students who cannot see it',type:'textarea'})
      const input=node=>node.querySelector('input,select,textarea')
      input(width).oninput=event=>{if (event.target.value && event.target.validity.valid) change('image',{width:fit(event.target,24,1200)},'width')}
      input(position).onchange=event=>change('image',{position:event.target.value},'position')
      input(alt).oninput=event=>change('image',{alt:event.target.value},'alt')
      return {nodes:[width,position,alt,actionButton({label:'Use another picture…',variant:'secondary',onClick:editPicture})],show(attrs) {
        put(input(width),+((attrs.width||320)/96).toFixed(2))
        put(input(position),attrs.position||'Left')
        put(input(alt),attrs.alt||'')
      }}
    },
    diagram() {
      let known=''
      const box=element('div')
      return {nodes:[box],show(attrs) {
        const now=JSON.stringify(attrs)
        if (now===known || box.contains(document.activeElement) && box.firstChild) return
        known=now
        box.replaceChildren(createGraphicForm(attrs,{sides,changed(data) {
          known=JSON.stringify(data)
          change('diagram',data,'graph')
        }}).group)
      }}
    },
    workingSpace() {
      const kind=fieldOf(field('kind','Kind','',spaceKinds)),height=fieldOf(num('height','Height (inches)','',.13,8,'any'))
      const input=node=>node.querySelector('input,select')
      input(kind).onchange=event=>change('workingSpace',{kind:event.target.value},'kind')
      input(height).oninput=event=>{if (event.target.value && event.target.validity.valid) change('workingSpace',{height:Number(event.target.value)*96},'height')}
      return {nodes:[kind,height],show(attrs) {
        put(input(kind),attrs.kind)
        put(input(height),+(attrs.height/96).toFixed(2))
      }}
    },
    table() {
      const height=fieldOf(field('rowHeight','Row height','',rowHeights)),wide=fieldOf({key:'fullWidth',label:'As wide as the page',type:'checkbox'})
      const input=node=>node.querySelector('input,select'),buttons=element('div','inspect-buttons')
      input(height).onchange=event=>sizeTable({height:Number(event.target.value)||null})
      input(wide).onchange=event=>sizeTable({fullWidth:event.target.checked})
      const actions=Object.entries(tableActions).map(([label,command])=>{
        const button=actionButton({label,variant:'secondary',onClick:()=>runTable(command)})
        buttons.append(button)
        return [button,command]
      })
      return {nodes:[height,wide,buttons],show() {
        const editor=getEditor(),own=editor.getAttributes('tableRow').height
        if (input(height)!==document.activeElement) showOption(input(height),own?String(own):'',own?+(own/96).toFixed(2)+' inches':'')
        input(wide).checked=editor.getAttributes('table').fullWidth===true
        for (const [button,command] of actions) button.disabled=!editor.can()[command]()
      }}
    },
    equation() {
      return {nodes:[element('p','field-hint','Press the equation to change it where it is. Its size follows the text around it.'),
        actionButton({label:'Edit equation',variant:'secondary',onClick:()=>editEquation(false)}),
        actionButton({label:'Edit as LaTeX',variant:'secondary',onClick:()=>editEquation(true)})],show() {}}
    },
    words() {
      return {nodes:[element('p','field-hint','Write here as on paper. The toolbar over the selection changes its letters and its place.')],show() {}}
    },
    title() {
      return {nodes:[element('p','field-hint','Press any line of the title to write in it.'),
        actionButton({label:'Title, name & date…',variant:'secondary',onClick:()=>openSetup('title')})],show() {}}
    },
    instructions() {
      return {nodes:[element('p','field-hint','What students read before the questions.'),
        actionButton({label:'Student instructions…',variant:'secondary',onClick:()=>openSetup('instructions')})],show() {}}
    },
    page() {
      const fresh=()=>{
        const form=element('form','setup-form inspect-page')
        form.onsubmit=event=>event.preventDefault()
        return form
      }
      let known='',panel=fresh()
      const more=element('div','inspect-buttons')
      more.append(actionButton({label:'Headers, footers & page numbers…',variant:'secondary',onClick:()=>openSetup('running')}),
        actionButton({label:'Fonts & text size…',variant:'secondary',onClick:()=>openSetup('typography')}))
      return {nodes:[panel,more],show() {
        const now=mountPage.version()
        if (now===known || panel.contains(document.activeElement) && panel.firstChild) {known=now;return}
        known=now
        const next=fresh()
        mountPage(next)
        panel.replaceWith(next)
        panel=next
      }}
    },
  }
  const put=(input,value)=>{if (input!==document.activeElement) input.value=String(value)}
  let maker=null
  function build(kind) {
    shown=kind
    maker=kind ? makers[kind]() : null
    form.replaceChildren(...(maker?.nodes||[]))
    form.hidden=!maker
  }
  function sync() {
    if (!isShown()) return
    const kind=getKind(),selection=getEditor().state.selection,type=selection.node?.type.name||'table'
    id=kind?.id||''
    const item=entry(),object=kind?.name==='object'
    const next=object ? (type.startsWith('equation')?'equation':type) : kind?.name==='equation' ? 'equation' : ['title','instructions'].includes(kind?.name) ? kind.name
      : kind && item ? '' : 'page'
    const own=next===''
    if (shown!==next || !maker && next) build(next)
    maker?.show(attrsOf())
    form.hidden=!maker
    quick.hidden=!own
    back.hidden=!item || own
    back.textContent=item ? getName(id) : ''
    name.textContent=own ? getName(id) : {page:'Page',title:'Title',instructions:'Instructions'}[next]||typeNames[type]||'Equation'
    settings.dock(own ? id : null)
    if (!own) return
    const {question}=item
    marksControl.sync(question)
    marks.placeholder=question.children.length ? formatMarks(questionMarks(question).total) : ''
    explainMarks(marksNote,item)
    space.show(spaceOf(question))
  }
  explainInvalid(form)
  form.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || event.defaultPrevented) return
    event.preventDefault()
    getEditor().view.focus()
  })
  return {
    sync,
    focus(field) {
      if (field==='marks') {marks.focus();marks.select()}
      else if (field==='space') space.focus()
      else form.querySelector('input,select,textarea')?.focus()
    },
  }
}
