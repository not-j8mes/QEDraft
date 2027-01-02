// Everything that can be done to a test, once. The toolbar, the menus, the keys and the tools on the page all use these.
import {NodeSelection} from '@tiptap/pm/state'
import {
  addNext,addPart,addQuestion,addSpace,canStep,current,duplicate,find,hasParts,insertBlock,move,remove,repeatLayout,selectedNode,setAttrs,setParts,setSelected,step,twoColumns,writeIn,
} from './edit/structure.js'
import {graphicDefaults,graphicKinds} from './graphics/draw.js'
import {pictureSource} from './images.js'
import {freshQuestion,newId} from './model/file.js'
import {deepest} from './model/schema.js'

export const spaceNames={lines:'Lines',blank:'Blank space',grid:'Graph paper',axes:'Axes to draw on'}
export const spaceIcons={lines:'lines',blank:'blank',grid:'grid',axes:'graph'}
export const sizes=[8,9,10,11,12,14,16,18,20,24,28,36]
const graphs=['Coordinate plane','Function graph','Blank axes','Graph paper','Number line']
export {graphicKinds,graphs}

/** @param {any} app */
export function createCommands(app) {
  const {editor}=app
  const chain=()=>editor.chain().focus()
  const done=()=>{app.equations.finish()}
  // Where the next thing goes, when that was chosen between two blocks and is not the place of the cursor.
  let spot=null
  const put=(json,options={})=>insertBlock(editor,json,{at:spot,...options})
  /** An empty line in that place, for what is written and not put there. */
  const line=()=>{if (spot!==null) {insertBlock(editor,{type:'paragraph'},{at:spot});spot=null}}
  const textStyle=()=>editor.getAttributes('textStyle')
  /** The question that a tool is about: the one it was opened for, or the one with the cursor. */
  const idOf=id=>id||current(editor.state)?.node.attrs.id||''
  const mark=(name,label,icon,toggle)=>({label,icon,run:()=>chain()[toggle]().run(),on:()=>editor.isActive(name),can:()=>!app.equations.open})
  const align=(value,label)=>({label,icon:'align-'+value,on:()=>value==='left'
    ? !['center','right','justify'].some(textAlign=>editor.isActive({textAlign})) : editor.isActive({textAlign:value}),
  run:()=>{
    const node=selectedNode(editor.state)
    if (node && 'align' in node.attrs) setSelected(editor,{align:value==='justify'?'left':value})
    else chain().setTextAlign(value).run()
  }})
  const pickFile=(accept,take)=>{
    const input=document.createElement('input')
    input.type='file'
    input.accept=accept
    input.onchange=()=>{if (input.files?.[0]) take(input.files[0])}
    input.click()
  }
  /** @type {Record<string,{label:string,icon?:string,run:(...args:any[])=>any,on?:()=>boolean,can?:(...args:any[])=>boolean}>} */
  const commands={
    undo:{label:'Undo',icon:'undo',run:app.undo,can:app.canUndo},
    redo:{label:'Redo',icon:'redo',run:app.redo,can:app.canRedo},
    bold:mark('bold','Bold','bold','toggleBold'),
    italic:mark('italic','Italic','italic','toggleItalic'),
    underline:mark('underline','Underline','underline','toggleUnderline'),
    strike:mark('strike','Strikethrough','strike','toggleStrike'),
    superscript:mark('superscript','Superscript','superscript','toggleSuperscript'),
    subscript:mark('subscript','Subscript','subscript','toggleSubscript'),
    highlight:{label:'Highlight',icon:'highlight',run:()=>chain().toggleHighlight({color:'#fff1a6'}).run(),on:()=>editor.isActive('highlight')},
    clearText:{label:'Clear formatting',icon:'clear',run:()=>chain().unsetAllMarks().updateAttributes('paragraph',{lineHeight:null,before:null,after:null,indent:0}).run()},
    left:align('left','Align left'),center:align('center','Center'),right:align('right','Align right'),justify:align('justify','Justify'),
    bullets:{label:'Bulleted list',icon:'list',run:()=>chain().toggleBulletList().run(),on:()=>editor.isActive('bulletList')},
    numbers:{label:'Numbered list',icon:'list-ordered',run:()=>chain().toggleOrderedList().run(),on:()=>editor.isActive('orderedList',{type:null})||editor.isActive('orderedList',{type:'1'})},
    indent:{label:'Indent',icon:'indent',run:()=>{
      if (!chain().sinkListItem('listItem').run()) chain().updateAttributes('paragraph',{indent:Math.min(6,(editor.getAttributes('paragraph').indent||0)+1)}).run()
    }},
    outdent:{label:'Less indent',icon:'outdent',run:()=>{
      if (!chain().liftListItem('listItem').run()) chain().updateAttributes('paragraph',{indent:Math.max(0,(editor.getAttributes('paragraph').indent||0)-1)}).run()
    }},
    font:{label:'Font',run:name=>(name===app.style.font ? chain().unsetFontFamily() : chain().setFontFamily(name)).run()},
    size:{label:'Text size',run:size=>(size===app.style.size ? chain().unsetFontSize() : chain().setFontSize(size+'pt')).run()},
    color:{label:'Text color',run:color=>(color ? chain().setColor(color) : chain().unsetColor()).run()},
    paragraph:{label:'Words',icon:'paragraph',run:()=>chain().setParagraph().run(),on:()=>editor.isActive('paragraph')},
    title:{label:'Title',icon:'heading',run:()=>chain().setHeading({level:1}).run(),on:()=>editor.isActive('heading',{level:1})},
    heading:{label:'Heading',icon:'heading',run:()=>chain().setHeading({level:2}).run(),on:()=>editor.isActive('heading',{level:2})},
    subheading:{label:'Small heading',icon:'heading',run:()=>chain().setHeading({level:3}).run(),on:()=>editor.isActive('heading',{level:3})},
    spacing:{label:'Paragraph spacing',run:attrs=>chain().updateAttributes(editor.isActive('heading')?'heading':'paragraph',attrs).run()},

    equation:{label:'Equation',icon:'sigma',run:()=>app.equations.add(),on:()=>app.equations.open},
    equationBlock:{label:'Equation on its own line',icon:'sigma',run:()=>{line();app.equations.add({block:true})}},
    latex:{label:'Equation from LaTeX',icon:'edit',run:()=>app.equations.add({asSource:true})},

    question:{label:'Question',icon:'plus',run:()=>{
      done()
      if (spot===null) return app.addQuestion()
      put(freshQuestion())
      app.focus()
    }},
    pasteQuestions:{label:'Paste questions…',icon:'paste',run:()=>{done();app.dialogs.importer()}},
    importFile:{label:'Import Word or PDF…',icon:'file-text',run:()=>{done();app.dialogs.importFile()}},
    next:{label:'Question or part after this one',icon:'plus',run:()=>{done();addNext(editor);app.focus()}},
    /** After a part comes the next one. */
    part:{label:'Add part',icon:'add-part',can:id=>Boolean(find(editor.state.doc,idOf(id))),run:id=>{
      done()
      const place=find(editor.state.doc,idOf(id)),added=place?.level>1 ? addQuestion(editor,{after:idOf(id)}) : addPart(editor,idOf(id))
      app.focus()
      return added
    }},
    partInside:{label:'Add a part inside this one',icon:'add-part',can:id=>find(editor.state.doc,idOf(id))?.level<deepest,run:id=>{
      done()
      addPart(editor,idOf(id))
      app.focus()
    }},
    section:{label:'Section',icon:'heading',run:()=>{
      done()
      const {state}=editor,at=state.selection.$from,pos=at.depth ? at.before(1) : state.selection.from,main=at.depth && at.node(1).type.name==='question'
      put({type:'section',attrs:{id:newId()}},spot===null ? {at:main || !at.depth ? pos : at.after(1)} : {})
      app.focus()
    }},
    /** For the section with the cursor. */
    restart:{label:'Begin the numbers again at 1',run:value=>{
      const {$from}=editor.state.selection
      if ($from.depth && $from.node(1).type.name==='section') editor.view.dispatch(editor.state.tr.setNodeAttribute($from.before(1),'restart',value))
    }},
    words:{label:'Instructions',icon:'text',run:()=>{
      done()
      const {$from}=editor.state.selection
      put(spot===null ? {type:'paragraph'} : {type:'paragraph',attrs:{keepWithNext:true}},spot===null ? {at:$from.depth ? $from.after(1) : editor.state.selection.to} : {})
      app.focus()
    }},
    paragraphAt:{label:'Words',icon:'text',run:()=>{put({type:'paragraph'});app.focus()}},
    space:{label:'Answer space',icon:'lines',run:(kind='lines',id='',height=kind==='grid'||kind==='axes'?240:96)=>{
      done()
      if (id) addSpace(editor,id,{kind,height})
      else put({type:'answerSpace',attrs:{kind,height}})
      app.focus()
    }},
    table:{label:'Table',icon:'table',run:(rows=3,cols=3)=>{
      done()
      const cells=type=>Array.from({length:cols},()=>({type,content:[{type:'paragraph'}]}))
      put({type:'table',content:Array.from({length:rows},(_,row)=>({type:'tableRow',content:cells(row?'tableCell':'tableHeader')}))})
      app.focus()
    },on:()=>editor.isActive('table')},
    picture:{label:'Picture',icon:'image',run:()=>{done();const at=spot;pickFile('image/*',file=>app.addPicture(file,null,at))}},
    replacePicture:{label:'Choose another picture',icon:'image',run:()=>pickFile('image/*',file=>app.replacePicture(file))},
    diagram:{label:'Diagram',icon:'shapes',run:(kind='Coordinate plane',attrs={})=>{
      done()
      const small=!graphs.includes(kind)
      put({type:'diagram',attrs:{...graphicDefaults,kind,...(small?{width:220,height:150}:kind==='Number line'?{width:420,height:80}:{}),...attrs}})
      app.focus()
      app.emit('inspect')
    }},
    choices:{label:'Multiple-choice answers',icon:'choices',run:(columns=1,kind='letters')=>{
      done()
      const options=kind==='trueFalse' ? ['True','False'] : ['','','','']
      put({type:'orderedList',attrs:{type:'A',columns},content:options.map(text=>({type:'listItem',content:[{type:'paragraph',...(text ? {content:[{type:'text',text}]} : {})}]}))})
      app.focus()
    }},
    columns:{label:'Columns of this list',run:columns=>chain().updateAttributes(editor.isActive('orderedList')?'orderedList':'bulletList',{columns}).run()},
    blank:{label:'Blank to fill in',icon:'minus',run:()=>{done();chain().insertContent({type:'answerBlank'}).run()}},
    total:{label:'Total marks',icon:'sigma',run:()=>{done();chain().insertContent({type:'totalMarks'}).run()}},
    titleRow:{label:'Name and date line',icon:'edit',run:()=>{
      done()
      insertBlock(editor,{type:'row',content:[{type:'paragraph',content:[{type:'text',text:'Name: ________________________'}]},
        {type:'paragraph',attrs:{textAlign:'right'},content:[{type:'text',text:'Date: __________________'}]}]},{at:0})
    }},
    pageBreak:{label:'Page break',icon:'page-break',run:()=>{done();if (spot===null) app.pageBreak();else put({type:'pageBreak'},{select:false});app.focus()}},

    repeatLayout:{label:'Add another like this',icon:'plus',run:id=>{
      done()
      const added=repeatLayout(editor,idOf(id))
      if (added) app.reveal(added)
      app.focus()
    }},
    duplicate:{label:'Duplicate',icon:'duplicate',run:id=>{
      done()
      const node=selectedNode(editor.state)
      if (!id && node && node.type.name!=='question') insertBlock(editor,node.toJSON(),{at:editor.state.selection.to})
      else app.reveal(duplicate(editor,idOf(id)))
      app.focus()
    }},
    up:{label:'Move up',icon:'up',can:id=>canStep(editor.state,idOf(id),-1),run:id=>{done();const wanted=idOf(id);step(editor,wanted,-1);app.reveal(wanted)}},
    down:{label:'Move down',icon:'down',can:id=>canStep(editor.state,idOf(id),1),run:id=>{done();const wanted=idOf(id);step(editor,wanted,1);app.reveal(wanted)}},
    remove:{label:'Delete',icon:'trash',run:id=>{
      done()
      const node=selectedNode(editor.state)
      if (!id && node && node.type.name!=='question') {
        if (node.type.name==='image' || node.type.name==='diagram') app.notify('Deleted.',{label:'Undo',run:app.undo})
        chain().deleteSelection().run()
        return
      }
      const wanted=idOf(id),facts=app.facts.questions.get(wanted)
      remove(editor,wanted)
      if (facts) app.notify(`${facts.level===1?'Question':'Part'} ${facts.label.replace(/[.)]$/,'')} was deleted.`,{label:'Undo',run:app.undo})
      app.focus()
    }},
    marks:{label:'Marks',run:(id,marks)=>setAttrs(editor,idOf(id),{marks})},
    /** The usual layout of a question with parts, all at once. */
    twoColumns:{label:'Two columns with answer space',icon:'columns',run:id=>{
      done()
      const first=twoColumns(editor,idOf(id))
      if (first) app.reveal(first)
      app.focus()
    }},
    partColumns:{label:'Parts beside each other',run:(id,columns)=>setParts(editor,idOf(id),{columns})},
    attrs:{label:'Question settings',run:(id,attrs)=>setAttrs(editor,idOf(id),attrs)},
    parts:{label:'Layout of the parts',run:(id,attrs)=>setParts(editor,idOf(id),attrs)},
    selected:{label:'Change what is selected',run:attrs=>setSelected(editor,attrs)},
    move:{label:'Move',run:(id,to)=>{done();return move(editor,id,to)}},
    write:{label:'Write in this question',run:id=>{done();writeIn(editor,id)}},
  }
  app.replacePicture=async file=>{
    const before=editor.state.selection
    if (!(before instanceof NodeSelection)) return
    try {setSelected(editor,{src:await pictureSource(file)})} catch (error) {app.fail(error.message)}
  }
  const more={
    /** The size of the text at the cursor, in points. */
    get sizeNow() {return parseFloat(textStyle().fontSize)||(editor.isActive('heading',{level:1}) ? Math.round(app.style.size*1.7) : app.style.size)},
    get fontNow() {return (textStyle().fontFamily||app.style.font).replace(/['"]/g,'')},
    /** A command as a line of a menu. */
    item:(name,...args)=>({label:commands[name].label,icon:commands[name].icon,disabled:commands[name].can ? !commands[name].can(...args) : false,run:()=>commands[name].run(...args)}),
    /** Runs a command for a place between two blocks. @param {number|null} at @param {()=>void} run */
    at(at,run) {spot=at;try {run()} finally {spot=null}},
    hasParts:id=>{const place=find(editor.state.doc,idOf(id));return Boolean(place) && hasParts(place.node)},
  }
  // Copied with their getters, so that the font and the size are always those of this moment.
  return /** @type {typeof commands & typeof more} */(Object.defineProperties(commands,/** @type {any} */(Object.getOwnPropertyDescriptors(more))))
}
