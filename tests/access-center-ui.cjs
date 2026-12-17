process.env.NODE_ENV='test'
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),swc=require('next/dist/build/swc'),{JSDOM}=require('jsdom')
const dom=new JSDOM('<div id="app"></div>',{pretendToBeVisual:true,url:'https://www.fundraisercommand.com/portal/members?org=department&campaign=collection&tab=requests'})
Object.assign(global,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true})
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client')
let requestReads=0,inboxReads=0,unread=3,pending=2,refreshes=0,reject=false,networkFail=false,saves=[];const timers=[]
const choices=['Full Admin','Financials','Orders','Products & Artwork','Marketing','Reports','Users & Access']
const resends=[]
let resendStatus=200
async function fetchMock(url,options){
 if(url==='/api/macac-access/resend'){
  assert.equal(options.method,'POST')
  resends.push(JSON.parse(options.body))
  return {ok:resendStatus===200,status:resendStatus,json:async()=>({ok:resendStatus===200})}
 }
 if(url.startsWith('/api/portal/notifications?')){
  inboxReads++
  return {ok:true,status:200,json:async()=>({events:[],unread})}
 }
 if(url==='/api/portal/preferences'){
  assert.equal(JSON.parse(options.body).markNotificationsRead,true)
  unread=0
  return {ok:true}
 }
 if(url.startsWith('/api/access-requests?organizationId='))requestReads++
 if(url.startsWith('/api/access-requests?slug='))return {ok:true,json:async()=>({enabled:true,permissions:url.endsWith('=macac')?choices:undefined})}
 if(options?.method==='POST'){saves.push(JSON.parse(options.body));return {ok:true,json:async()=>({ok:true})}}
 if(options?.method==='PATCH'){if(networkFail)throw Error('Connection interrupted');saves.push(JSON.parse(options.body));return {ok:!reject,status:reject?409:200,json:async()=>reject?{error:'Already reviewed. Refresh to see the decision.'}:{ok:true}}}return {ok:true,status:200,json:async()=>({pending})}}
