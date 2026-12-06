// Catálogo de preguntas servido por el backend (PostgreSQL).
//
// GET /api/catalogo-completo devuelve solo las preguntas activas, así que lo que se crea,
// oculta o borra en el panel de gestión es lo que ven los tests, la trivia y el repaso.
// Los módulos (nombres, ciclos, temas) siguen en src/data/modulos.js.
import { http } from './http.js';

// Convierte una fila de la API al formato que usan Quiz, Trivia y las estadísticas.
export const normalizarPregunta = (p) => ({
  id: p.id,
  moduloId: p.moduloId ?? p.modulo_id ?? null,
  certificacionId: p.certificacionId ?? p.certificacion_id ?? null,
  tema: Number.isInteger(p.tema) ? p.tema : 0,
  enunciado: p.enunciado,
  opciones: Array.isArray(p.opciones) ? p.opciones : [],
  correcta: Number.isInteger(p.correcta) ? p.correcta : 0,
  explicacion: p.explicacion ?? '',
  codigo: p.codigo ?? null,
  dificultad: p.dificultad ?? 'media',
});

export async function cargarCatalogo() {
  const datos = await http('/catalogo-completo', { conToken: false });
  const porOrigen = {};
  Object.values(datos?.preguntasPorModulo ?? {})
    .flat()
    .map(normalizarPregunta)
    .filter((p) => p.opciones.length >= 2)
    .forEach((p) => {
      const clave = p.moduloId ?? p.certificacionId;
      if (!clave) return;
      (porOrigen[clave] ??= []).push(p);
    });
  return porOrigen;
}
