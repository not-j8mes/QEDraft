import {$,control,element,explainInvalid,field,markField,num} from './dom.js'
import {categories} from './model.js'
import {marksHidden,noMarksAdvice} from './mark-controls.js'
import {markPositions,markStyles} from './setup-panels.js'
import {cleanSubquestionCell,layoutPresets,planSubquestions} from './subquestion-layout.js'

const numberings=['','%1.','%a)','(%i)']
const widths=[['1 column','1'],['2 columns','2'],['3 columns','3'],['4 columns','4'],['Full width','full']]
const holdsNode=(node,type)=>node.type===type || Boolean(node.content?.some(child=>holdsNode(child,type)))
const holdsBreak=question=>holdsNode(question.content,'pageBreak') || question.children.some(child=>child.breakBefore || holdsBreak(child))

/** What a question or part does differently from the rest, in a few words each. Nothing is said about the usual. */
export function settingsSummary({question,parent,level},assessment) {
  const plan=whose=>planSubquestions(whose,assessment.subquestionDefaults)
  const layout=question.children.length ? plan(question) : null
  const width=parent && plan(parent).preset==='custom' && plan(parent).columns>1 ? String(cleanSubquestionCell(question.subquestionCell).span) : '1'
  return [
    layout && layout.preset!=='stacked' && layoutPresets.find(([key])=>key===layout.preset)[1].replace('Your own','Your own layout'),
    width!=='1' && (width==='full' ? 'Full width' : `${width} columns wide`),
    question.breakBefore && 'New page',
    !question.keep && 'Can split across pages',
    question.category,
    question.markOverride && (marksHidden(assessment,question,level) ? 'Marks not printed' : 'Own mark style'),
    question.format && 'Own numbering',
    question.start>0 && 'Starts at '+question.start,
  ].filter(Boolean)
}

let rowCount=0
/** One line of the settings: what it is about, then its controls. Give `input` when the name belongs to one control.
 * @param {string} name @param {any[]} content @param {any} [input] */
function settingRow(name,content,input) {
  const row=element('div','setting-row'),label=element(input?'label':'span','setting-name',name),controls=element('div','setting-controls')
  label.id='settingName'+ ++rowCount
  if (input) {
    input.id ||= input.name
    label.htmlFor=input.id
  } else {
    row.setAttribute('role','group')
    row.setAttribute('aria-labelledby',label.id)
  }
  controls.append(...content)
  row.append(label,controls)
  return row
}

/**
 * The settings of one question or part, in a small panel that opens beside the button for them. What is used most comes
 * first, and marks and numbering wait behind a line of their own. Everything in it is saved as it changes.
 * @param {{getRow:(id:string)=>any,getOpener:(id:string)=>any,getAssessment:()=>any,getPages:()=>any[],update:()=>void,
 *   arrange:(parent:any)=>void,setLayout:(parent:any,preset:string)=>void,setSpan:(entry:any,span:number|'full')=>void,
 *   isDocked?:()=>boolean,leave?:()=>void}} options
 * Beside the pages it is docked: it always shows the selected question, and `leave` goes back to writing.
 */
