import { useEffect, useState } from 'react';
import { AlertCircle, CalendarOff, Loader2, X } from 'lucide-react';
import { toLocalDateString } from '../../lib/format';

export default function BlockSlotModal({ open, onClose, onSave }) {
  const [date, setDate] = useState(toLocalDateString());
  const [fullDay, setFullDay] = useState(false);
  const [startTime, setStartTime] = useState('12:00');
  const [endTime, setEndTime] = useState('13:30');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      setDate(toLocalDateString());
      setFullDay(false);
      setStartTime('12:00');
      setEndTime('13:30');
      setReason('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const finalStart = fullDay ? '00:00:00' : `${startTime}:00`;
    const finalEnd = fullDay ? '23:59:00' : `${endTime}:00`;

    if (!date) {
      setError('Selecciona una fecha válida.');
      return;
    }

    if (!fullDay && finalEnd <= finalStart) {
      setError('La hora de fin debe ser posterior a la hora de inicio.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        date,
        start_time: finalStart,
        end_time: finalEnd,
        reason: reason.trim() || (fullDay ? 'Día libre' : 'Bloqueo manual'),
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'No se pudo guardar el bloqueo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="block-modal-title"
    >
      <div className="w-full max-w-md animate-fade-up rounded-t-3xl border border-obsidian-700 bg-obsidian-900 p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-royal-500/40 bg-royal-500/15 text-royal-300">
              <CalendarOff className="h-5 w-5" />
            </div>
            <div>
              <h2 id="block-modal-title" className="text-base font-semibold text-zinc-100">
                Bloquear disponibilidad
              </h2>
              <p className="text-xs text-zinc-400">
                Oculta un día libre o rango de horas en tu agenda pública.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-obsidian-800 hover:text-zinc-100"
            aria-label="Cerrar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="block-date" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Fecha
            </label>
            <input
              id="block-date"
              type="date"
              required
              min={toLocalDateString()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="dark-input"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-obsidian-700 bg-obsidian-950/60 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-zinc-100">Día completo libre</p>
              <p className="text-xs text-zinc-400">Bloquea toda la jornada (00:00 – 23:59)</p>
            </div>
            <input
              type="checkbox"
              checked={fullDay}
              onChange={(e) => setFullDay(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
          </label>

          {!fullDay && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="block-start"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Hora inicio
                </label>
                <input
                  id="block-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="dark-input"
                />
              </div>
              <div>
                <label
                  htmlFor="block-end"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Hora fin
                </label>
                <input
                  id="block-end"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="dark-input"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="block-reason"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Motivo (opcional)
            </label>
            <input
              id="block-reason"
              type="text"
              maxLength={80}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Almuerzo, diligencia personal, día libre..."
              className="dark-input"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-barber-600/45 bg-barber-600/10 px-3.5 py-2.5 text-xs text-barber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-barber-500" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="ghost-btn">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="royal-btn sm:min-w-[160px]">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Guardando...
                </>
              ) : (
                'Guardar bloqueo'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
