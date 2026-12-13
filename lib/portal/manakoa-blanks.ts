// Only use Admin data for sourcing. Quotes, proofs and the portal record must never contain unit costs.
export const manakoaBlankQuery = `query ManakoaBlanks($ids:[ID!]!){
  nodes(ids:$ids){...on ProductVariant{
    id sku selectedOptions{name value} inventoryItem{unitCost{amount currencyCode}}
    product{id title vendor tags
      supplier:metafield(namespace:"custom_data",key:"supplier_name"){value}
      styleName:metafield(namespace:"custom_data",key:"style_name"){value}
      unique:metafield(namespace:"custom_data",key:"unique_style_name"){value}
      styleId:metafield(namespace:"custom_data",key:"style_id"){value}
      code:metafield(namespace:"custom",key:"style_code"){value}
    }
  }}
}`

type Value = {value:string} | null
type Source = {
  id:string
  sku:string|null
  selectedOptions:{name:string,value:string}[]
  inventoryItem:{unitCost:{amount:string,currencyCode:string}|null}
  product:{
    id:string,title:string,vendor:string,tags:string[],
    supplier:Value,styleName:Value,unique:Value,styleId:Value,code:Value
  }
}
type Selection = {sourceVariantId:string,sourceProductId:string,sourceSku:string|null}
type Field = {namespace:string,key:string,type:string,value:string}
const field = (key:string,value:string,type='single_line_text_field'):Field =>
  ({namespace:'fundraiser_builder',key,type,value})
const clean = (s?:string|null) => !s || /^(null|undefined)$/i.test(s.trim()) ? '' : s.trim()

export function manakoaSourcing(rows:Selection[], sources:(Source|null)[], primaryProduct:string) {
  const index = new Map(sources.map(v=>[v?.id,v] as const))
  const variants = new Map<string,{cost?:string,metafields:Field[]}>()
  const brands=new Set<string>(), suppliers=new Set<string>(), styles=new Set<string>(), products=new Set<string>()
  let vendor=''
  for(const row of rows){
    const v=index.get(row.sourceVariantId)
    if(!v || variants.has(v.id) || v.product.id!==row.sourceProductId || !v.sku?.trim() || v.sku!==row.sourceSku){
      throw Error('The blank or its supplier SKU changed. Reload the garment before saving.')
    }
    const p=v.product, brand=p.vendor.trim()
    const supplierTags=p.tags.filter(t=>/^(sanmar|s&s(?: activewear)?|kroll)$/i.test(t.trim()))
    const raw=clean(p.supplier?.value)||(supplierTags.length===1?supplierTags[0].trim():'')
    const supplier=/^sanmar$/i.test(raw)?'SanMar':/^s&s( activewear)?$/i.test(raw)?'S&S Activewear':raw
    // S&S style_id is an internal number. Its orderable style comes from style_name.
    const style=clean(p.styleName?.value)||clean(p.unique?.value)||clean(p.code?.value)||
      (supplier!=='S&S Activewear'?clean(p.styleId?.value):'')||p.title.trim()
    if(!brand||!supplier||!style)throw Error('Missing brand, supplier or style for '+p.title+'. Check the original Shopify blank.')
    const color=v.selectedOptions.find(o=>/colou?r/i.test(o.name))?.value
    const size=v.selectedOptions.find(o=>/size/i.test(o.name))?.value
    const cost=v.inventoryItem.unitCost
    if(cost && (cost.currencyCode!=='USD' || !/^\d+(?:\.\d+)?$/.test(cost.amount))){
      throw Error('Check the unit cost for the original blank '+v.sku+'.')
    }
    if(p.id===primaryProduct)vendor=brand
    products.add(p.id);brands.add(brand);suppliers.add(supplier);styles.add(style)
    variants.set(v.id,{
      ...(cost?{cost:cost.amount}:{}),
      metafields:[
        field('original_brand',brand),field('supplier',supplier),field('blank_style',style),
        field('supplier_sku',v.sku),...(color?[field('blank_color',color)]:[]),...(size?[field('blank_size',size)]:[]),
        field('blank_product',p.id,'product_reference'),field('blank_variant',v.id,'variant_reference'),
      ],
    })
  }
  if(!vendor)throw Error('The original garment is missing from the selected fits.')
  return {vendor,variants,metafields:[
    field('original_brand',[...brands].join(', ')),field('supplier',[...suppliers].join(', ')),
    field('blank_style',[...styles].join(', ')),
    field('blank_products',JSON.stringify([primaryProduct,...[...products].filter(id=>id!==primaryProduct)]),'list.product_reference'),
  ]}
}
