const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {stripTypeScriptTypes} = require('node:module')
const vm = require('node:vm')

// Load the real workflow, template and field definitions without a Next server.
function load(name) {
  const filename = 'lib/onboarding/' + name + '.ts'
  let source = stripTypeScriptTypes(readFileSync(filename,'utf8'))
  const names = [...source.matchAll(/^export (?:function|class|const) (\w+)/gm)].map(m=>m[1])
  source = source.replace(/^import \{([^}]+)\} from '\.\/(\w+)'/gm, 'const {$1} = load("$2")')
    .replace(/^export /gm,'')
  return vm.runInThisContext('(function(load){\n'+source+'\nreturn {'+names.join(',')+'}\n})',{filename})(load)
}
const {partnerPath,onboardingDestination}=load('links')
const orgId='00000000-0000-4000-8000-000000000003', origin='https://portal.example.test'
const taskLink=partnerPath(orgId,'domain','macac')
assert.equal(taskLink,'/portal/onboarding?org='+orgId+'&step=domain&store=macac')
assert.equal(onboardingDestination(taskLink+'&extra=unused',origin),taskLink)
assert.equal(onboardingDestination('//another.example.test'+taskLink,origin),null)
assert.equal(onboardingDestination('/portal/onboarding?org=invalid',origin),null)
assert.equal(onboardingDestination('/dashboard/onboarding?org='+orgId,origin),null)
assert.equal(onboardingDestination(partnerPath(orgId,'designer'),origin),partnerPath(orgId,'designer'))
const {template} = load('template')
const {canRead,canWork,day,changePlan,InputError,progress} = load('workflow')
const people = ['platform','owner','admin','manager','viewer'].map(role=>({
  id:(role==='viewer' ? 'pin:' : 'user:')+role, role, name:'Test '+role, email:role+'@example.test'
}))
function workspace(slug='macac') {
  const org = {id:'org-'+slug, name:slug.toUpperCase(), slug}
  const plan = template(org,'shop')
  const campaigns = ['shop','second'].map(id=>({id,name:id,slug:id,status:'draft',url:'/shop/'+id}))
  return {org, plan, campaigns, participants:people, logoCount:1, catalog:[{title:'Tee',count:3,price:'20.00'}]}
}
function as(data,role) {
  return {...data, actor:people.find(p=>p.role===role), platform:role==='platform',
    admin:['platform','owner','admin'].includes(role)}
}
const step = (d,id) => d.plan.steps.find(s=>s.id===id)
const act = (d,role,action,id,body={},file) => changePlan(as(d,role),action,{stepId:id,...body},file)
const submit = (d,id,answers,role='admin',fileId) => act(d,role,'submit',id,{answers,fileId})
const approve = (d,id) => act(d,'platform','approve',id)
const revise = (d,id) => act(d,'platform','changes',id,{body:'Please revise.'})
const configure = (d,patch={},role='platform') => changePlan(as(d,role),'configure',{...d.plan,...patch})
const edit = (d,id,patch) => configure(d,{steps:d.plan.steps.map(s=>s.id===id?{...s,...patch}:s)})
const denied = fn => assert.throws(fn,InputError)
function attachment(id,type='application/pdf') {
  return {id,type,name:id+'.pdf',size:100,by:'Test platform',official:true,at:new Date().toISOString(),path:'mock/'+id}
}

