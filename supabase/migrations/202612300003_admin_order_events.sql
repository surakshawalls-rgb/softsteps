-- Allow verified admins to append fulfilment status timeline events
-- Target project: quunysyiuzjuhytbcpon (Soft Steps Carpets & Rugs)

drop policy if exists "Admin insert order status events" on public.order_status_events;
create policy "Admin insert order status events"
  on public.order_status_events for insert
  to authenticated
  with check (
    exists (
      select 1 from public.admin_users au where au.user_id = (select auth.uid())
    )
  );
