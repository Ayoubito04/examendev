/**
 * Pruebas de aceptación del backend (Sección 6 del plan de asignación de módulos a editores).
 * Ejecutar con: node src/tests/permisos.test.mjs (requiere servidor activo y PostgreSQL).
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { pool, query } from '../db/pool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const BASE_URL = process.env.TEST_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

async function api(method, ruta, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${ruta}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function run() {
  const sufijo = Date.now().toString(36);
  const editorEmail = `editor_test_${sufijo}@examendev.local`;
  const editorNick = `ed_${sufijo}`;
  const normalEmail = `user_test_${sufijo}@examendev.local`;
  const normalNick = `us_${sufijo}`;
  const pass = 'TestPass1234';

  let adminToken = null;
  let editorToken = null;
  let normalToken = null;
  let editorId = null;
  let normalId = null;
  let preguntaACreada = null;
  let preguntaBCreada = null;
  let preguntaCertCreada = null;
  let temaCreadoId = null;
  let partidaCreadaId = null;
  let moduloA = null;
  let moduloB = null;
  let temaA = null;
  let temaB = null;
  let temaCert = null;
  let descOriginalA = null;
  let hojaOriginalA = null;

  try {
    // 0. Healthcheck y login de admin
    const health = await api('GET', '/health');
    assert.equal(health.status, 200, 'Healthcheck debe responder 200');

    const loginAdmin = await api('POST', '/auth/login', {
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(loginAdmin.status, 200, `Login admin falló: ${JSON.stringify(loginAdmin.data)}`);
    adminToken = loginAdmin.data.token;
    assert.deepEqual(loginAdmin.data.usuario.modulos_asignados, [], 'Admin debe devolver modulos_asignados: []');

    // Obtener 2 módulos con temas y 1 tema de certificación (si existe)
    const resMods = await query(`
      SELECT m.id, m.descripcion, m.hoja_ruta_md, MIN(t.id) AS tema_id
      FROM modulos m
      JOIN temas t ON t.modulo_id = m.id
      GROUP BY m.id
      ORDER BY m.id ASC
      LIMIT 2
    `);
    assert.ok(resMods.rowCount >= 2, 'Se necesitan al menos 2 módulos con temas en BD');
    moduloA = resMods.rows[0].id;
    temaA = resMods.rows[0].tema_id;
    descOriginalA = resMods.rows[0].descripcion;
    hojaOriginalA = resMods.rows[0].hoja_ruta_md;
    moduloB = resMods.rows[1].id;
    temaB = resMods.rows[1].tema_id;

    const resCertTema = await query('SELECT id, certificacion_id FROM temas WHERE certificacion_id IS NOT NULL LIMIT 1');
    temaCert = resCertTema.rows[0] || null;

    // Registrar usuario editor (aún con rol usuario) y usuario normal
    const regEditor = await api('POST', '/auth/registro', {
      body: { nick: editorNick, email: editorEmail, password: pass },
    });
    assert.equal(regEditor.status, 201, `Registro editor falló: ${JSON.stringify(regEditor.data)}`);
    editorId = regEditor.data.usuario.id;
    editorToken = regEditor.data.token;

    const regNormal = await api('POST', '/auth/registro', {
      body: { nick: normalNick, email: normalEmail, password: pass },
    });
    assert.equal(regNormal.status, 201);
    normalId = regNormal.data.usuario.id;
    normalToken = regNormal.data.token;

    // 1. Prueba aceptación: Un usuario normal sigue recibiendo 403 en todo /admin/* y /studio/datos
    for (const [m, r] of [
      ['GET', '/admin/yo'],
      ['GET', '/admin/mis-modulos'],
      ['GET', '/admin/preguntas'],
      ['GET', '/admin/modulos'],
      ['GET', '/admin/usuarios'],
      ['GET', '/admin/auditoria'],
    ]) {
      const resp = await api(m, r, { token: normalToken });
      assert.equal(resp.status, 403, `Usuario normal debe recibir 403 en ${m} ${r}, obtuvo ${resp.status}`);
    }
    // /studio no existe en producción (404); en desarrollo exige token de admin (401 sin token, 403 con usuario normal).
    const studioNormal = await api('GET', '/studio/datos?tabla=usuarios', { token: normalToken });
    const studioSinToken = await api('GET', '/studio/datos?tabla=usuarios');
    if (studioSinToken.status === 404) {
      assert.equal(studioNormal.status, 404, '/studio debe estar desactivado del todo en producción');
    } else {
      assert.equal(studioNormal.status, 403, `Usuario normal debe recibir 403 en /studio/datos, obtuvo ${studioNormal.status}`);
      assert.equal(studioSinToken.status, 401, '/studio/datos sin token debe responder 401');
    }
    console.log('✔ [1] Usuario normal recibe 403 en /admin/* y /studio/datos está protegido');

    // 2. Subir a editor sin módulos -> comprobar ?sin_modulos=true y GET /admin/preguntas vacío
    const upRol = await api('PATCH', `/admin/usuarios/${editorId}/rol`, {
      token: adminToken,
      body: { rol: 'editor' },
    });
    assert.equal(upRol.status, 200);
    assert.equal(upRol.data.usuario.rol, 'editor');

    const sinModsList = await api('GET', `/admin/usuarios?sin_modulos=true&q=${editorNick}`, { token: adminToken });
    assert.equal(sinModsList.status, 200);
    assert.equal(sinModsList.data.usuarios.length, 1, 'Editor sin módulos debe aparecer en ?sin_modulos=true');

    const pregSinMods = await api('GET', '/admin/preguntas', { token: editorToken });
    assert.equal(pregSinMods.status, 200);
    assert.deepEqual(pregSinMods.data.preguntas, [], 'Editor sin módulos debe recibir lista vacía');
    assert.equal(pregSinMods.data.total, 0);

    const misModsVacio = await api('GET', '/admin/mis-modulos', { token: editorToken });
    assert.equal(misModsVacio.status, 200);
    assert.deepEqual(misModsVacio.data.modulos, []);
    console.log('✔ [2] Editor sin módulos recibe lista vacía y aparece en ?sin_modulos=true');

    // 3. Asignar módulo A al editor y comprobar login / /auth/yo / /admin/yo / /admin/mis-modulos
    const asignarA = await api('PUT', `/admin/usuarios/${editorId}/modulos`, {
      token: adminToken,
      body: { modulos: [moduloA] },
    });
    assert.equal(asignarA.status, 200);
    assert.deepEqual(asignarA.data.modulos_asignados, [moduloA]);

    const loginEd = await api('POST', '/auth/login', { body: { email: editorEmail, password: pass } });
    assert.equal(loginEd.status, 200);
    assert.deepEqual(loginEd.data.usuario.modulos_asignados, [moduloA]);
    editorToken = loginEd.data.token;

    const authYo = await api('GET', '/auth/yo', { token: editorToken });
    assert.equal(authYo.status, 200);
    assert.deepEqual(authYo.data.modulos_asignados, [moduloA]);

    const adminYo = await api('GET', '/admin/yo', { token: editorToken });
    assert.equal(adminYo.status, 200);
    assert.deepEqual(adminYo.data.usuario.modulos_asignados, [moduloA]);

    const misModsA = await api('GET', '/admin/mis-modulos', { token: editorToken });
    assert.equal(misModsA.status, 200);
    assert.equal(misModsA.data.modulos.length, 1);
    assert.equal(misModsA.data.modulos[0].id, moduloA);
    console.log('✔ [3] Asignación de módulo A reflejada en login, /auth/yo, /admin/yo y /admin/mis-modulos');

    // 4. Editor con módulo A intenta POST /admin/preguntas en módulo B -> 403; en A -> 201
    const postB = await api('POST', '/admin/preguntas', {
      token: editorToken,
      body: {
        modulo_id: moduloB,
        tema_id: temaB,
        enunciado: 'Pregunta de prueba en módulo B ajeno',
        dificultad: 'media',
        opciones: [
          { texto: 'Opción 1', es_correcta: true },
          { texto: 'Opción 2', es_correcta: false },
        ],
      },
    });
    assert.equal(postB.status, 403, `POST en módulo B ajeno debe ser 403, obtuvo ${postB.status}`);

    const postA = await api('POST', '/admin/preguntas', {
      token: editorToken,
      body: {
        modulo_id: moduloA,
        tema_id: temaA,
        enunciado: 'Pregunta de prueba en módulo A propio',
        dificultad: 'facil',
        opciones: [
          { texto: 'Correcta A', es_correcta: true },
          { texto: 'Incorrecta A', es_correcta: false },
        ],
      },
    });
    assert.equal(postA.status, 201, `POST en módulo A propio debe ser 201, obtuvo ${postA.status}`);
    preguntaACreada = postA.data.pregunta;
    console.log('✔ [4] POST /admin/preguntas bloquea módulo B (403) y permite módulo A (201)');

    // 5. Editor pide GET /admin/preguntas?modulo_id=B -> 403; sin filtro -> solo ve preguntas de A
    const getB = await api('GET', `/admin/preguntas?modulo_id=${moduloB}`, { token: editorToken });
    assert.equal(getB.status, 403);

    const getSinFiltro = await api('GET', '/admin/preguntas?limite=50', { token: editorToken });
    assert.equal(getSinFiltro.status, 200);
    assert.ok(getSinFiltro.data.preguntas.length > 0);
    assert.ok(
      getSinFiltro.data.preguntas.every((p) => p.modulo_id === moduloA),
      'Todas las preguntas listadas deben ser del módulo A'
    );
    console.log('✔ [5] GET /admin/preguntas?modulo_id=B -> 403; sin filtro solo devuelve módulo A');

    // 6. Editor intenta PATCH /estado, PATCH edición y DELETE sobre pregunta de B -> 403; inexistente -> 404
    const crearBAdmin = await api('POST', '/admin/preguntas', {
      token: adminToken,
      body: {
        modulo_id: moduloB,
        tema_id: temaB,
        enunciado: 'Pregunta de prueba en B creada por admin',
        dificultad: 'media',
        opciones: [
          { texto: 'Op B1', es_correcta: true },
          { texto: 'Op B2', es_correcta: false },
        ],
      },
    });
    assert.equal(crearBAdmin.status, 201);
    preguntaBCreada = crearBAdmin.data.pregunta;

    const patchEstadoB = await api('PATCH', `/admin/preguntas/${preguntaBCreada.id}/estado`, {
      token: editorToken,
      body: { activa: false },
    });
    assert.equal(patchEstadoB.status, 403);

    const deleteB = await api('DELETE', `/admin/preguntas/${preguntaBCreada.id}`, { token: editorToken });
    assert.equal(deleteB.status, 403);

    const patchEstado404 = await api('PATCH', '/admin/preguntas/id-que-no-existe-999/estado', {
      token: editorToken,
      body: { activa: false },
    });
    assert.equal(patchEstado404.status, 404);

    const delete404 = await api('DELETE', '/admin/preguntas/id-que-no-existe-999', { token: editorToken });
    assert.equal(delete404.status, 404);
    console.log('✔ [6] PATCH /estado y DELETE en pregunta ajena -> 403; inexistente -> 404');

    // 7. Editor intenta crear pregunta de certificación -> 403; admin sí puede
    if (temaCert) {
      const postCertEditor = await api('POST', '/admin/preguntas', {
        token: editorToken,
        body: {
          certificacion_id: temaCert.certificacion_id,
          tema_id: temaCert.id,
          enunciado: 'Pregunta de certificación intentada por editor',
          dificultad: 'media',
          opciones: [
            { texto: 'Cert 1', es_correcta: true },
            { texto: 'Cert 2', es_correcta: false },
          ],
        },
      });
      assert.equal(postCertEditor.status, 403, 'Editor no debe poder crear preguntas de certificación');

      const postCertAdmin = await api('POST', '/admin/preguntas', {
        token: adminToken,
        body: {
          certificacion_id: temaCert.certificacion_id,
          tema_id: temaCert.id,
          enunciado: 'Pregunta de certificación creada por admin',
          dificultad: 'media',
          opciones: [
            { texto: 'Cert 1', es_correcta: true },
            { texto: 'Cert 2', es_correcta: false },
          ],
        },
      });
      assert.equal(postCertAdmin.status, 201, 'Admin sí debe poder crear preguntas de certificación');
      preguntaCertCreada = postCertAdmin.data.pregunta;
      console.log('✔ [7] Pregunta de certificación: editor -> 403, admin -> 201');
    } else {
      console.log('⚠ [7] Omitido: no hay temas de certificación en BD');
    }

    // 8. Editor edita una pregunta -> el histórico de respuestas conserva su opcion_id
    const opcionCorrectaOriginal = preguntaACreada.opciones.find((o) => o.es_correcta);
    const opcionIncorrectaOriginal = preguntaACreada.opciones.find((o) => !o.es_correcta);

    const resPartida = await query(
      `INSERT INTO partidas (usuario_id, modulo_id, modo, aciertos, fallos, puntos_obtenidos, finalizada)
       VALUES ($1, $2, 'practica', 1, 0, 100, TRUE) RETURNING id`,
      [Number(normalId), moduloA]
    );
    partidaCreadaId = resPartida.rows[0].id;

    const resResp = await query(
      `INSERT INTO respuestas (partida_id, usuario_id, pregunta_id, opcion_id, es_correcta, puntos_sumados)
       VALUES ($1, $2, $3, $4, TRUE, 100) RETURNING id`,
      [partidaCreadaId, Number(normalId), preguntaACreada.id, opcionCorrectaOriginal.id]
    );
    const respuestaId = resResp.rows[0].id;

    const editA = await api('PATCH', `/admin/preguntas/${preguntaACreada.id}`, {
      token: editorToken,
      body: {
        tema_id: temaA,
        enunciado: 'Enunciado editado por el profesor del módulo A',
        dificultad: 'dificil',
        opciones: [
          { id: opcionCorrectaOriginal.id, texto: 'Correcta A (editada)', es_correcta: true },
          { id: opcionIncorrectaOriginal.id, texto: 'Incorrecta A (editada)', es_correcta: false },
          { texto: 'Nueva opción C', es_correcta: false },
        ],
      },
    });
    assert.equal(editA.status, 200, `PATCH pregunta A falló: ${JSON.stringify(editA.data)}`);
    assert.equal(editA.data.pregunta.opciones.length, 3);

    const checkResp = await query('SELECT opcion_id FROM respuestas WHERE id = $1', [respuestaId]);
    assert.equal(
      Number(checkResp.rows[0].opcion_id),
      Number(opcionCorrectaOriginal.id),
      'respuestas.opcion_id debe conservarse al editar la pregunta'
    );
    console.log('✔ [8] PATCH /admin/preguntas/:id conserva respuestas.opcion_id en histórico');

    // 9. Endpoints de módulo: PATCH /admin/modulos/:id, CRUD temas, estadisticas, GET /admin/modulos
    const patchModB = await api('PATCH', `/admin/modulos/${moduloB}`, {
      token: editorToken,
      body: { descripcion: 'Intento no autorizado' },
    });
    assert.equal(patchModB.status, 403);

    const patchModA = await api('PATCH', `/admin/modulos/${moduloA}`, {
      token: editorToken,
      body: { descripcion: 'Descripción editada test', hoja_ruta_md: '# Hoja de ruta test' },
    });
    assert.equal(patchModA.status, 200);
    assert.equal(patchModA.data.modulo.tiene_hoja_ruta, true);

    const postTemaA = await api('POST', `/admin/modulos/${moduloA}/temas`, {
      token: editorToken,
      body: { nombre: 'Tema temporal de prueba' },
    });
    assert.equal(postTemaA.status, 201);
    temaCreadoId = postTemaA.data.tema.id;

    const patchTemaA = await api('PATCH', `/admin/modulos/${moduloA}/temas/${temaCreadoId}`, {
      token: editorToken,
      body: { nombre: 'Tema temporal renombrado', orden: 99 },
    });
    assert.equal(patchTemaA.status, 200);
    assert.equal(patchTemaA.data.tema.nombre, 'Tema temporal renombrado');

    // Intentar borrar temaA (tiene preguntas) -> 409
    const delTemaConPreg = await api('DELETE', `/admin/modulos/${moduloA}/temas/${temaA}`, { token: editorToken });
    assert.equal(delTemaConPreg.status, 409, 'Borrar un tema con preguntas debe devolver 409');

    // Borrar tema temporal sin preguntas -> 200
    const delTemaVacio = await api('DELETE', `/admin/modulos/${moduloA}/temas/${temaCreadoId}`, { token: editorToken });
    assert.equal(delTemaVacio.status, 200);
    temaCreadoId = null;

    const statsA = await api('GET', `/admin/modulos/${moduloA}/estadisticas`, { token: editorToken });
    assert.equal(statsA.status, 200);
    assert.ok(Array.isArray(statsA.data.por_tema));
    assert.ok(Array.isArray(statsA.data.preguntas_mas_falladas));

    const statsB = await api('GET', `/admin/modulos/${moduloB}/estadisticas`, { token: editorToken });
    assert.equal(statsB.status, 403);

    const modulosAdmin = await api('GET', '/admin/modulos', { token: adminToken });
    assert.equal(modulosAdmin.status, 200);
    assert.ok(modulosAdmin.data.modulos.some((m) => m.id === moduloA && m.editores.length >= 1));

    const auditoria = await api('GET', '/admin/auditoria?limite=5', { token: adminToken });
    assert.equal(auditoria.status, 200);
    assert.ok(auditoria.data.eventos.length > 0);
    console.log('✔ [9] Endpoints de módulos, temas (409 con preguntas), estadísticas y auditoría OK');

    // 10. Admin quita el módulo A al editor -> siguiente petición falla con 403 sin relogin
    const quitarA = await api('PUT', `/admin/usuarios/${editorId}/modulos`, {
      token: adminToken,
      body: { modulos: [] },
    });
    assert.equal(quitarA.status, 200);

    const postTrasQuitar = await api('POST', '/admin/preguntas', {
      token: editorToken,
      body: {
        modulo_id: moduloA,
        tema_id: temaA,
        enunciado: 'Debe fallar al instante tras quitar el módulo',
        dificultad: 'media',
        opciones: [
          { texto: '1', es_correcta: true },
          { texto: '2', es_correcta: false },
        ],
      },
    });
    assert.equal(postTrasQuitar.status, 403, 'Quitar módulo debe surtir efecto inmediato (403)');
    console.log('✔ [10] Quitar módulo al editor surte efecto inmediato sin volver a iniciar sesión');

    // 11. Reasignar módulo A y bajar a usuario -> editor_modulos queda sin filas de ese usuario
    await api('PUT', `/admin/usuarios/${editorId}/modulos`, {
      token: adminToken,
      body: { modulos: [moduloA] },
    });
    const bajarRol = await api('PATCH', `/admin/usuarios/${editorId}/rol`, {
      token: adminToken,
      body: { rol: 'usuario' },
    });
    assert.equal(bajarRol.status, 200);
    assert.deepEqual(bajarRol.data.usuario.modulos_asignados, []);

    const filasEditorModulos = await query('SELECT * FROM editor_modulos WHERE usuario_id = $1', [Number(editorId)]);
    assert.equal(filasEditorModulos.rowCount, 0, 'Al bajar a usuario, editor_modulos debe quedar sin filas');
    console.log('✔ [11] Bajar editor a usuario limpia editor_modulos en transacción');

    console.log('\n🎉 TODAS LAS PRUEBAS DE ACEPTACIÓN PASARON CORRECTAMENTE.');
  } finally {
    // Limpieza total de datos de prueba
    if (moduloA !== null) {
      await query('UPDATE modulos SET descripcion = $1, hoja_ruta_md = $2 WHERE id = $3', [
        descOriginalA,
        hojaOriginalA,
        moduloA,
      ]).catch(() => {});
    }
    if (partidaCreadaId) await query('DELETE FROM partidas WHERE id = $1', [partidaCreadaId]).catch(() => {});
    if (preguntaACreada?.id) await query('DELETE FROM preguntas WHERE id = $1', [preguntaACreada.id]).catch(() => {});
    if (preguntaBCreada?.id) await query('DELETE FROM preguntas WHERE id = $1', [preguntaBCreada.id]).catch(() => {});
    if (preguntaCertCreada?.id) await query('DELETE FROM preguntas WHERE id = $1', [preguntaCertCreada.id]).catch(() => {});
    if (temaCreadoId) await query('DELETE FROM temas WHERE id = $1', [temaCreadoId]).catch(() => {});
    if (editorId) await query('DELETE FROM usuarios WHERE id = $1', [Number(editorId)]).catch(() => {});
    if (normalId) await query('DELETE FROM usuarios WHERE id = $1', [Number(normalId)]).catch(() => {});
    await pool.end();
  }
}

run().catch((err) => {
  console.error('❌ FALLO EN PRUEBAS:', err);
  process.exit(1);
});
