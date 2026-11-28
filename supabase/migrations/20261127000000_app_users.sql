-- Dashboard sign-in accounts. Server-only: RLS on, no policies, no anon/authenticated grants.
-- password_hash is empty until the user sets a password through their invite link; invite_hash is sha256 of that one-time token.
-- access lists the menus a member may open (admins see all): cx, dev-master, dev-all-project, customer-file.
create table if not exists public.app_users (
  email text primary key,
  name text not null,
  role text not null check (role in ('admin', 'member')),
  access jsonb not null default '[]'::jsonb,
  password_hash text not null default '',
  invite_hash text,
  invite_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.app_users enable row level security;
revoke all on public.app_users from anon, authenticated;
