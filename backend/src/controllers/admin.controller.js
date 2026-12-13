import crypto from 'node:crypto';
import { pool, query } from '../db/pool.js';
import { puedeGestionar, sinPermisoModulo } from '../middlewares/auth.middleware.js';

// Los temas no pueden repetir orden dentro de un módulo (índice único idx_temas_modulo_orden).
const ORDEN_REPETIDO = {
  mensaje: 'Ya hay otro tema con ese número de orden en este módulo. Elige otro o reordena los temas.',
  error: 'Orden de tema duplicado.',
  campo: 'orden',
};
const esOrdenDuplicado = (err) => err?.code === '23505';

function generarIdPregunta(prefijo) {
  const slug = String(prefijo || 'preg')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .slice(0, 35);
  const sufijo = crypto.randomBytes(4).toString('hex');
  return `${slug}-${Date.now().toString(36)}-${sufijo}`.slice(0, 60);
}

async function registrarAuditoria(db, { usuarioId, accion, entidad, entidadId = null, moduloId = null, detalles = {} }) {
  try {
    await db.query(
      `INSERT INTO auditoria_admin (usuario_id, accion, entidad, entidad_id, modulo_id, detalles)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [usuarioId ?? null, accion, entidad, entidadId ? String(entidadId) : null, moduloId ?? null, JSON.stringify(detalles)]
    );
  } catch (err) {
    console.error('Error registrando auditoría:', err.message);
  }
}

// GET /admin/mis-modulos -> Módulos asignados al editor (o todos si es admin) con conteos y temas
export async function misModulos(req, res) {
  try {
    const params = [];
    let whereSql = '';

    if (req.modulosAsignados !== null) {
      if (req.modulosAsignados.length === 0) {
        return res.json({ modulos: [] });
      }
      params.push(req.modulosAsignados);
      whereSql = `WHERE m.id = ANY($${params.length}::varchar[])`;
    }

    const resModulos = await query(
      `SELECT
         m.id,
         m.nombre,
         m.descripcion,
         m.hoja_ruta_md,
         (m.hoja_ruta_md IS NOT NULL AND BTRIM(m.hoja_ruta_md) <> '') AS tiene_hoja_ruta,
         m.activo,
         MIN(cm.curso)::int AS curso,
         COALESCE(ARRAY_AGG(DISTINCT UPPER(cm.ciclo_id)) FILTER (WHERE cm.ciclo_id IS NOT NULL), '{}'::text[]) AS ciclos,
         (SELECT COUNT(*)::int FROM preguntas p WHERE p.modulo_id = m.id) AS total_preguntas,
         (SELECT COUNT(*)::int FROM preguntas p WHERE p.modulo_id = m.id AND p.activa = TRUE) AS preguntas_activas,
         (SELECT COUNT(*)::int FROM temas t WHERE t.modulo_id = m.id) AS total_temas,
         (
           SELECT COALESCE(
             JSON_AGG(
               JSON_BUILD_OBJECT(
                 'id', t.id,
                 'orden', t.orden,
                 'nombre', t.nombre,
                 'total_preguntas', (SELECT COUNT(*)::int FROM preguntas p2 WHERE p2.tema_id = t.id)
               )
               ORDER BY t.orden ASC, t.id ASC
             ),
             '[]'::json
           )
           FROM temas t
           WHERE t.modulo_id = m.id
         ) AS temas
       FROM modulos m
       LEFT JOIN ciclo_modulo cm ON cm.modulo_id = m.id
       ${whereSql}
       GROUP BY m.id
       ORDER BY curso ASC NULLS LAST, m.nombre ASC`,
      params
    );

    return res.json({ modulos: resModulos.rows });
  } catch (err) {
    console.error('Error en misModulos:', err);
    return res.status(500).json({ mensaje: 'Error al obtener tus módulos.', error: 'Error al obtener tus módulos.' });
  }
}

// GET /admin/modulos -> Todos los módulos con editores asignados y conteos (solo admin)
export async function listarModulosAdmin(_req, res) {
  try {
    const resModulos = await query(
      `SELECT
         m.id,
         m.nombre,
         m.descripcion,
         (m.hoja_ruta_md IS NOT NULL AND BTRIM(m.hoja_ruta_md) <> '') AS tiene_hoja_ruta,
         m.activo,
         MIN(cm.curso)::int AS curso,
         COALESCE(ARRAY_AGG(DISTINCT UPPER(cm.ciclo_id)) FILTER (WHERE cm.ciclo_id IS NOT NULL), '{}'::text[]) AS ciclos,
         (SELECT COUNT(*)::int FROM preguntas p WHERE p.modulo_id = m.id) AS total_preguntas,
         (SELECT COUNT(*)::int FROM preguntas p WHERE p.modulo_id = m.id AND p.activa = TRUE) AS preguntas_activas,
         (SELECT COUNT(*)::int FROM temas t WHERE t.modulo_id = m.id) AS total_temas,
         (
           SELECT COALESCE(
             JSON_AGG(
               JSON_BUILD_OBJECT('id', u.id::text, 'nick', u.nick, 'email', u.email)
               ORDER BY u.nick ASC
             ),
             '[]'::json
           )
           FROM editor_modulos em
           JOIN usuarios u ON u.id = em.usuario_id
           WHERE em.modulo_id = m.id
         ) AS editores
       FROM modulos m
       LEFT JOIN ciclo_modulo cm ON cm.modulo_id = m.id
       GROUP BY m.id
       ORDER BY curso ASC NULLS LAST, m.nombre ASC`
    );

    const modulos = resModulos.rows.map((m) => ({
      ...m,
      sin_editor: !m.editores || m.editores.length === 0,
    }));

    return res.json({ modulos });
  } catch (err) {
    console.error('Error en listarModulosAdmin:', err);
    return res.status(500).json({ mensaje: 'Error al listar módulos.', error: 'Error al listar módulos.' });
  }
}

// PATCH /admin/modulos/:id -> Edita descripcion y hoja_ruta_md de un módulo (editor del módulo o admin)
export async function actualizarModulo(req, res) {
  try {
    const moduloId = req.modulo.id;
    const campos = [];
    const params = [];

    if (req.body.descripcion !== undefined) {
      params.push(req.body.descripcion ?? null);
      campos.push(`descripcion = $${params.length}`);
    }
    if (req.body.hoja_ruta_md !== undefined) {
      params.push(req.body.hoja_ruta_md ?? null);
      campos.push(`hoja_ruta_md = $${params.length}`);
    }

    params.push(moduloId);
    const resultado = await query(
      `UPDATE modulos
       SET ${campos.join(', ')}
       WHERE id = $${params.length}
       RETURNING id, nombre, descripcion, hoja_ruta_md,
                 (hoja_ruta_md IS NOT NULL AND BTRIM(hoja_ruta_md) <> '') AS tiene_hoja_ruta,
                 activo`,
      params
    );

    await registrarAuditoria(pool, {
      usuarioId: req.usuario.id,
      accion: 'editar_modulo',
      entidad: 'modulo',
      entidadId: moduloId,
      moduloId,
      detalles: {
        descripcion_actualizada: req.body.descripcion !== undefined,
        hoja_ruta_actualizada: req.body.hoja_ruta_md !== undefined,
      },
    });

    return res.json({ ok: true, modulo: resultado.rows[0] });
  } catch (err) {
    console.error('Error en actualizarModulo:', err);
    return res.status(500).json({ mensaje: 'Error al actualizar el módulo.', error: 'Error al actualizar el módulo.' });
  }
}

// POST /admin/modulos/:id/temas -> Crea un tema en el módulo (editor del módulo o admin)
export async function crearTemaModulo(req, res) {
  try {
    const moduloId = req.modulo.id;
    const { nombre } = req.body;
    let { orden } = req.body;

    if (orden === undefined) {
      const resMax = await query('SELECT COALESCE(MAX(orden), 0)::int AS max_orden FROM temas WHERE modulo_id = $1', [moduloId]);
      orden = resMax.rows[0].max_orden + 1;
    }

    const resultado = await query(
      `INSERT INTO temas (modulo_id, orden, nombre)
       VALUES ($1, $2, $3)
       RETURNING id, modulo_id, orden, nombre`,
      [moduloId, orden, nombre]
    );

    const tema = resultado.rows[0];
    await registrarAuditoria(pool, {
      usuarioId: req.usuario.id,
      accion: 'crear_tema',
      entidad: 'tema',
      entidadId: tema.id,
      moduloId,
      detalles: { nombre: tema.nombre, orden: tema.orden },
    });

    return res.status(201).json({ ok: true, tema });
  } catch (err) {
    if (esOrdenDuplicado(err)) return res.status(409).json(ORDEN_REPETIDO);
    console.error('Error en crearTemaModulo:', err);
    return res.status(500).json({ mensaje: 'Error al crear el tema.', error: 'Error al crear el tema.' });
  }
}

// PATCH /admin/modulos/:id/temas/:temaId -> Renombra o cambia el orden de un tema (editor del módulo o admin)
export async function actualizarTemaModulo(req, res) {
  try {
    const moduloId = req.modulo.id;
    const temaId = Number(req.params.temaId);
    if (!Number.isInteger(temaId) || temaId <= 0) {
      return res.status(400).json({ mensaje: 'ID de tema no válido.', error: 'ID de tema no válido.' });
    }

    const campos = [];
    const params = [];
    if (req.body.nombre !== undefined) {
      params.push(req.body.nombre);
      campos.push(`nombre = $${params.length}`);
    }
    if (req.body.orden !== undefined) {
      params.push(req.body.orden);
      campos.push(`orden = $${params.length}`);
    }

    params.push(temaId, moduloId);
    const resultado = await query(
      `UPDATE temas
       SET ${campos.join(', ')}
       WHERE id = $${params.length - 1} AND modulo_id = $${params.length}
       RETURNING id, modulo_id, orden, nombre`,
      params
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({ mensaje: 'Tema no encontrado en este módulo.', error: 'Tema no encontrado.' });
    }

    const tema = resultado.rows[0];
    await registrarAuditoria(pool, {
      usuarioId: req.usuario.id,
      accion: 'editar_tema',
      entidad: 'tema',
      entidadId: tema.id,
      moduloId,
      detalles: { nombre: tema.nombre, orden: tema.orden },
    });

    return res.json({ ok: true, tema });
  } catch (err) {
    if (esOrdenDuplicado(err)) return res.status(409).json(ORDEN_REPETIDO);
    console.error('Error en actualizarTemaModulo:', err);
    return res.status(500).json({ mensaje: 'Error al actualizar el tema.', error: 'Error al actualizar el tema.' });
  }
}

// PATCH /admin/modulos/:id/temas -> Reordena/renombra varios temas del módulo en transacción
export async function reordenarTemasModulo(req, res) {
  const client = await pool.connect();
  try {
    const moduloId = req.modulo.id;
    const { temas } = req.body;
    const ids = temas.map((t) => t.id);

    await client.query('BEGIN');

    const resValidos = await client.query(
      'SELECT id FROM temas WHERE modulo_id = $1 AND id = ANY($2::int[])',
      [moduloId, ids]
    );
    if (resValidos.rowCount !== new Set(ids).size) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        mensaje: 'Alguno de los temas indicados no pertenece a este módulo.',
        error: 'Temas inválidos para este módulo.',
      });
    }

    const ordenesNuevos = temas.map((t) => t.orden);
    if (new Set(ordenesNuevos).size !== ordenesNuevos.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ ...ORDEN_REPETIDO, mensaje: 'Has repetido el mismo número de orden en dos temas.' });
    }

    // Fase 1: aparcar los temas implicados en órdenes negativos (únicos) para poder intercambiarlos.
    await client.query('UPDATE temas SET orden = -id WHERE modulo_id = $1 AND id = ANY($2::int[])', [moduloId, ids]);

    // Fase 2: poner el orden definitivo.
    for (const t of temas) {
      if (t.nombre !== undefined) {
        await client.query(
          'UPDATE temas SET orden = $1, nombre = $2 WHERE id = $3 AND modulo_id = $4',
          [t.orden, t.nombre, t.id, moduloId]
        );
      } else {
        await client.query(
          'UPDATE temas SET orden = $1 WHERE id = $2 AND modulo_id = $3',
          [t.orden, t.id, moduloId]
        );
      }
    }

    const resActualizados = await client.query(
      'SELECT id, modulo_id, orden, nombre FROM temas WHERE modulo_id = $1 ORDER BY orden ASC, id ASC',
      [moduloId]
    );

    await registrarAuditoria(client, {
      usuarioId: req.usuario.id,
      accion: 'reordenar_temas',
      entidad: 'modulo',
      entidadId: moduloId,
      moduloId,
      detalles: { cantidad: temas.length },
    });

    await client.query('COMMIT');
    return res.json({ ok: true, temas: resActualizados.rows });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (esOrdenDuplicado(err)) return res.status(409).json(ORDEN_REPETIDO);
    console.error('Error en reordenarTemasModulo:', err);
    return res.status(500).json({ mensaje: 'Error al reordenar los temas.', error: 'Error al reordenar los temas.' });
  } finally {
    client.release();
  }
}

// DELETE /admin/modulos/:id/temas/:temaId -> Borra un tema solo si no tiene preguntas asociadas
export async function borrarTemaModulo(req, res) {
  try {
    const moduloId = req.modulo.id;
    const temaId = Number(req.params.temaId);
    if (!Number.isInteger(temaId) || temaId <= 0) {
      return res.status(400).json({ mensaje: 'ID de tema no válido.', error: 'ID de tema no válido.' });
    }

    const resTema = await query('SELECT id, nombre FROM temas WHERE id = $1 AND modulo_id = $2', [temaId, moduloId]);
    if (resTema.rowCount === 0) {
      return res.status(404).json({ mensaje: 'Tema no encontrado en este módulo.', error: 'Tema no encontrado.' });
    }

    const resPreg = await query('SELECT COUNT(*)::int AS total FROM preguntas WHERE tema_id = $1', [temaId]);
    if (resPreg.rows[0].total > 0) {
      return res.status(409).json({
        mensaje: `No se puede eliminar este tema porque tiene ${resPreg.rows[0].total} pregunta(s) asociada(s). Muévelas o elimínalas primero.`,
        error: 'El tema tiene preguntas asociadas.',
        total_preguntas: resPreg.rows[0].total,
      });
    }

    await query('DELETE FROM temas WHERE id = $1 AND modulo_id = $2', [temaId, moduloId]);

    await registrarAuditoria(pool, {
      usuarioId: req.usuario.id,
      accion: 'borrar_tema',
      entidad: 'tema',
      entidadId: temaId,
      moduloId,
      detalles: { nombre: resTema.rows[0].nombre },
    });

    return res.json({ ok: true, id: temaId, mensaje: 'Tema eliminado correctamente.' });
  } catch (err) {
    console.error('Error en borrarTemaModulo:', err);
    return res.status(500).json({ mensaje: 'Error al eliminar el tema.', error: 'Error al eliminar el tema.' });
  }
}

// GET /admin/modulos/:id/estadisticas -> Preguntas más falladas y % de acierto por tema (editor del módulo o admin)
export async function estadisticasModulo(req, res) {
  try {
    const moduloId = req.modulo.id;

    const resResumen = await query(
      `SELECT
         COUNT(r.id)::int AS total_respuestas,
         COUNT(r.id) FILTER (WHERE r.es_correcta = TRUE)::int AS total_aciertos,
         COUNT(DISTINCT r.pregunta_id)::int AS preguntas_respondidas
       FROM respuestas r
       JOIN preguntas p ON p.id = r.pregunta_id
       WHERE p.modulo_id = $1`,
      [moduloId]
    );

    const r0 = resResumen.rows[0];
    const porcentajeGlobal =
      r0.total_respuestas > 0 ? Math.round((r0.total_aciertos / r0.total_respuestas) * 1000) / 10 : null;

    const resPorTema = await query(
      `SELECT
         t.id AS tema_id,
         t.orden,
         t.nombre,
         (SELECT COUNT(*)::int FROM preguntas p2 WHERE p2.tema_id = t.id) AS total_preguntas,
         COUNT(r.id)::int AS total_respuestas,
         COUNT(r.id) FILTER (WHERE r.es_correcta = TRUE)::int AS aciertos,
         COUNT(r.id) FILTER (WHERE r.es_correcta = FALSE)::int AS fallos,
         CASE
           WHEN COUNT(r.id) > 0
             THEN ROUND((COUNT(r.id) FILTER (WHERE r.es_correcta = TRUE)::numeric / COUNT(r.id)) * 100, 1)::float
           ELSE NULL
         END AS porcentaje_acierto
       FROM temas t
       LEFT JOIN preguntas p ON p.tema_id = t.id
       LEFT JOIN respuestas r ON r.pregunta_id = p.id
       WHERE t.modulo_id = $1
       GROUP BY t.id
       ORDER BY t.orden ASC, t.id ASC`,
      [moduloId]
    );

    const resMasFalladas = await query(
      `SELECT
         p.id,
         p.tema_id,
         t.nombre AS tema_nombre,
         p.enunciado,
         p.dificultad,
         COUNT(r.id)::int AS total_respuestas,
         COUNT(r.id) FILTER (WHERE r.es_correcta = TRUE)::int AS aciertos,
         COUNT(r.id) FILTER (WHERE r.es_correcta = FALSE)::int AS fallos,
         ROUND((COUNT(r.id) FILTER (WHERE r.es_correcta = TRUE)::numeric / COUNT(r.id)) * 100, 1)::float AS porcentaje_acierto
       FROM preguntas p
       JOIN temas t ON t.id = p.tema_id
       JOIN respuestas r ON r.pregunta_id = p.id
       WHERE p.modulo_id = $1
       GROUP BY p.id, t.nombre
       HAVING COUNT(r.id) FILTER (WHERE r.es_correcta = FALSE) > 0
       ORDER BY fallos DESC, porcentaje_acierto ASC, total_respuestas DESC
       LIMIT 10`,
      [moduloId]
    );

    return res.json({
      modulo_id: moduloId,
      nombre: req.modulo.nombre,
      resumen: {
        total_respuestas: r0.total_respuestas,
        total_aciertos: r0.total_aciertos,
        total_fallos: r0.total_respuestas - r0.total_aciertos,
        porcentaje_acierto: porcentajeGlobal,
        preguntas_respondidas: r0.preguntas_respondidas,
      },
      por_tema: resPorTema.rows,
      preguntas_mas_falladas: resMasFalladas.rows,
    });
  } catch (err) {
    console.error('Error en estadisticasModulo:', err);
    return res.status(500).json({ mensaje: 'Error al calcular estadísticas del módulo.', error: 'Error al calcular estadísticas del módulo.' });
  }
}

// GET /admin/preguntas -> Lista preguntas con sus opciones (incluyendo es_correcta) para el panel
export async function listarPreguntasAdmin(req, res) {
  try {
    const { modulo_id, certificacion_id, tema_id, activa, q, pagina, limite } = req.queryValidado;
    const params = [];
    const condiciones = [];

    if (req.modulosAsignados !== null) {
      // Es editor: restringir a sus módulos asignados (certificaciones solo admin en fase 1)
      if (certificacion_id) return sinPermisoModulo(res);
      if (modulo_id && !req.modulosAsignados.includes(modulo_id)) return sinPermisoModulo(res);
      if (!modulo_id) {
        if (req.modulosAsignados.length === 0) {
          return res.json({ preguntas: [], total: 0, pagina, limite, paginas: 1 });
        }
        params.push(req.modulosAsignados);
        condiciones.push(`p.modulo_id = ANY($${params.length}::varchar[])`);
      }
    }

    if (modulo_id) {
      params.push(modulo_id);
      condiciones.push(`p.modulo_id = $${params.length}`);
    }
    if (certificacion_id) {
      params.push(certificacion_id);
      condiciones.push(`p.certificacion_id = $${params.length}`);
    }
    if (tema_id) {
      params.push(tema_id);
      condiciones.push(`p.tema_id = $${params.length}`);
    }
    if (activa === 'true' || activa === 'false') {
      params.push(activa === 'true');
      condiciones.push(`p.activa = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      condiciones.push(`(p.enunciado ILIKE $${params.length} OR p.id ILIKE $${params.length})`);
    }

    const whereSql = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const offset = (pagina - 1) * limite;

    const resTotal = await query(`SELECT COUNT(*)::int AS total FROM preguntas p ${whereSql}`, params);
    const total = resTotal.rows[0].total;

    const paramsLista = [...params, limite, offset];
    const resFilas = await query(
      `SELECT
         p.id,
         p.modulo_id,
         p.certificacion_id,
         p.tema_id,
         t.nombre AS tema_nombre,
         p.enunciado,
         p.codigo,
         p.explicacion,
         p.dificultad,
         p.activa,
         (
           SELECT COALESCE(
             JSON_AGG(
               JSON_BUILD_OBJECT('id', o.id, 'texto', o.texto, 'es_correcta', o.es_correcta)
               ORDER BY o.id ASC
             ),
             '[]'::json
           )
           FROM opciones o
           WHERE o.pregunta_id = p.id
         ) AS opciones
       FROM preguntas p
       JOIN temas t ON t.id = p.tema_id
       ${whereSql}
       ORDER BY p.modulo_id NULLS LAST, p.certificacion_id NULLS LAST, t.orden ASC, p.id ASC
       LIMIT $${paramsLista.length - 1} OFFSET $${paramsLista.length}`,
      paramsLista
    );

    return res.json({
      preguntas: resFilas.rows,
      total,
      pagina,
      limite,
      paginas: Math.max(1, Math.ceil(total / limite)),
    });
  } catch (err) {
    console.error('Error en listarPreguntasAdmin:', err);
    return res.status(500).json({ mensaje: 'Error al listar preguntas', error: 'Error al listar preguntas' });
  }
}

