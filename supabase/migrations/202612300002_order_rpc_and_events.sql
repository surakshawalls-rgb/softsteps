-- =============================================================================
-- Atomic guest/customer order creation RPC + timeline events in track_order
-- Target project: quunysyiuzjuhytbcpon (Soft Steps Carpets & Rugs)
-- Fixes RLS error when guest checkout (anon) inserts orders + order_items
-- without needing a public SELECT policy on public.orders.
-- =============================================================================

create or replace function public.create_order_record(
  p_order jsonb,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_order_number text;
  v_user_id uuid;
  v_email text;
  v_item jsonb;
  v_title text;
  v_desc text;
begin
  v_order_number := upper(trim(coalesce(p_order->>'order_number', '')));
  v_email := lower(trim(coalesce(p_order->>'customer_email', '')));
  v_user_id := auth.uid();

  if v_order_number = '' or v_order_number !~ '^SSC-[0-9]{8}-[A-Z0-9]{6}$' then
    raise exception 'Invalid order_number format';
  end if;

  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'Valid customer_email is required';
  end if;

  if coalesce(p_order->>'razorpay_order_id', '') = '' or coalesce(p_order->>'razorpay_payment_id', '') = '' then
    raise exception 'Payment reference IDs are required';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item';
  end if;

  insert into public.orders (
    order_number,
    user_id,
    customer_name,
    customer_email,
    customer_phone,
    shipping_address,
    currency,
    subtotal,
    discount_total,
    shipping_total,
    total_amount,
    payment_provider,
    payment_status,
    order_status,
    razorpay_order_id,
    razorpay_payment_id,
    estimated_delivery,
    order_notes
  ) values (
    v_order_number,
    v_user_id,
    trim(coalesce(p_order->>'customer_name', '')),
    v_email,
    trim(coalesce(p_order->>'customer_phone', '')),
    coalesce(p_order->'shipping_address', '{}'::jsonb),
    upper(coalesce(nullif(trim(p_order->>'currency'), ''), 'INR')),
    greatest(0, coalesce((p_order->>'subtotal')::numeric, 0)),
    greatest(0, coalesce((p_order->>'discount_total')::numeric, 0)),
    greatest(0, coalesce((p_order->>'shipping_total')::numeric, 0)),
    greatest(0, coalesce((p_order->>'total_amount')::numeric, 0)),
    'razorpay',
    'paid',
    'confirmed',
    trim(p_order->>'razorpay_order_id'),
    trim(p_order->>'razorpay_payment_id'),
    nullif(trim(coalesce(p_order->>'estimated_delivery', '')), ''),
    nullif(trim(coalesce(p_order->>'order_notes', '')), '')
  )
  on conflict (order_number) do update set updated_at = now()
  returning id into v_order_id;

  -- Only insert items & initial event if they don't already exist (idempotent retry)
  if not exists (select 1 from public.order_items where order_id = v_order_id) then
    for v_item in select * from jsonb_array_elements(p_items) loop
      insert into public.order_items (
        order_id,
        product_code,
        product_slug,
        product_name,
        image_url,
        size,
        quantity,
        unit_price,
        original_unit_price,
        line_total,
        offer_name,
        offer_percent_off
      ) values (
        v_order_id,
        coalesce(v_item->>'product_code', ''),
        coalesce(v_item->>'product_slug', ''),
        coalesce(v_item->>'product_name', ''),
        nullif(v_item->>'image_url', ''),
        coalesce(v_item->>'size', 'Standard'),
        greatest(1, least(999, coalesce((v_item->>'quantity')::integer, 1))),
        greatest(0, coalesce((v_item->>'unit_price')::numeric, 0)),
        case when v_item ? 'original_unit_price' and v_item->>'original_unit_price' is not null
             then (v_item->>'original_unit_price')::numeric else null end,
        greatest(0, coalesce((v_item->>'line_total')::numeric, 0)),
        nullif(v_item->>'offer_name', ''),
        case when v_item ? 'offer_percent_off' and v_item->>'offer_percent_off' is not null
             then (v_item->>'offer_percent_off')::numeric else null end
      );
    end loop;
  end if;

  if not exists (select 1 from public.order_status_events where order_id = v_order_id) then
    v_title := coalesce(nullif(trim(p_order->>'initial_event_title'), ''), 'Order Submitted & Payment Verified');
    v_desc := coalesce(nullif(trim(p_order->>'initial_event_description'), ''), 'Your payment has been confirmed via Razorpay and your order is logged with our Bhadohi studio.');
    insert into public.order_status_events (order_id, status, title, description)
    values (v_order_id, 'confirmed', v_title, v_desc);
  end if;

  return jsonb_build_object('ok', true, 'order_id', v_order_id, 'order_number', v_order_number);
end;
$$;

revoke all on function public.create_order_record(jsonb, jsonb) from public;
grant execute on function public.create_order_record(jsonb, jsonb) to anon, authenticated;

-- Tighten: remove direct anon insert policies now that creation goes through create_order_record
drop policy if exists "Insert orders" on public.orders;
drop policy if exists "Insert order items" on public.order_items;
drop policy if exists "Insert initial order status event" on public.order_status_events;

-- Enhance track_order to also return real timeline events from public.order_status_events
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
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'status', ev.status,
        'title', ev.title,
        'description', ev.description,
        'created_at', ev.created_at
      ) order by ev.created_at asc)
      from public.order_status_events ev
      where ev.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  where upper(o.order_number) = upper(trim(p_order_number))
    and lower(o.customer_email) = lower(trim(p_email))
  limit 1;
$$;

revoke all on function public.track_order(text, text) from public;
grant execute on function public.track_order(text, text) to anon, authenticated;
