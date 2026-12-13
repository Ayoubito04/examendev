import { useEffect } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import Avatar from '../../components/Avatar.jsx';
import { EstadoError, EstadoVacio, Esqueleto } from '../../components/estados/Estados.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePeticion } from '../../hooks/usePeticion.js';
import { adminApi, ROLES } from '../../api/admin.js';

// Chips con los módulos del editor. Con muchos, se muestran los primeros y un contador.
const MAX_CHIPS = 6;
function ChipsModulos({ modulos }) {
  const visibles = modulos.slice(0, MAX_CHIPS);
  const resto = modulos.length - visibles.length;
  return (
    <div className="panel-gestion__modulos">
      <span className="panel-gestion__modulos-titulo" id="tus-modulos">
        {modulos.length === 1 ? 'Tu módulo' : `Tus ${modulos.length} módulos`}
      </span>
      <ul className="chips-modulo" aria-labelledby="tus-modulos">
        {visibles.map((m) => (
          <li key={m.id} className="chip-modulo">
            {m.nombre}
            {m.ciclos?.length > 0 && <small>{m.ciclos.join(' · ')}</small>}
          </li>
        ))}
        {resto > 0 && <li className="chip-modulo chip-modulo--mas">+{resto} más</li>}
      </ul>
    </div>
  );
}

// Estructura común del panel: cabecera con el rol, los módulos del editor y navegación por secciones.
export default function Panel() {
  const { usuario, esAdmin, esEditor, actualizarModulosAsignados } = useAuth();

  // El editor pide sus módulos al entrar: así el panel no depende de lo guardado en localStorage
  // y refleja al momento si el admin le ha quitado o añadido alguno.
  const misModulos = usePeticion(() => (esEditor ? adminApi.misModulos() : Promise.resolve(null)), [esEditor]);
  useEffect(() => {
    if (esEditor && misModulos.datos) actualizarModulosAsignados(misModulos.datos.map((m) => m.id));
  }, [esEditor, misModulos.datos, actualizarModulosAsignados]);

  const secciones = [
    { to: '/panel', nombre: 'Resumen', end: true },
    { to: '/panel/preguntas', nombre: 'Preguntas', end: true },
    { to: '/panel/preguntas/nueva', nombre: 'Nueva pregunta' },
    ...(esAdmin ? [{ to: '/panel/usuarios', nombre: 'Usuarios' }] : []),
  ];
  const nombreRol = ROLES.find((r) => r.id === usuario.rol)?.nombre ?? usuario.rol;
  const modulosEditor = misModulos.datos ?? [];
  const sinModulos = esEditor && misModulos.datos && modulosEditor.length === 0;

  let contenido = <Outlet />;
  if (esEditor && misModulos.cargando && !misModulos.datos) {
    contenido = <Esqueleto filas={3} alto={90} etiqueta="Cargando tus módulos" />;
  } else if (esEditor && misModulos.error) {
    contenido = <EstadoError error={misModulos.error} onReintentar={misModulos.reintentar} titulo="No se han podido cargar tus módulos" />;
  } else if (sinModulos) {
    contenido = (
      <EstadoVacio
        icono="🧑‍🏫"
        titulo="Aún no tienes módulos asignados"
        texto="Cuando un administrador te asigne tus módulos, podrás crear y revisar sus preguntas desde aquí. Si crees que es un error, pídeselo al equipo de ExamenDev."
      >
        <Link to="/contacto" className="btn btn--oscuro">
          Contactar con el equipo
        </Link>
      </EstadoVacio>
    );
  }

  return (
    <section className="panel-gestion contenedor">
      <header className="panel-gestion__cabecera">
        <div>
          <span className="pildora">Panel de gestión</span>
          <h1 className="titulo-display titulo-display--sm">
            Hola, <span className="destacado">{usuario.nick}</span>
          </h1>
          <p className="panel-gestion__intro texto-suave">
            {esAdmin
              ? 'Gestiona el banco de preguntas de todos los módulos y certificaciones, los usuarios, sus roles y los módulos de cada profesor.'
              : 'Mantén al día las preguntas de tus módulos: créalas, publícalas u ocúltalas y elimina las que sobren.'}
          </p>
          {esEditor && modulosEditor.length > 0 && <ChipsModulos modulos={modulosEditor} />}
        </div>
        <div className="panel-gestion__yo">
          <Avatar id={usuario.avatar} tamano={44} />
          <span className={`rol-chip rol-chip--${usuario.rol}`}>{nombreRol}</span>
        </div>
      </header>

      {!sinModulos && (
        <nav className="panel-gestion__nav" aria-label="Secciones del panel">
          {secciones.map((s) => (
            <NavLink key={s.to} to={s.to} end={s.end} className="panel-gestion__enlace">
              {s.nombre}
            </NavLink>
          ))}
        </nav>
      )}

      {contenido}
    </section>
  );
}
