-- ============================================================================
-- Семейные планы (familyPlans)
-- Планы по часам, помощь с дорогой, чат события и общий чат семьи.
--
-- Зависимость: в этом же проекте Supabase уже должна быть применена миграция
-- «Семейного бюджета» (fm_profiles, fm_families, fm_members, fm_is_member).
-- Семья, профили и код приглашения общие с «Семейным бюджетом».
--
-- Все новые объекты имеют префикс fp_, поэтому миграция не пересекается
-- с таблицами fm_* и oge_* и идемпотентна: повторный запуск безопасен.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Таблицы
-- ---------------------------------------------------------------------------

-- План участника семьи: где и во сколько он будет, нужна ли помощь с дорогой.
create table if not exists public.fp_plans (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.fm_families (id) on delete cascade,
  user_id uuid not null references public.fm_profiles (user_id) on delete cascade,
  title text not null
    check (char_length(btrim(title)) between 1 and 80),
  location text not null default ''
    check (char_length(location) <= 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Нужно, чтобы кто-то из семьи отвёз. Взаимоисключающе с needs_car.
  needs_ride boolean not null default false,
  -- Нужна машина: участник едет за рулём сам. Взаимоисключающе с needs_ride.
  needs_car boolean not null default false,
  note text not null default ''
    check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fp_plans_time_valid
    check (ends_at > starts_at and ends_at <= starts_at + interval '24 hours'),
  constraint fp_plans_transport_valid
    check (not (needs_ride and needs_car))
);

create index if not exists fp_plans_family_start_idx
  on public.fp_plans (family_id, starts_at);
create index if not exists fp_plans_family_user_start_idx
  on public.fp_plans (family_id, user_id, starts_at);

-- Чат конкретного события. Сообщения неизменяемы: можно создать и удалить своё.
create table if not exists public.fp_plan_messages (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.fp_plans (id) on delete cascade,
  user_id uuid not null references public.fm_profiles (user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists fp_plan_messages_plan_created_idx
  on public.fp_plan_messages (plan_id, created_at);
create index if not exists fp_plan_messages_user_idx
  on public.fp_plan_messages (user_id);

-- Общий чат семьи на главной.
create table if not exists public.fp_general_messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.fm_families (id) on delete cascade,
  user_id uuid not null references public.fm_profiles (user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists fp_general_messages_family_created_idx
  on public.fp_general_messages (family_id, created_at);
create index if not exists fp_general_messages_user_idx
  on public.fp_general_messages (user_id);

-- ---------------------------------------------------------------------------
-- Вспомогательные функции
-- ---------------------------------------------------------------------------

-- Видит ли текущий пользователь план и его чат: он участник семьи и автор
-- плана всё ещё состоит в этой семье. Планы вышедших участников скрываются.
create or replace function public.fp_can_access_plan(p_plan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.fp_plans p
    where p.id = p_plan_id
      and public.fm_is_member(p.family_id, auth.uid())
      and public.fm_is_member(p.family_id, p.user_id)
  );
$$;

-- ---------------------------------------------------------------------------
-- Триггеры
-- ---------------------------------------------------------------------------

-- У плана нельзя сменить семью/автора, а updated_at обновляется сам.
create or replace function public.fp_plans_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.family_id := old.family_id;
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists fp_plans_before_update on public.fp_plans;
create trigger fp_plans_before_update
  before update on public.fp_plans
  for each row execute function public.fp_plans_before_update();

-- ---------------------------------------------------------------------------
-- Права и RLS
-- ---------------------------------------------------------------------------

alter table public.fp_plans enable row level security;
alter table public.fp_plan_messages enable row level security;
alter table public.fp_general_messages enable row level security;

revoke all on table public.fp_plans from anon, authenticated;
revoke all on table public.fp_plan_messages from anon, authenticated;
revoke all on table public.fp_general_messages from anon, authenticated;

grant select, insert, update, delete on table public.fp_plans to authenticated;
grant select, insert, delete on table public.fp_plan_messages to authenticated;
grant select, insert, delete on table public.fp_general_messages to authenticated;

-- Планы: видны участникам семьи, пока автор плана тоже в семье.
drop policy if exists "fp_plans_select" on public.fp_plans;
create policy "fp_plans_select"
  on public.fp_plans for select
  to authenticated
  using (
    public.fm_is_member(family_id, (select auth.uid()))
    and public.fm_is_member(family_id, user_id)
  );

-- Создавать и менять можно только свои планы.
drop policy if exists "fp_plans_insert" on public.fp_plans;
create policy "fp_plans_insert"
  on public.fp_plans for insert
  to authenticated
  with check (
    public.fm_is_member(family_id, (select auth.uid()))
    and user_id = (select auth.uid())
  );

drop policy if exists "fp_plans_update" on public.fp_plans;
create policy "fp_plans_update"
  on public.fp_plans for update
  to authenticated
  using (
    public.fm_is_member(family_id, (select auth.uid()))
    and user_id = (select auth.uid())
  )
  with check (
    public.fm_is_member(family_id, (select auth.uid()))
    and user_id = (select auth.uid())
  );

drop policy if exists "fp_plans_delete" on public.fp_plans;
create policy "fp_plans_delete"
  on public.fp_plans for delete
  to authenticated
  using (
    public.fm_is_member(family_id, (select auth.uid()))
    and user_id = (select auth.uid())
  );

-- Чат события: пишут и читают все участники семьи, у которых есть доступ к плану.
drop policy if exists "fp_plan_messages_select" on public.fp_plan_messages;
create policy "fp_plan_messages_select"
  on public.fp_plan_messages for select
  to authenticated
  using (public.fp_can_access_plan(plan_id));

drop policy if exists "fp_plan_messages_insert" on public.fp_plan_messages;
create policy "fp_plan_messages_insert"
  on public.fp_plan_messages for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.fp_can_access_plan(plan_id)
  );

drop policy if exists "fp_plan_messages_delete" on public.fp_plan_messages;
create policy "fp_plan_messages_delete"
  on public.fp_plan_messages for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and public.fp_can_access_plan(plan_id)
  );

-- Общий чат семьи.
drop policy if exists "fp_general_messages_select" on public.fp_general_messages;
create policy "fp_general_messages_select"
  on public.fp_general_messages for select
  to authenticated
  using (public.fm_is_member(family_id, (select auth.uid())));

drop policy if exists "fp_general_messages_insert" on public.fp_general_messages;
create policy "fp_general_messages_insert"
  on public.fp_general_messages for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.fm_is_member(family_id, (select auth.uid()))
  );

drop policy if exists "fp_general_messages_delete" on public.fp_general_messages;
create policy "fp_general_messages_delete"
  on public.fp_general_messages for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and public.fm_is_member(family_id, (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- Права на функции
-- ---------------------------------------------------------------------------

revoke all on function public.fp_can_access_plan(uuid) from public, anon;
revoke all on function public.fp_plans_before_update() from public, anon, authenticated;

grant execute on function public.fp_can_access_plan(uuid) to authenticated;
