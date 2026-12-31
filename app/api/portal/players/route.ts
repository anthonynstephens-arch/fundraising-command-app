import {NextResponse} from 'next/server'
import sharp from 'sharp'
import {randomUUID} from 'node:crypto'
import {authorizeCampaignAdministration} from '@/lib/portal/authorize-campaign'
import {stores,plan} from '@/lib/manakoa/server'
import {clean,family,valid,type Player} from '@/lib/manakoa/players'
const fail=(error:string,status=400)=>NextResponse.json({error},{status})
export async function POST(req:Request){
 try{
  const url=new URL(req.url)
  if(req.headers.get('origin')!==url.origin)return fail('Open the admin portal.',403)
  const store=url.searchParams.get('store')||'',org=url.searchParams.get('org')||''
  const a=await authorizeCampaignAdministration(store,org)
  if(!a.ok)return fail(a.error,a.status)
  const db=a.db
  if(!stores.includes(a.campaign.slug)||!(await db.from('organizations').select('id').eq('id',org).eq('slug','play-manakoa').eq('is_active',true).maybeSingle()).data)return fail('Access denied',403)
  const art=db.storage.from('mk-private-art')
  const library=(path:unknown):path is string=>typeof path==='string'&&path.startsWith('https://cuzxnryslupnrlasntxl.supabase.co/storage/v1/object/public/store-designer-artwork/'+org+'/')&&/^[a-f0-9-]{36}\.png$/.test(path.split('/').pop()||'')&&path.split('/').length===10
  const players=()=>db.from('mk_players')
  const upload=req.headers.get('content-type')?.includes('multipart/form-data')?await req.formData():null
  const b=upload?{action:'upload',id:upload.get('id')}:await req.json()
  if(b.action==='adjust'){
   if(!Number.isSafeInteger(b.delta)||!b.delta||Math.abs(b.delta)>2147483647||!Number.isFinite(b.expected)||typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>180)return fail('Enter whole points and a reason.')
   const {data,error}=await db.rpc('mk_adjust',{k:b.key,p:b.id,s:store,d:b.delta,who:a.actorId,why:b.reason.trim(),expected:b.expected})
   if(error||!data)return fail('Refresh the balance and check the amount. Deductions cannot exceed available points.',409)
   return NextResponse.json({ok:true})
  }
  const list=async()=>{
   const {data,error}=await db.from('campaign_products').select('shopify_product_id,title').eq('campaign_id',store).eq('is_active',true)
   if(error)throw error
   return Object.fromEntries((data||[]).map(r=>[String(r.shopify_product_id).split('/').pop(),r.title]))
  }
  if(b.action==='catalog'){
   const [rewards,claims]=await Promise.all([db.from('mk_rewards').select('*').eq('store',store).eq('active',true).order('cost'),db.from('mk_claims').select('id,player,title,cost,state,created_at').eq('store',store).order('created_at',{ascending:false})])
   if(rewards.error||claims.error)throw Error()
   return NextResponse.json({rewards:rewards.data,claims:claims.data})
  }
  if(['add','retire','deliver','return'].includes(b.action)){
   if(b.action==='add'){
    const {cost,cents}=b
    if(!Number.isSafeInteger(cost)||cost<1||cost>10000000||!Number.isSafeInteger(cents)||cents<0||cents>1000000||typeof b.title!=='string'||!b.title.trim()||b.title.length>70)return fail('Check the reward name, value and cost.')
    const {error}=await db.from('mk_rewards').insert({store,cost,cents,title:b.title.trim()})
    if(error)throw error
   }else{
    const result=b.action==='retire'?await db.from('mk_rewards').update({active:false}).eq('store',store).eq('id',b.id).select('id').single():
      await db.from('mk_claims').update({state:b.action==='deliver'?'delivered':'returned'}).eq('store',store).eq('id',b.id).eq('state','pickup').select('id').single()
    if(result.error)return fail('Refresh to see the latest status.')
   }
   return NextResponse.json({ok:true})
  }
  if(b.action==='load'){
   const [roster,program,products,ledger]=await Promise.all([players().select('*').eq('store',store).order('last_name'),plan(store),list(),db.from('mk_earnings').select('*').eq('store',store).order('placed_at',{ascending:false})])
   if(roster.error||ledger.error)throw Error()
   const wallet=await db.from('mk_wallet').select('id,balance').eq('store',store)
   const pending=await db.from('mk_pending').select('reference,points,placed_at').eq('store',store).order('placed_at',{ascending:false})
   if(pending.error||wallet.error)throw wallet.error
   const paths=roster.data.map(p=>p.graphic).filter((path):path is string=>!!path&&path.startsWith(store+'/'))
   const thumbs:Record<string,string>={}
   if(paths.length){
    const signed=await art.createSignedUrls([...new Set<string>(paths)],3600)
    for(const item of signed.data||[])if(item.path&&item.signedUrl)thumbs[item.path]=item.signedUrl
   }
   for(const p of roster.data)if(library(p.graphic))thumbs[p.graphic]=p.graphic
   return NextResponse.json({thumbs,balances:Object.fromEntries(wallet.data.map(r=>[r.id,Number(r.balance)])),players:roster.data,program,products,pending:pending.data,ledger:ledger.data},{headers:{'Cache-Control':'private,no-store'}})
  }
  if(b.action==='program'||b.action==='garments'){
   const current=await plan(store)
   const {program,currency,basis,rate,enabled}=b.action==='program'?b.form:current
   const options=await list()
   const products=b.action==='garments'?b.form.products:current.products.filter(id=>Object.hasOwn(options,id))
   if(!clean(program)||program.length>60||!clean(currency)||currency.length>24||!['dollar','purchase'].includes(basis)||typeof enabled!=='boolean'||!Number.isFinite(rate)||rate<0||rate>10000||enabled&&rate===0||!Array.isArray(products)||products.some(x=>!Object.hasOwn(options,x)))return fail('Check reward names, rate and garments.')
   const {error}=await db.from('mk_clubs').upsert({store,program:clean(program),currency:clean(currency),basis,rate,enabled,products})
   if(error)throw error
  }else if(b.action==='save'){
   if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>500||!b.rows.every(valid))return fail('Check the highlighted rows. Import up to 500 at a time.')
   const records=b.rows.map((p:Player)=>({store,first_name:clean(p.first_name),last_name:clean(p.last_name),jersey:p.jersey,birthday:p.birthday,parent_email:p.parent_email.toLowerCase(),family:family(p.last_name)}))
   if(b.rows.length===1&&b.rows[0].id){
    const id=b.rows[0].id
    const {data:old}=await players().select('*').eq('store',store).eq('id',id).single()
    if(!old)return fail('Player not found.')
    const r=records[0]
    const revoked=await db.from('mk_tokens').delete().eq('player',id)
    if(revoked.error)throw revoked.error
    const {error}=await players().update({...r,...(old.jersey!==r.jersey||old.family!==r.family?{graphic:null,auto_art:true}:{})}).eq('id',id).eq('store',store)
    if(error)return fail('Check for a duplicate player.')
   }else{
    const {error}=await players().insert(records)
    if(error)return fail('Check for duplicate players. No rows imported.')
   }
  }else if(b.action==='library'){
   const {data,error}=await db.from('organization_graphics').select('id,name,url,collection_name').eq('organization_id',org).is('deleted_at',null).order('name')
   if(error)throw error
   return NextResponse.json({items:data},{headers:{'Cache-Control':'private, no-store'}})
  }else if(b.action==='download'){
   if(library(b.path)){
    const [current,printed]=await Promise.all([players().select('id').eq('store',store).eq('graphic',b.path).limit(1),db.from('mk_earnings').select('graphic').eq('store',store).eq('graphic',b.path).limit(1)])
    if(!current.data?.length&&!printed.data?.length)return fail('Unavailable graphic.')
    return NextResponse.json({url:b.path})
   }
   if(typeof b.path!=='string'||!b.path.startsWith(store+'/')||b.path.includes('..')||!/^[-a-f0-9/]+\.png$/.test(b.path))return fail('Invalid artwork.')
   const {data,error}=await art.createSignedUrl(b.path,60)
   if(error)throw error
   return NextResponse.json({url:data.signedUrl})
  }else if(['assign','upload','clear','toggle'].includes(b.action)){
   const {data:p}=await players().select('*').eq('store',store).eq('id',b.id).single()
   if(!p)return fail('Select a player.')
   let graphic=null
   if(b.action==='assign'){
    const {data:g}=await db.from('organization_graphics').select('url').eq('organization_id',org).eq('id',b.graphicId).is('deleted_at',null).maybeSingle()
    if(!g?.url)return fail('Select an available Manakoa design.')
    const url=new URL(g.url)
    if(!((url.origin==='https://cuzxnryslupnrlasntxl.supabase.co'&&url.pathname.startsWith('/storage/v1/object/public/store-designer-artwork/'+org+'/'))||
      (url.origin==='https://xdlgfhoirpcivtxlxmec.supabase.co'&&url.pathname.startsWith('/storage/v1/object/public/design-assets/artwork/'))))return fail('Unsupported artwork source.')
    const response=await fetch(url,{redirect:'error',cache:'no-store'})
    if(!response.ok)return fail('Unable to open this graphic.')
    const image=sharp(Buffer.from(await response.arrayBuffer()),{limitInputPixels:80000000})
    graphic=store+'/'+p.id+'/'+randomUUID()+'.png'
    const saved=await art.upload(graphic,await image.png().toBuffer(),{contentType:'image/png'})
    if(saved.error)throw saved.error
   }else if(upload){
    const file=upload.get('file')
    if(!(file instanceof File)||file.size>4000000)return fail('Choose a PNG under 4 MB.')
    const image=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:40000000})
    if((await image.metadata()).format!=='png')return fail('Choose a PNG.')
    graphic=store+'/'+p.id+'/'+randomUUID()+'.png'
    const saved=await art.upload(graphic,await image.png().toBuffer(),{contentType:'image/png'})
    if(saved.error)throw saved.error
   }
   if(b.action==='toggle'){
    const r=await db.from('mk_tokens').delete().eq('player',p.id);if(r.error)throw r.error
   }
   const {error}=await players().update(b.action==='toggle'?{active:!p.active}:{graphic,auto_art:false}).eq('store',store).eq('id',p.id)
   if(error)throw error
  }else return fail('Unknown request.')
  return NextResponse.json({ok:true})
 }catch{return fail('Could not complete this request. Check the file and try again.',500)}
}