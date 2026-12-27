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
      if (next.content===history.current.content) return
      const now=Date.now()
      if (!group || group!==history.group || (!group.startsWith('setup:') && now-history.time>800)) {
        history.undo.push(history.current)
        let bytes=0
        let first=history.undo.length-1
        for (;first>0;first--) {
          bytes+=history.undo[first].content.length*2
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
      if (read(document).content!==history.current.content) return
      const cursor=history.current.selection===selection ? history.current.cursor : null
      history.current={...history.current,selection,cursor}
      history.group=null
    },
    // Remember where the cursor sits before the next edit, so undo can return there.
    cursor(document,selection,cursor) {
      const history=state(document)
      if (history.current.selection===selection) history.current={...history.current,cursor}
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
