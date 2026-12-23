import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  DollarSign,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { formatBs, formatRate, formatUsd } from '../../lib/format';
import { fetchBcvRate } from '../../lib/exchangeRate';

export default function SettingsTab({
  settings,
  services,
  barberProfile,
  onSaveSettings,
  onCreateService,
  onUpdateService,
  onDeleteService,
  onUpdateProfile,
}) {
  // Formulario de tasa y Pago Móvil
  const [formSettings, setFormSettings] = useState({
    exchange_rate: '',
    pago_movil_bank: '',
    pago_movil_phone: '',
    pago_movil_id: '',
    whatsapp_number: '',
    invite_code: '',
  });
  const [showInviteCode, setShowInviteCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncingBcv, setSyncingBcv] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState(null);

  // Formulario de perfil propio
  const [profileForm, setProfileForm] = useState({
    name: '',
    specialty: '',
    avatar_url: '',
    is_active: true,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState(null);

  // Nuevo servicio
  const [newService, setNewService] = useState({
    name: '',
    duration_minutes: 45,
    price_usd: '',
  });
  const [addingService, setAddingService] = useState(false);
  const [serviceMsg, setServiceMsg] = useState(null);

  // Edición inline de servicio existente
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    name: '',
    duration_minutes: 30,
    price_usd: 0,
  });

  useEffect(() => {
    if (settings) {
      setFormSettings({
        exchange_rate: String(settings.exchange_rate ?? ''),
        pago_movil_bank: settings.pago_movil_bank ?? '',
        pago_movil_phone: settings.pago_movil_phone ?? '',
        pago_movil_id: settings.pago_movil_id ?? '',
        whatsapp_number: settings.whatsapp_number ?? '',
        invite_code: settings.invite_code ?? '',
      });
    }
  }, [settings]);

  useEffect(() => {
    if (barberProfile) {
      setProfileForm({
        name: barberProfile.name ?? '',
        specialty: barberProfile.specialty ?? '',
        avatar_url: barberProfile.avatar_url ?? '',
        is_active: barberProfile.is_active !== false,
      });
    }
  }, [barberProfile]);

  const showTempMessage = (setter, type, text) => {
    setter({ type, text });
    setTimeout(() => setter(null), 3500);
  };

  const handleSyncBcvRate = async () => {
    setSyncingBcv(true);
    try {
      const bcv = await fetchBcvRate();
      const nextPayload = {
        exchange_rate: bcv.rate,
        pago_movil_bank: formSettings.pago_movil_bank.trim(),
        pago_movil_phone: formSettings.pago_movil_phone.trim(),
        pago_movil_id: formSettings.pago_movil_id.trim(),
        whatsapp_number: formSettings.whatsapp_number.replace(/\D/g, '').trim(),
        ...(formSettings.invite_code.trim()
          ? { invite_code: formSettings.invite_code.trim() }
          : {}),
      };
      await onSaveSettings(nextPayload);
      setFormSettings((prev) => ({
        ...prev,
        exchange_rate: String(bcv.rate),
      }));
      showTempMessage(
        setSettingsMsg,
        'ok',
        `Tasa BCV sincronizada y guardada: Bs. ${formatRate(bcv.rate)}/$`
      );
    } catch (err) {
      showTempMessage(
        setSettingsMsg,
        'error',
        err?.message || 'No se pudo sincronizar la tasa BCV. Puedes ingresarla manualmente.'
      );
    } finally {
      setSyncingBcv(false);
    }
  };

  const handleCopyInviteCode = async () => {
    const code = formSettings.invite_code.trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Fallback silencioso
    }
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleSettingsSubmit = async (e) => {
    e.preventDefault();
    const rate = Number(formSettings.exchange_rate);
    if (!Number.isFinite(rate) || rate <= 0) {
      showTempMessage(setSettingsMsg, 'error', 'La tasa de cambio debe ser mayor a 0.');
      return;
    }

    if (formSettings.invite_code.trim().length < 4) {
      showTempMessage(
        setSettingsMsg,
        'error',
        'El código de barbería debe tener al menos 4 caracteres.'
      );
      return;
    }

    setSavingSettings(true);
    try {
      await onSaveSettings({
        exchange_rate: rate,
        pago_movil_bank: formSettings.pago_movil_bank.trim(),
        pago_movil_phone: formSettings.pago_movil_phone.trim(),
        pago_movil_id: formSettings.pago_movil_id.trim(),
        whatsapp_number: formSettings.whatsapp_number.replace(/\D/g, '').trim(),
        invite_code: formSettings.invite_code.trim(),
      });
      showTempMessage(setSettingsMsg, 'ok', 'Configuración y código de barbería actualizados.');
    } catch (err) {
      showTempMessage(setSettingsMsg, 'error', err?.message || 'Error al guardar ajustes.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (profileForm.name.trim().length < 2) {
      showTempMessage(setProfileMsg, 'error', 'Ingresa tu nombre profesional.');
      return;
    }
    setSavingProfile(true);
    try {
      await onUpdateProfile({
        name: profileForm.name.trim(),
        specialty: profileForm.specialty.trim(),
        avatar_url: profileForm.avatar_url.trim() || null,
        is_active: profileForm.is_active,
      });
      showTempMessage(setProfileMsg, 'ok', 'Perfil actualizado correctamente.');
    } catch (err) {
      showTempMessage(setProfileMsg, 'error', err?.message || 'Error al actualizar tu perfil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    const duration = Number(newService.duration_minutes);
    const price = Number(newService.price_usd);

    if (newService.name.trim().length < 2) {
      showTempMessage(setServiceMsg, 'error', 'Ingresa el nombre del servicio.');
      return;
    }
    if (!Number.isFinite(duration) || duration <= 0) {
      showTempMessage(setServiceMsg, 'error', 'La duración debe ser mayor a 0 minutos.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      showTempMessage(setServiceMsg, 'error', 'Ingresa un precio válido en USD.');
      return;
    }

    setAddingService(true);
    try {
      await onCreateService({
        name: newService.name.trim(),
        duration_minutes: Math.round(duration),
        price_usd: price,
        is_active: true,
      });
      setNewService({ name: '', duration_minutes: 45, price_usd: '' });
      showTempMessage(setServiceMsg, 'ok', 'Servicio agregado.');
    } catch (err) {
      showTempMessage(setServiceMsg, 'error', err?.message || 'No se pudo crear el servicio.');
    } finally {
      setAddingService(false);
    }
  };

  const startEditService = (svc) => {
    setEditingServiceId(svc.id);
    setEditDraft({
      name: svc.name,
      duration_minutes: svc.duration_minutes,
      price_usd: svc.price_usd,
    });
  };

  const saveEditService = async (id) => {
    try {
      await onUpdateService(id, {
        name: editDraft.name.trim(),
        duration_minutes: Number(editDraft.duration_minutes),
        price_usd: Number(editDraft.price_usd),
      });
      setEditingServiceId(null);
      showTempMessage(setServiceMsg, 'ok', 'Servicio actualizado.');
    } catch (err) {
      showTempMessage(setServiceMsg, 'error', err?.message || 'Error al actualizar el servicio.');
    }
  };

  const toggleServiceActive = async (svc) => {
    try {
      await onUpdateService(svc.id, { is_active: !svc.is_active });
    } catch (err) {
      showTempMessage(setServiceMsg, 'error', err?.message || 'No se pudo cambiar el estado.');
    }
  };

  const removeService = async (svc) => {
    if (!window.confirm(`¿Eliminar "${svc.name}"? Si tiene citas asociadas, solo se puede desactivar.`)) {
      return;
    }
    try {
      await onDeleteService(svc.id);
      showTempMessage(setServiceMsg, 'ok', 'Servicio eliminado.');
    } catch (err) {
      showTempMessage(
        setServiceMsg,
        'error',
        'Este servicio tiene citas vinculadas. Puedes desactivarlo en lugar de eliminarlo.'
      );
    }
  };

  const currentRate = Number(formSettings.exchange_rate || settings?.exchange_rate || 0);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Tasa del día y Pago Móvil */}
      <section className="surface-card p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-royal-500/35 bg-royal-600/15 text-royal-300">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                Tasa del día y Pago Móvil
              </h2>
              <p className="text-xs text-zinc-400">
                Sincroniza la tasa oficial BCV o ajústala manualmente como respaldo.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={syncingBcv || savingSettings}
            onClick={handleSyncBcvRate}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingBcv ? 'animate-spin' : ''}`} />
            {syncingBcv ? 'Sincronizando...' : 'Sincronizar tasa BCV ahora'}
          </button>
        </div>

        <form onSubmit={handleSettingsSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Tasa de cambio (Bs. / 1 USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={formSettings.exchange_rate}
                onChange={(e) =>
                  setFormSettings((prev) => ({ ...prev, exchange_rate: e.target.value }))
                }
                className="dark-input font-semibold text-royal-200"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                WhatsApp de la barbería (con código país)
              </label>
              <input
                type="text"
                required
                placeholder="584145550192"
                value={formSettings.whatsapp_number}
                onChange={(e) =>
                  setFormSettings((prev) => ({ ...prev, whatsapp_number: e.target.value }))
                }
                className="dark-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Banco (Pago Móvil)
              </label>
              <input
                type="text"
                required
                placeholder="Banesco (0134)"
                value={formSettings.pago_movil_bank}
                onChange={(e) =>
                  setFormSettings((prev) => ({ ...prev, pago_movil_bank: e.target.value }))
                }
                className="dark-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Teléfono (Pago Móvil)
              </label>
              <input
                type="text"
                required
                placeholder="0414-5550192"
                value={formSettings.pago_movil_phone}
                onChange={(e) =>
                  setFormSettings((prev) => ({ ...prev, pago_movil_phone: e.target.value }))
                }
                className="dark-input"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Cédula / RIF (Pago Móvil)
              </label>
              <input
                type="text"
                required
                placeholder="V-26481920 o J-123456789"
                value={formSettings.pago_movil_id}
                onChange={(e) =>
                  setFormSettings((prev) => ({ ...prev, pago_movil_id: e.target.value }))
                }
                className="dark-input"
              />
            </div>

            {/* Código secreto de invitación para nuevos barberos */}
            <div className="rounded-xl border border-royal-600/25 bg-obsidian-950/60 p-4 sm:col-span-2">
              <div className="mb-2 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-royal-500" />
                <label className="text-xs font-semibold text-royal-200">
                  Código de la Barbería (Registro de nuevos barberos)
                </label>
              </div>
              <div className="flex gap-2">
                <input
                  type={showInviteCode ? 'text' : 'password'}
                  required
                  minLength={4}
                  placeholder="BARBER2026"
                  value={formSettings.invite_code}
                  onChange={(e) =>
                    setFormSettings((prev) => ({ ...prev, invite_code: e.target.value }))
                  }
                  className="dark-input font-mono tracking-widest"
                />
                <button
                  type="button"
                  onClick={() => setShowInviteCode((v) => !v)}
                  className="shrink-0 rounded-xl border border-obsidian-600 bg-obsidian-800 px-3 text-zinc-300 transition-colors hover:border-royal-500/50 hover:text-royal-200"
                  title={showInviteCode ? 'Ocultar código' : 'Mostrar código'}
                  aria-label={showInviteCode ? 'Ocultar código' : 'Mostrar código'}
                >
                  {showInviteCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleCopyInviteCode}
                  className="shrink-0 rounded-xl border border-obsidian-600 bg-obsidian-800 px-3 text-zinc-300 transition-colors hover:border-royal-500/50 hover:text-royal-200"
                  title="Copiar código"
                  aria-label="Copiar código"
                >
                  {copiedCode ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-400">
                Compártelo solo con tu equipo para que puedan registrarse desde{' '}
                <code className="rounded bg-black/30 px-1 py-0.5 text-zinc-300">/barbero</code>.
                Este código no es visible para los clientes.
              </p>
            </div>
          </div>

          {settingsMsg && (
            <FeedbackBanner type={settingsMsg.type} text={settingsMsg.text} />
          )}

          <div className="flex justify-end">
            <button type="submit" disabled={savingSettings} className="royal-btn">
              {savingSettings ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Guardar configuración
            </button>
          </div>
        </form>
      </section>

      {/* Servicios */}
      <section className="surface-card p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-royal-500/35 bg-royal-600/15 text-royal-300">
            <Scissors className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-zinc-100">Servicios y precios</h2>
            <p className="text-xs text-zinc-400">
              Administra el catálogo que ven tus clientes al agendar.
            </p>
          </div>
        </div>

        {/* Lista de servicios */}
        <div className="space-y-2.5">
          {services.map((svc) => {
            const isEditing = editingServiceId === svc.id;
            return (
              <div
                key={svc.id}
                className={`rounded-xl border p-3.5 transition-colors ${
                  svc.is_active
                    ? 'border-obsidian-700 bg-obsidian-900/80'
                    : 'border-obsidian-800 bg-obsidian-950/60 opacity-65'
                }`}
              >
                {isEditing ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11px] text-zinc-400">Nombre</label>
                      <input
                        type="text"
                        value={editDraft.name}
                        onChange={(e) => setEditDraft((p) => ({ ...p, name: e.target.value }))}
                        className="dark-input py-2"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] text-zinc-400">Minutos</label>
                      <input
                        type="number"
                        min="5"
                        value={editDraft.duration_minutes}
                        onChange={(e) =>
                          setEditDraft((p) => ({ ...p, duration_minutes: e.target.value }))
                        }
                        className="dark-input py-2"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] text-zinc-400">USD</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={editDraft.price_usd}
                        onChange={(e) =>
                          setEditDraft((p) => ({ ...p, price_usd: e.target.value }))
                        }
                        className="dark-input py-2"
                      />
                    </div>
                    <div className="flex gap-1.5 sm:col-span-3 sm:justify-end">
                      <button
                        type="button"
                        onClick={() => saveEditService(svc.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-royal-500 px-3 py-2 text-xs font-semibold text-white hover:bg-royal-300"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingServiceId(null)}
                        className="rounded-lg border border-obsidian-600 p-2 text-zinc-400 hover:text-zinc-100"
                        aria-label="Cancelar edición"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-zinc-100">{svc.name}</p>
                        {!svc.is_active && (
                          <span className="rounded bg-obsidian-800 px-1.5 py-0.5 text-[10px] font-medium uppercase text-zinc-400">
                            Oculto
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400">
                        {svc.duration_minutes} min ·{' '}
                        <span className="font-semibold text-royal-300">
                          {formatUsd(svc.price_usd)}
                        </span>{' '}
                        ({formatBs(Number(svc.price_usd) * currentRate)})
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleServiceActive(svc)}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          svc.is_active
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            : 'border-obsidian-600 bg-obsidian-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {svc.is_active ? 'Activo' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditService(svc)}
                        className="rounded-lg border border-obsidian-700 p-1.5 text-zinc-400 transition-colors hover:border-royal-500/50 hover:text-royal-200"
                        aria-label="Editar servicio"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeService(svc)}
                        className="rounded-lg border border-obsidian-700 p-1.5 text-zinc-400 transition-colors hover:border-barber-600/50 hover:text-barber-300"
                        aria-label="Eliminar servicio"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Formulario agregar nuevo servicio */}
        <form
          onSubmit={handleAddService}
          className="mt-5 rounded-xl border border-dashed border-obsidian-600 bg-obsidian-950/50 p-4"
        >
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-royal-300">
            Nuevo servicio
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-5">
              <label className="mb-1 block text-[11px] text-zinc-400">Nombre del servicio</label>
              <input
                type="text"
                required
                placeholder="Ej. Corte Niño"
                value={newService.name}
                onChange={(e) => setNewService((p) => ({ ...p, name: e.target.value }))}
                className="dark-input py-2.5"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] text-zinc-400">Minutos</label>
              <input
                type="number"
                required
                min="5"
                value={newService.duration_minutes}
                onChange={(e) =>
                  setNewService((p) => ({ ...p, duration_minutes: e.target.value }))
                }
                className="dark-input py-2.5"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] text-zinc-400">Precio ($)</label>
              <input
                type="number"
                required
                step="0.5"
                min="0"
                placeholder="10"
                value={newService.price_usd}
                onChange={(e) => setNewService((p) => ({ ...p, price_usd: e.target.value }))}
                className="dark-input py-2.5"
              />
            </div>
            <div className="sm:col-span-3">
              <button type="submit" disabled={addingService} className="royal-btn w-full py-2.5">
                {addingService ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Agregar
              </button>
            </div>
          </div>
          {serviceMsg && (
            <div className="mt-3">
              <FeedbackBanner type={serviceMsg.type} text={serviceMsg.text} />
            </div>
          )}
        </form>
      </section>

      {/* Perfil del barbero */}
      {barberProfile && (
        <section className="surface-card p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-royal-500/35 bg-royal-600/15 text-royal-300">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Mi perfil profesional</h2>
              <p className="text-xs text-zinc-400">
                Solo tú puedes editar tu tarjeta pública en la barbería.
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Nombre</label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                  className="dark-input"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Especialidad
                </label>
                <input
                  type="text"
                  value={profileForm.specialty}
                  onChange={(e) => setProfileForm((p) => ({ ...p, specialty: e.target.value }))}
                  className="dark-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  URL de foto (opcional)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={profileForm.avatar_url}
                  onChange={(e) => setProfileForm((p) => ({ ...p, avatar_url: e.target.value }))}
                  className="dark-input"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-obsidian-700 bg-obsidian-950/60 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-zinc-100">Visible para recibir citas</p>
                <p className="text-xs text-zinc-400">
                  Desactívalo temporalmente si estarás de vacaciones.
                </p>
              </div>
              <input
                type="checkbox"
                checked={profileForm.is_active}
                onChange={(e) => setProfileForm((p) => ({ ...p, is_active: e.target.checked }))}
                className="h-4 w-4 accent-barber-500"
              />
            </label>

            {profileMsg && <FeedbackBanner type={profileMsg.type} text={profileMsg.text} />}

            <div className="flex justify-end">
              <button type="submit" disabled={savingProfile} className="royal-btn">
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Guardar perfil
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

function FeedbackBanner({ type, text }) {
  const isOk = type === 'ok';
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
        isOk
          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
          : 'border-barber-600/40 bg-barber-600/10 text-barber-200'
      }`}
    >
      {isOk ? (
        <Check className="h-4 w-4 shrink-0 text-emerald-400" />
      ) : (
        <AlertCircle className="h-4 w-4 shrink-0 text-barber-500" />
      )}
      <span>{text}</span>
    </div>
  );
}
