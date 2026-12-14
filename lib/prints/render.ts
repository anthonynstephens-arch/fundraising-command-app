import type {PrintSpec} from './spec'

type Ctx = CanvasRenderingContext2D
const size = 1400

function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('This browser cannot display the design preview.')
  ctx.imageSmoothingQuality = 'high'
  return ctx
}

function image(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(Error('Could not open that artwork. Try a PNG or JPG.'))
    img.src = url
  })
}

// Only visit background connected to an outside edge, preserving white logo details.
function flood(w: number, h: number, visit: (index: number) => boolean) {
  const queue = new Int32Array(w*h)
  let end = 0
  function push(i: number) {
    if (visit(i)) queue[end++] = i
  }
  for (let i=0; i<w; i++) { push(i); push(w*(h-1)+i) }
  for (let i=0; i<w*h; i+=w) { push(i); push(i+w-1) }
  for (let start=0; start<end; start++) {
    const i = queue[start]
    if (i>=w) push(i-w)
    if (i<w*(h-1)) push(i+w)
    if (i%w) push(i-1)
    if ((i+1)%w) push(i+1)
  }
}

async function trim(url: string, removeWhite: boolean) {
  const img = await image(url)
  const scale = 1600 / Math.max(img.naturalWidth, img.naturalHeight)
  const w = Math.max(1,Math.round(img.naturalWidth*scale))
  const h = Math.max(1,Math.round(img.naturalHeight*scale))
  const c = surface(w,h)
  c.drawImage(img,0,0,w,h)
  const pixels = c.getImageData(0,0,w,h)
  const p = pixels.data
  if (removeWhite) {
    const seen = new Uint8Array(w*h)
    flood(w,h,i=>{
      const k=i*4
      if (seen[i] || (p[k+3]>16 && Math.min(p[k],p[k+1],p[k+2])<237)) return false
      seen[i]=1
      p[k+3]=0
      return true
    })
  }
  let l=w,r=-1,t=h,b=-1
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    if (p[(y*w+x)*4+3]<24) continue
    l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y)
  }
  if (r<l) throw Error(removeWhite ? 'No visible artwork remains. Turn off white background removal.' : 'Choose a file with visible artwork.')
  const out = surface(r-l+1,b-t+1)
  out.putImageData(pixels,-l,-t)
  return out.canvas
}

// Keep a single decoded logo for rapid size, color and cut changes.
let last: {url: string; removeWhite: boolean; ready: Promise<HTMLCanvasElement>} | undefined
function artwork(url: string, removeWhite: boolean) {
  if (last?.url===url && last.removeWhite===removeWhite) return last.ready
  const ready = trim(url,removeWhite)
  last={url,removeWhite,ready}
  ready.catch(()=>{if (last?.ready===ready) last=undefined})
  return ready
}

export async function artworkRatio(url: string, removeWhite: boolean): Promise<number> {
  const logo = await artwork(url,removeWhite)
  return logo.width/logo.height
}

// Join separate elements (e.g. a wordmark below a crest) before offsetting.
// Grow the occupied cells until adjacent islands meet, linking each pair once.
function connect(d: Float32Array,w: number,h: number,lip: number) {
  const step=Math.max(3, Math.floor(lip*.75))
  const cols=Math.ceil(w/step), count=cols*Math.ceil(h/step)
  const owner=new Int32Array(count).fill(-1)
  const parent=new Int32Array(count)
  const points=new Int32Array(count)
  const queue=new Int32Array(count)
  let end=0
  for (let i=0;i<d.length;i++) {
    if (d[i]) continue
    const cell=Math.floor(i%w/step)+cols*Math.floor(i/w/step)
    if (owner[cell]!==-1) continue
    owner[cell]=cell
    parent[cell]=cell
    queue[end++]=cell
    points[cell]=i
  }
  function root(i: number) {
    while (i!==parent[i]) i=parent[i]=parent[parent[i]]
    return i
  }
  function meet(from: number,to: number) {
    const a=owner[from],b=owner[to]
    if (b===-1) {owner[to]=a;queue[end++]=to;return}
    const x=root(a),y=root(b)
    if (x===y) return
    parent[x]=y
    const ax=points[a]%w,ay=Math.floor(points[a]/w)
    const dx=points[b]%w-ax,dy=Math.floor(points[b]/w)-ay
    const distance=Math.max(Math.abs(dx),Math.abs(dy))
    if (distance<=lip*1.3) return
    for(let j=1;j<distance;j++) d[Math.round(ay+j*dy/distance)*w+Math.round(ax+j*dx/distance)]=0
  }
  for (let j=0;j<end;j++) {
    const cell=queue[j]
    if (cell%cols) meet(cell,cell-1)
    if ((cell+1)%cols) meet(cell,cell+1)
    if (cell>=cols) meet(cell,cell-cols)
    if (cell<count-cols) meet(cell,cell+cols)
  }
}

