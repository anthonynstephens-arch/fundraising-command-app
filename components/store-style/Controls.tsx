'use client'

import {useRef,useState} from 'react'
import Theme from './Theme'
import {originalStyle,textLimit,ranges,type StorePage,type StoreStyle,type Banner} from '@/lib/store-style/model'

export const sectionTitles:Record<string,string>={
 theme:'Colors & typography',header:'Logo & navigation',hero:'Main banner',story:'Community story',
 collection:'Product collection',feature:'Product spotlight',footer:'Footer & support',versions:'Design history'
}
export const titleFor=(s:StoreStyle,id:string)=>sectionTitles[id]||s.banners.find(b=>b.id===id)?.title||'Custom banner'
export const sampleProducts=[
 ['polo','Signature polo'],['quarter-zip','Everyday quarter-zip'],['crewneck','Community crewneck'],['cap','Classic cap'],['bottle','Daily bottle']
].map(([id,title])=>({id,title,url:'/brand/macac/'+id+'.webp'}))
type Upload=(file:File,set:(id:string)=>void)=>void
type Props={
 page:StorePage;style:StoreStyle; images:Record<string,string>; change:(patch:Partial<StoreStyle>)=>void
 section:string; upload:Upload; products:typeof sampleProducts; designer:boolean
 remove:()=>void; groupUrl:string; sample:boolean; mobile:boolean; switchDevice:(mobile:boolean)=>void
}
function Photo({label,id,images,upload,onSelect,fallback='',tip='',logo=false}:{label:string;id:string;images:Record<string,string>;upload:Upload;onSelect:(id:string)=>void;fallback?:string;tip?:string;logo?:boolean}){
 const input=useRef<HTMLInputElement>(null)
 const src=images[id]||fallback
 return <div className="se-photo">
  <strong>{label}</strong>
  <div className="se-drop" data-logo={logo} onDragOver={e=>e.preventDefault()} onDrop={e=>{
   e.preventDefault();if(e.dataTransfer.files[0])upload(e.dataTransfer.files[0],onSelect)
  }}>
   {src&&<img src={src} alt="" />}
   <button type="button" className="se-btn" onClick={()=>input.current?.click()}>{src?'Replace image':'Upload image'}</button>
   <input ref={input} aria-label={label} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{
    const file=e.target.files?.[0];e.target.value='';if(file)upload(file,onSelect)
   }}/>
  </div>
  <div className="se-line">
   <small>{tip||'PNG, JPG or WebP under 4 MB'}</small>
   {id&&<button type="button" className="se-link" onClick={()=>onSelect('')}>{fallback?'Restore':'Remove'}</button>}
  </div>
  {Object.keys(images).length>0&&<details><summary>Reuse a store image</summary><div className="se-shelf">
   {Object.entries(images).map(([key,url],i)=><button aria-label={'Use store image '+(i+1)} type="button" key={key} aria-pressed={id===key} onClick={()=>onSelect(key)}><img src={url} loading="lazy" alt=""/></button>)}
  </div></details>}
 </div>
}

