// Servicio del panel de gestión (roles editor y admin).
//
// Endpoints del backend (backend/src/routes/admin.routes.js), todos con token:
//   Editor y admin: GET /admin/mis-modulos, GET/POST /admin/preguntas, PATCH /admin/preguntas/:id/estado,
//                   DELETE /admin/preguntas/:id (el editor solo sobre sus módulos asignados)
//   Solo admin:     GET /admin/modulos, GET /admin/usuarios, PATCH /admin/usuarios/:id/rol | /nick,
//                   PUT /admin/usuarios/:id/modulos, DELETE /admin/usuarios/:id
// La seguridad la aplica el backend; el frontend solo oculta lo que el rol no puede usar.
import { USAR_MOCK } from './config.js';
import { ApiError, http } from './http.js';

const sinMock = () => {
  throw new ApiError('El panel de gestión necesita el backend: quita VITE_USAR_MOCK y arranca la API.', { status: 503 });
};

// Construye "?a=1&b=2" ignorando valores vacíos.
const consulta = (filtros = {}) => {
  const p = new URLSearchParams();
  Object.entries(filtros).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};

const real = {
  // ---------- Catálogo (para filtros y formulario) ----------
  async catalogo() {
    const [modulos, certificaciones] = await Promise.all([
      http('/modulos', { conToken: false }),
      http('/certificaciones?todas=true', { conToken: false }),
    ]);
    return { modulos: modulos ?? [], certificaciones: certificaciones ?? [] };
  },

  async temas({ moduloId, certificacionId }) {
    if (!moduloId && !certificacionId) return [];
    return (await http(`/temas${consulta({ modulo_id: moduloId, certificacion_id: certificacionId })}`, { conToken: false })) ?? [];
  },

  // ---------- Módulos asignados ----------
  // Editor: solo sus módulos; admin: todos. Incluye totales de preguntas y temas de cada módulo.
  async misModulos() {
    return (await http('/admin/mis-modulos'))?.modulos ?? [];
  },
  // Solo admin: todos los módulos con sus editores y la marca sin_editor.
  async listarModulos() {
    return (await http('/admin/modulos'))?.modulos ?? [];
  },

  // ---------- Preguntas ----------
  listarPreguntas(filtros) {
    return http(`/admin/preguntas${consulta(filtros)}`);
  },
  crearPregunta(datos) {
    return http('/admin/preguntas', { metodo: 'POST', cuerpo: datos });
  },
  cambiarEstadoPregunta(id, activa) {
    return http(`/admin/preguntas/${encodeURIComponent(id)}/estado`, { metodo: 'PATCH', cuerpo: { activa } });
  },
  borrarPregunta(id) {
    return http(`/admin/preguntas/${encodeURIComponent(id)}`, { metodo: 'DELETE' });
  },

  // ---------- Usuarios (solo admin) ----------
  listarUsuarios(filtros) {
    return http(`/admin/usuarios${consulta(filtros)}`);
  },
  cambiarRol(id, rol) {
    return http(`/admin/usuarios/${id}/rol`, { metodo: 'PATCH', cuerpo: { rol } });
  },
  cambiarNick(id, nick) {
    return http(`/admin/usuarios/${id}/nick`, { metodo: 'PATCH', cuerpo: { nick } });
  },
  // Reemplaza los módulos asignados a un editor por la lista indicada.
  asignarModulos(id, modulos) {
    return http(`/admin/usuarios/${id}/modulos`, { metodo: 'PUT', cuerpo: { modulos } });
  },
  borrarUsuario(id) {
    return http(`/admin/usuarios/${id}`, { metodo: 'DELETE' });
  },

  // ---------- Resumen ----------
  // Admin: totales de todo el banco a partir de los listados (limite=1) y estado de las asignaciones.
  // Editor: solo sus módulos, con los totales que ya trae /admin/mis-modulos.
  async resumen({ esAdmin }) {
    if (!esAdmin) {
      const modulos = await this.misModulos();
      const total = modulos.reduce((s, m) => s + (m.total_preguntas ?? 0), 0);
      const activas = modulos.reduce((s, m) => s + (m.preguntas_activas ?? 0), 0);
      return {
        preguntas: { total, activas, ocultas: total - activas },
        usuarios: null,
        asignaciones: null,
        modulos,
        certificaciones: [],
      };
    }
    const total = (r) => r?.total ?? 0;
    const [todas, activas, catalogo, usuarios, editores, admins, editoresSinModulo, modulosAdmin] = await Promise.all([
      this.listarPreguntas({ limite: 1 }),
      this.listarPreguntas({ limite: 1, activa: 'true' }),
      this.catalogo(),
      this.listarUsuarios({ limite: 1 }),
      this.listarUsuarios({ limite: 1, rol: 'editor' }),
      this.listarUsuarios({ limite: 1, rol: 'admin' }),
      this.listarUsuarios({ limite: 1, rol: 'editor', sin_modulos: 'true' }),
      this.listarModulos(),
    ]);
    return {
      preguntas: { total: total(todas), activas: total(activas), ocultas: total(todas) - total(activas) },
      usuarios: { total: total(usuarios), editores: total(editores), admins: total(admins) },
      asignaciones: {
        editoresSinModulo: total(editoresSinModulo),
        modulosSinEditor: modulosAdmin.filter((m) => m.sin_editor).length,
        totalModulos: modulosAdmin.length,
      },
      modulos: catalogo.modulos,
      certificaciones: catalogo.certificaciones,
    };
  },
};

const mock = Object.fromEntries(Object.keys(real).map((k) => [k, sinMock]));

export const adminApi = USAR_MOCK ? mock : real;

export const ROLES = [
  { id: 'usuario', nombre: 'Usuario' },
  { id: 'editor', nombre: 'Editor' },
  { id: 'admin', nombre: 'Administrador' },
];

export const DIFICULTADES = [
  { id: 'facil', nombre: 'Fácil' },
  { id: 'media', nombre: 'Media' },
  { id: 'dificil', nombre: 'Difícil' },
];
