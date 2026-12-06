// Título de la pestaña del navegador para cada ruta. Lo aplica Layout al cambiar de página,
// así los lectores de pantalla anuncian dónde estás y el historial distingue cada página.
import { MODULOS } from '../data/modulos.js';
import { SITE } from '../config.js';

const TITULO_INICIO = `${SITE.nombre} · Practica tu examen de DAM, DAW, ASIR y SMR`;

const TITULOS = {
  '/': TITULO_INICIO,
  '/temario': 'Temario',
  '/certificaciones': 'Certificaciones',
  '/progreso': 'Mi progreso',
  '/ranking': 'Ranking',
  '/perfil': 'Mi perfil',
  '/login': 'Iniciar sesión',
  '/registro': 'Crear cuenta',
  '/recuperar': 'Recuperar contraseña',
  '/restablecer': 'Nueva contraseña',
  '/contacto': 'Contacto',
  '/normas': 'Normas de la comunidad',
  '/privacidad': 'Política de privacidad',
  '/aviso-legal': 'Aviso legal',
  '/panel': 'Panel de gestión',
  '/panel/preguntas': 'Banco de preguntas · Panel',
  '/panel/preguntas/nueva': 'Nueva pregunta · Panel',
  '/panel/usuarios': 'Usuarios · Panel',
};

const NO_ENCONTRADA = 'Página no encontrada';

function nombreDe(pathname) {
  const ruta = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (ruta in TITULOS) return TITULOS[ruta];

  const test = ruta.match(/^\/test\/([^/]+)$/);
  if (test) {
    const modulo = MODULOS.find((m) => m.id === decodeURIComponent(test[1]));
    return modulo ? `Test de ${modulo.nombre}` : NO_ENCONTRADA;
  }

  return NO_ENCONTRADA;
}

export function tituloDeRuta(pathname) {
  const nombre = nombreDe(pathname);
  return nombre === TITULO_INICIO ? nombre : `${nombre} · ${SITE.nombre}`;
}
