import { Link } from 'react-router-dom';
import { EstadoError, Esqueleto } from '../../components/estados/Estados.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePeticion } from '../../hooks/usePeticion.js';
import { adminApi } from '../../api/admin.js';

const nf = new Intl.NumberFormat('es-ES');

function Kpi({ etiqueta, valor, detalle, tono, enlace }) {
  return (
    <div className={`kpi ${tono ? `kpi--${tono}` : ''}`}>
      <dt className="kpi__etiqueta">{etiqueta}</dt>
      <dd className="kpi__valor">{nf.format(valor)}</dd>
      {detalle && <dd className="kpi__detalle">{detalle}</dd>}
      {enlace && (
        <dd className="kpi__detalle">
          <Link to={enlace.to} className="enlace">
            {enlace.texto}
          </Link>
        </dd>
      )}
    </div>
  );
}

// Huecos del editor: los temas de sus módulos con menos preguntas.
function huecosEditor(modulos) {
  const varios = modulos.length > 1;
  return modulos
    .flatMap((m) =>
      (m.temas ?? []).map((t) => ({
        id: `${m.id}-${t.id}`,
        nombre: t.nombre,
        tipo: varios ? `Tema ${t.orden} · ${m.nombre}` : `Tema ${t.orden}`,
        total: t.total_preguntas ?? 0,
        enlace: `/panel/preguntas/nueva?modulo=${m.id}`,
      })),
    )
    .sort((a, b) => a.total - b.total)
    .slice(0, 6);
}

// Huecos del admin: módulos y certificaciones con menos preguntas.
function huecosAdmin(modulos, certificaciones) {
  return [
    ...modulos.map((m) => ({ id: `modulo-${m.id}`, nombre: m.nombre, tipo: 'Módulo', total: m.total_preguntas ?? 0, enlace: `/panel/preguntas/nueva?modulo=${m.id}` })),
    ...certificaciones.map((c) => ({
      id: `certificacion-${c.id}`,
      nombre: `${c.codigo_examen} · ${c.nombre.replace(/^Microsoft Certified:\s*/i, '')}`,
      tipo: 'Certificación',
      total: c.total_preguntas ?? null,
      enlace: `/panel/preguntas/nueva?certificacion=${c.id}`,
    })),
  ]
    .filter((h) => h.total !== null)
    .sort((a, b) => a.total - b.total)
    .slice(0, 6);
}

