-- VK is a separate, reviewed channel. Pending sends count toward all limits.
-- A lock covers the count/cooldown check AND insertion across GitHub jobs,
-- API processes and retries. Never delete or auto-retry an uncertain reservation.
create function public.reserve_vk_editorial_delivery(p_key text, p_store text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  msk_start timestamptz;
  inserted integer;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or
     p_store is null or p_store !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(93482511);
  msk_start := (pg_catalog.date_trunc('day', now() at time zone 'Europe/Moscow')) at time zone 'Europe/Moscow';
  if (select count(*) from public.posting_deliveries where channel = 'vk' and reserved_at >= msk_start) >= 2 or
     exists(select 1 from public.posting_deliveries where channel = 'vk' and reserved_at > now() - interval '4 hours') or
     exists(select 1 from public.posting_deliveries where channel = 'vk' and store_slug = p_store and reserved_at > now() - interval '7 days') then
    return false;
  end if;
  insert into public.posting_deliveries(delivery_key, channel, store_slug)
  values(p_key, 'vk', p_store) on conflict (delivery_key) do nothing;
  get diagnostics inserted = row_count;
  return inserted = 1;
end;
$$;
revoke all on function public.reserve_vk_editorial_delivery(text,text) from public, anon, authenticated;
grant execute on function public.reserve_vk_editorial_delivery(text,text) to service_role;


-- Read-only preview against the actual delivery ledger. It intentionally does
-- not lock, reserve, or remove anything; the real reservation is authoritative
-- if availability changes between the preview and the approved pilot.
create function public.preview_vk_editorial_delivery(p_key text, p_store text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select coalesce(p_key ~ '^[0-9a-f]{64}$' and p_store ~ '^[a-z0-9]+(-[a-z0-9]+)*$', false)
    and not exists(select 1 from public.posting_deliveries where delivery_key = p_key)
    and (select count(*) from public.posting_deliveries where channel = 'vk' and
         reserved_at >= (pg_catalog.date_trunc('day', now() at time zone 'Europe/Moscow')) at time zone 'Europe/Moscow') < 2
    and not exists(select 1 from public.posting_deliveries where channel = 'vk' and reserved_at > now() - interval '4 hours')
    and not exists(select 1 from public.posting_deliveries where channel = 'vk' and store_slug = p_store and reserved_at > now() - interval '7 days');
$$;
revoke all on function public.preview_vk_editorial_delivery(text,text) from public, anon, authenticated;
grant execute on function public.preview_vk_editorial_delivery(text,text) to service_role;
