-- The MACAC president has request-specific review authority without a portal login.
-- This outbox is isolated from generic organization admin email fan-out and BCC.
create table public.macac_access_notices (
  id uuid primary key default gen_random_uuid(),
  credential_id uuid not null references public.portal_pin_credentials(id) on delete cascade,
  kind text not null check(kind in ('review','request_copy','decision_copy','approved')),
  recipient text not null,
  created_at timestamptz not null default now(),
  granted_role text,
  attempts integer not null default 0,
  lease uuid,
  retry_at timestamptz not null default now(),
  sent_at timestamptz,
  cancelled_at timestamptz,
  token_hash text unique,
  expires_at timestamptz,
  check (token_hash is null or (kind='review' and length(token_hash)=64 and expires_at is not null)),
  check (case kind when 'review' then recipient='adanna@wayne.edu'
                   when 'approved' then true else recipient='anthony@detroitdecalandapparel.com' end)
);
alter table public.macac_access_notices enable row level security;
revoke all on public.macac_access_notices from public,anon,authenticated,service_role;
grant select,insert,update on public.macac_access_notices to service_role;
create index macac_notice_jobs on public.macac_access_notices(retry_at) where sent_at is null and cancelled_at is null;
create index macac_notice_request on public.macac_access_notices(credential_id,created_at desc);

create function public.log_macac_access(p_id uuid, p_actor text, p_detail text)
returns void language sql security invoker set search_path='' as $$
  insert into public.portal_activity_log(actor_id,actor_name,auth_type,organization_id,kind,path,detail,context,source)
  select 'macac-access:'||c.id,p_actor,'visitor',c.organization_id,'request','/api/access-requests',
    'MACAC access · '||p_detail,'MACAC | The Collection · '||c.display_name||' · '||c.email||' · Request '||c.id,'server'
    from public.portal_pin_credentials c where c.id=p_id and c.organization_id='9434cfa4-934a-40da-ac52-88be9f4cc33f';
$$;

create function public.queue_macac_review(p_id uuid)
returns void language sql security invoker set search_path='' as $$
  insert into public.macac_access_notices(credential_id,kind,recipient)
  values (p_id,'review','adanna@wayne.edu'), (p_id,'request_copy','anthony@detroitdecalandapparel.com');
$$;

