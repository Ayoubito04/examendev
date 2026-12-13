// Caché en memoria del catálogo del panel (módulos y certificaciones con sus temas).
// Es el mismo para todos los usuarios: el filtrado por módulos asignados se hace después,
// en useCatalogoAdmin. Se vacía al cerrar sesión y tras cambios que afecten al catálogo.
let cache = null;

export const leerCatalogoAdmin = () => cache;

export const guardarCatalogoAdmin = (catalogo) => {
  cache = catalogo;
  return catalogo;
};

export const invalidarCatalogoAdmin = () => {
  cache = null;
};
