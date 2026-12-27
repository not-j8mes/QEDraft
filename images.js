// Pictures live in the test itself, so a phone photo is made smaller before it is added.
// The limit leaves room for about ten in one browser and keeps a full-width picture sharp on paper.
export const pictureLimit=300_000
// Longest side in pixels and quality, best first. Detail matters more than smoothness on paper,
// so quality drops before size does.
const steps=[[2000,.82],[2000,.7],[2000,.6],[1600,.75],[1600,.6],[1280,.6],[1024,.5]]
const formats=['image/png','image/jpeg','image/gif','image/webp','image/avif','image/bmp']

// Stands in for a picture on another website until the teacher chooses to show it.
export const hiddenPicture='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120" viewBox="0 0 320 120">
<rect x="1" y="1" width="318" height="118" fill="#f4f6f9" stroke="#6b7280" stroke-dasharray="6 4"/>
<text x="160" y="65" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#374151">Picture hidden</text></svg>`)

function dataUrl(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(new Error('The selected picture could not be read.'))
    reader.readAsDataURL(blob)
  })
}
async function decode(blob) {
  const url=URL.createObjectURL(blob)
  try {
    const image=new Image()
    image.src=url
    await image.decode()
    return image
  } catch {throw new Error('This picture could not be opened. Choose another one.')}
  finally {URL.revokeObjectURL(url)}
}
// Pictures in pasted text come with it, whatever their size.
export async function shrinkSource(source) {
  if (!/^data:/i.test(source) || source.length*3/4<=pictureLimit) return source
  return pictureSource(await (await fetch(source)).blob())
}
// Returns the picture as text to keep in the test. A picture that is already small is kept as it is.
export async function pictureSource(blob) {
  if (!formats.includes(blob.type)) throw new Error('Choose a PNG, JPEG, GIF, WebP, AVIF, or BMP picture.')
  const image=await decode(blob)
  if (blob.size<=pictureLimit) return dataUrl(blob)
  const canvas=document.createElement('canvas')
  const encode=(type,quality)=>new Promise(resolve=>canvas.toBlob(resolve,type,quality))
  const draw=side=>{
    const scale=Math.min(1,side/Math.max(image.naturalWidth,image.naturalHeight))
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
    const context=canvas.getContext('2d')
    context.imageSmoothingQuality='high'
    context.drawImage(image,0,0,canvas.width,canvas.height)
    return context
  }
  // Screenshots and line drawings stay exact when that is small enough.
  if (blob.type!=='image/jpeg') {
    draw(steps[0][0])
    const exact=await encode('image/png')
    if (exact?.size<=pictureLimit) return dataUrl(exact)
  }
  let smallest=blob
  for (const [side,quality] of steps) {
    const context=draw(side)
    let smaller=await encode('image/webp',quality)
    if (smaller?.type!=='image/webp') {
      // Safari cannot make WebP. JPEG has no transparency, so show the white of the paper through it.
      context.globalCompositeOperation='destination-over'
      context.fillStyle='#ffffff'
      context.fillRect(0,0,canvas.width,canvas.height)
      smaller=await encode('image/jpeg',quality)
    }
    if (smaller && smaller.size<smallest.size) smallest=smaller
    if (smallest.size<=pictureLimit) break
  }
  return dataUrl(smallest)
}
