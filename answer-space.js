// The room students get to write in: which kinds there are, how large each can print, and the sizes a drag stops at.

/** Label, saved name and starting height of each kind. */
/** @type {[string,string,number][]} */
export const answerSpaces=[
  ['None','None',96],['One line','Answer line',28],['Lined space','Lined',96],
  ['Room for working','Blank',144],['Graph paper','Graph paper',144],['Coordinate plane','Coordinate plane',144],
]
// How small and how tall each kind can print. A saved height outside this prints at the nearest one.
export const spaceLimits=work=>work==='Coordinate plane'?[65,650]:[16,768]
export const printedHeight=({work,height})=>{
  const [least,most]=spaceLimits(work)
  return Math.max(least,Math.min(most,height))
}
export const inches=pixels=>+(pixels/96).toFixed(2)
// Whole lines and whole squares look right on paper. Other kinds move in eighths of an inch.
export const spaceStep=work=>work==='Lined'?24:work==='Graph paper'?16:12
/** The height a drag asks for, at a size worth printing. Nearly closed means no space at all.
 * @param {string} work @param {number} height @param {boolean} [exact] Skips the steps, not the limits. */
export function settleHeight(work,height,exact=false) {
  const [least,most]=spaceLimits(work)
  if (height<least/2) return 0
  const step=exact?1:spaceStep(work)
  return Math.min(most,Math.max(Math.ceil(least/step)*step,Math.round(height/step)*step))
}
/** One step up or down from the keyboard. */
export function nextHeight(work,height,direction) {
  const step=spaceStep(work)
  const next=(direction>0?Math.floor(height/step)+1:Math.ceil(height/step)-1)*step
  if (next<spaceLimits(work)[0]) return direction>0?settleHeight(work,spaceLimits(work)[0]):0
  return settleHeight(work,next)
}
// The lines are 24 pixels apart and the first one is 23 down.
const lines=height=>Math.max(0,Math.ceil((height-23)/24))
export function describeHeight(work,height) {
  if (work==='None' || !height) return 'No answer space'
  const size=inches(height)+' in'
  return work==='Lined' ? `${lines(height)} ${lines(height)===1?'line':'lines'} · ${size}` : size
}
