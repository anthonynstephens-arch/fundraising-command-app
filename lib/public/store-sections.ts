export type StoreSection = {id:string; title:string; productIds:string[]}
export type StoreLayout = {revision:number; sections:StoreSection[]}
export type SectionProduct = {id:string; title:string; image:string|null}

export function validSections(value:unknown, allowed:Set<string>):StoreSection[] {
  if(!Array.isArray(value) || value.length>60) throw Error('Use up to 60 sections.')
  const ids=new Set<string>(), names=new Set<string>()
  return value.map(row=>{
    const id=row?.id
    if(typeof id!=='string' || !/^[a-z0-9-]{1,60}$/i.test(id) || id==='unassigned' || ids.has(id))
      throw Error('The section list changed. Reload and try again.')
    ids.add(id)
    const title=typeof row.title==='string'?row.title.trim().replace(/\s+/g,' '):''
    if(!title || title.length>70) throw Error('Give each section a title of up to 70 characters.')
    if(names.has(title.toLowerCase())) throw Error('Give each section a distinct title.')
    names.add(title.toLowerCase())
    if(!Array.isArray(row.productIds) || row.productIds.some((p:unknown)=>typeof p!=='string'||!allowed.has(p)))
      throw Error('A garment is no longer in this store. Reload the garment list.')
    return {id,title,productIds:[...new Set<string>(row.productIds)]}
  })
}

// Resolve against the current storefront. Empty groups stay private, and
// newly synced products are never hidden while a manager is organizing them.
export function storeGroups<T extends {id:string}>(products:T[], sections:StoreSection[] = []) {
  const byId=new Map(products.map(p=>[p.id,p]))
  const used=new Set<string>()
  const groups=sections.flatMap(section=>{
    const items=section.productIds.map(id=>byId.get(id)).filter((item):item is T=>Boolean(item))
    if(!items.length)return []
    items.forEach(item=>used.add(item.id))
    return [{id:section.id,title:section.title,items}]
  })
  const rest=products.filter(product=>!used.has(product.id))
  if(groups.length && rest.length){
    const title=groups.some(group=>group.title.toLowerCase()==='more gear')?'Other items':'More gear'
    groups.push({id:'unassigned',title,items:rest})
  }
  return groups
}
