import 'server-only'
import {randomUUID} from 'node:crypto'
import {getOnboardingAccess} from '@/lib/onboarding/access'
import {assignedCampaignIds} from '@/lib/portal/collection-access'
import {createAdminClient} from '@/lib/supabase/admin'
import {storeEditorName} from '@/lib/branding/store-editor'
import {assetIds,originalStyle,validateStyle} from './model'
import type {StoreStyle,Studio,StorePage} from './model'

type Database = ReturnType<typeof createAdminClient>
type Scope = {org:string;campaign:string}
type Destination={page:StorePage;campaignId:string}
type Editor = Scope & {db:Database;actor:string;platform:boolean;page:StorePage;destinations:Destination[]}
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

export async function styleEditor(orgId:string,campaignId:string,home=false):Promise<Editor> {
  if(typeof orgId!=='string'||typeof campaignId!=='string'||!uuid.test(orgId)||!uuid.test(campaignId))
    throw new StudioError(400,'Select the organization and its store.')
  const account=await getOnboardingAccess(orgId,'none')
  if(!account.ok)throw new StudioError(account.status,account.status===401?'Sign in to edit this storefront.':'Unable to verify storefront access.')
  const {db,org,actor,platform}=account
  const manakoa=org.slug==='play-manakoa'
  if(!account.admin||(!manakoa&&org.slug!=='macac')||(home&&!manakoa))
    throw new StudioError(403,'You do not have access to this store.')
  const campaign=campaignId.toLowerCase()
  const [stores,grants]=await Promise.all([
    db.from('campaigns').select('id,slug,organizations!inner(require_details,details_status)')
      .eq('organization_id',org.id).eq('organizations.slug',org.slug).eq('organizations.is_active',true)
      .in('slug',manakoa?['manakoa-volleyball','manakoa-flag-football']:['macac']),
    platform?null:account.pinCampaignIds??assignedCampaignIds(db,
      actor.id.startsWith('user:')?actor.id.slice(5):null,actor.id.startsWith('pin:')?actor.id.slice(4):null)
  ])
  if(stores.error)throw stores.error
  const destinations:Destination[]=[]
  for(const store of stores.data||[]){
    if(!platform&&!grants?.includes(store.id))continue
    if(!storeEditorName(org.slug,store.slug))continue
    const owner=Array.isArray(store.organizations)?store.organizations[0]:store.organizations
    if(!owner)continue
    if(owner.require_details&&owner.details_status!=='approved')
      throw new StudioError(403,'Complete your organization details before editing the storefront.')
    destinations.push({campaignId:store.id,page:store.slug==='macac'?'macac':
      store.slug==='manakoa-volleyball'?'volleyball':'flag-football'})
  }
  const selected=destinations.find(d=>d.campaignId===campaign)
  if(!selected)throw new StudioError(403,'You do not have access to this store.')
  // Never give one club control of the shared directory or its images.
  if(destinations.some(d=>d.page==='volleyball')&&destinations.some(d=>d.page==='flag-football'))
    destinations.unshift({page:'home',campaignId:campaign})
  else if(home)throw new StudioError(403,'Editing the shared home page requires access to both clubs.')
  return {org:org.id,campaign:home?'home':campaign,page:home?'home':selected.page,db,actor:actor.id,platform,destinations}
}

function imagePath({org,campaign}:Scope,id:string) {
  if(!uuid.test(org)||(!uuid.test(campaign)&&campaign!=='home')||!uuid.test(id))throw Error('Invalid storefront image.')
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
  const home=editor.page==='home'
  const query=editor.db.from(home?'organization_store_styles':'store_styles')
    .select('revision,draft,published,previous,updated_at,published_at')
    .eq('organization_id',editor.org)
  const {data,error}=await (home?query:query.eq('campaign_id',editor.campaign)).maybeSingle()
  const defaultStyle=originalStyle(editor.page)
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

export async function loadStudio(orgId:string,campaignId:string,home=false):Promise<Denied|{ok:true;data:Studio;platform:boolean;page:StorePage;destinations:Destination[]}> {
  try{
    const editor=await styleEditor(orgId,campaignId,home)
    const data=await hydrate(editor,await current(editor))
    return {ok:true,data,platform:editor.platform,page:editor.page,destinations:editor.destinations}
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
  const home=editor.page==='home'
  const table=editor.db.from(home?'organization_store_styles':'store_styles')
  const scope={organization_id:editor.org,...(home?{}:{campaign_id:editor.campaign})}
  const write=revision===0?table.insert({...values,...scope}):table.update(values).match(scope).eq('revision',revision)
  const {data,error}=await write.select('revision,updated_at,published_at').maybeSingle()
  if(error?.code==='23505'||(!error&&!data))throw new StudioError(409,conflict)
  if(error||!data)throw Error('Save unconfirmed.')
  return {...next,revision:data.revision,updatedAt:data.updated_at,publishedAt:data.published_at}
}

// The public route also serves a draft campaign's sample catalog. This read is
// independent of sales status and never selects private drafts or prior designs.
export function publicMacacStyle(){return publicStyle('macac')}
export async function publicStyle(page:StorePage):Promise<{style:StoreStyle;images:Record<string,string>}>{
  const fallback={style:originalStyle(page),images:{}}
  try{
    const db=createAdminClient()
    const home=page==='home'
    const org=page==='macac'?'macac':'play-manakoa'
    let scope:Scope
    let publication:unknown
    if(home){
      const {data,error}=await db.from('organization_store_styles')
        .select('published,organization_id,organizations!inner(slug)')
        .eq('organizations.slug',org).eq('organizations.is_active',true).not('published','is',null).maybeSingle()
      if(error)throw error
      if(!data)return fallback
      scope={org:data.organization_id,campaign:'home'}
      publication=data.published
    }else{
      const {data,error}=await db.from('store_styles')
        .select('published,organization_id,campaign_id,campaigns!inner(organization_id),organizations!inner(slug)')
        .eq('organizations.slug',org).eq('organizations.is_active',true)
        .eq('campaigns.slug',page==='macac'?'macac':'manakoa-'+page).not('published','is',null).maybeSingle()
      if(error)throw error
      if(!data)return fallback
      const campaign=Array.isArray(data.campaigns)?data.campaigns[0]:data.campaigns
      if(campaign?.organization_id!==data.organization_id)return fallback
      scope={org:data.organization_id,campaign:data.campaign_id}
      publication=data.published
    }
    const style=validateStyle(publication)
    // Keep disabled sections in the editor, but never distribute a download
    // credential for a photo that appears only in a hidden section.
    const hidden=new Set(style.hidden)
    if(hidden.has('hero')){style.heroImage='';style.heroMobile=''}
    if(hidden.has('story'))style.storyImage=''
    if(hidden.has('feature'))style.featureImage=''
    for(const banner of style.banners)if(hidden.has(banner.id))banner.image=''
    if(!home){style.volleyballImage='';style.footballImage=''}
    else style.tiles=[]
    return {style,images:await signImages(db,scope,assetIds(style))}
  }catch{
    console.warn('Using the original storefront design. Published settings are temporarily unavailable.')
    return fallback
  }
}