// POST /admin/preguntas -> Crea una pregunta nueva con sus opciones en transacción
export async function crearPregunta(req, res) {
  const client = await pool.connect();
  try {
    const { modulo_id, certificacion_id, tema_id, enunciado, codigo, explicacion, dificultad, activa, opciones } = req.body;

    // Verificar que el tema existe y heredar/validar modulo_id o certificacion_id
    const resTema = await client.query('SELECT id, modulo_id, certificacion_id, nombre FROM temas WHERE id = $1', [tema_id]);
    if (resTema.rowCount === 0) {
      return res.status(404).json({ mensaje: 'El tema indicado no existe.', error: 'Tema no encontrado.', campo: 'tema_id' });
    }
    const tema = resTema.rows[0];

    const moduloFinal = modulo_id ?? (certificacion_id ? null : tema.modulo_id);
    const certFinal = certificacion_id ?? (modulo_id ? null : tema.certificacion_id);

    // Comprobar permiso de módulo (si moduloFinal es null, es certificación -> solo admin)
    if (!puedeGestionar(req, moduloFinal)) {
      return sinPermisoModulo(res);
    }

    if (moduloFinal !== tema.modulo_id || certFinal !== tema.certificacion_id) {
      return res.status(400).json({
        mensaje: 'El tema no pertenece al módulo o certificación indicados.',
        error: 'Incoherencia entre tema_id y modulo_id/certificacion_id.',
        campo: 'tema_id',
      });
    }

    const preguntaId = generarIdPregunta(moduloFinal || certFinal);

    await client.query('BEGIN');

    const resPreg = await client.query(
      `INSERT INTO preguntas (id, modulo_id, certificacion_id, tema_id, enunciado, codigo, explicacion, dificultad, activa)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, modulo_id, certificacion_id, tema_id, enunciado, codigo, explicacion, dificultad, activa`,
      [preguntaId, moduloFinal, certFinal, tema_id, enunciado, codigo || null, explicacion || null, dificultad, activa]
    );

    const opcionesInsertadas = [];
    for (const op of opciones) {
      const resOp = await client.query(
        `INSERT INTO opciones (pregunta_id, texto, es_correcta)
         VALUES ($1, $2, $3)
         RETURNING id, texto, es_correcta`,
        [preguntaId, op.texto, op.es_correcta]
      );
      opcionesInsertadas.push(resOp.rows[0]);
    }

    await registrarAuditoria(client, {
      usuarioId: req.usuario.id,
      accion: 'crear_pregunta',
      entidad: 'pregunta',
      entidadId: preguntaId,
      moduloId: moduloFinal,
      detalles: { tema_id, certificacion_id: certFinal },
    });

    await client.query('COMMIT');

    return res.status(201).json({
      mensaje: 'Pregunta creada correctamente.',
      pregunta: {
        ...resPreg.rows[0],
        tema_nombre: tema.nombre,
        opciones: opcionesInsertadas,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error en crearPregunta:', err);
    return res.status(500).json({ mensaje: 'Error al crear la pregunta.', error: 'Error al crear la pregunta.' });
  } finally {
    client.release();
  }
}

// PATCH /admin/preguntas/:id -> Edita pregunta y actualiza opciones preservando sus IDs (para no perder respuestas.opcion_id)
export async function editarPregunta(req, res) {
  const client = await pool.connect();
  try {
    const preguntaActual = req.pregunta;
    const { tema_id, opciones } = req.body;
    const enviado = (campo) => Object.prototype.hasOwnProperty.call(req.body, campo) && req.body[campo] !== undefined;

    const temaFinalId = tema_id ?? preguntaActual.tema_id;
    const resTema = await client.query('SELECT id, modulo_id, certificacion_id, nombre FROM temas WHERE id = $1', [temaFinalId]);
    if (resTema.rowCount === 0) {
      return res.status(404).json({ mensaje: 'El tema indicado no existe.', error: 'Tema no encontrado.', campo: 'tema_id' });
    }
    const tema = resTema.rows[0];

    if (tema.modulo_id !== preguntaActual.modulo_id || tema.certificacion_id !== preguntaActual.certificacion_id) {
      return res.status(400).json({
        mensaje: 'El tema no pertenece al mismo módulo o certificación de la pregunta.',
        error: 'Tema de distinto módulo o certificación.',
        campo: 'tema_id',
      });
    }

    await client.query('BEGIN');

    // Solo se actualizan las columnas que vienen en el cuerpo (PATCH parcial).
    const sets = [];
    const valores = [];
    const poner = (columna, valor) => {
      valores.push(valor);
      sets.push(`${columna} = $${valores.length}`);
    };
    if (enviado('tema_id')) poner('tema_id', temaFinalId);
    if (enviado('enunciado')) poner('enunciado', req.body.enunciado);
    if (enviado('codigo')) poner('codigo', req.body.codigo || null);
    if (enviado('explicacion')) poner('explicacion', req.body.explicacion || null);
    if (enviado('dificultad')) poner('dificultad', req.body.dificultad);
    if (enviado('activa')) poner('activa', req.body.activa);

    valores.push(preguntaActual.id);
    const resPreg = await client.query(
      sets.length > 0
        ? `UPDATE preguntas SET ${sets.join(', ')} WHERE id = $${valores.length}
           RETURNING id, modulo_id, certificacion_id, tema_id, enunciado, codigo, explicacion, dificultad, activa`
        : `SELECT id, modulo_id, certificacion_id, tema_id, enunciado, codigo, explicacion, dificultad, activa
           FROM preguntas WHERE id = $${valores.length}`,
      valores
    );

    if (!opciones) {
      const resOps = await client.query(
        'SELECT id, texto, es_correcta FROM opciones WHERE pregunta_id = $1 ORDER BY id ASC',
        [preguntaActual.id]
      );
      await registrarAuditoria(client, {
        usuarioId: req.usuario.id,
        accion: 'editar_pregunta',
        entidad: 'pregunta',
        entidadId: preguntaActual.id,
        moduloId: preguntaActual.modulo_id,
        detalles: { campos: Object.keys(req.body) },
      });
      await client.query('COMMIT');
      return res.json({
        ok: true,
        mensaje: 'Pregunta actualizada correctamente.',
        pregunta: { ...resPreg.rows[0], tema_nombre: tema.nombre, opciones: resOps.rows },
      });
    }

    // Actualizar opciones existentes por ID (o por posición si no vienen IDs) para no romper respuestas.opcion_id
    const resExistentes = await client.query(
      'SELECT id FROM opciones WHERE pregunta_id = $1 ORDER BY id ASC',
      [preguntaActual.id]
    );
    const idsExistentesOrdenados = resExistentes.rows.map((r) => Number(r.id));
    const setIdsExistentes = new Set(idsExistentesOrdenados);
    const traeAlgunId = opciones.some((op) => op.id !== undefined && op.id !== null);

    const idsConservados = new Set();
    const opcionesFinales = [];

    for (let i = 0; i < opciones.length; i += 1) {
      const op = opciones[i];
      let idObjetivo = null;

      if (traeAlgunId) {
        if (op.id !== undefined && setIdsExistentes.has(Number(op.id)) && !idsConservados.has(Number(op.id))) {
          idObjetivo = Number(op.id);
        }
      } else if (i < idsExistentesOrdenados.length) {
        idObjetivo = idsExistentesOrdenados[i];
      }

      if (idObjetivo !== null) {
        idsConservados.add(idObjetivo);
        const resUpd = await client.query(
          `UPDATE opciones
           SET texto = $1, es_correcta = $2
           WHERE id = $3 AND pregunta_id = $4
           RETURNING id, texto, es_correcta`,
          [op.texto, op.es_correcta, idObjetivo, preguntaActual.id]
        );
        opcionesFinales.push(resUpd.rows[0]);
      } else {
        const resIns = await client.query(
          `INSERT INTO opciones (pregunta_id, texto, es_correcta)
           VALUES ($1, $2, $3)
           RETURNING id, texto, es_correcta`,
          [preguntaActual.id, op.texto, op.es_correcta]
        );
        opcionesFinales.push(resIns.rows[0]);
      }
    }

    const idsABorrar = idsExistentesOrdenados.filter((id) => !idsConservados.has(id));
    if (idsABorrar.length > 0) {
      await client.query(
        'DELETE FROM opciones WHERE pregunta_id = $1 AND id = ANY($2::int[])',
        [preguntaActual.id, idsABorrar]
      );
    }

    await registrarAuditoria(client, {
      usuarioId: req.usuario.id,
      accion: 'editar_pregunta',
      entidad: 'pregunta',
      entidadId: preguntaActual.id,
      moduloId: preguntaActual.modulo_id,
      detalles: { campos: Object.keys(req.body), opciones_borradas: idsABorrar.length },
    });

    await client.query('COMMIT');

    return res.json({
      ok: true,
      mensaje: 'Pregunta actualizada correctamente.',
      pregunta: {
        ...resPreg.rows[0],
        tema_nombre: tema.nombre,
        opciones: opcionesFinales,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error en editarPregunta:', err);
    return res.status(500).json({ mensaje: 'Error al actualizar la pregunta.', error: 'Error al actualizar la pregunta.' });
  } finally {
    client.release();
  }
}

// DELETE /admin/preguntas/:id -> Elimina una pregunta (protegido por cargarPregunta)
export async function borrarPregunta(req, res) {
  try {
    const id = req.pregunta.id;
    const resultado = await query('DELETE FROM preguntas WHERE id = $1 RETURNING id', [id]);
    if (resultado.rowCount === 0) {
      return res.status(404).json({ mensaje: 'Pregunta no encontrada.', error: 'Pregunta no encontrada.' });
    }

    await registrarAuditoria(pool, {
      usuarioId: req.usuario.id,
      accion: 'borrar_pregunta',
      entidad: 'pregunta',
      entidadId: id,
      moduloId: req.pregunta.modulo_id,
    });

    return res.json({ ok: true, id: resultado.rows[0].id, mensaje: 'Pregunta eliminada correctamente.' });
  } catch (err) {
    console.error('Error en borrarPregunta:', err);
    return res.status(500).json({ mensaje: 'Error al eliminar la pregunta.', error: 'Error al eliminar la pregunta.' });
  }
}

// PATCH /admin/preguntas/:id/estado -> Activa o desactiva una pregunta sin borrarla (protegido por cargarPregunta)
export async function cambiarEstadoPregunta(req, res) {
  try {
    const id = req.pregunta.id;
    const { activa } = req.body;

    const resultado = await query(
      'UPDATE preguntas SET activa = $1 WHERE id = $2 RETURNING id, activa',
      [activa, id]
    );
    if (resultado.rowCount === 0) {
      return res.status(404).json({ mensaje: 'Pregunta no encontrada.', error: 'Pregunta no encontrada.' });
    }

    await registrarAuditoria(pool, {
      usuarioId: req.usuario.id,
      accion: 'cambiar_estado_pregunta',
      entidad: 'pregunta',
      entidadId: id,
      moduloId: req.pregunta.modulo_id,
      detalles: { activa },
    });

    return res.json({ ok: true, pregunta: resultado.rows[0] });
  } catch (err) {
    console.error('Error en cambiarEstadoPregunta:', err);
    return res.status(500).json({ mensaje: 'Error al actualizar el estado de la pregunta.', error: 'Error al actualizar el estado de la pregunta.' });
  }
}

// PATCH /admin/usuarios/:id/rol -> Cambia el rol de un usuario en transacción; borra editor_modulos si deja de ser editor
export async function cambiarRolUsuario(req, res) {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ mensaje: 'ID de usuario no válido.', error: 'ID de usuario no válido.' });
  }
  if (targetId === Number(req.usuario.id) && req.body.rol !== 'admin') {
    return res.status(400).json({
      mensaje: 'No puedes quitarte el rol de administrador a ti mismo.',
      error: 'No puedes quitarte el rol de administrador a ti mismo.',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const resultado = await client.query(
      `UPDATE usuarios
       SET rol = $1
       WHERE id = $2
       RETURNING id, nick, email, rol`,
      [req.body.rol, targetId]
    );
    if (resultado.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Usuario no encontrado.', error: 'Usuario no encontrado.' });
    }

    if (req.body.rol !== 'editor') {
      await client.query('DELETE FROM editor_modulos WHERE usuario_id = $1', [targetId]);
    }

    const resModulos = await client.query(
      'SELECT modulo_id FROM editor_modulos WHERE usuario_id = $1 ORDER BY modulo_id ASC',
      [targetId]
    );

    await registrarAuditoria(client, {
      usuarioId: req.usuario.id,
      accion: 'cambiar_rol',
      entidad: 'usuario',
      entidadId: targetId,
      detalles: { nuevo_rol: req.body.rol },
    });

    await client.query('COMMIT');

    const u = resultado.rows[0];
    return res.json({
      ok: true,
      usuario: {
        id: String(u.id),
        nick: u.nick,
        email: u.email,
        rol: u.rol,
        modulos_asignados: resModulos.rows.map((x) => x.modulo_id),
      },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error al cambiar rol de usuario:', err);
    return res.status(500).json({ mensaje: 'Error interno al cambiar el rol.', error: 'Error interno al cambiar el rol.' });
  } finally {
    client.release();
  }
}

// PUT /admin/usuarios/:id/modulos -> Reemplaza las asignaciones de módulos de un editor en transacción (solo admin)
export async function asignarModulos(req, res) {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ mensaje: 'ID de usuario no válido.', error: 'ID de usuario no válido.' });
  }

  const modulosUnicos = [...new Set(req.body.modulos)].sort();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const resUsuario = await client.query('SELECT id, nick, email, rol FROM usuarios WHERE id = $1', [targetId]);
    if (resUsuario.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Usuario no encontrado.', error: 'Usuario no encontrado.' });
    }
    const usuario = resUsuario.rows[0];
    if (usuario.rol !== 'editor') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        mensaje: 'Solo se pueden asignar módulos a usuarios con rol editor.',
        error: 'El usuario no tiene rol editor.',
      });
    }

    if (modulosUnicos.length > 0) {
      const resExist = await client.query(
        'SELECT id FROM modulos WHERE id = ANY($1::varchar[])',
        [modulosUnicos]
      );
      const encontrados = new Set(resExist.rows.map((r) => r.id));
      const inexistentes = modulosUnicos.filter((id) => !encontrados.has(id));
      if (inexistentes.length > 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          mensaje: `Módulo(s) no encontrado(s): ${inexistentes.join(', ')}.`,
          error: 'Algún módulo indicado no existe.',
          campo: 'modulos',
          modulos_invalidos: inexistentes,
        });
      }
    }

    await client.query('DELETE FROM editor_modulos WHERE usuario_id = $1', [targetId]);

    for (const moduloId of modulosUnicos) {
      await client.query(
        `INSERT INTO editor_modulos (usuario_id, modulo_id, asignado_por)
         VALUES ($1, $2, $3)`,
        [targetId, moduloId, req.usuario.id]
      );
    }

    await registrarAuditoria(client, {
      usuarioId: req.usuario.id,
      accion: 'asignar_modulos',
      entidad: 'usuario',
      entidadId: targetId,
      detalles: { modulos: modulosUnicos },
    });

    await client.query('COMMIT');

    return res.json({
      ok: true,
      usuario: {
        id: String(usuario.id),
        nick: usuario.nick,
        email: usuario.email,
        rol: usuario.rol,
        modulos_asignados: modulosUnicos,
      },
      modulos_asignados: modulosUnicos,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error en asignarModulos:', err);
    return res.status(500).json({ mensaje: 'Error al asignar módulos.', error: 'Error al asignar módulos.' });
  } finally {
    client.release();
  }
}

