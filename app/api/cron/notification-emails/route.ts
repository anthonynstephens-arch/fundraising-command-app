import {NextResponse} from 'next/server'
import {timingSafeEqual} from 'node:crypto'
import {deliverNotificationEmails} from '@/lib/portal/notification-email'
import {createAdminClient} from '@/lib/supabase/admin'
import {emailTransport,emailSender,sendTrackedEmail} from '@/lib/portal/email-transport'
export const maxDuration=60
export async function GET(request:Request){
 if(!process.env.CRON_SECRET||request.headers.get('authorization')!==`Bearer ${process.env.CRON_SECRET}`)return NextResponse.json({error:'Unauthorized'},{status:401})
 try{
   const result=await deliverNotificationEmails()
   await dispatchPoints()
   return NextResponse.json(result)
 }catch{return NextResponse.json({error:'Email dispatch failed.'},{status:503})}
}
// Database scheduler uses the same protected dispatch credential as device alerts.
export async function POST(request:Request){
 const supplied=request.headers.get('x-dispatch-token')||''
 if(!supplied)return NextResponse.json({error:'Unauthorized'},{status:401})
 const {data:config}=await createAdminClient().from('portal_push_config').select('dispatch_token').eq('id',true).single()
 const expected=config?.dispatch_token||''
 if(!expected||Buffer.byteLength(supplied)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return NextResponse.json({error:'Unauthorized'},{status:401})
 try{
  const body=await request.json().catch(()=>({}))
  if(body.checkConnection===true){const transport=emailTransport();try{await transport.verify();return NextResponse.json({ok:true,connected:true})}finally{transport.close()}}
  return NextResponse.json(await deliverNotificationEmails())
 }catch{return NextResponse.json({error:'Email dispatch failed.'},{status:503})}
}

async function dispatchPoints(){
 const db=createAdminClient()
 const start=Date.now()
 for(let i=0;i<12&&Date.now()-start<15000;i++){
  const {data,error}=await db.rpc('mk_next_mail')
  if(error)throw error
  const m=data?.[0]
  if(!m)return
  const to=String(m.recipient||'').trim()
  const valid=/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(to)
  const club=m.club==='manakoa-volleyball'?'Volleyball':'Flag Football'
  const unit=String(m.unit).replace(/[\r\n]/g,' ')
  const subject='Manakoa '+club+' | '+Number(m.qty).toLocaleString('en-US')+' '+unit+' '+m.mode
  const balance=Number(m.total).toLocaleString('en-US')+' '+unit
  const esc=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  let state='sent'
  try{
   if(!valid)throw Error()
   const {from,replyTo}=emailSender()
   await sendTrackedEmail(db,'Manakoa rewards',{from,replyTo,to,subject,messageId:'<mk-'+m.mid+'@detroitdecalandapparel.com>',
    text:subject+'\nCurrent balance: '+balance+'\nSign in to the Manakoa '+club+' store to view rewards.',
    html:'<div style="max-width:480px;margin:auto;font:16px Arial;color:#132442"><div style="background:#122140;color:white;padding:20px"><b>PLAY MANAKOA · '+club+'</b></div><div style="padding:24px;background:#f3f7fc"><h2>+'+Number(m.qty)+' '+esc(unit)+' '+m.mode+'</h2><p>Current balance <b>'+esc(balance)+'</b></p>Sign in to the Manakoa '+club+' store to view rewards.</div></div>'})
  }catch{state=valid&&m.attempt<5?'pending':'failed'}
  const saved=await db.from('mk_point_mail').update({state}).eq('id',m.mid).eq('tries',m.attempt)
  if(saved.error)throw saved.error
 }
}
