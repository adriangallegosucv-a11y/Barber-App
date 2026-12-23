-- =============================================================================
-- Barber App — Esquema PostgreSQL y Políticas RLS para Supabase
-- =============================================================================
-- Ejecutar este archivo primero en el SQL Editor de Supabase.
-- Luego ejecutar supabase/seed.sql para cargar datos de prueba.
-- =============================================================================

-- Extensiones necesarias
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- -----------------------------------------------------------------------------
-- 1. Tabla: settings (singleton id = 1)
-- -----------------------------------------------------------------------------
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  exchange_rate numeric(12, 2) not null check (exchange_rate > 0),
  pago_movil_bank text not null default '',
  pago_movil_phone text not null default '',
  pago_movil_id text not null default '',
  whatsapp_number text not null default '',
  invite_code text not null default 'BARBER2026',
  updated_at timestamptz not null default now()
);

-- Migración segura si la tabla settings ya existía previamente sin invite_code
alter table public.settings
  add column if not exists invite_code text not null default 'BARBER2026';

-- -----------------------------------------------------------------------------
-- 2. Tabla: barbers (vinculada a auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.barbers (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  specialty text not null default '',
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. Tabla: services
-- -----------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  duration_minutes integer not null check (duration_minutes > 0 and duration_minutes <= 360),
  price_usd numeric(10, 2) not null check (price_usd >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. Tabla: blocked_slots
-- -----------------------------------------------------------------------------
create table if not exists public.blocked_slots (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references public.barbers(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  reason text default '',
  created_at timestamptz not null default now(),
  constraint blocked_slots_valid_time check (end_time > start_time)
);

create index if not exists idx_blocked_slots_barber_date
  on public.blocked_slots (barber_id, date);

-- -----------------------------------------------------------------------------
-- 5. Tabla: appointments
-- -----------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references public.barbers(id) on delete restrict,
  service_id uuid not null references public.services(id) on delete restrict,
  client_name text not null check (char_length(trim(client_name)) >= 2),
  client_phone text not null check (char_length(trim(client_phone)) >= 7),
  date date not null,
  start_time time not null,
  end_time time not null,
  payment_method text not null check (payment_method in ('divisa', 'pago_movil')),
  payment_reference text,
  amount_usd numeric(10, 2) not null check (amount_usd >= 0),
  amount_bs numeric(14, 2),
  status text not null default 'pendiente'
    check (status in ('pendiente', 'confirmada', 'completada', 'cancelada')),
  created_at timestamptz not null default now(),

  constraint appointments_valid_time check (end_time > start_time),
  constraint appointments_payment_reference_check check (
    (payment_method = 'divisa' and payment_reference is null)
    or (
      payment_method = 'pago_movil'
      and payment_reference is not null
      and payment_reference ~ '^[0-9]{6}$'
    )
  ),
  -- Garantía atómica anti-solapamiento a nivel de motor PostgreSQL:
  -- Impide insertar o actualizar dos citas activas ('pendiente' o 'confirmada')
  -- del mismo barbero cuyos rangos [start_time, end_time) se solapen.
  constraint no_overlapping_active_appointments
    exclude using gist (
      barber_id with =,
      tsrange((date + start_time), (date + end_time), '[)') with &&
    )
    where (status in ('pendiente', 'confirmada'))
);

create index if not exists idx_appointments_barber_date_status
  on public.appointments (barber_id, date, status);

-- -----------------------------------------------------------------------------
-- 6. Funciones auxiliares y triggers de integridad
-- -----------------------------------------------------------------------------

-- Actualiza settings.updated_at automáticamente
create or replace function public.set_settings_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_settings_updated_at on public.settings;
create trigger trg_settings_updated_at
  before update on public.settings
  for each row
  execute function public.set_settings_updated_at();

-- Valida citas en el servidor: calcula end_time, amount_usd y amount_bs reales,
-- impide manipular status desde reservas públicas, verifica bloqueos y solapamientos.
create or replace function public.enforce_appointment_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duration integer;
  v_price_usd numeric(10, 2);
  v_exchange_rate numeric(12, 2);
  v_barber_active boolean;
  v_start_minutes integer;
  v_end_minutes integer;
begin
  new.client_name := trim(new.client_name);
  new.client_phone := trim(new.client_phone);

  if tg_op = 'INSERT' then
    -- Verificar barbero activo
    select is_active into v_barber_active
    from public.barbers
    where id = new.barber_id;

    if v_barber_active is not true then
      raise exception 'El barbero seleccionado no está disponible.' using errcode = 'P0001';
    end if;

    -- Obtener duración y precio autoritativos del servicio
    select duration_minutes, price_usd
      into v_duration, v_price_usd
    from public.services
    where id = new.service_id and is_active = true;

    if v_duration is null then
      raise exception 'El servicio seleccionado no está disponible.' using errcode = 'P0001';
    end if;

    v_start_minutes := extract(hour from new.start_time)::int * 60
                     + extract(minute from new.start_time)::int;
    v_end_minutes := v_start_minutes + v_duration;

    if v_end_minutes >= 24 * 60 then
      raise exception 'La hora seleccionada excede el cierre de la jornada.' using errcode = 'P0001';
    end if;

    new.end_time := (new.start_time + make_interval(mins => v_duration))::time;
    new.amount_usd := v_price_usd;

    if new.payment_method = 'pago_movil' then
      select exchange_rate into v_exchange_rate
      from public.settings
      where id = 1;

      if v_exchange_rate is null or v_exchange_rate <= 0 then
        raise exception 'La tasa de cambio no está configurada.' using errcode = 'P0001';
      end if;

      new.payment_reference := trim(coalesce(new.payment_reference, ''));
      if new.payment_reference !~ '^[0-9]{6}$' then
        raise exception 'Ingresa exactamente los últimos 6 dígitos de la referencia bancaria.'
          using errcode = 'P0001';
      end if;

      new.amount_bs := round(v_price_usd * v_exchange_rate, 2);
    else
      new.payment_reference := null;
      new.amount_bs := null;
    end if;

    -- Si la reserva proviene del público (o no es el dueño), siempre entra como 'pendiente'
    if auth.uid() is distinct from new.barber_id then
      new.status := 'pendiente';
    end if;
  end if;

  -- Validar disponibilidad contra bloqueos y otras citas activas
  if new.status in ('pendiente', 'confirmada') then
    if exists (
      select 1
      from public.blocked_slots b
      where b.barber_id = new.barber_id
        and b.date = new.date
        and b.start_time < new.end_time
        and b.end_time > new.start_time
    ) then
      raise exception 'Este horario está bloqueado por el barbero. Por favor elige otro.'
        using errcode = 'P0001';
    end if;

    if exists (
      select 1
      from public.appointments a
      where a.barber_id = new.barber_id
        and a.date = new.date
        and a.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
        and a.status in ('pendiente', 'confirmada')
        and a.start_time < new.end_time
        and a.end_time > new.start_time
    ) then
      raise exception 'El horario seleccionado ya fue reservado. Por favor elige otra hora.'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_appointment_rules on public.appointments;
create trigger trg_enforce_appointment_rules
  before insert or update on public.appointments
  for each row
  execute function public.enforce_appointment_rules();

-- -----------------------------------------------------------------------------
-- 7. Función RPC Pública (privacidad estricta)
-- -----------------------------------------------------------------------------
-- Devuelve ÚNICAMENTE start_time y end_time de citas no canceladas y bloqueos,
-- sin exponer nombres, teléfonos ni referencias de clientes.
create or replace function public.get_occupied_slots(
  p_barber_id uuid,
  p_date date
)
returns table (
  start_time time,
  end_time time
)
language sql
stable
security definer
set search_path = public
as $$
  select a.start_time, a.end_time
  from public.appointments a
  where a.barber_id = p_barber_id
    and a.date = p_date
    and a.status <> 'cancelada'

  union all

  select b.start_time, b.end_time
  from public.blocked_slots b
  where b.barber_id = p_barber_id
    and b.date = p_date

  order by start_time asc;
$$;

revoke all on function public.get_occupied_slots(uuid, date) from public;
grant execute on function public.get_occupied_slots(uuid, date) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7b. Función RPC para auto-registro seguro de barberos
-- -----------------------------------------------------------------------------
-- Valida que el usuario esté autenticado y que p_invite_code coincida con
-- settings.invite_code antes de crear su perfil en public.barbers.
create or replace function public.register_barber_profile(
  p_name text,
  p_specialty text,
  p_invite_code text
)
returns public.barbers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_expected_code text;
  v_profile public.barbers;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión para completar tu registro de barbero.'
      using errcode = 'P0001';
  end if;

  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Por favor ingresa tu nombre completo.'
      using errcode = 'P0001';
  end if;

  select invite_code into v_expected_code
  from public.settings
  where id = 1;

  if v_expected_code is null
     or upper(trim(coalesce(p_invite_code, ''))) <> upper(trim(v_expected_code)) then
    raise exception 'Código de barbería inválido'
      using errcode = 'P0001';
  end if;

  insert into public.barbers (id, name, specialty, avatar_url, is_active)
  values (
    v_uid,
    trim(p_name),
    trim(coalesce(p_specialty, '')),
    'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=600&q=80',
    true
  )
  on conflict (id) do update
    set name = excluded.name,
        specialty = excluded.specialty,
        is_active = true
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.register_barber_profile(text, text, text) from public;
grant execute on function public.register_barber_profile(text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 7c. Validación previa del código de invitación (anon + authenticated)
-- -----------------------------------------------------------------------------
create or replace function public.check_invite_code(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.settings s
    where s.id = 1
      and upper(trim(coalesce(p_code, ''))) = upper(trim(s.invite_code))
      and char_length(trim(s.invite_code)) > 0
  );
$$;

revoke all on function public.check_invite_code(text) from public;
grant execute on function public.check_invite_code(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7d. Creación automática del perfil al confirmar el correo / primer login
-- -----------------------------------------------------------------------------
create or replace function public.handle_confirmed_barber_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expected_code text;
  v_user_code text;
  v_name text;
  v_specialty text;
begin
  if new.email_confirmed_at is null then
    return new;
  end if;

  v_name := trim(coalesce(new.raw_user_meta_data->>'name', ''));
  v_specialty := trim(coalesce(new.raw_user_meta_data->>'specialty', ''));
  v_user_code := trim(coalesce(new.raw_user_meta_data->>'invite_code', ''));

  if char_length(v_name) < 2 then
    return new;
  end if;

  select invite_code into v_expected_code
  from public.settings
  where id = 1;

  if v_expected_code is null
     or upper(v_user_code) <> upper(trim(v_expected_code)) then
    return new;
  end if;

  insert into public.barbers (id, name, specialty, avatar_url, is_active)
  values (
    new.id,
    v_name,
    v_specialty,
    'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=600&q=80',
    true
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_confirmed_barber on auth.users;
create trigger on_auth_user_confirmed_barber
  after insert or update of email_confirmed_at on auth.users
  for each row
  when (new.email_confirmed_at is not null)
  execute function public.handle_confirmed_barber_user();

-- Respaldo RPC al iniciar sesión por primera vez: crea el perfil desde
-- auth.users.raw_user_meta_data si el usuario ya confirmó su correo.
create or replace function public.ensure_barber_profile()
returns public.barbers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.barbers;
  v_confirmed_at timestamptz;
  v_meta jsonb;
  v_expected_code text;
  v_name text;
  v_specialty text;
  v_user_code text;
begin
  if v_uid is null then
    return null;
  end if;

  select * into v_existing
  from public.barbers
  where id = v_uid;

  if v_existing.id is not null then
    return v_existing;
  end if;

  select email_confirmed_at, raw_user_meta_data
    into v_confirmed_at, v_meta
  from auth.users
  where id = v_uid;

  if v_confirmed_at is null or v_meta is null then
    return null;
  end if;

  v_name := trim(coalesce(v_meta->>'name', ''));
  v_specialty := trim(coalesce(v_meta->>'specialty', ''));
  v_user_code := trim(coalesce(v_meta->>'invite_code', ''));

  if char_length(v_name) < 2 then
    return null;
  end if;

  select invite_code into v_expected_code
  from public.settings
  where id = 1;

  if v_expected_code is null
     or upper(v_user_code) <> upper(trim(v_expected_code)) then
    return null;
  end if;

  insert into public.barbers (id, name, specialty, avatar_url, is_active)
  values (
    v_uid,
    v_name,
    v_specialty,
    'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=600&q=80',
    true
  )
  on conflict (id) do nothing
  returning * into v_existing;

  if v_existing.id is null then
    select * into v_existing from public.barbers where id = v_uid;
  end if;

  return v_existing;
end;
$$;

revoke all on function public.ensure_barber_profile() from public;
grant execute on function public.ensure_barber_profile() to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Permisos base (GRANT) + Row Level Security (RLS)
-- -----------------------------------------------------------------------------
-- Importante: las políticas RLS filtran filas, pero PostgreSQL además requiere
-- permisos explícitos a nivel de tabla para los roles anon y authenticated.
grant usage on schema public to anon, authenticated;

-- En settings, anon solo puede leer columnas públicas (oculta invite_code al público)
revoke select on public.settings from anon;
grant select (id, exchange_rate, pago_movil_bank, pago_movil_phone, pago_movil_id, whatsapp_number, updated_at)
  on public.settings to anon;
grant select on public.settings to authenticated;
grant insert, update on public.settings to authenticated;

grant select on public.barbers to anon, authenticated;
grant insert, update on public.barbers to authenticated;

grant select on public.services to anon, authenticated;
grant insert, update, delete on public.services to authenticated;

grant select on public.blocked_slots to anon, authenticated;
grant insert, update, delete on public.blocked_slots to authenticated;

grant insert on public.appointments to anon, authenticated;
grant select, update, delete on public.appointments to authenticated;

alter table public.settings enable row level security;
alter table public.barbers enable row level security;
alter table public.services enable row level security;
alter table public.blocked_slots enable row level security;
alter table public.appointments enable row level security;

-- SETTINGS: lectura pública, escritura solo usuarios autenticados
drop policy if exists "settings_public_read" on public.settings;
create policy "settings_public_read"
  on public.settings for select
  to anon, authenticated
  using (true);

drop policy if exists "settings_auth_insert" on public.settings;
create policy "settings_auth_insert"
  on public.settings for insert
  to authenticated
  with check (id = 1);

drop policy if exists "settings_auth_update" on public.settings;
create policy "settings_auth_update"
  on public.settings for update
  to authenticated
  using (id = 1)
  with check (id = 1);

-- BARBERS: lectura pública, cada barbero edita únicamente su propio perfil
drop policy if exists "barbers_public_read" on public.barbers;
create policy "barbers_public_read"
  on public.barbers for select
  to anon, authenticated
  using (true);

drop policy if exists "barbers_self_insert" on public.barbers;
create policy "barbers_self_insert"
  on public.barbers for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "barbers_self_update" on public.barbers;
create policy "barbers_self_update"
  on public.barbers for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- SERVICES: lectura pública, escritura solo usuarios autenticados
drop policy if exists "services_public_read" on public.services;
create policy "services_public_read"
  on public.services for select
  to anon, authenticated
  using (true);

drop policy if exists "services_auth_insert" on public.services;
create policy "services_auth_insert"
  on public.services for insert
  to authenticated
  with check (true);

drop policy if exists "services_auth_update" on public.services;
create policy "services_auth_update"
  on public.services for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "services_auth_delete" on public.services;
create policy "services_auth_delete"
  on public.services for delete
  to authenticated
  using (true);

-- BLOCKED_SLOTS: lectura pública, escritura solo dueño del registro
drop policy if exists "blocked_slots_public_read" on public.blocked_slots;
create policy "blocked_slots_public_read"
  on public.blocked_slots for select
  to anon, authenticated
  using (true);

drop policy if exists "blocked_slots_owner_insert" on public.blocked_slots;
create policy "blocked_slots_owner_insert"
  on public.blocked_slots for insert
  to authenticated
  with check (auth.uid() = barber_id);

drop policy if exists "blocked_slots_owner_update" on public.blocked_slots;
create policy "blocked_slots_owner_update"
  on public.blocked_slots for update
  to authenticated
  using (auth.uid() = barber_id)
  with check (auth.uid() = barber_id);

drop policy if exists "blocked_slots_owner_delete" on public.blocked_slots;
create policy "blocked_slots_owner_delete"
  on public.blocked_slots for delete
  to authenticated
  using (auth.uid() = barber_id);

-- APPOINTMENTS:
--   - INSERT público (para agendar sin cuenta).
--   - SELECT, UPDATE y DELETE EXCLUSIVAMENTE al barbero dueño (barber_id = auth.uid()).
drop policy if exists "appointments_public_insert" on public.appointments;
create policy "appointments_public_insert"
  on public.appointments for insert
  to anon, authenticated
  with check (
    status = 'pendiente'
    and char_length(trim(client_name)) >= 2
    and char_length(trim(client_phone)) >= 7
    and (
      (payment_method = 'divisa' and payment_reference is null)
      or (
        payment_method = 'pago_movil'
        and payment_reference is not null
        and payment_reference ~ '^[0-9]{6}$'
      )
    )
  );

drop policy if exists "appointments_owner_select" on public.appointments;
create policy "appointments_owner_select"
  on public.appointments for select
  to authenticated
  using (barber_id = auth.uid());

drop policy if exists "appointments_owner_update" on public.appointments;
create policy "appointments_owner_update"
  on public.appointments for update
  to authenticated
  using (barber_id = auth.uid())
  with check (barber_id = auth.uid());

drop policy if exists "appointments_owner_delete" on public.appointments;
create policy "appointments_owner_delete"
  on public.appointments for delete
  to authenticated
  using (barber_id = auth.uid());
