-- Per-user choice for the name shown in the home-screen greeting.
-- Defaults to the editable profile name; nickname is optional.
alter table public.profiles
  add column if not exists welcome_name_mode text not null default 'name'
  check (welcome_name_mode in ('name', 'nickname'));
