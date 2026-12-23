-- =============================================================================
-- Barber App — Datos de prueba (Seed)
-- =============================================================================
-- Ejecutar DESPUÉS de supabase/schema.sql en el SQL Editor de Supabase.
--
-- Cuentas de barbero de prueba creadas en auth.users:
--   1) carlos@aureliobarber.com   | Contraseña: Barbero2026!
--   2) mateo@aureliobarber.com    | Contraseña: Barbero2026!
--   3) diego@aureliobarber.com    | Contraseña: Barbero2026!
--
-- IMPORTANTE: Cambia estas contraseñas antes de pasar a producción.
-- =============================================================================

-- 1. Configuración inicial (singleton id = 1)
insert into public.settings (
  id,
  exchange_rate,
  pago_movil_bank,
  pago_movil_phone,
  pago_movil_id,
  whatsapp_number
)
values (
  1,
  54.50,
  'Banesco (0134)',
  '0414-5550192',
  'V-26481920',
  '584145550192'
)
on conflict (id) do nothing;

-- 2. Tres barberos de ejemplo vinculados a auth.users
do $$
declare
  v_carlos uuid := '11111111-1111-4111-8111-111111111101';
  v_mateo  uuid := '11111111-1111-4111-8111-111111111102';
  v_diego  uuid := '11111111-1111-4111-8111-111111111103';
  v_users  jsonb := jsonb_build_array(
    jsonb_build_object(
      'id', v_carlos,
      'email', 'carlos@aureliobarber.com',
      'name', 'Carlos Mendoza',
      'specialty', 'Master Fade & Navaja Clásica',
      'avatar_url', 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=600&q=80'
    ),
    jsonb_build_object(
      'id', v_mateo,
      'email', 'mateo@aureliobarber.com',
      'name', 'Mateo Rojas',
      'specialty', 'Barba Esculpida & Ritual Toalla Caliente',
      'avatar_url', 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=600&q=80'
    ),
    jsonb_build_object(
      'id', v_diego,
      'email', 'diego@aureliobarber.com',
      'name', 'Diego Salazar',
      'specialty', 'Cortes Modernos, Textura & Diseño',
      'avatar_url', 'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=600&q=80'
    )
  );
  u jsonb;
begin
  for u in select * from jsonb_array_elements(v_users)
  loop
    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      (u->>'id')::uuid,
      'authenticated',
      'authenticated',
      u->>'email',
      crypt('Barbero2026!', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('name', u->>'name'),
      now(),
      now(),
      '',
      '',
      '',
      ''
    )
    on conflict (id) do nothing;

    insert into auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    values (
      (u->>'id')::uuid,
      (u->>'id')::uuid,
      u->>'email',
      jsonb_build_object('sub', u->>'id', 'email', u->>'email'),
      'email',
      now(),
      now(),
      now()
    )
    on conflict do nothing;

    insert into public.barbers (id, name, specialty, avatar_url, is_active)
    values (
      (u->>'id')::uuid,
      u->>'name',
      u->>'specialty',
      u->>'avatar_url',
      true
    )
    on conflict (id) do nothing;
  end loop;
end $$;

-- 3. Cuatro servicios típicos
insert into public.services (id, name, duration_minutes, price_usd, is_active)
values
  ('22222222-2222-4222-8222-222222222201', 'Corte Clásico o Fade', 45, 10.00, true),
  ('22222222-2222-4222-8222-222222222202', 'Perfilado & Ritual de Barba', 30, 7.00, true),
  ('22222222-2222-4222-8222-222222222203', 'Combo Corte + Barba VIP', 60, 15.00, true),
  ('22222222-2222-4222-8222-222222222204', 'Diseño de Cejas & Limpieza Facial', 30, 8.00, true)
on conflict (id) do nothing;
