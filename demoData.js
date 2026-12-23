// Datos de respaldo mostrados únicamente cuando .env aún no tiene credenciales de Supabase.
// Una vez configurado VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY, la app usa Supabase en vivo.

export const DEMO_SETTINGS = {
  id: 1,
  exchange_rate: 54.5,
  pago_movil_bank: 'Banesco (0134)',
  pago_movil_phone: '0414-5550192',
  pago_movil_id: 'V-26481920',
  whatsapp_number: '584145550192',
};

export const DEMO_BARBERS = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    name: 'Carlos Mendoza',
    specialty: 'Master Fade & Navaja Clásica',
    avatar_url:
      'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=600&q=80',
    is_active: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    name: 'Mateo Rojas',
    specialty: 'Barba Esculpida & Ritual Toalla Caliente',
    avatar_url:
      'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=600&q=80',
    is_active: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    name: 'Diego Salazar',
    specialty: 'Cortes Modernos, Textura & Diseño',
    avatar_url:
      'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=600&q=80',
    is_active: true,
  },
];

export const DEMO_SERVICES = [
  {
    id: '22222222-2222-4222-8222-222222222201',
    name: 'Corte Clásico o Fade',
    duration_minutes: 45,
    price_usd: 10.0,
    is_active: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222202',
    name: 'Perfilado & Ritual de Barba',
    duration_minutes: 30,
    price_usd: 7.0,
    is_active: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222203',
    name: 'Combo Corte + Barba VIP',
    duration_minutes: 60,
    price_usd: 15.0,
    is_active: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222204',
    name: 'Diseño de Cejas & Limpieza Facial',
    duration_minutes: 30,
    price_usd: 8.0,
    is_active: true,
  },
];
