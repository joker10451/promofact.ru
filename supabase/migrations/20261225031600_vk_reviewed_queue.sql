-- Durable, private operator-reviewed queue. No public API or anonymous access.
-- Expiry is enforced here and independently in the runner against source facts.
create table public.vk_reviewed_queue (
  owner_id text not null check (owner_id ~ '^-[1-9][0-9]{0,14}$'),
  kind text not null check (kind in ('offer', 'information')),
  review_id text not null check (review_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(review_id) <= 100),
  review jsonb not null check (jsonb_typeof(review) = 'object' and length(review::text) <= 5000),
  reviewed_at timestamptz not null,
  valid_until timestamptz not null,
  updated_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (owner_id, kind, review_id),
  check (valid_until > reviewed_at and valid_until <= reviewed_at + case when kind = 'offer' then interval '24 hours' else interval '7 days' end),
  check (review->>'ownerId' is not null and review->>'ownerId' = owner_id),
  check (review->>'fingerprint' is not null and review->>'fingerprint' ~ '^[0-9a-f]{64}$'),
  check (case when kind = 'offer' then review->>'couponId' is not null and review->>'couponId' = review_id
    else review->>'id' is not null and review->>'id' = review_id end)
);
alter table public.vk_reviewed_queue enable row level security;
revoke all on public.vk_reviewed_queue from public, anon, authenticated;
grant select, insert, update on public.vk_reviewed_queue to service_role;

-- Newer reviews may replace earlier ones, but cannot overwrite a revocation
-- using older evidence. Exact active replay is idempotent.
create function public.upsert_vk_review(
  p_owner_id text, p_kind text, p_review_id text, p_review jsonb,
  p_reviewed_at timestamptz, p_valid_until timestamptz
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare affected integer;
begin
  if p_owner_id is null or p_kind is null or p_kind not in ('offer','information') or
     p_review_id is null or p_review is null or p_reviewed_at is null or p_valid_until is null or
     p_reviewed_at > now() or p_valid_until <= now() or
     p_review->>'reviewedAt' is null or p_review->>'validUntil' is null or
     (p_review->>'reviewedAt')::timestamptz <> p_reviewed_at or (p_review->>'validUntil')::timestamptz <> p_valid_until then
    return false;
  end if;
  insert into public.vk_reviewed_queue(owner_id,kind,review_id,review,reviewed_at,valid_until)
  values(p_owner_id,p_kind,p_review_id,p_review,p_reviewed_at,p_valid_until)
  on conflict (owner_id,kind,review_id) do update
    set review = excluded.review, reviewed_at = excluded.reviewed_at, valid_until = excluded.valid_until,
        updated_at = now(), revoked_at = null
    where (vk_reviewed_queue.reviewed_at < excluded.reviewed_at and
           (vk_reviewed_queue.revoked_at is null or excluded.reviewed_at > vk_reviewed_queue.revoked_at))
       or (vk_reviewed_queue.revoked_at is null and vk_reviewed_queue.reviewed_at = excluded.reviewed_at
           and vk_reviewed_queue.review = excluded.review);
  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;
revoke all on function public.upsert_vk_review(text,text,text,jsonb,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.upsert_vk_review(text,text,text,jsonb,timestamptz,timestamptz) to service_role;

-- A stale operator command cannot silently revoke a newer revision.
create function public.revoke_vk_review(
  p_owner_id text, p_kind text, p_review_id text, p_expected_reviewed_at timestamptz
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare affected integer;
begin
  update public.vk_reviewed_queue set revoked_at = now(), updated_at = now()
  where owner_id = p_owner_id and kind = p_kind and review_id = p_review_id
    and reviewed_at = p_expected_reviewed_at and revoked_at is null;
  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;
revoke all on function public.revoke_vk_review(text,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.revoke_vk_review(text,text,text,timestamptz) to service_role;