function load(file,mocks={}){const exports={};vm.runInNewContext(swc.transformSync(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript',tsx:true},target:'es2022',transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}}).code,{exports,require:n=>n.endsWith('.css')?{}:mocks[n]?{...mocks[n],__esModule:true}:require(n),fetch:fetchMock,window,document,AbortController,CustomEvent:dom.window.CustomEvent,FormData:dom.window.FormData,Event:dom.window.Event,URL,setInterval:fn=>{timers.push(fn);return timers.length},clearInterval(){},Date,Error});return exports}
const polling=load('lib/portal/polling.ts')
const common={'@/lib/portal/polling':polling,'next/navigation':{useRouter:()=>({refresh:()=>refreshes++})},'next/link':{default:({children,...props})=>React.createElement('a',props,children)}}
const Bell=load('components/portal/NotificationInbox.tsx',{...common,'@/components/public/useDialogAccessibility':{useDialogAccessibility:()=>null}}).default
const notice=load('components/portal/AccessRequestNotice.tsx',common)
const Tabs=load('components/portal/AccessCenterTabs.tsx',{...common,'./AccessRequestNotice':notice}).default
const RequestForm=load('components/AccessRequestForm.tsx',{'@/components/legal/LegalLinks':{LegalNotice:()=>null}}).default
const Requests=load('components/portal/AccessRequests.tsx',common).default
const Pins=load('components/admin/PinAccessManager.tsx',{...common,'./PinCollectionAssignments':{default:()=>null}}).default
const Members=load('components/admin/OrganizationMemberManager.tsx',common).default
const root=createRoot(document.getElementById('app'))
const all=selector=>[...document.querySelectorAll(selector)],byText=(selector,text)=>all(selector).find(el=>el.textContent===text)
;(async()=>{
 await act(async()=>root.render(React.createElement(Tabs,{organizationId:'department',pending:2,canTrack:true,initialTab:'requests'},['Visitors','Users','Control','Requests'].map(text=>React.createElement('div',{key:text},text)))))
 assert.equal(requestReads,0,'The access center already has the server count')
 assert.equal(all('[role=tab]').length,4);assert.equal(all('[role=tabpanel]').filter(el=>!el.hidden)[0].textContent,'Requests');assert.ok(byText('[role=tab]','↗Access requests2'))
 await act(async()=>byText('[role=tab]','◎Visitor tracking').click());assert.equal(all('[role=tabpanel]').filter(el=>!el.hidden)[0].textContent,'Visitors');assert.ok(window.location.search.includes('campaign=collection'));assert.ok(window.location.search.includes('tab=visitors'))
 await act(async()=>byText('[role=tab]','◎Visitor tracking').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true})));assert.equal(all('[role=tabpanel]').filter(el=>!el.hidden)[0].textContent,'Users');assert.equal(document.activeElement.id,'access-tab-users')
 pending=3;await act(async()=>window.dispatchEvent(new dom.window.Event('access-requests-updated')));assert.ok(document.querySelector('.access-request-badge').textContent==='3');assert.ok(refreshes>0)
 await act(async()=>root.render(React.createElement(notice.default,{organizationId:'department',href:'/portal/members?org=department&tab=requests'})));assert.ok(document.querySelector('.access-overview-notice').textContent.includes('3 people'));assert.ok(document.querySelector('a').href.endsWith('tab=requests'))
 pending=0;await act(async()=>window.dispatchEvent(new dom.window.Event('access-requests-updated')));assert.equal(document.querySelector('.access-overview-notice'),null)
 assert.equal(requestReads,3)
 await act(async()=>root.render(React.createElement(Tabs,{organizationId:'other',pending:2,canTrack:false},['Visitors','Users','Control','Requests'])))
 await act(async()=>window.dispatchEvent(new dom.window.Event('access-requests-updated')))
 assert.equal(requestReads,3,'Non-reviewers should never poll for pending requests')
 const bells=org=>React.createElement(React.Fragment,null,
  React.createElement(Bell,{organizationId:org}),React.createElement(Bell,{organizationId:org}))
 await act(async()=>root.render(bells('department')))
 assert.equal(inboxReads,1,'Desktop and mobile share a single notification read')
 assert.equal(all('[aria-label="Notifications, 3 unread"]').length,2)
 await act(async()=>all('.fc-notification-bell')[0].click())
 await act(async()=>byText('button','Mark all read').click())
 assert.equal(inboxReads,2)
 assert.equal(all('.fc-notification-bell b').length,0)
 await act(async()=>root.render(bells('other')))
 assert.equal(inboxReads,3)
 assert.equal(document.querySelector('.fc-inbox'),null)
 for(const organizationSlug of ['other','macac']){
  await act(async()=>root.render(React.createElement(RequestForm,{organizationSlug,key:organizationSlug})))
  await act(async()=>byText('button','Request access').click())
  const position=document.querySelector('[name=position]')
  const boxes=all('input[type=checkbox]')
  if(organizationSlug==='other'){
   assert.equal(position,null)
   assert.equal(boxes.length,0)
   continue
  }
  assert.equal(position.required,true)
  assert.deepEqual(boxes.map(box=>box.value),choices)
  const form=document.querySelector('form')
  form.elements.namedItem('name').value='Committee Member'
  form.elements.namedItem('email').value='member@example.test'
  form.elements.namedItem('pin').value='12345678'
  position.value=' Treasurer '
  const submit=()=>act(async()=>{form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}))})
  await submit()
  assert.equal(saves.length,0)
  assert.match(document.querySelector('[role=alert]').textContent,/at least one permission/)
  const toggle=value=>act(async()=>boxes.find(box=>box.value===value).click())
  await toggle('Financials')
  await toggle('Full Admin')
  assert.deepEqual(boxes.filter(b=>b.checked).map(b=>b.value),['Full Admin'])
  await toggle('Financials')
  await toggle('Reports')
  await submit()
  assert.deepEqual(saves.at(-1).permissions,['Financials','Reports'])
  assert.equal(saves.at(-1).position,'Treasurer')
  assert.ok(!('role' in saves.at(-1)))
  assert.match(document.querySelector('[role=status]').textContent,/Adanna Smith.*only after approval/)
 }
 const row={id:'request',requested_position:'President',requested_permissions:['Full Admin'],display_name:'New Member',email:'member@example.test',access_status:'pending',role:'viewer',created_at:'2026-12-05T12:00:00Z'}
 await act(async()=>root.render(React.createElement(Requests,{requests:[row],canAssignOwner:false})));assert.ok(!all('option').some(o=>o.value==='owner'))
 assert.match(document.querySelector('.macac-request-details').textContent,/President.*Full Admin/)
 assert.ok(document.body.textContent.includes('Approval gives access to MACAC | The Collection with the role you select.'))
 assert.equal(document.querySelector('select').value,'viewer')
 await act(async()=>{const select=document.querySelector('select');select.value='manager';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})
 await act(async()=>byText('button','Approve').click());assert.equal(saves.at(-1).role,'manager');assert.equal(saves.at(-1).decision,'approve');assert.ok(document.querySelector('[role=status]').textContent.includes('approved'))
 reject=true;await act(async()=>byText('button','Deny').click());assert.equal(saves.at(-1).decision,'deny');assert.ok(document.querySelector('[role=alert]').textContent.includes('Already reviewed'));assert.ok(!byText('button','Deny').disabled)
 networkFail=true;await act(async()=>byText('button','Deny').click());assert.ok(document.querySelector('[role=alert]').textContent.includes('Connection interrupted'));assert.ok(!byText('button','Approve').disabled);networkFail=false;reject=false
 await act(async()=>root.render(React.createElement(Requests,{requests:[{...row,access_status:'denied',reviewed_at:'2026-12-05T13:00:00Z'}],canAssignOwner:true})));assert.ok(document.body.textContent.includes('no pending access requests'));assert.ok(document.body.textContent.includes('Denied'));assert.ok(!byText('button','Approve'))
 assert.match(document.querySelector('.access-request-history .macac-request-details').textContent,/President.*Full Admin/)
 const routed=(macacReview,requests)=>React.createElement(Requests,{key:'macac',requests,canAssignOwner:true,macacReview})
 for(const mode of ['readonly','platform']){
  await act(async()=>root.render(routed(mode,[{...row,requested_position:null}])))
  assert.match(document.body.textContent,/Adanna Smith/)
  assert.match(document.body.textContent,/Awaiting review/)
  assert.equal(document.querySelector('select'),null)
  assert.ok(!byText('button','Approve')&&!byText('button','Deny'))
  assert.equal(!!byText('button','Resend review link'),mode==='platform')
 }
 await act(async()=>root.render(routed('platform',[row])))
 assert.match(document.querySelector('.macac-request-details').textContent,/President.*Full Admin/)
 const resend=()=>act(async()=>byText('button','Resend review link').click())
 const savedDecisions=saves.length
 await resend()
 assert.deepEqual(resends,[{id:row.id}])
 assert.match(document.querySelector('[role=status]').textContent,/queued for Adanna Smith/)
 for(const [status,expected] of [[429,/wait/i],[403,/platform administrator/],[409,/no longer pending/],[503,/could not be queued/]]){
  const before=refreshes
  resendStatus=status
  await resend()
  assert.match(document.querySelector('[role=alert]').textContent,expected)
  assert.equal(refreshes,before+Number(status===409))
  assert.ok(!byText('button','Resend review link').disabled)
 }
 assert.equal(saves.length,savedDecisions,'Resending a link must not make an access decision')
 await act(async()=>root.render(routed('platform',[{...row,access_status:'approved',reviewed_at:row.created_at}])))
 assert.ok(!byText('button','Resend review link'))
 assert.match(document.querySelector('.access-request-history').textContent,/Approved/)
 console.log('PASS MACAC decision routing, read-only status, platform-only resend, rate limit and stale review handling.')
 await act(async()=>root.render(React.createElement(Pins,{organizationId:'department',credentials:[{...row,access_status:'approved',active:true,loginCount:1,lastLogin:null}],canAssignOwner:false})))
 await act(async()=>{const select=document.querySelector('select[aria-label]');select.value='admin';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}))});assert.equal(saves.at(-1).role,'admin');assert.ok(!document.querySelector('select[aria-label]').disabled)
 networkFail=true;await act(async()=>{const select=document.querySelector('select[aria-label]');select.value='viewer';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}))});assert.ok(document.body.textContent.includes('Connection interrupted'));assert.ok(!document.querySelector('select[aria-label]').disabled);networkFail=false
 await act(async()=>root.render(React.createElement(Members,{organizationId:'department',members:[{id:'membership',user_id:'user',email:'user@example.test',role:'viewer',created_at:row.created_at}],canAssignOwner:false})))
 await act(async()=>{const select=document.querySelector('select[aria-label]');select.value='manager';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}))});assert.equal(saves.at(-1).membershipId,'membership');assert.equal(saves.at(-1).role,'manager')
 await act(async()=>root.unmount());console.log('PASS access center UI: four accessible tabs, keyboard navigation, campaign-preserving URLs, live request badge/Overview, approval role, denial/error recovery, reviewed history and PIN/email role controls.')
})().catch(e=>{console.error(e);process.exitCode=1})
