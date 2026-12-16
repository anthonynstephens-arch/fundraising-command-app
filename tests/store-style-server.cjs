const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {stripTypeScriptTypes}=require('node:module')
const {runInThisContext}=require('node:vm')
const sharp=require('sharp')
const model=require('../lib/store-style/model.ts')

// Exercise the actual server, route, validator and image encoder without a live store.
function load(filename,imports) {
  let source=stripTypeScriptTypes(readFileSync(filename,'utf8'))
  const names=[...source.matchAll(/^export (?:async )?(?:function|class|const) (\w+)/gm)].map(m=>m[1])
  source=source.replace(/^import 'server-only'$/gm,'')
    .replace(/^import (\w+|\{[^}]+\}) from '([^']+)'/gm,'const $1=imports["$2"]')
    .replace(/^export /gm,'')
  return runInThisContext('(function(imports){\n'+source+'\nreturn {'+names.join(',')+'}\n})',{filename})(imports)
}
const org='11111111-1111-4111-8111-111111111111',campaign='22222222-2222-4222-8222-222222222222'
const foreign='33333333-3333-4333-8333-333333333333'
const scope={organizationId:org,campaignId:campaign}
const owner={slug:'macac',is_active:true,require_details:false,details_status:'incomplete'}
const store={id:campaign,organization_id:org,slug:'macac',organizations:owner}
const team='44444444-4444-4444-8444-444444444444',volley='55555555-5555-4555-8555-555555555555',flag='66666666-6666-4666-8666-666666666666'
const teamOwner={...owner,slug:'play-manakoa'}
const clubs=[{id:volley,slug:'manakoa-volleyball'},{id:flag,slug:'manakoa-flag-football'}]
  .map(s=>({...s,organization_id:team,organizations:teamOwner}))