// Two linear passes approximate distance to the nearest printed pixel. This
// keeps the lip even around curves and acute corners without a blurry halo.
function contour(c: Ctx, lip: number) {
  const {width:w,height:h}=c.canvas
  const pixels=c.getImageData(0,0,w,h)
  const p=pixels.data
  const n=w*h
  const d=new Float32Array(n)
  for (let i=0; i<n; i++) d[i]=p[i*4+3]>=24 ? 0 : 9999
  connect(d,w,h,lip)
  const diag=Math.SQRT2, knight=Math.sqrt(5)
  for (let i=2*w; i<n; i++) {
    if (!d[i]) continue
    d[i]=Math.min(d[i],d[i-1]+1,d[i-w]+1,Math.min(d[i-w-1],d[i-w+1])+diag,
      Math.min(d[i-w-2],d[i-w+2],d[i-2*w-1]??9999,d[i-2*w+1])+knight)
  }
  for (let i=n-2*w-1; i>=0; i--) {
    if (!d[i]) continue
    d[i]=Math.min(d[i],d[i+1]+1,d[i+w]+1,Math.min(d[i+w-1],d[i+w+1])+diag,
      Math.min(d[i+w-2],d[i+w+2],d[i+2*w-1],d[i+2*w+1]??9999)+knight)
  }
  // Nested negative space remains solid vinyl, including counters in letters.
  flood(w,h,i=>{
    if (d[i]<=lip) return false
    d[i]=-d[i]
    return true
  })
  for (let i=0; i<n; i++) p[i*4+3]=d[i]<0 ? 255*(lip+1+d[i]) : 255
  c.putImageData(pixels,0,0)
}

type Stop = [number,string]
function gradient(c: Ctx, x: number,y: number,xx: number,yy: number, stops: Stop[]) {
  const g=c.createLinearGradient(x,y,xx,yy)
  for (const [at,color] of stops) g.addColorStop(at,color)
  c.fillStyle=g
  c.fillRect(0,0,c.canvas.width,c.canvas.height)
}

// A clear film needs a visible background and a light-catching edge. Use the
// actual cut mask so the surroundings show through all unprinted areas.
function clearFilm(c: Ctx) {
  const {width:w,height:h}=c.canvas
  const pixels=c.getImageData(0,0,w,h)
  const p=pixels.data
  const mask=new Uint8Array(w*h)
  for (let i=0;i<mask.length;i++) mask[i]=p[i*4+3]
  for (let i=0;i<mask.length;i++) {
    if (!mask[i]) continue
    const k=i*4
    const top=mask[i-4*w-2]<100
    const bottom=mask[i+4*w+2]<100
    const light=((i%w)+Math.floor(i/w)*.6)/(w+h*.6)
    const band=Math.max(0,1-Math.abs(light-.34)*5)
    p[k]=bottom?29:225
    p[k+1]=bottom?54:247
    p[k+2]=bottom?87:255
    p[k+3]=mask[i]*(top?.96:bottom?.58:.2+band*.16)
  }
  c.putImageData(pixels,0,0)
  c.globalCompositeOperation='source-over'
}

