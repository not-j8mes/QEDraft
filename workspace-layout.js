// Widths of the sidebar, editor and printed page. Pure, so the same numbers reach CSS, dragging,
// arrow keys and screen readers.
export const compactWidth=950
export const separatorWidth=6
const editorMinimum=420
const previewMinimum=340
const outlineRange=[160,380]
const defaultOutline=268
const defaultShare=40
const largestShare=65
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
const pick=(value,fallback)=>Number.isFinite(value)?value:fallback

/**
 * @param {{width:number,outlineOpen:boolean,previewOpen:boolean,outlineWidth?:number,previewShare?:number}} request
 * `outlineWidth` is in pixels and `previewShare` a percentage of the workspace, as saved in preferences.
 */
export function paneBounds({width,outlineOpen,previewOpen,outlineWidth,previewShare}) {
  if (width<=compactWidth) return {compact:true,outline:width,editor:width,preview:width,
    outlineRange:[width,width],previewRange:[width,width]}
  const separators=separatorWidth*(Number(outlineOpen)+Number(previewOpen))
  const spare=width-separators-editorMinimum
  const outlineMax=Math.max(outlineRange[0],Math.min(outlineRange[1],spare-(previewOpen?previewMinimum:0)))
  const outline=outlineOpen?clamp(pick(outlineWidth,defaultOutline),outlineRange[0],outlineMax):0
  const previewMax=Math.max(previewMinimum,Math.min(width*largestShare/100,spare-outline))
  const preview=previewOpen?clamp(width*pick(previewShare,defaultShare)/100,previewMinimum,previewMax):0
  return {compact:false,outline,preview,editor:width-separators-outline-preview,
    outlineRange:[outlineRange[0],outlineMax],previewRange:[previewMinimum,previewMax]}
}
