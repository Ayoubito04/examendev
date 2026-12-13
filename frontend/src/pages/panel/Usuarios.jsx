import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Avatar from '../../components/Avatar.jsx';
import Dialogo from '../../components/Dialogo.jsx';
import SelectorModulos from '../../components/SelectorModulos.jsx';
import { EstadoError, EstadoVacio, Esqueleto } from '../../components/estados/Estados.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePeticion } from '../../hooks/usePeticion.js';
import { useCatalogoAdmin } from '../../hooks/useCatalogoAdmin.js';
import { adminApi, ROLES } from '../../api/admin.js';

const LIMITE = 20;
const NICK_VALIDO = /^[a-zA-Z0-9_.-]{3,30}$/;
const nf = new Intl.NumberFormat('es-ES');
const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const FILTRO_ROL = { todos: 'Todos', usuario: 'Usuarios', editor: 'Editores', admin: 'Administradores' };
const nombreRol = (id) => ROLES.find((r) => r.id === id)?.nombre ?? id;
const MAX_CHIPS = 3;
const textoModulos = (n) => (n === 1 ? '1 módulo' : `${n} módulos`);

// Módulos de un usuario en la tabla: chips para el editor, «Todos» para el admin.
function CeldaModulos({ u, nombreModulo, onAsignar }) {
  if (u.rol === 'admin') return <span className="texto-suave">Todos</span>;
  if (u.rol !== 'editor') return <span className="texto-suave" aria-label="Sin módulos">—</span>;
  const ids = u.modulos_asignados ?? [];
  return (
    <div className="celda-modulos">
      {ids.length === 0 ? (
        <span className="etiqueta etiqueta--aviso">Sin módulos</span>
      ) : (
        <ul className="chips-modulo chips-modulo--compactos" aria-label={`Módulos de ${u.nick}`}>
          {ids.slice(0, MAX_CHIPS).map((id) => (
            <li key={id} className="chip-modulo">
              {nombreModulo(id)}
            </li>
          ))}
          {ids.length > MAX_CHIPS && (
            <li className="chip-modulo chip-modulo--mas" title={ids.slice(MAX_CHIPS).map(nombreModulo).join(', ')}>
              +{ids.length - MAX_CHIPS}
            </li>
          )}
        </ul>
      )}
      <button type="button" className="btn btn--fantasma btn--sm" onClick={() => onAsignar(u)} aria-label={`${ids.length ? 'Cambiar los módulos de' : 'Asignar módulos a'} ${u.nick}`}>
        {ids.length ? 'Cambiar' : 'Asignar módulos'}
      </button>
    </div>
  );
}

