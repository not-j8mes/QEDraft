import {element,control,explainInvalid,fields,field,num} from './dom.js'
import {cleanMarkDisplay} from './authoring.js'
import {cleanSubquestionLayout} from './subquestion-layout.js'
import {cleanPrintStyle,fonts,markFormats,pageSizes,printStyleFields} from './model.js'

export const markPositions=[['Right margin','right'],['After question text','end'],['Separate line','line']]
export const markStyles=[...markFormats,'Hidden'].map((label,index)=>[label.replace('4','X'),String(index)])

export function createSetupPanels({
  getDocument,getSchema,updateAssessment,pageChanged,fitAutomaticPreview,applyAssessmentStyle,styleChanged,layoutChoices,
}) {
  function liveFields(panel,definitions,callback) {
    panel.append(fields(definitions,true))
    const apply=()=>{
      if (!panel.checkValidity()) return
      callback(new FormData(panel))
    }
    explainInvalid(panel)
    panel.addEventListener('input',apply)
    panel.addEventListener('change',apply)
  }
  function mountMarkDisplay(panel) {
    const data=getDocument().assessment
    const rules=cleanMarkDisplay(data.markDisplay)
    const tiers=['Main question totals','Marks for parts','Marks for smaller parts']
    const groups=rules.map((rule,index)=>{
      const group=element('fieldset','settings-group mark-display-group')
      group.append(element('legend','',tiers[index]),fields([
        {key:'enabled',label:'Show marks',type:'checkbox',value:rule.enabled},
        field('format','Printed format',String(rule.format),markStyles),
        field('placement','Position',rule.placement,markPositions),
      ],true))
      panel.append(group)
      return group
    })
    panel.onchange=()=>{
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
    advanced.append(element('summary','','Advanced spacing'),
      fields(printStyleFields.map(([key])=>key).filter(key=>key!=='mathScale' && !everyday.includes(key)).map(spacing),true))
    panel.append(
      group('Paper and margins',[
        field('paper','Paper size',page.paper,Object.keys(pageSizes)),
        field('orientation','Orientation',page.orientation,['Portrait','Landscape']),
        ...edges.map(key=>measure(key,`${key[0].toUpperCase()+key.slice(1)} margin (inches)`,page[key]/96,.125,2.39)),
      ]),
      group('Spacing',everyday.map(spacing),'Applies to all parts using the default layout.'),advanced)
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
      field('font','Default font',data.font,fonts),
      num('size','Default text size (pt)',data.size,6,36),
      num('mathScale','Math size (% of body text)',cleanPrintStyle(data.printStyle).mathScale,80,180),
      num('tab','Tab interval (inches)',+(getDocument().page.tab/96).toFixed(2),.125,2.39,'any'),
    ],form=>{
      data.font=form.get('font')
      data.size=Number(form.get('size'))
      data.printStyle={...cleanPrintStyle(data.printStyle),mathScale:Number(form.get('mathScale'))}
      applyAssessmentStyle()
      pageChanged({tab:Number(form.get('tab'))*96})
      updateAssessment()
    })
  }
  function mountNumberingPanel(panel) {
    const data=getDocument().assessment
    const numbering=control(field('numbering','Question numbering',data.numbering,[
      ['1.  2.  3.','%1.'],['1)  2)  3)','%1)'],['A.  B.  C.','%A.'],['I.  II.  III.','%I.'],
    ]))
    numbering.querySelector('select').onchange=event=>{
      data.numbering=event.target.value
      updateAssessment()
    }
    panel.append(numbering)
    /** @type {[number,string,string[][]][]} */
    const partStyles=[
      [0,'Part numbering',[['a)  b)  c)','%a)'],['a.  b.  c.','%a.'],['(a)  (b)  (c)','(%a)']]],
      [1,'Smaller part numbering',[['i)  ii)  iii)','%i)'],['i.  ii.  iii.','%i.'],['(i)  (ii)  (iii)','(%i)']]],
    ]
    for (const [index,label,options] of partStyles) {
      const setting=control(field('partNumbering',label,data.partNumbering?.[index]||options[0][1],options))
      setting.querySelector('select').onchange=event=>{
        data.partNumbering ||= []
        data.partNumbering[index]=event.target.value
        updateAssessment()
      }
      panel.append(setting)
    }
  }
  function mountDefaultsPanel(panel) {
    const data=getDocument().assessment
    const current=cleanSubquestionLayout(data.subquestionDefaults).preset
    const presets=layoutChoices(current,preset=>{
      data.subquestionDefaults=cleanSubquestionLayout({...data.subquestionDefaults,preset})
      for (const button of presets.children) button.setAttribute('aria-pressed',button.dataset.preset===preset)
      updateAssessment()
    })
    panel.append(element('h3','','Default part layout'),presets)
    const defaults=cleanSubquestionLayout(data.subquestionDefaults)
    const gaps=fields([num('columnGap','Default column gap (pt)',defaults.columnGap*.75,0,48,'any'),
      num('rowGap','Default grid row gap (pt)',defaults.rowGap*.75,0,72,'any')],true)
    gaps.oninput=event=>{
      if (!event.target.value || !event.target.validity.valid) return
      data.subquestionDefaults=cleanSubquestionLayout({...data.subquestionDefaults,[event.target.name]:Number(event.target.value)/.75})
      updateAssessment()
    }
    panel.append(gaps)
  }
  function mountInstructionsPanel(panel) {
    const data=getDocument().assessment
    const current=data.titleFields?.instructions ?? data.preface.filter(item=>item.attrs?.qePart==='instructions')
      .map(item=>getSchema().nodeFromJSON(item).textContent).join('\n')
    liveFields(panel,[{key:'assessmentInstructions',label:'Instructions printed before the questions',type:'textarea',value:current}],form=>{
      const value=form.get('assessmentInstructions')
      data.titleFields ||= {}
      data.titleFields.instructions=value
      data.preface=data.preface.filter(node=>node.attrs?.qePart!=='instructions')
      for (const line of value.trim().split('\n')) {
        if (line) data.preface.push({type:'paragraph',attrs:{qePart:'instructions'},content:[{type:'text',text:line}]})
        else if (value.trim()) data.preface.push({type:'paragraph',attrs:{qePart:'instructions'}})
      }
      updateAssessment()
    })
  }
  return {mountLayoutPanel,mountTypographyPanel,mountNumberingPanel,mountDefaultsPanel,mountMarkDisplay,mountInstructionsPanel}
}
