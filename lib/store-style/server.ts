import 'server-only'
import {randomUUID} from 'node:crypto'
import {getOnboardingAccess} from '@/lib/onboarding/access'
import {assignedCampaignIds} from '@/lib/portal/collection-access'
import {createAdminClient} from '@/lib/supabase/admin'
import {assetIds,defaultStyle,validateStyle} from './model'
import type {StoreStyle,Studio} from './model'

type Database = ReturnType<typeof createAdminClient>
type Scope = {org:string;campaign:string}
type Editor = Scope & {db:Database;actor:string;platform:boolean}
type Denied = {ok:false;status:number;error:string}
type State = Omit<Studio,'images'>
const bucket = 'store-style-private'
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i
const conflict = 'Someone else saved a newer design. Reload the editor before saving again.'

export class StudioError extends Error {
  status:number
  constructor(status:number,message:string){super(message);this.status=status}
}
function denied(status:number,error:string):Denied { return {ok:false,status,error} }

export async function styleEditor(orgId:string,campaignId:string):Promise<Editor> {
  if(typeof orgId!=='string'||typeof campaignId!=='string'||!uuid.test(orgId)||!uuid.test(campaignId))
    throw new StudioError(400,'Select the organization and its store.')
  const account=await getOnboardingAccess(orgId,'none')
  if(!account.ok)throw new StudioError(account.status,account.status===401?'Sign in to edit this storefront.':'Unable to verify storefront access.')
  const {db,org,actor,platform}=account
  if(!account.admin||org.slug!=='macac')throw new StudioError(403,'Only MACAC administrators can edit this store.')
  const campaign=campaignId.toLowerCase()
  const [store,grants]=await Promise.all([
    db.from('campaigns').select('id,organizations!inner(require_details,details_status)')
      .eq('organization_id',org.id).eq('id',campaign).eq('slug','macac')
      .eq('organizations.slug','macac').eq('organizations.is_active',true).maybeSingle(),
    platform?null:account.pinCampaignIds??assignedCampaignIds(db,
      actor.id.startsWith('user:')?actor.id.slice(5):null,actor.id.startsWith('pin:')?actor.id.slice(4):null)
  ])
  if(store.error)throw store.error
  const joined=store.data?.organizations
  const owner=Array.isArray(joined)?joined[0]:joined
  if(!store.data||!owner||(!platform&&!grants?.includes(campaign)))
    throw new StudioError(403,'You do not have access to this store.')
  if(owner.require_details&&owner.details_status!=='approved')
    throw new StudioError(403,'Complete your organization details before editing the storefront.')
  return {org:org.id,campaign,db,actor:actor.id,platform}
}

function imagePath({org,campaign}:Scope,id:string) {
  if(!uuid.test(org)||!uuid.test(campaign)||!uuid.test(id))throw Error('Invalid storefront image.')
  return org+'/'+campaign+'/'+id+'.webp'
}

// Only a preset's stored image IDs become download URLs. Neither caller-supplied
// paths nor URLs are accepted. A missing image must not silently replace a design.
async function signImages(db:Database,scope:Scope,ids:string[]) {
  const images:Record<string,string>={}
  if(!ids.length)return images
  const paths=new Map(ids.map(id=>[imagePath(scope,id),id]))
  const {data,error}=await db.storage.from(bucket).createSignedUrls([...paths.keys()],3600)
  if(error||!data)throw Error('Storefront images unavailable.')
  for(const item of data){
    const id=item.path&&paths.get(item.path)
    if(id&&!item.error&&item.signedUrl)images[id]=item.signedUrl
  }
  if(Object.keys(images).length!==paths.size)throw new StudioError(422,'An image is unavailable. Upload it again before saving.')
  return images
}

export async function uploadStyleImage(editor:Editor,bytes:Buffer){
  const id=randomUUID()
  const path=imagePath(editor,id)
  const storage=editor.db.storage.from(bucket)
  const {error}=await storage.upload(path,bytes,{contentType:'image/webp',upsert:false,cacheControl:'3600'})
  if(error)throw Error('Image upload failed.')
  try{
    const images=await signImages(editor.db,editor,[id])
    return {id,url:images[id]}
  }catch(error){
    // No client has been given this UUID, so the failed upload cannot be in use.
    await storage.remove([path]).catch(()=>{})
    throw error
  }
}