function foil(w: number,h: number) {
  const f=surface(w,h)
  gradient(f,0,h*.8,w,h*.19,[
    [0,'#a3d3ff'],[.057,'#d3b4ff'],[.128,'#ff96c8'],[.2,'#ffe898'],
    [.255,'#bdffb0'],[.33,'#68f4f9'],[.405,'#7e90ff'],[.486,'#f093f8'],
    [.555,'#ffb2a8'],[.621,'#fff5ad'],[.68,'#87fbc0'],[.728,'#68dbff'],
    [.793,'#9387fb'],[.855,'#ffb5f6'],[.928,'#fff1b1'],[1,'#78fff6']
  ])
  // The second light source breaks up the spectrum into reflected facets.
  gradient(f,w*.22,0,w*.77,h,[
    [0,'#6d7baf81'],[.135,'#fff9'],[.21,'#fff2'],[.355,'#3f458644'],
    [.49,'#fcffff99'],[.505,'#fff3'],[.724,'#373f924e'],[.85,'#fff5'],[1,'#efc2ff56']
  ])
  return f.canvas
}

// Pseudo-random facet colors are stable across preview and saved product.
function glitter(w: number,h: number) {
  const f=surface(w,h)
  const pixels=f.createImageData(w,h)
  const p=pixels.data
  const flakes=[0x515b73,0x96a5c1,0x404656,0x727c9a,0xe1eafa,0xcfd7eb,0xffffff,
    0xe2ebff,0xffffff,0xd3cced,0xfaedfa,0xb3b7ca,0x8beaff,0xffc9ec,0xfee5a7,0x998cda]
  let seed=15679
  function rand() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const u=Math.floor((x+y*.38+rand()*2)/7)
    const v=Math.floor((y-x*.31+rand()*2)/7)
    const hash=Math.imul(u,374761393)+Math.imul(v,668265263)
    const index=Math.imul(hash^(hash>>>13),1274126177)>>>28
    const rgb=flakes[index]
    const light=(rand()-.52)*85
    const i=(y*w+x)*4
    p[i]=(rgb>>16)+light
    p[i+1]=((rgb>>8)&255)+light
    p[i+2]=(rgb&255)+light
    p[i+3]=255
  }
  f.putImageData(pixels,0,0)
  gradient(f,0,0,w,h*.42,[[0,'#08143e58'],[.19,'#fff3'],[.37,'#13082944'],[.61,'#fff2'],[.82,'#27114855'],[1,'#fff3']])
  // An independent layer of bright glints also catches light across the ink.
  const glints=surface(w,h)
  for(let i=0;i<w*h/4450;i++){
    const x=rand()*w,y=rand()*h,s=7+Math.pow(rand(),2)*36
    const glow=glints.createRadialGradient(x,y,0,x,y,s*.8)
    glow.addColorStop(0,'#ffffff')
    glow.addColorStop(.3,'#ffffff88')
    glow.addColorStop(1,'#b6deff00')
    glints.fillStyle=glow
    glints.fillRect(x-s,y-s,s*2,s*2)
    glints.save()
    glints.translate(x,y)
    glints.rotate(.2+rand()*.4)
    glints.beginPath()
    glints.moveTo(0,-s)
    for(let j=0;j<4;j++) {
      glints.quadraticCurveTo(s*.08,-s*.08,s,0)
      glints.rotate(Math.PI/2)
    }
    glints.closePath()
    glints.fillStyle='#fff'
    glints.fill()
    glints.restore()
  }
  return {texture:f.canvas,glints:glints.canvas}
}

