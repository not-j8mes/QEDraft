import fontUrl from '../../node_modules/mathlive/fonts/KaTeX_Main-Regular.woff2?url'

export let mathRuntime
let loading

export function loadMath() {
  return loading ??= Promise.all([import('mathlive'),import('mathlive/static.css')]).then(([runtime])=>{
    runtime.MathfieldElement.fontsDirectory=new URL('.',new URL(fontUrl,location.href)).href
    runtime.MathfieldElement.soundsDirectory=null
    mathRuntime=runtime
    return runtime
  }).catch(error=>{
    loading=undefined
    throw error
  })
}

const pending=new WeakMap()

export function renderMath(node,latex,options,fallback='∑') {
  const render=runtime=>{
    try { node.innerHTML=runtime.convertLatexToMarkup(latex,options) }
    catch { node.textContent=fallback }
  }
  if (mathRuntime) {pending.delete(node);render(mathRuntime);return}
  node.textContent=fallback
  const token={}
  pending.set(node,token)
  loadMath().then(()=>{
    if (pending.get(node)===token) {
      pending.delete(node)
      render(mathRuntime)
      node.dispatchEvent(new Event('asset-ready',{bubbles:true}))
    }
  }).catch(()=>{})
}
