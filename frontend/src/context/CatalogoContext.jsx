import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { cargarCatalogo } from '../api/catalogo.js';

const CatalogoContext = createContext(null);

const VACIO = [];

// Descarga una vez el banco de preguntas desde la API y lo comparte con toda la app.
export function CatalogoProvider({ children }) {
  const [estado, setEstado] = useState({ cargando: true, error: null, porOrigen: {} });

  const cargar = useCallback(async () => {
    setEstado((e) => ({ ...e, cargando: true, error: null }));
    try {
      const porOrigen = await cargarCatalogo();
      setEstado({ cargando: false, error: null, porOrigen });
    } catch (error) {
      setEstado((e) => ({ ...e, cargando: false, error }));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const valor = useMemo(() => {
    const { porOrigen } = estado;
    const porId = {};
    let total = 0;
    Object.values(porOrigen).forEach((lista) => {
      total += lista.length;
      lista.forEach((p) => {
        porId[p.id] = p;
      });
    });
    const listo = !estado.cargando && !estado.error;
    return {
      cargando: estado.cargando,
      error: estado.error,
      listo,
      reintentar: cargar,
      totalPreguntas: total,
      // Preguntas activas de un módulo o certificación ([] mientras carga).
      preguntasDe: (origenId) => porOrigen[origenId] ?? VACIO,
      contarPreguntas: (origenId) => (listo ? (porOrigen[origenId]?.length ?? 0) : null),
      preguntaPorId: (id) => porId[id] ?? null,
    };
  }, [estado, cargar]);

  return <CatalogoContext.Provider value={valor}>{children}</CatalogoContext.Provider>;
}

export function useCatalogo() {
  const ctx = useContext(CatalogoContext);
  if (!ctx) throw new Error('useCatalogo debe usarse dentro de <CatalogoProvider>');
  return ctx;
}
