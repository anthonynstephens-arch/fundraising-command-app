import {shopifyGraphQL} from '@/lib/shopify/admin'
import {createAdminClient} from '@/lib/supabase/admin'
import {member} from './server'

export async function reserve(store:string,player:string,reward:string,key:string,discount:boolean){
 if(![reward,key].every(x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x)))return false
 const {data,error}=await createAdminClient().rpc('mk_claim',{s:store,p:player,r:reward,k:key,discount})
 if(error)throw error
 return data===key
}
export async function sync(store:string,player:string,cancel?:string){
 const db=createAdminClient()
 const {data:r,error}=await db.from('mk_claims').select('id,draft').eq('store',store).eq('player',player).eq('state','checkout').maybeSingle()
 if(error)throw error
 if(!r?.draft||cancel&&r.id!==cancel)return
 const {draftOrder:d}=await shopifyGraphQL('query RewardCheck($id:ID!){draftOrder(id:$id){id status order{id}}}',{id:r.draft})
 let state=''
 if(d?.order||d?.status==='COMPLETED')state='used'
 else if(d?.id===r.draft&&cancel){
  const {draftOrderDelete:result}=await shopifyGraphQL('mutation CancelReward($input:DraftOrderDeleteInput!){draftOrderDelete(input:$input){deletedId userErrors{message}}}',{input:{id:r.draft}})
  if(result.deletedId===r.draft)state='returned'
  else throw Error('Checkout could not be canceled.')
 }
 if(state){
  const done=await db.from('mk_claims').update({state,invoice:null}).eq('id',r.id).eq('state','checkout')
  if(done.error)throw done.error
 }
}
export async function redeem(store:string,params:URLSearchParams,cart:Map<string,number>,total:number,b:any,hold?:string){
 const db=createAdminClient(),p=await member(store)
 if(!p||p.id!==b.player||!params.has('attributes[Manakoa reference]'))return {error:'Sign in again and select your reward.'}
 const {data:r}=await db.from('mk_rewards').select('*').eq('store',store).eq('active',true).eq('id',b.reward).maybeSingle()
 if(!r?.cents||r.cents>total)return {error:'Choose an available reward within your subtotal.'}
 if(!await reserve(store,p.id,r.id,b.key,true))return {error:'Check your balance and open checkouts under Rewards.'}
 const claim=()=>db.from('mk_claims').update({state:'returned'}).eq('id',b.key).eq('state','holding')
 const input={tags:['Manakoa Rewards'],customAttributes:Array.from(params,([key,value])=>({key:key.slice(11,-1),value})).concat([{key:'Manakoa redemption',value:b.key}]),
  acceptAutomaticDiscounts:false,allowDiscountCodesInCheckout:false,
  appliedDiscount:{title:r.title,description:'Manakoa player reward',value:r.cents/100,valueType:'FIXED_AMOUNT'},
  lineItems:Array.from(cart,([id,quantity])=>({variantId:'gid://shopify/ProductVariant/'+id,quantity}))}
 const {draftOrderCreate:result}=await shopifyGraphQL('mutation PlayerDiscount($input:DraftOrderInput!){draftOrderCreate(input:$input){draftOrder{id invoiceUrl} userErrors{message}}}',{input})
 if(!result.draftOrder&&result.userErrors.length){await claim();return {error:'Shopify declined this reward. Your points were released.'}}
 const {id,invoiceUrl}=result.draftOrder
 if(hold)await (await import('./release-server')).attach(hold,id,b.key)
 const saved=await db.from('mk_claims').update({draft:id,invoice:invoiceUrl,state:'checkout'}).eq('id',b.key).eq('state','holding').select('id').single()
 if(saved.error||!invoiceUrl)throw Error('Could not confirm the checkout.')
 return {checkoutUrl:invoiceUrl}
}