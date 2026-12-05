const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),swc=require('next/dist/build/swc')
function load(file,mocks={}){const exports={};vm.runInNewContext(swc.transformSync(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'},target:'es2022'},module:{type:'commonjs'}}).code,{exports,require:n=>mocks[n]||require(n),Set,Map,URL,Date,process});return exports}
let gate={ok:true,platform:false,role:'admin'},credential={organization_id:'department',access_status:'pending',role:'viewer'},changed=true,calls=[],filters=[],pending=3
function query(){const q={select(){return q},eq(k,v){filters.push([k,v]);return q},maybeSingle:async()=>({data:credential,error:null}),update(v){calls.push(['update',v]);return q},delete(){calls.push(['delete']);return q},then(resolve){return Promise.resolve({data:{id:'credential'},count:pending,error:null}).then(resolve)}};return q}
const db={from:query,rpc:async(name,args)=>{calls.push([name,args]);return {data:changed,error:null}}}
const roles=load('lib/portal/access-administration.ts',{'./authorize-organization-management':{authorizeOrganizationManagement:async()=>gate}})
const common={'next/server':{NextResponse:{json:(body,{status=200}={})=>({body,status})},after:fn=>{calls.push(['after'])}},'@/lib/supabase/admin':{createAdminClient:()=>db},'@/lib/portal/authorize-organization-management':{authorizeOrganizationManagement:async()=>gate},'@/lib/portal/access-administration':roles,'@/lib/portal/access-email':{deliverAccessEmails:async()=>{}}}
const requests=load('app/api/access-requests/route.ts',common),pins=load('app/api/organizations/pins/route.ts',common),members=load('app/api/organizations/members/route.ts',{...common,'@/lib/portal/member-invite':{inviteMember:async()=>{throw Error('Unexpected invite')}}})
const id='11111111-1111-1111-1111-111111111111',request=body=>({json:async()=>({id,...body})})
;(async()=>{
 gate={ok:true,platform:false,role:'manager'};assert.equal((await roles.authorizeAccessAdministration('department')).ok,false);assert.equal((await requests.PATCH(request({decision:'approve'}))).status,403);assert.equal(calls.length,0)
 gate={ok:true,platform:false,role:'admin'};assert.equal((await requests.GET({url:'https://example.test/api/access-requests?organizationId=department'})).body.pending,3);assert.ok(filters.some(([k,v])=>k==='organization_id'&&v==='department'))
 assert.equal((await requests.PATCH(request({decision:'bogus'}))).status,400)
 assert.equal((await requests.PATCH(request({decision:'approve',role:'owner'}))).status,403)
 assert.equal((await requests.PATCH(request({decision:'approve',role:'manager'}))).status,200);assert.deepEqual(JSON.parse(JSON.stringify(calls.find(c=>c[0]==='review_portal_access')[1])),{input_id:id,input_org:'department',input_decision:'approve',input_role:'manager'});assert.ok(calls.some(c=>c[0]==='after'))
 calls=[];assert.equal((await requests.PATCH(request({decision:'deny'}))).status,200);assert.equal(calls[0][1].input_decision,'deny');assert.ok(!calls.some(c=>c[0]==='after'),'denials never send approval emails')
 changed=false;assert.equal((await requests.PATCH(request({decision:'approve'}))).status,409);changed=true
 credential={...credential,access_status:'denied'};assert.equal((await pins.PATCH(request({active:true}))).status,400)
 credential={...credential,access_status:'approved'};calls=[];assert.equal((await pins.PATCH(request({role:'admin'}))).status,200);assert.equal(calls[0][1].role,'admin');assert.equal(calls[0][1].active,undefined,'role update preserves enabled state')
 assert.equal((await pins.PATCH(request({role:'platform_admin'}))).status,400)
 credential={...credential,role:'owner'};assert.equal((await pins.PATCH(request({role:'viewer'}))).status,403);assert.equal((await pins.DELETE(request({}))).status,401)
 const mreq=role=>({json:async()=>({organizationId:'department',membershipId:id,role})})
 assert.equal((await members.PATCH(mreq('viewer'))).status,403);assert.equal((await members.DELETE(mreq('viewer'))).status,403)
 credential={...credential,role:'viewer'};assert.equal((await members.PATCH(mreq('admin'))).status,200)
 gate={ok:false,platform:false,role:null};assert.equal((await requests.GET({url:'https://example.test/api/access-requests?organizationId=department'})).status,403)
 console.log('PASS access center API: tenant-scoped requests/counts, approve/deny, selected role, duplicate decisions, denied activation guard, owner protection, manager denial and PIN/email role changes.')
})().catch(e=>{console.error(e);process.exitCode=1})
