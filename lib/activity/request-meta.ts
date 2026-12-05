import {isIP} from 'node:net'
type HeaderSource={get(name:string):string|null}
const clean=(value:unknown,max=200)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,max):null
function decoded(value:string|null){try{return value?clean(decodeURIComponent(value)):null}catch{return clean(value)}}
export function requestMetadata(headers:HeaderSource,client:any={}){
 const ua=clean(headers.get('user-agent'),1000)||''
 const rules:[string,RegExp][]=[['Edge',/(?:Edg|EdgiOS|EdgA)\/([\d.]+)/],['Opera',/(?:OPR|OPiOS)\/([\d.]+)/],['Samsung Internet',/SamsungBrowser\/([\d.]+)/],['Firefox',/(?:Firefox|FxiOS)\/([\d.]+)/],['Chrome',/(?:Chrome|CriOS)\/([\d.]+)/],['Safari',/Version\/([\d.]+).*Safari/]]
 const browser=rules.find(([,regex])=>regex.test(ua)),version=browser?.[1].exec(ua)?.[1]||null
 let os:string|null=null,osVersion:string|null=null
 for(const [name,regex] of [['Windows',/Windows NT ([\d.]+)/],['iOS',/(?:CPU (?:iPhone )?OS|iPhone OS) ([\d_]+)/],['Android',/Android ([\d.]+)/],['macOS',/Mac OS X ([\d_]+)/],['ChromeOS',/CrOS [^ ]+ ([\d.]+)/],['Linux',/Linux/]] as [string,RegExp][]){const match=regex.exec(ua);if(match){os=name;osVersion=match[1]?.replaceAll('_','.')||null;break}}
 const bot=/bot\b|crawler|spider|facebookexternalhit|preview/i.test(ua)
 const device=bot?'Bot':/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)?'Tablet':/Mobi|iPhone|iPod/i.test(ua)||headers.get('sec-ch-ua-mobile')==='?1'?'Mobile':ua?'Desktop':'Unknown'
 const deployed=process.env.VERCEL==='1'
 const candidate=deployed?(headers.get('x-vercel-forwarded-for')||headers.get('x-forwarded-for')||'').split(',')[0].trim():''
 const ref=clean(client?.referrer||headers.get('referer'),1000)
 let referrer:string|null=null;try{if(ref){const u=new URL(ref);if(['https:','http:'].includes(u.protocol))referrer=u.origin+u.pathname}}catch{}
 const dimension=(value:unknown)=>Number.isInteger(value)&&Number(value)>0&&Number(value)<=20000?Number(value):null
 return {ip:isIP(candidate)?candidate:null,location_source:deployed?'IP estimate':null,city:deployed?decoded(headers.get('x-vercel-ip-city')):null,region:deployed?clean(headers.get('x-vercel-ip-country-region'),10):null,country:deployed?clean(headers.get('x-vercel-ip-country'),3):null,timezone:deployed?clean(headers.get('x-vercel-ip-timezone'),80):null,device,browser:browser?.[0]||null,browser_version:version,os,os_version:osVersion,user_agent:ua||null,language:clean(headers.get('accept-language'),150),referrer,request_id:clean(headers.get('x-vercel-id'),150),session_id:typeof client?.sessionId==='string'&&/^[a-f0-9-]{36}$/i.test(client.sessionId)?client.sessionId:null,viewport_width:dimension(client?.width),viewport_height:dimension(client?.height),screen_width:dimension(client?.screenWidth),screen_height:dimension(client?.screenHeight),browser_timezone:clean(client?.timezone,80),touch:typeof client?.touch==='boolean'?client.touch:null}
}
