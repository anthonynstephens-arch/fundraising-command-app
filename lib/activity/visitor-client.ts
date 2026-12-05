export function recordStoreVisit(kind:'view'|'action',path:string,detail=''){
 try{
  let visitor=sessionStorage.getItem('fc-store-visitor')
  if(!visitor){visitor=crypto.randomUUID();sessionStorage.setItem('fc-store-visitor',visitor)}
  const key='fc-store-last-view:'+path
  if(kind==='view'){const last=Number(sessionStorage.getItem(key)||0);if(Date.now()-last<1500)return;sessionStorage.setItem(key,String(Date.now()))}
  const params=new URLSearchParams(location.search),utm=Object.fromEntries(['utm_source','utm_medium','utm_campaign'].map(k=>[k,(params.get(k)||'').slice(0,120)]))
  void fetch('/api/activity/store-visit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,path,detail,visitorId:visitor,utm,client:{sessionId:visitor,width:innerWidth,height:innerHeight,screenWidth:screen.width,screenHeight:screen.height,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,touch:navigator.maxTouchPoints>0,referrer:document.referrer}}),keepalive:true}).catch(()=>{})
 }catch{ /* Browsing must work when session storage is unavailable. */ }
}