export default function Controls({page,section,style:s,images,upload,change,products,designer,remove,groupUrl,sample,mobile,switchDevice}:Props){
 const home=page==='home',manakoa=page!=='macac'
 const defaultStyle=originalStyle(page)
 const heroFallback=manakoa?'/brand/manakoa/shark-mascot.webp':'/brand/macac/mackinac-bridge.jpg'
 const [selected,setSelected]=useState(products[0]?.id||'')
 const product=products.find(p=>p.id===selected)||products[0]
 const tile=s.tiles.find(t=>t.id===product?.id)
 const featured=products.find(item=>item.id===s.featureProduct)
 const banner=s.banners.find(b=>b.id===section)
 const update=(patch:Partial<Banner>)=>change({banners:s.banners.map(b=>b===banner?{...b,...patch}:b)})
 const set=(key:string,v:string|number|boolean)=>banner?update({[key]:v}):change({[key]:v})
 const values=(banner||s) as unknown as Record<string,string|boolean|number>
 const text=(key:string,name:string,rows=0,required=false)=>{
  const props={value:String(values[key]??''),maxLength:textLimit(key),placeholder:required?'Required':'Optional',required}
  return <label className="se-field"><span>{name}{required?' *':''}</span>
   {rows?<textarea rows={rows} {...props} onChange={e=>set(key,e.target.value)}/>:<input type="text" {...props} onChange={e=>set(key,e.target.value)}/>}
  </label>
 }
 const range=(key:string,label:string,unit='%')=><label className="se-field"><span className="se-line">{label}<span>{String(values[key])}{unit}</span></span>
  <input type="range" aria-label={label} aria-valuetext={String(values[key])+unit} min={ranges[key][0]} max={ranges[key][1]} value={Number(values[key])} onChange={e=>set(key,e.target.valueAsNumber)}/>
 </label>
 const choose=(key:string,label:string,choices:Record<string,string>)=><label className="se-field">{label}
  <select value={String(values[key])} onChange={e=>set(key,key==='columns'?Number(e.target.value):e.target.value)}>
   {Object.entries(choices).map(([val,name])=><option value={val} key={val}>{name}</option>)}
  </select>
 </label>
 const toggle=(key:string,label:string)=><label className="se-check"><input type="checkbox" checked={Boolean(values[key])} onChange={e=>set(key,e.target.checked)}/>{label}</label>
 const photo=(label:string,key:string,fallback='',tip='')=><Photo label={label} id={String(values[key])} images={images} fallback={fallback} tip={tip} logo={key==='logo'} upload={upload} onSelect={v=>{
   if(key==='heroImage'||key==='heroMobile'){
    const custom=v||(key==='heroImage'?s.heroMobile:s.heroImage)
    const alt=custom&&s.heroAlt===defaultStyle.heroAlt?'':!custom&&!s.heroAlt?defaultStyle.heroAlt:s.heroAlt
    const captions=manakoa?{}:key==='heroImage'&&v&&s.heroCaption===defaultStyle.heroCaption&&s.heroCredit===defaultStyle.heroCredit?{heroCaption:'',heroCredit:''}
     :key==='heroImage'&&!v&&!s.heroCaption&&!s.heroCredit?{heroCaption:defaultStyle.heroCaption,heroCredit:defaultStyle.heroCredit}:{}
    change({[key]:v,heroAlt:alt,...captions})
   }else if(key==='featureImage'&&v&&s.featureAlt===defaultStyle.featureAlt)change({featureImage:v,featureAlt:''})
   else set(key,v)
  }}/>
 const destination=(key:string)=><>
  {choose(key,'Button destination',home?{collection:'Club cards',story:'Community story',login:'Portal'}:{collection:'Product collection',story:'Community story',login:manakoa?'Portal':'Member login',designer:'Customer designer'})}
  {((values[key]==='designer'&&!designer)||(values[key]==='story'&&s.hidden.includes('story')))&&<p className="se-callout">While this destination is unavailable, shoppers will see a link to the collection.</p>}
 </>
 if(section==='theme')return <Theme style={s} change={change} manakoa={manakoa}/>
 if(section==='header'&&manakoa)return <>
  {photo('Header & footer logo','logo','/brand/manakoa/logo.png','Transparent, light logo recommended')}
  {range('logoWidth','Logo width',' px')}{text('logoAlt','Logo description')}
  {text('announcement','Announcement bar',2)}
  {text('navCollection','Clubs link',0,true)}{text('navStory','Play Manakoa website link')}
  {text('wordmark','Clubs button')}
  {!home&&<>{text('designerLabel','Customer designer button',0,true)}
   {!designer&&<small>This button appears when the customer designer is enabled.</small>}</>}
 </>
 if(section==='header')return <>
  {photo('Header & footer logo','logo','/brand/macac/logo-white.png','Transparent, light logo recommended')}
  {range('logoWidth','Logo width',' px')}{text('logoAlt','Logo description')}
  {text('wordmark','Collection name')}{text('announcement','Announcement bar',2)}
  <small>Clear the announcement to hide the top bar.</small>
  {text('navCollection','Shop link',0,true)}{text('navStory','Story link')}{text('loginLabel','Member link',0,true)}{text('designerLabel','Customer designer link',0,true)}
  {!designer&&<small>The designer link appears only when the customer designer is enabled with approved artwork.</small>}
 </>
 if(section==='hero')return <>
  {choose('heroLayout','Composition',{wide:'Panoramic',center:'Centered',split:'Split image & text'})}
  {choose('heroSize','Banner height',{tall:'Full height',short:'Compact'})}
  <div className="se-segment">{[false,true].map(isPhone=><button key={String(isPhone)} type="button" aria-pressed={isPhone===mobile} onClick={()=>switchDevice(isPhone)}>{isPhone?'Phone photo':'Desktop photo'}</button>)}</div>
  {mobile?<>
   {photo('Mobile banner','heroMobile',images[s.heroImage]||heroFallback,'Optional portrait · 900 × 1350 px')}
   {range('mobileX','Horizontal focus')}{range('mobileY','Vertical focus')}
  </>:<>
   {photo('Banner photo','heroImage',heroFallback,'Landscape · 2200 × 1250 px')}
   {range('heroX','Horizontal focus')}{range('heroY','Vertical focus')}
  </>}
  {s.heroLayout!=='split'&&range('shade','Photo overlay')}
  {text('heroAlt','Image description',2)}
  <h3>Headline & button</h3>
  {text('heroLabel','Eyebrow')}{text('heroTitle','Main headline')}{text('heroAccent','Accent line')}{text('heroText','Introduction',4)}
  {text('heroCta','Button text')}{s.heroCta&&destination('heroTarget')}
  <h3>Details</h3>
  {manakoa?<>{text('heroNote','Left note')}{text('heroSubnote','Center note')}{text('heroCaption','Right note')}{text('heroCredit','Vertical caption')}{text('ticker','Ribbon below banner',3)}<small>Use ◆ between phrases in the ribbon.</small></>:<>{text('heroNote','Note')}{text('heroSubnote','Supporting line')}{text('heroCaption','Photo caption')}{text('heroCredit','Caption subtitle')}</>}
 </>
 if(section==='story')return <>
  {text('storyLabel','Eyebrow')}{text('storyTitle','Headline')}{text('storyAccent','Second line')}{text('storyText','Story',6)}
  {photo('Community photo','storyImage')}{s.storyImage&&text('storyAlt','Image description',2)}
 </>
 if(section==='collection'&&home)return <>
  {text('collectionLabel','Eyebrow')}{text('collectionTitle','Section title',0,true)}{text('collectionAccent','Accent line')}
  {text('collectionNote','Introduction',3)}{text('cardAction','Shop button',0,true)}
  <small>The two cards always link to their own club stores.</small>
  <h3>Volleyball</h3>
  {photo('Volleyball artwork','volleyballImage','/brand/manakoa/volleyball-logo.png')}
  {text('volleyballTitle','Volleyball heading')}{text('volleyballText','Volleyball description')}{text('volleyballCaption','Volleyball tagline')}
  <h3>Flag Football</h3>
  {photo('Flag Football artwork','footballImage','/brand/manakoa/flag-football-logo.png')}
  {text('footballTitle','Flag Football heading')}{text('footballText','Flag Football description')}{text('footballCaption','Flag Football tagline')}
 </>
 if(section==='collection'){
  function updateTile(id:string,alt:string){
   const tiles=s.tiles.filter(t=>t.id!==product.id)
   if(id)tiles.push({id:product.id,image:id,alt})
   change({tiles})
  }
  return <>
   {text('collectionLabel','Eyebrow')}{text('collectionTitle','Section title',0,true)}{manakoa?<>{text('collectionAccent','Accent line')}{text('collectionNote','Collection description',3)}</>:text('collectionNote','Caption after item count')}
   {choose('columns','Desktop columns',{'2':'Two','3':'Three','4':'Four'})}{choose('ratio','Tile proportions',{portrait:'Portrait',square:'Square'})}
   {toggle('showFilters',manakoa?'Show section links':'Show category filters')}{toggle('showNumbers','Number each product')}{text('cardAction','Product button',0,true)}
   <h3>Product covers</h3>
   <small>{sample?'These are sample items. Covers for real merchandise are set separately.':'A cover changes the collection grid only. Product details keep the actual variant photos.'}</small>
   {product&&<>
    <label className="se-field">Choose product<select value={product.id} onChange={e=>setSelected(e.target.value)}>{products.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
    <Photo key={product.id} label="Product cover" id={tile?.image||''} images={images} upload={upload} fallback={product.url} onSelect={id=>updateTile(id,product.title.slice(0,180))}/>
    {tile&&<label className="se-field">Image description<input type="text" maxLength={180} value={tile.alt} onChange={e=>updateTile(tile.image,e.target.value)}/></label>}
   </>}
   <a href={groupUrl} target="_blank" rel="noopener">Manage product groups ↗</a>
  </>
 }
 if(section==='feature')return <>
  {!home&&<><label className="se-field">Link spotlight to<select value={s.featureProduct} onChange={e=>{
   const id=e.target.value,p=products.find(x=>x.id===id)
   change({featureProduct:id,featureAlt:p?.title.slice(0,180)||'',featureCta:s.featureCta===defaultStyle.featureCta?(id?'Shop this item':'Shop the collection'):s.featureCta})
  }}>
   <option value="">Entire collection</option>
   {!featured&&s.featureProduct&&<option value={s.featureProduct}>{s.featureProduct==='bottle'?'Original bottle':'Item outside this preview'}</option>}
   {products.map(p=><option value={p.id} key={p.id}>{p.title}</option>)}
  </select></label>
  {!featured&&s.featureProduct&&!s.featureImage&&<small>Choose a product from this catalog or upload your own spotlight photo.</small>}</>}
  {photo('Spotlight image','featureImage',featured?.url)}{text('featureAlt','Image description',2)}
  {choose('featureSide','Photo placement',{left:'Left',right:'Right'})}
  {text('featureLabel','Eyebrow')}{text('featureTitle','Headline')}{text('featureAccent','Accent line')}{text('featureText','Description',4)}{text('featureCta','Button text')}
 </>
 if(section==='footer')return <>
  {text('footerText','Organization details',4)}{text('supportLabel','Support link',0,true)}{text('supportEmail','Order support email',0,true)}
  <small>The footer uses your header logo. Production and applicable photography credits stay in place.</small>
 </>
 if(banner)return <>
  {photo('Promotion photo','image','','Optional · Leave empty for a text banner')}
  {banner.image&&<>
   {choose('layout','Image layout',{left:'Photo left',right:'Photo right',full:'Full-width background'})}
   {range('focusX','Horizontal focus')}{range('focusY','Vertical focus')}{text('alt','Image description',2)}
  </>}
  {text('caption','Eyebrow')}{text('title','Headline')}{text('text','Message',4)}{text('cta','Button text')}{banner.cta&&destination('target')}
  <button type="button" className="se-link se-danger" onClick={remove}>Remove this banner</button>
 </>
 return null
}
