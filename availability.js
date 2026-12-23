// Horario operativo de la barbería (formato 24h)
export const BUSINESS_HOURS = {
  openHour: 9,   // 09:00 AM
  closeHour: 20, // 08:00 PM
  stepMinutes: 30,
};

export function timeToMinutes(timeStr) {
  const [h, m] = String(timeStr || '00:00').split(':').map(Number);
  return h * 60 + (m || 0);
}

export function minutesToTime(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function minutesToSqlTime(totalMinutes) {
  return `${minutesToTime(totalMinutes)}:00`;
}

/**
 * Genera los bloques horarios disponibles para una fecha y servicio,
 * descontando citas ocupadas, bloqueos del barbero y horas ya pasadas si es hoy.
 */
export function generateAvailableSlots({
  dateStr,
  serviceDuration,
  occupiedSlots = [],
  todayStr,
  now = new Date(),
}) {
  const startMin = BUSINESS_HOURS.openHour * 60;
  const closeMin = BUSINESS_HOURS.closeHour * 60;
  const step = BUSINESS_HOURS.stepMinutes;
  const isToday = dateStr === todayStr;
  const currentMinWithBuffer = now.getHours() * 60 + now.getMinutes() + 15;

  const busyRanges = occupiedSlots.map((slot) => ({
    start: timeToMinutes(slot.start_time),
    end: timeToMinutes(slot.end_time),
  }));

  const slots = [];

  for (let candidate = startMin; candidate + serviceDuration <= closeMin; candidate += step) {
    const candidateEnd = candidate + serviceDuration;

    // Ocultar horas pasadas si el cliente elige hoy
    if (isToday && candidate < currentMinWithBuffer) {
      continue;
    }

    const overlaps = busyRanges.some(
      (busy) => busy.start < candidateEnd && busy.end > candidate
    );

    slots.push({
      startTime: minutesToTime(candidate),
      endTime: minutesToTime(candidateEnd),
      sqlStart: minutesToSqlTime(candidate),
      sqlEnd: minutesToSqlTime(candidateEnd),
      available: !overlaps,
    });
  }

  return slots;
}
