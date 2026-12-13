/**
 * Pruebas de los problemas encontrados en la revisión del 13 de diciembre de 2026.
 * Ejecutar con: node src/tests/revision.test.mjs (requiere servidor activo y PostgreSQL).
 *  [1] El seed no pisa lo que se edita desde el panel.
 *  [2] PATCH /admin/preguntas/:id solo cambia los campos enviados.
 *  [3] Reordenar temas no da 500 y un orden repetido responde 409.
 *  [4] Configuración segura: secreto de ejemplo rechazado y CORS cerrado a orígenes ajenos.
 *  [5] Mensajes de validación en castellano con zod 4.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { pool, query } from '../db/pool.js';
import { seed } from '../db/seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND = path.resolve(__dirname, '../..');
dotenv.config({ path: path.join(BACKEND, '.env') });

const BASE_URL = process.env.TEST_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

async function api(method, ruta, { token, body, headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${ruta}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}

async function run() {
  const sufijo = Date.now().toString(36);
  const editorEmail = `editor_rev_${sufijo}@examendev.local`;
  const pass = 'RevPass12345';
  let editorId = null;
  let modulo = null;
  let original = null;

  try {
    const loginAdmin = await api('POST', '/auth/login', {
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(loginAdmin.status, 200, `Login admin falló: ${JSON.stringify(loginAdmin.data)}`);
    const adminToken = loginAdmin.data.token;

    // Módulo con al menos 3 temas y una pregunta con código.
    const resMod = await query(`
      SELECT p.modulo_id, p.id AS pregunta_id
      FROM preguntas p
      WHERE p.modulo_id IS NOT NULL AND p.codigo IS NOT NULL
        AND (SELECT COUNT(*) FROM temas t WHERE t.modulo_id = p.modulo_id) >= 3
      ORDER BY p.id LIMIT 1`);
    assert.ok(resMod.rowCount > 0, 'Hace falta un módulo con 3 temas y una pregunta con código');
    modulo = resMod.rows[0].modulo_id;
    const preguntaId = resMod.rows[0].pregunta_id;

    const temas = (
      await query('SELECT id, orden, nombre FROM temas WHERE modulo_id = $1 ORDER BY orden', [modulo])
    ).rows;
    original = {
      modulo: (await query('SELECT descripcion, hoja_ruta_md FROM modulos WHERE id = $1', [modulo])).rows[0],
      temas,
      pregunta: (
        await query('SELECT enunciado, codigo, dificultad, tema_id FROM preguntas WHERE id = $1', [preguntaId])
      ).rows[0],
      opciones: (await query('SELECT id, texto, es_correcta FROM opciones WHERE pregunta_id = $1 ORDER BY id', [preguntaId]))
        .rows,
    };

    // Editor del módulo
    const reg = await api('POST', '/auth/register', {
      body: { nick: `rev_${sufijo}`, email: editorEmail, password: pass },
    });
    assert.equal(reg.status, 201, `Registro del editor falló: ${JSON.stringify(reg.data)}`);
    editorId = reg.data.usuario.id;
    assert.equal((await api('PATCH', `/admin/usuarios/${editorId}/rol`, { token: adminToken, body: { rol: 'editor' } })).status, 200);
    assert.equal(
      (await api('PUT', `/admin/usuarios/${editorId}/modulos`, { token: adminToken, body: { modulos: [modulo] } })).status,
      200
    );
    const editorToken = (await api('POST', '/auth/login', { body: { email: editorEmail, password: pass } })).data.token;

    // [2] PATCH parcial: solo el enunciado
    const nuevoEnunciado = `${original.pregunta.enunciado} (revisada ${sufijo})`;
    const parcial = await api('PATCH', `/admin/preguntas/${preguntaId}`, {
      token: editorToken,
      body: { enunciado: nuevoEnunciado },
    });
    assert.equal(parcial.status, 200, `PATCH parcial falló: ${JSON.stringify(parcial.data)}`);
    const trasPatch = (await query('SELECT enunciado, codigo, dificultad FROM preguntas WHERE id = $1', [preguntaId])).rows[0];
    assert.equal(trasPatch.enunciado, nuevoEnunciado);
    assert.equal(trasPatch.codigo, original.pregunta.codigo, 'El código no debe borrarse si no se envía');
    assert.equal(trasPatch.dificultad, original.pregunta.dificultad, 'La dificultad no debe cambiar si no se envía');
    const opcionesTras = (await query('SELECT id, texto FROM opciones WHERE pregunta_id = $1 ORDER BY id', [preguntaId])).rows;
    assert.deepEqual(opcionesTras.map((o) => o.id), original.opciones.map((o) => o.id), 'Las opciones no deben tocarse');
    const vacio = await api('PATCH', `/admin/preguntas/${preguntaId}`, { token: editorToken, body: {} });
    assert.equal(vacio.status, 400, 'Un PATCH sin campos debe responder 400');
    console.log('✔ [2] PATCH /admin/preguntas/:id conserva código, dificultad y opciones si no se envían');

    // [3] Reordenar: intercambiar los dos primeros temas
    const [t1, t2, t3] = temas;
    const swap = await api('PATCH', `/admin/modulos/${modulo}/temas`, {
      token: editorToken,
      body: { temas: [{ id: t1.id, orden: t2.orden }, { id: t2.id, orden: t1.orden }] },
    });
    assert.equal(swap.status, 200, `Intercambiar temas falló: ${JSON.stringify(swap.data)}`);
    const ordenT1 = (await query('SELECT orden FROM temas WHERE id = $1', [t1.id])).rows[0].orden;
    assert.equal(ordenT1, t2.orden, 'El primer tema debe quedar en el orden del segundo');
    const repetidoEnLista = await api('PATCH', `/admin/modulos/${modulo}/temas`, {
      token: editorToken,
      body: { temas: [{ id: t1.id, orden: 1 }, { id: t2.id, orden: 1 }] },
    });
    assert.equal(repetidoEnLista.status, 409, 'Repetir el orden dentro de la lista debe dar 409');
    const chocaConOtro = await api('PATCH', `/admin/modulos/${modulo}/temas/${t1.id}`, {
      token: editorToken,
      body: { orden: t3.orden },
    });
    assert.equal(chocaConOtro.status, 409, 'Poner el orden de otro tema debe dar 409');
    const crearRepetido = await api('POST', `/admin/modulos/${modulo}/temas`, {
      token: editorToken,
      body: { nombre: 'Tema con orden repetido', orden: t3.orden },
    });
    assert.equal(crearRepetido.status, 409, 'Crear un tema con un orden ocupado debe dar 409');
    console.log('✔ [3] Los temas se pueden intercambiar y un orden repetido responde 409 (no 500)');

    // [1] El seed no pisa lo editado desde el panel
    const hoja = `# Hoja de ruta del profesor ${sufijo}`;
    assert.equal(
      (await api('PATCH', `/admin/modulos/${modulo}`, { token: editorToken, body: { hoja_ruta_md: hoja } })).status,
      200
    );
    const nombreTema = `Tema renombrado ${sufijo}`;
    assert.equal(
      (await api('PATCH', `/admin/modulos/${modulo}/temas/${t3.id}`, { token: editorToken, body: { nombre: nombreTema } }))
        .status,
      200
    );
    await seed({ cerrarPool: false, sobrescribir: false });
    const trasSeed = {
      hoja: (await query('SELECT hoja_ruta_md FROM modulos WHERE id = $1', [modulo])).rows[0].hoja_ruta_md,
      tema: (await query('SELECT nombre FROM temas WHERE id = $1', [t3.id])).rows[0].nombre,
      enunciado: (await query('SELECT enunciado FROM preguntas WHERE id = $1', [preguntaId])).rows[0].enunciado,
      ordenT1: (await query('SELECT orden FROM temas WHERE id = $1', [t1.id])).rows[0].orden,
    };
    assert.equal(trasSeed.hoja, hoja, 'El seed no debe pisar la hoja de ruta');
    assert.equal(trasSeed.tema, nombreTema, 'El seed no debe pisar el nombre del tema');
    assert.equal(trasSeed.enunciado, nuevoEnunciado, 'El seed no debe pisar el enunciado editado');
    assert.equal(trasSeed.ordenT1, t2.orden, 'El seed no debe deshacer el reordenado');
    console.log('✔ [1] npm run seed conserva hoja de ruta, temas y preguntas editados desde el panel');

    // [4] Configuración segura
    const conEjemplo = spawnSync(process.execPath, ['-e', "import('./src/config/env.js')"], {
      cwd: BACKEND,
      env: {
        ...process.env,
        JWT_SECRET: 'genera_una_clave_aleatoria_larga_de_al_menos_32_caracteres',
      },
      encoding: 'utf-8',
    });
    assert.notEqual(conEjemplo.status, 0, 'El backend no debe arrancar con el JWT_SECRET de ejemplo');
    const corsAjeno = await api('GET', '/health', { headers: { Origin: 'https://web-ajena.example' } });
    const acao = corsAjeno.headers.get('access-control-allow-origin');
    assert.ok(acao !== '*' && acao !== 'https://web-ajena.example', `CORS no debe aceptar orígenes ajenos (devolvió ${acao})`);
    assert.equal(corsAjeno.headers.get('x-powered-by'), null, 'No debe enviarse X-Powered-By');
    console.log('✔ [4] Secreto de ejemplo rechazado y CORS cerrado a orígenes ajenos');

    // [5] Mensajes de validación en castellano
    const sinNick = await api('POST', '/auth/register', { body: { email: `x_${sufijo}@examendev.local`, password: pass } });
    assert.equal(sinNick.status, 400);
    assert.match(JSON.stringify(sinNick.data), /nick es obligatorio/i, 'El mensaje de campo obligatorio debe salir en castellano');
    console.log('✔ [5] Los mensajes de validación salen en castellano');

    console.log('\n🎉 PRUEBAS DE LA REVISIÓN SUPERADAS.');
  } finally {
    // Dejar el módulo como estaba
    if (modulo && original) {
      await query('UPDATE modulos SET descripcion = $1, hoja_ruta_md = $2 WHERE id = $3', [
        original.modulo.descripcion,
        original.modulo.hoja_ruta_md,
        modulo,
      ]).catch(() => {});
      await query('UPDATE temas SET orden = -id WHERE modulo_id = $1', [modulo]).catch(() => {});
      for (const t of original.temas) {
        await query('UPDATE temas SET orden = $1, nombre = $2 WHERE id = $3', [t.orden, t.nombre, t.id]).catch(() => {});
      }
      const p = original.pregunta;
      await query(
        'UPDATE preguntas SET enunciado = $1, codigo = $2, dificultad = $3, tema_id = $4 WHERE id = (SELECT id FROM preguntas WHERE enunciado LIKE $5 LIMIT 1)',
        [p.enunciado, p.codigo, p.dificultad, p.tema_id, `${p.enunciado} (revisada %`]
      ).catch(() => {});
    }
    if (editorId) await query('DELETE FROM usuarios WHERE id = $1', [Number(editorId)]).catch(() => {});
    await pool.end();
  }
}

run().catch((err) => {
  console.error('❌ FALLO EN PRUEBAS:', err);
  process.exit(1);
});
