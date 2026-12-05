-- Keep original assets and review references when removing artwork from the library.
alter table public.organization_graphics add column deleted_at timestamptz;
