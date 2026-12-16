export type Banner = {
  id:string; image:string; alt:string; caption:string; title:string; text:string
  cta:string; target:'collection'|'story'|'login'|'designer'; layout:'left'|'right'|'full'
  focusX:number; focusY:number
}
export type Tile = {id:string;image:string;alt:string}
export const defaultStyle = {
  primary:'#102449', accent:'#a8c4ee', background:'#f4f5f7',
  font:'classic' as 'classic'|'serif'|'modern',
  corners:'soft' as 'sharp'|'soft'|'round', spacing:'standard' as 'standard'|'compact'|'airy',
  logo:'', logoAlt:'MACAC — Michigan Association for College Admission Counseling', logoWidth:240,
  announcement:'MICHIGAN ASSOCIATION FOR COLLEGE ADMISSION COUNSELING', wordmark:'THE COLLECTION',
  navCollection:'Collection', navStory:'Our community', loginLabel:'Member login',
  designerLabel:'Design your apparel',
  heroImage:'', heroMobile:'', heroAlt:'Mackinac Bridge stretching across Michigan’s blue waters',
  heroX:50, heroY:50, mobileX:65, mobileY:50, shade:70,
  heroLayout:'wide' as 'wide'|'split'|'center', heroSize:'tall' as 'tall'|'short',
  heroLabel:'ROOTED IN MICHIGAN. CONNECTED BY PURPOSE.',
  heroTitle:'Bridging the path', heroAccent:'to college.',
  heroText:'For the professionals connecting Michigan’s students to their next chapter. Wear your MACAC community with pride.',
  heroCta:'Explore the collection', heroTarget:'collection' as Banner['target'],
  heroNote:'TWO PENINSULAS. ONE CONNECTED COMMUNITY.', heroSubnote:'The MACAC collection / Apparel & everyday essentials',
  heroCaption:'THE MACKINAC BRIDGE', heroCredit:'A Michigan connection.',
  storyLabel:'THE MACAC COMMUNITY.', storyTitle:'Supporting students.', storyAccent:'Connecting professionals.',
  storyText:'Like the bridge that connects our peninsulas, MACAC brings people together. Celebrate the counselors and admission professionals helping students find their way from possibility to their next step.',
  storyImage:'',storyAlt:'',
  collectionLabel:'THE MACAC EDIT', collectionTitle:'Your everyday lineup.', collectionNote:'pieces / One community',
  columns:3, ratio:'portrait' as 'portrait'|'square', showFilters:true, showNumbers:true,
  cardAction:'Explore piece', tiles:[] as Tile[],
  featureLabel:'FOR THE DAYS THAT TAKE YOU PLACES.', featureTitle:'From campus visits', featureAccent:'to conference days.',
  featureText:'An everyday essential for campus visits, college fairs, and connecting with colleagues.',
  featureCta:'Discover the bottle', featureProduct:'bottle',featureImage:'',featureAlt:'Navy MACAC insulated bottle',
  featureSide:'left' as 'left'|'right',
  footerText:'Michigan Association for\nCollege Admission Counseling',
  supportLabel:'Order support', supportEmail:'info@detroitdecalandapparel.com',
  order:['hero','story','collection','feature'], hidden:[] as string[], banners:[] as Banner[]
}
export type StoreStyle=typeof defaultStyle
export type Studio={
  revision:number;draft:StoreStyle;published:StoreStyle;previous:StoreStyle|null
  images:Record<string,string>;updatedAt:string|null;publishedAt:string|null
}