async function current(editor:Editor):Promise<State> {
  const {data,error}=await editor.db.from('store_styles')
    .select('revision,draft,published,previous,updated_at,published_at')
    .eq('organization_id',editor.org).eq('campaign_id',editor.campaign).maybeSingle()
  if(error)throw error
  if(!data)return {revision:0,draft:defaultStyle,published:defaultStyle,previous:null,updatedAt:null,publishedAt:null}
  return {
    revision:data.revision,draft:validateStyle(data.draft),
    published:data.published===null?defaultStyle:validateStyle(data.published),
    previous:data.previous===null?null:validateStyle(data.previous),
    updatedAt:data.updated_at,publishedAt:data.published_at
  }
}
async function hydrate(editor:Editor,state:State):Promise<Studio>{
  const ids=[...assetIds(state.draft),...assetIds(state.published),...(state.previous?assetIds(state.previous):[])]
  return {...state,images:await signImages(editor.db,editor,ids)}
}

export async function loadStudio(orgId:string,campaignId:string):Promise<Denied|{ok:true;data:Studio;platform:boolean}> {
  try{
    const editor=await styleEditor(orgId,campaignId)
    const data=await hydrate(editor,await current(editor))
    return {ok:true,data,platform:editor.platform}
  }catch(e){
    if(e instanceof StudioError)return denied(e.status,e.message)
    return denied(503,'Could not load this storefront design. Please try again shortly.')
  }
}

export async function saveStudio(editor:Editor,revision:number,raw:unknown,publish:boolean):Promise<Studio>{
  if(!Number.isSafeInteger(revision)||revision<0)throw new StudioError(400,'Reload the editor and try again.')
  const before=await current(editor)
  if(before.revision!==revision)throw new StudioError(409,conflict)
  let style:StoreStyle
  try{style=validateStyle(raw)}
  catch(e){throw new StudioError(400,e instanceof Error?e.message:'Check your design settings.')}
  const now=new Date().toISOString()
  // Authenticate every image before the write. Signing failures leave both
  // versions intact, and a stale revision can never replace another draft.
  const next=await hydrate(editor,{
    revision:revision+1,draft:style,updatedAt:now,
    published:publish?style:before.published,
    publishedAt:publish?now:before.publishedAt,
    previous:publish?before.published:before.previous
  })
  const values={
    revision:next.revision,draft:style,updated_at:now,updated_by:editor.actor,
    ...(publish?{published:style,published_at:now,previous:before.published}:{})
  }
  const table=editor.db.from('store_styles')
  const write=revision===0
    ?table.insert({...values,organization_id:editor.org,campaign_id:editor.campaign})
    :table.update(values).eq('organization_id',editor.org).eq('campaign_id',editor.campaign).eq('revision',revision)
  const {data,error}=await write.select('revision,updated_at,published_at').maybeSingle()
  if(error?.code==='23505'||(!error&&!data))throw new StudioError(409,conflict)
  if(error||!data)throw Error('Save unconfirmed.')
  return {...next,revision:data.revision,updatedAt:data.updated_at,publishedAt:data.published_at}
}

// The public route also serves a draft campaign's sample catalog. This read is
// independent of sales status and never selects private drafts or prior designs.
export async function publicMacacStyle():Promise<{style:StoreStyle;images:Record<string,string>}>{
  const fallback={style:defaultStyle,images:{}}
  try{
    const db=createAdminClient()
    const {data,error}=await db.from('store_styles')
      .select('published,organization_id,campaign_id,campaigns!inner(organization_id),organizations!inner(slug)')
      .eq('organizations.slug','macac').eq('organizations.is_active',true)
      .eq('campaigns.slug','macac').not('published','is',null).maybeSingle()
    if(error)throw error
    const campaign=Array.isArray(data?.campaigns)?data.campaigns[0]:data?.campaigns
    if(!data||campaign?.organization_id!==data.organization_id)return fallback
    const style=validateStyle(data.published)
    // Keep disabled sections in the editor, but never distribute a download
    // credential for a photo that appears only in a hidden section.
    const hidden=new Set(style.hidden)
    if(hidden.has('hero')){style.heroImage='';style.heroMobile=''}
    if(hidden.has('story'))style.storyImage=''
    if(hidden.has('feature'))style.featureImage=''
    for(const banner of style.banners)if(hidden.has(banner.id))banner.image=''
    const scope={org:data.organization_id,campaign:data.campaign_id}
    return {style,images:await signImages(db,scope,assetIds(style))}
  }catch{
    console.warn('Using the original MACAC design. Published settings are temporarily unavailable.')
    return fallback
  }
}
