import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  MessageCircle,
  RefreshCw,
  Scissors,
  Smartphone,
  Sparkles,
  User,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';
import CopyField from '../components/CopyField';
import StepIndicator from '../components/StepIndicator';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { fetchBcvRate } from '../lib/exchangeRate';
import { DEMO_BARBERS, DEMO_SERVICES, DEMO_SETTINGS } from '../lib/demoData';
import { generateAvailableSlots } from '../lib/availability';
import {
  addDays,
  buildBookingWhatsAppUrl,
  formatBs,
  formatRate,
  formatReadableDate,
  formatTime12h,
  formatUsd,
  toLocalDateString,
} from '../lib/format';

function getInitials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export default function PublicBooking() {
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [settings, setSettings] = useState(DEMO_SETTINGS);
  const [rateInfo, setRateInfo] = useState({
    rate: null,
    source: 'fallback', // 'bcv' | 'fallback'
    updatedAt: null,
  });
  const [barbers, setBarbers] = useState([]);
  const [services, setServices] = useState([]);

  // Flujo de pasos (1..5)
  const [step, setStep] = useState(1);
  const [selectedBarber, setSelectedBarber] = useState(null);
  const [selectedService, setSelectedService] = useState(null);

  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => toLocalDateString(today), [today]);

  // Hoy + próximos 14 días (15 días en total)
  const dateOptions = useMemo(
    () =>
      Array.from({ length: 15 }, (_, idx) => {
        const d = addDays(today, idx);
        return {
          value: toLocalDateString(d),
          dayLabel:
            idx === 0
              ? 'Hoy'
              : idx === 1
                ? 'Mañana'
                : d.toLocaleDateString('es-VE', { weekday: 'short' }).replace('.', ''),
          dayNumber: d.getDate(),
          monthLabel: d.toLocaleDateString('es-VE', { month: 'short' }).replace('.', ''),
        };
      }),
    [today]
  );

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [occupiedSlots, setOccupiedSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [selectedSlot, setSelectedSlot] = useState(null);

  // Datos cliente y pago
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('divisa');
  const [paymentReference, setPaymentReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  // Carga inicial de settings, barbers, services y tasa oficial BCV en paralelo
  useEffect(() => {
    let active = true;

    async function loadLiveBcvRate() {
      try {
        const bcv = await fetchBcvRate();
        if (!active) return;
        setRateInfo({
          rate: bcv.rate,
          source: 'bcv',
          updatedAt: bcv.updatedAt,
        });
      } catch {
        // Respaldo automático: mantiene settings.exchange_rate desde Supabase
        if (!active) return;
        setRateInfo((prev) => (prev.source === 'bcv' ? prev : { rate: null, source: 'fallback', updatedAt: null }));
      }
    }

    async function fetchCatalog() {
      setLoadingInitial(true);
      setLoadError('');

      loadLiveBcvRate();

      if (!isSupabaseConfigured) {
        if (!active) return;
        setSettings(DEMO_SETTINGS);
        setBarbers(DEMO_BARBERS);
        setServices(DEMO_SERVICES);
        setLoadingInitial(false);
        return;
      }

      try {
        const [settingsRes, barbersRes, servicesRes] = await Promise.all([
          supabase
            .from('settings')
            .select(
              'id, exchange_rate, pago_movil_bank, pago_movil_phone, pago_movil_id, whatsapp_number, updated_at'
            )
            .eq('id', 1)
            .maybeSingle(),
          supabase
            .from('barbers')
            .select('id, name, specialty, avatar_url, is_active')
            .eq('is_active', true)
            .order('name', { ascending: true }),
          supabase
            .from('services')
            .select('id, name, duration_minutes, price_usd, is_active')
            .eq('is_active', true)
            .order('price_usd', { ascending: true }),
        ]);

        if (settingsRes.error) throw settingsRes.error;
        if (barbersRes.error) throw barbersRes.error;
        if (servicesRes.error) throw servicesRes.error;

        if (!active) return;
        if (settingsRes.data) setSettings(settingsRes.data);
        setBarbers(barbersRes.data || []);
        setServices(servicesRes.data || []);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err?.message || 'No pudimos cargar la información de la barbería. Intenta nuevamente.'
        );
      } finally {
        if (active) setLoadingInitial(false);
      }
    }

    fetchCatalog();
    return () => {
      active = false;
    };
  }, []);

  // Consulta de horarios ocupados vía RPC segura get_occupied_slots
  const fetchOccupiedSlots = async (barberId, dateStr) => {
    if (!barberId || !dateStr) return;
    setLoadingSlots(true);
    setSlotsError('');
    setSelectedSlot(null);

    if (!isSupabaseConfigured) {
      // Pequeña simulación realista en modo vista previa
      setOccupiedSlots([
        { start_time: '11:00:00', end_time: '12:00:00' },
        { start_time: '15:30:00', end_time: '16:15:00' },
      ]);
      setLoadingSlots(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('get_occupied_slots', {
        p_barber_id: barberId,
        p_date: dateStr,
      });
      if (error) throw error;
      setOccupiedSlots(data || []);
    } catch (err) {
      setSlotsError(err?.message || 'Error al consultar la disponibilidad.');
      setOccupiedSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  };

  useEffect(() => {
    if (step === 3 && selectedBarber?.id && selectedDate) {
      fetchOccupiedSlots(selectedBarber.id, selectedDate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, selectedBarber?.id, selectedDate]);

  const availableTimeSlots = useMemo(() => {
    if (!selectedService) return [];
    return generateAvailableSlots({
      dateStr: selectedDate,
      serviceDuration: selectedService.duration_minutes,
      occupiedSlots,
      todayStr,
      now: new Date(),
    });
  }, [selectedDate, selectedService, occupiedSlots, todayStr]);

  const amountUsd = Number(selectedService?.price_usd || 0);
  const exchangeRate = Number(
    rateInfo.source === 'bcv' && rateInfo.rate > 0
      ? rateInfo.rate
      : settings?.exchange_rate || 0
  );
  const isBcvLive = rateInfo.source === 'bcv' && rateInfo.rate > 0;
  const amountBs = useMemo(
    () => Math.round(amountUsd * exchangeRate * 100) / 100,
    [amountUsd, exchangeRate]
  );

  const handleSelectBarber = (barber) => {
    setSelectedBarber(barber);
    setSelectedSlot(null);
    setStep(2);
  };

  const handleSelectService = (service) => {
    setSelectedService(service);
    setSelectedSlot(null);
    setStep(3);
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const trimmedName = clientName.trim();
    const trimmedPhone = clientPhone.trim();
    const trimmedRef = paymentReference.replace(/\D/g, '').trim();

    if (trimmedName.length < 2) {
      setSubmitError('Por favor ingresa tu nombre y apellido.');
      return;
    }

    if (trimmedPhone.replace(/\D/g, '').length < 10) {
      setSubmitError('Ingresa un número de WhatsApp válido (ej. 0414-1234567).');
      return;
    }

    if (paymentMethod === 'pago_movil' && !/^\d{6}$/.test(trimmedRef)) {
      setSubmitError('Ingresa exactamente los últimos 6 dígitos numéricos de tu referencia bancaria.');
      return;
    }

    if (!selectedBarber || !selectedService || !selectedSlot) {
      setSubmitError('Faltan datos de tu cita. Revisa los pasos anteriores.');
      return;
    }

    setSubmitting(true);

    const payload = {
      barber_id: selectedBarber.id,
      service_id: selectedService.id,
      client_name: trimmedName,
      client_phone: trimmedPhone,
      date: selectedDate,
      start_time: selectedSlot.sqlStart,
      end_time: selectedSlot.sqlEnd,
      payment_method: paymentMethod,
      payment_reference: paymentMethod === 'pago_movil' ? trimmedRef : null,
      amount_usd: amountUsd,
      amount_bs: paymentMethod === 'pago_movil' ? amountBs : null,
      status: 'pendiente',
    };

    try {
      if (isSupabaseConfigured) {
        // Importante: NO encadenar .select() porque RLS restringe SELECT público en appointments.
        const { error } = await supabase.from('appointments').insert(payload);

        if (error) {
          // Código 23P01 = exclusión anti-solapamiento GiST
          if (error.code === '23P01') {
            throw new Error(
              'Otro cliente acaba de reservar ese turno. Por favor regresa y selecciona otra hora.'
            );
          }
          throw error;
        }
      }

      const summary = {
        barberName: selectedBarber.name,
        serviceName: selectedService.name,
        durationMinutes: selectedService.duration_minutes,
        dateStr: selectedDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        clientName: trimmedName,
        clientPhone: trimmedPhone,
        paymentMethod,
        paymentReference: paymentMethod === 'pago_movil' ? trimmedRef : null,
        amountUsd,
        amountBs: paymentMethod === 'pago_movil' ? amountBs : null,
      };

      setConfirmedBooking(summary);
      setStep(5);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err?.message || 'No se pudo guardar la cita. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetBooking = () => {
    setSelectedBarber(null);
    setSelectedService(null);
    setSelectedDate(todayStr);
    setSelectedSlot(null);
    setOccupiedSlots([]);
    setClientName('');
    setClientPhone('');
    setPaymentMethod('divisa');
    setPaymentReference('');
    setSubmitError('');
    setConfirmedBooking(null);
    setStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const whatsappUrl = confirmedBooking
    ? buildBookingWhatsAppUrl({
        shopWhatsapp: settings?.whatsapp_number,
        ...confirmedBooking,
      })
    : '#';

  const openSlotsCount = availableTimeSlots.filter((s) => s.available).length;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-obsidian-800/90 bg-obsidian-950/90 backdrop-blur-md">
        <div className="barber-stripe" />
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => (step === 5 ? resetBooking() : setStep(1))}
            className="text-left focus:outline-none"
          >
            <BrandMark />
          </button>

          <div
            className="inline-flex items-center gap-1.5 rounded-full border border-royal-600/25 bg-obsidian-900/90 px-3 py-1.5 text-[11px] font-medium text-zinc-300 sm:text-xs"
            title={
              isBcvLive
                ? `Tasa oficial BCV en vivo${
                    rateInfo.updatedAt
                      ? ` (${new Date(rateInfo.updatedAt).toLocaleString('es-VE')})`
                      : ''
                  }`
                : 'Tasa de referencia guardada en la barbería'
            }
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${isBcvLive ? 'bg-emerald-400' : 'bg-royal-500'}`}
            />
            <span className="hidden text-zinc-400 sm:inline">
              {isBcvLive ? 'BCV:' : 'Tasa ref:'}
            </span>
            <span className="font-semibold text-royal-200">Bs. {formatRate(exchangeRate)}/$</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        {!isSupabaseConfigured && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-barber-600/30 bg-barber-600/10 px-4 py-3 text-xs text-barber-200/90">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-barber-500" />
            <p>
              <strong className="font-semibold text-barber-200">Modo vista previa:</strong> copia{' '}
              <code className="rounded bg-black/30 px-1 py-0.5">.env.example</code> a{' '}
              <code className="rounded bg-black/30 px-1 py-0.5">.env</code> con tus claves de
              Supabase para activar reservas en vivo.
            </p>
          </div>
        )}

        {/* Intro compacta en el paso 1 */}
        {step === 1 && (
          <div className="mb-7 animate-fade-up">
            <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-royal-500">
              <Scissors className="h-3.5 w-3.5" />
              Reserva en línea
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
              Tu turno, con precisión y estilo.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
              Agenda en menos de un minuto. Elige tu barbero, selecciona tu servicio y asegura tu
              horario al instante.
            </p>
          </div>
        )}

        {/* Stepper */}
        <div className="mb-7 rounded-2xl border border-obsidian-800 bg-obsidian-900/60 px-3 py-3.5 sm:px-5">
          <StepIndicator currentStep={step} onStepClick={(target) => setStep(target)} />
        </div>

        {/* Estado de carga inicial */}
        {loadingInitial ? (
          <div className="surface-card flex flex-col items-center justify-center gap-3 py-20 text-zinc-400">
            <Loader2 className="h-7 w-7 animate-spin text-royal-500" />
            <p className="text-sm">Cargando barberos y servicios...</p>
          </div>
        ) : loadError ? (
          <div className="surface-card flex flex-col items-center gap-4 px-6 py-12 text-center">
            <AlertCircle className="h-10 w-10 text-barber-500" />
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Error de conexión</h2>
              <p className="mt-1 text-sm text-zinc-400">{loadError}</p>
            </div>
            <button type="button" onClick={() => window.location.reload()} className="ghost-btn">
              <RefreshCw className="h-4 w-4" />
              Reintentar
            </button>
          </div>
        ) : (
          <>
            {/* PASO 1: Elegir Barbero */}
            {step === 1 && (
              <section className="animate-fade-up space-y-4">
                <div className="flex items-end justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100 sm:text-xl">
                      1. Elige tu barbero
                    </h2>
                    <p className="text-xs text-zinc-400 sm:text-sm">
                      Selecciona al profesional de tu preferencia.
                    </p>
                  </div>
                </div>

                {barbers.length === 0 ? (
                  <div className="surface-card py-12 text-center text-sm text-zinc-400">
                    No hay barberos activos disponibles en este momento.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {barbers.map((barber) => {
                      const isSelected = selectedBarber?.id === barber.id;
                      return (
                        <button
                          key={barber.id}
                          type="button"
                          onClick={() => handleSelectBarber(barber)}
                          className={`group overflow-hidden rounded-2xl border text-left transition-all duration-200 ${
                            isSelected
                              ? 'border-royal-500 bg-obsidian-800 shadow-royal'
                              : 'border-obsidian-700/80 bg-obsidian-850/90 hover:-translate-y-0.5 hover:border-royal-600/50'
                          }`}
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-obsidian-900 sm:aspect-[4/4.2]">
                            {barber.avatar_url ? (
                              <img
                                src={barber.avatar_url}
                                alt={barber.name}
                                loading="lazy"
                                className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-obsidian-800 to-obsidian-950 font-display text-3xl text-royal-300">
                                {getInitials(barber.name)}
                              </div>
                            )}
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian-950 via-obsidian-950/20 to-transparent" />
                          </div>

                          <div className="p-4">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-semibold text-zinc-100 group-hover:text-royal-200">
                                {barber.name}
                              </h3>
                              <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-royal-500" />
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                              {barber.specialty || 'Barbero profesional'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* PASO 2: Elegir Servicio */}
            {step === 2 && (
              <section className="animate-fade-up space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100 sm:text-xl">
                      2. Elige tu servicio
                    </h2>
                    <p className="text-xs text-zinc-400 sm:text-sm">
                      Con <span className="font-medium text-royal-200">{selectedBarber?.name}</span>
                    </p>
                  </div>
                  <button type="button" onClick={() => setStep(1)} className="ghost-btn px-3 py-2 text-xs">
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Cambiar barbero
                  </button>
                </div>

                {services.length === 0 ? (
                  <div className="surface-card py-12 text-center text-sm text-zinc-400">
                    No hay servicios activos cargados aún.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {services.map((service) => {
                      const bsPrice = Number(service.price_usd) * exchangeRate;
                      const isSelected = selectedService?.id === service.id;
                      return (
                        <button
                          key={service.id}
                          type="button"
                          onClick={() => handleSelectService(service)}
                          className={`group flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-all duration-200 sm:p-5 ${
                            isSelected
                              ? 'border-royal-500 bg-obsidian-800 shadow-royal'
                              : 'border-obsidian-700/80 bg-obsidian-850/90 hover:border-royal-600/50 hover:bg-obsidian-800/80'
                          }`}
                        >
                          <div className="min-w-0">
                            <h3 className="text-base font-semibold text-zinc-100 group-hover:text-royal-200">
                              {service.name}
                            </h3>
                            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-zinc-400">
                              <Clock className="h-3.5 w-3.5 text-royal-500/80" />
                              {service.duration_minutes} minutos
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
                            <div className="text-right">
                              <p className="text-lg font-bold text-royal-300">
                                {formatUsd(service.price_usd)}
                              </p>
                              <p className="text-xs font-medium text-zinc-400">
                                {formatBs(bsPrice)}
                              </p>
                            </div>
                            <ArrowRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-royal-500" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* PASO 3: Fecha y Hora */}
            {step === 3 && (
              <section className="animate-fade-up space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100 sm:text-xl">
                      3. Selecciona fecha y hora
                    </h2>
                    <p className="text-xs text-zinc-400 sm:text-sm">
                      <span className="text-royal-200">{selectedService?.name}</span> ·{' '}
                      {selectedService?.duration_minutes} min con{' '}
                      <span className="text-zinc-200">{selectedBarber?.name}</span>
                    </p>
                  </div>
                  <button type="button" onClick={() => setStep(2)} className="ghost-btn px-3 py-2 text-xs">
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Servicios
                  </button>
                </div>

                {/* Selector de 15 días */}
                <div className="surface-card p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <Calendar className="h-3.5 w-3.5 text-royal-500" />
                    Fecha (hoy y próximos 14 días)
                  </div>

                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                    {dateOptions.map((opt) => {
                      const active = selectedDate === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSelectedDate(opt.value)}
                          className={`flex min-w-[72px] shrink-0 flex-col items-center rounded-xl border px-3 py-2.5 transition-all ${
                            active
                              ? 'border-royal-500 bg-gradient-to-b from-royal-500/20 to-royal-600/10 text-royal-200 shadow-[0_0_20px_-8px_rgba(37,99,235,0.65)]'
                              : 'border-obsidian-700 bg-obsidian-900/90 text-zinc-300 hover:border-obsidian-600'
                          }`}
                        >
                          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
                            {opt.dayLabel}
                          </span>
                          <span className="my-0.5 text-xl font-bold leading-none">
                            {opt.dayNumber}
                          </span>
                          <span className="text-[10px] uppercase text-zinc-400">
                            {opt.monthLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cuadrícula de horas disponibles */}
                <div className="surface-card p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <Clock className="h-3.5 w-3.5 text-royal-500" />
                      Horarios disponibles
                    </div>
                    {!loadingSlots && (
                      <span className="text-xs text-zinc-400">
                        {openSlotsCount} {openSlotsCount === 1 ? 'turno libre' : 'turnos libres'}
                      </span>
                    )}
                  </div>

                  {loadingSlots ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-400">
                      <Loader2 className="h-5 w-5 animate-spin text-royal-500" />
                      Consultando agenda del barbero...
                    </div>
                  ) : slotsError ? (
                    <div className="flex flex-col items-center gap-3 py-8 text-center">
                      <p className="text-sm text-barber-300">{slotsError}</p>
                      <button
                        type="button"
                        onClick={() => fetchOccupiedSlots(selectedBarber.id, selectedDate)}
                        className="ghost-btn text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reintentar
                      </button>
                    </div>
                  ) : availableTimeSlots.length === 0 || openSlotsCount === 0 ? (
                    <div className="py-10 text-center">
                      <p className="text-sm font-medium text-zinc-300">
                        No quedan turnos disponibles para esta fecha.
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Prueba seleccionando otro día o un barbero diferente.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                      {availableTimeSlots.map((slot) => {
                        const isSelected = selectedSlot?.startTime === slot.startTime;
                        return (
                          <button
                            key={slot.startTime}
                            type="button"
                            disabled={!slot.available}
                            onClick={() => setSelectedSlot(slot)}
                            className={`rounded-xl border px-2 py-3 text-center text-xs font-semibold transition-all sm:text-sm ${
                              !slot.available
                                ? 'cursor-not-allowed border-obsidian-800 bg-obsidian-900/40 text-zinc-600 line-through'
                                : isSelected
                                  ? 'border-royal-500 bg-royal-500 text-white shadow-[0_0_20px_-6px_rgba(37,99,235,0.7)]'
                                  : 'border-obsidian-700 bg-obsidian-900 text-zinc-200 hover:border-royal-500/60 hover:text-royal-200'
                            }`}
                          >
                            {formatTime12h(slot.startTime)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* CTA continuar */}
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button type="button" onClick={() => setStep(2)} className="ghost-btn">
                    <ArrowLeft className="h-4 w-4" />
                    Volver
                  </button>
                  <button
                    type="button"
                    disabled={!selectedSlot}
                    onClick={() => setStep(4)}
                    className="royal-btn sm:min-w-[200px]"
                  >
                    Continuar al pago
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </section>
            )}

            {/* PASO 4: Datos y Método de Pago */}
            {step === 4 && (
              <section className="animate-fade-up space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100 sm:text-xl">
                      4. Tus datos y método de pago
                    </h2>
                    <p className="text-xs text-zinc-400 sm:text-sm">
                      Completa tu reserva para asegurar el turno.
                    </p>
                  </div>
                  <button type="button" onClick={() => setStep(3)} className="ghost-btn px-3 py-2 text-xs">
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Cambiar hora
                  </button>
                </div>

                {/* Resumen compacto */}
                <div className="surface-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:items-center">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-400">Servicio</p>
                    <p className="font-semibold text-zinc-100">{selectedService?.name}</p>
                    <p className="text-xs text-zinc-400">con {selectedBarber?.name}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-400">Fecha y hora</p>
                    <p className="font-semibold capitalize text-zinc-100">
                      {formatReadableDate(selectedDate)}
                    </p>
                    <p className="text-xs text-royal-300">
                      {formatTime12h(selectedSlot?.startTime)} –{' '}
                      {formatTime12h(selectedSlot?.endTime)}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-[11px] uppercase tracking-wider text-zinc-400">Total</p>
                    <p className="text-xl font-bold text-royal-300">{formatUsd(amountUsd)}</p>
                    <p className="text-xs text-zinc-400">{formatBs(amountBs)}</p>
                  </div>
                </div>

                <form onSubmit={handleConfirmBooking} className="space-y-5">
                  {/* Datos del cliente */}
                  <div className="surface-card space-y-4 p-4 sm:p-5">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                      <User className="h-4 w-4 text-royal-500" />
                      Información de contacto
                    </h3>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="clientName"
                          className="mb-1.5 block text-xs font-medium text-zinc-300"
                        >
                          Nombre y apellido *
                        </label>
                        <input
                          id="clientName"
                          type="text"
                          required
                          autoComplete="name"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Ej. Luis Hernández"
                          className="dark-input"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="clientPhone"
                          className="mb-1.5 block text-xs font-medium text-zinc-300"
                        >
                          Teléfono (WhatsApp) *
                        </label>
                        <input
                          id="clientPhone"
                          type="tel"
                          required
                          autoComplete="tel"
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="Ej. 0414-1234567"
                          className="dark-input"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Selector de método de pago */}
                  <div className="surface-card space-y-4 p-4 sm:p-5">
                    <h3 className="text-sm font-semibold text-zinc-100">Método de pago</h3>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('divisa');
                          setSubmitError('');
                        }}
                        className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                          paymentMethod === 'divisa'
                            ? 'border-royal-500 bg-royal-600/10 shadow-[0_0_24px_-12px_rgba(37,99,235,0.6)]'
                            : 'border-obsidian-700 bg-obsidian-900/70 hover:border-obsidian-600'
                        }`}
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            paymentMethod === 'divisa'
                              ? 'bg-royal-500 text-white'
                              : 'bg-obsidian-800 text-zinc-400'
                          }`}
                        >
                          <Banknote className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-zinc-100">
                            Efectivo / Divisa ($)
                          </p>
                          <p className="mt-0.5 text-xs text-zinc-400">
                            Pagas {formatUsd(amountUsd)} directamente en el local.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('pago_movil');
                          setSubmitError('');
                        }}
                        className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                          paymentMethod === 'pago_movil'
                            ? 'border-royal-500 bg-royal-600/10 shadow-[0_0_24px_-12px_rgba(37,99,235,0.6)]'
                            : 'border-obsidian-700 bg-obsidian-900/70 hover:border-obsidian-600'
                        }`}
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            paymentMethod === 'pago_movil'
                              ? 'bg-royal-500 text-white'
                              : 'bg-obsidian-800 text-zinc-400'
                          }`}
                        >
                          <Smartphone className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-zinc-100">Pago Móvil (Bs.)</p>
                          <p className="mt-0.5 text-xs text-zinc-400">
                            Transfiere {formatBs(amountBs)} y reporta la referencia.
                          </p>
                        </div>
                      </button>
                    </div>

                    {/* Panel desplegable de datos Pago Móvil */}
                    {paymentMethod === 'pago_movil' && (
                      <div className="animate-fade-up space-y-3 rounded-xl border border-royal-600/25 bg-obsidian-950/70 p-4">
                        <p className="text-xs font-medium text-royal-200">
                          Realiza el pago con los siguientes datos ({isBcvLive ? 'tasa BCV' : 'tasa ref.'}{' '}
                          Bs. {formatRate(exchangeRate)}/$):
                        </p>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <CopyField
                            label="Banco"
                            value={settings.pago_movil_bank}
                            copyValue={settings.pago_movil_bank}
                          />
                          <CopyField
                            label="Teléfono"
                            value={settings.pago_movil_phone}
                            copyValue={settings.pago_movil_phone.replace(/\D/g, '')}
                          />
                          <CopyField
                            label="Cédula / RIF"
                            value={settings.pago_movil_id}
                            copyValue={settings.pago_movil_id}
                          />
                          <CopyField
                            label="Monto exacto en Bs."
                            value={formatBs(amountBs)}
                            copyValue={amountBs.toFixed(2).replace('.', ',')}
                            highlight
                          />
                        </div>

                        <div className="pt-2">
                          <label
                            htmlFor="paymentReference"
                            className="mb-1.5 block text-xs font-semibold text-zinc-200"
                          >
                            Últimos 6 dígitos de la referencia bancaria *
                          </label>
                          <input
                            id="paymentReference"
                            type="text"
                            inputMode="numeric"
                            pattern="\d{6}"
                            maxLength={6}
                            required
                            value={paymentReference}
                            onChange={(e) =>
                              setPaymentReference(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            placeholder="Ej. 482910"
                            className="dark-input text-center font-mono text-lg tracking-[0.3em]"
                          />
                          <p className="mt-1.5 text-[11px] text-zinc-400">
                            Verificaremos tu pago antes de confirmar el turno.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {submitError && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-barber-600/40 bg-barber-600/10 px-4 py-3 text-sm text-barber-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-barber-500" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button type="button" onClick={() => setStep(3)} className="ghost-btn">
                      <ArrowLeft className="h-4 w-4" />
                      Volver
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="royal-btn sm:min-w-[240px]"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Reservando tu turno...
                        </>
                      ) : (
                        <>
                          Confirmar cita
                          <CheckCircle2 className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* PASO 5: Confirmación y WhatsApp */}
            {step === 5 && confirmedBooking && (
              <section className="animate-fade-up">
                <div className="surface-card mx-auto max-w-xl p-6 text-center sm:p-8">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 shadow-[0_0_40px_-10px_rgba(16,185,129,0.5)]">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>

                  <h2 className="font-display text-2xl font-semibold text-zinc-50 sm:text-3xl">
                    ¡Cita registrada!
                  </h2>
                  <p className="mt-2 text-sm text-zinc-400">
                    Tu turno quedó en estado <strong className="text-barber-300">pendiente</strong>.
                    Envíanos el comprobante por WhatsApp para agilizar la confirmación.
                  </p>

                  <div className="mt-6 space-y-2.5 rounded-2xl border border-obsidian-700 bg-obsidian-950/70 p-4 text-left text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="text-zinc-400">Cliente</span>
                      <span className="font-medium text-zinc-100">
                        {confirmedBooking.clientName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-zinc-400">Barbero</span>
                      <span className="font-medium text-zinc-100">
                        {confirmedBooking.barberName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-zinc-400">Servicio</span>
                      <span className="font-medium text-zinc-100">
                        {confirmedBooking.serviceName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-zinc-400">Fecha</span>
                      <span className="font-medium capitalize text-zinc-100">
                        {formatReadableDate(confirmedBooking.dateStr)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-zinc-400">Hora</span>
                      <span className="font-semibold text-royal-300">
                        {formatTime12h(confirmedBooking.startTime)} –{' '}
                        {formatTime12h(confirmedBooking.endTime)}
                      </span>
                    </div>
                    <div className="my-2 border-t border-obsidian-800" />
                    <div className="flex justify-between gap-3">
                      <span className="text-zinc-400">Pago</span>
                      <span className="text-right font-medium text-zinc-100">
                        {confirmedBooking.paymentMethod === 'pago_movil'
                          ? `Pago Móvil · ${formatBs(confirmedBooking.amountBs)}`
                          : `Divisa · ${formatUsd(confirmedBooking.amountUsd)}`}
                      </span>
                    </div>
                    {confirmedBooking.paymentReference && (
                      <div className="flex justify-between gap-3">
                        <span className="text-zinc-400">Referencia</span>
                        <span className="rounded bg-royal-600/15 px-2 py-0.5 font-mono text-xs font-semibold tracking-widest text-royal-200">
                          {confirmedBooking.paymentReference}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 flex flex-col gap-3">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white transition-all hover:bg-emerald-500 active:scale-[0.99]"
                    >
                      <MessageCircle className="h-5 w-5" />
                      Enviar comprobante por WhatsApp
                    </a>

                    <button type="button" onClick={resetBooking} className="ghost-btn w-full">
                      Agendar otra cita
                    </button>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Footer con botón discreto Portal Barberos */}
      <footer className="border-t border-obsidian-800/80 bg-obsidian-950/85">
        <div className="mx-auto flex max-w-3xl flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-zinc-500 sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Barber App. Todos los derechos reservados.</p>
          <Link
            to="/barbero"
            className="inline-flex items-center gap-1.5 rounded-lg border border-obsidian-700/80 bg-obsidian-900/70 px-3 py-1.5 text-[11px] font-medium text-zinc-400 transition-colors hover:border-royal-500/50 hover:text-royal-300"
          >
            <Lock className="h-3 w-3 text-barber-500/85" />
            Portal Barberos
          </Link>
        </div>
      </footer>
    </div>
  );
}
