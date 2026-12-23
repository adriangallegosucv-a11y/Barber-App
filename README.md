# Barber App — Web App

Aplicación web moderna, oscura y *mobile-first* para gestión y reserva de citas de barbería, conectada a **Supabase** (PostgreSQL + Supabase Auth + RLS).

## Estructura principal

- `/` — **Vista pública de clientes**: flujo en 5 pasos (barbero → servicio con USD/Bs → fecha 15 días + horarios libres → datos y pago Divisa o Pago Móvil con copia rápida → confirmación y WhatsApp).
- `/barbero` — **Panel privado de barberos**: login y auto-registro con código secreto (`invite_code`), 3 métricas personales (atendidos hoy, atendidos en el mes y pendientes por confirmar), filtros de citas por fecha/estado, acciones rápidas (`Confirmar`, `Completar`, `Cancelar`), botón rápido a WhatsApp del cliente, referencia de Pago Móvil destacada, modal para bloquear horarios/días libres y pestaña de ajustes (tasa del día, sincronización BCV, datos Pago Móvil, código de invitación, servicios y perfil).
- `supabase/schema.sql` — Tablas, políticas RLS, función RPC `get_occupied_slots` y garantía anti-solapamiento con `EXCLUDE USING gist` + trigger servidor.
- `supabase/seed.sql` — Configuración inicial, 3 barberos vinculados a `auth.users` y 4 servicios de ejemplo.

## Configuración paso a paso

### 1. Base de datos en Supabase
1. Crea un proyecto en [supabase.com](https://supabase.com).
2. Ve a **SQL Editor** y ejecuta primero el contenido completo de `supabase/schema.sql`.
3. Luego ejecuta `supabase/seed.sql` para cargar la configuración inicial, 4 servicios y 3 cuentas de barbero de prueba:
   - `carlos@aureliobarber.com` / `Barbero2026!`
   - `mateo@aureliobarber.com` / `Barbero2026!`
   - `diego@aureliobarber.com` / `Barbero2026!`

> **Seguridad:** cambia las contraseñas de prueba antes de publicar en producción.

### 2. Variables de entorno
Copia `.env.example` como `.env` y coloca las credenciales de tu proyecto (**Project Settings → API**):

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-publica-anon
```

### 3. Ejecutar localmente
Requiere **Node.js 18+** (en Windows puedes instalarlo con `winget install OpenJS.NodeJS.LTS`):

```bash
npm install
npm run dev
```

Abre `http://localhost:5173` para la vista de clientes y `http://localhost:5173/barbero` para el panel de barberos.

### 4. Build de producción
```bash
npm run build
```

> Si despliegas en Vercel o Netlify, recuerda configurar el rewrite SPA hacia `index.html` para que la ruta `/barbero` funcione al recargar.
