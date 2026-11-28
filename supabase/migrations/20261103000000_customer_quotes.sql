-- Үнийн санал (price quotes) created in the dashboard, plus edits to the quotes imported from the sheet
-- (merged over app/data/customer-quotes.json). id = quote number (CC26-36 …) or the imported row id.
-- Only the dashboard server writes here, using the project's secret key, which bypasses RLS.
-- RLS is on with no policies and anon/authenticated privileges revoked, so publishable keys can't read or change it.
create table if not exists public.customer_quotes (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.customer_quotes enable row level security;
revoke all on table public.customer_quotes from anon, authenticated;

comment on table public.customer_quotes is 'Customer file price quotes (Үнийн санал) from the B2C work-report dashboard. Server-only (secret key).';
