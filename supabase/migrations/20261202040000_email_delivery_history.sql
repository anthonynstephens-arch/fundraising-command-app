create table public.email_delivery_archive (
  source text not null,
  id uuid not null default gen_random_uuid(),
  category text not null,
  recipient text not null,
  subject text not null,
  status text not null check (status in ('sent', 'failed')),
  attempts integer not null default 1,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (source, id)
);
alter table public.email_delivery_archive enable row level security;
revoke all on public.email_delivery_archive from public, anon, authenticated;
grant select, insert on public.email_delivery_archive to service_role;
create index email_delivery_archive_time on public.email_delivery_archive
  ((coalesce(sent_at, created_at)) desc, source, id);

create view public.email_delivery_queue_history with (security_invoker = true) as
select 'notification'::text as source, q.id, e.category, q.recipient, e.title as subject,
       q.status, q.attempts, q.last_error, q.created_at, q.sent_at
from public.portal_notification_emails q join public.portal_notification_events e on e.id = q.event_id
union all
select 'access', id, case when kind = 'approved' then 'access_approved' else 'access_request' end,
       recipient, subject, case when sent_at is not null then 'sent' when lease_until > now() then 'sending'
         when attempts >= 10 then 'failed' else 'queued' end,
       attempts, last_error, created_at, sent_at
from public.portal_access_email_queue
union all
select 'collection', q.id, 'collection_access', q.recipient, 'Collection access: ' || c.name,
       case when q.sent_at is not null then 'sent' when q.cancelled_at is not null then 'skipped'
         when q.attempts >= 5 then 'failed' when q.lease_until > now() then 'sending' else 'queued' end,
       q.attempts, q.last_error, q.created_at, q.sent_at
from public.collection_assignment_emails q join public.campaigns c on c.id = q.campaign_id
union all
select 'account', id, action, recipient, '',
       case when sent_at is not null then 'sent' when lease_until > now() then 'sending'
         when attempts >= 5 then 'failed' else 'queued' end,
       attempts, last_error, created_at, sent_at
from public.auth_email_queue;
revoke all on public.email_delivery_queue_history from public, anon, authenticated;
grant select on public.email_delivery_queue_history to service_role;

create function public.archive_sent_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  category text;
  subject text;
  source_name text := tg_argv[0];
begin
  if new.sent_at is null then return new; end if;
  case source_name
    when 'notification' then
      select e.category, e.title into category, subject from public.portal_notification_events e where e.id = new.event_id;
    when 'access' then
      category := case when new.kind = 'approved' then 'access_approved' else 'access_request' end;
      subject := new.subject;
    when 'collection' then
      category := 'collection_access';
      select 'Collection access: ' || c.name into subject from public.campaigns c where c.id = new.campaign_id;
    when 'account' then
      category := new.action;
      subject := '';
  end case;
  insert into public.email_delivery_archive (source,id,category,recipient,subject,status,attempts,created_at,sent_at)
  values (source_name,new.id,category,new.recipient,subject,'sent',new.attempts,new.created_at,new.sent_at)
  on conflict (source,id) do nothing;
  return new;
end $$;
revoke all on function public.archive_sent_email() from public, anon, authenticated;

create trigger archive_notification_email after update of sent_at on public.portal_notification_emails
  for each row execute function public.archive_sent_email('notification');
create trigger archive_access_email after update of sent_at on public.portal_access_email_queue
  for each row execute function public.archive_sent_email('access');
create trigger archive_collection_email after update of sent_at on public.collection_assignment_emails
  for each row execute function public.archive_sent_email('collection');
create trigger archive_account_email after update of sent_at on public.auth_email_queue
  for each row execute function public.archive_sent_email('account');

insert into public.email_delivery_archive (source,id,category,recipient,subject,status,attempts,created_at,sent_at)
select source,id,category,recipient,subject,'sent',attempts,created_at,sent_at
from public.email_delivery_queue_history where sent_at is not null
on conflict (source,id) do nothing;

create view public.email_delivery_history with (security_invoker = true) as
select source,id,category,recipient,subject,status,attempts,last_error,created_at,sent_at,
       coalesce(sent_at,created_at) as event_at
from public.email_delivery_archive
union all
select source,id,category,recipient,subject,status,attempts,last_error,created_at,sent_at,
       created_at as event_at
from public.email_delivery_queue_history where sent_at is null;
revoke all on public.email_delivery_history from public, anon, authenticated;
grant select on public.email_delivery_history to service_role;
