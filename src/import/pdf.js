// A PDF as rows of words. Everything is read in this window, and nothing of the file is sent anywhere.
import {readPage,withoutBands} from './page.js'

const times=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]]
const put=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]
const around=points=>{
  const xs=points.map(point=>point[0]),ys=points.map(point=>point[1]),x=Math.min(...xs),y=Math.min(...ys)
  return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y}
}
const pale=color=>/^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/i.test(color)

/** Everything drawn on a page that is not a letter. @param {any} list @param {any} OPS @param {number[]} start */
export function drawings({fnArray,argsArray},OPS,start) {
  const lines=[],pictures=[],kept=[]
  let now=start,fill='#000000',stroke='#000000'
  const strokes=new Set([OPS.stroke,OPS.closeStroke,OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke]),fills=new Set([OPS.fill,OPS.eoFill])
  fnArray.forEach((name,index)=>{
    const args=argsArray[index]
    if (name===OPS.save || name===OPS.paintFormXObjectBegin) {
      kept.push([now,fill,stroke])
      if (name===OPS.paintFormXObjectBegin && args?.[0]) now=times(now,args[0])
    } else if (name===OPS.restore || name===OPS.paintFormXObjectEnd) [now,fill,stroke]=kept.pop()||[start,fill,stroke]
    else if (name===OPS.transform) now=times(now,args)
    else if (name===OPS.setFillRGBColor) fill=args[0]
    else if (name===OPS.setStrokeRGBColor) stroke=args[0]
    else if ([OPS.paintImageXObject,OPS.paintInlineImageXObject,OPS.paintImageMaskXObject].includes(name)) pictures.push(around([[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>put(now,x,y))))
    else if (name===OPS.constructPath) {
      const [how,[data]]=args
      if (!data || !(strokes.has(how) && !pale(stroke) || fills.has(how) && !pale(fill))) return
      // Every line of a path by itself, so that a grid in one path is still seen as lines.
      let from=null,first=null,parts=[],slant=false
      const end=()=>{
        if (parts.length) {
          const box=around(parts.flat()),thin=box.w<=2.5 || box.h<=2.5
          if (strokes.has(how) && !thin && !slant) for (const part of parts) lines.push(around(part))
          else {
            const [from,to]=parts.at(-1),root=slant && !thin && parts.length>2 && parts.length<8 && box.h<70 && Math.abs(from[1]-to[1])<.6 && Math.abs(to[1]-box.y)<1.5 && to[0]-from[0]>3 ? from[0] : undefined
            lines.push({...box,...(slant && !thin?{slant}:{}),...(root===undefined?{}:{root})})
          }
        }
        parts=[]
        slant=false
      }
      const line=to=>{
        if (from) {
          parts.push([from,to])
          if (Math.abs(from[0]-to[0])>1 && Math.abs(from[1]-to[1])>1) slant=true
        }
        from=to
      }
      for (let at=0;at<data.length;) {
        const kind=data[at++]
        if (kind===0) {end();first=from=put(now,data[at],data[at+1]);at+=2}
        else if (kind===1) {line(put(now,data[at],data[at+1]));at+=2}
        else if (kind===2 || kind===3) {const more=kind===2?4:2;line(put(now,data[at+more],data[at+more+1]));slant=true;at+=more+2}
        else if (kind===4) {if (first) line(first)}
        else break
      }
      end()
    }
  })
  return {lines,pictures}
}

/** Loaded with the first PDF, because most visits never need it. */
async function library() {
  const [pdf,worker]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdf.GlobalWorkerOptions.workerSrc=worker.default
  return pdf
}
/** @param {Uint8Array} bytes @param {(page:number,count:number)=>void} [progress]
 * @returns {Promise<import('./arrange.js').Reading & {draw:(page:number,scale:number)=>Promise<HTMLCanvasElement>,count:number,close:()=>void}>} */
export async function readPdf(bytes,progress=()=>{},pdf=null) {
  const {getDocument,OPS}=pdf||await library()
  let file
  try {file=await getDocument({data:bytes,verbosity:0,isEvalSupported:false}).promise}
  catch (error) {throw new Error(error?.name==='PasswordException' ? 'This PDF has a password. Save a copy without one and choose that.' : 'This PDF is damaged and cannot be read.',{cause:error})}
  const count=Math.min(file.numPages,60),pages=[],sizes=new Map(),fonts=new Map()
  let letters=0,scanned=0
  for (let number=1;number<=count;number++) {
    progress(number,count)
    const page=await file.getPage(number),view=page.getViewport({scale:1}),{width,height}=view
    const [{items,styles},list]=await Promise.all([page.getTextContent(),page.getOperatorList()])
    const words=items.filter(item=>'str' in item).map(item=>{
      const at=times(view.transform,item.transform),size=Math.hypot(at[2],at[3])
      if (item.str.trim()) {
        letters+=item.str.trim().length
        sizes.set(Math.round(size),(sizes.get(Math.round(size))||0)+item.str.length)
        fonts.set(styles[item.fontName]?.fontFamily,(fonts.get(styles[item.fontName]?.fontFamily)||0)+item.str.length)
      }
      return {text:item.str.replace(/\$/g,'\\$'),x:at[4],y:at[5],w:item.width,size}
    })
    const {lines,pictures}=drawings(list,OPS,view.transform)
    if (pictures.some(box=>box.w*box.h>width*height*.6)) scanned++
    pages.push({...readPage({items:words,lines,pictures:pictures.filter(box=>box.w*box.h<width*height*.9),width,height}),width,height})
  }
  if (letters<20*count) {
    file.loadingTask.destroy()
    throw new Error(scanned ? 'This PDF is a scan: its pages are pictures, with no words that can be read. Choose the Word document it was made from, if there is one.' : 'No words were found in this PDF.')
  }
  const {pages:clean,bands}=withoutBands(pages),{width,height}=pages[0],rows=[]
  const all=clean.flatMap(page=>page.rows),left=Math.min(...all.flatMap(row=>row.segs.map(seg=>seg.x))),right=Math.max(...all.flatMap(row=>row.segs.map(seg=>seg.x+seg.w)))
  // The pages one under another, without their edges, so that room at the foot of a page is seen as room.
  let y=0
  clean.forEach((page,index)=>{
    const top=index && bands.top.length ? Math.max(...bands.top.map(({row})=>row.bottom))+12 : Math.min(54,page.rows[0]?.top??54),low=page.height-54
    for (const row of page.rows) {
      for (const seg of row.segs) if (seg.block?.type==='crop') Object.assign(seg.block,{page:index+1,attrs:{width:Math.round(Math.max(24,seg.w*4/3))}})
      rows.push({...row,page:index+1,top:y+Math.max(0,row.top-top),bottom:y+Math.max(1,row.bottom-top)})
    }
    y+=Math.max(low,page.rows.at(-1)?.bottom??0)-top
  })
  const band=where=>{
    const cells=[[],[],[]]
    for (const {row} of bands[where].slice(0,1)) for (const seg of row.segs) if (!seg.block) {
      const middle=seg.x+seg.w/2,cell=cells[middle<width*.38 ? 0 : middle>width*.62 ? 2 : 1],field=/^(.*?)(\d+)$/.exec(seg.text)
      if (where==='bottom' && field && /^(?:page\s*)?$/i.test(field[1].trim())) cell.push(...(field[1] ? [field[1]] : []),{field:'page'})
      else cell.push(seg.text.replace(/\\\$/g,'$'))
    }
    return cells
  }
  // The largest words of the first page name the test, and large words later on are headings.
  const plain=row=>row.segs.some(seg=>/^(?:name|date|student|class|teacher)\b.*[:_]|^\/?\s*\d+\s*(?:marks?|points|pts)?$|_{5,}/i.test(seg.text)) || /^[\s/_]*\d*\s*(?:marks?)?$/i.test(row.segs[0].text)
  const body=[...sizes].sort((a,b)=>b[1]-a[1])[0]?.[0]||12,first=rows.filter(row=>row.page===1 && row.size>=body*1.4 && !plain(row) && !row.segs[0].block).sort((a,b)=>b.size-a.size)[0]
  for (const row of rows) if (row===first) row.title=true;else if (row.size>=body*1.15 && !plain(row) && row.segs.length===1 && !row.segs[0].block && row.segs[0].text.length<70 && rows.indexOf(row)>rows.indexOf(first)) row.heading=true
  const commonest=map=>[...map].sort((a,b)=>b[1]-a[1])[0]?.[0],edge=value=>Math.round(Math.max(24,Math.min(120,value))*4/3)
  return {
    rows,end:y,wide:right-left,missed:[],over:bands.top.flatMap(({row})=>row.segs.map(seg=>({text:seg.text||''}))),size:commonest(sizes)||12,font:commonest(fonts)==='serif' ? 'Times New Roman' : 'Calibri',
    page:{width,height,top:72,right:edge(width-right),bottom:72,left:edge(left),header:band('top'),footer:band('bottom'),onFirst:!bands.top.length || bands.top.some(item=>item.first)},
    count:file.numPages,
    draw:async(number,scale)=>{
      const page=await file.getPage(number),viewport=page.getViewport({scale}),canvas=document.createElement('canvas')
      canvas.width=Math.round(viewport.width)
      canvas.height=Math.round(viewport.height)
      await page.render({canvas,viewport}).promise
      return canvas
    },
    close:()=>{file.loadingTask.destroy()},
  }
}
