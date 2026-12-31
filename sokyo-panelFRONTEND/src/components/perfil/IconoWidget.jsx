// Iconos animados de los botones-widget (2.9.25), como en los vídeos de la maqueta: la tarjeta gira
// y enseña su revés, las cartas se abren en abanico, el play late con su halo, la bolsa se mece, el
// perro mueve la cabeza… Se mueven siempre (también en el modo ligero: son solo transform y opacity)
// y quietos con «reducir movimiento». Los estilos, en perfil.css (.pfi-*).
import { CreditCard, IdCard, Play, ShoppingBag, Ticket, Settings, Dog, Activity } from 'lucide-react';

// Una carta de la baraja con su pica (para «Mis cartas»).
function Carta({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="5" y="2.5" width="14" height="19" rx="2.5" fill="#9b87e0" />
      <path d="M12 8.2c-1.6 1.5-3 2.6-3 3.9a1.6 1.6 0 0 0 3 .8 1.6 1.6 0 0 0 3-.8c0-1.3-1.4-2.4-3-3.9Z" fill="currentColor" stroke="none" />
      <path d="M12 12.8v2.6" />
    </svg>
  );
}

export default function IconoWidget({ id, size = 20, retraso = 0 }) {
  const estilo = { width: size, height: size, '--pfi-retraso': `${retraso}s` };
  switch (id) {
    case 'tarjeta':
      return (
        <span className="pfi pfi-tarjeta" style={estilo} aria-hidden="true">
          <span className="pfi-giro">
            <CreditCard className="pfi-cara" />
            <IdCard className="pfi-cara pfi-reves" />
          </span>
        </span>
      );
    case 'cartas':
      return (
        <span className="pfi pfi-cartas" style={estilo} aria-hidden="true">
          <Carta className="pfi-carta-atras" />
          <Carta className="pfi-carta-delante" />
        </span>
      );
    case 'musica':
      return (
        <span className="pfi pfi-play" style={estilo} aria-hidden="true">
          <span className="pfi-halo" />
          <Play className="pfi-triangulo" fill="currentColor" />
        </span>
      );
    case 'tienda': return <span className="pfi pfi-tienda" style={estilo} aria-hidden="true"><ShoppingBag /></span>;
    case 'mascotas': return <span className="pfi pfi-perro" style={estilo} aria-hidden="true"><Dog /></span>;
    case 'tickets': return <span className="pfi pfi-ticket" style={estilo} aria-hidden="true"><Ticket /></span>;
    case 'ajustes': return <span className="pfi pfi-ajustes" style={estilo} aria-hidden="true"><Settings /></span>;
    case 'actividad': return <span className="pfi pfi-actividad" style={estilo} aria-hidden="true"><Activity /></span>;
    default: return null;
  }
}
