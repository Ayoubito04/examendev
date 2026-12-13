// Partida de trivia jugada sin sesión: se guarda para enviarla al ranking tras iniciar sesión.
import { puntuacionesApi } from '../api/puntuaciones.js';

const CLAVE = 'examendev:partida-pendiente';

// partida: { moduloId, respuestas: [{ pregunta_id, opcion_texto, tiempo_segundos }] }
// resumen: cálculo local (solo lo usa el modo demostración).
export function guardarPartidaPendiente(partida, resumen) {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ version: 2, partida, resumen }));
  } catch {
    // sin almacenamiento de sesión: la partida no se podrá recuperar
  }
}

function leerPendiente() {
  try {
    const guardada = JSON.parse(sessionStorage.getItem(CLAVE));
    // Las partidas guardadas con el formato anterior ya no las acepta el servidor: se descartan.
    if (guardada?.version !== 2 || !Array.isArray(guardada.partida?.respuestas)) {
      sessionStorage.removeItem(CLAVE);
      return null;
    }
    return guardada;
  } catch {
    return null;
  }
}

export function hayPartidaPendiente() {
  return Boolean(leerPendiente());
}

// Envía la partida pendiente (si la hay). Devuelve la respuesta de la API o null.
export async function enviarPartidaPendiente() {
  const guardada = leerPendiente();
  if (!guardada) return null;
  const respuesta = await puntuacionesApi.enviarPartida(guardada.partida, guardada.resumen);
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    // sin acceso: no pasa nada, ya está enviada
  }
  return respuesta;
}
