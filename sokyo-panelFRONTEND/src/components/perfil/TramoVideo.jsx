// Elegir el tramo de un vídeo de perfil (2.9.31): dónde empieza y dónde termina (15 s como mucho), con
// una barra que pinta el trozo elegido y lo que pesará. La vista previa en bucle del tramo la pinta
// AjusteFoto en su caja (el mismo encuadre que tendrá el perfil).
import { useTranslation } from 'react-i18next';
import { Scissors } from 'lucide-react';

const MB = 1024 * 1024;
const MIN_TRAMO = 0.5;

// 75,3 s → «1:15,3» (con la coma o el punto del idioma).
function tiempo(s, idioma) {
  const n = Math.max(0, Number(s) || 0);
  const min = Math.floor(n / 60);
  const seg = n - min * 60;
  const texto = new Intl.NumberFormat(idioma, { minimumFractionDigits: 1, maximumFractionDigits: 1, minimumIntegerDigits: 2 }).format(Math.floor(seg * 10) / 10);
  return `${min}:${texto}`;
}
const mb = (bytes, idioma) => new Intl.NumberFormat(idioma, { maximumFractionDigits: 1 }).format(bytes / MB);

// Mueve un extremo y ajusta el otro para que el tramo quepa (entre MIN_TRAMO y `max` segundos).
function moverTramo(tramo, cual, valor, duracion, max) {
  let { inicio, fin } = tramo;
  if (cual === 'inicio') {
    inicio = Math.min(Math.max(0, valor), Math.max(0, duracion - MIN_TRAMO));
    if (fin - inicio > max) fin = inicio + max;
    if (fin - inicio < MIN_TRAMO) fin = Math.min(duracion, inicio + MIN_TRAMO);
  } else {
    fin = Math.max(Math.min(duracion, valor), Math.min(duracion, MIN_TRAMO));
    if (fin - inicio > max) inicio = fin - max;
    if (fin - inicio < MIN_TRAMO) inicio = Math.max(0, fin - MIN_TRAMO);
  }
  const r = (n) => Math.round(n * 10) / 10;
  return { inicio: r(inicio), fin: r(fin) };
}

// Lo que pesará el tramo (aprox.: en proporción a lo que dura) y si se puede subir.
// `tamano`: bytes del archivo entero (null si ya está subido). `limites` del servidor.
function pesoTramo({ tramo, duracion, tamano, limites = {} }) {
  if (!tamano || !duracion) return { estimado: null, error: null };
  const maxGuardado = limites.video || 8 * MB;
  const maxOrigen = limites.videoOrigen || maxGuardado;
  const parte = Math.min(1, (tramo.fin - tramo.inicio) / duracion);
  if (!limites.recorte) {
    // Sin recorte en el servidor se guarda el archivo entero: tiene que caber tal cual.
    return { estimado: tamano, error: tamano > maxGuardado ? 'sinRecorte' : null };
  }
  if (tamano > maxOrigen) return { estimado: tamano * parte, error: 'origen' };
  const estimado = tamano * parte;
  return { estimado, error: estimado > maxGuardado ? 'tramo' : null };
}

export default function TramoVideo({ tramo, duracion, max = 15, tamano = null, limites, onCambio, onAceptar, onCancelar, ocupado = false, textoAceptar }) {
  const { t, i18n } = useTranslation();
  const idioma = i18n.language === 'en' ? 'en' : 'es';
  const { estimado, error } = pesoTramo({ tramo, duracion, tamano, limites });
  const izq = (tramo.inicio / duracion) * 100;
  const ancho = ((tramo.fin - tramo.inicio) / duracion) * 100;
  const largo = tramo.fin - tramo.inicio;
  const deslizador = (cual) => (
    <label className="flex items-center gap-3 text-xs font-semibold text-[#3d355e]">
      <span className="w-20 shrink-0">{t(`perfil.tramo.${cual}`)}</span>
      <input
        type="range" min={0} max={duracion} step={0.1} value={tramo[cual]} data-tramo={cual}
        onChange={(e) => onCambio(moverTramo(tramo, cual, Number(e.target.value), duracion, max))}
        aria-valuetext={tiempo(tramo[cual], idioma)} className="h-11 min-w-0 flex-1 accent-[#9b87e0]"
      />
      <span className="w-14 shrink-0 text-right tabular-nums">{tiempo(tramo[cual], idioma)}</span>
    </label>
  );
  return (
    <div className="flex flex-col gap-1.5 rounded-[18px] bg-[#efeafd] p-3" data-tramo-video>
      <p className="flex items-center gap-1.5 text-xs font-bold text-[#3d355e]"><Scissors size={14} aria-hidden="true" /> {t('perfil.tramo.titulo', { max })}</p>
      <div className="relative h-3 overflow-hidden rounded-full bg-white ring-1 ring-[#d8cff7]" aria-hidden="true">
        <span className="absolute inset-y-0 rounded-full bg-[#9b87e0]" style={{ left: `${izq}%`, width: `${Math.max(1, ancho)}%` }} />
      </div>
      {deslizador('inicio')}
      {deslizador('fin')}
      <p className="text-[11px] font-semibold text-[#6b6390]" aria-live="polite">
        {t('perfil.tramo.resumen', { desde: tiempo(tramo.inicio, idioma), hasta: tiempo(tramo.fin, idioma), segundos: new Intl.NumberFormat(idioma, { maximumFractionDigits: 1 }).format(largo) })}
        {estimado !== null && !error && <> · {t('perfil.tramo.pesara', { mb: mb(estimado, idioma) })}</>}
      </p>
      {error && (
        <p className="rounded-xl bg-[#fde8ef] px-3 py-2 text-xs font-semibold text-[#b4235a]" role="alert">
          {error === 'tramo' ? t('perfil.tramo.errorTramo', { mb: mb(estimado, idioma) }) : error === 'origen' ? t('perfil.tramo.errorOrigen', { mb: mb(limites.videoOrigen, idioma) }) : t('perfil.tramo.errorSinRecorte')}
        </p>
      )}
      <div className="mt-1 flex flex-wrap gap-2">
        <button type="button" onClick={onAceptar} disabled={ocupado || !!error} className="pf-boton pf-foco flex-1 disabled:opacity-50" data-tramo-aceptar>{textoAceptar || t('perfil.tramo.subir')}</button>
        {onCancelar && <button type="button" onClick={onCancelar} disabled={ocupado} className="pf-boton pf-boton-suave pf-foco">{t('perfil.tramo.cancelar')}</button>}
      </div>
    </div>
  );
}
