-- MACAC | The Collection. One immutable packet and three independent signers.
-- No public table access. Only the server uses these invoker functions.
create table public.macac_agreement_packet (
  version text primary key check (version='MACAC-2026-12-17'),
  org uuid not null references public.organizations(id) check (org='9434cfa4-934a-40da-ac52-88be9f4cc33f'),
  terms_digest text not null check (length(terms_digest)=64),
  pdf_base64 text, pdf_digest text, completed_at timestamptz,
  check ((completed_at is null)=(pdf_base64 is null) and (pdf_digest is null)=(pdf_base64 is null))
);
create table public.macac_agreement_seats (
  seat text primary key check (seat in ('president','representative','owner')),
  email text unique,
  code_hash text, code_at timestamptz, failed int not null default 0,
  window_start timestamptz, issued int not null default 0,
  session_hash text unique, verified_at timestamptz,
  attestation jsonb,
  lease uuid, retry_at timestamptz not null default now(), sent_at timestamptz,
  attempts int not null default 0,
  check (case seat when 'president' then email is not distinct from 'adanna@wayne.edu'
                  when 'owner' then email is not distinct from 'anthony@detroitdecalandapparel.com'
                  else true end),
  check (attestation is null or
    (email is not null and attestation->>'seat'=seat and attestation->>'email'=email))
);
alter table public.macac_agreement_packet enable row level security;
alter table public.macac_agreement_seats enable row level security;
revoke all on public.macac_agreement_packet,public.macac_agreement_seats from public,anon,authenticated,service_role;
grant select,update on public.macac_agreement_packet,public.macac_agreement_seats to service_role;

insert into public.macac_agreement_packet(version,org,terms_digest)
values ('MACAC-2026-12-17','9434cfa4-934a-40da-ac52-88be9f4cc33f','ac1987cfe0d5b4d4cb0907e4ba384024094963313bf6fe54908c1ffb0e0e6932');
insert into public.macac_agreement_seats(seat,email) values
 ('president','adanna@wayne.edu'),('representative',null),('owner','anthony@detroitdecalandapparel.com');

