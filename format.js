export function formatUsd(amount) {
  const num = Number(amount || 0);
  return `$${num.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatBs(amount) {
  const num = Number(amount || 0);
  return `Bs. ${num.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatRate(rate) {
  const num = Number(rate || 0);
  return num.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function toLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(baseDate, days) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

export function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatReadableDate(dateStr) {
  const date = parseLocalDate(dateStr);
  return date.toLocaleDateString('es-VE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function formatShortDate(dateStr) {
  const date = parseLocalDate(dateStr);
  return date.toLocaleDateString('es-VE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/** Convierte "HH:MM:SS" o "HH:MM" a formato 12h legible (ej. "2:30 p. m.") */
export function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr || 0);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function normalizeTimeHHMM(timeStr) {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

export function cleanPhoneForWhatsApp(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) {
    return `58${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('4')) {
    return `58${digits}`;
  }
  return digits;
}

export function buildBookingWhatsAppUrl({
  shopWhatsapp,
  barberName,
  serviceName,
  durationMinutes,
  dateStr,
  startTime,
  endTime,
  clientName,
  clientPhone,
  paymentMethod,
  amountUsd,
  amountBs,
  paymentReference,
}) {
  const target = cleanPhoneForWhatsApp(shopWhatsapp);
  const paymentLine =
    paymentMethod === 'pago_movil'
      ? `Pago Móvil (${formatBs(amountBs)} | Ref: ${paymentReference})`
      : `Efectivo / Divisa (${formatUsd(amountUsd)} en el local)`;

  const lines = [
    `Hola, acabo de agendar una cita en *Barber App* 💈`,
    ``,
    `• *Cliente:* ${clientName}`,
    `• *Teléfono:* ${clientPhone}`,
    `• *Barbero:* ${barberName}`,
    `• *Servicio:* ${serviceName} (${durationMinutes} min)`,
    `• *Fecha:* ${formatReadableDate(dateStr)}`,
    `• *Hora:* ${formatTime12h(startTime)} – ${formatTime12h(endTime)}`,
    `• *Pago:* ${paymentLine}`,
    ``,
    paymentMethod === 'pago_movil'
      ? `Adjunto mi comprobante para confirmar la reserva.`
      : `Quedo atento a la confirmación de mi turno. ¡Gracias!`,
  ];

  return `https://wa.me/${target}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildClientWhatsAppUrl({ clientPhone, clientName, dateStr, startTime, serviceName }) {
  const target = cleanPhoneForWhatsApp(clientPhone);
  const msg = `Hola ${clientName}, te escribimos de *Barber App* respecto a tu cita de *${serviceName}* el ${formatReadableDate(dateStr)} a las ${formatTime12h(startTime)}.`;
  return `https://wa.me/${target}?text=${encodeURIComponent(msg)}`;
}
