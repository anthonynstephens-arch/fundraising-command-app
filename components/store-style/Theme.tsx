'use client'

import {useId,useRef,useState} from 'react'
import {fonts,fontStack,ranges,themeColors,trackingValue,type FontKey,type StoreStyle} from '@/lib/store-style/model'
import './theme.css'

type Props={style:StoreStyle;change:(patch:Partial<StoreStyle>)=>void;manakoa:boolean}
type Palette=readonly [name:string,primary:string,accent:string,background:string]
const campus=[
 ['Great Lakes','#102449','#a8c4ee','#f4f5f7'],['Pine','#103e36','#ebd6a5','#faf9f4'],
 ['Oxblood','#531e33','#f1c5bc','#fff9f5'],['Graphite','#202226','#dededa','#f8f8f6'],
 ['Indigo','#2d2756','#d7ceff','#f7f6fc'],['Lake Erie','#084b64','#9ae1db','#f3f9fb']
] as const
const team=[
 ['Manakoa','#101014','#a99acd','#f5f3f7'],['Ultraviolet','#281a43','#d1baff','#f6f4fa'],
 ['Surf','#073c4b','#92e8d0','#f1f9f8'],['Cobalt','#11285b','#afcbff','#f5f8fd'],
 ['Lava','#271520','#ffab9d','#fcf7f6'],['Gold','#202027','#f3cd77','#faf9f5']
] as const
function palette([,primary,accent,background]:Palette){return {primary,accent,background}}
function look(name:string,colors:Palette,
 [headingFont,accentFont,bodyFont,labelFont]:[FontKey,FontKey,FontKey,FontKey],
 [headingTracking,accentTracking,bodyTracking,labelTracking]:[number,number,number,number],
 spacing:StoreStyle['spacing'],corners:StoreStyle['corners']){
 const patch={...palette(colors),font:'classic' as const,headingFont,accentFont,bodyFont,labelFont,
  headingTracking,accentTracking,bodyTracking,labelTracking,spacing,corners}
 return {name,patch}
}
// A look only touches brand settings. Apply it as one undoable edit.
const campusLooks=[
 look('Lakeside',campus[0],['manrope','playfair','dm','manrope'],[-45,-25,0,145],'standard','soft'),
 look('Ivy Hall',campus[1],['playfair','lora','source','dm'],[-25,-20,0,155],'airy','sharp'),
 look('Alumni',campus[2],['fraunces','source','dm','montserrat'],[-30,-15,0,130],'standard','round'),
 look('Monograph',campus[3],['source','source','manrope','manrope'],[-25,-10,5,160],'airy','sharp'),
 look('Symposium',campus[4],['montserrat','dm','dm','montserrat'],[-40,-30,0,100],'compact','soft'),
 look('Blue Hour',campus[5],['dm','lora','manrope','dm'],[-35,-15,0,120],'standard','round')
]
const teamLooks=[
 look('Game Day',team[0],['barlow','barlow','dm','montserrat'],[-10,0,0,125],'standard','sharp'),
 look('Home Court',team[1],['montserrat','oswald','manrope','barlow'],[-45,10,0,110],'compact','soft'),
 look('High Tide',team[2],['oswald','oswald','dm','manrope'],[5,15,0,160],'airy','sharp'),
 look('Varsity',team[3],['manrope','barlow','manrope','oswald'],[-40,5,0,130],'standard','soft'),
 look('Overtime',team[4],['barlow','montserrat','dm','montserrat'],[10,-35,5,110],'compact','sharp'),
 look('All Star',team[5],['oswald','source','manrope','barlow'],[10,-15,0,160],'airy','round')
]
const roles=[
 ['Headings','headingFont','headingTracking'],['Accent lines','accentFont','accentTracking'],
 ['Body text','bodyFont','bodyTracking'],['Labels','labelFont','labelTracking']
] as const
const fontKeys=Object.keys(fonts) as FontKey[]
function typeDefaults(font:StoreStyle['font']){
 return {font,headingFont:'default',accentFont:'default',bodyFont:'default',labelFont:'default',
  headingTracking:'auto',accentTracking:'auto',bodyTracking:'auto',labelTracking:'auto'} as const
}
function Looks({style,change,manakoa}:Props){
 return <>
  <div className="se-theme-intro">
   <h3>Top picks for {manakoa?'Play Manakoa':'MACAC'}</h3>
   <small>Try a full look with coordinated fonts, colors, spacing and corners. Your photos and text stay in place.</small>
  </div>
  <div className="se-looks">{(manakoa?teamLooks:campusLooks).map(({name,patch:p})=>{
   const selected=(Object.keys(p) as (keyof typeof p)[]).every(k=>p[k]===style[k])
   return <button key={name} type="button" aria-label={'Apply '+name+' look'} aria-pressed={selected}
    title={[name,fonts[p.headingFont],fonts[p.accentFont],fonts[p.bodyFont]].join(' · ')} onClick={()=>change(p)}>
    <span className="se-look-sample" style={{background:p.primary}} aria-hidden="true">
     <span style={{fontFamily:fontStack(p.headingFont),letterSpacing:trackingValue(p.headingTracking)}}>{manakoa?'TEAM':'College'}</span>
     <span style={{fontFamily:fontStack(p.accentFont),letterSpacing:trackingValue(p.accentTracking),color:p.accent,
      fontStyle:manakoa?'normal':'italic',fontWeight:manakoa?800:400}}>{manakoa?'SPIRIT':'spirit.'}</span>
    </span>
    <span className="se-look-name">{name}{selected&&<span aria-hidden="true">✓</span>}</span>
   </button>
  })}</div>
  <small>Fine-tune any look under Fonts, Colors or Layout.</small>
 </>
}
function TypeControl({style:s,change,manakoa,role,open,toggle}:Props&{
 role:typeof roles[number];open:boolean;toggle:()=>void
}){
 const [label,key,tracking]=role
 const name=useId(),trigger=useRef<HTMLButtonElement>(null)
 const [lo,hi]=ranges[tracking]
 const amount=s[tracking]
 const value=amount==='auto'?'Auto':(amount>0?'+':'')+amount/10+'%'
 const base=key==='bodyFont'?0:key==='labelFont'?180:manakoa||s.font==='modern'?-60:s.font==='serif'?-40:-50
 const picks=Array.from(new Set((manakoa?teamLooks:campusLooks).map(l=>l.patch[key]))).slice(0,3)
 const close=()=>{toggle();trigger.current?.focus()}
 function sample(k:FontKey){
  const accent=key==='accentFont',title=key==='headingFont'||accent
  let inherited:FontKey='arial'
  if(title&&!manakoa){
   if(s.font==='modern')inherited='system'
   else if(accent||s.font==='serif')inherited='georgia'
  }
  let weight=key==='labelFont'?600:400
  if(manakoa&&title)weight=800
  else if(key==='headingFont')weight=k==='default'?{classic:500,serif:400,modern:650}[s.font]:800
  return {
   fontFamily:fontStack(k==='default'?inherited:k),
   fontStyle:accent&&!manakoa?'italic':'normal',
   fontWeight:weight
  }
 }
 function options(title:string,keys:FontKey[]){
  return <div><h3>{title}</h3>
   <div className="se-font-options">{keys.map(k=><button key={k} type="button" aria-pressed={s[key]===k}
    aria-label={fonts[k]+' for '+label.toLowerCase()} onClick={()=>{change({[key]:k});close()}}>
    <span aria-hidden="true" style={sample(k)}>Aa</span>{fonts[k]}
   </button>)}</div>
  </div>
 }
 return <div className="se-type">
  <strong>{label}</strong>
  <button type="button" className="se-font-button" ref={trigger} onClick={toggle}
    aria-label={label+' font, '+fonts[s[key]]} aria-expanded={open} aria-controls={open?name:undefined}>
   <span style={{...sample(s[key]),letterSpacing:trackingValue(amount)}} aria-hidden="true">Aa</span>
   {fonts[s[key]]}
   <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
  </button>
  {open&&<div id={name} className="se-font-picker" onKeyDown={e=>{if(e.key==='Escape')close()}}>
   {options('Suggested',picks)}
   {options('More fonts',fontKeys.filter(k=>!picks.includes(k)))}
  </div>}
  <div className="se-line">
   <label htmlFor={name+'-spacing'}>Letter spacing</label>
   <output htmlFor={name+'-spacing'}>{value}</output>
   <button className="se-link" aria-label={'Reset '+label.toLowerCase()+' letter spacing'} type="button"
    disabled={amount==='auto'} onClick={()=>change({[tracking]:'auto'})}>Reset</button>
  </div>
  <label className="se-field">
   <input id={name+'-spacing'} type="range" aria-label={label+' letter spacing'} min={lo} max={hi} step={5}
    aria-valuetext={value} value={amount==='auto'?base:amount} onChange={e=>change({[tracking]:e.target.valueAsNumber})}/>
  </label>
 </div>
}
function Typography(props:Props){
 const [active,setActive]=useState('')
 const {style:s,change,manakoa}=props
 const inherited=roles.every(([,key,tracking])=>s[key]==='default'&&s[tracking]==='auto')
 return <>
  {roles.map(role=><TypeControl {...props} role={role} key={role[1]} open={active===role[1]}
   toggle={()=>setActive(active===role[1]?'':role[1])}/>)}
  {manakoa?<button type="button" className="se-link" disabled={inherited} onClick={()=>change(typeDefaults('classic'))}>Restore original fonts and letter spacing</button>:
   <label className="se-field">Original font pairings
    <select value={inherited?s.font:'custom'} onChange={e=>change(typeDefaults(e.target.value as StoreStyle['font']))}>
     <option value="custom" disabled>Custom</option><option value="classic">Classic · Sans + italic serif</option>
     <option value="serif">Editorial · Serif titles</option><option value="modern">Modern · Clean sans</option>
    </select>
    <small>Choosing a pairing resets all fonts and letter spacing.</small>
   </label>}
 </>
}
function Color({label,value,set}:{label:string;value:string;set:(v:string)=>void}){
 const [entry,edit]=useState<string|null>(null)
 return <div className="se-color"><label><input aria-label={label+' color picker'} type="color" value={value} onChange={e=>{edit(null);set(e.target.value)}}/>{label}</label>
  <input aria-label={label+' hex'} type="text" value={entry??value} spellCheck={false} maxLength={7} onFocus={e=>e.target.select()} onChange={e=>{
   const v=e.target.value;edit(v);if(/^#?[0-9a-fA-F]{6}$/.test(v))set('#'+v.replace('#','').toLowerCase())
  }} onBlur={()=>edit(null)}/></div>
}
function Colors({style:s,change,manakoa}:Props){
 const adjusted=themeColors(s)
 return <>
  <div className="se-presets">{(manakoa?team:campus).map(row=>{
   const [name,primary,accent,background]=row
   return <button key={name} type="button" aria-pressed={s.primary===primary&&s.accent===accent&&s.background===background} onClick={()=>change(palette(row))}>
    <span>{[primary,accent,background].map(c=><i key={c} style={{background:c}}/>)}</span>{name}
   </button>
  })}</div>
  <h3>Custom palette</h3>
  <div className="se-colors">{(['primary','accent','background'] as const).map((key,i)=><Color key={key} label={['Brand','Accent','Page'][i]} value={s[key]} set={v=>change({[key]:v})}/>)}</div>
  <small>We adjust shades for readable text. The preview shows the final colors.</small>
  <div className="se-final">{[adjusted.primary,adjusted.accent,adjusted.background].map((c,i)=><span key={i} style={{background:c,color:i?adjusted.primary:'#fff'}}>{c}</span>)}</div>
 </>
}
function Layout({style,change}:Props){
 return <>
  <label className="se-field">Section spacing
   <select value={style.spacing} onChange={e=>change({spacing:e.target.value as StoreStyle['spacing']})}>
    <option value="compact">Compact</option><option value="standard">Balanced</option><option value="airy">Spacious</option>
   </select>
  </label>
  <label className="se-field">Button and card corners
   <select value={style.corners} onChange={e=>change({corners:e.target.value as StoreStyle['corners']})}>
    <option value="sharp">Square</option><option value="soft">Soft</option><option value="round">Rounded</option>
   </select>
  </label>
 </>
}
const panels={Looks,Fonts:Typography,Colors,Layout}
export default function Theme(props:Props){
 const [mode,setMode]=useState<keyof typeof panels>('Looks')
 const Panel=panels[mode]
 return <>
  <div className="se-segment se-theme-nav" role="group" aria-label="Design settings">
   {(Object.keys(panels) as (keyof typeof panels)[]).map(key=><button type="button" key={key}
    aria-pressed={key===mode} onClick={()=>setMode(key)}>{key}</button>)}
  </div>
  <Panel {...props}/>
 </>
}
