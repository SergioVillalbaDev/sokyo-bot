// Visor de los widgets del perfil (2.9.25): el cuadro lila claro que enseña lo que se pulsa en los
// botones-widget, sin salir de la página. Reutiliza las pantallas de «Mi cuenta» en modo compacto
// (components/portal/compacto.js). Lo usan el perfil a lo ancho de /cuenta (PC) y la ventanita del
// panel de control. `ctx` lleva lo que cada pantalla necesita (sesión, usuario, oro, avisos…).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Maximize2 } from 'lucide-react';
import TarjetaPortal from '../portal/TarjetaPortal';
import TiendaPortal from '../portal/TiendaPortal';
import TicketsPortal from '../portal/TicketsPortal';
import MusicaPortal from '../portal/MusicaPortal';
import AjustesPortal from '../portal/AjustesPortal';
import ColeccionPortal from '../portal/ColeccionPortal';
import ActividadPortal from '../portal/ActividadPortal';
import { CompactoContext } from '../portal/compacto';
import { WIDGETS } from './perfilDatos';
import '../../portal.css';
import './perfil.css';

// Tickets dentro del visor: la lista y, al pulsar uno, su chat, sin cambiar de pantalla.
function TicketsVisor({ ctx }) {
  const [ticket, setTicket] = useState(null);
  return (
    <TicketsPortal
      portalFetch={ctx.portalFetch} usuario={ctx.usuario} avisar={ctx.avisar} nuevas={ctx.nuevas || []} onLeido={ctx.onLeido}
      ticketId={ticket} irA={(_vista, canal) => setTicket(canal || null)}
    />
  );
}

function Contenido({ id, ctx }) {
  switch (id) {
    case 'tarjeta': return <TarjetaPortal portalFetch={ctx.portalFetch} usuario={ctx.usuario} avisar={ctx.avisar} />;
    case 'tienda':
      return <TiendaPortal portalFetch={ctx.portalFetch} avisar={ctx.avisar} onOro={ctx.onOro} guildId={ctx.servidorOro || ''} servidores={ctx.resumen?.servidoresOro || []} onCambiarServidor={ctx.onCambiarServidor} />;
    case 'tickets': return <TicketsVisor ctx={ctx} />;
    case 'musica': return <MusicaPortal portalFetch={ctx.portalFetch} />;
    case 'ajustes': return <AjustesPortal portalFetch={ctx.portalFetch} avisar={ctx.avisar} sorteos={ctx.resumen?.sorteos || []} />;
    case 'cartas': case 'mascotas': return <ColeccionPortal key={id} portalFetch={ctx.portalFetch} tipo={id} />;
    case 'actividad': return <ActividadPortal resumen={ctx.resumen} />;
    default: return null;
  }
}

// `widget`: el que se enseña. `onGrande(widget)`: «Abrir en grande» (la pantalla entera).
// Los demás atributos (role, id, aria-*) van al cuadro.
export default function VisorWidget({ widget, ctx, onGrande, className = '', ...resto }) {
  const { t } = useTranslation();
  const w = WIDGETS[widget];
  if (!w) return null;
  const Icono = w.icono;
  return (
    <section className={`pf-visor ${className}`} {...resto}>
      <div className="flex shrink-0 items-center gap-2.5 px-4 pb-2 pt-3.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#9b87e0] text-white"><Icono size={18} /></span>
        <h3 className="pf-titulo min-w-0 flex-1 truncate text-[19px] font-semibold text-[#3d355e]">{t(w.clave)}</h3>
        {onGrande && (
          <button type="button" onClick={() => onGrande(widget)} className="pf-boton pf-boton-suave pf-foco !min-h-[40px] !px-3.5 text-[13px]" title={t('perfil.visor.grandeTitulo')}>
            <Maximize2 size={14} /> {t('perfil.visor.grande')}
          </button>
        )}
      </div>
      <div className="pf-visor-cuerpo pf-visor-entra" key={widget}>
        <CompactoContext.Provider value={true}>
          <Contenido id={widget} ctx={ctx} />
        </CompactoContext.Provider>
      </div>
    </section>
  );
}
