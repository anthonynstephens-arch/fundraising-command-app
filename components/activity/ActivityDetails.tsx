export default function ActivityDetails({meta}:{meta:any}){
 if(!meta||!Object.keys(meta).length)return <span>Not recorded for this older event</span>
 const location=[meta.city,meta.region,meta.country].filter(Boolean).join(', ')
 return <div style={{display:'grid',gap:5,fontSize:13,minWidth:180}}>
 <strong>{[meta.device,meta.os,meta.os_version].filter(Boolean).join(' · ')}</strong>
 <span>{[meta.browser,meta.browser_version].filter(Boolean).join(' ')||'Browser unavailable'}</span>
 <code>{meta.ip||'IP unavailable'}</code><span>{location?location+' (approx.)':'Location unavailable'}</span>
 <details><summary>More details</summary><dl style={{overflowWrap:'anywhere'}}>{Object.entries({Timezone:meta.timezone||meta.browser_timezone,Language:meta.language,Viewport:meta.viewport_width?`${meta.viewport_width} × ${meta.viewport_height}`:null,Screen:meta.screen_width?`${meta.screen_width} × ${meta.screen_height}`:null,Referrer:meta.referrer,Session:meta.session_id,'Request ID':meta.request_id,'User agent':meta.user_agent}).filter(([,v])=>v).map(([k,v])=><div key={k}><dt style={{fontWeight:600,marginTop:8}}>{k}</dt><dd style={{margin:0}}>{String(v)}</dd></div>)}</dl></details></div>
}
