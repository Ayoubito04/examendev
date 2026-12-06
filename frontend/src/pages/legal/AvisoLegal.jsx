import { Link } from 'react-router-dom';
import Dato from './Dato.jsx';
import { LEGAL, SITE } from '../../config.js';

export default function AvisoLegal() {
  return (
    <article className="legal contenedor">
      <header className="legal__intro">
        <span className="pildora">Legal</span>
        <h1 className="titulo-display titulo-display--md">Aviso legal</h1>
        <p className="lead">Quién está detrás de {SITE.nombre} y las condiciones para usar la web.</p>
        <p className="texto-suave legal__fecha">Última actualización: {LEGAL.actualizado}</p>
      </header>

      <section className="legal__seccion">
        <h2>1. Titular de la web</h2>
        <p>
          En cumplimiento del artículo 10 de la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico (LSSI), estos
          son los datos del titular del sitio web <strong>{LEGAL.dominio}</strong>:
        </p>
        <ul>
          <li>Titular: <Dato valor={LEGAL.titular} /></li>
          <li>NIF: <Dato valor={LEGAL.nif} /></li>
          <li>Domicilio: <Dato valor={LEGAL.domicilio} /></li>
          <li>
            Correo electrónico: <a className="enlace" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
          </li>
        </ul>
      </section>

      <section className="legal__seccion">
        <h2>2. Objeto</h2>
        <p>
          {SITE.nombre} es una plataforma gratuita para practicar preguntas tipo test de los módulos de los ciclos formativos de DAM, DAW, ASIR y
          SMR y de algunas certificaciones de Microsoft. Es un proyecto independiente: no está vinculado al Ministerio de Educación, a ninguna
          consejería ni centro educativo, ni a Microsoft. Las preguntas sirven para practicar y no sustituyen al temario oficial ni garantizan un
          resultado en ningún examen.
        </p>
      </section>

      <section className="legal__seccion">
        <h2>3. Condiciones de uso</h2>
        <p>Al usar la web te comprometes a:</p>
        <ul>
          <li>Usarla de forma lícita y sin perjudicar a otros usuarios ni al funcionamiento del servicio.</li>
          <li>
            Respetar las <Link to="/normas" className="enlace">normas de la comunidad</Link>, en especial al elegir tu nick.
          </li>
          <li>No intentar acceder a cuentas ajenas ni a zonas restringidas, ni manipular las puntuaciones del ranking.</li>
          <li>No copiar de forma masiva ni automatizada el banco de preguntas.</li>
        </ul>
        <p>
          Si no se cumplen estas condiciones, podemos retirar contenidos, cambiar el nick, quitar a un usuario del ranking o suspender su cuenta.
        </p>
      </section>

      <section className="legal__seccion">
        <h2>4. Propiedad intelectual</h2>
        <p>
          El diseño, el código y los textos de {SITE.nombre}, incluidas las preguntas y explicaciones elaboradas por el equipo, están protegidos por
          la normativa de propiedad intelectual. Puedes usarlos para estudiar, pero no reproducirlos, distribuirlos ni publicarlos en otro sitio sin
          permiso.
        </p>
        <p>
          Los nombres de ciclos, módulos y certificaciones, así como las marcas de terceros (por ejemplo, Microsoft, Azure, Java o Linux), pertenecen
          a sus respectivos titulares y se citan solo para identificar los contenidos.
        </p>
        <p>
          Si crees que algún contenido de la web vulnera tus derechos, escríbenos a{' '}
          <a className="enlace" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> indicando cuál es y lo revisaremos y, si procede, lo retiraremos
          cuanto antes.
        </p>
      </section>

      <section className="legal__seccion">
        <h2>5. Responsabilidad</h2>
        <p>
          Revisamos las preguntas con cuidado, pero pueden contener errores o quedar desactualizadas. Si encuentras alguno,{' '}
          <Link to="/contacto" className="enlace">avísanos</Link>. {SITE.nombre} no se hace responsable de los resultados que obtengas en exámenes
          oficiales ni de las interrupciones del servicio por mantenimiento o causas ajenas.
        </p>
        <p>
          Los enlaces a sitios externos se incluyen solo como referencia; no controlamos su contenido ni respondemos de él.
        </p>
      </section>

      <section className="legal__seccion">
        <h2>6. Protección de datos</h2>
        <p>
          Cómo tratamos tus datos personales y qué guardamos en tu navegador se explica en la{' '}
          <Link to="/privacidad" className="enlace">política de privacidad</Link>.
        </p>
      </section>

      <section className="legal__seccion">
        <h2>7. Legislación aplicable</h2>
        <p>
          Este aviso legal se rige por la legislación española. Para cualquier conflicto, las partes se someten a los juzgados y tribunales que
          correspondan según la ley; si actúas como consumidor, los de tu domicilio.
        </p>
      </section>
    </article>
  );
}
