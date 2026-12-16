const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {stripTypeScriptTypes} = require('node:module')
const vm = require('node:vm')
const {webcrypto} = require('node:crypto')

const org = 'aaaaaaaa-1111-2222-3333-444444444444'
const other = 'bbbbbbbb-1111-2222-3333-444444444444'
const closed = 'cccccccc-1111-2222-3333-444444444444'
const person = (id, name) => ({id, email:id+'@example.test', user_metadata:{full_name:name}})
const users = {
  platform: person('platform', 'Platform'), owner:person('owner','Owner'),
  viewer: person('viewer', 'Viewer'), manager:person('manager','Manager'),
  outsider:person('outsider','Other organization'), delegated:person('delegated','Collection only')
}
const credential = {
  id:'approved', organization_id:org, display_name:'Board member', email:'member@example.test',
  role:'admin', active:true, access_status:'approved', must_change_pin:false, pin_hash:'secret'
}
const tables = {
  organizations: [
    {id:org, name:'MACAC', slug:'macac', is_active:true, private_notes:'secret'},
    {id:other, name:'Other', slug:'other', is_active:true},
    {id:closed, name:'Inactive', slug:'inactive', is_active:false}
  ],
  platform_admins: [{user_id:'platform', is_active:true}, {user_id:'delegated', is_active:false}],
  organization_members: [
    ...['owner','viewer','manager'].map(role=>({role, user_id:role, organization_id:org})),
    {role:'admin', user_id:'outsider', organization_id:other}
  ],
  portal_pin_credentials: [
    credential, {...credential, id:'pending', access_status:'pending'},
    {...credential, id:'denied', access_status:'denied'}, {...credential, id:'disabled', active:false},
    {...credential, id:'external', organization_id:other},
    {...credential, id:'manager', role:'manager', display_name:'email-as-name@example.test'}
  ]
}
const session = {
  credentialId:'approved', organizationId:org, homeOrganizationId:org,
  delegated:false, sessionId:'real', mustChangePin:false, role:'admin', campaignIds:['macac-shop']
}
let user = null, pin = null, preview = null, failure = '', warnings = 0
const calls = [], lookups = [], writes = []
const db = {
  auth:{admin:{getUserById:async id=>{
    lookups.push(id)
    return {data:{user:users[id]}, error:null}
  }}},
  from(table) {
    calls.push(table)
    let rows = tables[table], columns = []
    function result(single) {
      if (table === failure) return {data:null,error:Error('secret')}
      const data = rows.map(row=>Object.fromEntries(columns.map(key=>[key,row[key]])))
      return {data:single ? data[0] || null : data, error:null}
    }
    const query = {
      select(fields) {
        columns = fields.split(',')
        assert.ok(!columns.includes('*') && !columns.includes('pin_hash'))
        return query
      },
      eq(k,v) { rows = rows.filter(row=>row[k] === v); return query },
      order() { return query },
      range(start,end) { rows = rows.slice(start,end+1); return query },
      maybeSingle:async () => result(true),
      then(resolve,reject) { return Promise.resolve(result(false)).then(resolve,reject) },
      async insert(row) { writes.push({table,row}); return {error:table===failure ? Error('secret') : null} }
    }
    return query
  }
}
const imports = {
  '@/lib/pin-auth':{getPortalPinSession:async options=>{
    assert.equal(options.includeCollectionAccess,true)
    return pin
  }},
  '@/lib/portal/view-as':{viewAsIdentity:async ()=>preview},
  '@/lib/supabase/server':{createClient:async options=>{
    assert.equal(options.ignoreViewAs,true)
    return {auth:{getUser:async ()=>({data:{user}})}}
  }},
  '@/lib/supabase/admin':{createAdminClient:()=>db}
}
const source = stripTypeScriptTypes(readFileSync('lib/onboarding/access.ts','utf8'))
  .replace(/^import 'server-only'$/m,'')
  .replace(/import \{([^}]+)\} from '([^']+)'/g,(_,names,path)=>'const {'+names+'}=imports['+JSON.stringify(path)+']')
  .replace(/export /g,'')
const {getOnboardingAccess:access, listOnboardingOrganizations:list, notifyOnboarding:notify} =
  vm.runInNewContext(source + '\n;({getOnboardingAccess,listOnboardingOrganizations,notifyOnboarding})', {
    imports, crypto:webcrypto, console:{warn:message=>{assert.doesNotMatch(message,/secret/); warnings++}}
  })

