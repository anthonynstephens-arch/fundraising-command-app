'use client'
import {useEffect,useRef,useState} from 'react'
import {useRouter} from 'next/navigation'
import {RequestBadge,useAccessRequestCount} from './AccessRequestNotice'
import './access-center.css'
export const accessTabs=[['visitors','Visitor tracking','◎'],['users','User tracking','♙'],['control','Access control','⚙'],['requests','Access requests','↗']] as const
export default function AccessCenterTabs({organizationId,pending,canTrack,initialTab,children}:{organizationId:string;pending:number;canTrack:boolean;initialTab?:string;children:React.ReactNode[]}){
 const visible=accessTabs.filter(([id])=>canTrack||id==='control')
 const [active,setActive]=useState(visible.some(([id])=>id===initialTab)?initialTab!:'control')
 useEffect(()=>{if(visible.some(([id])=>id===initialTab))setActive(initialTab!)},[initialTab,canTrack])
 const router=useRouter(),count=useAccessRequestCount(organizationId,pending,canTrack)
 const refreshing=useRef('')
 useEffect(()=>{
  if(count===null||count===pending){refreshing.current='';return}
  const change=organizationId+':'+pending+':'+count
  if(refreshing.current!==change){refreshing.current=change;router.refresh()}
 },[organizationId,count,pending,router])
 function choose(id:string){setActive(id);const url=new URL(window.location.href);url.searchParams.set('tab',id);window.history.replaceState(null,'',url)}
 return <div className="access-center"><div className="access-tabs" role="tablist" aria-label="Users and access sections">{visible.map(([id,label,icon])=><button key={id} id={'access-tab-'+id} type="button" role="tab" aria-selected={active===id} aria-controls={'access-panel-'+id} tabIndex={active===id?0:-1} onClick={()=>choose(id)} onKeyDown={event=>{const i=visible.findIndex(([key])=>key===id);const next=event.key==='ArrowRight'?visible[(i+1)%visible.length]:event.key==='ArrowLeft'?visible[(i-1+visible.length)%visible.length]:event.key==='Home'?visible[0]:event.key==='End'?visible.at(-1):null;if(next){event.preventDefault();choose(next[0]);document.getElementById('access-tab-'+next[0])?.focus()}}}><span aria-hidden="true">{icon}</span>{label}{id==='requests'&&<RequestBadge count={count||0}/>}</button>)}</div>{accessTabs.map(([id],i)=>visible.some(([key])=>key===id)&&<section key={id} role="tabpanel" id={'access-panel-'+id} aria-labelledby={'access-tab-'+id} hidden={active!==id} tabIndex={0}>{children[i]}</section>)}</div>
}
