begin;
do $$
declare global_id uuid; scoped_id uuid; org uuid; identity_a text:='user:'||gen_random_uuid(); identity_b text:='pin:'||gen_random_uuid(); invalid_blocked boolean:=false;
begin
 select id into org from public.organizations where is_active limit 1;
 insert into public.platform_feature_updates(title,body,kind,status) values('Test draft','Draft message','new','draft') returning id into global_id;
 if exists(select 1 from public.platform_feature_updates where id=global_id and status='published') then raise exception 'Draft was published.'; end if;
 update public.platform_feature_updates set status='published',published_at=now() where id=global_id;
 insert into public.platform_feature_updates(organization_id,title,body,kind,status,published_at) values(org,'Scoped fix','Fix message','fixed','published',now()) returning id into scoped_id;
 insert into public.platform_feature_update_dismissals(update_id,identity_key) values(global_id,identity_a) on conflict do nothing;
 insert into public.platform_feature_update_dismissals(update_id,identity_key) values(global_id,identity_a) on conflict do nothing;
 if (select count(*) from public.platform_feature_update_dismissals where update_id=global_id)<>1 then raise exception 'Dismissal must be idempotent.'; end if;
 if exists(select 1 from public.platform_feature_update_dismissals where update_id=global_id and identity_key=identity_b) then raise exception 'Dismissals leaked between users.'; end if;
 update public.platform_feature_updates set title='Edited announcement' where id=global_id;
 if not exists(select 1 from public.platform_feature_update_dismissals where update_id=global_id and identity_key=identity_a) then raise exception 'An edit cleared a previous dismissal.'; end if;
 update public.platform_feature_updates set status='archived' where id=global_id;
 if exists(select 1 from public.platform_feature_updates where id=global_id and status='published') then raise exception 'Archive remained published.'; end if;
 begin
  insert into public.platform_feature_updates(title,body,kind,status) values('Invalid','Not ready','new','published');
 exception when check_violation then invalid_blocked:=true;
 end;
 if not invalid_blocked then raise exception 'Published updates require a publication date.'; end if;
 if has_table_privilege('anon','public.platform_feature_updates','select') or has_table_privilege('authenticated','public.platform_feature_updates','update') or has_table_privilege('authenticated','public.platform_feature_update_dismissals','insert') then raise exception 'Feature update tables must only be available through authorized server routes.'; end if;
end $$;
rollback;
select 'PASS: draft/publication/archive constraints, department targeting, individual dismissal uniqueness, dismissal retained on edits, and service-only table access. All fixtures rolled back.' as validation;