create or replace function public.request_macac_access(
  input_org uuid, input_name text, input_email text, input_pin text, input_fingerprint text,
  input_recipients text[], input_position text, input_permissions text[]
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
  new_id uuid;
begin
  if not exists (select 1 from public.organizations where id=input_org and id='9434cfa4-934a-40da-ac52-88be9f4cc33f' and slug='macac' and is_active and access_requests_enabled)
    then raise exception 'Access requests are unavailable.'; end if;
  if input_position is null or length(btrim(input_position)) not between 1 and 100 or input_position ~ '[[:cntrl:]]'
    or input_permissions is null or cardinality(input_permissions) not between 1 and 7
    or array_ndims(input_permissions) <> 1
    or cardinality(input_permissions) <> (select count(distinct v) from unnest(input_permissions) as v)
    or not (input_permissions <@ array['Full Admin','Financials','Orders','Products & Artwork','Marketing','Reports','Users & Access']::text[])
    or ('Full Admin'=any(input_permissions) and cardinality(input_permissions)<>1)
    then raise exception 'Enter your position and select the access you need.'; end if;
  new_id := public.request_department_access(input_org,input_name,input_email,input_pin,input_fingerprint,'{}'::text[]);
  if new_id is null then return null; end if;
  update public.portal_pin_credentials set requested_position=btrim(input_position),requested_permissions=input_permissions
    where id=new_id and organization_id=input_org and access_status='pending' and not active;
  if not found then raise exception 'Unable to save access request.'; end if;
  -- The generic intake also adds PIN admins. Suppress those jobs within this
  -- transaction, before any mail worker can see the new credential.
  delete from public.portal_access_email_queue where credential_id=new_id and kind='requested' and sent_at is null;
  perform public.queue_macac_review(new_id);
  perform public.log_macac_access(new_id,btrim(input_name),'Submitted by '||lower(btrim(input_email))||
    ' · Position '||btrim(input_position)||' · Requested '||array_to_string(input_permissions,', ')||
    ' · Queued for adanna@wayne.edu with a copy to anthony@detroitdecalandapparel.com');
  return new_id;
end $$;

-- Applies even when an older portal tab tries to invoke the generic reviewer.
create function public.guard_macac_review()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if current_setting('app.macac_review',true) is distinct from old.id::text
    then raise exception 'Use the designated MACAC review link.'; end if;
  return new;
end $$;
create trigger require_macac_review before update of access_status on public.portal_pin_credentials
 for each row when (old.organization_id='9434cfa4-934a-40da-ac52-88be9f4cc33f'::uuid and old.access_status='pending' and new.access_status<>'pending')
 execute function public.guard_macac_review();

-- Only the digest of the emailed link is persisted. Opening a link never
-- approves, changes the role or invalidates a pending request.
create function public.decide_macac_access(p_digest text,p_action text,p_role text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  c public.portal_pin_credentials%rowtype;
begin
  if p_action is null or p_action not in ('preview','approve','deny') or p_role is null or p_role not in ('viewer','manager','admin')
    then raise exception 'Invalid review options.'; end if;
  if p_action<>'preview' then perform pg_advisory_xact_lock(hashtext('portal_pin_global_unique')); end if;
  select r.* into c from public.macac_access_notices n join public.portal_pin_credentials r on n.credential_id=r.id
    join public.organizations o on r.organization_id=o.id
    where o.id='9434cfa4-934a-40da-ac52-88be9f4cc33f' and o.slug='macac' and o.is_active
      and n.kind='review' and n.recipient='adanna@wayne.edu' and n.token_hash=p_digest
      and n.cancelled_at is null and n.expires_at>now()
      and r.access_status='pending' and not r.active and r.requested_position is not null
      and r.requested_permissions is not null;
  if not found then return null; end if;
  if p_action='preview' then
    return jsonb_build_object('name',c.display_name,'email',c.email,'position',c.requested_position,
      'permissions',c.requested_permissions,'createdAt',c.created_at,'selfRequest',lower(c.email)='adanna@wayne.edu');
  end if;
  update public.macac_access_notices set token_hash=null,cancelled_at=now()
    where credential_id=c.id and kind='review' and token_hash=p_digest and cancelled_at is null and expires_at>now();
  if not found then return null; end if;
  perform set_config('app.macac_review',c.id::text,true);
  if not public.review_macac_access(c.id,c.organization_id,p_action,p_role)
    then raise exception 'Request is no longer pending.'; end if;
  perform set_config('app.macac_review','',true);
  if p_action='approve' then
    -- Replace the generic approval message with the MACAC sign-in link.
    delete from public.portal_access_email_queue where credential_id=c.id and kind='approved' and sent_at is null;
    insert into public.macac_access_notices(credential_id,kind,recipient,granted_role) values(c.id,'approved',c.email,p_role);
  end if;
  insert into public.macac_access_notices(credential_id,kind,recipient,granted_role) values(c.id,'decision_copy','anthony@detroitdecalandapparel.com',case when p_action='approve' then p_role end);
  perform public.log_macac_access(c.id,'Adanna Smith · email review',
    case when p_action='approve' then 'Approved · Granted '||p_role else 'Denied · No access granted' end||
    ' · '||c.email||' · Reviewed via adanna@wayne.edu · Decision copy queued for anthony@detroitdecalandapparel.com');
  return jsonb_build_object('ok',true,'id',c.id);
end $$;

create function public.resend_macac_review(p_id uuid,p_admin uuid)
returns text language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.platform_admins where user_id=p_admin and is_active)
    then raise exception 'Administrator required.'; end if;
  perform pg_advisory_xact_lock(hashtext('portal_pin_global_unique'));
  if not exists(select 1 from public.portal_pin_credentials c join public.organizations o on o.id=c.organization_id
    where c.id=p_id and c.access_status='pending' and not c.active and o.slug='macac' and o.id='9434cfa4-934a-40da-ac52-88be9f4cc33f'
    and o.is_active and c.requested_position is not null and c.requested_permissions is not null)
    then return 'unavailable'; end if;
  if exists(select 1 from public.macac_access_notices where credential_id=p_id and kind='review'
    and (created_at>now()-interval '5 minutes' or (lease is not null and retry_at>now()))) then return 'wait'; end if;
  update public.macac_access_notices set cancelled_at=now(),token_hash=null
    where credential_id=p_id and cancelled_at is null and kind in ('review','request_copy');
  perform public.queue_macac_review(p_id);
  perform public.log_macac_access(p_id,'Fundraiser Command','New review link queued for adanna@wayne.edu · Previous link revoked · Owner copy queued · Admin '||p_admin);
  return 'queued';
end $$;

-- Concurrent requests and the five-minute retry worker lease separate jobs.
create function public.claim_macac_notices(p_id uuid default null)
returns table(job_id uuid,lease_id uuid,kind text,recipient text,display_name text,email text,
 position_title text,permissions text[],role_granted text,link_secret text,request_id uuid)
language plpgsql security invoker set search_path='' as $$
declare job record;
begin
  for job in
    select n.id,n.kind,n.recipient,n.credential_id,n.granted_role,c.display_name,c.email,c.requested_permissions,c.requested_position
      from public.macac_access_notices n join public.portal_pin_credentials c on c.id=n.credential_id
      join public.organizations o on o.id=c.organization_id
      where o.id='9434cfa4-934a-40da-ac52-88be9f4cc33f' and o.slug='macac' and o.is_active
        and (p_id is null or n.credential_id=p_id)
        and (n.kind<>'review' or (c.access_status='pending' and not c.active))
        and (n.kind<>'approved' or (c.access_status='approved' and c.active and c.email=n.recipient))
        and n.sent_at is null and n.cancelled_at is null and n.retry_at<=now() and n.attempts<10
      order by n.created_at,n.id limit 6 for update of n skip locked
  loop
    job_id:=job.id; lease_id:=gen_random_uuid(); kind:=job.kind; recipient:=job.recipient;
    display_name:=job.display_name; email:=job.email; permissions:=job.requested_permissions; position_title:=job.requested_position;
    role_granted:=job.granted_role; request_id:=job.credential_id;
    link_secret:=case when job.kind='review' then encode(extensions.gen_random_bytes(32),'hex') end;
    update public.macac_access_notices n set lease=lease_id,attempts=n.attempts+1,retry_at=now()+interval '5 minutes',
      token_hash=encode(sha256(convert_to(link_secret,'UTF8')),'hex'),
      expires_at=case when job.kind='review' then now()+interval '7 days' end
      where n.id=job.id;
    return next;
  end loop;
end $$;

create function public.finish_macac_notice(p_job uuid,p_lease uuid,p_sent boolean,p_subject text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  j public.macac_access_notices%rowtype;
  purpose text;
begin
  update public.macac_access_notices set sent_at=case when p_sent then now() end,lease=null,
    token_hash=case when cancelled_at is null and p_sent then token_hash end
    where id=p_job and lease=p_lease and sent_at is null returning * into j;
  if not found then return false; end if;
  purpose:=case j.kind when 'review' then 'Review request' when 'request_copy' then 'Request copy'
    when 'approved' then 'Applicant approval' else 'Decision copy' end;
  perform public.log_macac_access(j.credential_id,'Fundraiser Command',
    purpose||' · '||j.recipient||' · '||case when p_sent then 'Accepted by mail server'
      when j.cancelled_at is not null then 'Superseded' when j.attempts>=10 then 'Delivery failed · Needs attention'
      else 'Delivery failed · Retry scheduled' end||' · Attempt '||j.attempts);
  if p_sent or j.attempts>=10 then
    insert into public.email_delivery_archive(source,id,category,recipient,subject,status,attempts,last_error,created_at,sent_at)
    values('access',j.id,'MACAC · '||purpose,j.recipient,left(p_subject,160),case when p_sent then 'sent' else 'failed' end,
      j.attempts,case when not p_sent then 'Email server did not accept the notice.' end,j.created_at,j.sent_at)
    on conflict (source,id) do nothing;
  end if;
  return true;
end $$;
revoke all on function public.log_macac_access(uuid,text,text) from public,anon,authenticated;
grant execute on function public.log_macac_access(uuid,text,text) to service_role;
revoke all on function public.queue_macac_review(uuid) from public,anon,authenticated;
grant execute on function public.queue_macac_review(uuid) to service_role;
revoke all on function public.guard_macac_review() from public,anon,authenticated;
grant execute on function public.guard_macac_review() to service_role;
revoke all on function public.decide_macac_access(text,text,text) from public,anon,authenticated;
grant execute on function public.decide_macac_access(text,text,text) to service_role;
revoke all on function public.resend_macac_review(uuid,uuid) from public,anon,authenticated;
grant execute on function public.resend_macac_review(uuid,uuid) to service_role;
revoke all on function public.claim_macac_notices(uuid) from public,anon,authenticated;
grant execute on function public.claim_macac_notices(uuid) to service_role;
revoke all on function public.finish_macac_notice(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.finish_macac_notice(uuid,uuid,boolean,text) to service_role;
revoke all on function public.request_macac_access(uuid,text,text,text,text,text[],text,text[]) from public,anon,authenticated;
grant execute on function public.request_macac_access(uuid,text,text,text,text,text[],text,text[]) to service_role;
