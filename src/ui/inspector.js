import {closeHistory} from '@tiptap/pm/history'
import {openSpacePicker} from './responses.js'
// The properties beside the page: of the thing that is being worked on, and of the whole test.
import {$,control,element,option} from './dom.js'

import {choice,enable,tool,write as writeOn} from './parts.js'
import {marksField,spaceSize} from './frame.js'
import {createGraphicForm} from '../graphics/form.js'
import {isShape} from '../graphics/shape.js'
import {spaceNames} from '../commands.js'
import {current,find,selectedNode} from '../edit/structure.js'
import {moveQuestionToPage} from '../edit/pages.js'
import {icon} from './icons.js'
import {openMenu} from './menu.js'
import {NodeSelection} from '@tiptap/pm/state'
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
  const heading=element('div','inspect-heading')
  top.classList.add('inspect-top')
  top.append(tabs,close)
  host.append(top,heading,body)
  let tab='selection',shown='',updates=[]
  const collapsed=new Map()

  // The fields ------------------------------------------------------------------
  const section=(title,...items)=>{
    const part=element('section','inspect-section')
    if (title) part.append(element('h3','',title))
    part.append(...items.flat().filter(Boolean))
    return part
  }
  const details=(title,open,...items)=>{
    const part=element('details','inspect-section inspect-details'),summary=element('summary','',title)
    summary.prepend(icon('chevron-down'))
    const content=element('div','inspect-fields')
    content.append(...items.flat().filter(Boolean))
    part.open=collapsed.get(title)??open
    summary.onclick=()=>collapsed.set(title,!part.open)
    part.append(summary,content)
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
    const write=name=>value=>commands.attrs.run(id,{[name]:value}),marks=marksField(app,()=>id),wrapper=element('label','inline-marks'),note=hint('')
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
    const arrangements=choice('Arrangement',[
      {value:1,label:'Stacked',icon:'lines',text:true},{value:2,label:'Columns',icon:'columns',text:true},
    ],value=>commands.parts.run(id,{columns:value===1 ? 1 : Math.max(2,parts()?.columns||2)}))
    updates.push(()=>arrangements.show(parts()?.columns===1 ? 1 : 2))
    const title=element('h2')
    const actions=['up','down','remove'].map(name=>tool({...commands.item(name,id),className:name==='remove'?'danger':'outlined'}))
    const more=tool({label:'Question actions',icon:'more',menu:true,run:()=>app.questionMenu(more,id)})
    const name=element('div','inspect-name'),context=element('span','inspect-context')
    name.append(title,context)
    heading.replaceChildren(name,...actions,more)
    updates.push(()=>{
      title.textContent=`${level===1?'Question':'Part'} ${facts()?.label.replace(/[.)]$/,'')||''}`
      context.textContent=level===1 ? '' : 'in '+whereIs(facts()?.parent)
      enable(actions[0],commands.up.can(id))
      enable(actions[1],commands.down.can(id))
    })
    const duplicate=tool({label:level===1?'Duplicate question':'Duplicate part',icon:'duplicate',text:true,className:'outlined',run:()=>commands.duplicate.run(id)})
    const move=tool({label:'Move to page',icon:'width',text:true,menu:true,className:'outlined',run:event=>{
      const here=app.pages.pageOf(find(editor.state.doc,id).pos)
      openMenu(move,app.pages.snapshot.pages.map(({number})=>({label:'Page '+number,checked:number===here,disabled:number===here,run:()=>moveQuestionToPage(app,id,number)})),
        {label:'Move to page',keyboard:!event.detail})
    }})
    updates.push(()=>enable(move,!app.pages.snapshot.focused && app.pages.snapshot.pages.length>1))
    const addPart=tool({label:level===1?'Add part':'Add sibling part',icon:'add-part',text:true,className:'outlined',run:()=>commands.part.run(id)})
    const beside=tool({...commands.twoColumns,text:true,className:'outlined',run:()=>commands.twoColumns.run(id)})
    const nested=tool({label:'Add a part inside this one',icon:'add-part',text:'Nested part',className:'outlined',run:()=>commands.partInside.run(id)})
    nested.hidden=level===1 || !commands.partInside.can(id)
    return [
      details('Question settings',true,wrapper,note,category,list,
        details('Question numbering',false,row(field({label:'Count from',type:'number',min:0,max:9999,step:1,placeholder:'In order',optional:true},()=>attrs().start,write('start')),
          field({label:'Number style',options:[['As in the test',''],...numberings[level-1].map(pattern=>[numberOf(1,pattern),pattern])]},()=>attrs().format,write('format'))))),
      details('Parts and layout',Boolean(parts()),parts() ? [
        arrangements,element('div','field-name','Parts per row'),columns,
        row(points('Column spacing',()=>parts()?.gap??20,value=>commands.parts.run(id,{gap:value}),150),
          points('Row spacing',()=>parts()?.rowGap??app.style.partGap,value=>commands.parts.run(id,{rowGap:value}),300)),
        field({label:'Lines around the parts',type:'checkbox'},()=>parts()?.lines,value=>commands.parts.run(id,{lines:value})),beside,
      ] : [beside,addPart,nested]),
      details('Answer space',false,questionSpaces(id)),
      details('Pagination and print',false,field({label:'Keep on one page',type:'checkbox'},()=>attrs().keep,write('keep')),
        level===1 && field({label:'Begin on a new page',type:'checkbox'},()=>attrs().newPage,write('newPage')),
        tool({label:'Paper and print settings',icon:'settings',text:true,className:'outlined',run:()=>app.inspect('test')})),
      textPanel(true),
      section('',tool({...commands.repeatLayout,text:true,className:'outlined',run:()=>commands.repeatLayout.run(id)}),duplicate,level===1 && move),
    ]
  }

  function questionSpaces(id) {
    const picker=control({label:'Answer area',options:[]}),select=picker.querySelector('select')
    const list=element('div','inspect-buttons'),settings=element('div','inspect-fields')
    const add=tool({label:'Add answer space',icon:'lines',text:true,menu:true,className:'outlined',run:()=>openSpacePicker(app,add,{id})})
    let previous,spaces=[]
    const picked=()=>spaces[Number(select.value)]
    updates.push(()=>{
      const place=find(editor.state.doc,id)
      if (!place || previous===place.node) return
      previous=place.node
      const chosen=select.value,graphs=[]
      spaces=[]
      place.node.descendants((node,offset)=>{
        if (node.type.name==='answerSpace') spaces.push({node,offset})
        if (node.type.name==='diagram') graphs.push({node,offset})
      })
      const labels=spaces.map(({node},index)=>`${index+1}. ${spaceNames[node.attrs.kind]}`)
      if (labels.some((label,index)=>select.options[index]?.text!==label) || select.options.length!==labels.length) {
        select.replaceChildren(...labels.map((label,index)=>option(label,String(index))))
        select.value=Number(chosen)<spaces.length ? chosen||'0' : '0'
      }
      picker.hidden=spaces.length<2
      settings.hidden=!spaces.length
      list.replaceChildren(...graphs.map(({node,offset})=>tool({label:`Edit ${node.attrs.kind}`,icon:'graph',text:true,className:'outlined',run:()=>{
        const current=find(editor.state.doc,id)
        if (!current) return
        editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,current.pos+1+offset)).scrollIntoView())
      }})))
      list.hidden=!graphs.length
    })
    settings.append(...spaceFields(()=>picked()?.node.attrs||{},attrs=>{
      const item=picked(),place=find(editor.state.doc,id)
      if (!place || !item) return
      const {state}=editor,pos=place.pos+1+item.offset,tr=state.tr
      for (const [key,value] of Object.entries(attrs)) tr.setNodeAttribute(pos,key,value)
      editor.view.dispatch(tr)
    }))
    select.onchange=()=>{for (const update of updates) update()}
    return [picker,settings,list,add]
  }
  const paragraphOf=()=>editor.getAttributes(editor.isActive('heading')?'heading':'paragraph')
  function textPanel(fold=false) {
    const fields=[row(points('Room above',()=>paragraphOf().before??0,value=>commands.spacing.run({before:value||null})),points('Room below',()=>paragraphOf().after??8,value=>commands.spacing.run({after:value}))),
      field({label:'Space between lines',options:['1','1.15','1.25','1.5','2']},()=>String(paragraphOf().lineHeight||1.25),value=>commands.spacing.run({lineHeight:Number(value)===1.25?null:Number(value)})),
      field({label:'Keep with the next lines',type:'checkbox'},()=>paragraphOf().keepWithNext,value=>commands.spacing.run({keepWithNext:value}))]
    return fold ? details('Text spacing',false,fields) : section('Text spacing',fields)
  }
  const nodeAttrs=()=>selectedNode(editor.state)?.attrs||{},align=()=>field({label:'Alignment',options:[['Left','left'],['Center','center'],['Right','right']]},()=>nodeAttrs().align,value=>commands.selected.run({align:value}))
  const spaceFields=(attrs,write)=>{
    const height=value=>write({height:value})
    const slider=field({label:'Area size',type:'range',min:24,max:480,step:12},()=>attrs().height||96,value=>height(Number(value)))
    slider.classList.add('range-field')
    const lines=field({label:'Lines',type:'number',min:1,max:160,step:1},()=>Math.max(1,Math.floor(((attrs().height||96)-23)/24)+1),value=>height(value*24))
    const size=hint('')
    updates.push(()=>{
      slider.hidden=(attrs().height||96)>480
      lines.hidden=attrs().kind!=='lines'
      size.textContent=spaceSize({kind:'lines',height:96,...attrs()},app.settings.unit)
    })
    return [field({label:'Kind',options:Object.entries(spaceNames).map(([value,label])=>[label,value])},()=>attrs().kind,value=>write({kind:value})),
      slider,length('Height',()=>attrs().height||96,value=>height(Math.max(16,value)),{min:.2,max:42}),lines,size]
  }
  const panels={
    answerSpace:()=>[details('Answer space',true,spaceFields(nodeAttrs,attrs=>commands.selected.run(attrs)))],
    diagram() {
      const {attrs}=selectedNode(editor.state),pos=editor.state.selection.from
      let known=JSON.stringify(attrs)
      const {group}=createGraphicForm(attrs,{unit:app.settings.unit,changed:(data,{separate=false}={})=>{
        if (editor.state.selection.from!==pos) return
        if (separate) editor.view.dispatch(closeHistory(editor.state.tr))
        commands.selected.run(data)
        if (separate) editor.view.dispatch(closeHistory(editor.state.tr))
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
  /** A question or a part as it is called, such as “Question 2, part a”. */
  function whereIs(id) {
    const names=[]
    for (let facts=app.facts.questions.get(id);facts;facts=app.facts.questions.get(facts.parent)) names.unshift(facts.label.replace(/[.)]$/,''))
    return names.length ? 'Question '+names[0].replace(/^Question /,'')+(names.length>1 ? ', part '+names.slice(1).join(' ') : '') : ''
  }
  /** What the panel is about, as one word that changes when the panel has to be built again. */
  function subject() {
    const {state}=editor,node=selectedNode(state),place=current(state)
    if (node && isMath(node)) return ['math',String(state.selection.from),'Equation']
    if (node && node.type.name in panels) return [node.type.name,String(state.selection.from),{answerSpace:'Space',diagram:isShape(node.attrs) ? node.attrs.kind : 'Graph',image:'Picture',pageBreak:'Break'}[node.type.name]]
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
    const within=kind==='question' ? '' : whereIs(app.question()?.node.attrs.id)
    heading.hidden=tab!=='selection' || kind!=='question' && !within
    // A graph or a space says which question it is in.
    if (within && !heading.hidden) {
      const title=element('div','inspect-name')
      title.append(element('h2','',name),element('span','inspect-context','in '+within))
      heading.replaceChildren(title)
    }
    tabs.show(tab)
    const first=tabs.children[0]
    writeOn(first,name,`Properties of this ${name.toLowerCase()}`)
    const next=tab==='test' ? 'test' : kind+key
    if (again || next!==shown) {
      // A field that is being typed in is not taken away.
      if (!again && body.contains(document.activeElement) && kind==='diagram' && shown===next) return
      shown=next
      updates=[]
      body.replaceChildren(...(tab==='test' ? testPanel() : kind==='question' ? questionPanel(app.question().node.attrs.id) : kind==='section' ? [sectionPanel(),textPanel()] : kind==='page' ? [pagePanel(),textPanel()] : panels[kind]()).filter(Boolean))
      body.scrollTop=0
    }
    for (const update of updates) update()
  }
  app.on('update',()=>show())
  app.on('selection',()=>show())
  app.on('settings',()=>show(true))
  app.on('pages',()=>{if (!host.hidden) for (const update of updates) update()})
  app.on('inspect',()=>{if (app.settings.inspector) {tab='selection';show()}})
  // A press on a corner or a label of a figure goes to its words.
  app.on('figure',key=>{
    app.inspect('selection')
    requestAnimationFrame(()=>{
      const input=/** @type {HTMLInputElement|null} */(body.querySelector(`[data-figure="${key}"]`))
      input?.focus()
      input?.select()
    })
  })
  /** Opens the properties of the whole test or of what is being worked on. @param {'test'|'selection'} [which] */
  app.inspect=(which='selection')=>{
    tab=which
    if (app.settings.inspector) show(true)
    else app.keepSettings({inspector:true})
    requestAnimationFrame(()=>/** @type {any} */([...body.querySelectorAll('input,select,textarea')].find(field=>field.checkVisibility()))?.focus({preventScroll:true}))
  }
  show(true)

}
