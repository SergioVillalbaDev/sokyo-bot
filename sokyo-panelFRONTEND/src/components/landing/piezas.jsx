// Piezas que comparten las secciones de la landing «pastel»: el enlace al panel,
// las imágenes de Sokyo (avif + webp en public/pastel), los adornos en SVG
// (destellos, corazones, notas), la chibi con su bocadillo y el idioma.
import { useTranslation } from 'react-i18next';
import { IDIOMAS, cambiarIdioma } from '../../i18n';

// Va en la dirección de cada imagen de public/pastel: si se rehacen, súbela.
const VERSION = 1;

// Tamaños guardados de cada imagen (ancho × alto de la grande).
const IMAGENES = {
  sokyo: { anchos: [256, 512], ancho: 512, alto: 512 },
  cascos: { anchos: [320, 640], ancho: 640, alto: 640 },
  chibi: { anchos: [220, 438], ancho: 438, alto: 459 },
  discord: { anchos: [400, 729], ancho: 729, alto: 556 },
};

// Enlace a /panel («Iniciar sesión»). Con un clic normal abre el panel sin recargar
// la página; con Ctrl/⌘ o la rueda, el navegador lo abre en otra pestaña.
export function EnlacePanel({ onEnterDashboard, onClick, children, ...resto }) {
  const alPulsar = (e) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    onEnterDashboard(e);
  };
  return <a href="/panel" onClick={alPulsar} {...resto}>{children}</a>;
}

// <Imagen nombre="chibi" sizes="160px" />: el navegador elige avif o webp y el tamaño que le basta.
export function Imagen({ nombre, sizes, alt = '', cargar = 'lazy', prioridad, className = '' }) {
  const { anchos, ancho, alto } = IMAGENES[nombre];
  const lista = (ext) => anchos.map((w) => `/pastel/${nombre}-${w}.${ext}?v=${VERSION} ${w}w`).join(', ');
  return (
    <picture>
      <source type="image/avif" srcSet={lista('avif')} sizes={sizes} />
      <img
        src={`/pastel/${nombre}-${anchos[0]}.webp?v=${VERSION}`} srcSet={lista('webp')} sizes={sizes}
        alt={alt} width={ancho} height={alto} loading={cargar} decoding="async" fetchPriority={prioridad}
        className={className}
      />
    </picture>
  );
}

// Adornos: destello de cuatro puntas, corazón, nota musical y estrella.
const FORMAS = {
  destello: <path d="M12 0c.8 6.2 5 10.6 12 12-7 1.4-11.2 5.8-12 12-.8-6.2-5-10.6-12-12 7-1.4 11.2-5.8 12-12z" />,
  corazon: <path d="M12 21.6 10.4 20C4.8 15 1 11.6 1 7.4 1 4 3.6 1.4 7 1.4c1.9 0 3.8.9 5 2.3 1.2-1.4 3.1-2.3 5-2.3 3.4 0 6 2.6 6 6 0 4.2-3.8 7.6-9.4 12.6L12 21.6z" />,
  nota: <path d="M9 3v11.3A3.5 3.5 0 1 0 11 17.5V8h6V3H9z" />,
  estrella: <path d="m12 1.5 3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.6l-6.4 3.5L7 14l-5.3-5 7.2-.9L12 1.5z" />,
};

// <Adorno forma="destello" color="#fff" tam={18} className="lp-brilla" style={{ top: 10, left: 20, '--d': '.4s' }} />
export function Adorno({ forma = 'destello', color = '#ffffff', tam = 16, className = 'lp-brilla', style }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={tam} height={tam} fill={color} className={`lp-adorno ${className}`} style={style}>
      {FORMAS[forma]}
    </svg>
  );
}

// Bocadillo de diálogo. pico: 'abajo' | 'izq' | 'der' (hacia quien habla).
export function Bocadillo({ pico = 'abajo', className = '', children }) {
  return <p className={`lp-bocadillo lp-pico-${pico} ${className}`}>{children}</p>;
}

// La chibi de Sokyo guiñando el ojo, con corazones que suben.
export function Chibi({ ancho = 150, sizes, className = '', corazones = true }) {
  return (
    <span className={`lp-chibi ${className}`} style={{ width: ancho }}>
      <Imagen nombre="chibi" sizes={sizes || `${ancho}px`} />
      {corazones && (
        <>
          <Adorno forma="corazon" color="#f59ac8" tam={14} className="lp-sube" style={{ top: '18%', right: '4%', '--d': '0s' }} />
          <Adorno forma="corazon" color="#c4a8f5" tam={11} className="lp-sube" style={{ top: '30%', left: '2%', '--d': '1.4s', '--x': '-8px' }} />
          <Adorno forma="destello" color="#f9cf5c" tam={12} style={{ top: '6%', left: '12%', '--d': '.8s' }} />
        </>
      )}
    </span>
  );
}

// Botones de idioma (ES / EN), con el estilo de la landing.
export function Idiomas({ className = '' }) {
  const { i18n } = useTranslation();
  return (
    <div className={`flex gap-1 ${className}`} role="group" aria-label="Idioma / Language">
      {IDIOMAS.map((idioma) => {
        const activo = i18n.language === idioma.code;
        return (
          <button
            key={idioma.code} type="button" lang={idioma.code} aria-pressed={activo} onClick={() => cambiarIdioma(idioma.code)}
            className={`lp-btn lp-btn-chico min-h-[40px] ${activo ? 'lp-btn-claro' : 'opacity-75'}`}
          >
            {idioma.code.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
