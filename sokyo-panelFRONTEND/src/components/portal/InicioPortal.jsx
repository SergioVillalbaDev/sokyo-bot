// Inicio de "Mi cuenta": solo el perfil, en todos los anchos. En el PC (2.9.25) es el perfil a lo
// ancho, con el visor de widgets (components/perfil/PerfilAncho.jsx); en el móvil y con la pantalla
// dividida, el perfil estrecho (2.9.24), cuyos widgets abren cada pantalla. 2.9.28: ya no salen debajo
// la actividad, las tarjetas de tus servidores, la cartera ni los tickets (salían solo en lo estrecho,
// que tenía su propio diseño): todo eso está en el perfil y «Actividad» es un widget opcional.
import { useTranslation } from 'react-i18next';
import PerfilCompleto from '../perfil/PerfilCompleto';
import { WIDGETS } from '../perfil/perfilDatos';
import usePc from '../perfil/usePc';

// `visor`: lo que necesitan las pantallas del visor del PC (ver components/perfil/VisorWidget.jsx).
export default function InicioPortal({ resumen, usuario, error, onReintentar, irA, onDaily, nuevas, onCambiarServidor, portalFetch, avisar, visor }) {
  const { t } = useTranslation();
  const pc = usePc();
  const vistaDe = (id) => WIDGETS[id]?.vista || id;
  const listo = usuario && portalFetch;

  return (
    <div className={`gx-sube ${pc ? '' : 'mx-auto w-full max-w-[480px]'}`}>
      {!listo ? <div className={`gx-card animate-pulse ${pc ? 'h-[640px]' : 'h-[520px]'}`} aria-busy="true" /> : pc ? (
        <PerfilCompleto
          ancho portalFetch={portalFetch} resumen={resumen} avisar={avisar} avisos={{ tickets: nuevas }} onDaily={onDaily} onElegirServidor={onCambiarServidor}
          ctx={{ ...visor, portalFetch, usuario, avisar, resumen, onCambiarServidor }} onGrande={(id) => irA(vistaDe(id))}
        />
      ) : (
        <PerfilCompleto portalFetch={portalFetch} resumen={resumen} avisar={avisar} avisos={{ tickets: nuevas }} onDaily={onDaily} onElegirServidor={onCambiarServidor} onWidget={(id) => irA(vistaDe(id))} />
      )}
      {listo && !resumen && error && (
        <p className="mt-3 flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
          {error} <button onClick={onReintentar} className="gx-btn px-3 py-1.5">{t('portal.login.retry')}</button>
        </p>
      )}
    </div>
  );
}
