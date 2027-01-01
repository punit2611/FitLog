-- Apply once on the existing FitLog project. Keep email registration OFF until tested.
begin;
create function public.fit_verified() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from auth.users u where u.id=auth.uid()
    and u.email_confirmed_at is not null and u.is_anonymous is not true
    and (u.banned_until is null or u.banned_until<=now()))
$$;
revoke all on function public.fit_verified() from public,anon;
grant execute on function public.fit_verified() to authenticated;

create table public.fit_vaults (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 proof text not null check(length(proof) between 40 and 512),
 accepted_at timestamptz not null default now(),
 notice_version int not null default 1
);
create table public.fit_entries (
 owner_id uuid not null default auth.uid() references public.fit_vaults(owner_id) on delete cascade,
 id text not null check(id ~ '^[A-Za-z0-9_-]{43}$'),
 stamp bigint not null check(stamp between 1 and 9007199254740991),
 box text not null check(length(box) between 40 and 4194304),
 primary key(owner_id,id)
);
alter table public.fit_vaults enable row level security;
alter table public.fit_entries enable row level security;
revoke all on public.fit_vaults,public.fit_entries from public,anon,authenticated;
grant select,insert(proof) on public.fit_vaults to authenticated;
grant select,insert,update on public.fit_entries to authenticated;
create policy own_vault on public.fit_vaults for all to authenticated
 using (owner_id=(select auth.uid()) and (select public.fit_verified()))
 with check (owner_id=(select auth.uid()) and (select public.fit_verified()));
create policy own_entry on public.fit_entries for all to authenticated
 using (owner_id=(select auth.uid()) and (select public.fit_verified()))
 with check (owner_id=(select auth.uid()) and (select public.fit_verified()));
create function public.fit_latest() returns trigger language plpgsql set search_path='' as $$
begin
 if new.owner_id<>old.owner_id or new.id<>old.id or new.stamp<=old.stamp then return null; end if;
 return new;
end $$;
revoke all on function public.fit_latest() from public,anon,authenticated;
create trigger fit_latest before update on public.fit_entries for each row execute function public.fit_latest();

-- The original server-pinned owner check is retained only for administration.
create function public.fit_totals() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.fit_verified() and public.pulse_allowed() then
   return jsonb_build_object('vaults',(select count(*) from public.fit_vaults),
     'active',(select count(*) from auth.users where last_sign_in_at>now()-interval '7 days'));
 end if;
 return null;
end $$;
create function public.fit_delete_self() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not public.fit_verified() or public.pulse_allowed() or
    not exists(select from auth.sessions s where s.user_id=auth.uid()
      and s.id=(auth.jwt()->>'session_id')::uuid
      and s.created_at>now()-interval '5 minutes') then
   raise exception 'Fresh sign-in required or protected administrator';
 end if;
 delete from auth.users where id=auth.uid();
 return found;
end $$;
revoke all on function public.fit_totals(),public.fit_delete_self() from public,anon;
grant execute on function public.fit_totals(),public.fit_delete_self() to authenticated;
notify pgrst,'reload schema';
commit;
