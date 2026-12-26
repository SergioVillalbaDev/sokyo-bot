// Comandos y prefijo — cambia el prefijo de los comandos de texto del bot y
// muestra la guía completa de comandos (slash y de texto), agrupada por
// categoría. Los textos del panel de tickets se movieron a Tickets > Ajustes.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Terminal, BookOpen, Languages } from 'lucide-react';
import { Card } from '../../ui/primitives';
import BotonGuardar from '../BotonGuardar';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { useAutoguardado } from '../../../hooks/useAutoguardado';
import { useCatalogo } from '../../../lib/catalogo';
import { esMenuClic, textoMenuClic } from '../../../lib/menuClic';

// CAL-0025: la guía de comandos sale del catálogo del bot (GET /api/catalogo, utils/catalogo.js) en el idioma del
// panel, agrupada por zonas. Antes era una lista fija con nombres que no existían en español y le faltaban comandos.
function GuiaComandos({ catalogo, t }) {
  const [clic, setClic] = useState(null); // el comando 🖱️ que se está explicando
  if (!catalogo) return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;
  const zonas = Object.entries(catalogo.zonas || {});
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {zonas.map(([id, z]) => {
        const modulos = (catalogo.modulos || []).filter((m) => m.zona === id && m.comandos.length);
        if (!modulos.length) return null;
        return (
          <div key={id} className="rounded-2xl border border-line bg-bg p-4">
            <p className="mb-3 text-sm font-bold text-fg">{z.emoji} {z.nombre}</p>
            <ul className="space-y-2">
              {modulos.map((m) => (
                <li key={m.id} className={m.activo === false ? 'opacity-60' : ''}>
                  <p className="text-xs font-semibold text-muted">
                    {m.emoji} {m.nombre}
                    {m.activo === false && <span className="ml-1.5 rounded-full bg-elevated px-1.5 py-0.5 text-[10px] font-semibold text-muted">{t('dashboard.commands_v.apagado')}</span>}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {m.comandos.map((c) => (esMenuClic(c) ? (
                      <button key={c} type="button" aria-expanded={clic === c} onClick={() => setClic(clic === c ? null : c)}
                        className={`rounded-lg border px-2 py-1 text-xs font-semibold text-brand hover:border-brand ${clic === c ? 'border-brand bg-brand/10' : 'border-line bg-card'}`}>{c}</button>
                    ) : (
                      <span key={c} className="rounded-lg border border-line bg-card px-2 py-1 font-mono text-xs text-brand">{c}</span>
                    )))}
                  </div>
                  {m.comandos.includes(clic) && (
                    <p role="status" className="mt-2 rounded-xl border border-brand/30 bg-brand/5 px-3 py-2 text-xs text-fg">
                      {t(textoMenuClic(clic).clave, { nombre: textoMenuClic(clic).nombre })}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}


export default function TextsView({ dash }) {
  const { t, i18n } = useTranslation();
  const { configServidor, prefijo, setPrefijo, idioma, setIdioma, guardarTextosConfig, guildId } = dash;
  const catalogo = useCatalogo(guildId, i18n.language);
  // 2.8.7: idioma y prefijo se guardan solos, como el resto del panel.
  const estadoGuardado = useAutoguardado([prefijo, idioma], guardarTextosConfig, {
    listo: !!configServidor, borrador: 'comandos-prefijo', restaurar: ([p, i]) => { setPrefijo(p); setIdioma(i); },
  });

  if (!configServidor) {
    return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;
  }

  const field = 'w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm text-fg outline-none transition-shadow focus:ring-2 focus:ring-brand/40';
  const label = 'text-xs font-bold uppercase tracking-wide text-muted';
  const pfx = prefijo || '!';

  return (
    <div className="flex flex-col gap-6">
      {/* Prefijo de comandos */}
      <Card data-help="texts-prefijo" className="flex flex-col gap-5 p-6 shadow-soft">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-fg"><Terminal size={18} className="text-brand" /> {t('dashboard.commands_v.prefixTitle')}</h2>
          <p className="mt-1 text-sm text-muted">{t('dashboard.commands_v.prefixDesc')}</p>
        </div>
        {/* 2.8.3: primero el idioma; el prefijo «!» (comandos de texto) va plegado como avanzado: los «/» no lo usan. */}
        <div className="max-w-xs">
          <label className={label}><Languages size={12} className="mr-1 inline-block text-brand" />{t('dashboard.texts_v.botLanguage')}</label>
          <select value={idioma} onChange={(e) => setIdioma(e.target.value)} aria-label={t('dashboard.texts_v.botLanguage')} className={`${field} mt-2`}>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
          <p className="mt-1 text-xs text-muted">{t('dashboard.texts_v.botLanguageHint')}</p>
        </div>
        <details className="group rounded-2xl border border-line bg-bg px-4 py-3" open={pfx !== '!' || undefined}>
          <summary className="sk-foco cursor-pointer list-none text-sm font-semibold text-fg [&::-webkit-details-marker]:hidden">
            <span className="mr-1 inline-block transition-transform group-open:rotate-90">›</span> {t('dashboard.commands_v.prefixAvanzado', { prefix: pfx })}
          </summary>
          <p className="mt-2 text-xs text-muted">{t('dashboard.commands_v.prefixAvanzadoDesc')}</p>
          <div className="mt-3 max-w-xs">
            <label className={label}>{t('dashboard.texts_v.prefix')}</label>
            <input type="text" value={prefijo} onChange={(e) => setPrefijo(e.target.value.replace(/\s/g, ''))} maxLength={5} placeholder="!" aria-label={t('dashboard.texts_v.prefix')} className={`${field} mt-2`} />
            <p className="mt-1 text-xs text-muted">{t('dashboard.texts_v.prefixHint', { prefix: pfx })}</p>
          </div>
        </details>
        {/* PRB-0120: el botón va debajo de lo que guarda (prefijo e idioma). */}
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <BotonGuardar onGuardar={guardarTextosConfig} autoguardado={estadoGuardado}>{t('dashboard.texts_v.save')}</BotonGuardar>
          <EstadoAutoguardado estado={estadoGuardado} />
        </div>
      </Card>

      {/* Guía de comandos */}
      <Card data-help="texts-guia" className="flex flex-col gap-4 p-6 shadow-soft">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-fg"><BookOpen size={18} className="text-brand" /> {t('dashboard.commands_v.guideTitle')}</h3>
          <p className="mt-1 text-sm text-muted">{t('dashboard.commands_v.guideDesc', { prefix: pfx })}</p>
        </div>
        <GuiaComandos catalogo={catalogo} t={t} />
        <p className="rounded-xl border border-line bg-bg px-3 py-2 text-xs text-muted">{t('dashboard.commands_v.legend', { prefix: pfx })}</p>
      </Card>
    </div>
  );
}
