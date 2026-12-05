const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),swc=require('next/dist/build/swc')
function load(file,mocks={}){const exports={};vm.runInNewContext(swc.transformSync(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'},target:'es2022'},module:{type:'commonjs'}}).code,{exports,require:n=>mocks[n]||require(n),Set,URL,Date,process});return exports}
const util=load('lib/updates/feature-updates.ts'),orgA='11111111-1111-1111-1111-111111111111',orgB='22222222-2222-2222-2222-222222222222',userA='user:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',userB='pin:bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const id=n=>String(n).padStart(8,'0')+'-0000-0000-0000-000000000000'
let admin=false,authorized=true,actor=userA,fail=false,rows=[{id:id(1),title:'Global fix',body:'A useful fix',kind:'fixed',status:'published',organization_id:null,published_at:'2026-12-05T12:00:00Z',updated_at:'v1'},{id:id(2),title:'A only',body:'For A',kind:'new',status:'published',organization_id:orgA,published_at:'2026-12-05T12:00:00Z',updated_at:'v1'},{id:id(3),title:'B only',body:'For B',kind:'new',status:'published',organization_id:orgB,published_at:'2026-12-05T12:00:00Z',updated_at:'v1'},{id:id(4),title:'Draft',body:'Private',kind:'new',status:'draft',organization_id:null,updated_at:'v1'},{id:id(5),title:'Archived',body:'Private',kind:'new',status:'archived',organization_id:null,updated_at:'v1'}],dismissals=[]
function from(table){let filters=[],change=null,insert=null,upsert=null;const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},or(expression){const org=expression.split('organization_id.eq.')[1];filters.push(r=>r.organization_id===null||r.organization_id===org);return q},in(k,v){filters.push(r=>v.includes(r[k]));return q},order(){return q},limit(){return q},update(data){change=data;return q},insert(data){insert=data;return q},upsert(data){upsert=data;return q},async result(single=false){if(fail)return {data:null,error:{message:'db unavailable'}};let data=(table==='organizations'?[{id:orgA,name:'A',is_active:true},{id:orgB,name:'B',is_active:true}]:table==='platform_feature_updates'?rows:dismissals).filter(r=>filters.every(f=>f(r)));if(insert){const row={...insert,id:id(10),updated_at:'v-new'};rows.push(row);data=[row]}if(change){for(const row of data)Object.assign(row,change)}if(upsert){if(!dismissals.some(r=>r.update_id===upsert.update_id&&r.identity_key===upsert.identity_key))dismissals.push({...upsert});data=[]}return {data:single?data[0]||null:data,error:null}},maybeSingle(){return q.result(true)},single(){return q.result(true)},then(resolve){return q.result().then(resolve)}};return q}
const db={from},common={'next/server':{NextResponse:{json:(body,{status=200}={})=>({body,status})}},'@/lib/updates/feature-updates':util,'@/lib/supabase/admin':{createAdminClient:()=>db},'@/lib/admin/require-platform-admin':{requirePlatformAdmin:async()=>({ok:admin,status:403,user:{id:'owner'}})},'@/lib/portal/organization-access':{organizationAccess:async org=>authorized&&[orgA,orgB].includes(org)?{db,actor,org:{require_details:false}}:null}}
const management=load('app/api/admin/feature-updates/route.ts',common),portal=load('app/api/portal/feature-updates/route.ts',common)
const get=org=>({url:'https://example.test/api/portal/feature-updates?organizationId='+org})
const req=(body,origin='https://example.test')=>({url:'https://example.test/api/feature-updates',headers:new Headers({origin}),json:async()=>body})
;(async()=>{
 assert.equal((await management.GET()).status,403);assert.equal((await management.POST(req({}))).status,403)
 authorized=false;assert.equal((await portal.GET(get(orgA))).status,403);authorized=true
 let r=await portal.GET(get(orgA));assert.equal(r.body.updates.map(r=>r.title).join(','),'Global fix,A only')
 assert.equal((await portal.POST(req({organizationId:orgA,id:id(3)}))).status,404,'other store updates cannot be dismissed')
 assert.equal((await portal.POST(req({organizationId:orgA,id:id(4)}))).status,404,'draft cannot be dismissed or exposed')
 assert.equal((await portal.POST(req({organizationId:orgA,id:id(1),identity_key:userB}))).status,200);assert.equal(dismissals[0].identity_key,userA,'identity is server-derived')
 assert.equal((await portal.POST(req({organizationId:orgA,id:id(1)}))).status,200);assert.equal(dismissals.length,1,'dismissal is idempotent')
 assert.equal((await portal.GET(get(orgA))).body.updates.map(r=>r.title).join(','),'A only','dismissal persists on reload')
 actor=userB;assert.equal((await portal.GET(get(orgA))).body.updates.length,2,'one user cannot dismiss for everyone')
 actor=userA;assert.equal((await portal.GET(get(orgB))).body.updates.map(r=>r.title).join(','),'B only','global dismissal persists across stores')
 assert.equal((await portal.POST(req({organizationId:orgA,id:id(2)},'https://evil.test'))).status,403)
 admin=true;assert.equal((await management.GET()).body.updates.length,5)
 assert.equal((await management.POST(req({title:'X',body:'Y',kind:'fixed',status:'published',organization_id:'forged'}))).status,400)
 const content={title:'New tool',body:'What changed and where to find it.',kind:'new',status:'draft',organization_id:null}
 assert.equal((await management.POST(req(content))).status,201);assert.equal(rows.at(-1).published_at,null)
 const published=await management.PATCH(req({...content,status:'published',id:id(10),expectedUpdatedAt:'v-new'}));assert.equal(published.status,200);assert.ok(published.body.update.published_at)
 assert.equal((await management.PATCH(req({...content,id:id(10),expectedUpdatedAt:'stale'}))).status,409)
 assert.equal((await management.POST(req(content,'https://evil.test'))).status,403)
 fail=true;assert.equal((await portal.GET(get(orgA))).status,503);assert.equal((await portal.POST(req({organizationId:orgA,id:id(2)}))).status,503)
 console.log('PASS feature updates API: administrator-only drafts/publication, audience isolation, published-only visibility, trusted account/PIN dismissal identity, persistence, idempotence, origin protection, stale edits and database failures.')
})().catch(e=>{console.error(e);process.exitCode=1})