function templateAndPermissions() {
  const d = workspace(), other = workspace('other')
  assert.match(d.plan.title,/MACAC/)
  assert.equal(d.plan.enabled,true)
  assert.equal(d.plan.designer,'disabled')
  assert.equal(step(d,'conference').required,false)
  assert.match(step(d,'conference').assignee,/Carla Hotts/)
  assert.match(step(d,'finance').assignee,/Kristin Ansel/)
  assert.match(step(d,'profile').assignee,/Adanna Smith/)
  assert.match(step(d,'artwork').assignee,/Lauren Penner/)
  assert.ok(d.plan.steps.every(s=>!s.assigneeId && s.state==='open'))
  assert.equal(other.plan.enabled,false)
  assert.doesNotMatch(JSON.stringify(other.plan),/MACAC|Carla Hotts|Kristin Ansel|Lauren Penner|Adanna Smith/i)
  denied(()=>act(other,'owner','comment','launch',{body:'Hidden'}))
  denied(()=>configure(other,{enabled:true},'admin'))
  configure(other,{enabled:true})
  assert.equal(other.plan.enabled,true)

  for (const id of ['finance','profile','team','funding','agreement']) {
    assert.equal(canRead(as(d,'viewer'),step(d,id)),false)
    assert.equal(canWork(as(d,'manager'),step(d,id)),false)
    assert.equal(canRead(as(d,'owner'),step(d,id)),true)
    denied(()=>act(d,'viewer','comment',id,{body:'Private'}))
  }
  assert.equal(canWork(as(d,'manager'),step(d,'artwork')),true)
  assert.equal(canRead(as(d,'viewer'),step(d,'artwork')),true)
  assert.equal(canWork(as(d,'viewer'),step(d,'artwork')),false)
  denied(()=>submit(d,'artwork',{existing:'yes'},'viewer'))
  act(d,'viewer','comment','artwork',{body:'Can we use the new logo?'})
  assert.equal(step(d,'artwork').comments[0].by,'Test viewer')
  denied(()=>act(d,'owner','comment','artwork',{body:'routing number 123456789'}))
  edit(d,'artwork',{assigneeId:'pin:viewer',assignee:''})
  assert.equal(step(d,'artwork').assignee,'Test viewer')
  assert.equal(canWork(as(d,'manager'),step(d,'artwork')),false)
  submit(d,'artwork',{existing:'yes'},'viewer')
  denied(()=>act(d,'admin','approve','artwork'))
  denied(()=>act(d,'admin','changes','artwork',{body:'Reject'}))
  denied(()=>act(d,'admin','save','artwork',{answers:{}}))
  approve(d,'artwork')
  assert.equal(step(d,'artwork').approvedBy,'Test platform')
  revise(d,'artwork')
  assert.equal(step(d,'artwork').state,'changes')
  assert.equal(step(d,'artwork').approvedAt,undefined)
  assert.equal(step(d,'artwork').submittedAt,undefined)
  assert.equal(step(d,'artwork').comments.length,2)
  denied(()=>act(d,'platform','unknown','artwork'))
  denied(()=>act(d,'platform','comment','other-task',{body:'Wrong tenant'}))
}

function configuration() {
  const d = workspace()
  const original = d.plan.steps
  const custom = {...original[0],id:'task-1',kind:'custom',title:'Extra',required:false}
  denied(()=>configure(d,{campaignId:'other-organization'}))
  denied(()=>edit(d,'team',{assigneeId:'user:other-organization'}))
  denied(()=>configure(d,{steps:[]}))
  denied(()=>configure(d,{steps:Array.from({length:41},(_,i)=>({...custom,id:'id-'+i}))}))
  denied(()=>configure(d,{steps:[...original,{...custom,id:'team'}]}))
  denied(()=>configure(d,{steps:[...original,{...custom,kind:'finance'}]}))
  denied(()=>edit(d,'team',{kind:'custom'}))
  denied(()=>edit(d,'team',{kind:'constructor'}))
  denied(()=>edit(d,'team',{required:'true'}))
  denied(()=>edit(d,'team',{due:'2025-02-29'}))
  assert.equal(day('2024-02-29'),'2024-02-29')
  for (const link of ['//example.test','http://example.test','https://user:pass@example.test','javascript:alert(1)']) {
    denied(()=>edit(d,'team',{link}))
  }
  for (const link of ['/bank','https://example.test/pay?private=1','https://example.test/pay#private']) {
    denied(()=>edit(d,'finance',{link}))
  }
  configure(d,{steps:[custom,{...custom,id:'task-2'},...original]})
  assert.equal(d.plan.steps[0].id,'task-1')
  submit(d,'task-1',{response:'Ready'})
  approve(d,'task-1')
  edit(d,'task-1',{title:'Changed scope',link:'/portal/help'})
  assert.equal(step(d,'task-1').state,'open')
  assert.equal(step(d,'task-1').answers.response,'Ready')
  denied(()=>configure(d,{steps:original}))
  configure(d,{steps:d.plan.steps.filter(s=>s.id!=='task-2')})
  submit(d,'merchandise',{selection:'Navy tees'})
  approve(d,'merchandise')
  configure(d,{campaignId:'second'})
  assert.equal(step(d,'merchandise').state,'open')
  assert.equal(step(d,'merchandise').approvedBy,undefined)
}

