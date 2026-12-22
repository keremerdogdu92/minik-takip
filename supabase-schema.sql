-- Minik Takip — Supabase Ücretsiz Ortak Takip Şeması
-- Bu SQL kodunu Supabase Paneli > SQL Editor kısmına yapıştırıp "Run" diyerek çalıştırın.

create table if not exists public.baby_events (
  id text primary key,
  family_code text not null,
  type text not null check (type in ('feed', 'diaper_pee', 'diaper_poop', 'diaper_both')),
  timestamp timestamptz not null,
  interval_hours numeric(3,1),
  note text,
  created_at timestamptz not null default now(),
  deleted boolean not null default false
);

create index if not exists idx_baby_events_family_time
  on public.baby_events (family_code, timestamp desc);

create table if not exists public.baby_state (
  family_code text primary key,
  next_alarm_at timestamptz,
  alarm_cancelled boolean not null default false,
  last_feed_at timestamptz,
  last_interval_hours numeric(3,1),
  last_reason text,
  updated_at timestamptz not null default now()
);

-- RLS açık olsun ama bu basit aile aracı için anon anahtarla okuma/yazmaya izin verelim.
-- Güvenlik için tahmin edilmesi zor bir Aile Kodu (ör. "selin-2026-x9k") kullanın.
alter table public.baby_events enable row level security;
alter table public.baby_state enable row level security;

drop policy if exists "Allow anon read write events" on public.baby_events;
create policy "Allow anon read write events"
  on public.baby_events
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon read write state" on public.baby_state;
create policy "Allow anon read write state"
  on public.baby_state
  for all
  to anon, authenticated
  using (true)
  with check (true);

grant select, insert, update, delete on table public.baby_events to anon, authenticated;
grant select, insert, update, delete on table public.baby_state to anon, authenticated;

create table if not exists public.baby_families (
  family_code text primary key,
  baby_name text not null,
  pin_hash text not null,
  created_at timestamptz not null default now()
);

alter table public.baby_families enable row level security;

drop policy if exists "Allow anon read write families" on public.baby_families;
create policy "Allow anon read write families"
  on public.baby_families
  for all
  to anon, authenticated
  using (true)
  with check (true);

grant select, insert, update on table public.baby_families to anon, authenticated;
