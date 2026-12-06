import { Link } from 'react-router-dom';
import Dato from './Dato.jsx';
import { LEGAL, SITE } from '../../config.js';

const ALMACENAMIENTO = [
  {
    clave: 'examendev:sesion',
    donde: 'localStorage',
    para: 'Mantener tu sesión iniciada. Se borra al cerrar sesión.',
  },
  {
    clave: 'examendev:tema',
    donde: 'localStorage',
    para: 'Recordar si prefieres el tema claro, el oscuro o el del sistema.',
  },
  {
    clave: 'examendev:partida-pendiente',
    donde: 'sessionStorage',
    para: 'Guardar una partida de trivia jugada sin sesión para enviarla al ranking cuando entres. Se borra al cerrar la pestaña.',
  },
];

export default function Privacidad() {
  return (
    <article className="legal contenedor">
      <header className="legal__intro">
        <span className="pildora">Legal</span>
        <h1 className="titulo-display titulo-display--md">Política de privacidad</h1>
        <p className="lead">
          Qué datos guarda {SITE.nombre}, para qué los usa y cómo puedes consultarlos o borrarlos. Sin publicidad, sin analítica y sin cookies de
          seguimiento.
        </p>
        <p className="texto-suave legal__fecha">Última actualización: {LEGAL.actualizado}</p>
      </header>

      <nav className="tarjeta legal__indice" aria-label="Índice">
        <ol>
          <li><a href="#responsable">Responsable</a></li>
          <li><a href="#datos">Qué datos tratamos</a></li>
          <li><a href="#finalidad">Para qué y con qué base legal</a></li>
          <li><a href="#visibles">Qué ven otros usuarios</a></li>
          <li><a href="#conservacion">Cuánto tiempo los guardamos</a></li>
          <li><a href="#destinatarios">Con quién se comparten</a></li>
          <li><a href="#almacenamiento">Cookies y almacenamiento en tu navegador</a></li>
          <li><a href="#derechos">Tus derechos</a></li>
          <li><a href="#menores">Menores de edad</a></li>
          <li><a href="#seguridad">Seguridad</a></li>
          <li><a href="#cambios">Cambios en esta política</a></li>
        </ol>
      </nav>

      <section id="responsable" className="legal__seccion">
        <h2>1. Responsable</h2>
        <ul>
          <li>Titular: <Dato valor={LEGAL.titular} /></li>
          <li>NIF: <Dato valor={LEGAL.nif} /></li>
          <li>Domicilio: <Dato valor={LEGAL.domicilio} /></li>
          <li>
            Correo de contacto: <a className="enlace" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
          </li>
        </ul>
      </section>

      <section id="datos" className="legal__seccion">
        <h2>2. Qué datos tratamos</h2>
        <p>Puedes usar el temario y hacer tests sin cuenta. Solo guardamos datos tuyos si creas una cuenta o si nos escribes:</p>
        <ul>
          <li>
            <strong>Datos de la cuenta:</strong> nick, correo electrónico, contraseña (guardada cifrada con un hash, nunca en claro), el avatar que
            elijas entre los disponibles y el ciclo que estudias.
          </li>
          <li>
            <strong>Actividad en la plataforma:</strong> las partidas que haces (módulo, modo, aciertos, fallos, tiempo y fecha), tus respuestas,
            los puntos, las rachas y los logros.
          </li>
          <li>
            <strong>Mensajes:</strong> si nos escribes desde la página de <Link to="/contacto" className="enlace">contacto</Link> o por correo,
            tu dirección de correo y lo que nos cuentes.
          </li>
        </ul>
        <p>No pedimos tu nombre real, tu teléfono ni tu centro de estudios, y no usamos herramientas de analítica ni publicidad.</p>
      </section>

      <section id="finalidad" className="legal__seccion">
        <h2>3. Para qué y con qué base legal</h2>
        <div className="legal__tabla-envoltorio">
          <table className="legal__tabla">
            <thead>
              <tr>
                <th scope="col">Finalidad</th>
                <th scope="col">Base legal (RGPD)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Crear y gestionar tu cuenta, guardar tu progreso y mostrarte tus estadísticas.</td>
                <td>Ejecución de las condiciones de uso que aceptas al registrarte (art. 6.1.b).</td>
              </tr>
              <tr>
                <td>Mostrar tu nick, avatar y puntos en el ranking.</td>
                <td>Ejecución de las condiciones de uso (art. 6.1.b): el ranking forma parte del servicio.</td>
              </tr>
              <tr>
                <td>Enviarte el enlace para restablecer la contraseña cuando lo pidas.</td>
                <td>Ejecución de las condiciones de uso (art. 6.1.b).</td>
              </tr>
              <tr>
                <td>Revisar nicks que incumplen las <Link to="/normas" className="enlace">normas de uso</Link> y proteger la plataforma frente a abusos.</td>
                <td>Interés legítimo en mantener un servicio seguro y respetuoso (art. 6.1.f).</td>
              </tr>
              <tr>
                <td>Responder a tus mensajes.</td>
                <td>Tu consentimiento al escribirnos (art. 6.1.a).</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>No tomamos decisiones automatizadas que te afecten de forma significativa ni elaboramos perfiles con fines comerciales.</p>
      </section>

      <section id="visibles" className="legal__seccion">
        <h2>4. Qué ven otros usuarios</h2>
        <p>
          Los usuarios con sesión iniciada ven en el ranking tu <strong>nick</strong>, tu <strong>avatar</strong> y tus <strong>puntos</strong>.
          Tu correo y tus estadísticas detalladas no los ve ningún otro usuario. Solo los administradores pueden ver tu correo, y únicamente para
          gestionar cuentas o atender tus solicitudes.
        </p>
      </section>

      <section id="conservacion" className="legal__seccion">
        <h2>5. Cuánto tiempo los guardamos</h2>
        <ul>
          <li>
            <strong>Cuenta y actividad:</strong> mientras tengas la cuenta. Si la borras, se eliminan a la vez tu perfil, tus partidas, tus
            respuestas y tu posición en el ranking.
          </li>
          <li>
            <strong>Mensajes:</strong> el tiempo necesario para resolver tu consulta y, como máximo, un año.
          </li>
          <li>
            <strong>Enlaces para restablecer la contraseña:</strong> caducan a los pocos minutos y después se descartan.
          </li>
        </ul>
      </section>

      <section id="destinatarios" className="legal__seccion">
        <h2>6. Con quién se comparten</h2>
        <p>No vendemos ni cedemos tus datos a nadie. Solo acceden a ellos los proveedores que necesitamos para que la web funcione, que los tratan por
          cuenta de {SITE.nombre} y con contrato de encargo de tratamiento:</p>
        <ul>
          <li>Alojamiento: <Dato valor={LEGAL.alojamiento} /></li>
          <li>Envío de correos: <Dato valor={LEGAL.correo} /></li>
        </ul>
        <p>
          Si alguno de ellos trata datos fuera del Espacio Económico Europeo, lo indicaremos aquí junto con la garantía que lo ampara (por ejemplo,
          una decisión de adecuación o las cláusulas contractuales tipo de la Comisión Europea). También comunicaremos datos a las autoridades
          cuando una ley nos obligue.
        </p>
      </section>

      <section id="almacenamiento" className="legal__seccion">
        <h2>7. Cookies y almacenamiento en tu navegador</h2>
        <p>
          {SITE.nombre} <strong>no usa cookies</strong> ni carga contenido de terceros: las fuentes y los iconos se sirven desde nuestro propio
          servidor. Para funcionar guarda unos pocos datos en el almacenamiento local de tu navegador, que nunca se usan para seguirte ni se comparten:
        </p>
        <div className="legal__tabla-envoltorio">
          <table className="legal__tabla">
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Dónde</th>
                <th scope="col">Para qué</th>
              </tr>
            </thead>
            <tbody>
              {ALMACENAMIENTO.map((a) => (
                <tr key={a.clave}>
                  <td>
                    <code>{a.clave}</code>
                  </td>
                  <td>{a.donde}</td>
                  <td>{a.para}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Son datos técnicos necesarios para darte el servicio que pides o para recordar una preferencia tuya, así que no requieren tu
          consentimiento (art. 22.2 de la LSSI) y por eso no verás un aviso de cookies. Puedes borrarlos cuando quieras desde la configuración de tu
          navegador; si lo haces, se cerrará tu sesión.
        </p>
      </section>

      <section id="derechos" className="legal__seccion">
        <h2>8. Tus derechos</h2>
        <p>Puedes ejercer en cualquier momento los derechos de:</p>
        <ul>
          <li><strong>Acceso:</strong> saber qué datos tuyos tenemos y obtener una copia.</li>
          <li><strong>Rectificación:</strong> corregirlos. El nick y el avatar puedes cambiarlos tú desde tu perfil.</li>
          <li><strong>Supresión:</strong> borrar tu cuenta y todos sus datos.</li>
          <li><strong>Oposición y limitación</strong> del tratamiento.</li>
          <li><strong>Portabilidad:</strong> recibir tus datos en un formato estructurado.</li>
        </ul>
        <p>
          Escríbenos a <a className="enlace" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> desde el correo de tu cuenta, indicando el derecho que
          quieres ejercer. Te responderemos en un plazo máximo de un mes. Si crees que no hemos atendido bien tu solicitud, puedes reclamar ante la{' '}
          <a className="enlace" href="https://www.aepd.es" target="_blank" rel="noopener noreferrer">
            Agencia Española de Protección de Datos
          </a>
          .
        </p>
      </section>

      <section id="menores" className="legal__seccion">
        <h2>9. Menores de edad</h2>
        <p>
          Para crear una cuenta necesitas tener al menos 14 años. Si eres menor de 14, necesitas que tu madre, tu padre o tu tutor legal lo autorice;
          si detectamos una cuenta de un menor de 14 sin esa autorización, la borraremos.
        </p>
      </section>

      <section id="seguridad" className="legal__seccion">
        <h2>10. Seguridad</h2>
        <p>
          La web funciona con conexión cifrada (HTTPS), las contraseñas se guardan con un hash y el acceso a los datos está limitado por roles.
          Ningún sistema es infalible: si detectamos una brecha que ponga en riesgo tus datos, te lo comunicaremos y avisaremos a la autoridad de
          control cuando la ley lo exija.
        </p>
      </section>

      <section id="cambios" className="legal__seccion">
        <h2>11. Cambios en esta política</h2>
        <p>
          Si cambiamos algo importante, lo indicaremos en esta página con una nueva fecha de actualización y, si afecta a los datos de tu cuenta, te
          avisaremos por correo o en la propia web. Consulta también el <Link to="/aviso-legal" className="enlace">aviso legal</Link>.
        </p>
      </section>
    </article>
  );
}
