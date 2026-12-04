const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),swc=require('next/dist/build/swc')
function load(file,mocks={}){const exports={};const code=swc.transformSync(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'},target:'es2022'},module:{type:'commonjs'}}).code;vm.runInNewContext(code,{exports,require:n=>Object.hasOwn(mocks,n)?mocks[n]:require(n),URL,Request,Date,Set,Map,process});return exports}
const OWNER='4e9109ee-b524-4fbd-bc77-e31e0a97b510',TARGET='12345678-1234-1234-1234-123456789012'
function query(data){const q={};for(const n of ['select','eq','gt','order'])q[n]=()=>q;q.maybeSingle=async()=>({data,error:null});return q}
;(async()=>{
 let targetReads=0,identity={id:'other'},cookie='pin:'+TARGET
 const makeIdentity=()=>load('lib/portal/view-as.ts',{'server-only':{},react:{cache:f=>f},'next/headers':{cookies:async()=>({get:()=>({value:cookie})})},'@/lib/supabase/server':{createClient:async options=>{assert.equal(options.ignoreViewAs,true);return {auth:{getUser:async()=>({data:{user:identity}})}}}},'@/lib/supabase/admin':{createAdminClient:()=>({from:table=>{if(table==='portal_pin_credentials')targetReads++;return query(table==='platform_admins'?{user_id:OWNER}:{id:TARGET,display_name:'Fixture user',active:true,role:'viewer',organization_id:'fixture-org'})}})}})
 assert.equal(await makeIdentity().viewAsIdentity(),null,'ordinary user cannot activate a forged preview cookie')
 assert.equal(targetReads,0)
 identity={id:OWNER};const active=await makeIdentity().viewAsIdentity();assert.equal(active.kind,'pin');assert.equal(active.pin.id,TARGET)
 cookie='pin:invalid';assert.equal(await makeIdentity().viewAsIdentity(),null)
 const noAdmin=load('app/api/admin/view-as/route.ts',{'next/server':{NextResponse:{json:(body,opts)=>({body,...opts})}},'next/headers':{cookies:async()=>{throw Error('No cookie writes permitted')}},'@/lib/portal/view-as':{viewAsOwner:async()=>null},'@/lib/supabase/admin':{createAdminClient:()=>{throw Error('No database access permitted')}}})
 assert.equal((await noAdmin.GET(new Request('https://example.test/api/admin/view-as?users=1'))).status,403)
 assert.equal((await noAdmin.POST({json:async()=>({target:'pin:'+TARGET})})).status,403)
 let effective={kind:'user',user:{id:TARGET}},real={id:OWNER}
 const server=load('lib/supabase/server.ts',{'@supabase/ssr':{createServerClient:()=>({auth:{getUser:async()=>({data:{user:real},error:null})}})},'next/headers':{cookies:async()=>({getAll:()=>[]})},'@/lib/portal/view-as':{viewAsIdentity:async()=>effective}})
 assert.equal((await (await server.createClient()).auth.getUser()).data.user.id,TARGET)
 assert.equal((await (await server.createClient({ignoreViewAs:true})).auth.getUser()).data.user.id,OWNER)
 effective={kind:'pin',user:null};assert.equal((await (await server.createClient()).auth.getUser()).data.user,null,'PIN preview cannot inherit owner email privileges')
 const mw=load('middleware.ts',{'next/server':{NextResponse:{next:()=>({next:true}),json:(body,opts)=>({body,...opts}),redirect:url=>({redirect:url.pathname})}}})
 const request=(path,method='GET')=>({method,cookies:{has:()=>true},nextUrl:{pathname:path},url:'https://example.test'+path})
 assert.equal(mw.middleware(request('/api/portal/design-reviews','POST')).status,403)
 assert.equal(mw.middleware(request('/portal','POST')).status,403,'server actions must be blocked')
 assert.equal(mw.middleware(request('/api/portal/collections','POST')).next,true)
 assert.equal(mw.middleware(request('/api/admin/view-as','DELETE')).next,true)
 assert.equal(mw.middleware(request('/dashboard')).redirect,'/portal')
 assert.equal(mw.middleware(request('/api/admin/users')).status,403)
 assert.equal(mw.middleware(request('/api/portal/design-reviews')).next,true)
 console.log('PASS View as: owner identity, forged cookie rejection, owner bypass, effective email/PIN identity, read-only API/server actions, platform isolation, and exit path.')
})().catch(e=>{console.error(e);process.exitCode=1})
