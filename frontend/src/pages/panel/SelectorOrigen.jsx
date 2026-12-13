import { useEffect } from 'react';

// Desplegable de módulo o certificación, agrupado por ciclo. Valor: "modulo:<id>" o "certificacion:<id>".
// Recibe el catálogo ya filtrado por rol (useCatalogoAdmin): un editor solo ve sus módulos.
export const valorOrigen = (tipo, id) => (id ? `${tipo}:${id}` : '');

export const leerOrigen = (valor) => {
  const [tipo, ...resto] = String(valor || '').split(':');
  const id = resto.join(':');
  if (!id) return { moduloId: '', certificacionId: '' };
  return tipo === 'certificacion' ? { moduloId: '', certificacionId: id } : { moduloId: id, certificacionId: '' };
};

export default function SelectorOrigen({ catalogo, value, onChange, id, todos = 'Todos', required = false, invalido = false, describedBy }) {
  const validos = [
    ...catalogo.modulos.map((m) => valorOrigen('modulo', m.id)),
    ...catalogo.certificaciones.map((c) => valorOrigen('certificacion', c.id)),
  ];
  // Con un único módulo disponible (un editor con una sola asignatura), queda elegido y bloqueado.
  const unico = validos.length === 1 ? validos[0] : null;

  // Si el valor no está entre los disponibles (p. ej. un enlace a un módulo que no es tuyo),
  // se corrige: al único módulo si solo hay uno, o a «Todos» si hay varios.
  useEffect(() => {
    if (unico && value !== unico) onChange(unico);
    else if (!unico && value && !validos.includes(value)) onChange('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unico, value, validos.join('|')]);

  const grupos = {};
  catalogo.modulos.forEach((m) => {
    const ciclo = m.ciclos?.[0] ?? 'Otros';
    (grupos[ciclo] ??= []).push(m);
  });
  return (
    <select
      id={id}
      value={unico ?? value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      disabled={Boolean(unico)}
      title={unico ? 'Es el único módulo que tienes asignado' : undefined}
      aria-invalid={invalido || undefined}
      aria-describedby={describedBy}
    >
      {!unico && <option value="">{todos}</option>}
      {Object.entries(grupos).map(([ciclo, mods]) => (
        <optgroup key={ciclo} label={`Módulos · ${ciclo}`}>
          {mods.map((m) => (
            <option key={m.id} value={valorOrigen('modulo', m.id)}>
              {m.nombre}
            </option>
          ))}
        </optgroup>
      ))}
      {catalogo.certificaciones.length > 0 && (
        <optgroup label="Certificaciones">
          {catalogo.certificaciones.map((c) => (
            <option key={c.id} value={valorOrigen('certificacion', c.id)}>
              {c.codigo_examen} · {c.nombre.replace(/^Microsoft Certified:\s*/i, '')}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