// GET /admin/usuarios -> Lista usuarios con sus modulos_asignados (solo admin; acepta ?sin_modulos=true)
export async function listarUsuariosAdmin(req, res) {
  try {
    const { rol, sin_modulos, q, pagina, limite } = req.queryValidado;
    const params = [];
    const condiciones = [];

    if (rol !== 'todos') {
      params.push(rol);
      condiciones.push(`u.rol = $${params.length}`);
    }
    if (sin_modulos === 'true') {
      condiciones.push(`u.rol = 'editor'`);
      condiciones.push(`NOT EXISTS (SELECT 1 FROM editor_modulos em WHERE em.usuario_id = u.id)`);
    }
    if (q) {
      params.push(`%${q}%`);
      condiciones.push(`(u.nick ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
    }

    const whereSql = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const offset = (pagina - 1) * limite;

    const resTotal = await query(`SELECT COUNT(*)::int AS total FROM usuarios u ${whereSql}`, params);
    const total = resTotal.rows[0].total;

    const paramsLista = [...params, limite, offset];
    const resFilas = await query(
      `SELECT
         u.id,
         u.nick,
         u.email,
         u.rol,
         u.avatar_url,
         u.ciclo_actual_id,
         u.puntos_totales,
         u.racha_actual,
         u.mejor_racha,
         u.created_at,
         COALESCE(
           (
             SELECT ARRAY_AGG(em.modulo_id ORDER BY em.modulo_id ASC)
             FROM editor_modulos em
             WHERE em.usuario_id = u.id
           ),
           '{}'::varchar[]
         ) AS modulos_asignados
       FROM usuarios u
       ${whereSql}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT $${paramsLista.length - 1} OFFSET $${paramsLista.length}`,
      paramsLista
    );

    return res.json({
      usuarios: resFilas.rows.map((u) => ({ ...u, id: String(u.id) })),
      total,
      pagina,
      limite,
      paginas: Math.max(1, Math.ceil(total / limite)),
    });
  } catch (err) {
    console.error('Error en listarUsuariosAdmin:', err);
    return res.status(500).json({ mensaje: 'Error al listar usuarios.', error: 'Error al listar usuarios.' });
  }
}

// PATCH /admin/usuarios/:id/nick -> Cambia el nick de un usuario (solo admin, útil para moderación)
export async function cambiarNickUsuario(req, res) {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ mensaje: 'ID de usuario no válido.', error: 'ID de usuario no válido.' });
  }

  try {
    const { nick } = req.body;
    const ocupado = await query('SELECT id FROM usuarios WHERE LOWER(nick) = LOWER($1) AND id != $2', [nick, targetId]);
    if (ocupado.rowCount > 0) {
      return res.status(409).json({ mensaje: 'Ese nick ya está en uso.', error: 'Ese nick ya está en uso.', campo: 'nick' });
    }

    const resultado = await query(
      'UPDATE usuarios SET nick = $1 WHERE id = $2 RETURNING id, nick, email, rol',
      [nick, targetId]
    );
    if (resultado.rowCount === 0) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado.', error: 'Usuario no encontrado.' });
    }

    const u = resultado.rows[0];
    await registrarAuditoria(pool, {
      usuarioId: req.usuario.id,
      accion: 'cambiar_nick',
      entidad: 'usuario',
      entidadId: targetId,
      detalles: { nuevo_nick: u.nick },
    });

    return res.json({ ok: true, usuario: { id: String(u.id), nick: u.nick, email: u.email, rol: u.rol } });
  } catch (err) {
    console.error('Error en cambiarNickUsuario:', err);
    return res.status(500).json({ mensaje: 'Error interno al cambiar el nick.', error: 'Error interno al cambiar el nick.' });
  }
}

// DELETE /admin/usuarios/:id -> Elimina una cuenta de usuario (solo admin, no puede borrarse a sí mismo)
export async function borrarUsuario(req, res) {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ mensaje: 'ID de usuario no válido.', error: 'ID de usuario no válido.' });
  }
  if (targetId === Number(req.usuario.id)) {
    return res.status(400).json({
      mensaje: 'No puedes eliminar tu propia cuenta de administrador.',
      error: 'No puedes eliminar tu propia cuenta de administrador.',
    });
  }

  try {
    const resultado = await query('DELETE FROM usuarios WHERE id = $1 RETURNING id, nick, email', [targetId]);
    if (resultado.rowCount === 0) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado.', error: 'Usuario no encontrado.' });
    }
    const u = resultado.rows[0];

    await registrarAuditoria(pool, {
      usuarioId: req.usuario.id,
      accion: 'borrar_usuario',
      entidad: 'usuario',
      entidadId: targetId,
      detalles: { nick: u.nick, email: u.email },
    });

    return res.json({ ok: true, id: String(u.id), mensaje: `Usuario ${u.nick} eliminado correctamente.` });
  } catch (err) {
    console.error('Error en borrarUsuario:', err);
    return res.status(500).json({ mensaje: 'Error interno al eliminar el usuario.', error: 'Error interno al eliminar el usuario.' });
  }
}

// GET /admin/auditoria -> Registro de auditoría del panel (solo admin)
export async function listarAuditoria(req, res) {
  try {
    const { modulo_id, accion, pagina, limite } = req.queryValidado;
    const params = [];
    const condiciones = [];

    if (modulo_id) {
      params.push(modulo_id);
      condiciones.push(`a.modulo_id = $${params.length}`);
    }
    if (accion) {
      params.push(accion);
      condiciones.push(`a.accion = $${params.length}`);
    }

    const whereSql = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const offset = (pagina - 1) * limite;

    const resTotal = await query(`SELECT COUNT(*)::int AS total FROM auditoria_admin a ${whereSql}`, params);
    const total = resTotal.rows[0].total;

    const paramsLista = [...params, limite, offset];
    const resFilas = await query(
      `SELECT
         a.id,
         a.usuario_id::text AS usuario_id,
         u.nick AS usuario_nick,
         u.email AS usuario_email,
         a.accion,
         a.entidad,
         a.entidad_id,
         a.modulo_id,
         a.detalles,
         a.created_at
       FROM auditoria_admin a
       LEFT JOIN usuarios u ON u.id = a.usuario_id
       ${whereSql}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT $${paramsLista.length - 1} OFFSET $${paramsLista.length}`,
      paramsLista
    );

    return res.json({
      eventos: resFilas.rows,
      total,
      pagina,
      limite,
      paginas: Math.max(1, Math.ceil(total / limite)),
    });
  } catch (err) {
    console.error('Error en listarAuditoria:', err);
    return res.status(500).json({ mensaje: 'Error al consultar la auditoría.', error: 'Error al consultar la auditoría.' });
  }
}
