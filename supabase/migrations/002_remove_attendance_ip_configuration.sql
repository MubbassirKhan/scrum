-- Remove attendance network-location configuration.
alter table if exists public.app_settings
drop column if exists authorized_cidrs;
