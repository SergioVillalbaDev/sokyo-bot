// «Crear mensaje»: la puerta única para todo lo que el bot publica por ti. Primero se elige el TIPO
// (anuncio, mensaje con diseño, mensaje fijo o respuesta automática), con un ejemplo de cada uno tal
// como sale en Discord, y se pasa a su sección, que ya tiene plantillas, vista previa y «Publicar».
// `PasosMensaje` es la tira de arriba de esas cuatro secciones: deja cambiar de tipo sin volver atrás
// y recuerda los pasos (tipo → plantilla → vista previa → publicar).
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import VistaDiscord from '../VistaDiscord';

const TIPOS_MENSAJE = [
  { id: 'anuncio', tab: 'prod-anuncios', emoji: '📣' },
  { id: 'diseno', tab: 'prod-embeds', emoji: '🎨' },
  { id: 'fijo', tab: 'prod-fijos', emoji: '📌' },
  { id: 'auto', tab: 'prod-autorespuestas', emoji: '💬' },
];

// Ejemplo de cada tipo, tal como lo vería un miembro en Discord.
function Ejemplo({ id }) {
  const { t } = useTranslation();
  const k = `dashboard.crearMsg.tipos.${id}`;
  if (id === 'diseno') return <VistaDiscord embed={{ titulo: t(`${k}.ejTitulo`), descripcion: t(`${k}.ejTexto`), color: '#a855f7' }} botones={[{ texto: t(`${k}.ejBoton`), estilo: 'azul' }]} />;
  if (id === 'fijo') return <VistaDiscord embed={{ titulo: `📌 ${t(`${k}.ejTitulo`)}`, descripcion: t(`${k}.ejTexto`), color: '#a855f7' }} />;
  return <VistaDiscord texto={t(`${k}.ejTexto`)} />;
}

export default function CrearMensajeView({ dash }) {
  const { t } = useTranslation();
  const ir = dash.setActiveTab;
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.crearMsg.intro')}</p>
      <ol className="flex flex-wrap gap-2 text-xs font-semibold text-muted" aria-label={t('dashboard.crearMsg.pasosAria')}>
        {[1, 2, 3, 4].map((n) => (
          <li key={n} className={`rounded-full border px-3 py-1 ${n === 1 ? 'border-brand bg-brand/10 text-fg' : 'border-line'}`}>{n}. {t(`dashboard.crearMsg.paso${n}`)}</li>
        ))}
      </ol>
      <div className="grid gap-4 lg:grid-cols-2">
        {TIPOS_MENSAJE.map((tp) => (
          <button key={tp.id} type="button" onClick={() => ir(tp.tab)}
            className="group flex flex-col gap-3 rounded-3xl border border-line bg-card p-5 text-left shadow-soft transition-colors hover:border-brand focus-visible:border-brand">
            <span className="flex items-start gap-3">
              <span className="text-3xl leading-none" aria-hidden="true">{tp.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-fg">{t(`dashboard.crearMsg.tipos.${tp.id}.nombre`)}</span>
                <span className="mt-0.5 block text-sm text-muted">{t(`dashboard.crearMsg.tipos.${tp.id}.cuando`)}</span>
              </span>
            </span>
            <Ejemplo id={tp.id} />
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-gradient-brand px-4 py-2 text-sm font-bold text-on-brand">
              {t('dashboard.crearMsg.empezar')} <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        ))}
      </div>
      <p className="rounded-2xl border border-line bg-bg px-4 py-3 text-xs text-muted">💡 {t('dashboard.crearMsg.consejo')}</p>
    </div>
  );
}

// Tira de arriba en las cuatro secciones: el tipo elegido resaltado y los otros a un toque.
export function PasosMensaje({ actual, dash }) {
  const { t } = useTranslation();
  const ir = dash.setActiveTab;
  return (
    <nav aria-label={t('dashboard.crearMsg.tipoAria')} className="rounded-2xl border border-line bg-card p-2 shadow-soft">
      <p className="px-2 pb-1.5 pt-0.5 text-[11px] font-bold uppercase tracking-wide text-muted">{t('dashboard.crearMsg.tira')}</p>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {TIPOS_MENSAJE.map((tp) => {
          const on = tp.tab === actual;
          return (
            <button key={tp.id} type="button" onClick={() => !on && ir(tp.tab)} aria-current={on ? 'page' : undefined}
              className={`flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-semibold transition-colors ${on ? 'bg-brand/15 text-fg ring-1 ring-brand' : 'text-muted hover:bg-bg hover:text-fg'}`}>
              <span aria-hidden="true">{tp.emoji}</span>
              <span className="min-w-0 truncate">{t(`dashboard.crearMsg.tipos.${tp.id}.corto`)}</span>
            </button>
          );
        })}
      </div>
      <p className="px-2 pt-1.5 text-xs text-muted">{t(`dashboard.crearMsg.tipos.${TIPOS_MENSAJE.find((x) => x.tab === actual)?.id || 'anuncio'}.cuando`)}</p>
    </nav>
  );
}
