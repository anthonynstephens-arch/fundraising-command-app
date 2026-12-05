const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),swc=require('next/dist/build/swc')
function load(file,mocks={}){const exports={};vm.runInNewContext(swc.transformSync(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'},target:'es2022'},module:{type:'commonjs'}}).code,{exports,require:n=>mocks[n]||require(n),URL,Date,Map,Set,process,console:{...console,error(){}}});return exports}
const helpers=load('lib/marketing/studio.ts'),meta=load('lib/activity/request-meta.ts')
let allowed=true,readAllowed=true,writes=[],missing=false,duplicate=false
function q(table){let values,mode='read';const filters=[];const result=()=>({data:missing&&mode!=='read'?null:table==='campaigns'?{slug:'team',public_store_url:'https://team.example/store',organizations:{slug:'team'}}:mode==='read'?table==='marketing_studio_settings'?{settings:{name:'Team'}}:[]:{id:'11111111-1111-1111-1111-111111111111',code:'team-link',...values},count:0,error:duplicate&&mode==='insert'&&table==='marketing_tracking_links'?{code:'23505'}:null});const record=()=>{if(mode!=='read')writes.push({table,values,mode,filters});return result()};const x={select(){return x},eq(k,v){filters.push([k,v]);return x},order(){return x},limit(){return x},insert(v){values=v;mode='insert';return x},update(v){values=v;mode='update';return x},upsert(v){values=v;mode='upsert';return x},delete(){mode='delete';return x},single:async()=>record(),maybeSingle:async()=>record(),then(resolve){return Promise.resolve(record()).then(resolve)}};return x}
const db={from:q,rpc:async()=>({data:[],error:null}),storage:{from:()=>({createSignedUploadUrl:async()=>({data:{signedUrl:'https://upload.example/file'},error:null}),getPublicUrl:()=>({data:{publicUrl:'https://assets.example/file.png'}})})}}
const access=()=>({ok:true,db,campaign:{id:'campaign'},actorId:'pin:123'})
const route=load('app/api/portal/marketing/route.ts',{'next/server':{NextResponse:{json:(value,o)=>({value,status:o?.status||200})}},'@/lib/portal/authorize-campaign':{authorizeCampaignManagement:async()=>allowed?access():{ok:false,status:403,error:'Denied'},authorizeCampaignStorefrontEditing:async()=>readAllowed?access():{ok:false,status:403,error:'Denied'}},'@/lib/marketing/studio':helpers})
const send=(body,origin='https://www.fundraisercommand.com')=>route.POST({url:'https://www.fundraisercommand.com/api/portal/marketing',headers:new Headers({origin}),json:async()=>({campaignId:'campaign',organizationId:'org',...body})})
;(async()=>{
 const f={name:'Team store',org:'Team',url:'https://team.example/store',status:'active',raised:'$250',goal:'$1,000',pct:25,hasGoal:true}
 assert.equal(helpers.campaignPhase({...f,endsAt:'2020-01-01'}),'closed');assert.equal(helpers.campaignPhase({...f,status:'draft'}),'upcoming');assert.equal(helpers.campaignPhase(f),'open')
 const brand=helpers.validateBrand({name:'Team',accent:'invalid',purpose:'Funds support the junior program.'});assert.equal(brand.accent,'#2457d6')
 const suggestion=helpers.suggestedPost(f,brand,{title:'Team tee',price:25},'product','Facebook');assert.ok(suggestion.caption.includes('Team tee'));assert.ok(suggestion.caption.includes('$25'));assert.ok(suggestion.caption.includes(brand.purpose))
 const closed=helpers.suggestedPost({...f,endsAt:'2020-01-01'},brand,null,'reminder','Facebook');assert.ok(closed.caption.includes('has closed'));assert.ok(!closed.caption.includes('Shop here:'));assert.ok(!closed.headline.includes('Order by'))
 for(const url of ['http://team.example','https://user:pass@team.example','javascript:alert(1)','https://localhost','https://127.0.0.1/'])assert.throws(()=>helpers.safePublicUrl(url))
 assert.equal((await send({action:'tracking_link'},'https://evil.example')).status,403)
 allowed=false;assert.equal((await send({action:'save_settings'})).status,403);allowed=true
 assert.equal((await send({action:'tracking_link',channel:'facebook',targetUrl:'https://evil.example/'})).status,400)
 assert.equal((await send({action:'tracking_link',channel:'facebook',targetUrl:f.url,code:'bad code'})).status,400)
 duplicate=true;assert.equal((await send({action:'tracking_link',channel:'facebook',targetUrl:f.url})).status,409);duplicate=false
 const link=await send({action:'tracking_link',channel:'facebook',targetUrl:f.url,label:'Launch'});assert.equal(link.status,200);assert.ok(link.value.link.share_url.startsWith('https://www.fundraisercommand.com/m/'));assert.equal(writes.find(w=>w.table==='marketing_tracking_links').values.created_by,null,'PIN identities never go into UUID user columns')
 missing=true;assert.equal((await send({action:'update_link',id:'11111111-1111-1111-1111-111111111111',channel:'qr',targetUrl:f.url})).status,404);missing=false
 const post=await send({action:'save_template',name:'Launch',content:'Our store is open.',metadata:{graphic:{headline:'Team store'},brand}});assert.equal(post.status,200)
 const saved=writes.find(w=>w.table==='marketing_templates');assert.equal(saved.values.user_id,null);assert.equal(saved.values.metadata.graphic.headline,'Team store')
 assert.equal((await send({action:'save_template',name:'Post',content:'x',metadata:{plannedAt:'not a date'}})).status,400)
 assert.equal((await send({action:'prepare_asset',contentType:'image/svg+xml'})).status,400);assert.equal((await send({action:'prepare_asset',contentType:'image/png'})).status,200)
 const read=await route.GET({url:'https://www.fundraisercommand.com/api/portal/marketing?organizationId=org&campaignId=campaign'});assert.equal(read.status,200)
 allowed=false;assert.equal((await route.GET({url:'https://www.fundraisercommand.com/api/portal/marketing?organizationId=org&campaignId=campaign'})).value.canEdit,false)
 process.env.VERCEL='1';const h=new Headers({'x-vercel-forwarded-for':'203.0.113.10','x-vercel-ip-city':'Auburn%20Hills','x-vercel-ip-country':'US','user-agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'})
 const result=meta.requestMetadata(h,{ip:'forged',referrer:'https://site.example/page?token=secret',width:390,height:844});assert.equal(result.ip,'203.0.113.10');assert.equal(result.city,'Auburn Hills');assert.equal(result.device,'Mobile');assert.equal(result.browser,'Safari');assert.equal(result.os,'iOS');assert.equal(result.referrer,'https://site.example/page');assert.equal(result.viewport_width,390)
 assert.equal(meta.requestMetadata(new Headers({'user-agent':'Mozilla/5.0 Chrome/130.0 Edg/130.0'})).browser,'Edge')
 delete process.env.VERCEL;assert.equal(meta.requestMetadata(h).ip,null,'Do not trust geo/IP forwarding headers outside the deployment platform')
 console.log('PASS marketing studio and telemetry: factual suggestions, campaign phases, URL safety, origin and write gates, scoped writes, PIN attribution, link collision, planned-date validation, image signing, device parsing and trusted geolocation.')
})().catch(e=>{console.error(e);process.exitCode=1})