export default function Usuarios() {
  const { usuario: yo } = useAuth();
  const [params, setParams] = useSearchParams();
  const rol = ['usuario', 'editor', 'admin'].includes(params.get('rol')) ? params.get('rol') : 'todos';
  const q = params.get('q') ?? '';
  const sinModulos = params.get('sin_modulos') === 'true';
  const pagina = Math.max(1, Number(params.get('pagina')) || 1);

  const [busqueda, setBusqueda] = useState(q);
  const [aviso, setAviso] = useState(null);
  const [accion, setAccion] = useState(null); // { tipo: 'rol' | 'nick' | 'borrar' | 'modulos', u, rol? }
  const [seleccion, setSeleccion] = useState([]); // módulos elegidos en el diálogo
  const [nick, setNick] = useState('');
  const [errorNick, setErrorNick] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const temporizador = useRef(null);

  const cambiar = (cambios, reiniciarPagina = true) => {
    const n = new URLSearchParams(params);
    Object.entries(cambios).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (reiniciarPagina) n.delete('pagina');
    setParams(n, { replace: true });
  };

  useEffect(() => {
    clearTimeout(temporizador.current);
    if (busqueda === q) return;
    temporizador.current = setTimeout(() => cambiar({ q: busqueda.trim() }), 350);
    return () => clearTimeout(temporizador.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda]);

  const lista = usePeticion(
    () => adminApi.listarUsuarios({ rol, q, pagina, limite: LIMITE, sin_modulos: sinModulos ? 'true' : undefined }),
    [rol, q, pagina, sinModulos],
  );
  const catalogo = useCatalogoAdmin();
  const nombreModulo = (id) => catalogo.datos?.modulos.find((m) => m.id === id)?.nombre ?? id;

  const abrirAsignacion = (u) => {
    setSeleccion(u.modulos_asignados ?? []);
    setAccion({ tipo: 'modulos', u });
  };

  const cerrar = () => {
    if (trabajando) return;
    setAccion(null);
    setErrorNick(null);
  };

  const ejecutar = async () => {
    const { tipo, u } = accion;
    if (tipo === 'nick') {
      const limpio = nick.trim();
      if (!NICK_VALIDO.test(limpio)) {
        setErrorNick('Entre 3 y 30 caracteres: letras, números, punto, guion o guion bajo.');
        return;
      }
    }
    setTrabajando(true);
    try {
      if (tipo === 'rol') {
        await adminApi.cambiarRol(u.id, accion.rol);
        // Al pasar a editor se asignan a la vez sus módulos (si se ha elegido alguno).
        if (accion.rol === 'editor' && seleccion.length > 0) {
          await adminApi.asignarModulos(u.id, seleccion);
          setAviso({ tipo: 'ok', texto: `${u.nick} ahora es editor de ${textoModulos(seleccion.length)}.` });
        } else if (accion.rol === 'editor') {
          setAviso({ tipo: 'ok', texto: `${u.nick} ahora es editor, pero aún no tiene módulos: asígnaselos para que pueda trabajar.` });
        } else {
          setAviso({ tipo: 'ok', texto: `${u.nick} ahora es ${nombreRol(accion.rol).toLowerCase()}.${u.rol === 'editor' ? ' Se han quitado sus módulos.' : ''}` });
        }
      } else if (tipo === 'modulos') {
        await adminApi.asignarModulos(u.id, seleccion);
        setAviso({
          tipo: 'ok',
          texto: seleccion.length ? `${u.nick} gestiona ahora ${textoModulos(seleccion.length)}.` : `${u.nick} se ha quedado sin módulos asignados.`,
        });
      } else if (tipo === 'nick') {
        await adminApi.cambiarNick(u.id, nick.trim());
        setAviso({ tipo: 'ok', texto: `Nick cambiado: ${u.nick} → ${nick.trim()}.` });
      } else {
        await adminApi.borrarUsuario(u.id);
        setAviso({ tipo: 'ok', texto: `Cuenta de ${u.nick} eliminada.` });
      }
      setAccion(null);
      lista.reintentar();
    } catch (err) {
      if (tipo === 'nick' && err.campo === 'nick') setErrorNick(err.message);
      else {
        setAviso({ tipo: 'error', texto: err.message });
        setAccion(null);
      }
    } finally {
      setTrabajando(false);
    }
  };

  const filas = lista.datos?.usuarios ?? [];
  const hayFiltros = rol !== 'todos' || q || sinModulos;

  const tituloDialogo = (() => {
    if (!accion) return '';
    const { tipo, u } = accion;
    if (tipo === 'rol') return accion.rol === 'editor' ? `Hacer editor a ${u.nick}` : `¿Cambiar el rol de ${u.nick}?`;
    if (tipo === 'modulos') return `Módulos de ${u.nick}`;
    if (tipo === 'nick') return `Cambiar el nick de ${u.nick}`;
    return `¿Eliminar la cuenta de ${u.nick}?`;
  })();

  return (
    <div className="panel-seccion">
      <h2 className="subtitulo-seccion">Usuarios</h2>

      <form className="panel-filtros" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="panel-filtros__campo panel-filtros__campo--ancho">
          <span>Buscar</span>
          <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nick o correo…" />
        </label>
        <div className="panel-filtros__campo">
          <span id="filtro-rol">Rol</span>
          <div className="segmentos" role="group" aria-labelledby="filtro-rol">
            {[{ id: 'todos', nombre: 'Todos' }, ...ROLES].map((r) => (
              <button
                key={r.id}
                type="button"
                className={`segmento ${rol === r.id && !sinModulos ? 'segmento--activo' : ''}`}
                aria-pressed={rol === r.id && !sinModulos}
                onClick={() => cambiar({ rol: r.id === 'todos' ? '' : r.id, sin_modulos: '' })}
              >
                {FILTRO_ROL[r.id]}
              </button>
            ))}
            <button
              type="button"
              className={`segmento ${sinModulos ? 'segmento--activo' : ''}`}
              aria-pressed={sinModulos}
              onClick={() => cambiar({ sin_modulos: sinModulos ? '' : 'true', rol: '' })}
            >
              Editores sin módulo
            </button>
          </div>
        </div>
      </form>

      <div aria-live="polite">{aviso && <p className={`alerta alerta--${aviso.tipo === 'ok' ? 'ok' : 'error'}`}>{aviso.texto}</p>}</div>

      {lista.cargando && !lista.datos ? (
        <Esqueleto filas={6} alto={56} etiqueta="Cargando usuarios" />
      ) : lista.error ? (
        <EstadoError error={lista.error} onReintentar={lista.reintentar} titulo="No se han podido cargar los usuarios" />
      ) : filas.length === 0 ? (
        <EstadoVacio
          icono={sinModulos ? '✅' : '👤'}
          titulo={sinModulos ? 'Todos los editores tienen módulos' : hayFiltros ? 'Ningún usuario coincide' : 'No hay usuarios'}
          texto={sinModulos ? 'No queda ningún profesor pendiente de asignar.' : hayFiltros ? 'Prueba con otra búsqueda o rol.' : undefined}
        />
      ) : (
        <>
          <div className="tabla-scroll" aria-busy={lista.cargando}>
            <table className="tabla tabla-usuarios">
              <caption className="sr-only">Usuarios registrados</caption>
              <thead>
                <tr>
                  <th scope="col">Usuario</th>
                  <th scope="col">Rol</th>
                  <th scope="col">Módulos</th>
                  <th scope="col">Puntos</th>
                  <th scope="col">Alta</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filas.map((u) => {
                  const esYo = String(u.id) === String(yo.id);
                  return (
                    <tr key={u.id} className={esYo ? 'fila--yo' : undefined}>
                      <th scope="row">
                        <span className="tabla-usuarios__usuario">
                          <Avatar id={u.avatar_url} tamano={34} />
                          <span>
                            <strong>{u.nick}</strong>
                            {esYo && <span className="etiqueta etiqueta--ok"> Tú</span>}
                            <small>{u.email}</small>
                          </span>
                        </span>
                      </th>
                      <td>
                        <label className="sr-only" htmlFor={`rol-${u.id}`}>
                          Rol de {u.nick}
                        </label>
                        <select
                          id={`rol-${u.id}`}
                          className={`selector-rol selector-rol--${u.rol}`}
                          value={u.rol}
                          disabled={esYo}
                          title={esYo ? 'No puedes cambiar tu propio rol' : undefined}
                          onChange={(e) => {
                            setSeleccion([]);
                            setAccion({ tipo: 'rol', u, rol: e.target.value });
                          }}
                        >
                          {ROLES.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.nombre}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <CeldaModulos u={u} nombreModulo={nombreModulo} onAsignar={abrirAsignacion} />
                      </td>
                      <td className="tabla-usuarios__puntos">{nf.format(u.puntos_totales ?? 0)} pts</td>
                      <td className="texto-suave">{fecha(u.created_at)}</td>
                      <td className="tabla__acciones">
                        <button
                          type="button"
                          className="btn btn--oscuro btn--sm"
                          onClick={() => {
                            setNick(u.nick);
                            setErrorNick(null);
                            setAccion({ tipo: 'nick', u });
                          }}
                        >
                          Cambiar nick
                        </button>
                        <button type="button" className="btn btn--peligro btn--sm" disabled={esYo} onClick={() => setAccion({ tipo: 'borrar', u })} aria-label={`Eliminar la cuenta de ${u.nick}`}>
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {lista.datos.paginas > 1 ? (
            <nav className="paginacion" aria-label="Paginación">
              <button type="button" className="btn btn--oscuro btn--sm" disabled={pagina <= 1} onClick={() => cambiar({ pagina: pagina - 1 > 1 ? String(pagina - 1) : '' }, false)}>
                ← Anterior
              </button>
              <span className="paginacion__info">
                Página {lista.datos.pagina} de {lista.datos.paginas} · {lista.datos.total} usuarios
              </span>
              <button type="button" className="btn btn--oscuro btn--sm" disabled={pagina >= lista.datos.paginas} onClick={() => cambiar({ pagina: String(pagina + 1) }, false)}>
                Siguiente →
              </button>
            </nav>
          ) : (
            <p className="paginacion__info texto-suave">{lista.datos.total} {lista.datos.total === 1 ? 'usuario' : 'usuarios'}</p>
          )}
        </>
      )}

      <Dialogo
        abierto={Boolean(accion)}
        titulo={tituloDialogo}
        peligro={accion?.tipo === 'borrar'}
        ancho={accion?.tipo === 'modulos' || (accion?.tipo === 'rol' && accion.rol === 'editor')}
        onCerrar={cerrar}
        acciones={
          <>
            <button type="button" className="btn btn--oscuro" onClick={cerrar} disabled={trabajando}>
              Cancelar
            </button>
            <button type="button" className={`btn ${accion?.tipo === 'borrar' ? 'btn--peligro' : 'btn--primario'}`} onClick={ejecutar} disabled={trabajando} aria-busy={trabajando}>
              {trabajando
                ? 'Guardando…'
                : accion?.tipo === 'borrar'
                  ? 'Eliminar cuenta'
                  : accion?.tipo === 'modulos'
                    ? 'Guardar módulos'
                    : accion?.tipo === 'rol' && accion.rol === 'editor'
                      ? seleccion.length
                        ? `Hacer editor con ${textoModulos(seleccion.length)}`
                        : 'Hacer editor sin módulos'
                      : 'Confirmar'}
            </button>
          </>
        }
      >
        {accion?.tipo === 'rol' && (
          <p>
            Pasará de <strong>{nombreRol(accion.u.rol)}</strong> a <strong>{nombreRol(accion.rol)}</strong>.
            {accion.rol === 'admin' && ' Podrá gestionar usuarios y roles, incluido el tuyo.'}
            {accion.rol === 'editor' && ' Solo podrá crear, ocultar y eliminar preguntas de los módulos que le asignes.'}
            {accion.rol === 'usuario' && ' Perderá el acceso al panel de gestión.'}
            {accion.u.rol === 'editor' && accion.rol !== 'editor' && ' Se quitarán sus módulos asignados.'}
          </p>
        )}
        {((accion?.tipo === 'rol' && accion.rol === 'editor') || accion?.tipo === 'modulos') && (
          <>
            {accion.tipo === 'modulos' && <p className="texto-suave">Elige los módulos que podrá gestionar. El cambio se aplica al momento, sin que tenga que volver a iniciar sesión.</p>}
            {catalogo.datos ? (
              <SelectorModulos modulos={catalogo.datos.modulos} seleccion={seleccion} onChange={setSeleccion} deshabilitado={trabajando} />
            ) : catalogo.error ? (
              <p className="alerta alerta--error">No se han podido cargar los módulos: {catalogo.error.message}</p>
            ) : (
              <p className="texto-suave">Cargando módulos…</p>
            )}
          </>
        )}
        {accion?.tipo === 'nick' && (
          <div className="campo">
            <label htmlFor="nuevo-nick">Nuevo nick</label>
            <input
              id="nuevo-nick"
              value={nick}
              maxLength={30}
              autoFocus
              onChange={(e) => {
                setNick(e.target.value);
                setErrorNick(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && ejecutar()}
              aria-invalid={Boolean(errorNick) || undefined}
              aria-describedby={errorNick ? 'nuevo-nick-error' : 'nuevo-nick-ayuda'}
            />
            {errorNick ? (
              <span className="campo__error" id="nuevo-nick-error">
                {errorNick}
              </span>
            ) : (
              <span className="campo__ayuda" id="nuevo-nick-ayuda">
                Útil para moderar nicks inapropiados. El usuario verá el cambio al volver a entrar.
              </span>
            )}
          </div>
        )}
        {accion?.tipo === 'borrar' && (
          <p className="texto-suave">
            Se borrarán su perfil, sus partidas y su progreso ({accion.u.email}). No se puede deshacer.
          </p>
        )}
      </Dialogo>
    </div>
  );
}