function fieldsAndFiles() {
  const d = workspace()
  for (const body of [
    'Bank account # 123-456-789', 'routing number is 021000021', 'Acct. no: 12345',
    'ABA: 123 456 789', 'Card 1234 5678 9101 1121', '4242-4242-4242-4242',
    'CVV: 123', 'IBAN: GB82 WEST 1234 5698 7654 32', '4242424242424242'
  ]) {
    denied(()=>act(d,'owner','save','profile',{answers:{notes:body}}))
    denied(()=>submit(d,'funding',{terms:body}))
    denied(()=>act(d,'owner','comment','team',{body}))
  }
  assert.deepEqual(d.plan.events,[])
  for (const phone of ['3135779386','+1 (313) 577-9386','1-313-577-9386 ext 123']) {
    act(d,'owner','save','profile',{answers:{phone}})
    act(d,'owner','comment','team',{body:'Call the account manager at '+phone})
    assert.equal(step(d,'profile').answers.phone,phone)
  }
  act(d,'owner','save','profile',{answers:{contact:'  Lead  ',unexpected:'discard me'}})
  assert.deepEqual(step(d,'profile').answers,{contact:'Lead'})
  denied(()=>submit(d,'profile',{contact:'Lead'}))
  denied(()=>submit(d,'profile',{contact:'Lead',email:'invalid'}))
  denied(()=>submit(d,'profile',{contact:'Lead',email:'lead@example.test',website:'bad'}))
  denied(()=>submit(d,'launch',{preferredDate:'2025-02-30'}))
  denied(()=>submit(d,'conference',{scope:'a'.repeat(2001)}))
  denied(()=>submit(d,'artwork',{}))
  act(d,'owner','upload','artwork',{},attachment('logo','image/png'))
  submit(d,'artwork',{})
  denied(()=>act(d,'owner','upload','artwork',{},attachment('second')))
  const finance = {paymentContact:'Treasurer',paymentEmail:'treasurer@example.test',frequency:'monthly'}
  denied(()=>act(d,'owner','upload','finance',{},attachment('private')))
  denied(()=>submit(d,'finance',{...finance,frequency:'daily'}))
  denied(()=>submit(d,'finance',{...finance,paymentEmail:'invalid'}))
  denied(()=>submit(d,'finance',{...finance,paymentContact:'Account 123456789'}))
  edit(d,'finance',{assigneeId:'pin:viewer'})
  submit(d,'finance',{...finance,bankAccount:'discard',notes:'discard'},'viewer')
  assert.deepEqual(step(d,'finance').answers,finance)
}

function agreement() {
  const d = workspace()
  const valid = {signer:'  Test Owner  ',consent:'yes'}
  const sign = (fileId,role='owner',answers=valid)=>submit(d,'agreement',answers,role,fileId)
  denied(()=>sign('none'))
  denied(()=>act(d,'admin','upload','agreement',{},attachment('unauthorized')))
  denied(()=>act(d,'platform','upload','agreement',{},attachment('image','image/png')))
  act(d,'platform','upload','agreement',{},attachment('pdf-a'))
  denied(()=>act(d,'owner','save','agreement',{answers:valid}))
  denied(()=>sign('pdf-a','platform'))
  // An assigned reader of an older plan still cannot sign as an org admin.
  step(d,'agreement').assigneeId='pin:viewer'
  denied(()=>sign('pdf-a','viewer'))
  step(d,'agreement').assigneeId=''
  denied(()=>sign('pdf-a','owner',{signer:'Test Owner',consent:'no'}))
  denied(()=>sign('pdf-a','owner',{signer:' ',consent:'yes'}))
  denied(()=>sign('wrong-file'))
  sign('pdf-a')
  const s = step(d,'agreement')
  assert.equal(s.signature.name,'Test Owner')
  assert.equal(s.signature.by,'Test owner')
  assert.equal(s.signature.actor,'user:owner')
  assert.equal(s.signature.fileId,'pdf-a')
  assert.equal(s.state,'review')
  approve(d,'agreement')
  act(d,'platform','upload','agreement',{},attachment('pdf-b'))
  assert.equal(s.state,'open')
  assert.equal(s.signature,undefined)
  assert.deepEqual(s.answers,{})
  denied(()=>sign('pdf-a'))
  sign('pdf-b','admin')
  revise(d,'agreement')
  assert.equal(s.signature,undefined)
  assert.equal(s.approvedBy,undefined)
  denied(()=>approve(d,'agreement'))
}

