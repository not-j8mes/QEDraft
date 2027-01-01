import {actionButton,element,control,explainInvalid,fields,field,num} from './dom.js'
import {cleanMarkDisplay} from './authoring.js'
import {cleanSubquestionLayout} from './subquestion-layout.js'
import {readInstructions,writeInstructions} from './preface.js'
import {cleanPrintStyle,fonts,markFormats,pageSizes,printStyleFields} from './model.js'

export const markPositions=[['At the right edge','right'],['After the text','end'],['On a line of their own','line']]
// Each choice shows how 4 marks print.
export const markStyles=[...markFormats,'Not printed'].map((label,index)=>[label,String(index)])

export function createSetupPanels({
  getDocument,createViewer,draftChanged,updateAssessment,pageChanged,fitAutomaticPreview,applyAssessmentStyle,styleChanged,layoutChoices,
}) {
  function liveFields(panel,definitions,callback) {
    panel.append(fields(definitions,true))
    const apply=event=>{
      if (!panel.checkValidity()) return
      callback(new FormData(panel),event.target.name)
    }
    explainInvalid(panel)
    panel.addEventListener('input',apply)
    panel.addEventListener('change',apply)
  }
  function boldChoice(key,label) {
    const choice=control({key,label,type:'checkbox',value:getDocument().assessment[key]===true})
    choice.querySelector('input').onchange=event=>{
      const data=getDocument().assessment
      if (event.target.checked) data[key]=true
      else delete data[key]
      applyAssessmentStyle()
      updateAssessment()
    }
    return choice
  }
  function mountMarkDisplay(panel) {
    const data=getDocument().assessment
    const rules=cleanMarkDisplay(data.markDisplay)
    const tiers=['Marks for questions','Marks for parts','Marks for smaller parts']
    const groups=rules.map((rule,index)=>{
      const group=element('fieldset','settings-group mark-display-group')
      group.append(element('legend','',tiers[index]),fields([
        {key:'enabled',label:'Print these marks',type:'checkbox',value:rule.enabled},
        field('format','How they look',String(rule.format),markStyles),
        field('placement','Where they print',rule.placement,markPositions),
      ],true))
      panel.append(group)
      return group
    })
    panel.append(boldChoice('boldMarks','Marks in bold'))
    panel.onchange=event=>{
      if (!event.target.closest('.mark-display-group')) return
      data.markDisplay=groups.map(group=>({
        enabled:group.querySelector('[name=enabled]').checked,
        format:Number(group.querySelector('[name=format]').value),
        placement:group.querySelector('[name=placement]').value,
      }))
      updateAssessment()
    }
  }
  // Each field saves on its own. The sizes shown are rounded, so one that is put back to what it said keeps its exact value,
  // and nothing else in the test is rewritten.
  function mountLayoutPanel(panel) {
    const {page,assessment}=getDocument()
    const style=cleanPrintStyle(assessment.printStyle)
    // Until it is set here, the space between stacked parts comes from the default layout.
    if (typeof assessment.printStyle?.subquestionGap!=='number') style.subquestionGap=cleanSubquestionLayout(assessment.subquestionDefaults).rowGap*.75
    const definition=new Map(printStyleFields.map(item=>[item[0],item]))
    const exact=new Map()
    const measure=(key,label,value,min,max)=>{
      const shown=+value.toFixed(2)
      exact.set(key,{shown,value})
      return num(key,label,shown,min,max,'any')
    }
    const spacing=key=>{const [,label,,min,max]=definition.get(key);return measure(key,label,style[key],min,max)}
    const group=(title,items,hint)=>{
      const box=element('fieldset','settings-group')
      box.append(element('legend','',title),fields(items,true))
      if (hint) box.append(element('p','field-hint',hint))
      return box
    }
    const edges=['top','bottom','left','right']
    const everyday=['questionGap','subquestionGap']
    const advanced=element('details','more-properties')
    advanced.append(element('summary','','More spacing'),
      fields(printStyleFields.map(([key])=>key).filter(key=>key!=='mathScale' && !everyday.includes(key)).map(spacing),true))
    panel.append(
      group('Paper and margins',[
        field('paper','Paper size',page.paper,Object.keys(pageSizes)),
        field('orientation','Orientation',page.orientation,['Portrait','Landscape']),
        ...edges.map(key=>measure(key,`${key[0].toUpperCase()+key.slice(1)} margin (inches)`,page[key]/96,.125,2.39)),
      ]),
      group('Spacing',everyday.map(spacing),'1 pt is a very small step: 72 pt make an inch. Parts with their own layout keep their own space.'),advanced)
    explainInvalid(panel)
    panel.addEventListener('change',event=>{
      const {name,value}=event.target
      if (!['paper','orientation'].includes(name) || getDocument().page[name]===value) return
      pageChanged({[name]:value})
      fitAutomaticPreview()
    })
    panel.addEventListener('input',event=>{
      const {name,value,validity}=event.target
      const known=exact.get(name)
      if (!known || value==='' || !validity.valid) return
      const typed=Number(value)
      const next=typed===known.shown ? known.value : typed
      const {page:latest,assessment:data}=getDocument()
      if (edges.includes(name)) {
        const pixels=typed===known.shown ? known.value*96 : typed*96
        if (Math.abs(latest[name]-pixels)>1e-6) pageChanged({[name]:pixels})
        return
      }
      const current=typeof data.printStyle?.[name]==='number' ? data.printStyle[name] : style[name]
      if (current===next) return
      data.printStyle={...data.printStyle,[name]:next}
      styleChanged(name==='subquestionGap')
    })
  }
  function mountTypographyPanel(panel) {
    const data=getDocument().assessment
    liveFields(panel,[
      field('font','Font',data.font,fonts),
      num('size','Text size (pt)',data.size,6,36),
      num('mathScale','Size of equations (% of the text)',cleanPrintStyle(data.printStyle).mathScale,80,180),
      num('tab','Space for each Tab (inches)',+(getDocument().page.tab/96).toFixed(2),.125,2.39,'any'),
    ],(form,key)=>{
      const value=form.get(key)
      if (key==='tab') {
        const tab=Number(value)*96
        if (Math.abs(tab-getDocument().page.tab)>0.000001) pageChanged({tab})
        return
      }
      if (key==='mathScale') {
        if (Number(value)===cleanPrintStyle(data.printStyle).mathScale) return
        data.printStyle={...data.printStyle,mathScale:Number(value)}
      } else if (key==='font' || key==='size') {
        const next=key==='size'?Number(value):value
        if (data[key]===next) return
        data[key]=next
      } else return
      applyAssessmentStyle()
      updateAssessment()
    })
  }
  function mountNumberingPanel(panel) {
    const data=getDocument().assessment
    const numbering=control(field('numbering','Questions',data.numbering,[
      ['1.  2.  3.','%1.'],['1)  2)  3)','%1)'],['A.  B.  C.','%A.'],['I.  II.  III.','%I.'],
    ]))
    numbering.querySelector('select').onchange=event=>{
      data.numbering=event.target.value
      updateAssessment()
    }
    const group=element('fieldset','settings-group numbering-group')
    group.append(element('legend','','Numbering'),numbering)
    panel.append(group)
    const bold=boldChoice('boldNumbers','Numbers in bold')
    /** @type {[number,string,string[][]][]} */
    const partStyles=[
      [0,'Parts',[['a)  b)  c)','%a)'],['a.  b.  c.','%a.'],['(a)  (b)  (c)','(%a)']]],
      [1,'Smaller parts',[['i)  ii)  iii)','%i)'],['i.  ii.  iii.','%i.'],['(i)  (ii)  (iii)','(%i)']]],
    ]
    for (const [index,label,options] of partStyles) {
      const setting=control(field('partNumbering',label,data.partNumbering?.[index]||options[0][1],options))
      setting.querySelector('select').onchange=event=>{
        data.partNumbering ||= []
        data.partNumbering[index]=event.target.value
        updateAssessment()
      }
      group.append(setting)
    }
    group.append(bold)
  }
  function mountDefaultsPanel(panel) {
    const data=getDocument().assessment
    const current=cleanSubquestionLayout(data.subquestionDefaults).preset
    const presets=layoutChoices(current,preset=>{
      data.subquestionDefaults=cleanSubquestionLayout({...data.subquestionDefaults,preset})
      for (const button of presets.children) button.setAttribute('aria-pressed',button.dataset.preset===preset)
      updateAssessment()
    })
    panel.append(presets)
    const defaults=cleanSubquestionLayout(data.subquestionDefaults)
    const gaps=fields([num('columnGap','Space between columns (pt)',defaults.columnGap*.75,0,48,'any'),
      num('rowGap','Space between rows (pt)',defaults.rowGap*.75,0,72,'any')],true)
    gaps.oninput=event=>{
      if (!event.target.value || !event.target.validity.valid) return
      data.subquestionDefaults=cleanSubquestionLayout({...data.subquestionDefaults,[event.target.name]:Number(event.target.value)/.75})
      updateAssessment()
    }
    panel.append(gaps)
  }
  function mountInstructionsPanel(panel) {
    const data=()=>getDocument().assessment
    panel.append(fields([{key:'assessmentInstructions',label:'Instructions printed before the questions',type:'textarea',value:readInstructions(data()).text,
      placeholder:'For example: Show all your work. Calculators are not permitted.'}],true))
    const input=panel.querySelector('textarea')
    // Typed text has no formatting. Where the printed instructions have some, both are shown and nothing changes until one is chosen.
    const choice=element('section','instructions-choice')
    choice.setAttribute('aria-label','Replace formatted instructions')
    choice.hidden=true
    const reason=element('p','mark-warning')
    reason.setAttribute('role','alert')
    const original=element('div','question-document instructions-original')
    const proposed=element('div','instructions-proposed')
    const buttons=element('div','modal-tools')
    choice.append(reason,element('h3','','Now'),original,element('h3','','Becomes'),proposed,buttons)
    panel.append(choice)
    let viewer=null
    const settle=()=>{
      viewer?.destroy()
      viewer=null
      choice.hidden=true
      reason.textContent=''
      draftChanged(false)
    }
    const save=flatten=>{
      const {changed,flattens}=writeInstructions(data(),input.value,{flatten})
      if (!flattens || flatten) {
        settle()
        if (changed) updateAssessment()
        return
      }
      proposed.textContent=input.value
      if (viewer) return
      choice.hidden=false
      reason.textContent='These instructions have formatting or equations that plain text can’t keep. Your change is not saved yet.'
      viewer=createViewer(original,{type:'doc',content:readInstructions(data()).blocks})
      draftChanged(true)
    }
    buttons.append(actionButton({label:'Replace with plain text',variant:'secondary',onClick:()=>{save(true);input.focus()}}),
      actionButton({label:'Cancel',variant:'secondary',onClick:()=>{
        input.value=readInstructions(data()).text
        settle()
        input.focus()
      }}))
    input.addEventListener('input',()=>save(false))
    return settle
  }
  return {mountLayoutPanel,mountTypographyPanel,mountNumberingPanel,mountDefaultsPanel,mountMarkDisplay,mountInstructionsPanel}
}