async function check() {
  assert.equal((await access('bad')).status,400)
  assert.equal((await access(org)).status,401)
  await assert.rejects(list)
  assert.equal(calls.length,0)

  user = users.delegated
  assert.equal((await access(org)).status,403)
  await assert.rejects(list)
  user = users.outsider
  assert.equal((await access(org)).status,403)
  user = null
  for (const patch of [
    {delegated:true}, {homeOrganizationId:other}, {organizationId:other}, {mustChangePin:true},
    {sessionId:'view-as'}, {credentialId:'external'}, {credentialId:'pending'},
    {credentialId:'denied'}, {credentialId:'disabled'}, {credentialId:'deleted'}
  ]) {
    pin = {...session, ...patch}
    assert.equal((await access(org)).status,403,JSON.stringify(patch))
  }
  assert.ok(!calls.includes('organizations'))
  assert.deepEqual(lookups,[])

  pin = session
  const quick = await access(org,'platform')
  assert.equal(quick.actor.id,'pin:approved')
  assert.deepEqual(quick.pinCampaignIds,['macac-shop'])
  assert.deepEqual(lookups,[],'Participant lookup is unnecessary for an organization API response')
  const admin = await access(org)
  assert.equal(admin.ok,true)
  assert.equal(admin.admin,true)
  assert.equal(admin.platform,false)
  assert.equal(admin.actor.id,'pin:approved')
  assert.equal(admin.actor.role,'admin')
  assert.equal(admin.actor.email,credential.email)
  assert.deepEqual(admin.participants.map(p=>p.id).sort().join(','),
    'pin:approved,pin:manager,user:manager,user:owner,user:viewer')
  assert.deepEqual(lookups.sort(),['manager','owner','viewer'])
  assert.doesNotMatch(JSON.stringify([admin.participants,admin.org]),/secret|email-as-name|outsider/)
  await assert.rejects(list)

  // A PIN session cannot upgrade the authenticated member. A credential's saved
  // role also takes precedence over a stale session's role.
  for (const member of ['manager','viewer',null]) {
    user = users[member] || null
    pin = member ? session : {...session,credentialId:'manager'}
    const regular = await access(org.toUpperCase())
    assert.equal(regular.ok,true)
    assert.equal(regular.admin,false)
    assert.equal(regular.actor.id,member ? 'user:'+member : 'pin:manager')
    assert.equal(regular.actor.role,member || 'manager')
    assert.equal(regular.participants.filter(p=>p.id===regular.actor.id).length,1)
    assert.doesNotMatch(JSON.stringify(regular.participants),/@/)
    assert.equal((await access(other)).status,403)
    await assert.rejects(list)
  }

  user = users.owner
  pin = null
  assert.equal((await access(org)).admin,true)
  await assert.rejects(list)
  failure = 'organization_members'
  const error = await access(org)
  assert.equal(error.status,503)
  assert.doesNotMatch(JSON.stringify(error),/secret/)
  failure = ''
  user = users.platform
  for (const kind of ['pin','user']) {
    preview = {kind}
    assert.equal((await access(org)).status,403)
    await assert.rejects(list)
  }
  preview = null
  const previousLookups = lookups.length
  const documentAccess = await access(other,'none')
  assert.equal(documentAccess.ok,true)
  assert.equal(lookups.length,previousLookups,'Downloads do not need the team directory')
  const platform = await access(other,'platform')
  assert.equal(platform.admin && platform.platform,true)
  assert.equal(platform.actor.id,'user:platform')
  assert.equal(platform.participants.map(p=>p.id).sort().join(','),'pin:external,user:outsider,user:platform')
  assert.equal((await access(closed)).status,404)
  assert.deepEqual(JSON.parse(JSON.stringify(await list())),[
    {id:org,name:'MACAC',slug:'macac'}, {id:other,name:'Other',slug:'other'}
  ])

  assert.equal(writes.length,0)
  await notify(admin,'Activity','A step was submitted.')
  assert.equal(writes.length,1)
  const {table,row} = writes[0]
  assert.equal(table,'portal_notification_events')
  assert.equal(row.organization_id,org)
  assert.equal(row.campaign_id,null)
  assert.equal(row.category,'campaign_milestones')
  assert.equal(row.href,'/portal/onboarding?org='+org)
  assert.ok(Number.isFinite(Date.parse(row.processed_at)))
  assert.equal(row.email_enqueued_at,row.processed_at)
  assert.doesNotMatch(JSON.stringify(row),/@|secret|pin:approved/)
  failure = table
  await notify(platform,'Activity','A step was submitted.')
  assert.equal(warnings,1)
  assert.equal(writes[1].row.organization_id,other)
  assert.notEqual(writes[1].row.event_key,row.event_key)
  console.log('Onboarding access, scoped participants and in-app activity checks passed.')
}
check().catch(error=>{console.error(error);process.exitCode=1})
