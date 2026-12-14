export type PrintKind = 'sticker' | 'magnet'
export const stickerFinishes = {white:'White Vinyl',clear:'Clear',glitter:'Glitter',holographic:'Holographic'} as const
export type StickerFinish=keyof typeof stickerFinishes
export type PrintSpec = {
  finish?: StickerFinish
  kind: PrintKind
  width: number
  height: number
  cut: 'contour' | 'rectangle'
  border: string
  removeWhite: boolean
}

const stickerCents: Record<number,number> = {3:150, 4:200, 5:300}
export const stickerSizes = Object.keys(stickerCents).map(Number)
export const magnetMax = 60

export function parsePrintSpec(raw: unknown): PrintSpec {
  if (!raw || typeof raw !== 'object') throw Error('Choose a print product.')
  const {kind,width,height,cut,border,removeWhite,finish} = raw as PrintSpec
  if (kind !== 'magnet' && kind !== 'sticker') throw Error('Choose a sticker or a car magnet.')
  if (cut !== 'rectangle' && cut !== 'contour') throw Error('Choose a cut shape.')
  if (typeof border !== 'string' || !/^#[0-9a-f]{6}$/i.test(border) || typeof removeWhite !== 'boolean')
    throw Error('Choose a valid background and border color.')
  if (![width,height].every(n=>Number.isFinite(n) && n>=1 && n<=magnetMax && Math.round(n*100)/100===n))
    throw Error('Use dimensions from 1 to '+magnetMax+' inches with up to two decimal places.')
  if (kind==='sticker' && (width!==height || !stickerSizes.includes(width)))
    throw Error('Choose a listed sticker size.')
  const common={kind,width,height,cut,border,removeWhite}
  if(kind==='magnet'){
    if(finish!==undefined)throw Error('Sticker materials are only available on stickers.')
    return common
  }
  const material=finish===undefined?'white':finish
  if(typeof material!=='string'||!Object.hasOwn(stickerFinishes,material))throw Error('Choose a listed sticker material.')
  if(material!=='white'&&border!=='#ffffff')throw Error('This material uses its own finish.')
  return {...common,finish:material}
}

export function printBase(value: PrintSpec) {
  const spec=parsePrintSpec(value)
  if(spec.kind==='sticker')return stickerCents[spec.width]/100
  // Hundredths of an inch on each axis. Round only once, after the cut surcharge.
  const areaUnits=Math.round(spec.width*100)*Math.round(spec.height*100)
  return Math.round(areaUnits*25*(spec.cut==='contour'?110:100)/1000000)/100
}

export function printLabel(spec: PrintSpec) {
  return spec.kind==='magnet'?'Car Magnet':'Sticker'
}

export function printFinish(spec: PrintSpec) {
  return spec.kind==='sticker'?stickerFinishes[spec.finish??'white']:''
}

export function printSize(spec: PrintSpec) {
  return spec.width+'″ × '+spec.height+'″'
}
