const STATUS_STYLES = {
  pendiente: {
    label: 'Pendiente',
    classes: 'border-barber-600/45 bg-barber-600/15 text-barber-300',
    dot: 'bg-barber-500',
  },
  confirmada: {
    label: 'Confirmada',
    classes: 'border-royal-500/45 bg-royal-500/15 text-royal-300',
    dot: 'bg-royal-400',
  },
  completada: {
    label: 'Completada',
    classes: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  cancelada: {
    label: 'Cancelada',
    classes: 'border-zinc-600/50 bg-zinc-700/25 text-zinc-400',
    dot: 'bg-zinc-500',
  },
};

export default function StatusBadge({ status }) {
  const config = STATUS_STYLES[status] || STATUS_STYLES.pendiente;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${config.classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}
