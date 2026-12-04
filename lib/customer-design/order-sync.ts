import {shopifyGraphQL} from '@/lib/shopify/admin'
import {importShopifyOrder} from '@/lib/shopify/import-order'
export async function syncCustomDesignOrder(id:string){
 let after:string|null=null
 let order:any,domain=''
 const lines:any[]=[]
 do{
  const result:any=await shopifyGraphQL(`query($id:ID!,$after:String){shop{myshopifyDomain} order(id:$id){id name createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus fulfillments{status displayStatus deliveredAt} currencyCode email phone shippingAddress{firstName lastName company address1 address2 city province provinceCode zip country countryCodeV2 phone} billingAddress{firstName lastName company address1 address2 city province provinceCode zip country countryCodeV2 phone} subtotalPriceSet{shopMoney{amount}} totalPriceSet{shopMoney{amount}} lineItems(first:100,after:$after){nodes{id title variantTitle sku quantity product{id} variant{id} customAttributes{key value} discountedUnitPriceAfterAllDiscountsSet{shopMoney{amount}}} pageInfo{hasNextPage endCursor}}}}`,{id,after})
  order=result.order;domain=result.shop.myshopifyDomain
  if(!order)throw Error('The custom order could not be loaded from Shopify.')
  lines.push(...order.lineItems.nodes)
  after=order.lineItems.pageInfo.hasNextPage?order.lineItems.pageInfo.endCursor:null
 }while(after)
 return importShopifyOrder({...order,lineItems:lines.map(line=>({...line,properties:line.customAttributes.map((a:any)=>({name:a.key,value:a.value})),price:line.discountedUnitPriceAfterAllDiscountsSet.shopMoney.amount}))},domain)
}