export function createQuestionSettings({getRow,getOpener,getAssessment,getPages,update,arrange,setLayout,setSpan,isDocked=()=>false,leave=()=>{}}) {
  const host=$('questionSettings'),panel=$('questionPanel'),content=$('propertyFields')
  let id=null,built=null,ownNumbering=false,moreOpen=false
  const opener=()=>id && getOpener(id)
  const inColumns=({parent})=>Boolean(parent) && planSubquestions(parent,getAssessment().subquestionDefaults).columns>1
  const input=name=>content.querySelector(`[name="${name}"]`)

  // Under its button, or over it where there is more room. It stays inside the writing panel.
  function place() {
    const button=opener()
    if (isDocked()) {host.removeAttribute('style');return}
    if (host.hidden || !button) return
    const area=panel.getBoundingClientRect(),at=button.getBoundingClientRect(),gap=6,edge=8
    const below=area.bottom-at.bottom-gap-edge,above=at.top-area.top-gap-edge
    host.style.maxHeight=''
    const under=host.offsetHeight<=below || below>=above
    host.style.maxHeight=Math.max(200,under?below:above)+'px'
    const left=Math.min(at.right-area.left-host.offsetWidth,area.width-host.offsetWidth-edge)
    const top=under ? at.bottom-area.top+gap : at.top-area.top-gap-host.offsetHeight
    host.style.left=Math.max(edge,left)+'px'
    host.style.top=Math.max(edge,Math.min(top,area.height-host.offsetHeight-edge))+panel.scrollTop+'px'
  }

  function build(entry) {
    const {question,parent}=entry
    ownNumbering=false
    const rows=[]
    if (question.children.length) {
      const layout=control(field('partLayout','','',layoutPresets.map(([key,label])=>[label,key]))).querySelector('select')
      const more=element('button','secondary','Arrange parts…')
      more.type='button'
      more.id='subquestionLayout'
      // The dialog takes over from here, and goes back to the button that opened these.
      more.onclick=()=>{
        if (!isDocked()) close(true)
        arrange(question)
      }
      rows.push(settingRow('Layout',[layout,more],layout))
    }
    if (inColumns(entry)) {
      const span=control(field('partWidth','','',widths)).querySelector('select')
      span.id='subquestionSpan'
      span.setAttribute('aria-label','Part width')
      rows.push(settingRow('Width',[span],span))
    }
    const hint=element('p','field-hint')
    hint.id='pageChoiceHint'
    const pages=settingRow('Pages',[...[['breakBefore','Start on a new page'],['keep','Keep on one page']]
      .map(([key,label])=>control({key,label,type:'checkbox'})),hint])
    for (const box of pages.querySelectorAll('input')) box.setAttribute('aria-describedby',hint.id)
    const category=control(field('category','','',categories.map(name=>[name||'None',name]))).querySelector('select')
    const categoryHint=element('p','field-hint','Review & print adds up the marks of each category.')
    rows.push(pages,settingRow('Category',[category,categoryHint],category))
    const more=element('details','more-properties'),summary=element('summary','','Marks and numbering')
    more.open=moreOpen
    more.ontoggle=()=>{
      if (!more.isConnected) return
      moreOpen=more.open
      place()
    }
    const advice=element('p','field-hint')
    advice.id='noMarksAdvice'
    const noMarks=control({key:'unmarked',label:'No marks',type:'checkbox'})
    noMarks.querySelector('input').setAttribute('aria-describedby',advice.id)
    more.append(summary,
      settingRow('Marks',[noMarks,advice,control({key:'markOverride',label:'Show these marks differently',type:'checkbox'}),
        control(field('markFormat','How marks look','',markStyles)),control(field('markPlacement','Where marks print','',markPositions))]),
      settingRow('Numbering',[
        control(field('numberingChoice','Number style','',[['Same as the test',''],['1.','%1.'],['a)','%a)'],['(i)','(%i)'],['Your own…','custom']])),
        control({...field('format','Your own numbering',''),placeholder:'%1. prints 1. and %a) prints a)'}),
        control({...num('start','Start numbering at','',1,9999),placeholder:'Automatic'})]))
    content.replaceChildren(...rows,more)
    built={question,parts:question.children.length>0,columns:inColumns(entry),parent}
  }

  function show(entry) {
    const {question,parent}=entry
    if (!built || built.question!==question || built.parts!==question.children.length>0 || built.columns!==inColumns(entry)) build(entry)
    $('questionSettingsName').textContent=(parent?'Part '+entry.label:entry.heading)+' settings'
    const custom=ownNumbering || !numberings.includes(question.format||'')
    const plan=whose=>planSubquestions(whose,getAssessment().subquestionDefaults)
    const values={...question,start:question.start||'',format:question.format||'',numberingChoice:custom?'custom':question.format||'',
      markFormat:String(question.markFormat),partLayout:question.children.length?plan(question).preset:'',
      partWidth:String(cleanSubquestionCell(question.subquestionCell).span)}
    const advice=noMarksAdvice(question)
    input('unmarked').disabled=Boolean(advice) && !question.unmarked
    $('noMarksAdvice').textContent=advice
    $('noMarksAdvice').hidden=!advice
    for (const name of ['markFormat','markPlacement']) input(name).closest('label').hidden=input(name).disabled=!question.markOverride
    input('format').closest('label').hidden=!custom
    for (const item of content.querySelectorAll('[name]')) {
      if (item===document.activeElement) continue
      if (item.type==='checkbox') item.checked=values[item.name]
      else item.value=values[item.name]
      if (item.getAttribute('aria-invalid')) {item.setCustomValidity('');markField(item)}
    }
    showPages(entry)
    opener()?.setAttribute('aria-expanded','true')
    place()
  }
  // Says what a page choice does when the page itself decides otherwise.
  function showPages({question,parent}) {
    const pages=getPages().filter(page=>page.questions.includes(question.id)),said=[]
    if (question.breakBefore && parent) said.push('Parts beside this one move to the new page too.')
    if (question.keep && pages.length>1 && !parent && !holdsBreak(question))
      said.push(`This question is too tall for one page, so it continues on page ${pages[1].page}.`)
    else said.push(question.keep ? 'If there is not enough room left on a page, all of it moves to the next one.' : 'If there is not enough room left on a page, the rest continues on the next one.')
    $('pageChoiceHint').textContent=said.join(' ')
  }

  function commit(event) {
    const {target}=event,{name,value}=target,entry=id && getRow(id)
    if (!name || !entry) return
    const {question}=entry
    target.setCustomValidity('')
    if (!target.validity.valid) return
    if (name==='partLayout') return setLayout(question,value)
    if (name==='partWidth') return setSpan(entry,value==='full'?'full':Number(value))
    if (name==='numberingChoice') {
      ownNumbering=value==='custom'
      if (ownNumbering) {
        show(entry)
        input('format').focus()
        return
      }
      question.format=value
    } else if (name==='format') {
      if (value && !/%[1aAiI]/.test(value)) {
        target.setCustomValidity('Use %1 for 1, 2, 3 or %a for a, b, c.')
        markField(target,target.validationMessage)
        return
      }
      question.format=value.trim().slice(0,40)
    }
    else if (['start','markFormat'].includes(name)) question[name]=Number(value)
    else question[name]=target.type==='checkbox'?target.checked:value
    update()
  }
  explainInvalid(content)
  content.oninput=event=>{if (event.target.type==='number') commit(event)}
  content.onchange=event=>{if (event.target.type!=='number') commit(event)}

  function close(refocus=false) {
    if (host.hidden) return
    const button=opener()
    host.hidden=true
    id=built=null
    // Keep the fields in place during the exit. A quick reopen builds a new set.
    const fields=content.firstChild
    const exit=host.getAnimations().find(animation=>animation instanceof CSSTransition && animation.transitionProperty==='display')
    const clear=()=>{
      if (host.hidden && content.firstChild===fields) content.replaceChildren()
    }
    if (exit) exit.finished.then(clear,clear)
    else clear()
    button?.setAttribute('aria-expanded','false')
    if (refocus) button?.focus()
  }
  /** Opens the settings of this question, at one of them when it is named. */
  function open(next,name='') {
    const entry=getRow(next)
    if (!entry) return
    if (id!==next) close()
    id=next
    host.hidden=false
    show(entry)
    host.scrollTop=0
    const wanted=!name ? null : name==='layout' ? $('subquestionLayout') : input(name)
    const hidden=wanted?.closest('details')
    if (hidden) {hidden.open=true;place()}
    ;(wanted || content.querySelector('select,input')).focus()
    wanted?.scrollIntoView({block:'nearest'})
  }
  $('closeQuestionSettings').onclick=()=>close(true)
  host.addEventListener('keydown',event=>{
    if (event.defaultPrevented) return
    if (event.key==='Escape') {
      event.preventDefault()
      if (isDocked()) leave()
      else close(true)
    }
    // It is the last thing in the panel, but belongs to its button, so Tab goes on from there.
    if (event.key!=='Tab' || isDocked()) return
    const stops=[...host.querySelectorAll('button,input,select,summary')].filter(node=>!node.disabled && node.checkVisibility())
    if (event.target!==(event.shiftKey?stops[0]:stops.at(-1))) return
    event.preventDefault()
    close(true)
  })
  document.addEventListener('pointerdown',event=>{
    if (isDocked() || host.hidden || host.contains(event.target) || opener()?.contains(event.target) || event.target.closest('dialog')) return
    close()
  })
  $('questionScroll').addEventListener('scroll',place,{passive:true})
  new ResizeObserver(place).observe(panel)
  return {
    open,close,
    /** Shows the settings of this question where they are docked, or puts them away. */
    dock(next) {
      const entry=next && getRow(next)
      if (!entry) return close()
      if (id!==next) {
        built=null
        id=next
      }
      host.hidden=false
      show(entry)
    },
    toggle(next) {
      if (id===next) close(true)
      else open(next)
    },
    // Follows every change to the test, including one that takes this question away.
    sync() {
      if (host.hidden) return
      const entry=getRow(id)
      if (entry && (isDocked() || getOpener(id))) show(entry)
      else close()
    },
    refreshPages() {
      const entry=!host.hidden && getRow(id)
      if (entry) showPages(entry)
    },
  }
}
