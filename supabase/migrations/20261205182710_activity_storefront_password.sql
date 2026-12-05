alter table public.portal_activity_log drop constraint portal_activity_log_auth_type_check,
 add constraint portal_activity_log_auth_type_check check(auth_type in ('account','pin','storefront_badge','storefront_password'));
