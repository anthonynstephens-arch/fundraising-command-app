create or replace function public.manakoa_ack_orders(items jsonb, actor_key text)
returns integer language plpgsql security invoker set search_path = public as $$
declare n integer;
begin
 update public.manakoa_staff_orders s set payment_mode='submitted',payment_changed=now(),payment_actor=actor_key
 from jsonb_to_recordset(items) as i(id uuid,changed timestamptz,mode text)
 where s.id=i.id and s.payment_changed is not distinct from i.changed and s.payment_mode=i.mode and s.payment_mode in ('auto','unpaid') and s.status='submitted';
 get diagnostics n=row_count;
 if n=0 or n<>jsonb_array_length(items) then raise exception 'Order changed'; end if;
 return n;
end $$;
revoke all on function public.manakoa_ack_orders(jsonb,text) from public,anon,authenticated;
grant execute on function public.manakoa_ack_orders(jsonb,text) to service_role;