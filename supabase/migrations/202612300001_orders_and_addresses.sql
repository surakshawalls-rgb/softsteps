-- =============================================================================
-- Orders, Order Items, Order Status Events & Customer Addresses
-- Target project: quunysyiuzjuhytbcpon (Soft Steps Carpets & Rugs)
-- NOTE: Do NOT apply to any other Supabase project.
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Saved international shipping addresses (for authenticated users)
create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Home',
  address_type text not null default 'home'
    check (address_type in ('home', 'office', 'studio', 'hospitality')),
  full_name text not null,
  email text not null,
  phone_country_code text not null,
  phone_number text not null,
  company_name text,
  tax_id text,
  address_line_1 text not null,
  address_line_2 text,
  city text not null,
  state_or_province text not null,
  postal_code text not null,
  country_code text not null,
  country_name text not null,
  delivery_instructions text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customer_addresses_user_id
  on public.customer_addresses(user_id);

-- 2. Orders table (supports both authenticated and international guest checkout)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  shipping_address jsonb not null,
  currency text not null default 'INR',
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  discount_total numeric(12, 2) not null default 0 check (discount_total >= 0),
  shipping_total numeric(12, 2) not null default 0 check (shipping_total >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  payment_provider text not null default 'razorpay',
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  order_status text not null default 'confirmed'
    check (order_status in ('confirmed', 'crafting', 'quality_check', 'shipped', 'delivered', 'cancelled')),
  razorpay_order_id text,
  razorpay_payment_id text,
  tracking_number text,
  courier_name text,
  estimated_delivery text,
  order_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_orders_order_number_upper on public.orders(upper(order_number));
create index if not exists idx_orders_razorpay_order_id on public.orders(razorpay_order_id);
create index if not exists idx_orders_customer_email_lower on public.orders(lower(customer_email));

-- 3. Order line items
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_code text not null,
  product_slug text not null default '',
  product_name text not null,
  image_url text,
  size text not null,
  quantity integer not null check (quantity > 0 and quantity <= 999),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  original_unit_price numeric(12, 2),
  line_total numeric(12, 2) not null check (line_total >= 0),
  offer_name text,
  offer_percent_off numeric(5, 2),
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order_id on public.order_items(order_id);

-- 4. Order tracking timeline events
create table if not exists public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null
    check (status in ('confirmed', 'crafting', 'quality_check', 'shipped', 'delivered', 'cancelled')),
  title text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_order_status_events_order_id on public.order_status_events(order_id);

-- 5. Enable Row Level Security on every exposed table
alter table public.customer_addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_events enable row level security;

-- 6. Policies: customer_addresses (owner only)
drop policy if exists "Users read own addresses" on public.customer_addresses;
create policy "Users read own addresses"
  on public.customer_addresses for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own addresses" on public.customer_addresses;
create policy "Users insert own addresses"
  on public.customer_addresses for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own addresses" on public.customer_addresses;
create policy "Users update own addresses"
  on public.customer_addresses for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete own addresses" on public.customer_addresses;
create policy "Users delete own addresses"
  on public.customer_addresses for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 7. Policies: orders (insert by authenticated owner or guest checkout; read by owner or admin)
drop policy if exists "Insert orders" on public.orders;
create policy "Insert orders"
  on public.orders for insert
  to anon, authenticated
  with check (
    user_id is null
    or (select auth.uid()) = user_id
  );

drop policy if exists "Read own or admin orders" on public.orders;
create policy "Read own or admin orders"
  on public.orders for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.admin_users au where au.user_id = (select auth.uid())
    )
  );

drop policy if exists "Admin update orders" on public.orders;
create policy "Admin update orders"
  on public.orders for update
  to authenticated
  using (
    exists (
      select 1 from public.admin_users au where au.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au where au.user_id = (select auth.uid())
    )
  );

-- 8. Policies: order_items
drop policy if exists "Insert order items" on public.order_items;
create policy "Insert order items"
  on public.order_items for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Read own or admin order items" on public.order_items;
create policy "Read own or admin order items"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (
          o.user_id = (select auth.uid())
          or exists (
            select 1 from public.admin_users au where au.user_id = (select auth.uid())
          )
        )
    )
  );

-- 9. Policies: order_status_events
drop policy if exists "Insert initial order status event" on public.order_status_events;
create policy "Insert initial order status event"
  on public.order_status_events for insert
  to anon, authenticated
  with check (status = 'confirmed');

drop policy if exists "Read own or admin order events" on public.order_status_events;
create policy "Read own or admin order events"
  on public.order_status_events for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (
          o.user_id = (select auth.uid())
          or exists (
            select 1 from public.admin_users au where au.user_id = (select auth.uid())
          )
        )
    )
  );

-- 10. Safe public tracking lookup RPC (requires exact order_number + email match)
create or replace function public.track_order(p_order_number text, p_email text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'order_number', o.order_number,
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'order_status', o.order_status,
    'payment_status', o.payment_status,
    'currency', o.currency,
    'subtotal', o.subtotal,
    'discount_total', o.discount_total,
    'shipping_total', o.shipping_total,
    'total_amount', o.total_amount,
    'razorpay_order_id', o.razorpay_order_id,
    'razorpay_payment_id', o.razorpay_payment_id,
    'tracking_number', o.tracking_number,
    'courier_name', o.courier_name,
    'estimated_delivery', o.estimated_delivery,
    'customer_name', o.customer_name,
    'customer_email', o.customer_email,
    'customer_phone', o.customer_phone,
    'shipping_address', o.shipping_address,
    'order_notes', o.order_notes,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_code', oi.product_code,
        'product_slug', oi.product_slug,
        'product_name', oi.product_name,
        'image_url', oi.image_url,
        'size', oi.size,
        'quantity', oi.quantity,
        'unit_price', oi.unit_price,
        'original_unit_price', oi.original_unit_price,
        'line_total', oi.line_total,
        'offer_name', oi.offer_name,
        'offer_percent_off', oi.offer_percent_off
      ))
      from public.order_items oi
      where oi.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  where upper(o.order_number) = upper(trim(p_order_number))
    and lower(o.customer_email) = lower(trim(p_email))
  limit 1;
$$;

revoke all on function public.track_order(text, text) from public;
grant execute on function public.track_order(text, text) to anon, authenticated;