export const assetPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const productPattern=/^(?:polo|quarter-zip|crewneck|cap|bottle|[0-9]{1,24})$/
const target=['collection','story','login','designer']
const limits:Record<string,number>={
  announcement:150,wordmark:44,logoAlt:130,loginLabel:24,navCollection:22,navStory:22,designerLabel:40,
  heroAlt:180,heroTitle:52,heroAccent:56,heroText:260,heroLabel:85,heroCta:38,heroNote:80,heroSubnote:100,heroCaption:54,heroCredit:74,
  storyTitle:54,storyAccent:54,storyText:540,storyAlt:180,storyLabel:62,
  collectionTitle:70,collectionLabel:52,collectionNote:64,cardAction:28,
  featureTitle:54,featureAccent:54,featureText:300,featureLabel:85,featureAlt:180,featureCta:40,
  footerText:220,supportLabel:28,supportEmail:120,
  caption:60,title:75,text:300,cta:40,alt:180
}
export const ranges:Record<string,[number,number]>={
 logoWidth:[105,270],heroX:[0,100],heroY:[0,100],mobileX:[0,100],mobileY:[0,100],shade:[50,92],columns:[2,4],
 focusX:[0,100],focusY:[0,100]
}
const options:Record<string,string[]>={
 font:['classic','serif','modern'],corners:['sharp','soft','round'],spacing:['standard','compact','airy'],
 heroLayout:['wide','split','center'],heroSize:['tall','short'],heroTarget:target,
 ratio:['portrait','square'],featureSide:['left','right'],layout:['left','right','full'],target
}
const imageKeys=['logo','heroImage','heroMobile','storyImage','featureImage'] as const
const required=['loginLabel','collectionTitle','navCollection','cardAction','supportLabel','supportEmail','designerLabel']
export const textLimit=(key:string)=>limits[key]??80
function check(ok:unknown,message:string):asserts ok{if(!ok)throw Error(message)}
function record(input:unknown):Record<string,unknown>{
 check(input&&typeof input==='object'&&!Array.isArray(input),'Check the design format.')
 return input as Record<string,unknown>
}
function field(k:string,v:unknown){
 if(Object.hasOwn(ranges,k)){
  const [min,max]=ranges[k]
  check(typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max,'Check your image position, width and grid controls.')
  return v
 }
 if(k==='showNumbers'||k==='showFilters'){check(typeof v==='boolean','Choose which catalog details to show.');return v}
 check(typeof v==='string'&&!/[\x00-\x09\x0B-\x1F\x7F]/.test(v),'Use plain text for the storefront.')
 if(Object.hasOwn(options,k)) check(options[k].includes(v),'Choose a supported design option.')
 else if(['primary','accent','background'].includes(k))check(/^#[a-fA-F0-9]{6}$/.test(v),'Use a six-digit hex color.')
 else if(k==='featureProduct')check(!v||productPattern.test(v),'Choose a valid feature product.')
 else if(k==='image'||imageKeys.some(x=>x===k))check(!v||assetPattern.test(v),'Select a photo from your store.')
 else{
  check(Object.hasOwn(limits,k)&&v.length<=limits[k],'Shorten the text in the selected section.')
  if(required.includes(k))check(v.trim(),'Complete the required navigation, collection and footer fields.')
  if(k==='supportEmail')check(/^[a-z0-9_.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(v),'Enter a valid order support email.')
 }
 return v
}
export function validateStyle(input:unknown):StoreStyle{
 const raw=record(input)
 const s:StoreStyle={...defaultStyle}
 for(const k of Object.keys(defaultStyle)){
  if(['order','hidden','banners','tiles'].includes(k))continue
  ;(s as unknown as Record<string,unknown>)[k]=field(k,raw[k])
 }
 check(Array.isArray(raw.banners)&&raw.banners.length<=4,'Choose up to four custom banners.')
 const ids=new Set(defaultStyle.order)
 s.banners=raw.banners.map(value=>{
  const row=record(value), id=row.id
  check(typeof id==='string'&&id.startsWith('banner-')&&assetPattern.test(id.slice(7))&&!ids.has(id),'Check the banner list.')
  ids.add(id)
  return Object.fromEntries([['id',id],...['image','alt','caption','title','text','cta','target','layout','focusX','focusY'].map(k=>[k,field(k,row[k])])]) as Banner
 })
 check(Array.isArray(raw.order)&&raw.order.length===ids.size&&new Set(raw.order).size===ids.size&&raw.order.every(id=>ids.has(id)),'Each section must appear exactly once.')
 check(Array.isArray(raw.hidden)&&raw.hidden.length<ids.size&&raw.hidden.every(id=>ids.has(id)&&id!=='collection')&&new Set(raw.hidden).size===raw.hidden.length,'Keep the product collection visible.')
 s.order=raw.order.slice();s.hidden=raw.hidden.slice()
 check(Array.isArray(raw.tiles)&&raw.tiles.length<=100,'Choose up to 100 product covers.')
 const seen=new Set<string>()
 s.tiles=raw.tiles.map(value=>{
  const row=record(value),id=row.id
  check(typeof id==='string'&&productPattern.test(id)&&!seen.has(id)&&row.image,'Choose one cover per item.')
  seen.add(id)
  return {id,image:field('image',row.image) as string,alt:field('alt',row.alt) as string}
 })
 return s
}
export function assetIds(s:StoreStyle):string[]{
 return [...new Set([...imageKeys.map(k=>s[k]),...s.banners.map(b=>b.image),...s.tiles.map(t=>t.image)].filter(Boolean))]
}
function rgb(hex:string){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
function luminance(hex:string){
 const [r,g,b]=rgb(hex).map(n=>n/255<=.04045?n/255/12.92:((n/255+.055)/1.055)**2.4)
 return r*.2126+g*.7152+b*.0722
}
function mix(a:string,b:string,t:number){
 const dest=rgb(b)
 return '#'+rgb(a).map((n,i)=>Math.round(n*(1-t)+dest[i]*t).toString(16).padStart(2,'0')).join('')
}
function shift(source:string,end:string,pass:(lum:number)=>boolean){
 for(let n=0;n<100;n+=2){
  const color=mix(source,end,n/100)
  if(pass(luminance(color)))return color
 }
 return end
}
// Preserve hue while keeping both neutral surfaces and primary buttons legible.
export function themeColors(s:StoreStyle){
 const primary=shift(s.primary,'#000000',lum=>lum<=.102)
 const background=shift(s.background,'#ffffff',lum=>lum>=.82)
 const accent=shift(s.accent,'#ffffff',lum=>lum>=4.5*(luminance(primary)+.05)-.05)
 const deep=mix(primary,'#000000',.36)
 const ink=mix(primary,'#121d2c',.35)
 const muted=shift(mix(ink,background,.36),'#000000',lum=>lum<=.137)
 return {primary,accent,background,ink,muted,deep}
}
