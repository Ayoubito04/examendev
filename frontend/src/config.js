// Datos generales de la marca. Cambia el correo por el tuyo antes de publicar.
export const SITE = {
  nombre: 'ExamenDev',
  email: 'hola@examendev.es',
  convocatoria: 'Convocatoria de mayo',
};

// Datos del titular para el aviso legal y la política de privacidad.
// Los valores entre corchetes se ven resaltados en la web hasta que los rellenes: cámbialos antes de publicar.
export const LEGAL = {
  titular: '[Nombre y apellidos del titular]',
  nif: '[NIF]',
  domicilio: '[Domicilio a efectos de notificaciones]',
  email: SITE.email,
  dominio: 'examendev.es',
  // Proveedores que tratan datos por cuenta de ExamenDev (se completan al hacer el despliegue).
  alojamiento: '[Proveedor de alojamiento de la web, la API y la base de datos]',
  correo: '[Proveedor de envío de correos]',
  actualizado: '6 de diciembre de 2026',
};

// Número de preguntas aleatorias de cada examen, tanto en práctica como en simulacro.
export const PREGUNTAS_POR_EXAMEN = 30;

// Duración total del simulacro de examen, en minutos.
export const MINUTOS_SIMULACRO = 90;

// Nota mínima (sobre 10) para considerar un test aprobado.
export const NOTA_APROBADO = 5;