function piece(logo: HTMLCanvasElement, spec: PrintSpec) {
  const magnet=spec.kind==='magnet'
  const shaped=spec.cut==='contour'
  const limit=magnet?1020:1060
  const unit=limit/Math.max(spec.width,spec.height)
  const width=Math.max(10,spec.width*unit), height=Math.max(10,spec.height*unit)
  const finish=magnet?'white':spec.finish??'white'
  const inset=Math.min(Math.min(width,height)*.15,magnet?32:finish==='white'?45:64)
  const scale=Math.min((width-inset*2)/logo.width,(height-inset*2)/logo.height)
  const aw=logo.width*scale,ah=logo.height*scale
  const lip=Math.min(inset,Math.max(3,Math.min(aw,ah)*.2))
  const w=Math.ceil(shaped?aw+2*lip:width)+8
  const h=Math.ceil(shaped?ah+2*lip:height)+8
  const c=surface(w,h)
  const drawLogo=()=>c.drawImage(logo,(w-aw)/2,(h-ah)/2,aw,ah)
  if (shaped) {
    drawLogo()
    contour(c,lip)
  } else {
    c.beginPath()
    c.roundRect(4,4,w-8,h-8,magnet?15:9)
    c.fill()
  }
  c.globalCompositeOperation='source-in'
  c.fillStyle=spec.border
  c.fillRect(0,0,w,h)
  const base=surface(w,h)
  base.drawImage(c.canvas,0,0)
  base.globalCompositeOperation='source-in'
  gradient(base,0,0,w*.6,h,magnet?
    [[0,'#5c6570'],[.48,'#212634'],[1,'#12141a']]:
    [[0,'#fbfcff'],[.4,'#e5ecf4'],[.68,'#aab4c1'],[1,'#dce2e6']])
  const diffraction=finish==='holographic'?foil(w,h):null
  const shimmer=finish==='glitter'?glitter(w,h):null
  c.globalCompositeOperation='source-atop'
  if (diffraction) c.drawImage(diffraction,0,0)
  if (shimmer) {
    c.drawImage(shimmer.texture,0,0)
    c.drawImage(shimmer.glints,0,0)
  }
  if (finish==='clear') clearFilm(c)
  drawLogo()
  c.globalCompositeOperation='source-atop'
  if (diffraction) {
    c.globalAlpha=.18
    c.drawImage(diffraction,0,0)
    c.globalAlpha=1
  }
  if (shimmer) {
    c.globalAlpha=.15
    c.drawImage(shimmer.texture,0,0)
    c.globalAlpha=.22
    c.drawImage(shimmer.glints,0,0)
    c.globalAlpha=1
  }
  if (magnet) {
    gradient(c,0,0,w*.12,h,[
      [0,'#e3f3ff38'],[.18,'#e3f3ff0b'],[.25,'#ffffff17'],
      [.27,'#ffffff0b'],[.6,'#fff0'],[1,'#0a255c0d']
    ])
  } else {
    gradient(c,0,0,w*.82,h*.47,[
      [0,'#ffffff40'],[.29,'#ffffff0d'],[.41,'#ffffff2e'],[.414,'#ffffff12'],
      [.54,'#fff0'],[.85,'#14203709'],[1,'#ffffff1f']
    ])
  }
  return {face:c.canvas,base:base.canvas,w,h}
}

function studio(c: Ctx) {
  gradient(c,0,0,size*.62,size,[[0,'#f3f6fa'],[.34,'#d9e3ef'],[.68,'#b9cadc'],[1,'#96aabf']])
  gradient(c,0,0,size*.6,size,[[0,'#8297ac60'],[.1,'#91a9c047'],[.16,'#ffffff00'],[.29,'#ffffff44'],[.42,'#ffffff00'],[.86,'#f6faff11'],[1,'#fcfeff40']])
}

