alter table public.portal_pin_credentials drop constraint portal_pin_credentials_access_status_check;
alter table public.portal_pin_credentials add constraint portal_pin_credentials_access_status_check check(access_status in ('pending','approved','denied'));
alter table public.portal_pin_credentials add column if not exists reviewed_at timestamptz;

create or replace function public.guard_portal_access_activation() returns trigger language plpgsql set search_path=public,extensions as $$
begin
 if new.access_status<>'approved' and new.active then raise exception 'Only approved access can be active.'; end if;
 if tg_op='UPDATE' and old.access_status='pending' and new.access_status='approved' and not new.active then raise exception 'Approval must activate the PIN.'; end if;
 return new;
end $$;

-- The service validates the reviewer and tenant. Row locking makes approve/deny a single decision.
create or replace function public.review_portal_access(input_id uuid,input_org uuid,input_decision text,input_role text default 'viewer')
returns boolean language plpgsql security invoker set search_path=public,extensions as $$
declare c public.portal_pin_credentials%rowtype; org_name text; org_slug text;
begin
 if input_decision is null or input_role is null or input_decision not in ('approve','deny') or input_role not in ('owner','admin','manager','viewer') then raise exception 'Invalid decision or role.'; end if;
 perform pg_advisory_xact_lock(hashtext('portal_pin_global_unique'));
 select * into c from portal_pin_credentials where id=input_id and organization_id=input_org for update;
 if c.id is null then raise exception 'Request not found.'; end if;
 if c.access_status<>'pending' then return false; end if;
 select name,slug into org_name,org_slug from organizations where id=c.organization_id and is_active;
 if org_slug is null then raise exception 'Department inactive.'; end if;
 if input_decision='deny' then
  update portal_pin_credentials set active=false,access_status='denied',reviewed_at=now(),updated_at=now() where id=c.id;
  delete from portal_pin_sessions where credential_id=c.id;
 else
  update portal_pin_credentials set active=true,access_status='approved',role=input_role,reviewed_at=now(),updated_at=now() where id=c.id;
  insert into portal_access_email_queue(credential_id,kind,recipient,subject,body)
  values(c.id,'approved',c.email,'Your '||org_name||' portal access is approved',
   'Hi '||c.display_name||E',\n\nYour department portal access has been approved. Sign in with the PIN you chose when requesting access.\n\nhttps://fundraisercommand.com/departments/'||org_slug||E'/login\n\nFundraiser Command') on conflict do nothing;
 end if;
 return true;
end $$;
revoke all on function public.review_portal_access(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_portal_access(uuid,uuid,text,text) to service_role;
