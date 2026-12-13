import { useEffect, useMemo, useState } from 'react';
import { adminApi } from '../api/admin.js';
import { guardarCatalogoAdmin, leerCatalogoAdmin } from '../api/cacheCatalogoAdmin.js';
import { useAuth } from '../context/AuthContext.jsx';
import { usePeticion } from './usePeticion.js';
import { leerOrigen } from '../pages/panel/SelectorOrigen.jsx';

// Lo que cada rol ve del catálogo: el admin, todo; el editor, solo sus módulos y ninguna
// certificación (en la fase 1 las certificaciones son solo del admin).
export function filtrarCatalogo(catalogo, { esAdmin, modulosAsignados }) {
  if (!catalogo || esAdmin) return catalogo;
  return {
    modulos: catalogo.modulos.filter((m) => modulosAsignados.includes(m.id)),
    certificaciones: [],
  };
}

// Catálogo (módulos + certificaciones) cacheado para toda la sesión del panel y filtrado por rol.
export function useCatalogoAdmin() {
  const { esAdmin, modulosAsignados } = useAuth();
  const peticion = usePeticion(async () => leerCatalogoAdmin() ?? guardarCatalogoAdmin(await adminApi.catalogo()), []);
  const datos = useMemo(
    () => filtrarCatalogo(peticion.datos, { esAdmin, modulosAsignados }),
    [peticion.datos, esAdmin, modulosAsignados],
  );
  return { ...peticion, datos };
}

// Temas del origen elegido ("modulo:<id>" o "certificacion:<id>").
// Los de los módulos ya vienen en el catálogo; los de certificaciones se piden a /temas.
export function useTemas(catalogo, origen) {
  const [temas, setTemas] = useState([]);
  useEffect(() => {
    const { moduloId, certificacionId } = leerOrigen(origen);
    if (!catalogo || (!moduloId && !certificacionId)) {
      setTemas([]);
      return;
    }
    const modulo = moduloId && catalogo.modulos.find((m) => m.id === moduloId);
    if (modulo?.temas) {
      setTemas(modulo.temas);
      return;
    }
    let activo = true;
    adminApi
      .temas({ moduloId, certificacionId })
      .then((t) => activo && setTemas(t))
      .catch(() => activo && setTemas([]));
    return () => {
      activo = false;
    };
  }, [catalogo, origen]);
  return temas;
}