function metallicDoor(c: Ctx) {
  gradient(c,0,0,0,size,[
    [0,'#1e2e40'],[.16,'#5b6e7e'],[.164,'#151e27'],[.18,'#242833'],[.182,'#d5dce1'],
    [.184,'#637a90'],[.21,'#abbfd0'],[.255,'#dde5eb'],[.28,'#99aebf'],[.31,'#859bad'],
    [.54,'#5c778e'],[.84,'#40576a'],[.9,'#374c61'],[.911,'#596f84'],[.96,'#28384a'],[1,'#233246']
  ])
  gradient(c,0,0,size,0,[[0,'#10142250'],[.46,'#ffffff17'],[.82,'#00000000'],[1,'#03132744']])
  c.save()
  c.beginPath()
  c.ellipse(1140,357,108,54,0,0,2*Math.PI)
  c.shadowColor='#e8f6ff'
  c.shadowOffsetY=3
  c.shadowBlur=5
  c.fillStyle='#566e85'
  c.fill()
  c.shadowColor='#122131b3'
  c.shadowOffsetY=15
  c.shadowBlur=14
  c.beginPath()
  c.roundRect(1000,318,280,53,25)
  c.fill()
  c.clip()
  c.shadowColor='transparent'
  gradient(c,0,318,0,371,[[0,'#7a91a7'],[.15,'#edf7ff'],[.36,'#b5c5d8'],[.8,'#415a71'],[1,'#20334b']])
  c.restore()
}

let vehicle: {url:string; ready: Promise<HTMLImageElement | null>} | undefined
function carDoor(url: string) {
  if (vehicle?.url===url) return vehicle.ready
  const ready=image(url).catch(()=>{
    if (vehicle?.ready===ready) vehicle=undefined
    return null
  })
  vehicle={url,ready}
  return ready
}

export async function renderMockup(url: string, spec: PrintSpec, carPhoto?: string): Promise<HTMLCanvasElement> {
  const magnet=spec.kind==='magnet'
  const [logo,photo]=await Promise.all([
    artwork(url,spec.removeWhite),
    magnet && carPhoto ? carDoor(carPhoto) : null
  ])
  const {face,base,w,h}=piece(logo,spec)
  const c=surface(size,size)
  if (photo) c.drawImage(photo,0,0,size,size)
  else if (magnet) metallicDoor(c)
  else if (spec.finish==='clear') {
    gradient(c,0,size*.18,size,size*.73,[
      [0,'#9fb2c3'],[.15,'#657e91'],[.32,'#48647c'],[.48,'#a5c1d3'],
      [.521,'#bfd4de'],[.528,'#95afc3'],[.74,'#6585a0'],[1,'#3e586f']
    ])
    gradient(c,0,size,size,size*.1,[[0,'#1a315965'],[.49,'#bbd9e31a'],[1,'#ffffff6b']])
  } else studio(c)
  c.translate(size*.5,magnet?size*.605:size*.49)
  if (magnet) c.scale(Math.min(1,780/h),Math.min(1,780/h))
  if (!magnet && spec.finish==='clear') {
    c.rotate(-.075)
    c.shadowColor='#1329406b'
    c.shadowBlur=11
    c.shadowOffsetY=7
    c.drawImage(face,-w/2,-h/2)
    c.resetTransform()
    c.shadowColor='transparent'
    return c.canvas
  }
  // Allow space for soft shadows in browsers clipping at the source bitmap.
  const margin=magnet?36:130
  const padded=surface(w+2*margin,h+2*margin)
  padded.drawImage(base,margin,margin)
  const stamp=(material:HTMLCanvasElement,y=0)=>c.drawImage(material,-material.width/2,y-material.height/2)
  function shadow(blur:number,offset:number,color:string) {
    c.save()
    c.shadowColor=color
    c.shadowBlur=blur
    c.shadowOffsetY=offset
    c.shadowOffsetX=offset*.34
    stamp(padded.canvas)
    c.restore()
  }
  if (magnet) {
    shadow(19,11,'#0b152870')
    shadow(5,6,'#000000b5')
    stamp(base,5)
    stamp(base,2)
    stamp(face)
  } else {
    // A subtly fanned stack shows the vinyl edge without obscuring the design.
    for (const [angle,dx,dy] of [[.044,6,38],[-.015,-9,18],[-.075,0,0]]) {
      c.save()
      c.translate(dx,dy)
      c.rotate(angle)
      if (dy===38) shadow(66,38,'#11294659')
      shadow(dy===38?20:11,dy===38?14:7,'#182b438c')
      stamp(base,3)
      if (dy) c.globalAlpha=.78
      stamp(face)
      c.restore()
    }
  }
  c.resetTransform()
  c.globalAlpha=1
  return c.canvas
}