export default function Resumen() {
  const { esAdmin } = useAuth();
  const { cargando, datos, error, reintentar } = usePeticion(() => adminApi.resumen({ esAdmin }), [esAdmin]);

  if (cargando) return <Esqueleto filas={3} alto={110} etiqueta="Cargando el resumen" />;
  if (error) return <EstadoError error={error} onReintentar={reintentar} titulo="No se ha podido cargar el resumen" />;

  const { preguntas, usuarios, asignaciones, modulos, certificaciones } = datos;
  const pctActivas = preguntas.total ? Math.round((preguntas.activas / preguntas.total) * 100) : 0;
  const totalTemas = modulos.reduce((n, m) => n + (m.total_temas ?? m.temas?.length ?? 0), 0);

  // Donde más falta contenido: temas de sus módulos (editor) o módulos y certificaciones (admin).
  const huecos = esAdmin ? huecosAdmin(modulos, certificaciones) : huecosEditor(modulos);
  const maxHueco = Math.max(20, ...huecos.map((h) => h.total));

  return (
    <div className="panel-resumen">
      <h2 className="subtitulo-seccion">{esAdmin ? 'Banco de preguntas' : modulos.length === 1 ? 'Tu módulo' : 'Tus módulos'}</h2>
      <dl className="kpis">
        <Kpi etiqueta={esAdmin ? 'Preguntas en total' : modulos.length === 1 ? 'Preguntas del módulo' : 'Preguntas de tus módulos'} valor={preguntas.total} />
        <Kpi etiqueta="Publicadas" valor={preguntas.activas} detalle={`${pctActivas} % ${esAdmin ? 'del banco' : 'del total'}`} tono="ok" />
        <Kpi etiqueta="Ocultas" valor={preguntas.ocultas} detalle="No salen en los tests" tono="aviso" />
        {esAdmin ? (
          <Kpi etiqueta="Módulos y certificaciones" valor={modulos.length + certificaciones.length} detalle={`${modulos.length} ${modulos.length === 1 ? 'módulo' : 'módulos'} · ${certificaciones.length} ${certificaciones.length === 1 ? 'certificación' : 'certificaciones'}`} />
        ) : (
          <Kpi etiqueta={modulos.length === 1 ? 'Temas' : 'Módulos asignados'} valor={modulos.length === 1 ? totalTemas : modulos.length} detalle={modulos.length === 1 ? modulos[0].nombre : `${nf.format(totalTemas)} temas en total`} />
        )}
      </dl>

      {usuarios && (
        <>
          <h2 className="subtitulo-seccion">Usuarios</h2>
          <dl className="kpis">
            <Kpi etiqueta="Cuentas registradas" valor={usuarios.total} />
            <Kpi etiqueta="Editores" valor={usuarios.editores} />
            <Kpi etiqueta="Administradores" valor={usuarios.admins} />
            <Kpi etiqueta="Usuarios estándar" valor={Math.max(0, usuarios.total - usuarios.editores - usuarios.admins)} />
          </dl>
        </>
      )}

      {asignaciones && (
        <>
          <h2 className="subtitulo-seccion">Profesores y módulos</h2>
          <dl className="kpis">
            <Kpi
              etiqueta="Editores sin módulo"
              valor={asignaciones.editoresSinModulo}
              detalle={asignaciones.editoresSinModulo ? 'No pueden crear preguntas todavía' : 'Todos tienen al menos uno'}
              tono={asignaciones.editoresSinModulo ? 'aviso' : 'ok'}
              enlace={asignaciones.editoresSinModulo ? { to: '/panel/usuarios?sin_modulos=true', texto: 'Asignar módulos' } : null}
            />
            <Kpi
              etiqueta="Módulos sin profesor"
              valor={asignaciones.modulosSinEditor}
              detalle={`de ${nf.format(asignaciones.totalModulos)} módulos`}
              tono={asignaciones.modulosSinEditor ? 'aviso' : 'ok'}
            />
          </dl>
        </>
      )}

      <div className="panel-resumen__columnas">
        <article className="tarjeta panel">
          <h2 className="panel__titulo">Dónde faltan preguntas</h2>
          <p className="panel__ayuda texto-suave">{esAdmin ? 'Módulos y certificaciones con menos preguntas.' : 'Temas de tus módulos con menos preguntas.'}</p>
          <ul className="huecos">
            {huecos.map((h) => (
              <li key={h.id} className="hueco">
                <div className="hueco__cabecera">
                  <span className="hueco__nombre">
                    <small>{h.tipo}</small>
                    {h.nombre}
                  </span>
                  <strong className="hueco__total">{h.total}</strong>
                </div>
                <div className="hueco__pista" aria-hidden="true">
                  <span style={{ width: `${(h.total / maxHueco) * 100}%` }} />
                </div>
                <Link to={h.enlace} className="enlace hueco__accion">
                  Añadir pregunta
                </Link>
              </li>
            ))}
          </ul>
        </article>

        <article className="tarjeta panel">
          <h2 className="panel__titulo">Accesos rápidos</h2>
          <div className="accesos">
            <Link to="/panel/preguntas/nueva" className="acceso">
              <span aria-hidden="true">➕</span>
              <strong>Crear una pregunta</strong>
              <small>Con 2 a 6 opciones y su explicación.</small>
            </Link>
            <Link to="/panel/preguntas?activa=false" className="acceso">
              <span aria-hidden="true">👁️</span>
              <strong>Revisar preguntas ocultas</strong>
              <small>{nf.format(preguntas.ocultas)} pendientes de publicar.</small>
            </Link>
            {usuarios && (
              <Link to="/panel/usuarios" className="acceso">
                <span aria-hidden="true">👥</span>
                <strong>Gestionar usuarios</strong>
                <small>Roles, nicks y cuentas.</small>
              </Link>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}
