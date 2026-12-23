import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Calendar,
  CalendarOff,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  MessageCircle,
  RefreshCw,
  Settings,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';
import StatusBadge from '../components/StatusBadge';
import BlockSlotModal from '../components/barber/BlockSlotModal';
import SettingsTab from '../components/barber/SettingsTab';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  addDays,
  buildClientWhatsAppUrl,
  formatBs,
  formatRate,
  formatShortDate,
  formatTime12h,
  formatUsd,
  toLocalDateString,
} from '../lib/format';

const STATUS_FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'pendiente', label: 'Pendiente' },
  { id: 'confirmada', label: 'Confirmada' },
  { id: 'completada', label: 'Completada' },
  { id: 'cancelada', label: 'Cancelada' },
];

function getMonthRangeStrings() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    monthStartStr: toLocalDateString(firstDay),
    monthEndStr: toLocalDateString(lastDay),
  };
}

export default function BarberPanel() {
  const [authChecking, setAuthChecking] = useState(true);
  const [session, setSession] = useState(null);

  // Auth mode: 'login' | 'register'
  const [authMode, setAuthMode] = useState('login');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Register state
  const [regName, setRegName] = useState('');
  const [regSpecialty, setRegSpecialty] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regInviteCode, setRegInviteCode] = useState('');
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState('');

  // Completar perfil (si inició sesión sin fila en barbers, ej. tras confirmar correo o código inválido previo)
  const [completeName, setCompleteName] = useState('');
  const [completeSpecialty, setCompleteSpecialty] = useState('');
  const [completeInviteCode, setCompleteInviteCode] = useState('');
  const [completeLoading, setCompleteLoading] = useState(false);
  const [completeError, setCompleteError] = useState('');

  // Dashboard state
  const [activeTab, setActiveTab] = useState('citas'); // 'citas' | 'ajustes'
  const [barberProfile, setBarberProfile] = useState(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [settings, setSettings] = useState(null);
  const [services, setServices] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [blockedSlots, setBlockedSlots] = useState([]);
  const [metrics, setMetrics] = useState({
    servedToday: 0,
    servedMonth: 0,
    pendingTotal: 0,
  });
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [copiedRefId, setCopiedRefId] = useState(null);

  // Filtros
  const todayStr = useMemo(() => toLocalDateString(new Date()), []);
  const tomorrowStr = useMemo(() => toLocalDateString(addDays(new Date(), 1)), []);
  const weekEndStr = useMemo(() => toLocalDateString(addDays(new Date(), 6)), []);
  const { monthStartStr, monthEndStr } = useMemo(() => getMonthRangeStrings(), []);

  const [dateFilterMode, setDateFilterMode] = useState('hoy'); // 'hoy' | 'manana' | 'semana' | 'custom'
  const [customDate, setCustomDate] = useState(todayStr);
  const [statusFilter, setStatusFilter] = useState('all');

  // Modal de bloqueo
  const [blockModalOpen, setBlockModalOpen] = useState(false);

  // Suscripción a cambios de sesión Supabase Auth
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthChecking(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data?.session ?? null);
      setAuthChecking(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Carga de datos privados y métricas personales del barbero
  const loadDashboardData = useCallback(async () => {
    if (!isSupabaseConfigured || !session?.user?.id) return;
    setLoadingData(true);
    setDataError('');

    const barberId = session.user.id;

    try {
      let apptQuery = supabase
        .from('appointments')
        .select('*, service:services(name, duration_minutes)')
        .eq('barber_id', barberId)
        .order('date', { ascending: true })
        .order('start_time', { ascending: true });

      if (dateFilterMode === 'hoy') {
        apptQuery = apptQuery.eq('date', todayStr);
      } else if (dateFilterMode === 'manana') {
        apptQuery = apptQuery.eq('date', tomorrowStr);
      } else if (dateFilterMode === 'semana') {
        apptQuery = apptQuery.gte('date', todayStr).lte('date', weekEndStr);
      } else if (dateFilterMode === 'custom' && customDate) {
        apptQuery = apptQuery.eq('date', customDate);
      }

      if (statusFilter !== 'all') {
        apptQuery = apptQuery.eq('status', statusFilter);
      }

      const [
        profileRes,
        settingsRes,
        servicesRes,
        apptRes,
        blocksRes,
        servedTodayRes,
        servedMonthRes,
        pendingTotalRes,
      ] = await Promise.all([
        supabase.from('barbers').select('*').eq('id', barberId).maybeSingle(),
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('services').select('*').order('price_usd', { ascending: true }),
        apptQuery,
        supabase
          .from('blocked_slots')
          .select('*')
          .eq('barber_id', barberId)
          .gte('date', todayStr)
          .order('date', { ascending: true })
          .order('start_time', { ascending: true }),
        // Métricas individuales globales del barbero (independientes de los filtros de la lista)
        supabase
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .eq('barber_id', barberId)
          .eq('date', todayStr)
          .eq('status', 'completada'),
        supabase
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .eq('barber_id', barberId)
          .gte('date', monthStartStr)
          .lte('date', monthEndStr)
          .eq('status', 'completada'),
        supabase
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .eq('barber_id', barberId)
          .eq('status', 'pendiente'),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (settingsRes.error) throw settingsRes.error;
      if (servicesRes.error) throw servicesRes.error;
      if (apptRes.error) throw apptRes.error;
      if (blocksRes.error) throw blocksRes.error;

      let resolvedProfile = profileRes.data;

      // Si el usuario confirmó correo e inicia sesión por primera vez sin perfil aún,
      // intentamos crearlo automáticamente desde raw_user_meta_data con ensure_barber_profile.
      if (!resolvedProfile) {
        const { data: ensuredProfile, error: ensureError } = await supabase.rpc(
          'ensure_barber_profile'
        );
        if (!ensureError && ensuredProfile?.id) {
          resolvedProfile = ensuredProfile;
        }
      }

      setBarberProfile(resolvedProfile);
      setProfileLoaded(true);
      setSettings(settingsRes.data);
      setServices(servicesRes.data || []);
      setAppointments(apptRes.data || []);
      setBlockedSlots(blocksRes.data || []);
      setMetrics({
        servedToday: servedTodayRes.count ?? 0,
        servedMonth: servedMonthRes.count ?? 0,
        pendingTotal: pendingTotalRes.count ?? 0,
      });
    } catch (err) {
      setDataError(err?.message || 'Error al cargar los datos del panel.');
    } finally {
      setLoadingData(false);
    }
  }, [
    session?.user?.id,
    dateFilterMode,
    customDate,
    statusFilter,
    todayStr,
    tomorrowStr,
    weekEndStr,
    monthStartStr,
    monthEndStr,
  ]);

  useEffect(() => {
    if (session?.user?.id) {
      loadDashboardData();
    }
  }, [session?.user?.id, loadDashboardData]);

  // Iniciar sesión
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        if (error.message?.toLowerCase().includes('invalid login')) {
          throw new Error('Correo o contraseña incorrectos.');
        }
        throw error;
      }
      setPassword('');
    } catch (err) {
      setLoginError(err?.message || 'No se pudo iniciar sesión.');
    } finally {
      setLoginLoading(false);
    }
  };

  // Auto-registro de barbero con validación previa del código y confirmación por correo
  const handleRegister = async (e) => {
    e.preventDefault();
    setRegError('');
    setRegSuccess('');

    const cleanName = regName.trim();
    const cleanSpecialty = regSpecialty.trim();
    const cleanEmail = regEmail.trim();
    const cleanCode = regInviteCode.trim();

    if (cleanName.length < 2) {
      setRegError('Ingresa tu nombre completo tal como lo verán los clientes.');
      return;
    }

    if (regPassword.length < 6) {
      setRegError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (!cleanCode) {
      setRegError('Ingresa el código de la barbería.');
      return;
    }

    setRegLoading(true);

    try {
      // 1) Validar primero el código de la barbería antes de crear la cuenta en Auth
      const { data: isCodeValid, error: checkError } = await supabase.rpc('check_invite_code', {
        p_code: cleanCode,
      });

      if (checkError) {
        throw checkError;
      }

      if (isCodeValid !== true) {
        throw new Error('Código de barbería inválido. Verifica el código con el encargado.');
      }

      // 2) Crear cuenta con confirmación por correo y metadata para el trigger/RPC
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password: regPassword,
        options: {
          emailRedirectTo: `${window.location.origin}/barbero`,
          data: {
            name: cleanName,
            specialty: cleanSpecialty,
            invite_code: cleanCode,
          },
        },
      });

      if (signUpError) {
        if (signUpError.message?.toLowerCase().includes('already registered')) {
          throw new Error(
            'Este correo ya está registrado. Inicia sesión en la pestaña "Iniciar Sesión".'
          );
        }
        throw signUpError;
      }

      // Si Supabase tiene confirmación de correo desactivada y entregó sesión inmediata,
      // creamos el perfil y lo llevamos directo al panel.
      if (signUpData?.session) {
        await supabase.rpc('ensure_barber_profile');
        setRegPassword('');
        setRegInviteCode('');
        setActiveTab('citas');
        await loadDashboardData();
        return;
      }

      // Flujo principal con confirmación por correo activada
      setRegSuccess(
        '¡Registro exitoso! Revisa tu correo electrónico y haz clic en el enlace de confirmación para activar tu cuenta y entrar a tu panel.'
      );
      setRegName('');
      setRegSpecialty('');
      setRegEmail('');
      setRegPassword('');
      setRegInviteCode('');
    } catch (err) {
      setRegError(err?.message || 'No se pudo completar el registro.');
    } finally {
      setRegLoading(false);
    }
  };

  // Completar perfil si el barbero inició sesión pero aún no tiene fila en public.barbers
  const handleCompleteProfile = async (e) => {
    e.preventDefault();
    setCompleteError('');

    if (completeName.trim().length < 2) {
      setCompleteError('Ingresa tu nombre completo.');
      return;
    }

    if (!completeInviteCode.trim()) {
      setCompleteError('Ingresa el código de la barbería.');
      return;
    }

    setCompleteLoading(true);
    try {
      const { error } = await supabase.rpc('register_barber_profile', {
        p_name: completeName.trim(),
        p_specialty: completeSpecialty.trim(),
        p_invite_code: completeInviteCode.trim(),
      });

      if (error) {
        throw new Error(error.message || 'Código de barbería inválido');
      }

      await loadDashboardData();
    } catch (err) {
      setCompleteError(err?.message || 'Código de barbería inválido');
    } finally {
      setCompleteLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setBarberProfile(null);
    setProfileLoaded(false);
    setAppointments([]);
    setBlockedSlots([]);
    setMetrics({ servedToday: 0, servedMonth: 0, pendingTotal: 0 });
  };

  // Acciones rápidas sobre citas
  const updateAppointmentStatus = async (appointmentId, nextStatus) => {
    if (
      nextStatus === 'cancelada' &&
      !window.confirm('¿Seguro que deseas cancelar esta cita? El horario volverá a quedar libre.')
    ) {
      return;
    }

    setUpdatingId(appointmentId);
    try {
      const { error } = await supabase
        .from('appointments')
        .update({ status: nextStatus })
        .eq('id', appointmentId);

      if (error) throw error;
      await loadDashboardData();
    } catch (err) {
      alert(err?.message || 'No se pudo actualizar el estado de la cita.');
    } finally {
      setUpdatingId(null);
    }
  };

  const copyReference = async (id, reference) => {
    try {
      await navigator.clipboard.writeText(reference);
    } catch {
      // Fallback silencioso
    }
    setCopiedRefId(id);
    setTimeout(() => setCopiedRefId(null), 1500);
  };

  // Gestión de bloqueos
  const handleCreateBlock = async (blockPayload) => {
    const { error } = await supabase.from('blocked_slots').insert({
      barber_id: session.user.id,
      ...blockPayload,
    });
    if (error) throw error;
    await loadDashboardData();
  };

  const handleDeleteBlock = async (blockId) => {
    if (!window.confirm('¿Eliminar este bloqueo y volver a abrir el horario?')) return;
    const { error } = await supabase.from('blocked_slots').delete().eq('id', blockId);
    if (error) {
      alert(error.message || 'No se pudo eliminar el bloqueo.');
      return;
    }
    await loadDashboardData();
  };

  // Gestión de ajustes / servicios / perfil
  const handleSaveSettings = async (payload) => {
    const { error } = await supabase.from('settings').upsert({ id: 1, ...payload });
    if (error) throw error;
    setSettings((prev) => ({ ...(prev || {}), id: 1, ...payload }));
  };

  const handleCreateService = async (payload) => {
    const { error } = await supabase.from('services').insert(payload);
    if (error) throw error;
    await loadDashboardData();
  };

  const handleUpdateService = async (id, payload) => {
    const { error } = await supabase.from('services').update(payload).eq('id', id);
    if (error) throw error;
    await loadDashboardData();
  };

  const handleDeleteService = async (id) => {
    const { error } = await supabase.from('services').delete().eq('id', id);
    if (error) throw error;
    await loadDashboardData();
  };

  const handleUpdateProfile = async (payload) => {
    const { error } = await supabase
      .from('barbers')
      .update(payload)
      .eq('id', session.user.id);
    if (error) throw error;
    setBarberProfile((prev) => ({ ...(prev || {}), ...payload }));
  };

  // Estado de verificación inicial
  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-obsidian-950">
        <Loader2 className="h-7 w-7 animate-spin text-royal-500" />
      </div>
    );
  }

  // Pantalla de configuración pendiente si faltan variables .env
  if (!isSupabaseConfigured) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <div className="surface-card w-full max-w-md space-y-5 p-6 text-center sm:p-8">
          <div className="flex justify-center">
            <BrandMark />
          </div>
          <div className="rounded-xl border border-barber-600/35 bg-barber-600/10 p-4 text-left text-xs leading-relaxed text-barber-200">
            <p className="font-semibold text-barber-200">Supabase no está configurado aún</p>
            <p className="mt-1.5">
              Para iniciar sesión en el panel privado de barberos, crea un archivo{' '}
              <code className="rounded bg-black/30 px-1">.env</code> con{' '}
              <code className="rounded bg-black/30 px-1">VITE_SUPABASE_URL</code> y{' '}
              <code className="rounded bg-black/30 px-1">VITE_SUPABASE_ANON_KEY</code>, y ejecuta{' '}
              <code className="rounded bg-black/30 px-1">supabase/schema.sql</code> y{' '}
              <code className="rounded bg-black/30 px-1">supabase/seed.sql</code> en tu proyecto.
            </p>
          </div>
          <Link to="/" className="ghost-btn w-full">
            <ArrowLeft className="h-4 w-4" />
            Volver a la vista pública
          </Link>
        </div>
      </div>
    );
  }

  // Pantalla de acceso dedicada exclusivamente al equipo (/barbero)
  if (!session) {
    return (
      <div className="flex min-h-screen flex-col">
        <div className="barber-stripe" />

        {/* Enlace superior claro para volver a clientes */}
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 pt-5 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-obsidian-700/80 bg-obsidian-900/80 px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-royal-500/60 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-royal-400" />
            Volver a vista de clientes
          </Link>
          <span className="hidden items-center gap-1.5 rounded-full border border-barber-600/35 bg-barber-600/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-barber-300 sm:inline-flex">
            Área del Equipo
          </span>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
          <div className="w-full max-w-md animate-fade-up">
            <div className="mb-7 flex flex-col items-center text-center">
              <BrandMark size="large" stacked />
              <h1 className="mt-5 font-display text-2xl font-semibold text-white">
                Portal de Barberos
              </h1>
              <p className="mt-1.5 text-xs text-zinc-400">
                Acceso privado para gestionar tus citas pendientes, clientes y disponibilidad.
              </p>
            </div>

            <div className="surface-card overflow-hidden p-5 sm:p-6">
              {/* Pestañas claras: Iniciar Sesión / Registrarme como Barbero */}
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-obsidian-700 bg-obsidian-950/90 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setRegError('');
                    setRegSuccess('');
                  }}
                  className={`rounded-lg px-2 py-2.5 text-xs font-semibold transition-all ${
                    authMode === 'login'
                      ? 'bg-royal-500 text-white shadow-[0_4px_14px_-4px_rgba(37,99,235,0.75)]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Iniciar Sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setLoginError('');
                  }}
                  className={`rounded-lg px-2 py-2.5 text-xs font-semibold transition-all ${
                    authMode === 'register'
                      ? 'bg-royal-500 text-white shadow-[0_4px_14px_-4px_rgba(37,99,235,0.75)]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Registrarme como Barbero
                </button>
              </div>

            {authMode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Correo electrónico
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="carlos@aureliobarber.com"
                    className="dark-input"
                  />
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Contraseña
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="dark-input"
                  />
                </div>

                {loginError && (
                  <div className="flex items-start gap-2 rounded-xl border border-barber-600/40 bg-barber-600/10 px-3.5 py-2.5 text-xs text-barber-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-barber-500" />
                    <span>{loginError}</span>
                  </div>
                )}

                <button type="submit" disabled={loginLoading} className="royal-btn w-full">
                  {loginLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Ingresando...
                    </>
                  ) : (
                    'Entrar al panel'
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="regName"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Nombre completo *
                  </label>
                  <input
                    id="regName"
                    type="text"
                    required
                    autoComplete="name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Ej. Andrés Morales"
                    className="dark-input"
                  />
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Así aparecerás en la lista pública para los clientes.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="regSpecialty"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Especialidad *
                  </label>
                  <input
                    id="regSpecialty"
                    type="text"
                    required
                    value={regSpecialty}
                    onChange={(e) => setRegSpecialty(e.target.value)}
                    placeholder="Ej. Degradados, Barba, Corte Clásico"
                    className="dark-input"
                  />
                </div>

                <div>
                  <label
                    htmlFor="regEmail"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Correo personal *
                  </label>
                  <input
                    id="regEmail"
                    type="email"
                    required
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="tucorreo@gmail.com"
                    className="dark-input"
                  />
                </div>

                <div>
                  <label
                    htmlFor="regPassword"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Contraseña (mínimo 6 caracteres) *
                  </label>
                  <input
                    id="regPassword"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="dark-input"
                  />
                </div>

                <div>
                  <label
                    htmlFor="regInviteCode"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-royal-200"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-royal-500" />
                    Código de la Barbería *
                  </label>
                  <input
                    id="regInviteCode"
                    type="text"
                    required
                    value={regInviteCode}
                    onChange={(e) => setRegInviteCode(e.target.value)}
                    placeholder="Código secreto del local"
                    className="dark-input font-mono uppercase tracking-widest"
                  />
                </div>

                {regError && (
                  <div className="flex items-start gap-2 rounded-xl border border-barber-600/40 bg-barber-600/10 px-3.5 py-2.5 text-xs text-barber-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-barber-500" />
                    <span>{regError}</span>
                  </div>
                )}

                {regSuccess && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{regSuccess}</span>
                  </div>
                )}

                <button type="submit" disabled={regLoading} className="royal-btn w-full">
                  {regLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creando tu perfil...
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" />
                      Crear cuenta
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
        </div>
      </div>
    );
  }

  // Si inició sesión pero aún no tiene perfil en public.barbers (ej. confirmación de correo o reintento de código)
  if (profileLoaded && !barberProfile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-6 flex flex-col items-center text-center">
            <BrandMark />
            <h1 className="mt-5 font-display text-2xl font-semibold text-zinc-50">
              Completa tu perfil de barbero
            </h1>
            <p className="mt-1.5 text-xs text-zinc-400">
              Sesión iniciada como <span className="text-zinc-200">{session.user.email}</span>.
              Ingresa tus datos y el código del local para aparecer en la agenda.
            </p>
          </div>

          <form onSubmit={handleCompleteProfile} className="surface-card space-y-4 p-6">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Nombre completo *
              </label>
              <input
                type="text"
                required
                value={completeName}
                onChange={(e) => setCompleteName(e.target.value)}
                placeholder="Ej. Andrés Morales"
                className="dark-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Especialidad *
              </label>
              <input
                type="text"
                required
                value={completeSpecialty}
                onChange={(e) => setCompleteSpecialty(e.target.value)}
                placeholder="Ej. Degradados, Barba, Corte Clásico"
                className="dark-input"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-royal-200">
                <KeyRound className="h-3.5 w-3.5 text-royal-500" />
                Código de la Barbería *
              </label>
              <input
                type="text"
                required
                value={completeInviteCode}
                onChange={(e) => setCompleteInviteCode(e.target.value)}
                placeholder="Código secreto del local"
                className="dark-input font-mono uppercase tracking-widest"
              />
            </div>

            {completeError && (
              <div className="flex items-start gap-2 rounded-xl border border-barber-600/40 bg-barber-600/10 px-3.5 py-2.5 text-xs text-barber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-barber-500" />
                <span>{completeError}</span>
              </div>
            )}

            <button type="submit" disabled={completeLoading} className="royal-btn w-full">
              {completeLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Validando código...
                </>
              ) : (
                'Activar mi panel'
              )}
            </button>

            <button type="button" onClick={handleLogout} className="ghost-btn w-full">
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Dashboard autenticado
  return (
    <div className="min-h-screen pb-14">
      {/* Header del panel */}
      <header className="sticky top-0 z-30 border-b border-obsidian-800/90 bg-obsidian-950/92 backdrop-blur-md">
        <div className="barber-stripe" />
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link to="/" title="Ver página pública">
              <BrandMark compact />
            </Link>
            <div className="hidden h-7 w-px bg-obsidian-700 sm:block" />
            <div className="hidden sm:block">
              <p className="text-xs font-semibold text-zinc-100">
                {barberProfile?.name || session.user.email}
              </p>
              <p className="text-[11px] text-zinc-400">
                Tasa: Bs. {formatRate(settings?.exchange_rate || 0)}/$
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBlockModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-royal-500/40 bg-royal-600/15 px-3 py-2 text-xs font-semibold text-royal-200 transition-colors hover:bg-royal-600/25"
            >
              <CalendarOff className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Bloquear horario</span>
              <span className="sm:hidden">Bloquear</span>
            </button>

            <button
              type="button"
              onClick={loadDashboardData}
              className="rounded-xl border border-obsidian-700 bg-obsidian-900 p-2 text-zinc-400 transition-colors hover:border-obsidian-600 hover:text-zinc-100"
              title="Actualizar datos"
              aria-label="Actualizar datos"
            >
              <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin text-royal-500' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-obsidian-700 bg-obsidian-900 p-2 text-zinc-400 transition-colors hover:border-barber-600/40 hover:text-barber-300"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        {/* Saludo móvil + Tabs */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold text-zinc-50">
              {barberProfile?.name ? `Hola, ${barberProfile.name.split(' ')[0]}` : 'Mi Panel'}
            </h1>
            <p className="text-xs text-zinc-400">
              Gestiona tus citas, pagos por Pago Móvil y disponibilidad.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-obsidian-700 bg-obsidian-900/90 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('citas')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                activeTab === 'citas'
                  ? 'bg-royal-500 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Citas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ajustes')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                activeTab === 'ajustes'
                  ? 'bg-royal-500 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Ajustes
            </button>
          </div>
        </div>

        {/* 3 tarjetas personales de métricas del barbero (siempre visibles arriba) */}
        <section
          aria-label="Resumen personal"
          className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <StatCard
            icon={CheckCheck}
            label="Clientes atendidos hoy"
            value={metrics.servedToday}
            accent="emerald"
          />
          <StatCard
            icon={Users}
            label="Total de clientes del mes"
            value={metrics.servedMonth}
            accent="gold"
          />
          <StatCard
            icon={Clock}
            label="Citas pendientes"
            value={metrics.pendingTotal}
            accent="amber"
          />
        </section>

        {dataError && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-barber-600/40 bg-barber-600/10 px-4 py-3 text-sm text-barber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-barber-500" />
            <span>{dataError}</span>
          </div>
        )}

        {activeTab === 'citas' ? (
          <div className="space-y-6 animate-fade-up">
            {/* Filtros de fecha y estado */}
            <div className="surface-card space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'hoy', label: 'Hoy' },
                  { id: 'manana', label: 'Mañana' },
                  { id: 'semana', label: 'Semana' },
                  { id: 'custom', label: 'Calendario' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDateFilterMode(opt.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                      dateFilterMode === opt.id
                        ? 'border-royal-500 bg-royal-500/15 text-royal-200'
                        : 'border-obsidian-700 bg-obsidian-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}

                {dateFilterMode === 'custom' && (
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="rounded-lg border border-royal-500/40 bg-obsidian-950 px-3 py-1.5 text-xs text-zinc-100 outline-none"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-obsidian-800 pt-3">
                {STATUS_FILTERS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                      statusFilter === st.id
                        ? 'border-royal-400 bg-royal-500 text-white'
                        : 'border-obsidian-700 bg-obsidian-900/70 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Lista de citas */}
            {loadingData && appointments.length === 0 ? (
              <div className="surface-card flex items-center justify-center gap-2 py-16 text-sm text-zinc-400">
                <Loader2 className="h-5 w-5 animate-spin text-royal-500" />
                Cargando citas...
              </div>
            ) : appointments.length === 0 ? (
              <div className="surface-card py-14 text-center">
                <Clock className="mx-auto mb-2.5 h-8 w-8 text-zinc-600" />
                <p className="text-sm font-medium text-zinc-300">
                  No hay citas para los filtros seleccionados.
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Prueba cambiando el rango de fechas o el filtro de estado.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {appointments.map((appt) => {
                  const isBusy = updatingId === appt.id;
                  const waUrl = buildClientWhatsAppUrl({
                    clientPhone: appt.client_phone,
                    clientName: appt.client_name,
                    dateStr: appt.date,
                    startTime: appt.start_time,
                    serviceName: appt.service?.name || 'servicio',
                  });

                  return (
                    <article
                      key={appt.id}
                      className="surface-card overflow-hidden p-4 transition-colors hover:border-obsidian-600 sm:p-5"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        {/* Izquierda: Hora, Cliente, Servicio */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-royal-600/15 px-2.5 py-1 text-xs font-bold text-royal-200">
                              <Clock className="h-3.5 w-3.5" />
                              {formatTime12h(appt.start_time)} – {formatTime12h(appt.end_time)}
                            </span>

                            {dateFilterMode === 'semana' && (
                              <span className="text-xs font-medium capitalize text-zinc-400">
                                {formatShortDate(appt.date)}
                              </span>
                            )}

                            <StatusBadge status={appt.status} />
                          </div>

                          <div>
                            <h3 className="text-base font-semibold text-zinc-50">
                              {appt.client_name}
                            </h3>
                            <p className="text-xs text-zinc-400">
                              {appt.service?.name || 'Servicio'} ·{' '}
                              <span className="font-semibold text-zinc-200">
                                {formatUsd(appt.amount_usd)}
                              </span>
                              {appt.amount_bs ? ` (${formatBs(appt.amount_bs)})` : ''}
                            </p>
                          </div>

                          {/* Teléfono + botón rápido WhatsApp */}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <span className="text-xs text-zinc-300">{appt.client_phone}</span>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
                            >
                              <MessageCircle className="h-3 w-3" />
                              WhatsApp
                            </a>
                          </div>
                        </div>

                        {/* Derecha: Método de pago & Referencia destacada */}
                        <div className="flex flex-col items-start gap-2 sm:items-end">
                          {appt.payment_method === 'pago_movil' ? (
                            <div className="w-full rounded-xl border border-royal-500/40 bg-royal-600/10 px-3.5 py-2.5 sm:w-auto sm:text-right">
                              <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-royal-300">
                                <Smartphone className="h-3.5 w-3.5" />
                                Pago Móvil
                              </p>
                              <div className="mt-1 flex items-center gap-2 sm:justify-end">
                                <span className="font-mono text-base font-bold tracking-[0.2em] text-royal-200">
                                  #{appt.payment_reference || '------'}
                                </span>
                                {appt.payment_reference && (
                                  <button
                                    type="button"
                                    onClick={() => copyReference(appt.id, appt.payment_reference)}
                                    className="rounded-md border border-royal-500/30 bg-obsidian-950/60 p-1 text-royal-200 hover:bg-royal-600/20"
                                    title="Copiar referencia"
                                    aria-label="Copiar referencia"
                                  >
                                    {copiedRefId === appt.id ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 rounded-xl border border-obsidian-700 bg-obsidian-900 px-3 py-2 text-xs font-medium text-zinc-300">
                              <Banknote className="h-4 w-4 text-zinc-400" />
                              Efectivo / Divisa ($)
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Botones rápidos de estado */}
                      {appt.status !== 'completada' && appt.status !== 'cancelada' && (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-obsidian-800 pt-3.5">
                          {appt.status === 'pendiente' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => updateAppointmentStatus(appt.id, 'confirmada')}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-50 sm:flex-none"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirmar
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => updateAppointmentStatus(appt.id, 'completada')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-50 sm:flex-none"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Completar
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => updateAppointmentStatus(appt.id, 'cancelada')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-barber-600/35 bg-barber-600/10 px-3.5 py-2 text-xs font-semibold text-barber-300 transition-colors hover:bg-barber-600/20 disabled:opacity-50 sm:flex-none"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancelar
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* Bloqueos próximos del barbero */}
            <section className="surface-card p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarOff className="h-4 w-4 text-royal-500" />
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Mis bloqueos activos ({blockedSlots.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBlockModalOpen(true)}
                  className="text-xs font-semibold text-royal-300 hover:text-royal-200"
                >
                  + Nuevo bloqueo
                </button>
              </div>

              {blockedSlots.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No tienes días ni rangos de horas bloqueados próximamente.
                </p>
              ) : (
                <div className="space-y-2">
                  {blockedSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-obsidian-700 bg-obsidian-900/80 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold capitalize text-zinc-200">
                          {formatShortDate(slot.date)} ·{' '}
                          <span className="text-royal-300">
                            {formatTime12h(slot.start_time)} – {formatTime12h(slot.end_time)}
                          </span>
                        </p>
                        {slot.reason && <p className="truncate text-zinc-400">{slot.reason}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteBlock(slot.id)}
                        className="rounded-lg border border-obsidian-700 p-1.5 text-zinc-400 transition-colors hover:border-barber-600/40 hover:text-barber-300"
                        title="Eliminar bloqueo"
                        aria-label="Eliminar bloqueo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <SettingsTab
            settings={settings}
            services={services}
            barberProfile={barberProfile}
            onSaveSettings={handleSaveSettings}
            onCreateService={handleCreateService}
            onUpdateService={handleUpdateService}
            onDeleteService={handleDeleteService}
            onUpdateProfile={handleUpdateProfile}
          />
        )}
      </main>

      <BlockSlotModal
        open={blockModalOpen}
        onClose={() => setBlockModalOpen(false)}
        onSave={handleCreateBlock}
      />
    </div>
  );
}

function StatCard({ icon: Icon, label, value, accent = 'default' }) {
  const accentMap = {
    default: {
      value: 'text-zinc-50',
      icon: 'border-obsidian-700 bg-obsidian-800 text-zinc-300',
    },
    amber: {
      value: 'text-barber-300',
      icon: 'border-barber-600/35 bg-barber-600/15 text-barber-300',
    },
    emerald: {
      value: 'text-emerald-300',
      icon: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    },
    gold: {
      value: 'text-royal-300',
      icon: 'border-royal-500/35 bg-royal-600/15 text-royal-300',
    },
  };

  const style = accentMap[accent] || accentMap.default;

  return (
    <div className="surface-card flex items-center justify-between gap-3 px-4 py-4">
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">{label}</p>
        <p className={`mt-1 text-2xl font-bold leading-none sm:text-3xl ${style.value}`}>
          {value}
        </p>
      </div>
      {Icon && (
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${style.icon}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      )}
    </div>
  );
}
