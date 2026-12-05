import {storeVisitScope} from './store-visitors'
import {recordStoreVisit} from './visitor-client'
export function recordActivity(kind:'page_view'|'download'|'request',detail='',path=location.pathname) {
  if(storeVisitScope(path)){recordStoreVisit(kind==='page_view'?'view':'action',path,detail);return}
  const params=new URLSearchParams(location.search)
  const scope=document.querySelector('[data-activity-organization]')
  const organizationId=params.get('org')||scope?.getAttribute('data-activity-organization')||null
  if(organizationId&&!params.get('org'))params.set('org',organizationId)
  const campaign=scope?.getAttribute('data-activity-campaign');if(campaign&&!params.get('campaign'))params.set('campaign',campaign)
  const context=['org','campaign'].map(k=>params.get(k)?`${k}=${params.get(k)}`:'').filter(Boolean).join(' ')
  let sessionId='';try{sessionId=sessionStorage.getItem('fc-activity-session')||crypto.randomUUID();sessionStorage.setItem('fc-activity-session',sessionId)}catch{}
  const client={sessionId,width:innerWidth,height:innerHeight,screenWidth:screen.width,screenHeight:screen.height,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,touch:navigator.maxTouchPoints>0,referrer:document.referrer}
  void fetch('/api/activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,detail,path,context,client,organizationId}),keepalive:true}).catch(()=>{})
}
