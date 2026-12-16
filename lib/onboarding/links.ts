// Shared links identify a task. Authentication, organization, campaign and
// task visibility are all checked on arrival, including after sign-in.
export function partnerPath(org:string,step?:string,store?:string){
 const q=new URLSearchParams({org})
 if(step&&typeof step==='string'&&/^[\w-]{1,100}$/.test(step))q.set('step',step)
 if(store==='macac')q.set('store',store)
 return '/portal/onboarding?'+q
}
export function onboardingDestination(value:string,origin:string){
 try{
  const url=new URL(value,origin)
  if(url.origin!==origin||url.pathname!=='/portal/onboarding'||url.username||url.password)return null
  const org=url.searchParams.get('org')
  if(!org||!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(org))return null
  return partnerPath(org,url.searchParams.get('step')||'',url.searchParams.get('store')||'')
 }catch{return null}
}
