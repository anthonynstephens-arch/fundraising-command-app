import {safePublicUrl} from '@/lib/marketing/studio'
import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"

export async function GET(req:Request,{params}:{params:Promise<{code:string}>}){
  const {code}=await params
  const db=createAdminClient()
  const {data:link}=await db.from("marketing_tracking_links").select("id,campaign_id,channel,target_url,enabled").eq("code",code).maybeSingle()
  if(!link) return NextResponse.redirect(new URL("/",req.url))
  if(link.enabled===false)return new NextResponse('This campaign link is no longer active.',{status:410,headers:{'Cache-Control':'no-store'}})
  let target:string;try{target=safePublicUrl(link.target_url)}catch{return new NextResponse('This link is unavailable.',{status:410})}
  try{await db.from("marketing_clicks").insert({
    tracking_link_id:link.id,
    campaign_id:link.campaign_id,
    channel:link.channel,
    user_agent:req.headers.get("user-agent")?.slice(0,1000)||null
  })}catch{console.error('Short-link click could not be recorded')}
  return NextResponse.redirect(target,{status:307,headers:{'Cache-Control':'no-store'}})
}