function macacSigning() {
  const d=workspace()
  d.org.id='9434cfa4-934a-40da-ac52-88be9f4cc33f'
  const s=step(d,'agreement')
  assert.match(s.instructions,/all three/)
  assert.match(step(d,'funding').instructions,/75%.*25%/)
  assert.equal(canWork(as(d,'platform'),s),false)
  denied(()=>act(d,'platform','upload','agreement',{},attachment('unapproved')))
  denied(()=>configure(d,{steps:d.plan.steps.filter(x=>x!==s)}))
  denied(()=>edit(d,'agreement',{required:false}))
  denied(()=>edit(d,'agreement',{link:'https://example.com/another-document'}))
  act(d,'owner','comment','agreement',{body:'I have a question.'})
  assert.equal(s.comments.length,1)
  // Even a pre-existing PDF or single-party signature cannot trigger approval.
  s.files.push(attachment('draft'))
  denied(()=>submit(d,'agreement',{signer:'Test Owner',consent:'yes'},'owner','draft'))
  s.state='review'
  s.signature={name:'Test Owner',fileId:'draft'}
  denied(()=>approve(d,'agreement'))
  denied(()=>revise(d,'agreement'))
  for(const task of d.plan.steps)task.state='approved'
  const publish=()=>act(d,'platform','publish','',{confirm:'shop'})
  denied(()=>publish())
  edit(d,'agreement',{state:'approved',executedAgreement:'MACAC-2026-12-17'})
  denied(()=>publish())
  // Simulate completion by the signature service and edit the checklist.
  Object.assign(step(d,'agreement'),{executedAgreement:'MACAC-2026-12-17',approvedBy:'All three signers'})
  edit(d,'agreement',{title:'Partnership agreement',instructions:'Updated checklist note'})
  assert.equal(step(d,'agreement').approvedBy,'All three signers')
  assert.equal(step(d,'agreement').state,'approved')
  assert.equal(step(d,'agreement').comments.length,1)
  publish()
}

function domainAndDesigner() {
  const d = workspace()
  const status = (choice,status,role='platform')=>act(d,role,'domain','domain',{choice,status})
  for (const vanity of ['-bad','bad-','two words','macac.store','x'.repeat(64)]) denied(()=>submit(d,'domain',{vanity}))
  denied(()=>submit(d,'domain',{vanity:'MACAC',backup:'macac'}))
  denied(()=>status('macac','available'))
  submit(d,'domain',{vanity:' MACAC ',backup:'MACAC-MI'})
  assert.equal(step(d,'domain').answers.vanity,'macac')
  denied(()=>approve(d,'domain'))
  denied(()=>status('macac','available','owner'))
  denied(()=>status('unrequested','available'))
  status('macac','unavailable')
  denied(()=>approve(d,'domain'))
  status('macac-mi','available')
  approve(d,'domain')
  denied(()=>status('macac','connected'))
  status('macac-mi','connected')
  assert.equal(d.plan.domainStatus,'connected')
  revise(d,'domain')
  submit(d,'domain',{vanity:'another'})
  assert.equal(d.plan.domainStatus,'requested')
  assert.equal(d.plan.domainChoice,'')

  denied(()=>submit(d,'designer',{choice:'invalid'}))
  submit(d,'designer',{choice:'discuss'})
  denied(()=>approve(d,'designer'))
  revise(d,'designer')
  d.logoCount=0
  submit(d,'designer',{choice:'yes'})
  denied(()=>approve(d,'designer'))
  d.logoCount=1
  approve(d,'designer')
  assert.equal(d.plan.designer,'enabled')
  revise(d,'designer')
  d.logoCount=0
  submit(d,'designer',{choice:'no'})
  approve(d,'designer')
  assert.equal(d.plan.designer,'disabled')
  const other=workspace('other')
  configure(other,{enabled:true})
  submit(other,'designer',{choice:'yes'})
  denied(()=>approve(other,'designer'))
}

