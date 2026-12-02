-- Soft Steps visitor analytics
-- Run once in Supabase Dashboard > SQL Editor.

create table if not exists public.site_visitor_events (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null,
  page_path text not null check (char_length(page_path) between 1 and 500 and page_path like '/%'),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 255),
  device_type text not null check (device_type in ('desktop', 'mobile', 'tablet')),
  browser_name text not null check (browser_name in ('Edge', 'Opera', 'Firefox', 'Chrome', 'Safari', 'Other')),
  consent_version text not null check (char_length(consent_version) <= 32),
  created_at timestamptz not null default now()
);

create index if not exists site_visitor_events_created_at_idx
  on public.site_visitor_events (created_at desc);
create index if not exists site_visitor_events_visitor_id_idx
  on public.site_visitor_events (visitor_id);

alter table public.site_visitor_events enable row level security;

-- Reuse the existing admin_users membership table for dashboard access.
create or replace function public.ss_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

revoke all on function public.ss_is_admin() from public;
grant execute on function public.ss_is_admin() to authenticated;

-- Visitors may add a narrowly validated analytics event after giving consent.
drop policy if exists site_visitor_events_public_insert on public.site_visitor_events;
create policy site_visitor_events_public_insert
  on public.site_visitor_events
  for insert
  to anon, authenticated
  with check (
    char_length(page_path) between 1 and 500
    and page_path like '/%'
    and (referrer_host is null or char_length(referrer_host) <= 255)
    and device_type in ('desktop', 'mobile', 'tablet')
    and browser_name in ('Edge', 'Opera', 'Firefox', 'Chrome', 'Safari', 'Other')
    and char_length(consent_version) <= 32
  );

-- Only signed-in site admins can view event details.
drop policy if exists site_visitor_events_admin_select on public.site_visitor_events;
create policy site_visitor_events_admin_select
  on public.site_visitor_events
  for select
  to authenticated
  using (public.ss_is_admin());

revoke all on table public.site_visitor_events from anon, authenticated;
grant insert on table public.site_visitor_events to anon, authenticated;
grant select on table public.site_visitor_events to authenticated;

create or replace function public.ss_site_visitor_stats()
returns table (
  total_page_views bigint,
  unique_visitors bigint,
  page_views_today bigint,
  visitors_today bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.ss_is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  return query
  select
    count(*)::bigint,
    count(distinct e.visitor_id)::bigint,
    count(*) filter (
      where e.created_at >= ((now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata')
    )::bigint,
    count(distinct e.visitor_id) filter (
      where e.created_at >= ((now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata')
    )::bigint
  from public.site_visitor_events e;
end;
$$;

revoke all on function public.ss_site_visitor_stats() from public, anon;
grant execute on function public.ss_site_visitor_stats() to authenticated;
