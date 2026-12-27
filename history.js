// A picture can be hundreds of thousands of characters. Steps point to it instead of each keeping
// a copy, so the text of a step holds only its place in the list.
export function packTest(value) {
  const pictures=[]
  const content=JSON.stringify(value,(key,item)=>key==='src' && typeof item!=='object' ? pictures.push(item)-1 : item)
  return {content,pictures}
}
export function unpackTest({content,pictures}) {
  return JSON.parse(content,(key,item)=>key==='src' && typeof item==='number' ? pictures[item] : item)
}
const same=(left,right)=>left.content===right.content && left.pictures.length===right.pictures.length &&
  left.pictures.every((picture,index)=>picture===right.pictures[index])

export function createHistory(read, restore) {
  const documents=new WeakMap()
  const state=document=>{
    if (!documents.has(document))
      documents.set(document,{current:read(document),undo:[],redo:[],group:null,time:0})
    return documents.get(document)
  }
  return {
    open(document) {state(document)},
    reset(document) {documents.delete(document)},
    record(document,group=null) {
      const history=state(document)
      const next=read(document)
      if (same(next,history.current)) return
      const now=Date.now()
      // Marks typed and then put back with Escape leave nothing to undo.
      if (group?.startsWith('marks:') && group===history.group && history.undo.length && same(next,history.undo.at(-1))) {
        history.current=history.undo.pop()
        history.redo.length=0
        history.group=null
        return
      }
      if (!group || group!==history.group || (!/^(setup|marks):/.test(group) && now-history.time>800)) {
        history.undo.push(history.current)
        // Pictures still in the test, and ones an earlier step already counted, take no extra room.
        const counted=new Set(next.pictures)
        let bytes=0
        let first=history.undo.length-1
        for (;first>0;first--) {
          const {content,pictures}=history.undo[first]
          bytes+=content.length*2
          for (const picture of pictures) if (!counted.has(picture)) {
            counted.add(picture)
            bytes+=String(picture).length
          }
          if (bytes>12_000_000 || history.undo.length-first>=50) break
        }
        if (first>0) history.undo.splice(0,first)
      }
      history.current=next
      history.redo.length=0
      history.group=group
      history.time=now
    },
    selection(document,selection) {
      const history=state(document)
      if (!same(read(document),history.current)) return
      const next={...history.current,selection}
      if (history.current.selection!==selection) {
        next.cursor=null
        delete next.channel
      }
      history.current=next
      history.group=null
    },
    // Remember where the cursor sits before the next edit, so undo can return there. A channel says which
    // text of the question it is in, when that is not the prompt.
    cursor(document,selection,cursor,channel) {
      const history=state(document)
      if (history.current.selection!==selection) return
      const next={...history.current,cursor}
      if (channel) next.channel=channel
      else delete next.channel
      history.current=next
    },
    can(document,direction) {return Boolean(state(document)[direction].length)},
    step(document,direction) {
      const history=state(document)
      const next=history[direction].pop()
      if (!next) return false
      history[direction==='undo'?'redo':'undo'].push(history.current)
      history.current=next
      history.group=null
      restore(next)
      return true
    },
  }
}