const campaigns=[store,...clubs]
const designs=new Map(),directories=new Map()
const objects=new Map(),signed=[],cache=[]
let saved=null,casFail=false,failSign=false,grants=[]
const db={
  storage:{from(bucket){
    assert.equal(bucket,'store-style-private')
    return {
      async upload(path,bytes,opts) {
        assert.ok([org+'/'+campaign,team+'/'+volley,team+'/'+flag,team+'/home'].some(prefix=>path.startsWith(prefix+'/')))
        assert.equal(opts.upsert,false)
        assert.equal(opts.contentType,'image/webp')
        assert.ok(bytes.length<4*1024*1024)
        objects.set(path,bytes)
        return {error:null}
      },
      async createSignedUrls(paths,ttl){
        assert.ok(ttl>0&&ttl<=3600)
        signed.push(paths)
        if(failSign)return {error:Error('Private storage diagnostic')}
        return {data:paths.map(path=>objects.has(path)?
          {path,error:null,signedUrl:'https://private.example.test/'+path+'?token=temporary'}:
          {path,error:'missing',signedUrl:null}).reverse()}
      },
      async remove(paths){paths.forEach(path=>objects.delete(path));return {error:null}}
    }
  }},
  from(table){
    assert.ok(['campaigns','store_styles','organization_store_styles'].includes(table))
    const home=table==='organization_store_styles',rows=home?directories:designs
    const key=home?'organization_id':'campaign_id'
    const tests=[]
    let values=null,insert=false,fields=''
    const q={
      select(s){fields=s;return q},
      eq(k,v){tests.push(r=>k.split('.').reduce((acc,key)=>acc?.[key],r)===v);return q},
      match(pairs){for(const [k,v] of Object.entries(pairs))q.eq(k,v);return q},
      in(k,values){
        assert.equal(table,'campaigns')
        return Promise.resolve({data:structuredClone(campaigns.filter(r=>values.includes(r[k])&&tests.every(f=>f(r))))})
      },
      not(k,op,v){assert.equal(op,'is');tests.push(r=>r[k]!==v);return q},
      insert(patch){insert=true;values=patch;return q},
      update(patch){values=patch;return q},
      async maybeSingle(){
        if(insert){
          assert.equal('campaign_id' in values,!home)
          if(rows.has(values[key])||casFail)return {error:{code:'23505'}}
          const record={previous:null,published:null,published_at:null,...structuredClone(values)}
          rows.set(values[key],record)
          if(values[key]===campaign)saved=record
          return {data:structuredClone(record)}
        }
        if(fields.includes('!inner'))assert.doesNotMatch(fields,/draft|previous|updated_by/)
        const matching=[...rows.values()].filter(r=>{
          const related={...r,campaigns:campaigns.find(s=>s.id===r.campaign_id),organizations:r.organization_id===org?owner:teamOwner}
          return tests.every(f=>f(related))
        })
        if(!matching.length)return {data:null,error:null}
        assert.equal(matching.length,1,'A design operation must identify one specific page')
        const row=matching[0]
        if(values){
          if(casFail)return {data:null,error:null}
          Object.assign(row,structuredClone(values))
        }
        return {data:structuredClone({...row,campaigns:campaigns.find(s=>s.id===row.campaign_id)})}
      }
    }
    return q
  }
}
const admin={ok:true,db,platform:false,admin:true,org:{id:org,slug:'macac'},actor:{id:'pin:p'},pinCampaignIds:[campaign]}
let access=admin
const server=load('lib/store-style/server.ts',{
  './model':model,'node:crypto':require('node:crypto'),
  '@/lib/branding/store-editor':require('../lib/branding/store-editor.ts'),
  '@/lib/portal/collection-access':{assignedCampaignIds:async(db,userId)=>{assert.equal(userId,'member');return grants}},
  '@/lib/onboarding/access':{getOnboardingAccess:async(id,roster)=>{
    assert.equal(roster,'none')
    return id===access.org.id?access:{ok:false,status:403}
  }},
  '@/lib/supabase/admin':{createAdminClient:()=>db}
})
const api=load('app/api/store-style/route.ts',{
  sharp,'@/lib/store-style/model':model,'@/lib/store-style/server':server,'next/cache':{revalidatePath:path=>cache.push(path)}
})
const origin='https://store.example.test'
const url=origin+'/api/store-style?'+new URLSearchParams(scope)
const read=(fields={})=>api.GET(new Request(origin+'/api/store-style?'+new URLSearchParams({...scope,...fields})))
const write=(action,style,revision,fields={},source=origin)=>api.POST(new Request(url,{
  method:'POST',headers:{origin:source,'content-type':'application/json'},
  body:JSON.stringify({...scope,action,style,revision,...fields})
}))
function upload(file,fields={}){
  const form=new FormData()
  for(const [key,value] of Object.entries({...scope,action:'upload',file,...fields}))form.set(key,value)
  return api.POST(new Request(url,{method:'POST',headers:{origin},body:form}))
}
const file=(body,mime='image/png')=>new File([body],'picture.png',{type:mime})
async function check(){
  const original=model.defaultStyle
  const start=await read()
  assert.equal(start.status,200)
  assert.match(start.headers.get('cache-control'),/no-store/)
  assert.deepEqual((await start.json()).data.draft,original)
  assert.equal((await write('publish',original,0,{},'https://other.example.test')).status,403)
  assert.equal((await write('save',original,0,{campaignId:foreign})).status,403)
  assert.equal((await write('save',original,0,{organizationId:foreign})).status,403)
  for(const invalid of [
    {...admin,admin:false},{...admin,org:{id:org,slug:'other'}},
    {...admin,pinCampaignIds:[]},{...admin,pinCampaignIds:[foreign]},
    {...admin,pinCampaignIds:undefined,actor:{id:'user:member'}}
  ]){
    access=invalid
    assert.equal((await read()).status,403)
    assert.equal((await write('publish',original,0)).status,403)
    assert.equal((await upload(file('data'))).status,403)
  }
  grants=[campaign]
  assert.equal((await read()).status,200)
  access={...admin,pinCampaignIds:[],platform:true}
  assert.ok((await server.loadStudio(org,campaign)).platform)
  owner.require_details=true
  assert.equal((await read()).status,403)
  owner.require_details=false
  store.slug='other'
  assert.equal((await read()).status,403)
  store.slug='macac'
  access=admin
  assert.equal((await write('publish',{...original,heroImage:'../private.png'},0)).status,400)
  assert.equal((await write('publish',{...original,heroImage:foreign},0)).status,422)
  assert.equal((await upload(file('<svg/>'))).status,400)
  assert.equal((await upload(file(Buffer.from('89504e470d0a1a0a','hex')))).status,400)
  assert.equal((await upload(file(Buffer.alloc(4*1024*1024)))).status,413)
  assert.equal(objects.size,0)
  assert.equal(saved,null)
  const ids=[]
  for(const format of ['png','jpeg','webp']){
    const src=await sharp({create:{width:2700,height:180,channels:4,background:'#10244988'}})
      .withMetadata({orientation:6})[format]().toBuffer()
    const res=await upload(file(src,'image/'+format))
    assert.equal(res.status,200)
    const image=await res.json()
    assert.match(image.url,/token=temporary/)
    assert.match(image.id,model.assetPattern)
    ids.push(image.id)
    const meta=await sharp(objects.get(org+'/'+campaign+'/'+image.id+'.webp')).metadata()
    assert.equal(meta.format,'webp')
    assert.equal(meta.height,2600)
    assert.equal(meta.exif,undefined)
    assert.equal(meta.orientation,undefined)
    if(format!=='jpeg')assert.ok(meta.hasAlpha)
  }
  failSign=true
  assert.equal((await upload(file([...objects.values()][0],'image/webp'))).status,503)
  assert.equal(objects.size,3)
  failSign=false
  const style={...original,heroTitle:'Opening collection',heroImage:ids[0],heroMobile:ids[0],logo:ids[1]}
  casFail=true
  assert.equal((await write('save',style,0)).status,409)
  casFail=false
  const initial=(await (await write('save',style,0)).json()).data
  assert.equal(initial.revision,1)
  assert.deepEqual(initial.draft,style)
  assert.deepEqual(initial.published,original)
  assert.equal(saved.updated_by,'pin:p')
  assert.equal(saved.published,null)
  assert.equal(signed.at(-1).length,2)
  assert.equal(cache.length,0)
  assert.deepEqual(await server.publicMacacStyle(),{style:original,images:{}})
  assert.equal((await write('save',style,0)).status,409)
  casFail=true
  assert.equal((await write('publish',style,1)).status,409)
  casFail=false
  const first=(await (await write('publish',style,1)).json()).data
  assert.deepEqual(first.previous,original)
  assert.equal(first.revision,2)
  const second={...style,heroTitle:'Internal draft',heroImage:ids[2]}
  const draft=(await (await write('save',second,2)).json()).data
  assert.deepEqual(draft.published,style)
  assert.equal(draft.publishedAt,first.publishedAt)
  const live=await server.publicMacacStyle()
  assert.deepEqual(live.style,style)
  assert.ok(live.images[ids[0]].includes(ids[0]))
  assert.doesNotMatch(JSON.stringify(live),new RegExp(ids[2]+'|Internal draft|pin:p'))
  failSign=true
  const rejected=await write('publish',second,3)
  assert.equal(rejected.status,503)
  assert.doesNotMatch(await rejected.text(),/diagnostic/)
  assert.equal(saved.revision,3)
  assert.deepEqual(saved.published,style)
  failSign=false
  const published=(await (await write('publish',second,3)).json()).data
  assert.deepEqual(published.previous,style)
  assert.deepEqual(published.published,second)
  assert.deepEqual(cache,['/stores/macac','/stores/macac'])
  assert.doesNotMatch(JSON.stringify(saved),/token=temporary/)
  const hidden={...second,hidden:['hero']}
  assert.equal((await write('publish',hidden,4)).status,200)
  const visible=await server.publicMacacStyle()
  assert.deepEqual(Object.keys(visible.images),[ids[1]])
  assert.doesNotMatch(JSON.stringify(visible),new RegExp(ids[2]))
  assert.equal((await (await read()).json()).data.draft.heroImage,ids[2])
  // Simulate version 1 designs. Restore only the new keys, preserving the prior type choice.
  for(const snapshot of [saved.draft,saved.published,saved.previous]){
    snapshot.font='serif'
    for(const key of Object.keys(snapshot))if(/Font$|Tracking$|^(volleyball|football|ticker|collectionAccent)/.test(key))delete snapshot[key]
  }
  const restored=(await (await read()).json()).data
  assert.deepEqual(restored.draft,{...hidden,font:'serif'})
  assert.deepEqual(restored.previous,{...second,font:'serif'})
  const restoredLive=await server.publicMacacStyle()
  assert.deepEqual(restoredLive.style,{...visible.style,font:'serif'})
  saved.published.font='classic'
  saved.draft={}
  assert.equal((await read()).status,503)
  assert.equal((await write('publish',style,5)).status,503)
  assert.equal(saved.revision,5)
  assert.deepEqual((await server.publicMacacStyle()).style,visible.style)
  await checkManakoa(ids[1])
  console.log('PASS: MACAC storefront access, scoped photos, EXIF stripping, concurrent saves, private drafts and publish history.')
}
async function checkManakoa(macacLogo){
  const volleyball={organizationId:team,campaignId:volley}
  const football={organizationId:team,campaignId:flag}
  const home={...volleyball,home:'1'}
  const both={...admin,org:{id:team,slug:teamOwner.slug},pinCampaignIds:[volley,flag]}
  const teamOriginal=model.originalStyle('home')
  const macac=await server.publicMacacStyle()
  const expectForbidden=async target=>{
    assert.equal((await read(target)).status,403)
    assert.equal((await write('publish',teamOriginal,0,target)).status,403)
    assert.equal((await upload(file('invalid'),target)).status,403)
  }
  // A page parameter never grants access to a different organization or club.
  await expectForbidden({home:'1'})
  await expectForbidden(volleyball)
  access={...both,admin:false}
  await expectForbidden(volleyball)
  await expectForbidden(home)
  access={...both,pinCampaignIds:[volley]}
  const single=await server.loadStudio(team,volley)
  assert.deepEqual(single.destinations,[{page:'volleyball',campaignId:volley}])
  await expectForbidden(football)
  await expectForbidden(home)
  await expectForbidden({...football,home:'1'})
  access=both
  await expectForbidden(scope)
  await expectForbidden({...volleyball,campaignId:campaign})
  assert.deepEqual((await server.loadStudio(team,flag)).destinations.map(d=>d.page).sort(),
    ['flag-football','home','volleyball'])
  assert.equal((await write('publish',{...teamOriginal,logo:macacLogo},0,home)).status,422)
  assert.equal(directories.size,0)
  const png=await sharp({create:{width:20,height:20,channels:4,background:'#a99acd'}}).png().toBuffer()
  const pages=[
    ['volleyball',volleyball,'barlow',-10,'/stores/play-manakoa/volleyball'],
    ['flag-football',football,'oswald',25,'/stores/play-manakoa/flag-football'],
    ['home',home,'manrope',0,'/stores/play-manakoa']
  ]
  const published=new Map()
  for(const [page,target,headingFont,headingTracking,path] of pages){
    const original=model.originalStyle(page)
    const initial=(await (await read(target)).json()).data
    assert.equal(initial.revision,0)
    assert.deepEqual(initial.draft,original)
    const uploadResult=await upload(file(png),target)
    assert.equal(uploadResult.status,200)
    const picture=await uploadResult.json()
    const folder=team+'/'+(target.home?'home':target.campaignId)+'/'
    assert.ok(picture.url.includes(folder+picture.id+'.webp'))
    const style={...original,headingFont,headingTracking,collectionTitle:'Published '+page,
      [target.home?'volleyballImage':'logo']:picture.id}
    assert.equal((await write('save',{...style,headingFont:'invalid'},0,target)).status,400)
    assert.equal((await write('save',{...style,headingTracking:999},0,target)).status,400)
    assert.equal((await write('save',style,0,target)).status,200)
    assert.deepEqual(await server.publicStyle(page),{style:original,images:{}})
    const result=await write('publish',style,1,target)
    assert.equal(result.status,200)
    assert.deepEqual((await result.json()).data.previous,original)
    assert.equal(cache.at(-1),path)
    const live=await server.publicStyle(page)
    assert.deepEqual(live,{style,images:{[picture.id]:picture.url}})
    published.set(page,live)
    assert.equal((await write('save',{...style,headingTracking:40,collectionTitle:'Private '+page},2,target)).status,200)
    assert.equal((await write('publish',style,2,target)).status,409)
  }
  // The directory is a single workspace regardless of the club used to enter it.
  assert.equal(directories.size,1)
  assert.equal(designs.size,3)
  const shared=(await (await read({...football,home:'1'})).json()).data
  assert.equal(shared.draft.collectionTitle,'Private home')
  assert.deepEqual(shared.published,published.get('home').style)
  for(const [page,target] of pages){
    for(const [other,live] of published){
      if(other===page)continue
      // Even a two-club admin cannot reference an asset from another page.
      assert.equal((await write('publish',{...live.style,logo:Object.keys(live.images)[0]},3,target)).status,422)
    }
    const data=(await (await read(target)).json()).data
    assert.equal(data.revision,3)
    assert.equal(data.draft.collectionTitle,'Private '+page)
    assert.deepEqual(data.images,published.get(page).images)
    assert.deepEqual(await server.publicStyle(page),published.get(page))
  }
  assert.deepEqual(await server.publicMacacStyle(),macac)
  access={...both,pinCampaignIds:[flag]}
  await expectForbidden(volleyball)
  await expectForbidden({...football,home:'1'})
  assert.equal((await read(football)).status,200)
  console.log('PASS: Manakoa admin grants, shared directory, independent club designs, scoped images and typography.')
}
check().catch(e=>{console.error(e);process.exitCode=1})
