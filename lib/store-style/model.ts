export type StorePage='macac'|'home'|'volleyball'|'flag-football'
export type ClubAvailability=Record<'volleyball'|'flag-football',boolean>
export const fonts={
 default:'Original',manrope:'Manrope',dm:'DM Sans',montserrat:'Montserrat',oswald:'Oswald',barlow:'Barlow Condensed',
 playfair:'Playfair Display',lora:'Lora',fraunces:'Fraunces',source:'Source Serif 4',arial:'Arial',georgia:'Georgia',system:'System sans'
}
export type FontKey=keyof typeof fonts
export function fontStack(key:FontKey):string{
 const sans='Arial, Helvetica, sans-serif',serif='Georgia, "Times New Roman", serif'
 if(key==='default')return 'inherit'
 if(key==='georgia')return serif
 if(key==='arial')return sans
 if(key==='system')return 'system-ui, '+sans
 const fallback=['playfair','lora','fraunces','source'].includes(key)?serif:['oswald','barlow'].includes(key)?'"Arial Narrow", '+sans:sans
 return 'var(--studio-'+key+', '+fallback+')'
}
type Tracking=number|'auto'
export function trackingValue(value:Tracking){return value==='auto'?undefined:(value/1000)+'em'}
const extraFields={
 headingFont:'default' as FontKey,accentFont:'default' as FontKey,bodyFont:'default' as FontKey,labelFont:'default' as FontKey,
 headingTracking:'auto' as Tracking,accentTracking:'auto' as Tracking,bodyTracking:'auto' as Tracking,labelTracking:'auto' as Tracking,
 collectionAccent:'',ticker:'',
 volleyballTitle:'',volleyballText:'',volleyballCaption:'',volleyballImage:'',
 footballTitle:'',footballText:'',footballCaption:'',footballImage:''
}
export function typographyVariables(s:StoreStyle){
 const vars:Record<string,string>={}
 for(const role of ['heading','accent','body','label'] as const){
  const font=s[`${role}Font`]
  const tracking=trackingValue(s[`${role}Tracking`])
  if(font!=='default')vars['--sf-'+role+'-font']=fontStack(font)
  if(tracking)vars['--sf-'+role+'-tracking']=tracking
 }
 if(s.headingFont!=='default')vars['--sf-heading-weight']='800'
 return vars
}
export function storePath(page:StorePage){
 return page==='macac'?'/stores/macac':'/stores/play-manakoa'+(page==='home'?'':'/'+page)
}
export function pageLabel(page:StorePage){
 return {macac:'MACAC',home:'Manakoa home',volleyball:'Volleyball','flag-football':'Flag Football'}[page]
}
export type Banner = {
  id:string; image:string; alt:string; caption:string; title:string; text:string
  cta:string; target:'collection'|'story'|'login'|'designer'; layout:'left'|'right'|'full'
  focusX:number; focusY:number
}
export type Tile = {id:string;image:string;alt:string}
export const defaultStyle = {
  ...extraFields,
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
  featureCta:'Shop the collection', featureProduct:'',featureImage:'',featureAlt:'',
  featureSide:'left' as 'left'|'right',
  footerText:'Michigan Association for\nCollege Admission Counseling',
  supportLabel:'Order support', supportEmail:'info@detroitdecalandapparel.com',
  order:['hero','story','collection','feature'], hidden:[] as string[], banners:[] as Banner[]
}
export type StoreStyle=typeof defaultStyle
export function originalStyle(page:StorePage):StoreStyle{
 if(page==='macac')return defaultStyle
 const home=page==='home',football=page==='flag-football',club=football?'FLAG FOOTBALL':'VOLLEYBALL'
 return {...defaultStyle,
  primary:'#101014',accent:'#a99acd',background:'#f5f3f7',corners:'sharp',
  logoAlt:'Play Manakoa',logoWidth:170,wordmark:home?'EXPLORE THE STORE':'ALL CLUBS',
  announcement:home?'OAKLAND, CALIFORNIA ◆ COURAGE. CULTURE. COMMUNITY.':'PLAY MANAKOA ◆ TEAM SPIRIT STORE',
  navCollection:home?'Shop the clubs':'All clubs',navStory:'Play Manakoa',designerLabel:'Start designing',
  heroLayout:'split',heroAlt:'Manakoa shark logo',heroLabel:'OFFICIAL PLAY MANAKOA TEAM SPIRIT STORE',
  heroTitle:'MANAKOA',heroAccent:'SPIRIT WEAR.',
  heroText:'Shop official Manakoa spirit wear for athletes, families, and fans. Choose your club and wear your team pride.',
  heroCta:home?'SHOP YOUR CLUB':'SHOP THE COLLECTION',heroNote:'OAKLAND, CA',heroSubnote:'BUILT FOR THE MANAKOA OHANA',
  heroCaption:home?'01 / 02':club,heroCredit:'PLAY WITH PURPOSE ◆ PLAY MANAKOA',
  ticker:home?'COURAGE ◆ CULTURE ◆ COMMUNITY ◆ ONE OHANA ◆ COURAGE ◆ CULTURE ◆ COMMUNITY':'',
  collectionLabel:home?'SHOP TEAM SPIRIT WEAR / 01—02':'THE '+club+' COLLECTION',
  collectionTitle:home?'REP YOUR':'THE SHARK',collectionAccent:home?'CLUB.':'TANK.',
  collectionNote:home?'Two clubs. One ohana.\nShop your team’s spirit wear below.':'Gear for the '+(football?'field':'court')+', the stands, and everywhere in between.',
  showNumbers:false,cardAction:home?'SHOP COLLECTION':'VIEW DETAILS',
  volleyballTitle:'VOLLEYBALL',volleyballText:'Manakoa Volleyball Club',volleyballCaption:'',
  footballTitle:'FLAG FOOTBALL',footballText:'Manakoa Flag Football Club',footballCaption:'',
  storyLabel:'MORE THAN A GAME',storyTitle:'WHERE OHANA',storyAccent:'MEETS EXCELLENCE.',
  storyText:'On game day and every day, Manakoa is about showing up for your team and your community. Wear it with pride.',
  featureProduct:'',featureAlt:'',featureLabel:'PLAY MANAKOA',featureTitle:'TEAM GEAR.',featureAccent:'ONE OHANA.',
  featureText:'For athletes, families, and fans.',featureCta:home?'SHOP THE CLUBS':'SHOP THE COLLECTION',
  footerText:'COURAGE. CULTURE. COMMUNITY.',order:['hero','collection','story','feature'],
  hidden:home?['feature']:['hero','story','feature']
 }
}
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
  collectionTitle:70,collectionLabel:52,collectionNote:160,collectionAccent:64,ticker:200,
  volleyballTitle:40,volleyballText:80,volleyballCaption:72,footballTitle:40,footballText:80,footballCaption:72,cardAction:28,
  featureTitle:54,featureAccent:54,featureText:300,featureLabel:85,featureAlt:180,featureCta:40,
  footerText:220,supportLabel:28,supportEmail:120,
  caption:60,title:75,text:300,cta:40,alt:180
}
export const ranges:Record<string,[number,number]>={
 logoWidth:[105,270],heroX:[0,100],heroY:[0,100],mobileX:[0,100],mobileY:[0,100],shade:[50,92],columns:[2,4],
 headingTracking:[-60,120],accentTracking:[-60,120],bodyTracking:[-20,60],labelTracking:[-30,240],
 focusX:[0,100],focusY:[0,100]
}
const options:Record<string,string[]>={
 headingFont:Object.keys(fonts),accentFont:Object.keys(fonts),bodyFont:Object.keys(fonts),labelFont:Object.keys(fonts),
 font:['classic','serif','modern'],corners:['sharp','soft','round'],spacing:['standard','compact','airy'],
 heroLayout:['wide','split','center'],heroSize:['tall','short'],heroTarget:target,
 ratio:['portrait','square'],featureSide:['left','right'],layout:['left','right','full'],target
}
const imageKeys=['logo','heroImage','heroMobile','storyImage','featureImage','volleyballImage','footballImage'] as const
const required=['loginLabel','collectionTitle','navCollection','cardAction','supportLabel','supportEmail','designerLabel']
export const textLimit=(key:string)=>limits[key]??80
function check(ok:unknown,message:string):asserts ok{if(!ok)throw Error(message)}
function record(input:unknown):Record<string,unknown>{
 check(input&&typeof input==='object'&&!Array.isArray(input),'Check the design format.')
 return input as Record<string,unknown>
}
function field(k:string,v:unknown){
 if(Object.hasOwn(ranges,k)){
  if(k.endsWith('Tracking')&&v==='auto')return v
  const [min,max]=ranges[k]
  check(typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max,k.endsWith('Tracking')?'Choose a supported letter spacing.':'Check your image position, width and grid controls.')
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
  // Version 1 publications and rollback snapshots predate custom type and club cards.
  if(Object.hasOwn(extraFields,k)&&!Object.hasOwn(raw,k))continue
  ;(s as unknown as Record<string,unknown>)[k]=field(k,raw[k])
 }
 // Retire the original MACAC sample spotlight in earlier saved designs.
 if(s.featureProduct==='bottle'){
  s.featureProduct=''
  if(s.featureCta==='Discover the bottle')s.featureCta='Shop the collection'
  if(s.featureAlt==='Navy MACAC insulated bottle')s.featureAlt=''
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
