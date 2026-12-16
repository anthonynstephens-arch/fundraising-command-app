'use client'
import Link from 'next/link'
import {useEffect,useState} from 'react'
import {createPortalPoll} from '@/lib/portal/polling'
import {useDialogAccessibility} from '@/components/public/useDialogAccessibility'
type Item={id:string;title:string;body:string;href:string;created_at:string}
const watchInbox=createPortalPoll('/api/portal/notifications','fc-notifications-changed',60000,data=>{
 if(!Array.isArray(data?.events)||!Number.isSafeInteger(data.unread)||data.unread<0)throw Error()
 return {events:data.events as Item[],unread:data.unread as number}
})
type InboxProps={organizationId:string;settingsHref?:string}
export default function NotificationInbox(props:InboxProps){
 return <Inbox key={props.organizationId} {...props}/>
}
function Inbox({organizationId,settingsHref}:InboxProps){
 const [marking,setMarking]=useState(false)
 const [items,setItems]=useState<Item[]>([]),[unread,setUnread]=useState(0),[open,setOpen]=useState(false),[error,setError]=useState('')
 const ref=useDialogAccessibility<HTMLElement>(open,()=>setOpen(false))
 useEffect(()=>watchInbox(organizationId,update=>{
  if('value' in update){
   setItems(update.value.events);setUnread(update.value.unread);setError('')
  }else{
   if(update.error==='denied'){setItems([]);setUnread(0)}
   setError('Notifications could not be loaded.')
  }
 }),[organizationId])
 async function markRead(){
  if(marking)return
  setMarking(true)
  try{
   const r=await fetch('/api/portal/preferences',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({organizationId,markNotificationsRead:true})})
   if(!r.ok)throw Error()
   setUnread(0)
   window.dispatchEvent(new CustomEvent('fc-notifications-changed',{detail:{organizationId}}))
  }catch{setError('Could not mark notifications read.')}
  finally{setMarking(false)}
 }
 return <><button type="button" className="fc-notification-bell" onClick={()=>setOpen(true)} aria-label={'Notifications'+(unread?', '+unread+' unread':'')}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M9 21h6"/></svg>{unread>0&&<b>{unread>9?'9+':unread}</b>}</button>{open&&<div className="fc-inbox-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false)}}><section ref={ref} role="dialog" aria-modal="true" aria-labelledby="fc-inbox-title" className="fc-inbox"><header><h2 id="fc-inbox-title">Notifications</h2><button type="button" aria-label="Close notifications" onClick={()=>setOpen(false)}>×</button></header><button type="button" onClick={markRead} disabled={marking}>Mark all read</button>{error&&<p role="alert">{error}</p>}<div className="fc-inbox-list">{items.length?items.map(e=><Link href={e.href} key={e.id} onClick={()=>setOpen(false)}><strong>{e.title}</strong><p>{e.body}</p><small>{new Date(e.created_at).toLocaleString()}</small></Link>):<p>No notifications yet. New campaign activity will appear here.</p>}</div><Link href={settingsHref||'/portal/notifications?org='+encodeURIComponent(organizationId)} onClick={()=>setOpen(false)}>Notification settings →</Link></section></div>}</>
}
