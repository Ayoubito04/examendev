// Muestra un dato legal de config.js. Si sigue entre corchetes (sin rellenar), lo resalta para que no se publique así.
export default function Dato({ valor }) {
  const pendiente = typeof valor === 'string' && valor.startsWith('[');
  if (!pendiente) return valor;
  return (
    <mark className="legal__pendiente" title="Dato pendiente: rellénalo en src/config.js">
      {valor}
    </mark>
  );
}
