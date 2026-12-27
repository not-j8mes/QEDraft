import {$,element,option,control,explainInvalid,onListChange,showOption} from './dom.js'
import {fonts} from './model.js'
import {cleanRunning,createRunningEditor,customRunningCells,runningKeys,runningPositions,runningRegion,runningSettings,withNumbers} from './running.js'

// Edits page headers and footers. Mounting returns a function that releases the editors and listeners.
export function createRunningPanel({getDocument,getPaginator,runningFields,pageChanged,onLayout}) {
  return function mountRunningPanel(key,panel) {
    const config=structuredClone(runningSettings(getDocument().page))
    if (String(key).startsWith('first')) config.differentFirst=true
    const content=element('div','running-editor')
    const editors=new Map(),zones=new Map(),numberControls=new Map()
    const buttons=[]
    let focused=null,focusedKey=runningKeys.includes(key)?key:'header',focusedIndex=0
    let first=String(key).startsWith('first')
    const currentKey=region=>first?'first'+region[0].toUpperCase()+region.slice(1):region
    const activeEditor=()=>focused||editors.get(`${currentKey('header')}:0`)
    function switchControl(name,label,checked) {
      const box=control({key:name,label,type:'checkbox',value:checked})
      box.className='running-switch'
      box.querySelector('input').setAttribute('role','switch')
      return box
    }
    const top=element('div','running-top-controls')
    const pageOverride=element('select'); pageOverride.setAttribute('aria-label','Page override'); pageOverride.name='overridePage'
    pageOverride.dataset.pageOverride=''
    pageOverride.append(option('All pages','all'))
    // Every page that exists can be chosen, and so can one that has its own settings already.
    const listPages=()=>{
      const wanted=[...new Set([1,2,...Array.from({length:getPaginator().getSnapshot().pageCount},(_,index)=>index+1),
        ...Object.keys(config.pageOverrides||{}).map(Number).filter(Number.isFinite)])].sort((a,b)=>a-b).map(String)
      const selected=pageOverride.value
      if (selected!=='all' && !wanted.includes(selected)) wanted.push(selected)
      if ([...pageOverride.options].slice(1).map(item=>item.value).join()===wanted.join()) return
      pageOverride.replaceChildren(option('All pages','all'),...wanted.map(value=>option('Page '+value,value)))
      pageOverride.value=selected
    }
    listPages()
    const overrideModes={}
    for (const region of ['header','footer']) {
      const select=element('select'); select.setAttribute('aria-label',`${region[0].toUpperCase()+region.slice(1)} on selected page`); select.name=`override${region[0].toUpperCase()+region.slice(1)}`
      select.dataset.pageRegion=region
      select.append(option(`Same ${region} as other pages`,'inherit'),option(`Hide ${region}`,'hidden'),option(`Custom ${region}`,'custom'))
      overrideModes[region]=select
    }
    const dividerModes={}
    for(const region of ['header','footer']) {
      const select=element('select');select.setAttribute('aria-label',`${region[0].toUpperCase()+region.slice(1)} divider on selected page`);select.name=`override${region[0].toUpperCase()+region.slice(1)}Divider`;select.dataset.pageDivider=region
      select.append(option(`Same ${region} divider as other pages`,'inherit'),option(`Hide ${region} divider`,'hidden'),option(`Show ${region} divider`,'custom'))
      dividerModes[region]=select
    }
    // These only do something once a page is chosen.
    const pageChoices=element('div','running-page-choices')
    const overrideHint=element('span','field-hint')
    pageChoices.append(overrideHint,overrideModes.header,overrideModes.footer,dividerModes.header,dividerModes.footer)
    top.append(pageOverride)
    const customFields=element('div','running-custom-fields')
    pageChoices.append(customFields)
    const customInputs={}
    for(const region of ['header','footer']) for(let index=0;index<3;index++) {
      const input=element('input'); input.type='text'; input.name=`custom-${region}-${index}`
      input.setAttribute('aria-label',`Custom ${region} ${runningPositions[index].toLowerCase()} text`)
      input.placeholder=`${runningPositions[index]} slot · tokens: {{page}}, {{pages}}, {{course}}, {{title}}, {{date}}`
      customInputs[`${region}${index}`]=input
      customFields.append(input)
    }
    const different=switchControl('differentFirst','Different first page',config.differentFirst)
    const tabs=element('div','running-page-tabs')
    tabs.setAttribute('role','tablist')
    tabs.setAttribute('aria-label','Pages to customize')
    for (const [value,label] of [[true,'First page'],[false,'Other pages']]) {
      const button=element('button','',label)
      button.type='button'
      button.setAttribute('role','tab')
      button.dataset.first=String(value)
      button.onclick=()=>showPage(value,true)
      button.onkeydown=event=>{
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
        event.preventDefault()
        showPage(event.key==='Home'?true:event.key==='End'?false:!first,true)
        tabs.querySelector('[aria-selected="true"]').focus()
      }
      tabs.append(button)
    }
    const editing=element('span','running-editing')
    editing.setAttribute('role','status')
    top.append(different,editing)
    content.append(top,pageChoices,tabs)

    const tools=element('div','running-formatting')
    tools.setAttribute('role','toolbar')
    tools.setAttribute('aria-label','Header and footer formatting')
    const fontSelect=element('select')
    fontSelect.name='runningFont'
    fontSelect.setAttribute('aria-label','Header and footer font')
    fontSelect.append(...fonts.map(name=>option(name)))
    const sizeSelect=element('select')
    sizeSelect.name='runningSize'
    sizeSelect.setAttribute('aria-label','Header and footer text size')
    sizeSelect.append(...['8','9','10','11','12','14','16','18','24','36'].map(size=>option(size+' pt',size)))
    const styled=stepping=>stepping?activeEditor()?.chain():activeEditor()?.chain().focus()
    onListChange(fontSelect,(font,stepping)=>styled(stepping)?.setFontFamily(font).run())
    onListChange(sizeSelect,(size,stepping)=>styled(stepping)?.setFontSize(size+'pt').run())
    tools.append(fontSelect,sizeSelect)
    const styles=element('div','running-text-styles')
    styles.setAttribute('role','group')
    styles.setAttribute('aria-label','Text style')
    for (const [label,icon,mark,command] of [
      ['Bold','B','bold','toggleBold'],['Italic','I','italic','toggleItalic'],
      ['Underline','U','underline','toggleUnderline'],['Strikethrough','S','strike','toggleStrike'],
    ]) {
      const button=element('button','',icon)
      button.type='button'
      button.title=label
      button.setAttribute('aria-label',label)
      button.onpointerdown=event=>event.preventDefault()
      button.onclick=()=>{activeEditor()?.chain().focus()[command]().run();refresh()}
      buttons.push([button,mark])
      styles.append(button)
    }
    const colour=element('label','running-colour')
    colour.title='Text colour'
    const colourInput=element('input')
    colourInput.type='color'
    colourInput.value='#222222'
    colourInput.setAttribute('aria-label','Header and footer text colour')
    colourInput.oninput=()=>activeEditor()?.chain().focus().setColor(colourInput.value).run()
    colour.append(colourInput)
    tools.append(styles,colour)
    content.append(tools)

    const variables=element('div','running-variables')
    variables.setAttribute('role','group')
    variables.setAttribute('aria-label','Insert variable')
    variables.append(element('span','running-variables-label','Insert variable:'))
    for (const [label,name,node] of [
      ['+ Page #','Insert page number',{type:'pageNumber'}],
      ['+ Page X of Y','Insert page X of Y',{type:'pageNumber',attrs:{format:'total'}}],
      ['+ Course code','Course code',{type:'runningField',attrs:{kind:'course'}}],
      ['+ Test title','Test title',{type:'runningField',attrs:{kind:'title'}}],
      ['+ Date','Insert date',{type:'runningField',attrs:{kind:'date'}}],
    ]) {
      const button=element('button','running-variable',label)
      button.type='button'
      button.setAttribute('aria-label',name)
      button.onpointerdown=event=>event.preventDefault()
      button.onclick=()=>activeEditor()?.chain().focus().insertContent(node).run()
      variables.append(button)
    }
    content.append(variables)

    function refresh() {
      const active=activeEditor()
      if (!active) return
      for (const [button,mark] of buttons) button.setAttribute('aria-pressed',String(active.isActive(mark)))
      const attrs=active.getAttributes('textStyle')
      const font=attrs.fontFamily||'Arial'
      let size=parseFloat(attrs.fontSize)||9
      if (attrs.fontSize?.endsWith('px')) size*=.75
      if (document.activeElement!==fontSelect) showOption(fontSelect,font)
      if (document.activeElement!==sizeSelect) showOption(sizeSelect,String(size),size+' pt')
      if (/^#[\da-f]{6}$/i.test(attrs.color||'')) colourInput.value=attrs.color
      else colourInput.value='#222222'
      const region=focusedKey.toLowerCase().includes('footer')?'Footer':'Header'
      editing.textContent=`Editing: ${first?'First page ':''}${region} — ${runningPositions[focusedIndex]}`
      for (const [zoneKey,zonesElement] of zones) {
        zonesElement.querySelectorAll('.running-zone').forEach((slot,index)=>slot.classList.toggle('is-active',zoneKey===focusedKey&&index===focusedIndex))
      }
      syncNumbers()
    }
    function zoneRow(regionKey,legend) {
      const row=element('div','running-zones')
      runningPositions.forEach((label,index)=>{
        const slot=element('div','running-zone')
        const host=element('div')
        slot.append(element('div','running-zone-label',label),host)
        row.append(slot)
        const item=createRunningEditor(host,config[regionKey][index],`${legend} ${label.toLowerCase()} running text`)
        item.on('focus',()=>{focused=item;focusedKey=regionKey;focusedIndex=index;refresh()})
        item.on('selectionUpdate',refresh)
        item.on('transaction',refresh)
        item.on('update',()=>{savePanel();renderMini()})
        editors.set(`${regionKey}:${index}`,item)
      })
      zones.set(regionKey,row)
      return row
    }
    function numberNodes(regionKey) {
      const found=[]
      for (let i=0;i<3;i++) editors.get(`${regionKey}:${i}`)?.state.doc.descendants(node=>{if (node.type.name==='pageNumber') found.push(node)})
      return found
    }
    function syncNumbers() {
      const controls=numberControls.get('footer')
      if (!controls) return
      const nodes=numberNodes(currentKey('footer'))
      controls.input.checked=nodes.length>0
      controls.format.hidden=!nodes.length
      controls.format.value=nodes[0]?.attrs.format==='total'?'total':'number'
    }
    function changeNumbers(enabled,format) {
      const regionKey=currentKey('footer')
      const docs=withNumbers([0,1,2].map(index=>editors.get(`${regionKey}:${index}`).getJSON()),enabled,format)
      docs.forEach((doc,index)=>editors.get(`${regionKey}:${index}`).commands.setContent(doc,{emitUpdate:false}))
      savePanel();refresh();renderMini()
    }
    function runningSection(region,title,distanceKey,label) {
      const section=element('section','running-section settings-group')
      section.dataset.runningRegion=region
      const head=element('div','running-section-head')
      const offset=element('label','running-offset')
      const input=element('input')
      input.type='number';input.name=distanceKey;input.min='0';input.max='2';input.step='any'
      input.value=String(config[distanceKey]/96)
      input.setAttribute('aria-label',label)
      offset.append(document.createTextNode(label+': '),input,element('span','','in'))
      head.append(element('h3','',title),offset)
      const options=element('div','running-card-options')
      if (region==='footer') {
        const numbers=switchControl('footerNumbers','Show page numbers',false)
        const numberInput=numbers.querySelector('input')
        const format=element('select')
        format.setAttribute('aria-label','Page number format')
        format.append(option('1','number'),option('Page 1 of 4','total'))
        numberControls.set(region,{input:numberInput,format})
        numberInput.onchange=()=>changeNumbers(numberInput.checked,format.value)
        format.onchange=()=>changeNumbers(true,format.value)
        options.append(numbers,format)
      }
      const divider=switchControl(region+'Divider','Show divider line',config[region+'Divider'])
      divider.querySelector('input').setAttribute('aria-label',title+' divider line')
      options.append(divider)
      section.append(head,zoneRow(region,title),zoneRow(region==='header'?'firstHeader':'firstFooter',`First page ${title.toLowerCase()}`),options)
      return section
    }
    content.append(runningSection('header','Header','headerDistance','Top margin'),runningSection('footer','Footer','footerDistance','Bottom margin'))
    const mini=element('section','running-mini-preview')
    mini.setAttribute('aria-label','Header and footer mini preview')
    mini.append(element('div','running-mini-heading','On the page'))
    const miniBody=element('div','running-mini-body')
    mini.append(miniBody)
    content.append(mini)
    function collect() {
      for (const region of runningKeys) config[region]=[0,1,2].map(index=>editors.get(`${region}:${index}`).getJSON())
      return config
    }
    function renderMini() {
      collect()
      const count=getPaginator().getSnapshot().pageCount
      const page=first||!config.differentFirst?1:Math.min(2,count)
      // A one-page assessment can still preview the template for later pages.
      const settings={...(first?config:{...config,differentFirst:false}),pageOverrides:config.pageOverrides}
      const selected=pageOverride.value
      if(selected!=='all') settings.pageOverrides={...config.pageOverrides,[selected]:{...(config.pageOverrides?.[selected]||{}),
        ...Object.fromEntries(['header','footer'].flatMap(region=>[[region,overrideModes[region].value],[region+'DividerMode',dividerModes[region].value]])),
        ...Object.fromEntries(['header','footer'].filter(region=>overrideModes[region].value==='custom').map(region=>[region+'Content',customRunningCells([0,1,2].map(index=>customInputs[`${region}${index}`].value))]))}}
      miniBody.replaceChildren(...['header','footer'].map(region=>{
        const row=element('div','running-mini-row')
        const previewPage=selected==='all'?page:Number(selected)||page
        const band=runningRegion(settings,region,previewPage,{...runningFields(),pageCount:count})
        if (band.hidden) {band.hidden=false;band.style.gridTemplateColumns='1fr';band.replaceChildren(element('span','running-mini-empty','No '+region+' text'))}
        row.append(element('span','running-mini-label',region==='header'?'Header':'Footer'),band)
        return row
      }))
    }
    function showPage(value,focus=false) {
      first=value&&different.querySelector('input').checked
      tabs.hidden=!different.querySelector('input').checked
      for (const button of tabs.children) {
        const selected=button.dataset.first===String(first)
        button.setAttribute('aria-selected',String(selected))
        button.tabIndex=selected?0:-1
      }
      for (const [region,row] of zones) row.hidden=region.startsWith('first')!==first
      const region=focusedKey.toLowerCase().includes('footer')?'footer':'header'
      focusedKey=currentKey(region)
      focused=editors.get(`${focusedKey}:${focusedIndex}`)
      refresh();renderMini()
      if (focus) focused?.commands.focus('end')
    }
    different.querySelector('input').onchange=()=>{
      config.differentFirst=different.querySelector('input').checked
      showPage(config.differentFirst)
      savePanel()
    }
    function apply(form) {
      collect()
      const values={...config,differentFirst:form.has('differentFirst'),headerDistance:Number(form.get('headerDistance'))*96,footerDistance:Number(form.get('footerDistance'))*96,
        headerDivider:form.has('headerDivider'),footerDivider:form.has('footerDivider')}
      if(form.get('overridePage')!=='all') {
        const pageKey=form.get('overridePage'),prior={...(config.pageOverrides?.[pageKey]||{})}
        for(const region of ['header','footer']) {
          const mode=form.get(`override${region[0].toUpperCase()+region.slice(1)}`)||'inherit'
          if(mode==='inherit') { delete prior[region]; delete prior[region+'Content'] }
          else {
            prior[region]=mode
            if(mode==='custom') prior[region+'Content']=customRunningCells([0,1,2].map(index=>form.get(`custom-${region}-${index}`)))
          }
        }
        for(const region of ['header','footer']) {
          const divider=form.get(`override${region[0].toUpperCase()+region.slice(1)}Divider`)||'inherit'
          if(divider==='inherit') { delete prior[region+'DividerMode']; delete prior[region+'Divider'] }
          else { prior[region+'DividerMode']=divider; prior[region+'Divider']=divider==='custom' }
        }
        values.pageOverrides={...config.pageOverrides,[pageKey]:prior}
      }
      for (const region of runningKeys) {
        if (values[region].some(doc=>JSON.stringify(doc).length>16000 || doc.content.reduce((count,p)=>count+1+(p.content||[]).reduce((n,item)=>n+(item.text?.length||1),0),0)>3450))
          throw new Error('Shorten the header or footer text before saving.')
      }
      const next=cleanRunning(values)
      getPaginator().validateRunning(next)
      Object.assign(config,next)
      pageChanged({running:next})
    }
    function savePanel() {
      try {
        apply(new FormData(panel))
        content.querySelector('.setup-error')?.remove()
      } catch (error) {
        let status=content.querySelector('.setup-error')
        if (!status) {status=element('p','setup-error');status.setAttribute('role','status');content.append(status)}
        status.textContent=error.message
      }
    }
    function customCellText(cell) {
      const token=node=>node.type==='pageNumber'?(node.attrs?.format==='total'?'{{pages}}':'{{page}}'):node.type==='runningField'?`{{${node.attrs?.kind||'title'}}}`:''
      return (cell?.content||[]).flatMap(p=>p.content||[]).map(node=>node.type==='text'?node.text:token(node)).join('')
    }
    function syncOverrideControls() {
      const selected=pageOverride.value,override=config.pageOverrides?.[selected]||{}
      pageChoices.hidden=selected==='all'
      overrideHint.textContent=`These choices change page ${selected} only.`
      for(const region of ['header','footer']) overrideModes[region].value=override[region]||'inherit'
      for(const region of ['header','footer']) dividerModes[region].value=override[region+'DividerMode']||override.divider||'inherit'
      for(const region of ['header','footer']) {
        const custom=overrideModes[region].value==='custom'
        for(let index=0;index<3;index++) {
          const input=customInputs[`${region}${index}`]
          input.hidden=!custom
          if(document.activeElement!==input) input.value=customCellText(override[region+'Content']?.[index])
        }
      }
    }
    panel.append(content)
    explainInvalid(panel)
    panel.addEventListener('input',event=>{
      if (event.target.matches('[name^="custom-"]') ||
          event.target.matches('[name=headerDistance],[name=footerDistance]')&&panel.checkValidity()) {savePanel();renderMini()}
    })
    panel.addEventListener('change',event=>{
      if (event.target.matches('[name=overridePage]')) syncOverrideControls()
      if (event.target.matches('[name=overrideHeader],[name=overrideFooter]')) for(const region of ['header','footer']) for(let index=0;index<3;index++) customInputs[`${region}${index}`].hidden=overrideModes[region].value!=='custom'
      if (event.target.matches('[name=headerDivider],[name=footerDivider],[name=overridePage],[name=overrideHeader],[name=overrideFooter],[name=overrideHeaderDivider],[name=overrideFooterDivider]')) {savePanel();renderMini()}
    })
    pageOverride.addEventListener('change',syncOverrideControls)
    const choosePage=event=>{
      const sheet=event.target.closest('.sheet')
      if(sheet&&panel.isConnected){pageOverride.value=String([...$('sheets').children].indexOf(sheet)+1);syncOverrideControls()}
    }
    $('sheets').addEventListener('click',choosePage)
    syncOverrideControls()
    showPage(first)
    activeEditor()?.commands.focus('end')
    const stopLayout=onLayout(()=>{listPages();renderMini()})
    const dispose=()=>{stopLayout();$('sheets').removeEventListener('click',choosePage);editors.forEach(item=>item.destroy())}
    if (String(key).startsWith('first')) savePanel()
    return dispose
  }
}
