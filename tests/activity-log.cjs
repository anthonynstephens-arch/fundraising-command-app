const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),swc=require('next/dist/build/swc')
function load(file,mocks){const exports={};vm.runInNewContext(swc.transformSync(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'},target:'es2022'},module:{type:'commonjs'}}).code,{exports,process,URL,require:n=>mocks[n]||require(n)});return exports}
let gate={ok:false},user=null,pin=null,rows=[]
const owner=load('lib/activity/owner.ts',{'@/lib/admin/require-platform-admin':{requirePlatformAdmin:async()=>gate}})
const department=load('lib/activity/department.ts',{'@/lib/portal/context':load('lib/portal/context.ts',{})})
const memberOrg='11111111-1111-1111-1111-111111111111',otherOrg='22222222-2222-2222-2222-222222222222'
const route=load('app/api/activity/route.ts',{'@/lib/activity/request-meta':load('lib/activity/request-meta.ts',{}),'next/server':{NextResponse:class{constructor(_,o){this.status=o.status}}},'@/lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user}})}})},'@/lib/pin-auth':{getPortalPinSession:async()=>pin},'@/lib/activity/department':department,'@/lib/supabase/admin':{createAdminClient:()=>({from:table=>{
 if(table==='portal_activity_log')return {insert:async r=>{rows.push(r);return {error:null}}}
 if(table==='platform_admins'){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null})};return q}
 assert.equal(table,'organization_members');const filters={}
 const q={select(){return q},eq(key,value){filters[key]=value;return q},async maybeSingle(){return {data:filters.user_id==='verified'&&filters.organization_id===memberOrg?{organization_id:memberOrg}:null}}}
 return q
}})}})
const request=(body,origin='https://portal.test')=>({headers:{get:k=>k==='origin'?origin:null},nextUrl:{origin:'https://portal.test'},json:async()=>body})
;(async()=>{
 assert.equal(await owner.canReadActivity(),false)
 gate={ok:true,user:{id:'other-admin'}};assert.equal(await owner.canReadActivity(),false)
 gate={ok:true,user:{id:owner.ACTIVITY_OWNER_ID}};assert.equal(await owner.canReadActivity(),true)
 const body={kind:'download',path:'/portal/reports?token=secret',detail:'report.pdf',actor_id:'forged'}
 assert.equal((await route.POST(request(body))).status,401)
 user={id:'verified',email:'user@example.test'}
 assert.equal((await route.POST(request(body,'https://evil.test'))).status,403)
 assert.equal(rows.length,0)
 assert.equal((await route.POST(request(body))).status,204)
 assert.equal(rows[0].actor_id,'verified');assert.equal(rows[0].path,'/portal/reports')
 user=null;pin={credentialId:'123',displayName:'Department PIN',organizationId:'org'}
 assert.equal((await route.POST(request(body))).status,204);assert.equal(rows[1].actor_id,'pin:123')
 assert.equal((await route.POST(request({...body,kind:'invented'}))).status,400)
 user={id:'verified',email:'user@example.test'};pin=null
 assert.equal((await route.POST(request({...body,organizationId:memberOrg}))).status,204)
 assert.equal(rows.at(-1).organization_id,memberOrg)
 assert.equal((await route.POST(request({...body,organizationId:otherOrg}))).status,204)
 assert.equal(rows.at(-1).organization_id,null)
 assert.equal((await route.POST(request({...body,path:'/dashboard/activity',organizationId:memberOrg}))).status,204)
 assert.equal(rows.at(-1).organization_id,null)
 assert.equal(department.departmentActivityOrganization('/station/'+otherOrg+'/orders',memberOrg),otherOrg)
 console.log('PASS activity: owner-only access, other-admin denial, account/PIN attribution, cross-origin rejection, query stripping, event validation')
})().catch(e=>{console.error(e);process.exitCode=1})
