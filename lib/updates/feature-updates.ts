export const updateKinds={new:'New feature',improved:'Improvement',fixed:'Fix'} as const
export type FeatureUpdate={id:string;title:string;body:string;kind:keyof typeof updateKinds;organization_id:string|null;status:'draft'|'published'|'archived';published_at:string|null;updated_at:string;created_at:string}
export const uuidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export function featureUpdateInput(input:Record<string,unknown>){
 const title=typeof input.title==='string'?input.title.trim():''
 const body=typeof input.body==='string'?input.body.trim():''
 const kind=input.kind,status=input.status,organization_id=input.organization_id===null||input.organization_id===undefined||input.organization_id===''?null:input.organization_id
 if(!title||title.length>140||!body||body.length>4000||typeof kind!=='string'||!Object.hasOwn(updateKinds,kind)||typeof status!=='string'||!['draft','published','archived'].includes(status)||(organization_id!==null&&(typeof organization_id!=='string'||!uuidPattern.test(organization_id))))return null
 return {title,body,kind:kind as keyof typeof updateKinds,status:status as FeatureUpdate['status'],organization_id:organization_id as string|null}
}
