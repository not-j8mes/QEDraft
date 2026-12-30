// Widths of the sidebar, editor and printed page. Pure, so the same numbers reach CSS, dragging,
// arrow keys and screen readers.
export const compactWidth=950
// The gap between two panels, and between a panel and the edge of the window. It is --gutter in theme.css.
export const separatorWidth=10
const editorMinimum=400
const previewMinimum=330
const outlineRange=[160,380]
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
// The sidebar starts at a fifth of the window, so a large screen shows more of each question. Larger text needs more.
const defaultOutline=(width,scale)=>Math.round(clamp(Math.round(width*.2),268,336)*scale)
const defaultShare=30
const largestShare=65
const pick=(value,fallback)=>Number.isFinite(value)?value:fallback

/**
 * @param {{width:number,outlineOpen:boolean,previewOpen:boolean,outlineWidth?:number,previewShare?:number,scale?:number}} request
 * `outlineWidth` is in pixels and `previewShare` a percentage of the workspace, as saved in preferences.
 * `scale` is how much larger the text is than usual.
 */
export function paneBounds({width,outlineOpen,previewOpen,outlineWidth,previewShare,scale=1}) {
  if (width<=compactWidth) return {compact:true,outline:width,editor:width,preview:width,
    outlineRange:[width,width],previewRange:[width,width]}
  const separators=separatorWidth*(2+Number(outlineOpen)+Number(previewOpen))
  const spare=width-separators-editorMinimum
  const outlineMax=Math.max(outlineRange[0],Math.min(outlineRange[1]*scale,spare-(previewOpen?previewMinimum:0)))
  const outline=outlineOpen?clamp(pick(outlineWidth,defaultOutline(width,scale)),outlineRange[0],outlineMax):0
  const previewMax=Math.max(previewMinimum,Math.min(width*largestShare/100,spare-outline))
  const preview=previewOpen?clamp(width*pick(previewShare,defaultShare)/100,previewMinimum,previewMax):0
  return {compact:false,outline,preview,editor:width-separators-outline-preview,
    outlineRange:[outlineRange[0],outlineMax],previewRange:[previewMinimum,previewMax]}
}
