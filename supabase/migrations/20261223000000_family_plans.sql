-- ============================================================================
-- Семейные планы (familyPlans)
-- Планы по часам, помощь с дорогой, чат события и общий чат семьи.
--
-- Семья, участники и профили здесь СВОИ (fp_profiles, fp_families, fp_members)
-- и не пересекаются с «Семейным бюджетом» (fm_*): у приложения отдельный состав
-- семьи, отдельный владелец и отдельный код приглашения. Общими с другими
-- приложениями остаются только проект Supabase и аккаунты auth.users.
--
-- Коды приглашения начинаются с P и уникальны среди fp_families, а если в
-- проекте есть fm_families — то и среди них.
--
-- Миграция самодостаточна и идемпотентна. Если в базе уже установлена прежняя
-- версия, где планы ссылались на fm_*, миграция автоматически переносит семьи,
-- участников и профили в fp_*, сохраняет планы и сообщения и выдаёт семьям
-- новые независимые коды приглашения.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Собственные профили, семьи и участники приложения
-- ---------------------------------------------------------------------------

create table if not exists public.fp_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Участник'
    check (char_length(btrim(display_name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Семья в «Семейных планах». Один аккаунт может состоять только в одной
-- такой семье; с семьёй в «Семейном бюджете» она не связана.
create table if not exists public.fp_families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  owner_id uuid not null references public.fp_profiles (user_id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) between 6 and 12),
  created_at timestamptz not null default now()
);

create table if not exists public.fp_members (
  family_id uuid not null references public.fp_families (id) on delete cascade,
  user_id uuid not null references public.fp_profiles (user_id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id),
  unique (user_id)
);

-- ---------------------------------------------------------------------------
-- 2. Генератор кодов приглашения (до шага обновления)
-- ---------------------------------------------------------------------------

-- Код из 8 символов: всегда начинается с P, остальные 7 — из алфавита без
-- похожих символов (0/O, 1/I). Префикс P отличает коды «Семейных планов»
-- от кодов «Семейного бюджета».
create or replace function public.fp_generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_hex text := replace(gen_random_uuid()::text, '-', '');
  v_code text := 'P';
  i integer;
begin
  for i in 1..7 loop
    v_code := v_code
      || substr(
           v_alphabet,
           ((('x' || substr(v_hex, i * 2 - 1, 2))::bit(8)::integer) % length(v_alphabet)) + 1,
           1
         );
  end loop;
  return v_code;
end;
$$;

-- Уникальный код: не встречается в fp_families и, если таблица бюджета ещё
-- существует в этом проекте, не совпадает и с кодами fm_families.
create or replace function public.fp_generate_unique_invite_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_taken boolean;
begin
  loop
    v_code := public.fp_generate_invite_code();
    select exists (
      select 1 from public.fp_families f where f.invite_code = v_code
    ) into v_taken;

    if not v_taken and to_regclass('public.fm_families') is not null then
      execute 'select exists (select 1 from public.fm_families f where f.invite_code = $1)'
        into v_taken
        using v_code;
    end if;

    exit when not v_taken;
  end loop;
  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Обновление прежней схемы, где планы ссылались на fm_* (если она есть)
-- ---------------------------------------------------------------------------

do $$
declare
  v_legacy boolean;
  v_family record;
  v_con record;
  v_code text;
begin
  select exists (
    select 1
    from pg_constraint c
    join pg_class rel on rel.oid = c.conrelid
    join pg_namespace n on n.oid = rel.relnamespace
    join pg_class frel on frel.oid = c.confrelid
    join pg_namespace fn on fn.oid = frel.relnamespace
    where c.contype = 'f'
      and n.nspname = 'public'
      and rel.relname in ('fp_plans', 'fp_plan_messages', 'fp_general_messages')
      and fn.nspname = 'public'
      and frel.relname in ('fm_families', 'fm_profiles')
  ) into v_legacy;

  if not v_legacy then
    return;
  end if;

  -- Профили: переносим имена и даты из общего профиля бюджета.
  insert into public.fp_profiles (user_id, display_name, created_at, updated_at)
  select p.user_id, p.display_name, p.created_at, p.updated_at
  from public.fm_profiles p
  on conflict (user_id) do nothing;

  -- Семьи: сохраняем id (к нему привязаны планы), но выдаём НОВЫЙ код.
  for v_family in
    select f.id, f.name, f.owner_id, f.created_at
    from public.fm_families f
  loop
    if not exists (select 1 from public.fp_families x where x.id = v_family.id) then
      v_code := public.fp_generate_unique_invite_code();
      insert into public.fp_families (id, name, owner_id, invite_code, created_at)
      values (v_family.id, v_family.name, v_family.owner_id, v_code, v_family.created_at)
      on conflict (id) do nothing;
    end if;
  end loop;

  -- Участники: состав семьи на момент обновления.
  insert into public.fp_members (family_id, user_id, role, joined_at)
  select m.family_id, m.user_id, m.role, m.joined_at
  from public.fm_members m
  where exists (
    select 1 from public.fp_families f where f.id = m.family_id
  )
  on conflict (family_id, user_id) do nothing;

  -- Внешние ключи планов и сообщений переводим с fm_* на fp_*.
  for v_con in
    select rel.relname as table_name, c.conname as constraint_name
    from pg_constraint c
    join pg_class rel on rel.oid = c.conrelid
    join pg_namespace n on n.oid = rel.relnamespace
    join pg_class frel on frel.oid = c.confrelid
    join pg_namespace fn on fn.oid = frel.relnamespace
    where c.contype = 'f'
      and n.nspname = 'public'
      and rel.relname in ('fp_plans', 'fp_plan_messages', 'fp_general_messages')
      and fn.nspname = 'public'
      and frel.relname in ('fm_families', 'fm_profiles')
  loop
    execute format(
      'alter table public.%I drop constraint %I',
      v_con.table_name,
      v_con.constraint_name
    );
  end loop;

  alter table public.fp_plans
    add constraint fp_plans_family_id_fkey
      foreign key (family_id) references public.fp_families (id) on delete cascade,
    add constraint fp_plans_user_id_fkey
      foreign key (user_id) references public.fp_profiles (user_id) on delete cascade;

  alter table public.fp_plan_messages
    add constraint fp_plan_messages_user_id_fkey
      foreign key (user_id) references public.fp_profiles (user_id) on delete cascade;

  alter table public.fp_general_messages
    add constraint fp_general_messages_family_id_fkey
      foreign key (family_id) references public.fp_families (id) on delete cascade,
    add constraint fp_general_messages_user_id_fkey
      foreign key (user_id) references public.fp_profiles (user_id) on delete cascade;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Планы и сообщения
-- ---------------------------------------------------------------------------

-- План участника семьи: где и во сколько он будет, нужна ли помощь с дорогой.
create table if not exists public.fp_plans (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.fp_families (id) on delete cascade,
  user_id uuid not null references public.fp_profiles (user_id) on delete cascade,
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
  user_id uuid not null references public.fp_profiles (user_id) on delete cascade,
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
  family_id uuid not null references public.fp_families (id) on delete cascade,
  user_id uuid not null references public.fp_profiles (user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists fp_general_messages_family_created_idx
  on public.fp_general_messages (family_id, created_at);
create index if not exists fp_general_messages_user_idx
  on public.fp_general_messages (user_id);

-- ---------------------------------------------------------------------------
-- 5. Вспомогательные функции
-- ---------------------------------------------------------------------------

-- Состоит ли пользователь в семье «Семейных планов».
create or replace function public.fp_is_member(p_family_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.fp_members m
    where m.family_id = p_family_id
      and m.user_id = p_user_id
  );
$$;

-- Видит ли текущий пользователь профиль другого участника (общая семья планов).
create or replace function public.fp_shares_family(p_target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.fp_members me
    join public.fp_members other on other.family_id = me.family_id
    where me.user_id = auth.uid()
      and other.user_id = p_target_user
  );
$$;

-- Видит ли текущий пользователь профиль другого участника.
create or replace function public.fp_can_view_profile(p_target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.fp_shares_family(p_target_user);
$$;

-- Видит ли текущий пользователь план и его чат: он участник семьи планов
-- и автор плана всё ещё состоит в этой семье. Планы вышедших скрываются.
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
      and public.fp_is_member(p.family_id, auth.uid())
      and public.fp_is_member(p.family_id, p.user_id)
  );
$$;

-- Создаёт строку профиля, если её ещё нет. Возвращает имя.
create or replace function public.fp_ensure_profile_row(p_uid uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select p.display_name into v_name
  from public.fp_profiles p
  where p.user_id = p_uid;

  if v_name is null then
    select coalesce(
             nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
             nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
             'Участник'
           )
      into v_name
      from auth.users u
      where u.id = p_uid;

    v_name := left(coalesce(nullif(btrim(v_name), ''), 'Участник'), 60);

    insert into public.fp_profiles (user_id, display_name)
    values (p_uid, v_name)
    on conflict (user_id) do nothing;

    select p.display_name into v_name
    from public.fp_profiles p
    where p.user_id = p_uid;
  end if;

  return v_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. RPC-функции для клиента
-- ---------------------------------------------------------------------------

-- Возвращает имя текущего пользователя, создавая профиль при необходимости.
create or replace function public.fp_ensure_profile()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  return public.fp_ensure_profile_row(v_uid);
end;
$$;

-- Создаёт семью «Семейных планов» и добавляет создателя владельцем.
create or replace function public.fp_create_family(p_name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_family_id uuid;
  v_code text;
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  if char_length(v_name) = 0 then
    raise exception 'Укажите название семьи';
  end if;
  if char_length(v_name) > 60 then
    raise exception 'Название семьи слишком длинное (максимум 60 символов)';
  end if;
  if exists (select 1 from public.fp_members m where m.user_id = v_uid) then
    raise exception 'Вы уже состоите в семье';
  end if;

  perform public.fp_ensure_profile_row(v_uid);
  v_code := public.fp_generate_unique_invite_code();

  insert into public.fp_families (name, owner_id, invite_code)
  values (v_name, v_uid, v_code)
  returning id into v_family_id;

  insert into public.fp_members (family_id, user_id, role)
  values (v_family_id, v_uid, 'owner');

  return v_family_id;
end;
$$;

-- Присоединение к семье «Семейных планов» по коду приглашения (начинается с P).
create or replace function public.fp_join_family(p_code text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s+', '', 'g'));
  v_family_id uuid;
  v_existing_family uuid;
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  if v_code = '' then
    raise exception 'Введите код приглашения';
  end if;

  select f.id into v_family_id
  from public.fp_families f
  where f.invite_code = v_code;

  if v_family_id is null then
    raise exception 'Код приглашения не найден в «Семейных планах»';
  end if;

  select m.family_id into v_existing_family
  from public.fp_members m
  where m.user_id = v_uid;

  if v_existing_family is not null then
    if v_existing_family = v_family_id then
      return v_family_id;
    end if;
    raise exception 'Вы уже состоите в другой семье «Семейных планов»';
  end if;

  perform public.fp_ensure_profile_row(v_uid);

  insert into public.fp_members (family_id, user_id, role)
  values (v_family_id, v_uid, 'member');

  return v_family_id;
end;
$$;

-- Выход из семьи планов. Если уходит владелец, права переходят следующему
-- участнику; если уходит последний — семья и все её планы и чаты удаляются.
create or replace function public.fp_leave_family(p_family_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_next uuid;
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;

  select m.role into v_role
  from public.fp_members m
  where m.family_id = p_family_id
    and m.user_id = v_uid;

  if v_role is null then
    raise exception 'Вы не состоите в этой семье';
  end if;

  delete from public.fp_members m
  where m.family_id = p_family_id
    and m.user_id = v_uid;

  if v_role = 'owner' then
    select m.user_id into v_next
    from public.fp_members m
    where m.family_id = p_family_id
    order by m.joined_at, m.user_id
    limit 1;

    if v_next is null then
      delete from public.fp_families f where f.id = p_family_id;
    else
      update public.fp_members m
      set role = 'owner'
      where m.family_id = p_family_id
        and m.user_id = v_next;

      update public.fp_families f
      set owner_id = v_next
      where f.id = p_family_id;
    end if;
  end if;
end;
$$;

-- Исключение участника владельцем (только в семье «Семейных планов»).
create or replace function public.fp_remove_member(p_family_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.fp_families f
    where f.id = p_family_id and f.owner_id = v_uid
  ) then
    raise exception 'Исключать участников может только создатель семьи';
  end if;
  if p_user_id = v_uid then
    raise exception 'Нельзя исключить самого себя';
  end if;

  delete from public.fp_members m
  where m.family_id = p_family_id
    and m.user_id = p_user_id;

  if not found then
    raise exception 'Участник не найден';
  end if;
end;
$$;

-- Новый код приглашения (только владелец).
create or replace function public.fp_regenerate_invite_code(p_family_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
begin
  if v_uid is null then
    raise exception 'Требуется вход в аккаунт' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.fp_families f
    where f.id = p_family_id and f.owner_id = v_uid
  ) then
    raise exception 'Менять код приглашения может только создатель семьи';
  end if;

  v_code := public.fp_generate_unique_invite_code();

  update public.fp_families f
  set invite_code = v_code
  where f.id = p_family_id;

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Триггеры
-- ---------------------------------------------------------------------------

-- Новый пользователь Supabase Auth → строка профиля планов.
create or replace function public.fp_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Участник'
  );

  insert into public.fp_profiles (user_id, display_name)
  values (new.id, left(btrim(v_name), 60))
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists fp_on_auth_user_created on auth.users;
create trigger fp_on_auth_user_created
  after insert on auth.users
  for each row execute function public.fp_handle_new_user();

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
-- 8. Права и RLS
-- ---------------------------------------------------------------------------

alter table public.fp_profiles enable row level security;
alter table public.fp_families enable row level security;
alter table public.fp_members enable row level security;
alter table public.fp_plans enable row level security;
alter table public.fp_plan_messages enable row level security;
alter table public.fp_general_messages enable row level security;

revoke all on table public.fp_profiles from anon, authenticated;
revoke all on table public.fp_families from anon, authenticated;
revoke all on table public.fp_members from anon, authenticated;
revoke all on table public.fp_plans from anon, authenticated;
revoke all on table public.fp_plan_messages from anon, authenticated;
revoke all on table public.fp_general_messages from anon, authenticated;

grant select, insert, update on table public.fp_profiles to authenticated;

grant select on table public.fp_families to authenticated;
grant update (name) on table public.fp_families to authenticated;

grant select on table public.fp_members to authenticated;

grant select, insert, update, delete on table public.fp_plans to authenticated;
grant select, insert, delete on table public.fp_plan_messages to authenticated;
grant select, insert, delete on table public.fp_general_messages to authenticated;

-- Профили: свой — читать и менять, чужие — только участникам своей семьи планов.
drop policy if exists "fp_profiles_select" on public.fp_profiles;
create policy "fp_profiles_select"
  on public.fp_profiles for select
  to authenticated
  using (user_id = (select auth.uid()) or public.fp_can_view_profile(user_id));

drop policy if exists "fp_profiles_insert" on public.fp_profiles;
create policy "fp_profiles_insert"
  on public.fp_profiles for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "fp_profiles_update" on public.fp_profiles;
create policy "fp_profiles_update"
  on public.fp_profiles for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Семьи планов: видят участники, название меняет только владелец.
drop policy if exists "fp_families_select" on public.fp_families;
create policy "fp_families_select"
  on public.fp_families for select
  to authenticated
  using (public.fp_is_member(id, (select auth.uid())));

drop policy if exists "fp_families_update" on public.fp_families;
create policy "fp_families_update"
  on public.fp_families for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Участники семьи планов: только чтение (изменения — через RPC).
drop policy if exists "fp_members_select" on public.fp_members;
create policy "fp_members_select"
  on public.fp_members for select
  to authenticated
  using (public.fp_is_member(family_id, (select auth.uid())));

-- Планы: видны участникам семьи, пока автор плана тоже в семье.
drop policy if exists "fp_plans_select" on public.fp_plans;
create policy "fp_plans_select"
  on public.fp_plans for select
  to authenticated
  using (
    public.fp_is_member(family_id, (select auth.uid()))
    and public.fp_is_member(family_id, user_id)
  );

-- Создавать и менять можно только свои планы.
drop policy if exists "fp_plans_insert" on public.fp_plans;
create policy "fp_plans_insert"
  on public.fp_plans for insert
  to authenticated
  with check (
    public.fp_is_member(family_id, (select auth.uid()))
    and user_id = (select auth.uid())
  );

drop policy if exists "fp_plans_update" on public.fp_plans;
create policy "fp_plans_update"
  on public.fp_plans for update
  to authenticated
  using (
    public.fp_is_member(family_id, (select auth.uid()))
    and user_id = (select auth.uid())
  )
  with check (
    public.fp_is_member(family_id, (select auth.uid()))
    and user_id = (select auth.uid())
  );

drop policy if exists "fp_plans_delete" on public.fp_plans;
create policy "fp_plans_delete"
  on public.fp_plans for delete
  to authenticated
  using (
    public.fp_is_member(family_id, (select auth.uid()))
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

-- Общий чат семьи планов.
drop policy if exists "fp_general_messages_select" on public.fp_general_messages;
create policy "fp_general_messages_select"
  on public.fp_general_messages for select
  to authenticated
  using (public.fp_is_member(family_id, (select auth.uid())));

drop policy if exists "fp_general_messages_insert" on public.fp_general_messages;
create policy "fp_general_messages_insert"
  on public.fp_general_messages for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.fp_is_member(family_id, (select auth.uid()))
  );

drop policy if exists "fp_general_messages_delete" on public.fp_general_messages;
create policy "fp_general_messages_delete"
  on public.fp_general_messages for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and public.fp_is_member(family_id, (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- 9. Права на функции
-- ---------------------------------------------------------------------------

revoke all on function public.fp_generate_invite_code() from public, anon, authenticated;
revoke all on function public.fp_generate_unique_invite_code() from public, anon, authenticated;
revoke all on function public.fp_ensure_profile_row(uuid) from public, anon, authenticated;
revoke all on function public.fp_handle_new_user() from public, anon, authenticated;
revoke all on function public.fp_plans_before_update() from public, anon, authenticated;

revoke all on function public.fp_is_member(uuid, uuid) from public, anon;
revoke all on function public.fp_shares_family(uuid) from public, anon;
revoke all on function public.fp_can_view_profile(uuid) from public, anon;
revoke all on function public.fp_can_access_plan(uuid) from public, anon;
revoke all on function public.fp_ensure_profile() from public, anon;
revoke all on function public.fp_create_family(text) from public, anon;
revoke all on function public.fp_join_family(text) from public, anon;
revoke all on function public.fp_leave_family(uuid) from public, anon;
revoke all on function public.fp_remove_member(uuid, uuid) from public, anon;
revoke all on function public.fp_regenerate_invite_code(uuid) from public, anon;

grant execute on function public.fp_is_member(uuid, uuid) to authenticated;
grant execute on function public.fp_shares_family(uuid) to authenticated;
grant execute on function public.fp_can_view_profile(uuid) to authenticated;
grant execute on function public.fp_can_access_plan(uuid) to authenticated;
grant execute on function public.fp_ensure_profile() to authenticated;
grant execute on function public.fp_create_family(text) to authenticated;
grant execute on function public.fp_join_family(text) to authenticated;
grant execute on function public.fp_leave_family(uuid) to authenticated;
grant execute on function public.fp_remove_member(uuid, uuid) to authenticated;
grant execute on function public.fp_regenerate_invite_code(uuid) to authenticated;
