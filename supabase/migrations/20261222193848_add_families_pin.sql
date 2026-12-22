create table if not exists public.baby_families (
  family_code text primary key,
  baby_name text not null,
  pin_hash text not null,
  created_at timestamptz not null default now()
);

alter table public.baby_families enable row level security;

drop policy if exists "Allow anon read write families" on public.baby_families;
create policy "Allow anon read write families"
  on public.baby_families for all to anon, authenticated
  using (true) with check (true);

grant select, insert, update on table public.baby_families to anon, authenticated;
