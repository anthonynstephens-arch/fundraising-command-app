alter table public.portal_activity_log
  drop constraint portal_activity_log_auth_type_check,
  drop constraint portal_activity_log_kind_check,
  add constraint portal_activity_log_auth_type_check
    check (auth_type in ('account', 'pin', 'storefront_badge')),
  add constraint portal_activity_log_kind_check
    check (kind in ('page_view', 'download', 'request', 'storefront_sign_in'));
