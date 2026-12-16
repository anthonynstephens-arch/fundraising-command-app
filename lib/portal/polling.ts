// Each mounted group (including the mobile and desktop bells) shares one read.
// There is no persisted cache. The last subscriber cancels and drops the feed.
type Update<T> = {value:T} | {error:'denied'|'temporary'}
type Listener<T> = (update:Update<T>)=>void

export function createPortalPoll<T>(
  endpoint:string, changedEvent:string, intervalMs:number, parse:(data:any)=>T
) {
  // A client-side page change can remount the bell before a rate limit expires.
  // Retain only the deadline across mounts, never the response or notification data.
  const retryAt=new Map<string,number>()
  function start(organizationId:string, seeded:boolean){
    for(const [id,until] of retryAt)if(until<=Date.now())retryAt.delete(id)
    const listeners=new Set<Listener<T>>()
    const url=endpoint+'?organizationId='+encodeURIComponent(organizationId)
    let latest:Update<T>|undefined
    let timer:number|undefined, active:AbortController|undefined
    let stopped=false, invalidated=false, nextDue=0
    function emit(update:Update<T>){
      latest=update
      for(const listener of listeners)listener(update)
    }
    function pause(){
      window.clearTimeout(timer)
      active?.abort()
      active=undefined
    }
    function stop(){
      stopped=true
      pause()
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('focus',focus)
      window.removeEventListener(changedEvent,changed)
    }
    function schedule(){
      nextDue=retryAt.get(organizationId)??(Date.now()+intervalMs)
      if(!stopped&&!document.hidden){
        const wait=Math.min(2147483647,Math.max(0,nextDue-Date.now()))
        timer=window.setTimeout(read,wait)
      }
    }
    async function read(){
      if(stopped||document.hidden||active)return
      window.clearTimeout(timer)
      if((retryAt.get(organizationId)??0)>Date.now()){schedule();return}
      retryAt.delete(organizationId)
      const controller=new AbortController()
      active=controller
      invalidated=false
      const timeout=window.setTimeout(()=>controller.abort(),20000)
      try{
        const response=await fetch(url,{cache:'no-store',signal:controller.signal})
        if(active!==controller)return
        if(response.status===401||response.status===403){
          stop()
          emit({error:'denied'})
          return
        }
        if(response.status===429||response.status===503){
          const header=response.headers?.get('Retry-After')?.trim()||''
          if(header||response.status===429){
            const now=Date.now()
            const due=/^\d+$/.test(header)?now+Number(header)*1000:Date.parse(header)
            retryAt.set(organizationId,Number.isSafeInteger(due)&&due>now?due:now+intervalMs)
          }
        }
        if(!response.ok)throw Error()
        const value=parse(await response.json())
        if(active===controller&&!invalidated)emit({value})
      }catch{
        if(active===controller&&!invalidated)emit({error:'temporary'})
      }finally{
        window.clearTimeout(timeout)
        if(active===controller){
          active=undefined
          if(invalidated)void read()
          else schedule()
        }
      }
    }
    function changed(event:Event){
      const target=(event as CustomEvent).detail?.organizationId
      if(target&&target!==organizationId)return
      // Multiple changes during one request need just one fresh follow-up.
      if(active)invalidated=true
      else void read()
    }
    function focus(){
      if(Date.now()>=nextDue)void read()
    }
    function visibility(){
      if(document.hidden)pause()
      else void read()
    }
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('focus',focus)
    window.addEventListener(changedEvent,changed)
    if(seeded)schedule()
    else void read()
    return {listeners,stop,get latest(){return latest}}
  }
  const feeds=new Map<string,ReturnType<typeof start>>()
  return (organizationId:string,listener:Listener<T>,seeded=false)=>{
    if(!organizationId)return ()=>{}
    const feed=feeds.get(organizationId)??start(organizationId,seeded)
    feeds.set(organizationId,feed)
    feed.listeners.add(listener)
    if(feed.latest)listener(feed.latest)
    return ()=>{
      feed.listeners.delete(listener)
      if(!feed.listeners.size && feeds.get(organizationId)===feed){
        feed.stop()
        feeds.delete(organizationId)
      }
    }
  }
}
