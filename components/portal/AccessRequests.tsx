'use client'
import {useState} from 'react'
import {useRouter} from 'next/navigation'
type AccessRequest={id:string;display_name:string;email?:string|null;access_status?:string;role:string;created_at:string;reviewed_at?:string|null;requested_position?:string|null;requested_permissions?:string[]|null}

function Applicant({row}:{row:AccessRequest}){
 return <td>
  <strong>{row.display_name}</strong><small className="fc-member-id">{row.email}</small>
  {(row.requested_position||!!row.requested_permissions?.length)&&<div className="macac-request-details">
   {row.requested_position&&<span><b>Role / Position</b> · {row.requested_position}</span>}
   {!!row.requested_permissions?.length&&<span><b>Permissions requested</b> · {row.requested_permissions.join(', ')}</span>}
  </div>}
 </td>
}

type Props={requests:AccessRequest[];canAssignOwner:boolean;macacReview?:'platform'|'readonly'}

export default function AccessRequests({requests,canAssignOwner,macacReview}:Props){
 const router=useRouter(),[busy,setBusy]=useState(''),[message,setMessage]=useState(''),[failed,setFailed]=useState(false),[roles,setRoles]=useState<Record<string,string>>({})
 const pending=requests.filter(r=>r.access_status==='pending'),reviewed=requests.filter(r=>r.email&&r.access_status!=='pending')
 async function resend(row:AccessRequest){
  if(busy||macacReview!=='platform')return
  setBusy(row.id);setMessage('');setFailed(false)
  try{
   const response=await fetch('/api/macac-access/resend',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id})
   })
   if(response.status===409){
    router.refresh()
    throw Error('This request is no longer pending. Refresh to see the decision.')
   }
   if(response.status===403)throw Error('Only a signed-in platform administrator can resend a review link.')
   if(response.status===429)throw Error('Please wait before sending another review link for this request.')
   if(!response.ok||!(await response.json().catch(()=>null))?.ok)throw Error('The review link could not be queued. Please try again.')
   setMessage('A review link for '+row.display_name+' has been queued for Adanna Smith.')
  }catch(error){
   setFailed(true)
   setMessage(error instanceof Error?error.message:'Unable to connect. Please try again.')
  }finally{setBusy('')}
 }
 async function decide(row:AccessRequest,decision:'approve'|'deny'){
  if(macacReview)return
  setBusy(row.id);setMessage('');setFailed(false)
  try{const response=await fetch('/api/access-requests',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id,decision,role:roles[row.id]||'viewer'})});const data=await response.json();if(!response.ok)throw Error(data.error||'Unable to review request.');setMessage(decision==='approve'?'Access approved. Their PIN is active and an approval email has been queued.':'Access denied. Their PIN remains inactive.');router.refresh()}catch(error){setFailed(true);setMessage(error instanceof Error?error.message:'Unable to connect. Please try again.')}finally{setBusy('')}
 }
 return <div className="portal-card">
  <div className="portal-card-head">
   <div>
    <span>{macacReview?'MACAC | THE COLLECTION':'LOGIN PORTAL REQUESTS'}</span>
    <h2>Access requests</h2>
    {macacReview
     ?<p>Requests go to Adanna Smith for review by email. PINs stay inactive until she approves access and selects a role.</p>
     :<p>Requests submitted through “Request access” on this department’s login page. PINs stay inactive until approved.</p>}
    {!macacReview&&pending.some(r=>r.requested_position)&&<p>Approval gives access to MACAC | The Collection with the role you select.</p>}
   </div>
   <strong>{pending.length} pending</strong>
  </div>
  {message&&<p className="fc-note" role={failed?'alert':'status'}>{message}</p>}
  {pending.length?<div className="fc-table-scroll">
   <table className="fc-table">
    <thead><tr><th>Applicant</th><th>Requested</th>
     {macacReview?<><th>Review status</th>{macacReview==='platform'&&<th>Review link</th>}</>:<><th>Grant access as</th><th>Decision</th></>}
    </tr></thead>
    <tbody>{pending.map(row=><tr key={row.id}>
     <Applicant row={row}/>
     <td>{new Date(row.created_at).toLocaleString('en-US',{timeZone:'America/Detroit'})}</td>
     {macacReview?<><td>
       <strong>Adanna Smith</strong>
       <small className="fc-member-id">Awaiting review</small>
      </td>
      {macacReview==='platform'&&<td className="fc-table-action">
       <button className="fc-btn" type="button" aria-label={'Resend review link for '+row.display_name}
        disabled={!!busy} onClick={()=>void resend(row)}>{busy===row.id?'Queuing…':'Resend review link'}</button>
      </td>}
     </>:<>
      <td><select aria-label={'Access level for '+row.display_name} className="fc-inline-select" value={roles[row.id]||'viewer'} disabled={!!busy} onChange={e=>setRoles({...roles,[row.id]:e.target.value})}><option value="viewer">Viewer</option><option value="manager">Manager</option><option value="admin">Admin</option>{canAssignOwner&&<option value="owner">Owner</option>}</select></td>
      <td className="fc-table-action"><button className="fc-btn fc-btn-primary" disabled={!!busy} onClick={()=>void decide(row,'approve')}>{busy===row.id?'Saving…':'Approve'}</button><button className="fc-btn access-deny" disabled={!!busy} onClick={()=>void decide(row,'deny')}>Deny</button></td>
     </>}
    </tr>)}</tbody>
   </table>
  </div>:<div className="access-empty"><strong>You’re caught up</strong><p>There are no pending access requests.</p></div>}
  <details className="access-request-history"><summary>Reviewed requests · {reviewed.length}</summary>{reviewed.length?<div className="fc-table-scroll"><table className="fc-table"><thead><tr><th>Applicant</th><th>Decision</th><th>Access level</th><th>Reviewed</th></tr></thead><tbody>{reviewed.map(row=><tr key={row.id}><Applicant row={row}/><td>{row.access_status==='denied'?'Denied':'Approved'}</td><td>{row.access_status==='denied'?'No access':row.role}</td><td>{row.reviewed_at?new Date(row.reviewed_at).toLocaleString('en-US',{timeZone:'America/Detroit'}):'Previously reviewed'}</td></tr>)}</tbody></table></div>:<p>No reviewed requests yet.</p>}</details>
 </div>
}
