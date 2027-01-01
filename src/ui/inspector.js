// The properties beside the page: of the thing that is being worked on, and of the whole test.
import {$,control,element,option} from './dom.js'

import {choice,tool,write as writeOn} from './parts.js'
import {marksField,spaceSize} from './frame.js'
import {createGraphicForm} from '../graphics/form.js'
import {spaceNames} from '../commands.js'
import {current,find,selectedNode} from '../edit/structure.js'
import {isMath} from '../math/equations.js'
import {fonts,papers} from '../model/file.js'
import {label as numberOf,marksText} from '../model/derive.js'

const numberings=[['%1.','%1)','(%1)','%1','Question %1','Q%1','%A.','%I.'],['%a)','(%a)','%a.','%A)','%i)','%1)'],['%i)','(%i)','%i.','%a)','(%a)','%1)']]
const markStyles=['[%]','(%)','%','[#]','(#)','/#','____ / #']

/** @param {any} app */
export function createInspector(app) {
  const host=$('inspector'),{editor,commands}=app
  const tabs=choice('Properties of',[{value:'selection',label:'Selection'},{value:'test',label:'Test'}],value=>{tab=value;show(true)},'tabs')
  const close=tool({label:'Close the properties',icon:'close',run:()=>app.toggle('inspector')}),top=element('div','side-top'),body=element('div','inspect-body')
  top.append(tabs,close)
  host.append(top,body)
  let tab='selection',shown='',updates=[]

  // The fields ------------------------------------------------------------------
  const section=(title,...items)=>{
    const part=element('section','inspect-section')
    if (title) part.append(element('h3','',title))
    part.append(...items.flat().filter(Boolean))
    return part
  }
  const row=(...items)=>{const host=element('div','inspect-row');host.append(...items);return host}
  const hint=text=>element('p','quiet-note',text)
  /** A field that shows what the test has, and changes it. `read` gives its value and `write` takes a new one. */
  function field(options,read,write) {
    const wrapper=control({...options,key:options.key||options.label,value:read()}),input=wrapper.querySelector('input,select,textarea')
    const refresh=()=>{
      if (document.activeElement===input && input.type!=='checkbox') return
      const value=read()
      if (input.type==='checkbox') input.checked=Boolean(value)
      else if (input.value!==String(value??'')) {
        if (input.matches('select') && ![...input.options].some(item=>item.value===String(value))) input.append(option(String(value)))
        input.value=value??''
      }
    }
    input.addEventListener('change',()=>{
      if (input.type==='number') {
        if (input.value==='' && !options.optional || !input.checkValidity()) {
          const value=Number(input.value)
          input.value=input.value==='' || !Number.isFinite(value) ? read()??'' : String(Math.max(options.min??value,Math.min(options.max??value,value)))
        }
        write(input.value==='' ? null : Number(input.value))
      } else write(input.type==='checkbox' ? input.checked : input.value)
      refresh()
    })
    input.addEventListener('keydown',event=>{if (event.key==='Escape') {event.stopPropagation();refresh();app.focus()}})
    if (input.type==='checkbox') wrapper.classList.add('check')
    updates.push(refresh)
    return wrapper
  }
  const metric=()=>app.settings.unit==='cm'
  const length=(label,read,write,{min=0,max=3}={})=>field({label:`${label} (${metric()?'cm':'in'})`,type:'number',min:metric()?Number((min*2.54).toFixed(1)):min,max:Number((max*(metric()?2.54:1)).toFixed(1)),step:metric()?.1:.05},
    ()=>Number((read()/96*(metric()?2.54:1)).toFixed(2)),value=>write(value/(metric()?2.54:1)*96))
  const points=(label,read,write,max=72)=>field({label:label+' (pt)',type:'number',min:0,max,step:1},()=>Math.round(read()*.75*10)/10,value=>write(value/.75))
  const live=make=>{const dom=make();return dom}

  // The whole test ------------------------------------------------------------
  function testPanel() {
    const page=name=>value=>app.change({page:{[name]:value}}),style=name=>value=>app.change({style:{[name]:value}})
    const turn=choice('Direction of the paper',[{value:false,label:'Portrait'},{value:true,label:'Landscape'}],page('landscape'))
    updates.push(()=>turn.show(app.page.landscape))
    const level=index=>field({label:['Questions','Parts','Parts of parts'][index],options:numberings[index].map(pattern=>[[1,2,3].map(number=>numberOf(number,pattern)).join('  '),pattern])},
      ()=>app.style.numbering[index],value=>app.change({style:{numbering:app.style.numbering.map((old,at)=>at===index?value:old)}}))
    const header=(which,name)=>tool({label:name,icon:'edit',text:true,className:'outlined',run:()=>app.editBand(which)})
    const categories=live(()=>{
      const host=element('div','totals-table')
      updates.push(()=>{
        const sums=new Map()
        editor.state.doc.descendants(node=>{
          if (node.type.name!=='question') return !node.isTextblock
          const facts=app.facts.questions.get(node.attrs.id),{category}=node.attrs
          if (!category || !facts) return true
          sums.set(category,Number(((sums.get(category)||0)+facts.marks).toFixed(6)))
          return false
        })
        host.parentElement?.toggleAttribute('hidden',!sums.size)
        host.replaceChildren(...[...sums,['Whole test',app.facts.total]].map(([name,marks])=>row(element('span','',name),element('b','',marksText(marks,'%')))))
      })
      return host
    })
    return [
      section('Paper',field({label:'Size',options:Object.keys(papers)},()=>app.page.paper,page('paper')),turn,
        row(length('Top',()=>app.page.top,page('top')),length('Bottom',()=>app.page.bottom,page('bottom'))),
        row(length('Left',()=>app.page.left,page('left')),length('Right',()=>app.page.right,page('right')))),
      section('Text',row(field({label:'Font',options:fonts},()=>app.style.font,style('font')),field({label:'Size (pt)',type:'number',min:6,max:36,step:.5},()=>app.style.size,style('size')))),
      section('Header and footer',hint('Press the top or the bottom of a page to write there.'),row(header('header','Header'),header('footer','Footer')),
        field({label:'Show them on the first page',type:'checkbox'},()=>app.page.onFirst,page('onFirst'))),
      section('Numbers',level(0),level(1),level(2),field({label:'Bold',type:'checkbox'},()=>app.style.boldNumbers,style('boldNumbers'))),
      section('Marks',field({label:'Look',options:markStyles.map(pattern=>[marksText(3,pattern),pattern])},()=>app.style.marks,style('marks')),
        field({label:'Place',options:[['At the right edge','right'],['After the words','end'],['On a line of their own','line'],['Not printed','none']]},()=>app.style.markPlace,style('markPlace')),
        field({label:'Bold',type:'checkbox'},()=>app.style.boldMarks,style('boldMarks'))),
      section('Room between',row(points('Questions',()=>app.style.questionGap,style('questionGap'),150),points('Parts',()=>app.style.partGap,style('partGap'),150))),
      section('Marks by category',categories),
    ]
  }

  // What is being worked on ------------------------------------------------------
  function questionPanel(id) {
    const attrs=()=>find(editor.state.doc,id)?.node.attrs||{},facts=()=>app.facts.questions.get(id),parts=()=>{const last=find(editor.state.doc,id)?.node.lastChild;return last?.type.name==='parts' ? last.attrs : null}
    const write=name=>value=>commands.attrs.run(id,{[name]:value}),marks=marksField(app,()=>id),wrapper=element('label'),note=hint('')
    wrapper.append('Marks',marks)
    updates.push(marks.show,()=>{
      const own=facts()
      note.hidden=!own || own.parts===null
      if (own) note.textContent=own.differs ? `The parts add up to ${own.parts}.` : 'Leave this empty to add up the marks of its parts.'
    })
    const category=field({label:'Category',placeholder:'Such as Knowledge'},()=>attrs().category,value=>write('category')(value.trim())),list=element('datalist'),{level=1}=facts()||{}
    list.id='categories'
    category.querySelector('input').setAttribute('list','categories')
    updates.push(()=>{
      const names=new Set()
      editor.state.doc.descendants(node=>{if (node.type.name==='question' && node.attrs.category) names.add(node.attrs.category);return !node.isTextblock})
      if (list.children.length!==names.size) list.replaceChildren(...[...names].map(name=>option(name)))
    })
    const columns=choice('Parts beside each other',[1,2,3,4].map(value=>({value,label:value===1?'Below each other':`${value} beside each other`,text:String(value)})),value=>commands.parts.run(id,{columns:value}))
    updates.push(()=>columns.show(parts()?.columns))
    const partName=element('div','field-name','Parts in each row')
    return [
      section('',wrapper,note,category,list),
      section('On the page',field({label:'Keep on one page',type:'checkbox'},()=>attrs().keep,write('keep')),
        level===1 && field({label:'Begin on a new page',type:'checkbox'},()=>attrs().newPage,write('newPage'))),
      parts() && section('Parts',partName,columns,row(points('Between columns',()=>parts()?.gap??20,value=>commands.parts.run(id,{gap:value}),150),
        points('Between rows',()=>parts()?.rowGap??app.style.partGap,value=>commands.parts.run(id,{rowGap:value}),300)),
      field({label:'Lines around the parts',type:'checkbox'},()=>parts()?.lines,value=>commands.parts.run(id,{lines:value}))),
      section('Number',row(field({label:'Count from',type:'number',min:0,max:9999,step:1,placeholder:'In order',optional:true},()=>attrs().start,write('start')),
        field({label:'Look',options:[['As in the test',''],...numberings[level-1].map(pattern=>[numberOf(1,pattern),pattern])]},()=>attrs().format,write('format')))),
    ]
  }
  const paragraphOf=()=>editor.getAttributes(editor.isActive('heading')?'heading':'paragraph')
  const textPanel=()=>section('Lines',row(points('Room above',()=>paragraphOf().before??0,value=>commands.spacing.run({before:value||null})),points('Room below',()=>paragraphOf().after??8,value=>commands.spacing.run({after:value}))),
    field({label:'Space between lines',options:['1','1.15','1.25','1.5','2']},()=>String(paragraphOf().lineHeight||1.25),value=>commands.spacing.run({lineHeight:Number(value)===1.25?null:Number(value)})),
    field({label:'Keep with the next lines',type:'checkbox'},()=>paragraphOf().keepWithNext,value=>commands.spacing.run({keepWithNext:value})))
  const nodeAttrs=()=>selectedNode(editor.state)?.attrs||{},align=()=>field({label:'Alignment',options:[['Left','left'],['Center','center'],['Right','right']]},()=>nodeAttrs().align,value=>commands.selected.run({align:value}))
  const panels={
    answerSpace() {
      const size=hint('')
      updates.push(()=>{size.textContent=spaceSize({kind:'lines',height:96,...nodeAttrs()},app.settings.unit)})
      return [section('Answer space',field({label:'Kind',options:Object.entries(spaceNames).map(([value,label])=>[label,value])},()=>nodeAttrs().kind,value=>commands.selected.run({kind:value})),
        length('Height',()=>nodeAttrs().height||96,value=>commands.selected.run({height:Math.max(16,value)}),{min:.2,max:40}),
        field({label:'Lines',type:'number',min:1,max:160,step:1},()=>Math.max(1,Math.floor(((nodeAttrs().height||96)-23)/24)+1),value=>commands.selected.run({height:value*24})),size)]
    },
    diagram() {
      const {attrs}=selectedNode(editor.state),pos=editor.state.selection.from
      let known=JSON.stringify(attrs)
      const {group}=createGraphicForm(attrs,{unit:app.settings.unit,changed:data=>{
        if (editor.state.selection.from!==pos) return
        commands.selected.run(data)
        known=JSON.stringify(nodeAttrs())
      }})
      // Undo or a drag on the page changed it too, so the fields are read again.
      updates.push(()=>{if (JSON.stringify(nodeAttrs())!==known && !group.contains(document.activeElement)) queueMicrotask(()=>show(true))})
      return [section('Graph or diagram',group)]
    },
    image:()=>[section('Picture',row(length('Width',()=>nodeAttrs().width||240,value=>commands.selected.run({width:Math.max(24,value)}),{min:.25,max:12.5}),align()),
      field({label:'What it shows, for people who cannot see it',type:'textarea'},()=>nodeAttrs().alt||'',value=>commands.selected.run({alt:value.slice(0,500)})),
      tool({label:'Choose another picture',icon:'image',text:true,className:'outlined',run:()=>commands.replacePicture.run()}))],
    math:()=>[section('Equation',field({label:'LaTeX',type:'textarea'},()=>nodeAttrs().latex,value=>commands.selected.run({latex:value.trim().slice(0,10_000)})))],
    pageBreak:()=>[section('Page break',hint('What comes after this begins on a new page.'))],
    table() {
      const item=({label,icon:name,run,disabled})=>{const made=tool({label,icon:name||'table',text:true,className:'outlined',run});made.disabled=Boolean(disabled);return made}
      const host=element('div','inspect-buttons')
      updates.push(()=>{const items=app.tableItems().filter(entry=>!entry.line && !entry.title);host.replaceChildren(...items.map(item))})
      return [section('Table',host,hint('Drag a line between two columns to change their width.'))]
    },
  }
  const sectionOf=()=>{const {$from}=editor.state.selection;return $from.depth && $from.node(1).type.name==='section' ? $from.node(1) : null}
  const sectionPanel=()=>section('Section',field({label:'Begin the numbers again at 1',type:'checkbox'},()=>sectionOf()?.attrs.restart,value=>commands.restart.run(value)))
  function pagePanel() {
    const host=element('div','totals-table')
    updates.push(()=>{
      const {pages,current:now}=app.pages.snapshot,page=pages[now-1]
      if (page) host.replaceChildren(...[['Page',`${now} of ${pages.length}`],['Questions',String(page.questions.length)],['Marks',String(page.marks)]].map(([name,value])=>row(element('span','',name),element('b','',value))))
    })
    return section('This page',host)
  }
  /** What the panel is about, as one word that changes when the panel has to be built again. */
  function subject() {
    const {state}=editor,node=selectedNode(state),place=current(state)
    if (node && isMath(node)) return ['math',String(state.selection.from),'Equation']
    if (node && node.type.name in panels) return [node.type.name,String(state.selection.from),{answerSpace:'Space',diagram:'Graph',image:'Picture',pageBreak:'Break'}[node.type.name]]
    if (editor.isActive('table')) return ['table','','Table']
    if (place) return ['question',place.node.attrs.id+(place.node.lastChild?.type.name==='parts'),place.level===1?'Question':'Part']
    if (sectionOf()) return ['section',sectionOf().attrs.id,'Section']
    return ['page','','Page']
  }
  function show(again=false) {
    host.hidden=!app.settings.inspector
    $('app').classList.toggle('inspecting',!host.hidden)
    if (host.hidden) {shown='';return}
    const [kind,key,name]=subject()
    tabs.show(tab)
    const first=tabs.children[0]
    writeOn(first,name,`Properties of this ${name.toLowerCase()}`)
    const next=tab==='test' ? 'test' : kind+key
    if (again || next!==shown) {
      // A field that is being typed in is not taken away.
      if (!again && body.contains(document.activeElement) && kind==='diagram' && shown===next) return
      shown=next
      updates=[]
      body.replaceChildren(...(tab==='test' ? testPanel() : kind==='question' ? [...questionPanel(app.question().node.attrs.id),textPanel()] : kind==='section' ? [sectionPanel(),textPanel()] : kind==='page' ? [pagePanel(),textPanel()] : panels[kind]()).filter(Boolean))
      body.scrollTop=0
    }
    for (const update of updates) update()
  }
  app.on('update',()=>show())
  app.on('settings',()=>show(true))
  app.on('pages',()=>{if (!host.hidden) for (const update of updates) update()})
  app.on('inspect',()=>{if (app.settings.inspector) {tab='selection';show()}})
  /** Opens the properties of the whole test or of what is being worked on. @param {'test'|'selection'} [which] */
  app.inspect=(which='selection')=>{
    tab=which
    if (app.settings.inspector) show(true)
    else app.keepSettings({inspector:true})
    requestAnimationFrame(()=>/** @type {any} */(body.querySelector('input,select,textarea'))?.focus({preventScroll:true}))
  }
  show(true)

}
