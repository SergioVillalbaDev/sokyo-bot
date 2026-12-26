// Vista de Acceso y permisos — define qué roles pueden entrar al panel web y
// qué roles pueden moderar (panel de moderación + comandos).
import { useState, useEffect, useMemo } from 'react';
import QuienAccede from './QuienAccede';
import AccesosPersona from './AccesosPersona';
import Plegable from '../Plegable';
import { useTranslation } from 'react-i18next';
import { navGroups } from '../navConfig';
import { MonitorSmartphone, ShieldAlert, Save, Check, Info, LayoutList } from 'lucide-react';
import { useAutoguardado, seGuardaSolo, avisarGuardado, BARRA_PEGADA } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const colorVisible = (c) => (!c || c === '#000000' ? '#99AAB5' : c);
// Todas las secciones gobernables del panel (mismo orden que el nav). Incluye
// 'cuenta' (facturación) para poder ocultársela a los moderadores.
// Mismas claves que el backend (api/server.js → AREAS), en el orden del menú.
const AREAS = ['tickets', 'moderacion', 'entrada', 'roles', 'comunidad', 'crecimiento', 'musica', 'mensajes', 'datos', 'logs', 'config', 'cuenta'];
// Secciones del menú que abre cada área (para que se vea qué se está dando).
const seccionesDeArea = (area) => navGroups.flatMap((g) => g.items.filter((it) => it.area === area));
const areasVacias = () => Object.fromEntries(AREAS.map((a) => [a, []]));

// Selector de varios roles como chips que se activan/desactivan al pulsar.
function SelectorRoles({ roles, seleccion, onToggle }) {
  const { t } = useTranslation();
  if (roles.length === 0) return <p className="text-sm italic text-muted">{t('dashboard.acceso_v.noRoles')}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {roles.map((rol) => {
        const activo = seleccion.includes(rol.id);
        return (
          <button
            key={rol.id}
            onClick={() => onToggle(rol.id)}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${activo ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorVisible(rol.color) }} />
            {rol.nombre}
            {activo && <Check size={14} className="text-brand" />}
          </button>
        );
      })}
    </div>
  );
}

