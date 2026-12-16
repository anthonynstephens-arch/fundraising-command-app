alter table public.portal_pin_credentials
  add column requested_position text,
  add column requested_permissions text[];

create function public.request_macac_access(
  input_org uuid, input_name text, input_email text, input_pin text, input_fingerprint text,
  input_recipients text[], input_position text, input_permissions text[]
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
  new_id uuid;
  job_body text;
begin
  if not exists (select 1 from public.organizations where id=input_org and slug='macac' and is_active and access_requests_enabled)
    then raise exception 'Access requests are unavailable.'; end if;
  if input_position is null or length(btrim(input_position)) not between 1 and 100 or input_position ~ '[[:cntrl:]]'
    or input_permissions is null or cardinality(input_permissions) not between 1 and 7
    or array_ndims(input_permissions) <> 1
    or cardinality(input_permissions) <> (select count(distinct v) from unnest(input_permissions) as v)
    or not (input_permissions <@ array['Full Admin','Financials','Orders','Products & Artwork','Marketing','Reports','Users & Access']::text[])
    or ('Full Admin'=any(input_permissions) and cardinality(input_permissions)<>1)
    then raise exception 'Enter your position and select the access you need.'; end if;
  new_id := public.request_department_access(input_org,input_name,input_email,input_pin,input_fingerprint,input_recipients);
  if new_id is null then return null; end if;
  update public.portal_pin_credentials set requested_position=btrim(input_position),requested_permissions=input_permissions
    where id=new_id and organization_id=input_org and access_status='pending' and not active;
  if not found then raise exception 'Unable to save access request.'; end if;
  job_body := btrim(input_name)||' ('||lower(btrim(input_email))||E') requested access to MACAC | The Collection.\n\nRole / Position: '||
    btrim(input_position)||E'\nPermissions requested: '||array_to_string(input_permissions,', ')||
    E'\n\nReview the request and choose the role to grant. The PIN remains inactive until approval.\nhttps://www.fundraisercommand.com/portal/members?org='||input_org||'&tab=requests';
  update public.portal_access_email_queue set body=job_body where credential_id=new_id and kind='requested' and sent_at is null;
  return new_id;
end $$;
revoke all on function public.request_macac_access(uuid,text,text,text,text,text[],text,text[]) from public,anon,authenticated;
grant execute on function public.request_macac_access(uuid,text,text,text,text,text[],text,text[]) to service_role;

create function public.review_macac_access(input_id uuid, input_org uuid, input_decision text, input_role text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  collection_id uuid;
begin
  if not exists (
    select 1 from public.portal_pin_credentials c join public.organizations o on o.id=c.organization_id
    where c.id=input_id and c.organization_id=input_org and o.slug='macac' and o.is_active
      and c.requested_position is not null and c.requested_permissions is not null
  ) then raise exception 'MACAC request unavailable.'; end if;
  if not public.review_portal_access(input_id,input_org,input_decision,input_role) then return false; end if;
  if input_decision='approve' then
    select id into strict collection_id from public.campaigns where organization_id=input_org and slug='macac';
    insert into public.portal_pin_campaign_access(credential_id,campaign_id) values(input_id,collection_id) on conflict do nothing;
  end if;
  return true;
end $$;
revoke all on function public.review_macac_access(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_macac_access(uuid,uuid,text,text) to service_role;
