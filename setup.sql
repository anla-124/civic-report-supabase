-- Run once: Supabase > SQL Editor > New query > paste > Run
create table if not exists public.reports (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  photo       text not null,
  issue_type  text not null,
  severity    text not null,
  description text not null
);
-- Only the secret key (kept on your computer) can read or write
alter table public.reports enable row level security;
grant select, insert on public.reports to service_role;
