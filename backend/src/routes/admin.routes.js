import { Router } from 'express';
import {
  misModulos,
  listarModulosAdmin,
  actualizarModulo,
  crearTemaModulo,
  actualizarTemaModulo,
  reordenarTemasModulo,
  borrarTemaModulo,
  estadisticasModulo,
  listarPreguntasAdmin,
  crearPregunta,
  editarPregunta,
  borrarPregunta,
  cambiarEstadoPregunta,
  listarUsuariosAdmin,
  cambiarRolUsuario,
  asignarModulos,
  cambiarNickUsuario,
  borrarUsuario,
  listarAuditoria,
} from '../controllers/admin.controller.js';
import {
  verificarToken,
  soloAdmin,
  soloEditorOAdmin,
  cargarModulosAsignados,
  cargarPregunta,
  cargarModulo,
} from '../middlewares/auth.middleware.js';
import { validarBody, validarQuery } from '../middlewares/validate.middleware.js';
import {
  crearPreguntaSchema,
  editarPreguntaSchema,
  listarPreguntasAdminSchema,
  estadoPreguntaSchema,
  listarUsuariosAdminSchema,
  cambiarRolSchema,
  cambiarNickUsuarioSchema,
  asignarModulosSchema,
  actualizarModuloSchema,
  crearTemaSchema,
  actualizarTemaSchema,
  reordenarTemasSchema,
  listarAuditoriaSchema,
} from '../schemas/admin.schema.js';

// Rutas de gestión y administración (/admin/* y /api/admin/*).
// - editor: soloEditorOAdmin + cargarModulosAsignados (desde BD en cada petición).
// - soloAdmin: endpoints exclusivos de administrador.
const router = Router();
const editor = [soloEditorOAdmin, cargarModulosAsignados];

router.use(verificarToken);

// GET /admin/yo -> comprueba la sesión privilegiada y devuelve modulos_asignados
router.get('/yo', ...editor, (req, res) => {
  const { id, nick, email, rol } = req.usuario;
  const modulos_asignados = req.modulosAsignados ?? [];
  res.json({ ok: true, usuario: { id: String(id), nick, email, rol, modulos_asignados } });
});

// Módulos del profesor / gestión de módulos
router.get('/mis-modulos', ...editor, misModulos);
router.get('/modulos', soloAdmin, listarModulosAdmin);
router.patch('/modulos/:id', ...editor, cargarModulo, validarBody(actualizarModuloSchema), actualizarModulo);
router.get('/modulos/:id/estadisticas', ...editor, cargarModulo, estadisticasModulo);

// Gestión de temas dentro de un módulo (editor del módulo o admin)
router.post('/modulos/:id/temas', ...editor, cargarModulo, validarBody(crearTemaSchema), crearTemaModulo);
router.patch('/modulos/:id/temas', ...editor, cargarModulo, validarBody(reordenarTemasSchema), reordenarTemasModulo);
router.patch('/modulos/:id/temas/:temaId', ...editor, cargarModulo, validarBody(actualizarTemaSchema), actualizarTemaModulo);
router.delete('/modulos/:id/temas/:temaId', ...editor, cargarModulo, borrarTemaModulo);

// Gestión de preguntas (restringido por módulos asignados para editores)
router.get('/preguntas', ...editor, validarQuery(listarPreguntasAdminSchema), listarPreguntasAdmin);
router.post('/preguntas', ...editor, validarBody(crearPreguntaSchema), crearPregunta);
router.patch('/preguntas/:id', ...editor, cargarPregunta, validarBody(editarPreguntaSchema), editarPregunta);
router.patch('/preguntas/:id/estado', ...editor, cargarPregunta, validarBody(estadoPreguntaSchema), cambiarEstadoPregunta);
router.delete('/preguntas/:id', ...editor, cargarPregunta, borrarPregunta);

// Gestión de usuarios y asignaciones (solo admin; el editor recibe 403)
router.get('/usuarios', soloAdmin, validarQuery(listarUsuariosAdminSchema), listarUsuariosAdmin);
router.patch('/usuarios/:id/rol', soloAdmin, validarBody(cambiarRolSchema), cambiarRolUsuario);
router.put('/usuarios/:id/modulos', soloAdmin, validarBody(asignarModulosSchema), asignarModulos);
router.patch('/usuarios/:id/nick', soloAdmin, validarBody(cambiarNickUsuarioSchema), cambiarNickUsuario);
router.delete('/usuarios/:id', soloAdmin, borrarUsuario);

// Auditoría del panel (solo admin)
router.get('/auditoria', soloAdmin, validarQuery(listarAuditoriaSchema), listarAuditoria);

export default router;
