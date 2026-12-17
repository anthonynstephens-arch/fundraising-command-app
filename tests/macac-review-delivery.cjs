const assert=require('node:assert/strict')
const {stripTypeScriptTypes}=require('node:module')
const {readFileSync}=require('node:fs')
const crypto=require('node:crypto')
function load(path,mocks={}){
 const source=stripTypeScriptTypes(readFileSync(path,'utf8'))
 const names=Array.from(source.matchAll(/^export (?:async )?(?:const|function) (\w+)/gm),m=>m[1])
 const code=source.replace(/^import 'server-only'$/gm,'')
  .replace(/^import (\{[^}]+\}) from '([^']+)'/gm,'const $1=mocks["$2"]')
  .replace(/^export /gm,'')
 return new Function('mocks',code+'\nreturn {'+names.join(',')+'}')(mocks)
}
const after=[],calls=[],messages=[]
const reviewKey=crypto.randomBytes(32).toString('hex')
const reviewer='adanna@wayne.edu', owner='anthony@detroitdecalandapparel.com'
const email='requester@example.test',id=crypto.randomUUID()
const job={job_id:crypto.randomUUID(),lease_id:crypto.randomUUID(),request_id:id,email,display_name:'Test <Person>',
 position_title:'Treasurer',permissions:['Financials','Reports'],role_granted:null,kind:'review',recipient:reviewer,link_secret:reviewKey}
const copy={...job,kind:'request_copy',recipient:owner,job_id:crypto.randomUUID(),link_secret:null}
let reply=null,platform=false,viewAs=false
const common={'node:crypto':crypto,'next/server':{after:fn=>after.push(fn)},'@/lib/supabase/admin':{createAdminClient:()=>({
 async rpc(name,params){
  calls.push([name,params])
  if(name==='claim_macac_notices')return {data:[job,copy]}
  if(name==='finish_macac_notice')return {data:true}
  return {data:reply}
 }
})}}
const mail=load('lib/portal/macac-access-mail.ts',{...common,'./email-template':load('lib/portal/email-template.ts'),
 './email-transport':{emailSender:()=>({from:'mailer@example.test',bcc:owner}),
  emailTransport:()=>({sendMail:async message=>{messages.push(message);return {accepted:message.to.address===owner?[]:[reviewer]}},close(){}})}
})
const review=load('app/api/macac-access/review/route.ts',{...common,'@/lib/portal/macac-access-mail':mail})
const resend=load('app/api/macac-access/resend/route.ts',{...common,'@/lib/portal/macac-access-mail':mail,
 '@/lib/admin/require-platform-admin':{requirePlatformAdmin:async()=>({ok:platform,user:{id:'real-admin'}})},
 '@/lib/portal/view-as':{viewAsIdentity:async()=>viewAs}})
const origin='https://www.fundraisercommand.com'
const req=(body,source=origin)=>new Request(origin+'/api/macac-access/review',{method:'POST',body:JSON.stringify(body),headers:{origin:source,'content-type':'application/json'}})
async function run(){
 const results=await mail.deliverMacacNotices(id)
 assert.equal(results.sent,1)
 assert.equal(results.failed,1)
 const finishes=calls.filter(([key])=>key==='finish_macac_notice')
 assert.equal(finishes.length,2)
 assert.equal(finishes.find(([,p])=>p.p_job===copy.job_id)[1].p_sent,false)
 assert.equal(finishes.find(([,p])=>p.p_job===job.job_id)[1].p_sent,true)
 assert.equal(messages.length,2)
 const [toAdanna,toOwner]=messages
 assert.equal(toAdanna.to.address,reviewer)
 assert.equal(toOwner.to.address,owner)
 assert(!toAdanna.bcc&&!toAdanna.cc&&!toOwner.bcc)
 for(const msg of messages){
  assert.match(msg.text,/Treasurer/)
  assert.match(msg.text,/Financials, Reports/)
  assert(!msg.html.includes('<Person>'))
 }
 assert(toAdanna.html.includes('/stores/macac/review-access#review='+reviewKey))
 assert(toAdanna.text.includes('#review='+reviewKey))
 assert(!JSON.stringify(toOwner).includes(reviewKey))
 assert(!JSON.stringify(calls).includes(reviewKey))
 assert.throws(()=>mail.macacMessage({...job,recipient:owner}))
 assert.throws(()=>mail.macacMessage({...job,link_secret:''}))
 const approved=mail.macacMessage({...copy,kind:'approved',recipient:email,role_granted:'manager'})
 const decision=mail.macacMessage({...copy,kind:'decision_copy',role_granted:'manager'})
 const denial=mail.macacMessage({...copy,kind:'decision_copy'})
 assert(approved.text.includes('/stores/macac/login')&&approved.to.address===email)
 assert(decision.text.includes('Approved as manager')&&decision.text.includes('Your MACAC access has been approved.'))
 assert(denial.text.includes('Denied')&&!denial.text.includes('Your MACAC access has been approved.'))
 assert(!JSON.stringify([approved,decision,denial]).includes(reviewKey))
 calls.length=0
 const post=(action,role='viewer',token=reviewKey)=>review.POST(req({token,action,role,id:'ignored',organizationId:'ignored'}))
 assert.equal((await post('approve','owner')).status,400)
 assert.equal((await post('other')).status,400)
 assert.equal((await post('deny','viewer','garbage')).status,400)
 assert.equal((await review.POST(req({token:reviewKey,action:'approve',role:'admin'},'https://foreign.test'))).status,403)
 assert.equal(calls.length,0)
 assert.equal((await post('preview')).status,410)
 reply={name:'Example',position:'Treasurer',permissions:['Orders']}
 const preview=await post('preview')
 assert.deepEqual(await preview.json(),{request:reply})
 assert.match(preview.headers.get('cache-control'),/no-store/)
 assert.equal(after.length,0)
 reply={ok:true,id}
 for(const action of ['approve','deny']){
  const result=await post(action,'manager')
  assert.deepEqual(await result.json(),{ok:true})
  const [key,args]=calls.at(-1)
  assert.equal(key,'decide_macac_access')
  assert.deepEqual(args,{p_action:action,p_digest:crypto.createHash('sha256').update(reviewKey).digest('hex'),p_role:action==='approve'?'manager':'viewer'})
 }
 assert.equal(after.length,2)
 assert.equal((await resend.POST(req({id}))).status,403)
 platform=true;viewAs=true
 assert.equal((await resend.POST(req({id}))).status,403)
 viewAs=false
 for(const [answer,status] of [['wait',429],['unavailable',409],['queued',200]]){
  reply=answer
  assert.equal((await resend.POST(req({id,recipient:'ignored',admin:'ignored'}))).status,status)
  assert.deepEqual(calls.at(-1),['resend_macac_review',{p_admin:'real-admin',p_id:id}])
 }
 assert.equal(after.length,3)
 console.log('PASS MACAC-only routing, private links, separate owner copies, mail failures, one-request review API and guarded reissue.')
}
run().catch(e=>{console.error(e);process.exitCode=1})
