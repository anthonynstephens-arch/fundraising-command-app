create table public.organization_onboarding (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 revision integer not null check (revision>0),
 plan jsonb not null check (jsonb_typeof(plan)='object' and jsonb_typeof(plan->'steps')='array'),
 updated_at timestamptz not null default now()
);
create table public.onboarding_history (
 organization_id uuid references public.organization_onboarding(organization_id) on delete cascade,
 revision integer not null, actor_id text not null, entry jsonb not null, signed_document jsonb,
 created_at timestamptz not null default now(), primary key(organization_id,revision)
);
alter table public.organization_onboarding enable row level security;
alter table public.onboarding_history enable row level security;
revoke all on table public.organization_onboarding,public.onboarding_history from public,anon,authenticated;
grant select,insert,update on public.organization_onboarding to service_role;
grant select,insert on public.onboarding_history to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('onboarding-private','onboarding-private',false,4194303,array['application/pdf','image/png','image/jpeg','image/webp','image/svg+xml']);

-- Only MACAC is enrolled. No grants, notifications or campaign changes.
insert into public.organization_onboarding(organization_id,revision,plan)
 select o.id,1,jsonb_set($seed${"title":"MACAC | The Collection","welcome":"Welcome, MACAC. Let’s prepare your collection for members across Michigan.","launchDate":"","enabled":true,"steps":[{"kind":"profile","id":"profile","title":"Confirm your organization","instructions":"Tell Detroit Decal & Apparel who should receive updates about the store. Include your organization’s preferred contact details.","assignee":"Adanna Smith","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"team","id":"team","title":"Choose your launch team","instructions":"Confirm who needs access and which responsibilities each person should have. Include Carla Hotts for conference apparel, Kristin Ansel for finances and Lauren Penner for leadership review.","assignee":"Adanna Smith","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"domain","id":"domain","title":"Choose your vanity URL","instructions":"Choose a short, memorable .store address for your community. We’ll check the preferred name first, then your backup if needed.","assignee":"Adanna Smith","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"artwork","id":"artwork","title":"Share your approved logos","instructions":"Attach approved color variations and any brand guidelines. Tell us which designs are permitted on light and dark products. Files stay private until separately added to the store artwork library.","assignee":"Adanna Smith & Lauren Penner","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"designer","id":"designer","title":"Offer a customer designer?","instructions":"Decide whether shoppers can personalize items using only the logos your organization has approved. Your team keeps its own admin design tools either way.","assignee":"Advancement Committee","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"merchandise","id":"merchandise","title":"Review products and pricing","instructions":"Confirm the garments, colors, sizes, logo placements and retail prices. Include any changes you want us to make before launch.","assignee":"Advancement Committee","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"funding","id":"funding","title":"Confirm fundraising terms","instructions":"Confirm the contribution percentage or fixed amount per item. Note any products that need different terms. The store team will verify the configured rates.","assignee":"Advancement Committee","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"finance","id":"finance","title":"Set up payouts and reports","instructions":"Choose your reporting schedule and payment contact. Complete banking details separately in Payment Preferences. Keep account information out of the checklist.","assignee":"Kristin Ansel","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"conference","id":"conference","title":"Plan annual conference apparel","instructions":"Share the conference date, apparel ideas, additional event logo, preferred quantities and ordering deadline. You can continue this after the main store opens.","assignee":"Carla Hotts","assigneeId":"","due":"","link":"","required":false,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"agreement","id":"agreement","title":"Review and sign the agreement","instructions":"An authorized representative can review the agreement supplied by Detroit Decal & Apparel and sign this exact version.","assignee":"Adanna Smith","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"preview","id":"preview","title":"Approve the storefront","instructions":"Review the storefront, product lineup and retail prices. Ask for changes or approve the proposed launch.","assignee":"Lauren Penner & leadership","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]},{"kind":"launch","id":"launch","title":"Choose a launch date","instructions":"Propose an opening date and share your announcement plan. Detroit Decal & Apparel will confirm the date and open the store after review.","assignee":"Adanna Smith","assigneeId":"","due":"","link":"","required":true,"state":"open","answers":{},"files":[],"comments":[]}],"events":[],"domainStatus":"requested","domainChoice":"","designer":"disabled","launchedAt":"","campaignId":""}$seed$::jsonb,'{campaignId}',to_jsonb(c.id::text))
 from public.organizations o join public.campaigns c on c.organization_id=o.id
 where o.slug='macac' and c.slug='macac' and o.is_active;

-- The server validates account, visibility, assignment and transition.
-- Compare revisions in the same transaction as launch and audit.
create function public.save_store_onboarding(p_org uuid,p_expected integer,p_plan jsonb,p_actor text,p_publish boolean)
returns integer language plpgsql security invoker set search_path='' as $body$
declare
 v_revision integer; v_event jsonb; v_signed jsonb; v_campaign uuid; v_state text;
begin
 if p_expected<0 or p_expected is null or nullif(p_actor,'') is null or jsonb_array_length(p_plan->'steps') not between 1 and 40 then raise exception 'Invalid plan';end if;
 if p_expected=0 then
   insert into public.organization_onboarding(organization_id,revision,plan) values(p_org,1,p_plan)
   on conflict do nothing returning revision into v_revision;
 else
   update public.organization_onboarding set plan=p_plan,revision=revision+1,updated_at=now()
   where organization_id=p_org and revision=p_expected returning revision into v_revision;
 end if;
 if v_revision is null then return 0;end if;
 if p_publish then
  if not exists(select 1 from public.platform_admins where user_id::text=substring(p_actor from 6) and is_active and p_actor like 'user:%')
   or (p_plan->>'enabled') is distinct from 'true'
   or exists(select 1 from jsonb_array_elements(p_plan->'steps') s where s->>'required'='true' and s->>'state' is distinct from 'approved')
   then raise exception 'Launch incomplete';end if;
  v_campaign:=(p_plan->>'campaignId')::uuid;
  select c.status::text into v_state from public.campaigns c join public.organizations o on c.organization_id=o.id
    where c.id=v_campaign and o.id=p_org and o.is_active and (o.require_details is not true or o.details_status='approved')
    and (c.starts_at is null or c.starts_at<=now()) and (c.ends_at is null or c.ends_at>now())
    and exists(select from public.campaign_products p where p.campaign_id=c.id and p.is_active and p.retail_price>0 and p.shopify_variant_id is not null)
    for update of c;
  if v_state is null or v_state not in ('draft','active') then raise exception 'Campaign is not launchable';end if;
  if v_state='draft' then update public.campaigns set status='active',updated_at=now() where id=v_campaign and organization_id=p_org and status='draft';end if;
 end if;
 v_event:=p_plan->'events'->0;
 select jsonb_build_object('task',s->>'title','attestation',s->'signature','file',f)
   into v_signed from jsonb_array_elements(p_plan->'steps') s cross join lateral jsonb_array_elements(s->'files') f
   where s->>'id'=v_event->>'stepId' and s->'signature'->>'fileId'=f->>'id' and s->'signature'->>'at'=v_event->>'at' limit 1;
 insert into public.onboarding_history(organization_id,revision,actor_id,entry,signed_document)
 values(p_org,v_revision,p_actor,v_event,v_signed);
 return v_revision;
end $body$;
revoke all on function public.save_store_onboarding(uuid,integer,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.save_store_onboarding(uuid,integer,jsonb,text,boolean) to service_role;
