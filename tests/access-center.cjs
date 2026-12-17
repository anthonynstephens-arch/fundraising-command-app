const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),swc=require('next/dist/build/swc')
function load(file,mocks={}){const exports={};vm.runInNewContext(swc.transformSync(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'},target:'es2022'},module:{type:'commonjs'}}).code,{exports,require:n=>mocks[n]||require(n),Set,Map,URL,Date,process});return exports}
let gate={ok:true,platform:false,role:'admin'},credential={organization_id:'department',access_status:'pending',role:'viewer'},changed=true,calls=[],filters=[],pending=3
function query(){const q={select(){return q},eq(k,v){filters.push([k,v]);return q},maybeSingle:async()=>({data:credential,error:null}),update(v){calls.push(['update',v]);return q},delete(){calls.push(['delete']);return q},then(resolve){return Promise.resolve({data:{id:'credential'},count:pending,error:null}).then(resolve)}};return q}
const db={from:query,rpc:async(name,args)=>{calls.push([name,args]);return {data:changed,error:null}}}
const roles=load('lib/portal/access-administration.ts',{'./authorize-organization-management':{authorizeOrganizationManagement:async()=>gate}})
const common={'next/server':{NextResponse:{json:(body,{status=200}={})=>({body,status})},after:fn=>{calls.push(['after'])}},'@/lib/supabase/admin':{createAdminClient:()=>db},'@/lib/portal/authorize-organization-management':{authorizeOrganizationManagement:async()=>gate},'@/lib/portal/access-administration':roles,'@/lib/portal/access-email':{deliverAccessEmails:async()=>{}}}
const macacId='9434cfa4-934a-40da-ac52-88be9f4cc33f'
common['@/lib/portal/macac-access-mail']={deliverMacacNotices:async()=>{}}
const requests=load('app/api/access-requests/route.ts',common),pins=load('app/api/organizations/pins/route.ts',common),members=load('app/api/organizations/members/route.ts',{...common,'@/lib/portal/member-invite':{inviteMember:async()=>{throw Error('Unexpected invite')}}})
const id='11111111-1111-1111-1111-111111111111',request=body=>({json:async()=>({id,...body})})
async function checkAccessIntake(){
 const submissions=[],lookups=[]
 let team=[]
 const intakeDb={
  from(table){
   lookups.push(table)
   let slug
   const q={select:()=>q,eq:(key,value)=>{if(key==='slug')slug=value;return q},limit:()=>q,in:async()=>({data:team}),
    single:async()=>({data:{id:slug==='macac'?macacId:'department'}}),
    maybeSingle:async()=>({data:table==='organizations'?{access_requests_enabled:true}:{user_id:'platform-owner'}})}
   return q
  },
  auth:{admin:{getUserById:async id=>({data:{user:{email:id+'@example.test'}}})}},
  rpc:async(name,input)=>{submissions.push({name,input});return {data:null}}
 }
 const intake=load('app/api/access-requests/route.ts',{...common,'@/lib/supabase/admin':{createAdminClient:()=>intakeDb}})
 const choices=await intake.GET({url:'https://example.test/api/access-requests?slug=macac'})
 assert.deepEqual(Array.from(choices.body.permissions),['Full Admin','Financials','Orders','Products & Artwork','Marketing','Reports','Users & Access'])
 const post=extra=>intake.POST({headers:new Headers(),json:async()=>({
  organizationSlug:'macac',name:'Test Member',email:'member@example.test',pin:'12345678',
  position:' Treasurer ',permissions:['Financials','Reports'],...extra
 })})
 for(const position of [undefined,'','   ','Board\nChair','x'.repeat(101),23])assert.equal((await post({position})).status,400)
 for(const permissions of [undefined,'Financials',[],['Owner'],['Full Admin','Orders'],['Orders','Orders']])assert.equal((await post({permissions})).status,400)
 assert.equal(submissions.length,0)
 assert.equal((await post({role:'owner'})).status,200)
 const {name,input}=submissions[0]
 assert.equal(name,'request_macac_access')
 assert.equal(input.input_position,'Treasurer')
 assert.deepEqual(Array.from(input.input_permissions),['Financials','Reports'])
 assert.deepEqual(Array.from(input.input_recipients),[])
 assert.ok(!('input_role' in input))
 team=[{user_id:'org-admin'}]
 assert.equal((await post({permissions:['Full Admin']})).status,200)
 assert.deepEqual(Array.from(submissions[1].input.input_recipients),[])
 assert.equal(lookups.filter(t=>t==='organization_members').length,0)
 assert.equal((await post({organizationSlug:'plymouth-township-fire-department',position:undefined,permissions:undefined})).status,200)
 assert.equal(submissions[2].name,'request_department_access')
 assert.ok(!('input_position' in submissions[2].input)&&!('input_permissions' in submissions[2].input))
 assert.deepEqual(Array.from(submissions[2].input.input_recipients),['org-admin@example.test'])
 assert.equal(lookups.filter(t=>t==='platform_admins').length,0)
}
;(async()=>{
 await checkAccessIntake()
 gate={ok:true,platform:false,role:'manager'};assert.equal((await roles.authorizeAccessAdministration('department')).ok,false);assert.equal((await requests.PATCH(request({decision:'approve'}))).status,403);assert.equal(calls.length,0)
 gate={ok:true,platform:false,role:'admin'};assert.equal((await requests.GET({url:'https://example.test/api/access-requests?organizationId=department'})).body.pending,3);assert.ok(filters.some(([k,v])=>k==='organization_id'&&v==='department'))
 assert.equal((await requests.PATCH(request({decision:'bogus'}))).status,400)
 assert.equal((await requests.PATCH(request({decision:'approve',role:'owner'}))).status,403)
 assert.equal((await requests.PATCH(request({decision:'approve',role:'manager'}))).status,200);assert.deepEqual(JSON.parse(JSON.stringify(calls.find(c=>c[0]==='review_portal_access')[1])),{input_id:id,input_org:'department',input_decision:'approve',input_role:'manager'});assert.ok(calls.some(c=>c[0]==='after'))
 calls=[];assert.equal((await requests.PATCH(request({decision:'deny'}))).status,200);assert.equal(calls[0][1].input_decision,'deny');assert.ok(!calls.some(c=>c[0]==='after'),'denials never send approval emails')
 credential.organization_id=macacId
 calls=[]
 for(const platform of [true,false]){
  gate={ok:true,role:'admin',platform}
  for(const decision of ['approve','deny'])assert.equal((await requests.PATCH(request({decision}))).status,403)
  assert.equal((await pins.DELETE(request({}))).status,409)
 }
 assert.equal(calls.length,0)
 credential.organization_id='department'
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
