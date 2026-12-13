import { z } from 'zod';

const opcionSchema = z.object({
  texto: z.string({ error: 'El texto de la opción es obligatorio' }).trim().min(1, 'La opción no puede estar vacía'),
  es_correcta: z.boolean(),
});

const opcionEditarSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  texto: z.string({ error: 'El texto de la opción es obligatorio' }).trim().min(1, 'La opción no puede estar vacía'),
  es_correcta: z.boolean(),
});

export const crearPreguntaSchema = z
  .object({
    modulo_id: z.string().trim().min(1).max(50).optional().nullable(),
    certificacion_id: z.string().trim().min(1).max(30).optional().nullable(),
    tema_id: z.coerce.number().int().positive('El tema_id debe ser un entero positivo'),
    enunciado: z.string({ error: 'El enunciado es obligatorio' }).trim().min(5, 'El enunciado debe tener al menos 5 caracteres'),
    codigo: z.string().trim().optional().nullable(),
    explicacion: z.string().trim().optional().nullable(),
    dificultad: z.enum(['facil', 'media', 'dificil']).default('media'),
    activa: z.boolean().default(true),
    opciones: z
      .array(opcionSchema, { error: 'Las opciones son obligatorias' })
      .min(2, 'Debe haber al menos 2 opciones')
      .max(6, 'No puede haber más de 6 opciones'),
  })
  .superRefine((data, ctx) => {
    const correctas = data.opciones.filter((o) => o.es_correcta).length;
    if (correctas !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['opciones'],
        message: 'Debe haber exactamente una opción marcada como correcta.',
      });
    }
    if (data.modulo_id && data.certificacion_id) {
      ctx.addIssue({
        code: 'custom',
        path: ['modulo_id'],
        message: 'Una pregunta no puede pertenecer a un módulo y a una certificación a la vez.',
      });
    }
  });

// PATCH parcial: solo se cambian los campos enviados. Los que no llegan se conservan tal cual.
export const editarPreguntaSchema = z
  .object({
    tema_id: z.coerce.number().int().positive('El tema_id debe ser un entero positivo').optional(),
    enunciado: z.string().trim().min(5, 'El enunciado debe tener al menos 5 caracteres').optional(),
    codigo: z.string().trim().optional().nullable(),
    explicacion: z.string().trim().optional().nullable(),
    dificultad: z.enum(['facil', 'media', 'dificil']).optional(),
    activa: z.boolean().optional(),
    opciones: z
      .array(opcionEditarSchema)
      .min(2, 'Debe haber al menos 2 opciones')
      .max(6, 'No puede haber más de 6 opciones')
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (Object.values(data).every((v) => v === undefined)) {
      ctx.addIssue({ code: 'custom', message: 'No has enviado ningún campo para modificar.' });
    }
    if (data.opciones) {
      const correctas = data.opciones.filter((o) => o.es_correcta).length;
      if (correctas !== 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['opciones'],
          message: 'Debe haber exactamente una opción marcada como correcta.',
        });
      }
    }
  });

export const listarPreguntasAdminSchema = z.object({
  modulo_id: z.string().trim().optional(),
  certificacion_id: z.string().trim().optional(),
  tema_id: z.coerce.number().int().positive().optional(),
  activa: z.enum(['true', 'false', 'todas']).default('todas'),
  q: z.string().trim().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export const estadoPreguntaSchema = z.object({
  activa: z.boolean(),
});

export const cambiarRolSchema = z.object({
  rol: z.enum(['usuario', 'editor', 'admin']),
});

export const listarUsuariosAdminSchema = z.object({
  rol: z.enum(['usuario', 'editor', 'admin', 'todos']).default('todos'),
  sin_modulos: z.enum(['true', 'false']).optional(),
  q: z.string().trim().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export const cambiarNickUsuarioSchema = z.object({
  nick: z
    .string({ error: 'El nick es obligatorio' })
    .trim()
    .min(3, 'El nick debe tener al menos 3 caracteres')
    .max(30, 'El nick no puede superar los 30 caracteres')
    .regex(/^[a-zA-Z0-9_.-]{3,30}$/, 'El nick no es válido.'),
});

export const asignarModulosSchema = z.object({
  modulos: z
    .array(z.string().trim().min(1, 'ID de módulo no válido').max(50), {
      error: 'Debes enviar el array modulos',
    })
    .max(50, 'No puedes asignar más de 50 módulos a la vez'),
});

export const actualizarModuloSchema = z
  .object({
    descripcion: z.string().trim().max(2000, 'La descripción no puede superar los 2.000 caracteres').optional().nullable(),
    hoja_ruta_md: z.string().max(100000, 'La hoja de ruta no puede superar los 100.000 caracteres').optional().nullable(),
  })
  .refine((data) => data.descripcion !== undefined || data.hoja_ruta_md !== undefined, {
    message: 'Debes indicar al menos descripcion o hoja_ruta_md.',
  });

export const crearTemaSchema = z.object({
  nombre: z
    .string({ error: 'El nombre del tema es obligatorio' })
    .trim()
    .min(2, 'El nombre del tema debe tener al menos 2 caracteres')
    .max(255, 'El nombre del tema no puede superar los 255 caracteres'),
  orden: z.coerce.number().int().min(1).max(1000).optional(),
});

export const actualizarTemaSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, 'El nombre del tema debe tener al menos 2 caracteres')
      .max(255, 'El nombre del tema no puede superar los 255 caracteres')
      .optional(),
    orden: z.coerce.number().int().min(1).max(1000).optional(),
  })
  .refine((data) => data.nombre !== undefined || data.orden !== undefined, {
    message: 'Debes indicar al menos nombre u orden.',
  });

export const reordenarTemasSchema = z.object({
  temas: z
    .array(
      z.object({
        id: z.coerce.number().int().positive('ID de tema no válido'),
        orden: z.coerce.number().int().min(1).max(1000),
        nombre: z.string().trim().min(2).max(255).optional(),
      })
    )
    .min(1, 'Debes enviar al menos un tema'),
});

export const listarAuditoriaSchema = z.object({
  modulo_id: z.string().trim().optional(),
  accion: z.string().trim().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(30),
});
