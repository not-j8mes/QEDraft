// Word's own equations as LaTeX.
import {symbolLatex} from '../edit/symbols.js'
import {child,valueOf} from './xml.js'

const functions='arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|log|ln|lim'
const signs={...symbolLatex,'∈':'\\in','∉':'\\notin','⊂':'\\subset','∪':'\\cup','∩':'\\cap','∅':'\\emptyset','→':'\\to','⇒':'\\Rightarrow','⟹':'\\Rightarrow','↔':'\\leftrightarrow','∠':'\\angle','△':'\\triangle','∆':'\\Delta','⊥':'\\perp','∥':'\\parallel','√':'\\surd','∴':'\\therefore','…':'\\ldots','⋯':'\\cdots','ℝ':'\\mathbb{R}','ℤ':'\\mathbb{Z}','ℕ':'\\mathbb{N}','ℚ':'\\mathbb{Q}','∘':'^{\\circ}','˚':'^{\\circ}','–':'-','∣':'\\mid','ε':'\\epsilon','∑':'\\sum','∫':'\\int','τ':'\\tau','ψ':'\\psi','Π':'\\Pi','Φ':'\\Phi','′':"'",'’':"'"}
const big={'∑':'\\sum','∏':'\\prod','∫':'\\int','∬':'\\iint','∮':'\\oint','⋃':'\\bigcup','⋂':'\\bigcap'}
const accents={'̂':'\\hat','̃':'\\tilde','̅':'\\overline','̄':'\\bar','⃗':'\\vec','→':'\\vec','̇':'\\dot','̈':'\\ddot'}

/** Stands for a blank to write in, which is words and not maths. */
export const blank='\ue000'
/** Signs and letters of an equation as LaTeX, without any structure. */
export function mathText(source) {
  const text=source.replace(/[^⁰¹²³⁴-⁹⁺⁻ⁿ₀-₉]+/g,plain=>plain.normalize('NFKC')).replace(/[\u2061-\u2064\u200b]/g,'')
  return text.replace(/\s{3,}/g,' \\qquad ').replace(/[#&{}]|%(?!\w*})/g,sign=>'\\'+sign)
    .replace(/_{2,}/g,blank).replace(/_/g,'\\_').replace(/\b(and|or|if|for|where|when|then)\b/g,'\\text{ $1 }')
    .replace(/[⁰¹²³⁴-⁹⁺⁻ⁿ]+/g,small=>`^{${small.normalize('NFKC').replace('−','-')}}`).replace(/[₀-₉]+/g,small=>`_{${small.normalize('NFKC')}}`)
    .replace(new RegExp(`(?<!\\\\)(${functions})`,'g'),'\\$1 ')
    .replace(/[^ -~\ue000]/g,sign=>signs[sign] ? signs[sign]+(signs[sign].startsWith('\\') ? ' ' : '') : sign)
}
const tidy=latex=>latex.replace(/\s+/g,' ').replace(/ (?=[}^_)])/g,'').replace(/\\(log|ln|sin|cos|tan)(_\{[^}]*\}|\^\{[^}]*\})(?=[A-Za-z])/g,'\\$1$2 ').trim()
const fences={'{':'\\{','}':'\\}','|':'|','∣':'|','‖':'\\|','⟨':'\\langle ','⟩':'\\rangle ','⌊':'\\lfloor ','⌋':'\\rfloor ','⌈':'\\lceil ','⌉':'\\rceil ','':'.'}

/** @param {import('./xml.js').Node} node @returns {string} */
function read(node) {
  const all=(at=node)=>(at?.children||[]).map(read).join(''),part=name=>tidy(all(child(node,name)))
  const settings=child(node,node.name+'Pr')
  switch (node.name) {
    case 'm:r': {
      const words=node.children.map(item=>item.name==='m:t' || item.name==='w:t' ? item.text : '').join('')
      // Words inside an equation are marked as such, and stay upright.
      return child(node,'m:rPr/m:nor') && /[A-Za-z]{2}/.test(words) ? `\\text{${words.replace(/[{}\\$#%&_^]/g,'')}}` : mathText(words)
    }
    case 'm:f': return `\\frac{${part('m:num')}}{${part('m:den')}}`
    case 'm:sSup': return `${base(part('m:e'))}^{${part('m:sup')==='o' && /\d$/.test(part('m:e')) ? '\\circ' : part('m:sup')}}`
    case 'm:sSub': return `${base(part('m:e'))}_{${part('m:sub')}}`
    case 'm:sSubSup': return `${base(part('m:e'))}_{${part('m:sub')}}^{${part('m:sup')}}`
    case 'm:sPre': return `{}_{${part('m:sub')}}^{${part('m:sup')}}${part('m:e')}`
    case 'm:rad': {
      const root=part('m:deg')
      return `\\sqrt${root ? `[${root}]` : ''}{${part('m:e')}}`
    }
    case 'm:d': {
      const left=valueOf(settings,'m:begChr','('),right=valueOf(settings,'m:endChr',')'),inside=node.children.filter(item=>item.name==='m:e').map(item=>tidy(all(item))).join(valueOf(settings,'m:sepChr','|')||'|')
      const tall=/\\frac|\\begin|\\sum|\\int/.test(inside),open=fences[left]??left,close=fences[right]??right
      return tall || open==='.' || close==='.' ? `\\left${open} ${inside}\\right${close}` : open+inside+close
    }
    case 'm:func': return `${part('m:fName')} ${part('m:e')}`
    case 'm:nary': {
      const sign=valueOf(settings,'m:chr','∫'),low=part('m:sub'),high=part('m:sup')
      return `${big[sign]||mathText(sign)}${low ? `_{${low}}` : ''}${high ? `^{${high}}` : ''} ${part('m:e')}`
    }
    case 'm:limLow': {
      const name=part('m:e')
      return `${/^\\(lim|max|min)/.test(name) ? name : `\\underset{${part('m:lim')}}{${name}}`}${/^\\(lim|max|min)/.test(name) ? `_{${part('m:lim')}}` : ''}`
    }
    case 'm:limUpp': return `\\overset{${part('m:lim')}}{${part('m:e')}}`
    case 'm:acc': return `${accents[valueOf(settings,'m:chr','̂')]||'\\hat'}{${part('m:e')}}`
    case 'm:bar': return `${valueOf(settings,'m:pos')==='top' ? '\\overline' : '\\underline'}{${part('m:e')}}`
    case 'm:m': return `\\begin{matrix}${node.children.filter(item=>item.name==='m:mr').map(row=>row.children.map(item=>tidy(all(item))).join(' & ')).join(' \\\\ ')}\\end{matrix}`
    case 'm:eqArr': return `\\begin{matrix}${node.children.filter(item=>item.name==='m:e').map(item=>tidy(all(item)).replace(/\\&/g,'')).join(' \\\\ ')}\\end{matrix}`
    case 'm:groupChr': case 'm:box': case 'm:borderBox': case 'm:phant': return part('m:e')
    default: return /Pr$/.test(node.name) || node.name==='w:del' ? '' : all()
  }
}
const base=text=>!text ? '{}' : /^[A-Za-z0-9.+\- ]+$/.test(text) || /^(?:\\?[A-Za-z]+|[\d.]+|\((?:[^()]|\([^()]*\))*\))$/.test(text) || text.length===1 ? text : `{${text}}`
/** @param {import('./xml.js').Node} node An `m:oMath`. */
export const latexOf=node=>tidy(read(node)).replace(/^(?:\\qquad ?)+|(?: ?\\qquad)+$/g,'').trim()
