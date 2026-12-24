alter table public.manakoa_staff_orders
 add column payment_mode text not null default 'auto' check(payment_mode in ('auto','paid','unpaid','submitted')),
 add column payment_actor text,
 add column payment_changed timestamptz;