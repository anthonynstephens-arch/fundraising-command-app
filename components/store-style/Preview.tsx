'use client'
import {useEffect,useRef,useState,type ComponentProps} from 'react'
import {createPortal} from 'react-dom'
import type {ClubAvailability,StorePage} from '@/lib/store-style/model'
import {ManakoaStorefront} from '@/components/storefront/ManakoaStorefront'
import {MacacStorefront} from '@/components/storefront/MacacStorefront'

type Props=ComponentProps<typeof MacacStorefront>&{
 page:StorePage;clubs?:ClubAvailability; mobile:boolean;inspect:boolean;focus:{id:string};select:(id:string)=>void
}
// A real viewport lets media queries, picture sources and viewport-sized text
// respond exactly as they do in the store. Only styles and React content enter it.
const frameShell='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="studio-root"></div></body></html>'
export default function Preview({page,clubs,mobile,inspect,focus,select,...props}:Props){
 const container=useRef<HTMLDivElement>(null)
 const frameRef=useRef<HTMLIFrameElement>(null)
 const [target,setTarget]=useState<HTMLElement|null>(null)
 const [size,setSize]=useState({width:0,height:0})
 const width=mobile?390:Math.max(1280,size.width)
 const scale=Math.min(1,size.width/width)
 const height=Math.max(1,Math.floor(size.height/(scale||1)))
 useEffect(()=>{
  // A server-rendered srcdoc may already be loaded before hydration.
  if(frameRef.current)mount(frameRef.current)
  const el=container.current!
  const update=()=>setSize({width:el.clientWidth,height:el.clientHeight})
  const observer=new ResizeObserver(update)
  observer.observe(el);update()
  return ()=>observer.disconnect()
 },[])
 function mount(frame:HTMLIFrameElement){
  const doc=frame.contentDocument
  const root=doc?.getElementById('studio-root')
  if(!doc||!root||doc.head.querySelector('[data-studio-css]'))return
  document.querySelectorAll<HTMLStyleElement|HTMLLinkElement>('link[rel="stylesheet"],style').forEach(el=>{
   const copy=el.cloneNode(true) as HTMLStyleElement|HTMLLinkElement
   if(el instanceof HTMLLinkElement)(copy as HTMLLinkElement).href=el.href
   doc.head.appendChild(copy)
  })
  const extra=doc.createElement('style')
  extra.setAttribute('data-studio-css','')
  extra.textContent='html{scrollbar-width:thin}body{margin:0}html[data-inspect="true"] [data-block]{cursor:pointer}html[data-inspect="true"] [data-block]:hover{outline:3px solid #4989de;outline-offset:-3px}'
  doc.head.appendChild(extra);setTarget(root)
 }
 useEffect(()=>{
  if(!target)return
  const doc=target.ownerDocument
  doc.documentElement.dataset.inspect=String(inspect)
  const hit=(e:MouseEvent)=>{
   const el=e.target as Element
   if(!inspect||el.closest('a[href^="#"],.macac-filters'))return
   const id=el.closest('[data-block]')?.getAttribute('data-block')
   if(id)select(id)
  }
  doc.addEventListener('click',hit)
  return ()=>doc.removeEventListener('click',hit)
 },[target,inspect,select])
 useEffect(()=>{
  if(!target)return
  const win=target.ownerDocument.defaultView
  const scroll=()=>{
   if(!win)return
   if(!focus.id||focus.id==='header'||focus.id==='theme')win.scrollTo(0,0)
   const block=Array.from(target.querySelectorAll<HTMLElement>('[data-block]')).find(el=>el.dataset.block===focus.id)
   if(block)win.scrollTo(0,Math.max(0,block.getBoundingClientRect().top+win.scrollY-12))
  }
  const id=requestAnimationFrame(scroll)
  return ()=>cancelAnimationFrame(id)
 },[target,focus,mobile,width])
 return <div className="se-viewport" ref={container}>
  <div className="se-screen" style={{width:width*scale,height:height*scale}}>
   <iframe ref={frameRef} title="Storefront preview" srcDoc={frameShell} onLoad={e=>mount(e.currentTarget)}
    style={{width,height,transform:'scale('+scale+')'}}/>
  </div>
  {target&&createPortal(page==='macac'?<MacacStorefront {...props} preview/>:
    props.style&&<ManakoaStorefront page={page} clubs={clubs} campaign={props.campaign} showDesigner={props.showDesigner}
      style={props.style} images={props.images||{}} preview/>,target)}
 </div>
}
