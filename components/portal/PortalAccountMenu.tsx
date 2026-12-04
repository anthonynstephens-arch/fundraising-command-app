'use client'
import {useEffect,useRef,useState} from 'react'
export default function PortalAccountMenu({name,identity,onSignOut}:{name:string;identity:string;onSignOut:()=>Promise<void>}){
 const [open,setOpen]=useState(false)
 const ref=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
   if(!open)return
   function outside(event:PointerEvent){if(!ref.current?.contains(event.target as Node))setOpen(false)}
   function escape(event:KeyboardEvent){if(event.key==='Escape'){setOpen(false);button.current?.focus()}}
   document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape)
   return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[open])
 const initials=identity.includes('@')?name.slice(0,2):identity.trim().split(/\s+/).map(n=>n[0]).join('').slice(0,2)
 return <div className="partner-account" ref={ref}><button ref={button} className="partner-account-toggle" type="button" aria-label={name+' account options'} aria-expanded={open} aria-controls="partner-account-options" onClick={()=>setOpen(!open)}>{(initials.length===1?name.slice(0,2):initials).toUpperCase()}</button>{open&&<div className="partner-account-options" id="partner-account-options"><strong>{name}</strong><span>{identity}</span><button type="button" onClick={()=>void onSignOut()}>Sign out</button></div>}</div>
}
