begin;
do $$
declare org uuid; approved_id uuid; denied_id uuid; denied_activation_blocked boolean:=false; changed boolean;
begin
 select id into org from public.organizations where is_active and access_requests_enabled limit 1;
 if org is null then raise exception 'An active request-enabled department is needed for this rollback-only test.'; end if;
 approved_id:=public.request_department_access(org,'Access review test',gen_random_uuid()::text||'@example.invalid',lpad(floor(random()*100000000)::text,8,'0'),gen_random_uuid()::text,array[]::text[]);
 if approved_id is null then raise exception 'Request was not created.'; end if;
 if not exists(select 1 from public.portal_pin_credentials where id=approved_id and access_status='pending' and not active) then raise exception 'New request must be pending and inactive.'; end if;
 changed:=public.review_portal_access(approved_id,org,'approve','manager');
 if not changed or not exists(select 1 from public.portal_pin_credentials where id=approved_id and active and role='manager' and access_status='approved' and reviewed_at is not null) then raise exception 'Approval did not grant the chosen role.'; end if;
 if not exists(select 1 from public.portal_access_email_queue where credential_id=approved_id and kind='approved') then raise exception 'Approval email was not queued.'; end if;
 if public.review_portal_access(approved_id,org,'deny','viewer') then raise exception 'A second decision must not overwrite approval.'; end if;
 denied_id:=public.request_department_access(org,'Denied access test',gen_random_uuid()::text||'@example.invalid',lpad(floor(random()*100000000)::text,8,'0'),gen_random_uuid()::text,array[]::text[]);
 changed:=public.review_portal_access(denied_id,org,'deny','viewer');
 if not changed or not exists(select 1 from public.portal_pin_credentials where id=denied_id and not active and access_status='denied' and reviewed_at is not null) then raise exception 'Denial did not preserve inactive access and history.'; end if;
 if exists(select 1 from public.portal_access_email_queue where credential_id=denied_id and kind='approved') then raise exception 'Denied access must not send an approval notice.'; end if;
 begin
  update public.portal_pin_credentials set active=true where id=denied_id;
 exception when others then denied_activation_blocked:=true;
 end;
 if not denied_activation_blocked then raise exception 'Denied PIN was activated.'; end if;
 if public.review_portal_access(denied_id,org,'approve','admin') then raise exception 'A second decision must not overwrite denial.'; end if;
 if has_function_privilege('anon','public.review_portal_access(uuid,uuid,text,text)','execute') or has_function_privilege('authenticated','public.review_portal_access(uuid,uuid,text,text)','execute') then raise exception 'Review function must be service-only.'; end if;
end $$;
rollback;
select 'PASS: request submission, pending inactive PIN, approval with role/email, denial history, activation guard, single decision and restricted execution. All fixtures rolled back.' as validation;
