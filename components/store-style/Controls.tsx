'use client'

import {useRef,useState} from 'react'
import {defaultStyle,themeColors,textLimit,ranges,type StoreStyle,type Banner} from '@/lib/store-style/model'

export const sectionTitles:Record<string,string>={
 theme:'Colors & typography',header:'Logo & navigation',hero:'Main banner',story:'Community story',
 collection:'Product collection',feature:'Product spotlight',footer:'Footer & support',versions:'Design history'
}
export const titleFor=(s:StoreStyle,id:string)=>sectionTitles[id]||s.banners.find(b=>b.id===id)?.title||'Custom banner'
export const sampleProducts=[
 ['polo','Signature polo'],['quarter-zip','Everyday quarter-zip'],['crewneck','Community crewneck'],['cap','Classic cap'],['bottle','Daily bottle']
].map(([id,title])=>({id,title,url:'/brand/macac/'+id+'.webp'}))
const palettes=[
 ['Great Lakes','#102449','#a8c4ee','#f4f5f7'],['Pine','#103e36','#ebd6a5','#faf9f4'],
 ['Oxblood','#531e33','#f1c5bc','#fff9f5'],['Graphite','#202226','#dededa','#f8f8f6'],
 ['Indigo','#2d2756','#d7ceff','#f7f6fc'],['Lake Erie','#084b64','#9ae1db','#f3f9fb']
]
type Upload=(file:File,set:(id:string)=>void)=>void
type Props={
 style:StoreStyle; images:Record<string,string>; change:(patch:Partial<StoreStyle>)=>void
 section:string; upload:Upload; products:typeof sampleProducts; designer:boolean
 remove:()=>void; groupUrl:string; sample:boolean; mobile:boolean; switchDevice:(mobile:boolean)=>void
}
function Color({label,value,set}:{label:string;value:string;set:(s:string)=>void}){
 const [entry,edit]=useState<string|null>(null)
 return <div className="se-color"><label><input aria-label={label+' color picker'} type="color" value={value} onChange={e=>{edit(null);set(e.target.value)}}/>{label}</label>
 <input aria-label={label+' hex'} type="text" value={entry??value} spellCheck={false} maxLength={7} onFocus={e=>e.target.select()} onChange={e=>{
  const v=e.target.value;edit(v);if(/^#?[0-9a-fA-F]{6}$/.test(v))set('#'+v.replace('#','').toLowerCase())
 }} onBlur={()=>edit(null)}/></div>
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

export default function Controls({section,style:s,images,upload,change,products,designer,remove,groupUrl,sample,mobile,switchDevice}:Props){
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
    const captions=key==='heroImage'&&v&&s.heroCaption===defaultStyle.heroCaption&&s.heroCredit===defaultStyle.heroCredit?{heroCaption:'',heroCredit:''}
     :key==='heroImage'&&!v&&!s.heroCaption&&!s.heroCredit?{heroCaption:defaultStyle.heroCaption,heroCredit:defaultStyle.heroCredit}:{}
    change({[key]:v,heroAlt:alt,...captions})
   }else if(key==='featureImage'&&v&&s.featureAlt===defaultStyle.featureAlt)change({featureImage:v,featureAlt:''})
   else set(key,v)
  }}/>
 const destination=(key:string)=><>
  {choose(key,'Button destination',{collection:'Product collection',story:'Community story',login:'Member login',designer:'Customer designer'})}
  {((values[key]==='designer'&&!designer)||(values[key]==='story'&&s.hidden.includes('story')))&&<p className="se-callout">While this destination is unavailable, shoppers will see a link to the collection.</p>}
 </>
 if(section==='theme'){
  const adjusted=themeColors(s)
  return <>
   <div className="se-presets">{palettes.map(([name,primary,accent,background])=><button key={name} type="button" aria-pressed={s.primary===primary&&s.accent===accent&&s.background===background} onClick={()=>change({primary,accent,background})}>
    <span>{[primary,accent,background].map(c=><i key={c} style={{background:c}}/>)}</span>{name}
   </button>)}</div>
   <h3>Custom palette</h3>
   <div className="se-colors">{(['primary','accent','background'] as const).map((key,i)=><Color key={key} label={['Brand','Accent','Page'][i]} value={s[key]} set={v=>set(key,v)}/>)}</div>
   <small>We adjust shades for readable text. The preview shows the final colors.</small>
   <div className="se-final">{[adjusted.primary,adjusted.accent,adjusted.background].map((c,i)=><span key={i} style={{background:c,color:i?adjusted.primary:'#fff'}}>{c}</span>)}</div>
   {choose('font','Typography',{classic:'Classic · Sans + italic serif',serif:'Editorial · Serif titles',modern:'Modern · Clean sans'})}
   {choose('spacing','Section spacing',{compact:'Compact',standard:'Balanced',airy:'Spacious'})}
   {choose('corners','Button and card corners',{sharp:'Square',soft:'Soft',round:'Rounded'})}
  </>
 }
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
   {photo('Mobile banner','heroMobile',images[s.heroImage]||'/brand/macac/mackinac-bridge.jpg','Optional portrait · 900 × 1350 px')}
   {range('mobileX','Horizontal focus')}{range('mobileY','Vertical focus')}
  </>:<>
   {photo('Banner photo','heroImage','/brand/macac/mackinac-bridge.jpg','Landscape · 2200 × 1250 px')}
   {range('heroX','Horizontal focus')}{range('heroY','Vertical focus')}
  </>}
  {s.heroLayout!=='split'&&range('shade','Photo overlay')}
  {text('heroAlt','Image description',2)}
  <h3>Headline & button</h3>
  {text('heroLabel','Eyebrow')}{text('heroTitle','Main headline')}{text('heroAccent','Accent line')}{text('heroText','Introduction',4)}
  {text('heroCta','Button text')}{s.heroCta&&destination('heroTarget')}
  <h3>Details</h3>
  {text('heroNote','Note')}{text('heroSubnote','Supporting line')}{text('heroCaption','Photo caption')}{text('heroCredit','Caption subtitle')}
 </>
 if(section==='story')return <>
  {text('storyLabel','Eyebrow')}{text('storyTitle','Headline')}{text('storyAccent','Second line')}{text('storyText','Story',6)}
  {photo('Community photo','storyImage')}{s.storyImage&&text('storyAlt','Image description',2)}
 </>
 if(section==='collection'){
  function updateTile(id:string,alt:string){
   const tiles=s.tiles.filter(t=>t.id!==product.id)
   if(id)tiles.push({id:product.id,image:id,alt})
   change({tiles})
  }
  return <>
   {text('collectionLabel','Eyebrow')}{text('collectionTitle','Section title',0,true)}{text('collectionNote','Caption after item count')}
   {choose('columns','Desktop columns',{'2':'Two','3':'Three','4':'Four'})}{choose('ratio','Tile proportions',{portrait:'Portrait',square:'Square'})}
   {toggle('showFilters','Show category filters')}{toggle('showNumbers','Number each product')}{text('cardAction','Product button',0,true)}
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
  <label className="se-field">Link spotlight to<select value={s.featureProduct} onChange={e=>{
   const id=e.target.value,p=products.find(x=>x.id===id)
   change({featureProduct:id,featureAlt:p?.title.slice(0,180)||'',featureCta:s.featureCta===defaultStyle.featureCta?(id?'Shop this item':'Shop the collection'):s.featureCta})
  }}>
   <option value="">Entire collection</option>
   {!featured&&s.featureProduct&&<option value={s.featureProduct}>{s.featureProduct==='bottle'?'Original bottle':'Item outside this preview'}</option>}
   {products.map(p=><option value={p.id} key={p.id}>{p.title}</option>)}
  </select></label>
  {!featured&&s.featureProduct&&!s.featureImage&&<small>Choose a product from this catalog or upload your own spotlight photo.</small>}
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