export default function AccesoView({ dash }) {
  const { t } = useTranslation();
  const { roles, configServidor, guardarAcceso, guildId } = dash;
  const [recargaQuien, setRecargaQuien] = useState(0);

  const [panel, setPanel] = useState([]);
  const [moderacion, setModeracion] = useState([]);
  const [areas, setAreas] = useState(areasVacias);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (configServidor) {
      setPanel(configServidor.rolesPanelAcceso || []);
      setModeracion(configServidor.rolesModeracion || []);
      const a = configServidor.accesoAreas || {};
      setAreas(Object.fromEntries(AREAS.map((k) => [k, a[k] || []])));
    }
  }, [configServidor]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const toggle = (lista, setLista) => (id) => {
    setGuardado(false);
    setLista(lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  };

  // Alterna un rol dentro de un área concreta de la matriz.
  const toggleArea = (area) => (id) => {
    setGuardado(false);
    setAreas((prev) => {
      const actual = prev[area] || [];
      return { ...prev, [area]: actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id] };
    });
  };

  const guardar = async () => {
    setGuardando(true);
    const ok = await guardarAcceso({ rolesPanelAcceso: panel, rolesModeracion: moderacion, accesoAreas: areas });
    setGuardando(false);
    setGuardado(ok);
    if (ok) { avisarGuardado(); setRecargaQuien((n) => n + 1); } // «Quién tiene acceso» se vuelve a pedir
    return ok; // el autoguardado (Ctrl + S) mira esto: un fallo sigue pendiente
  };
  // Se guarda con su botón (son permisos): borrador y «Cambios sin guardar» mientras tanto.
  const estadoGuardado = useAutoguardado([panel, moderacion, areas], guardar, {
    listo: !!configServidor, borrador: 'acceso', manual: true,
    restaurar: ([p, m, a]) => { setPanel(p || []); setModeracion(m || []); setAreas(a || areasVacias); },
  });

  // Lo que se está eligiendo ahora (aún sin guardar): «Quién tiene acceso» lo enseña al momento.
  const cfgVivo = useMemo(() => ({
    rolStaffId: configServidor?.rolStaffId, rolesPanelAcceso: panel, accesoAreas: areas, rolesModeracion: moderacion,
  }), [configServidor?.rolStaffId, panel, areas, moderacion]);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.acceso_v.intro')}</p>

      <QuienAccede guildId={guildId} roles={roles} cfgVivo={cfgVivo} recarga={recargaQuien}
        onVerComo={(p) => { dash.setVerComo({ nombre: p.nombre, avatar: p.avatar, areas: p.calc.areas }); dash.setActiveTab('inicio'); }} />
      <AccesosPersona guildId={guildId} onCambio={() => setRecargaQuien((n) => n + 1)} />

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{t('dashboard.acceso_v.adminNote')}</p>
      </div>

      {/* Acceso al panel */}
      <div data-help="acceso-panel" className={card}>
        <h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><MonitorSmartphone size={18} className="text-brand" /> {t('dashboard.acceso_v.panelTitle')}</h3>
        <p className="mb-4 text-xs text-muted">{t('dashboard.acceso_v.panelDesc')}</p>
        <SelectorRoles roles={roles} seleccion={panel} onToggle={toggle(panel, setPanel)} />
      </div>

      {/* Roles de moderación */}
      <div data-help="acceso-moderacion" className={card}>
        <h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><ShieldAlert size={18} className="text-brand" /> {t('dashboard.acceso_v.modTitle')}</h3>
        <p className="mb-4 text-xs text-muted">{t('dashboard.acceso_v.modDesc')}</p>
        <SelectorRoles roles={roles} seleccion={moderacion} onToggle={toggle(moderacion, setModeracion)} />
      </div>

      <Plegable id="acceso-areas" emoji="🗂️" titulo={t('dashboard.acceso_v.areasTitle')} sub={t('dashboard.plegable.areasSub')}>
      {/* ¿Quién ve cada sección? */}
      <div data-help="acceso-areas" className={card}>
        <h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><LayoutList size={18} className="text-brand" /> {t('dashboard.acceso_v.areasTitle')}</h3>
        <p className="mb-4 text-xs text-muted">{t('dashboard.acceso_v.areasDesc')}</p>
        <div className="space-y-4">
          {AREAS.map((area) => (
            <div key={area} className="rounded-2xl border border-line bg-bg p-3.5">
              <p className="text-sm font-semibold text-fg">{t(`dashboard.acceso_v.areaNames.${area}`)}</p>
              <p className="mb-2 mt-0.5 text-xs text-muted">{t('dashboard.acceso_v.opens')} {seccionesDeArea(area).map((it) => t(`dashboard.nav.items.${it.tab}`)).join(' · ')}</p>
              <SelectorRoles roles={roles} seleccion={areas[area] || []} onToggle={toggleArea(area)} />
            </div>
          ))}
        </div>
      </div>

      </Plegable>

      {/* 2.9.5: con cambios sin guardar, «Guardar» se queda pegado abajo (se ve sin bajar hasta el final). */}
      <div data-help="acceso-guardar" data-pegado-movil className={`flex items-center gap-3 ${estadoGuardado === 'sin-guardar' ? BARRA_PEGADA : ''}`}>
        {!seGuardaSolo(estadoGuardado) && (
          <button
            onClick={guardar}
            disabled={guardando || !configServidor}
            className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save size={16} /> {guardando ? t('dashboard.acceso_v.saving') : t('dashboard.acceso_v.save')}
          </button>
        )}
        {guardado && <span className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.acceso_v.saved')}</span>}
        {!guardado && <EstadoAutoguardado estado={estadoGuardado} />}
      </div>
    </div>
  );
}
