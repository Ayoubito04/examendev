import jwt from 'jsonwebtoken';
import { query } from '../db/pool.js';
import { JWT_SECRET } from '../config/env.js';

// Busca al usuario en PostgreSQL únicamente a partir del id firmado en el JWT
async function resolverUsuarioEnBd(payload) {
  if (!payload?.id) return null;

  const resId = await query(
    'SELECT id, nick, email, rol FROM usuarios WHERE id = $1 LIMIT 1',
    [payload.id]
  );
  return resId.rowCount > 0 ? resId.rows[0] : null;
}

// Devuelve el array de modulo_id asignados a un usuario (solo para rol 'editor'; [] para el resto).
export async function obtenerModulosAsignadosUsuario(usuarioId, rol) {
  if (rol !== 'editor') return [];
  const r = await query(
    'SELECT modulo_id FROM editor_modulos WHERE usuario_id = $1 ORDER BY modulo_id ASC',
    [usuarioId]
  );
  return r.rows.map((x) => x.modulo_id);
}

// Middleware obligatorio para rutas privadas (ej. GET /perfil, POST /puntuaciones, GET /ranking)
export async function verificarToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      mensaje: 'Tienes que iniciar sesión.',
      error: 'No autorizado. Debes iniciar sesión (falta token Bearer).',
    });
  }

  const token = authHeader.split(' ')[1];
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({
      mensaje: 'La sesión ha caducado. Vuelve a iniciar sesión.',
      error: 'Token inválido o sesión expirada.',
    });
  }

  try {
    const usuarioBd = await resolverUsuarioEnBd(payload);
    if (!usuarioBd) {
      return res.status(401).json({
        mensaje: 'La sesión ha caducado. Vuelve a iniciar sesión.',
        error: 'Token inválido o sesión expirada.',
      });
    }

    req.usuario = usuarioBd;
    req.tokenVerificado = true;
    return next();
  } catch (err) {
    console.error('Error verificando usuario en BD:', err);
    return res.status(500).json({
      mensaje: 'Error interno al verificar la sesión.',
      error: 'Error al consultar el usuario en la base de datos.',
    });
  }
}

// Middleware opcional (ej. en GET /preguntas o GET /progreso)
export async function tokenOpcional(req, _res, next) {
  req.usuario = null;
  req.tokenVerificado = false;

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.split(' ')[1];
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return next();
  }

  try {
    const usuarioBd = await resolverUsuarioEnBd(payload);
    if (usuarioBd) {
      req.usuario = usuarioBd;
      req.tokenVerificado = true;
    }
  } catch (err) {
    console.error('Error verificando usuario opcional en BD:', err);
  }

  return next();
}

// Middleware genérico por rol. Usar SIEMPRE después de verificarToken:
//   router.post('/admin/preguntas', verificarToken, soloEditorOAdmin, controlador)
//   router.patch('/admin/usuarios/:id/rol', verificarToken, soloAdmin, controlador)
// El rol se lee de la BD (no del JWT) y exige un JWT válido.
export function requerirRol(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario || !req.tokenVerificado) {
      return res.status(401).json({
        mensaje: 'Tienes que iniciar sesión.',
        error: 'No autorizado. Se requiere un token válido.',
      });
    }
    if (!rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({
        mensaje: 'No tienes permisos para realizar esta acción.',
        error: `Acceso restringido a: ${rolesPermitidos.join(', ')}.`,
      });
    }
    next();
  };
}

export const soloAdmin = requerirRol('admin');
export const soloEditorOAdmin = requerirRol('editor', 'admin');

// Carga en req.modulosAsignados los módulos asignados al editor desde BD (siempre la fuente de verdad).
// Para el admin vale null (= acceso a todos los módulos y certificaciones).
export async function cargarModulosAsignados(req, _res, next) {
  try {
    if (req.usuario.rol === 'admin') {
      req.modulosAsignados = null;
      return next();
    }
    const r = await query(
      'SELECT modulo_id FROM editor_modulos WHERE usuario_id = $1 ORDER BY modulo_id ASC',
      [req.usuario.id]
    );
    req.modulosAsignados = r.rows.map((x) => x.modulo_id);
    next();
  } catch (err) {
    next(err);
  }
}

export const puedeGestionar = (req, moduloId) =>
  req.modulosAsignados === null ||
  (Boolean(moduloId) && req.modulosAsignados.includes(moduloId));

export const sinPermisoModulo = (res) =>
  res.status(403).json({
    mensaje: 'Este módulo no está asignado a tu cuenta.',
    error: 'Módulo fuera de tus asignaciones.',
  });

// Para rutas /preguntas/:id: localiza la pregunta y comprueba que el editor tiene permiso sobre su módulo.
export async function cargarPregunta(req, res, next) {
  try {
    const id = req.params.id?.trim();
    if (!id) {
      return res.status(400).json({ mensaje: 'ID de pregunta no válido.', error: 'ID de pregunta no válido.' });
    }
    const r = await query(
      'SELECT id, modulo_id, certificacion_id, tema_id FROM preguntas WHERE id = $1',
      [id]
    );
    if (r.rowCount === 0) {
      return res.status(404).json({ mensaje: 'Pregunta no encontrada.', error: 'Pregunta no encontrada.' });
    }
    if (!puedeGestionar(req, r.rows[0].modulo_id)) return sinPermisoModulo(res);
    req.pregunta = r.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

// Para rutas /modulos/:id (y subrutas /temas, /estadisticas): comprueba que el módulo existe y pertenece al editor.
export async function cargarModulo(req, res, next) {
  try {
    const moduloId = req.params.id?.trim();
    if (!moduloId) {
      return res.status(400).json({ mensaje: 'ID de módulo no válido.', error: 'ID de módulo no válido.' });
    }
    const r = await query(
      'SELECT id, nombre, descripcion, hoja_ruta_md, activo FROM modulos WHERE id = $1',
      [moduloId]
    );
    if (r.rowCount === 0) {
      return res.status(404).json({ mensaje: 'Módulo no encontrado.', error: 'Módulo no encontrado.' });
    }
    if (!puedeGestionar(req, moduloId)) return sinPermisoModulo(res);
    req.modulo = r.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}
