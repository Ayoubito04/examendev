import { useId, useMemo, useState } from 'react';

const ORDEN_CICLOS = ['DAM', 'DAW', 'ASIR', 'SMR'];
const normalizar = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// Selección múltiple de módulos agrupados por ciclo, con buscador.
// Un módulo compartido por varios ciclos aparece en el primero y muestra el resto como etiqueta.
//   <SelectorModulos modulos={catalogo.modulos} seleccion={ids} onChange={setIds} />
export default function SelectorModulos({ modulos, seleccion, onChange, deshabilitado = false }) {
  const [filtro, setFiltro] = useState('');
  const idBuscar = useId();
  const elegidos = new Set(seleccion);

  const grupos = useMemo(() => {
    const f = normalizar(filtro.trim());
    const porCiclo = {};
    modulos
      .filter((m) => !f || normalizar(m.nombre).includes(f) || normalizar(m.id).includes(f))
      .forEach((m) => {
        const ciclo = m.ciclos?.[0] ?? 'Otros';
        (porCiclo[ciclo] ??= []).push(m);
      });
    return Object.entries(porCiclo)
      .sort(([a], [b]) => (ORDEN_CICLOS.indexOf(a) + 1 || 99) - (ORDEN_CICLOS.indexOf(b) + 1 || 99))
      .map(([ciclo, mods]) => [ciclo, mods.sort((a, b) => (a.curso ?? 9) - (b.curso ?? 9) || a.nombre.localeCompare(b.nombre, 'es'))]);
  }, [modulos, filtro]);

  const alternar = (id) => onChange(elegidos.has(id) ? seleccion.filter((x) => x !== id) : [...seleccion, id]);
  const nombres = modulos.filter((m) => elegidos.has(m.id)).map((m) => m.nombre);

  return (
    <div className="selector-modulos">
      <div className="selector-modulos__barra">
        <label htmlFor={idBuscar} className="sr-only">
          Buscar módulo
        </label>
        <input id={idBuscar} type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar módulo…" disabled={deshabilitado} />
        <span className="selector-modulos__contador" aria-live="polite">
          {seleccion.length === 0 ? 'Ninguno elegido' : seleccion.length === 1 ? '1 módulo elegido' : `${seleccion.length} módulos elegidos`}
        </span>
      </div>

      <div className="selector-modulos__lista">
        {grupos.length === 0 && <p className="texto-suave selector-modulos__vacio">Ningún módulo coincide con «{filtro}».</p>}
        {grupos.map(([ciclo, mods]) => (
          <fieldset key={ciclo} className="selector-modulos__grupo" disabled={deshabilitado}>
            <legend>{ciclo}</legend>
            {mods.map((m) => (
              <label key={m.id} className={`selector-modulos__opcion ${elegidos.has(m.id) ? 'selector-modulos__opcion--elegida' : ''}`}>
                <input type="checkbox" checked={elegidos.has(m.id)} onChange={() => alternar(m.id)} />
                <span>
                  {m.nombre}
                  <small>
                    {m.curso ? `${m.curso}.º` : ''}
                    {m.ciclos?.length > 1 ? ` · también en ${m.ciclos.slice(1).join(', ')}` : ''}
                  </small>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>

      {nombres.length > 0 && (
        <p className="selector-modulos__resumen texto-suave">
          <strong>Elegidos:</strong> {nombres.join(', ')}
        </p>
      )}
    </div>
  );
}
