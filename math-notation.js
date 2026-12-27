// A MathLive prompt can contain completed math. Keep its body while removing the
// editing-only prompt, including prompts saved by earlier versions of the editor.
export function stripMathPlaceholders(latex) {
  if (typeof latex!=='string') return ''
  const prompt=/\\placeholder(?:\[(?:\\.|[^\\\]])*\])*\s*\{/g
  let result='',start=0
  for (let match; (match=prompt.exec(latex));) {
    let depth=1,end=prompt.lastIndex
    while (end<latex.length && depth) {
      const character=latex[end++]
      if (character==='\\') end++
      else if (character==='{') depth++
      else if (character==='}') depth--
    }
    if (depth) break
    const body=stripMathPlaceholders(latex.slice(prompt.lastIndex,end-1))
    result+=latex.slice(start,match.index)
    if (body) result+='{'+body+'}'
    else if (/\\[a-z]+$/i.test(result) && /[a-z]/i.test(latex[end]||'')) result+=' '
    prompt.lastIndex=end
    start=end
  }
  return result+latex.slice(start)
}

export const equationLimit=10000
const skipSpace=(latex,at)=>{
  while (/\s/.test(latex[at]||'')) at++
  return at
}
// The end of the group opening at `at`, just past its closing brace, or -1 when it never closes.
function groupEnd(latex,at,open='{',close='}') {
  for (let depth=0;at<latex.length;at++) {
    if (latex[at]==='\\') at++
    else if (latex[at]===close && depth===1) return at+1
    else if (latex[at]==='{' || latex[at]===open) depth++
    else if (latex[at]==='}') depth--
  }
  return -1
}
const isEmptyGroup=body=>!body.replace(/[{}\s]/g,'')
// Whether something was written where a command needs it: a filled group, a command or one character.
function readArgument(latex,at) {
  at=skipSpace(latex,at)
  const character=latex[at]
  if (character==='{') {
    const end=groupEnd(latex,at)
    return {end,filled:!isEmptyGroup(latex.slice(at+1,end-1))}
  }
  if (character==='\\') {
    const command=latex.slice(at).match(/^\\(?:[a-z]+|[^])?/i)[0]
    return {end:at+command.length,filled:!/^\\(?:right|end|\\)?$/.test(command)}
  }
  return {end:at+1,filled:Boolean(character) && !'}&^_'.includes(character)}
}
// Checks that every box is filled, not that the mathematics makes sense.
// Returns why the equation is not finished: 'empty', 'incomplete', 'unbalanced' or 'long'.
export function equationIssue(raw) {
  if (typeof raw!=='string' || isEmptyGroup(raw)) return 'empty'
  if (/\\placeholder(?:\[(?:\\.|[^\\\]])*\])*\s*\{\s*\}/.test(raw)) return 'incomplete'
  const latex=stripMathPlaceholders(raw)
  if (latex.length>equationLimit) return 'long'
  let depth=0,issue=null
  for (let at=0;at<latex.length;at++) {
    const character=latex[at]
    if (character==='{') depth++
    else if (character==='}' && --depth<0) return 'unbalanced'
    else if (character==='^' || character==='_') {
      if (!readArgument(latex,at+1).filled) issue='incomplete'
    } else if (character==='\\') {
      const name=latex.slice(at+1).match(/^[a-z]+/i)?.[0]
      const after=at+(name?name.length:1)
      if (/^(text[a-z]*|mbox)$/.test(name) && latex[skipSpace(latex,after+1)]==='{') {
        const end=groupEnd(latex,skipSpace(latex,after+1))
        if (end<0) return 'unbalanced'
        at=end-1
        continue
      }
      if (/^[dt]?frac$/.test(name)) {
        const top=readArgument(latex,after+1)
        if (top.end<0) return 'unbalanced'
        if (!top.filled || !readArgument(latex,top.end).filled) issue='incomplete'
      } else if (name==='sqrt') {
        const start=skipSpace(latex,after+1)
        const root=latex[start]==='[' ? groupEnd(latex,start,'[',']') : start
        if (root<0) return 'unbalanced'
        if (!readArgument(latex,root).filled) issue='incomplete'
      } else if (name==='placeholder') issue='incomplete'
      at=after
    }
  }
  return depth ? 'unbalanced' : issue
}
