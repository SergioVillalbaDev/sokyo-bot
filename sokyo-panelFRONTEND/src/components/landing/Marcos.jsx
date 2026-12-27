// Piezas que comparten las secciones de la landing: el enlace al panel de
// control y la pantalla y el móvil donde van las capturas reales.
import { ANCHO, ALTO, ANCHO_MOVIL, ALTO_MOVIL } from './capturas';

// Enlace a /panel. Con un clic normal abre el panel sin recargar la página; con
// Ctrl/⌘ o la rueda, el navegador lo abre en otra pestaña como cualquier enlace.
export function EnlacePanel({ onEnterDashboard, onClick, children, ...resto }) {
  const alPulsar = (e) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    onEnterDashboard(e);
  };
  return <a href="/panel" onClick={alPulsar} {...resto}>{children}</a>;
}

// Móvil con una captura dentro (imagen = { src, srcSet } de capturaMovil; el
// ancho, por className, y `sizes` dice cuánto ocupa para elegir la más ligera).
export function Movil({ imagen, sizes, alt = '', className = '', cargar = 'lazy' }) {
  return (
    <div className={`sl-movil ${className}`}>
      <img src={imagen.src} srcSet={imagen.srcSet} sizes={sizes} alt={alt} width={ANCHO_MOVIL} height={ALTO_MOVIL} loading={cargar} decoding="async" />
    </div>
  );
}

// Pantalla de escritorio (con su barbilla y su pie) con una captura del panel.
export function Monitor({ imagen, sizes, alt = '', className = '' }) {
  return (
    <div className={`sl-monitor ${className}`}>
      <div className="sl-monitor-pantalla">
        <img src={imagen.src} srcSet={imagen.srcSet} sizes={sizes} alt={alt} width={ANCHO} height={ALTO} loading="lazy" decoding="async" />
      </div>
      <div className="sl-monitor-barbilla" />
      <div className="sl-monitor-pie" />
      <div className="sl-monitor-base" />
    </div>
  );
}
