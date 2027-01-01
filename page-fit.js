// How far a size can go on the page before its question has to leave it.

/** The first and last page with this question on it. @returns {[number,number]} */
export function pagesOf({pages},id) {
  const found=pages.filter(page=>page.questions.includes(id)).map(({page})=>page)
  return [found[0]??1,found.at(-1)??1]
}
export function describeMove([first,last],[toFirst,toLast]) {
  if (toFirst!==first) return `moves to page ${toFirst}`
  return toLast>last ? `continues on page ${toLast}` : `moves to page ${toLast}`
}
/**
 * Draws sizes one after another while a pointer is held down. A size that would send the question to another page is
 * not drawn, because the page would jump away from the pointer. The nearest size that leaves it in place is drawn instead.
 * @param {{id:string,whole?:string,original:number,grain?:number,draw:(size:number)=>void,getSnapshot:()=>any}} options
 *   `whole` is the question that a part belongs to. Its first lines have to stay where they are too.
 *   `grain` is the step a limit is rounded to, such as one line.
 */
export function createFit({id,whole=id,original,grain=1,draw,getSnapshot}) {
  const read=()=>[id,whole].map(one=>pagesOf(getSnapshot(),one))
  const home=read()
  let low=original,high=original,lowest=false,highest=false,drawn=original,away=''
  const show=size=>{
    if (size===drawn) return
    drawn=size
    draw(size)
  }
  const stays=size=>{show(size);return String(read())===String(home)}
  // Halves the distance between a size that stays and one that does not, both counted in whole steps.
  const last=(good,bad)=>{
    while (Math.abs(bad-good)>1) {
      const middle=Math.round((good+bad)/2)
      if (stays(middle*grain)) good=middle
      else bad=middle
    }
    return good*grain
  }
  return {
    /** @returns {{drawn:number,away:string}} What is on the page now, and where the size asked for would go instead. */
    draw(size) {
      if (size>high && highest) show(high)
      else if (size<low && lowest) show(low)
      else if (stays(size)) {low=Math.min(low,size);high=Math.max(high,size)}
      else {
        const now=read(),moved=now.findIndex((pages,index)=>String(pages)!==String(home[index]))
        away=describeMove(home[moved],now[moved])
        if (size>high) {high=Math.max(high,last(Math.floor(high/grain),Math.ceil(size/grain)));highest=true;show(high)}
        else {low=Math.min(low,last(Math.ceil(low/grain),Math.floor(size/grain)));lowest=true;show(low)}
      }
      return {drawn,away:drawn===size?'':away}
    },
  }
}
