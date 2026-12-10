// ============================================================================
// Primitivas de UI reutilizables (estilo shadcn/Tremor) — Tailwind puro.
// Componentes pequeños y sin estado para mantener las vistas limpias.
// ============================================================================
import { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';

// Avatar circular. Sin imagen (o si la imagen falla) enseña las iniciales en local: nada de
// pedir la foto a una web externa con el nombre de la persona. Antes, si la web de las fotos de respaldo fallaba,
// `onError` volvía a poner la misma dirección y se quedaba pidiéndola sin fin.
function iniciales(name) {
  const partes = String(name || '?').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  return (partes.length > 1 ? partes[0][0] + partes[1][0] : [...partes[0]].slice(0, 2).join('')).toUpperCase();
}
export function Avatar({ src, name = '?', size = 32, className = '' }) {
  // Se recuerda QUÉ dirección falló: si cambia `src`, se vuelve a intentar (una sola vez).
  const [fallo, setFallo] = useState(null);
  if (src && fallo !== src) {
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        onError={() => setFallo(src)}
        style={{ width: size, height: size }}
        className={cn('rounded-full object-cover ring-1 ring-line shrink-0', className)}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={name}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)) }}
      className={cn('inline-grid shrink-0 select-none place-items-center rounded-full bg-elevated font-bold uppercase leading-none text-muted ring-1 ring-line', className)}
    >
      {iniciales(name)}
    </span>
  );
}

// Valoración CSAT en estrellas (1–5). Sin puntuación => texto "Sin valorar".
export function Stars({ value = 0, size = 16 }) {
  const { t } = useTranslation();
  if (!value) return <span className="text-xs text-muted italic">{t('dashboard.stars.unrated')}</span>;
  return (
    <div className="flex gap-0.5">
      {[...Array(5)].map((_, i) => (
        <Star
          key={i}
          size={size}
          className={i < value ? 'text-amber-400' : 'text-line'}
          fill={i < value ? 'currentColor' : 'none'}
        />
      ))}
    </div>
  );
}

// Etiqueta de estado/prioridad con color dinámico.
export function Badge({ children, color, className = '' }) {
  const style = color
    ? { backgroundColor: `${color}1a`, color, borderColor: `${color}55` }
    : undefined;
  return (
    <span
      style={style}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        !color && 'border-line bg-elevated text-muted',
        className
      )}
    >
      {children}
    </span>
  );
}

// Interruptor (switch) on/off. `etiqueta` = su nombre para lectores de pantalla. Si no se pasa
// y no está dentro de un <label>, se toma el texto que tiene al lado (antes casi todos los
// interruptores del panel salían sin nombre).
function textoCercano(boton) {
  let nodo = boton.parentElement;
  for (let i = 0; i < 3 && nodo; i += 1, nodo = nodo.parentElement) {
    const texto = (nodo.textContent || '').replace(/\s+/g, ' ').trim();
    if (texto) return texto.length > 90 ? `${texto.slice(0, 89)}…` : texto;
  }
  return '';
}
export function Toggle({ checked, onChange, disabled = false, etiqueta }) {
  const ref = useRef(null);
  useEffect(() => {
    const b = ref.current;
    if (!b || etiqueta || b.getAttribute('aria-labelledby')) return;
    if (b.closest('label')) { b.removeAttribute('aria-label'); return; }
    const texto = textoCercano(b);
    if (texto) b.setAttribute('aria-label', texto); else b.removeAttribute('aria-label');
  });
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={etiqueta || undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
        checked ? 'bg-gradient-brand' : 'bg-elevated',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      )}
    >
      <span
        className={cn(
          'inline-block h-5 w-5 transform rounded-full shadow transition-transform',
          checked ? 'bg-on-brand' : 'bg-white',
          checked ? 'translate-x-[22px]' : 'translate-x-0.5'
        )}
      />
    </button>
  );
}

// Tarjeta base con borde y superficie del tema.
export function Card({ children, className = '', ...props }) {
  return (
    <div
      className={cn('rounded-2xl border border-line bg-card', className)}
      {...props}
    >
      {children}
    </div>
  );
}
