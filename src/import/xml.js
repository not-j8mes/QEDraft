// A small reader for the XML inside Word documents. Names keep their short prefix, which Word always writes the same way.
/** @typedef {{name:string,attrs:Record<string,string>,children:Node[],text:string}} Node */
const named={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"}
const plain=text=>text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi,(all,hex,number,name)=>{
  const code=hex ? parseInt(hex,16) : Number(number)
  return name ? named[name]??all : code<=0x10ffff ? String.fromCodePoint(code) : ''
})
/** @param {string} source @returns {Node} */
export function parseXML(source) {
  const root={name:'',attrs:{},children:[],text:''},open=[root]
  for (const match of source.matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!(?!-|\[)[^>]*>|<\/[^>]+>|<([^\s/>]+)((?:\s+[^\s=>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    const [whole,data,name,attributes,closed,text]=match,parent=open.at(-1)
    if (name) {
      const attrs={}
      for (const [,key,double,single] of attributes.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[key]=plain(double??single)
      const node={name,attrs,children:[],text:''}
      parent.children.push(node)
      if (!closed) open.push(node)
    } else if (data!==undefined || text!==undefined) parent.text+=data??plain(text)
    else if (whole.startsWith('</') && open.length>1) open.pop()
  }
  return root
}
/** The first child with this name, going down a path such as `w:pPr/w:jc`. @param {Node|undefined} node @param {string} path */
export const child=(node,path)=>path.split('/').reduce((at,name)=>at?.children.find(item=>item.name===name),node)
/** The `val` of a child, which is how Word writes most settings. */
export const valueOf=(node,path,fallback='')=>{
  const found=child(node,path)
  return found ? found.attrs['w:val']??found.attrs['m:val']??'' : fallback
}
/** Everything below with one of these names. @param {Node|undefined} node @param {...string} names @returns {Node[]} */
export function within(node,...names) {
  const found=[]
  const visit=at=>{for (const item of at.children) {if (names.includes(item.name)) found.push(item);visit(item)}}
  if (node) visit(node)
  return found
}
