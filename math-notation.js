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
