import {createAdminClient} from '@/lib/supabase/admin'
import {shopifyGraphQL} from '@/lib/shopify/admin'
import type {Release} from './releases'

export async function stock(store:string){
 const {data,error}=await createAdminClient().rpc('mk_release_stock',{p_store:store})
 if(error)throw error
 return (data||[]) as Release[]
}
export async function attach(id:string,draft:string,reward?:string){
 const {data,error}=await createAdminClient().from('mk_release_orders').update({draft,reward:reward||null,state:'held'})
  .eq('id',id).eq('state','preparing').select('id').single()
 if(error||!data)throw Error('Release checkout could not be secured.')
}
export async function releaseUnissued(id:string){
 const {error}=await createAdminClient().from('mk_release_orders').update({state:'released'}).eq('id',id).eq('state','preparing')
 if(error)throw error
}
export async function issue(id:string,params:URLSearchParams,cart:Map<string,number>){
 const input={tags:['Manakoa release'],customAttributes:Array.from(params,([key,value])=>({key:key.slice(11,-1),value})),
  lineItems:Array.from(cart,([variant,quantity])=>({variantId:'gid://shopify/ProductVariant/'+variant,quantity}))}
 const {draftOrderCreate:result}=await shopifyGraphQL('mutation ClubRelease($input:DraftOrderInput!){draftOrderCreate(input:$input){draftOrder{id invoiceUrl} userErrors{message}}}',{input})
 if(!result?.draftOrder?.invoiceUrl||result.userErrors.length)throw Error('Shopify declined the checkout.')
 await attach(id,result.draftOrder.id)
 return {checkoutUrl:result.draftOrder.invoiceUrl}
}
// Never return a unit while the invoice can still be paid.
export async function reconcile(){
 const db=createAdminClient()
 const {data,error}=await db.from('mk_release_orders').select('id,draft,state,reward').in('state',['preparing','held']).lte('expires',new Date().toISOString()).order('expires').limit(20)
 if(error)throw error
 let failed=0
 for(const row of data||[])try{
  if(row.state==='preparing'){await releaseUnissued(row.id);continue}
  const {draftOrder:d}=await shopifyGraphQL('query ClubDraft($id:ID!){draftOrder(id:$id){id status order{id}}}',{id:row.draft})
  const sold=d?.order||d?.status==='COMPLETED'
  if(!sold){
   if(d?.id===row.draft&&d.status==='OPEN'){
    const {draftOrderDelete:r}=await shopifyGraphQL('mutation CloseClubDraft($input:DraftOrderDeleteInput!){draftOrderDelete(input:$input){deletedId userErrors{message}}}',{input:{id:row.draft}})
    if(r.deletedId!==row.draft)throw Error('Invoice still active')
   }else if(!d&&row.reward){
    const result=await db.from('mk_claims').select('state').eq('id',row.reward).single()
    if(result.data?.state!=='returned')throw Error('Verify claim')
   }else throw Error('Verify draft')
  }
  if(row.reward){
   const update=await db.from('mk_claims').update({state:sold?'used':'returned',invoice:null}).eq('id',row.reward).eq('state','checkout')
   if(update.error)throw update.error
  }
  const update=await db.from('mk_release_orders').update({state:sold?'sold':'released'}).eq('id',row.id).eq('state','held')
  if(update.error)throw update.error
 }catch{failed++;console.error('Manakoa release requires reconciliation',row.id)}
 return {checked:data?.length,failed}
}
