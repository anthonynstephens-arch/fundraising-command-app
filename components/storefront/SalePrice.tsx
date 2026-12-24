import type {StoreProduct,StoreVariant} from '@/lib/public/storefront'
const usd=(n:number)=>n.toLocaleString('en-US',{style:'currency',currency:'USD'})
export default function SalePrice({product,selected}:{product:StoreProduct;selected?:StoreVariant|null}){
 const discounted=(product.variants||[]).filter(v=>Number(v.compareAtPrice)>v.price)
 const v=selected??discounted.find(x=>x.price===product.minPrice)
 const was=Number(v?.compareAtPrice)
 const price=selected?.price??product.minPrice
 const sale=selected?was>price:discounted.length>0
 return <>{sale&&<span style={{display:'inline-block',background:'#98324c',color:'white',borderRadius:6,padding:'3px 7px',fontSize:12,fontWeight:800,marginRight:7}}>{!selected&&discounted.length<product.variants.length?'SALE · SELECT SIZES':'SALE'}</span>}
 {!selected&&product.minPrice!==product.maxPrice?'From ':''}{was>price&&<del style={{opacity:.7,fontWeight:400,marginRight:7}}>{usd(was)}</del>}{usd(price)}</>
}