-- All writes to the current packet take the same lock, including representative changes,
-- verification, completion, and the delivery lease. No SMTP work runs inside a transaction.
create function public.macac_agreement_action(p_action text,p_input jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  packet public.macac_agreement_packet%rowtype;
  person public.macac_agreement_seats%rowtype;
  addr text:=p_input->>'email';
  token text:=p_input->>'token';
  proof text:=p_input->>'proof';
  now_at timestamptz:=clock_timestamp();
  record_json jsonb; progress_json jsonb; signed_rows jsonb;
  audit_text text;
begin
  if p_action in ('request','verify','sign','assign','logout') then
    select * into strict packet from public.macac_agreement_packet for update;
  else
    select * into strict packet from public.macac_agreement_packet;
  end if;
  if not exists(select 1 from public.organizations where id=packet.org and slug='macac' and is_active) then
    return '{"error":"inactive"}'::jsonb;
  end if;
  if p_action='request' then
    if proof is null or proof !~ '^[a-f0-9]{64}$' then return 'false'; end if;
    update public.macac_agreement_seats set code_hash=proof,code_at=now_at,failed=0,
      issued=case when window_start>now_at-interval '1 hour' then issued+1 else 1 end,
      window_start=case when window_start>now_at-interval '1 hour' then window_start else now_at end
      where email=addr and (code_at is null or code_at<=now_at-interval '60 seconds')
        and (window_start is null or window_start<=now_at-interval '1 hour' or issued<8);
    return to_jsonb(found);
  end if;
  if p_action='verify' then
    select * into person from public.macac_agreement_seats where email=addr;
    if not found or person.code_hash is null or person.failed>=5 or person.code_at<=now_at-interval '10 minutes'
      or token is null or token !~ '^[a-f0-9]{64}$' then return '{"error":"code"}'; end if;
    if person.code_hash is distinct from proof then
      update public.macac_agreement_seats set failed=failed+1 where seat=person.seat;
      return '{"error":"code"}';
    end if;
    update public.macac_agreement_seats set code_hash=null,session_hash=token,verified_at=now_at where seat=person.seat;
  end if;
  -- Only the server's separately authorized portal handler calls the portal branches.
  if p_action not in ('portal','portal_pdf') then
    select * into person from public.macac_agreement_seats
      where session_hash=token and verified_at>now_at-interval '30 minutes';
    if not found then return '{"error":"session"}'; end if;
    if p_action in ('sign','assign') and person.email is distinct from p_input->>'signerEmail' then return '{"error":"session"}'; end if;
    if p_action='logout' then
      update public.macac_agreement_seats set session_hash=null where seat=person.seat;
      return 'true';
    end if;
    if p_action='assign' then
      if person.seat not in ('president','owner') or packet.completed_at is not null then return '{"error":"locked"}'; end if;
      if addr is null or length(addr)>254 or addr<>lower(addr) or addr !~ '^[^[:space:],;<>@]+@[^[:space:],;<>@]+[.][a-z]+$'
        or exists(select 1 from public.macac_agreement_seats where seat<>'representative' and email=addr)
        then return '{"error":"email"}'; end if;
      if exists(select 1 from public.macac_agreement_seats where seat='representative' and attestation is not null) then
        return '{"error":"locked"}';
      end if;
      update public.macac_agreement_seats set email=addr,code_hash=null,session_hash=null,verified_at=null,failed=0,
        code_at=null,window_start=null,issued=0 where seat='representative' and email is distinct from addr;
      if found then audit_text:='Designated the second MACAC representative'; end if;
    elsif p_action='sign' then
      if packet.terms_digest is distinct from p_input->>'digest' then return '{"error":"version"}'; end if;
      if person.attestation is not null or packet.completed_at is not null then return '{"error":"signed"}'; end if;
      if (p_input->'consent') is distinct from 'true'::jsonb or coalesce(length(p_input->>'name'),0) not between 2 and 80
        or coalesce(length(p_input->>'title'),0) not between 1 and 80
        or lower(p_input->>'name') is distinct from lower(p_input->>'signature')
        or nullif(p_input->>'statement','') is null then return '{"error":"fields"}'; end if;
      record_json:=jsonb_build_object('seat',person.seat,'email',person.email,'name',p_input->>'name',
        'title',p_input->>'title','signature',p_input->>'signature','signedAt',now_at,'verifiedAt',person.verified_at,
        'version',packet.version,'digest',packet.terms_digest,'consent',p_input->>'statement');
      update public.macac_agreement_seats set attestation=record_json where seat=person.seat;
      audit_text:='Signed the agreement as '||person.seat;
    end if;
    if audit_text is not null then
      insert into public.portal_activity_log(actor_id,actor_name,auth_type,organization_id,kind,path,detail,context,source)
        values('agreement:'||person.seat,coalesce(record_json->>'name',person.seat),'visitor',packet.org,
        'request','/stores/macac/agreement','MACAC agreement · '||audit_text,packet.version,'server');
    end if;
  end if;
  if p_action in ('pdf','portal_pdf') then
    if packet.completed_at is null then return '{"error":"pending"}'; end if;
    return jsonb_build_object('pdf',packet.pdf_base64,'hash',packet.pdf_digest);
  end if;
  select jsonb_build_object('count',count(attestation),'complete',packet.completed_at is not null,
    'sent',count(sent_at)),coalesce(jsonb_agg(jsonb_build_object('seat',seat,'name',attestation->>'name',
    'title',attestation->>'title','signedAt',attestation->>'signedAt') order by seat)
    filter(where attestation is not null),'[]'::jsonb)
    into progress_json,signed_rows from public.macac_agreement_seats;
  if p_action='portal' then return progress_json; end if;
  return progress_json||jsonb_build_object('verified',true,'seat',person.seat,'email',person.email,
    'secondEmail',case when person.seat='representative' then '' else
      coalesce((select email from public.macac_agreement_seats where seat='representative'),'') end,
    'signed',signed_rows,'digest',packet.terms_digest);
end $$;
revoke all on function public.macac_agreement_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.macac_agreement_action(text,jsonb) to service_role;

-- Save the actual PDF once in a private row. The portal and all three messages use
-- these same bytes. Save, approval, history and release for delivery commit together.
create function public.macac_agreement_dispatch(p_action text,p_input jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  packet public.macac_agreement_packet%rowtype;
  plan_json jsonb; rev int; step_index int; event_json jsonb; n int;
  payload jsonb; doc_hash text; now_at timestamptz:=clock_timestamp(); sent boolean;
begin
  select * into strict packet from public.macac_agreement_packet for update;
  if (select count(attestation) from public.macac_agreement_seats)<>3 then return '{}'; end if;
  if packet.completed_at is null then
    if p_action='pending' then
      select jsonb_agg(attestation order by case seat when 'president' then 1 when 'representative' then 2 else 3 end)
        into payload from public.macac_agreement_seats;
      return jsonb_build_object('signers',payload,'digest',packet.terms_digest);
    end if;
    if p_action<>'archive' or packet.terms_digest is distinct from p_input->>'digest'
      or coalesce(length(p_input->>'pdf'),0) not between 500 and 2000000 or left(p_input->>'pdf',5)<>'JVBER'
      then raise exception 'Missing signed PDF'; end if;
    doc_hash:=encode(sha256(decode(p_input->>'pdf','base64')),'hex');
    if doc_hash is distinct from p_input->>'hash' then raise exception 'Invalid PDF hash'; end if;
    select plan,revision into strict plan_json,rev from public.organization_onboarding
      where organization_id=packet.org for update;
    select i-1 into strict step_index from jsonb_array_elements(plan_json->'steps') with ordinality as tasks(s,i)
      where s->>'id'='agreement' and s->>'kind'='agreement';
    plan_json:=jsonb_set(plan_json,array['steps',step_index::text],
      (plan_json->'steps'->step_index)||jsonb_build_object('state','approved','approvedAt',now_at,
         'approvedBy','All three signers','executedAgreement',packet.version));
    event_json:=jsonb_build_object('id',gen_random_uuid(),'by','Fundraiser Command','at',now_at,
      'message','All three signatures received. Signed PDF saved in Documents.','stepId','agreement');
    plan_json:=jsonb_set(plan_json,'{events}',jsonb_build_array(event_json)||coalesce(plan_json->'events','[]'::jsonb));
    n:=public.save_store_onboarding(packet.org,rev,plan_json,'macac-agreement',false);
    if n is null or n<=rev then raise exception 'Cannot save signed agreement'; end if;
    update public.macac_agreement_packet set pdf_base64=p_input->>'pdf',pdf_digest=doc_hash,completed_at=now_at;
    insert into public.portal_activity_log(actor_id,actor_name,auth_type,organization_id,kind,path,detail,context,source)
      values('agreement:archive','Fundraiser Command','visitor',packet.org,'request','/stores/macac/agreement',
      'MACAC agreement · All signatures recorded and PDF archived',packet.version||' · SHA-256 '||doc_hash,'server');
  end if;
  if p_action='archive' then return '{"complete":true}'; end if;
  if p_action='finish' then
    sent:=p_input->'sent'='true'::jsonb;
    update public.macac_agreement_seats set sent_at=case when sent then now_at end,
      lease=null,retry_at=now_at+case when attempts<3 then interval '5 minutes'
        when attempts<7 then interval '1 hour' else interval '1 day' end
      where seat=p_input->>'seat' and lease=(p_input->>'lease')::uuid and sent_at is null;
    if not found then return 'false'; end if;
    insert into public.portal_activity_log(actor_id,actor_name,auth_type,organization_id,kind,path,detail,context,source)
      values('agreement:delivery','Fundraiser Command','visitor',packet.org,'request','/stores/macac/agreement',
        'MACAC agreement · PDF '||(case when sent then 'sent to ' else 'delivery will retry for ' end)||(p_input->>'seat'),packet.version,'server');
    return 'true';
  end if;
  if p_action='pending' then
    with jobs as (
      update public.macac_agreement_seats set lease=gen_random_uuid(),retry_at=now_at+interval '10 minutes',attempts=attempts+1
      where sent_at is null and retry_at<=now_at returning seat,email,lease
    ) select jsonb_agg(to_jsonb(jobs)) into payload from jobs;
    if payload is not null then
      return jsonb_build_object('jobs',payload,'pdf',packet.pdf_base64,'hash',packet.pdf_digest);
    end if;
  end if;
  return '{}';
end $$;
revoke all on function public.macac_agreement_dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function public.macac_agreement_dispatch(text,jsonb) to service_role;

-- Retain all other launch tasks, comments, assignments and any answers already entered.
do $$
declare
  macac uuid:='9434cfa4-934a-40da-ac52-88be9f4cc33f';
  p jsonb; rev int; steps jsonb; evt jsonb;
begin
  select plan,revision into strict p,rev from public.organization_onboarding where organization_id=macac for update;
  if not exists(select 1 from jsonb_array_elements(p->'steps') s where s->>'kind'='agreement'
    and s->>'id'='agreement' and s->>'state'='open' and jsonb_array_length(s->'files')=0 and s->'signature' is null)
    then raise exception 'Review existing agreement first'; end if;
  select jsonb_agg(case
    when s->>'id'='agreement' then s||jsonb_build_object('required',true,'instructions',
    'Two authorized MACAC representatives and Anthony Stephens sign online. After all three sign, the portal saves a PDF and emails a copy to each signer.')
    when s->>'id'='funding' and s->>'state'='open' then s||jsonb_build_object('instructions',
    'MACAC administrators set retail prices above the minimum for each item. MACAC receives 75% of the markup. Detroit Decal & Apparel retains the minimum plus 25% of the markup for processing and platform fees.')
    else s end order by i) into steps from jsonb_array_elements(p->'steps') with ordinality as tasks(s,i);
  evt:=jsonb_build_object('id',gen_random_uuid(),'by','Fundraiser Command','at',now(),
    'message','Added online signing for two MACAC representatives and Detroit Decal & Apparel.','stepId','agreement');
  p:=p||jsonb_build_object('steps',steps,'events',jsonb_build_array(evt)||coalesce(p->'events','[]'::jsonb));
  if public.save_store_onboarding(macac,rev,p,'macac-agreement',false)<>rev+1 then raise exception 'Checklist conflict'; end if;
end $$;
