const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})

export default function CatalogBasePrice({price,locations=1}:{price?:{base:number;varies:boolean}|null;locations?:number}){
  if(!price||!Number.isFinite(price.base))return <div className="mb-base-unavailable">Base price unavailable</div>
  return <div className="mb-catalog-price">
    <div><span>{price.varies?'Base from':'Base price'}</span> <b>{usd.format(price.base)}</b></div>
    <span>Includes {locations} print {locations===1?'location':'locations'}</span>
  </div>
}
