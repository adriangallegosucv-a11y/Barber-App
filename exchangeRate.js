export const BCV_API_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';
const BCV_TIMEOUT_MS = 4500;

/**
 * Obtiene la tasa oficial del dólar BCV desde DolarApi (campo `promedio`).
 * Usa timeout con AbortController para no bloquear la carga de la página.
 */
export async function fetchBcvRate({ timeoutMs = BCV_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(BCV_API_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`La API respondió con estado ${response.status}.`);
    }

    const data = await response.json();
    const rawRate = Number(data?.promedio);

    if (!Number.isFinite(rawRate) || rawRate <= 0) {
      throw new Error('La API no devolvió un valor válido en el campo promedio.');
    }

    const rate = Math.round(rawRate * 100) / 100;

    return {
      rate,
      updatedAt: data?.fechaActualizacion || null,
      source: 'bcv',
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al consultar la tasa BCV.');
    }
    throw new Error(err?.message || 'No se pudo obtener la tasa BCV en este momento.');
  } finally {
    clearTimeout(timerId);
  }
}