function progressAndHistory() {
  const d = workspace()
  configure(d,{steps:d.plan.steps.filter(s=>s.kind==='conference')})
  assert.equal(progress(d.plan).total,1,'Count optional tasks when no required tasks remain')
  for (let i=0;i<201;i++)act(d,'admin','save','conference',{answers:{scope:'Draft '+i}})
  assert.equal(d.plan.events.length,200)
  assert.equal(step(d,'conference').answers.scope,'Draft 200')
  assert.doesNotMatch(JSON.stringify(d.plan.events),/Draft 200/)
  submit(d,'conference',{scope:'Program shirts'})
  const current = progress(d.plan)
  assert.equal(current.review,1)
  assert.match(current.next,/Awaiting review/)
  approve(d,'conference')
  assert.equal(progress(d.plan).approved,1)
  assert.equal(progress(d.plan).phase,'Ready for launch')
}

function launch() {
  const d = workspace()
  const publish = (role='platform',confirm='shop')=>changePlan(as(d,role),'publish',{confirm})
  assert.equal(progress(d.plan).total,d.plan.steps.length-1)
  assert.equal(progress(d.plan).approved,0)
  assert.equal(progress(d.plan).phase,'In progress')
  denied(()=>publish())
  denied(()=>submit(d,'preview',{decision:'approve'},'platform'))
  denied(()=>submit(d,'preview',{decision:'changes'}))
  submit(d,'preview',{decision:'changes',notes:'Change the header'})
  assert.equal(progress(d.plan).phase,'In review')
  denied(()=>approve(d,'preview'))
  revise(d,'preview')
  assert.ok(progress(d.plan).next.includes(step(d,'preview').title))
  act(d,'platform','upload','agreement',{},attachment('final'))
  const answers = {
    profile:{contact:'Lead',email:'lead@example.test'},team:{contacts:'Board'},
    domain:{vanity:'macac'},artwork:{existing:'yes'},designer:{choice:'yes'},
    merchandise:{selection:'Tees'},funding:{terms:'Reviewed'},
    finance:{paymentContact:'Treasurer',paymentEmail:'pay@example.test',frequency:'quarterly'},
    agreement:{signer:'Test Owner',consent:'yes'},preview:{decision:'approve'},launch:{preferredDate:'2024-09-04'}
  }
  for (const s of d.plan.steps.filter(s=>s.required)) {
    submit(d,s.id,answers[s.id],'owner',s.id==='agreement'?'final':undefined)
    if(s.id==='domain')act(d,'platform','domain',s.id,{choice:'macac',status:'available'})
    approve(d,s.id)
  }
  assert.equal(d.plan.launchDate,'2024-09-04')
  assert.equal(progress(d.plan).phase,'Ready for launch')
  assert.equal(step(d,'conference').state,'open')
  denied(()=>publish('owner'))
  denied(()=>publish('platform','other-shop'))
  denied(()=>publish('platform',''))
  d.logoCount=0
  denied(()=>publish())
  d.logoCount=1
  d.campaigns[0].status='archived'
  denied(()=>publish())
  d.campaigns[0].status='draft'
  const catalog=d.catalog
  d.catalog=[]
  denied(()=>publish())
  d.catalog=catalog
  configure(d,{launchDate:'2999-01-01'})
  denied(()=>publish())
  configure(d,{launchDate:'2024-09-04'})
  publish()
  assert.ok(d.plan.launchedAt)
  assert.equal(progress(d.plan).phase,'Launched')
  assert.equal(d.plan.events[0].by,'Test platform')
  denied(()=>publish())
  denied(()=>configure(d,{campaignId:'second'}))
}

templateAndPermissions()
configuration()
fieldsAndFiles()
agreement()
macacSigning()
domainAndDesigner()
progressAndHistory()
launch()
console.log('Onboarding templates, scoped collaboration, reviews, signatures, designer and launch checks passed.')
