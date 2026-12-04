update public.products
set verification_status = 'verified',
    updated_at = now()
where status = 'active'
  and verification_status = 'pending';
