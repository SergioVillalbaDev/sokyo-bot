// Menú lateral del panel: flotante, de cristal y ordenado en tres bloques
// ("Día a día", "Tu comunidad", "Administración"). Arriba, el servidor que se
// gestiona y un buscador de funciones; dentro de cada grupo, sus secciones con
// el estado del módulo (encendido/apagado) y un candado si es de pago.
import { Fragment, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Home, LayoutDashboard, LayoutGrid, LogOut, Crown, X, Search, Smartphone, Star, Eye, EyeOff } from 'lucide-react';
import { navSections, gruposVisibles, tabDeMenu, bloqueadoPorPlan, ubicacion, OBJETIVOS } from './navConfig';
import { useFavoritos, alternarFavorito } from '../../lib/favoritos';
import { Avatar } from '../ui/primitives';
import { cn } from '../../lib/cn';
import MenuPerfil from './MenuPerfil';
import { getStaffSession } from '../../lib/api';
import { enLaAppAndroid } from '../../lib/appMovil';

const sesion = getStaffSession();
const CLAVE_SENCILLO = 'sokyoMenuSencillo';
const esOwner = !!sesion?.owner;
const enApp = enLaAppAndroid();
const CLAVE_ABIERTOS = 'sokyoMenuAbiertos';
const leerAbiertos = () => { try { return JSON.parse(localStorage.getItem(CLAVE_ABIERTOS) || '{}') || {}; } catch { return {}; } };

export default function Sidebar({
  activeTab, setActiveTab, collapsed, setCollapsed, mobileOpen, setMobileOpen, onExitToLanding,
  servidorInfo, esPremium, onRequestUpgrade, servidores = [], guildId, onCambiarServidor,
  permisos, moduleStatus = {}, onLogout, onBuscar,
}) {
  const { t } = useTranslation();
  // Plegado solo cuenta en escritorio: en el móvil el menú es un cajón ancho.
  const [escritorio, setEscritorio] = useState(() => window.matchMedia?.('(min-width: 1024px)').matches ?? true);
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 1024px)');
    if (!mq) return undefined;
    const cambio = (e) => setEscritorio(e.matches);
    // Safari anterior a la 14 solo tiene addListener.
    if (mq.addEventListener) mq.addEventListener('change', cambio); else mq.addListener(cambio);
    return () => (mq.removeEventListener ? mq.removeEventListener('change', cambio) : mq.removeListener(cambio));
  }, []);
  const plegado = collapsed && escritorio;
  // Grupos abiertos o cerrados a mano (se recuerdan). Sin tocar: abierto el de la sección actual.
  const [abiertos, setAbiertos] = useState(leerAbiertos);

  // Modo sencillo (1.26.0): por defecto solo lo básico; se recuerda lo que elija cada uno.
  const [sencillo, setSencillo] = useState(() => { try { return localStorage.getItem(CLAVE_SENCILLO) !== '0'; } catch { return true; } });
  const cambiarModo = () => { const v = !sencillo; setSencillo(v); try { localStorage.setItem(CLAVE_SENCILLO, v ? '1' : '0'); } catch { /* no es crítico */ } };
  const tabMenu = tabDeMenu(activeTab);
  const favoritos = useFavoritos();
  const todos = gruposVisibles(permisos, esOwner);
  // Elegir por objetivo (1.34.0): se recuerda en el navegador. null = el menú de siempre.
  // 2.7.7: un desplegable (8 objetivos no caben como pastillas) y la tarjeta «¿Qué quieres hacer?» de Inicio lo cambia
  // con el evento `sokyo:objetivo`. Un objetivo guardado que ya no existe (p. ej. «divertir») se ignora.
  const [objetivo, setObjetivo] = useState(() => { try { const o = localStorage.getItem('sokyoObjetivo'); return OBJETIVOS[o] ? o : null; } catch { return null; } });
  const fijarObjetivo = (v) => { setObjetivo(v); try { if (v) localStorage.setItem('sokyoObjetivo', v); else localStorage.removeItem('sokyoObjetivo'); } catch { /* no es crítico */ } };
  useEffect(() => {
    const alElegir = (e) => fijarObjetivo(OBJETIVOS[e.detail] ? e.detail : null);
    window.addEventListener('sokyo:objetivo', alElegir);
    return () => window.removeEventListener('sokyo:objetivo', alElegir);
  }, []);
  const grupos = gruposVisibles(permisos, esOwner, { sencillo, objetivo, extra: new Set([tabMenu, ...favoritos]) });
  const ocultas = todos.reduce((n, g) => n + g.items.length, 0) - grupos.reduce((n, g) => n + g.items.length, 0);
  const porId = Object.fromEntries(grupos.map((g) => [g.id, g]));

  const seleccionado = servidores.find((s) => s.id === guildId);
  const nombreServidor = seleccionado?.nombre || servidorInfo?.nombre || t('dashboard.sidebar.myServer');
  const iconoServidor = seleccionado?.icono || servidorInfo?.icono;
  const variosServidores = servidores.length > 1;

  const contieneActiva = (g) => g.items.some((it) => it.tab === tabMenu);
  // Con un objetivo elegido el menú es corto: todos sus grupos abiertos (salvo que se cierren a mano).
  const estaAbierto = (g) => (objetivo && abiertos[g.id] !== false ? true : abiertos[g.id] === undefined ? contieneActiva(g) : abiertos[g.id]);
  const alternar = (g) => {
    if (plegado) { setCollapsed(false); guardar({ ...abiertos, [g.id]: true }); return; }
    guardar({ ...abiertos, [g.id]: !estaAbierto(g) });
  };
  const guardar = (nuevo) => {
    setAbiertos(nuevo);
    try { localStorage.setItem(CLAVE_ABIERTOS, JSON.stringify(nuevo)); } catch { /* no es crítico */ }
  };

  // Al elegir una sección en el móvil, el cajón se cierra solo.
  const irA = (tab) => { setActiveTab(tab); setMobileOpen(false); };

  // Favoritas: arriba del todo (solo las que puede ver en este servidor).
  const visibles = new Set(todos.flatMap((g) => g.items.map((it) => it.tab)));
  const misFavoritos = favoritos.filter((tab) => visibles.has(tab)).map((tab) => ({ tab, ...ubicacion(tab) })).filter((f) => f.item);

  return (
    <>
      {/* Fondo oscuro detrás del cajón (solo móvil) */}
      <div
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
        data-velo-menu
        className={cn('fixed inset-0 z-40 bg-black/55 backdrop-blur-sm transition-opacity duration-300 lg:hidden', mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}
      />

      <aside
        aria-label={t('dashboard.sidebar.aria')}
        className={cn(
          'sk-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-[284px] flex-col rounded-r-[26px] p-3',
          'transition-[translate,width] duration-300 ease-out motion-reduce:transition-none',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          // Escritorio: flotante, con margen y esquinas redondeadas.
          'lg:relative lg:z-20 lg:m-3 lg:mr-0 lg:h-[calc(100dvh-1.5rem)] lg:translate-x-0 lg:rounded-[26px]',
          plegado ? 'lg:w-[78px]' : 'lg:w-[284px]',
        )}
      >
        {/* Marca */}
        <div className={cn('flex h-12 items-center gap-2.5 px-2', plegado && 'lg:justify-center lg:px-0')}>
          <img src="/assets/logo-96.webp" alt="Sokyo" width="36" height="36" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-brand/40" />
          {!plegado && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[17px] font-extrabold tracking-tight text-fg">Sokyo</span>
              <span className="sk-texto-marca block truncate text-[10.5px] font-bold uppercase tracking-[.16em]">{t('dashboard.sidebar.brandSub')}</span>
            </span>
          )}
          <button onClick={() => setMobileOpen(false)} className="sk-foco ml-auto grid h-9 w-9 place-items-center rounded-xl text-muted transition-colors hover:bg-elevated hover:text-fg lg:hidden" aria-label={t('dashboard.sidebar.close')}>
            <X size={18} />
          </button>
        </div>

        {/* Plegar / desplegar (solo escritorio) */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="sk-foco absolute -right-3 top-7 z-30 hidden h-6 w-6 place-items-center rounded-full border border-line bg-card text-muted shadow-md transition-colors hover:text-fg lg:grid"
          aria-label={plegado ? t('dashboard.sidebar.expand') : t('dashboard.sidebar.collapse')}
          title={plegado ? t('dashboard.sidebar.expand') : t('dashboard.sidebar.collapse')}
        >
          {plegado ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>

        {/* Servidor que se gestiona */}
        <button
          data-tour="server"
          onClick={() => variosServidores && onCambiarServidor?.()}
          disabled={!variosServidores}
          title={variosServidores ? t('dashboard.header.changeServer') : nombreServidor}
          className={cn(
            'sk-foco mt-3 flex items-center gap-3 rounded-2xl border border-line bg-elevated/60 p-2.5 text-left transition-colors enabled:hover:border-brand/40',
            plegado && 'lg:justify-center lg:p-2',
          )}
        >
          <Avatar src={iconoServidor} name={nombreServidor} size={plegado ? 34 : 38} className="ring-2 ring-brand/30" />
          {!plegado && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-fg">{nombreServidor}</span>
              <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-muted">
                {esOwner
                  ? <span className="flex items-center gap-1 text-amber-400"><Crown size={11} /> {t('dashboard.plan.owner')}</span>
                  : esPremium ? <><Crown size={11} className="text-amber-400" /> {t('dashboard.plan.premium')}</> : esPremium === false ? t('dashboard.plan.free') : '\u00a0'}
              </span>
            </span>
          )}
          {!plegado && variosServidores && <ChevronsUpDown size={15} className="shrink-0 text-muted" />}
        </button>

        {/* Buscador de funciones */}
        <button
          data-tour="search"
          onClick={onBuscar}
          className={cn(
            'sk-foco mt-2.5 flex items-center gap-2.5 rounded-xl border border-line bg-bg/60 px-3 py-2 text-sm text-muted transition-colors hover:border-brand/40 hover:text-fg',
            plegado && 'lg:justify-center lg:px-0',
          )}
          title={t('dashboard.search.open')}
        >
          <Search size={16} className="shrink-0" />
          {!plegado && <span className="flex-1 truncate text-left">{t('dashboard.search.sidebar')}</span>}
          {!plegado && <span className="sk-tecla hidden lg:inline-flex">Ctrl K</span>}
        </button>

        {/* Navegación */}
        <nav className="-mr-1.5 mt-3 flex-1 overflow-y-auto pr-1.5" aria-label={t('dashboard.sidebar.navAria')}>
          {/* ¿Qué quieres hacer? (1.34.0; desplegable en 2.7.7): filtra el menú por objetivo. */}
          {!plegado && (
            <div className="mb-2 flex items-center gap-1.5 px-1">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">{t('dashboard.objetivos.aria')}</span>
                <select value={objetivo || ''} onChange={(e) => fijarObjetivo(e.target.value || null)}
                  className={cn('sk-foco w-full appearance-none truncate rounded-xl border bg-transparent py-1.5 pl-2.5 pr-7 text-[12.5px] font-bold transition-colors', objetivo ? 'border-brand/60 text-fg' : 'border-line text-muted hover:border-brand/50')}>
                  <option value="">🎯 {t('dashboard.objetivos.todo')}</option>
                  {Object.entries(OBJETIVOS).map(([id, o]) => <option key={id} value={id}>{o.emoji} {t(`dashboard.objetivos.${id}`)}</option>)}
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              </label>
              {objetivo && (
                <button type="button" onClick={() => fijarObjetivo(null)} aria-label={t('dashboard.objetivos.quitar')} title={t('dashboard.objetivos.quitar')}
                  className="sk-foco grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-line text-muted hover:text-fg"><X size={14} /></button>
              )}
            </div>
          )}
          <button
            onClick={() => irA('inicio')}
            aria-current={activeTab === 'inicio' ? 'page' : undefined}
            className={cn(
              'sk-foco flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-colors',
              activeTab === 'inicio' ? 'sk-nav-activo' : 'text-muted hover:bg-elevated hover:text-fg',
              plegado && 'lg:justify-center',
            )}
            title={plegado ? t('dashboard.inicio') : undefined}
          >
            <span className={cn('sk-icono-grupo h-8 w-8', activeTab === 'inicio' && '!bg-white/20 !text-on-brand !shadow-none')}><LayoutDashboard size={17} /></span>
            {!plegado && <span>{t('dashboard.inicio')}</span>}
          </button>
          <button
            onClick={() => irA('funciones')}
            aria-current={activeTab === 'funciones' ? 'page' : undefined}
            className={cn(
              'sk-foco mt-0.5 flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-colors',
              activeTab === 'funciones' ? 'sk-nav-activo' : 'text-muted hover:bg-elevated hover:text-fg',
              plegado && 'lg:justify-center',
            )}
            title={plegado ? t('dashboard.nav.items.funciones') : undefined}
          >
            <span className={cn('sk-icono-grupo h-8 w-8', activeTab === 'funciones' && '!bg-white/20 !text-on-brand !shadow-none')}><LayoutGrid size={17} /></span>
            {!plegado && <span>{t('dashboard.nav.items.funciones')}</span>}
          </button>

          {misFavoritos.length > 0 && (
            <div className="mt-4">
              {!plegado
                ? <p className="mb-1.5 flex items-center gap-1.5 px-2.5 text-[10.5px] font-bold uppercase tracking-[.14em] text-muted/80"><Star size={11} className="fill-current text-amber-400" /> {t('dashboard.nav.favoritos')}</p>
                : <div className="mx-auto mb-2 hidden h-px w-8 bg-line lg:block" />}
              <div className="space-y-0.5">
                {misFavoritos.map(({ tab, item, group }) => {
                  const act = tabMenu === tab;
                  const bloqueado = bloqueadoPorPlan(item, esPremium, esOwner);
                  return (
                    <button
                      key={tab} style={{ '--grupo': group.color }}
                      onClick={() => (bloqueado ? onRequestUpgrade?.(tab) : irA(tab))}
                      aria-current={act ? 'page' : undefined}
                      title={plegado ? t(`dashboard.nav.items.${tab}`) : undefined}
                      className={cn('sk-foco flex w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-[13.5px] font-semibold transition-colors', act ? 'sk-nav-activo' : 'text-muted hover:bg-elevated hover:text-fg', plegado && 'lg:justify-center')}
                    >
                      <span className={cn('sk-icono-grupo h-7 w-7', act && '!bg-white/20 !text-on-brand !shadow-none')}><item.icon size={14} /></span>
                      {!plegado && <span className="flex-1 truncate text-left">{t(`dashboard.nav.items.${tab}`)}</span>}
                      {!plegado && bloqueado && <Crown size={13} className="shrink-0 text-amber-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {navSections.map((sec) => {
            const gs = sec.groups.map((id) => porId[id]).filter(Boolean);
            if (!gs.length) return null;
            return (
              <div key={sec.id} className="mt-4">
                {!plegado
                  ? <p className="mb-1.5 px-2.5 text-[10.5px] font-bold uppercase tracking-[.14em] text-muted/80">{t(`dashboard.nav.sections.${sec.id}`)}</p>
                  : <div className="mx-auto mb-2 hidden h-px w-8 bg-line lg:block" />}
                <div className="space-y-0.5">
                  {gs.map((g) => {
                    const abierto = estaAbierto(g);
                    const activo = contieneActiva(g);
                    const nombre = t(`dashboard.nav.groups.${g.id}`);
                    return (
                      <div key={g.id} style={{ '--grupo': g.color }}>
                        <button
                          data-tour={`nav-${g.id}`}
                          onClick={() => alternar(g)}
                          aria-expanded={!plegado && abierto}
                          className={cn(
                            'sk-foco flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-colors',
                            activo ? 'text-fg' : 'text-muted hover:bg-elevated hover:text-fg',
                            plegado && 'lg:justify-center',
                          )}
                          title={plegado ? nombre : undefined}
                        >
                          <span className="sk-icono-grupo h-8 w-8"><g.icon size={16} /></span>
                          {!plegado && <span className="flex-1 truncate text-left">{nombre}</span>}
                          {!plegado && <ChevronDown size={15} className={cn('shrink-0 opacity-60 transition-transform', abierto && 'rotate-180')} />}
                        </button>

                        <AnimatePresence initial={false}>
                          {!plegado && abierto && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.18 }} className="overflow-hidden"
                            >
                              <div className="mb-1.5 ml-[26px] mt-0.5 flex flex-col gap-0.5 border-l border-line pl-2.5">
                                {g.items.map((item, ix) => {
                                  const act = tabMenu === item.tab;
                                  const bloqueado = bloqueadoPorPlan(item, esPremium, esOwner);
                                  const estado = Object.prototype.hasOwnProperty.call(moduleStatus, item.tab) ? moduleStatus[item.tab] : undefined;
                                  const favorito = favoritos.includes(item.tab);
                                  const cabecera = item.sub && item.sub !== g.items[ix - 1]?.sub;
                                  return (
                                    <Fragment key={item.tab}>
                                    {cabecera && <p className="mt-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-muted/70">{t(`dashboard.nav.subs.${item.sub}`)}</p>}
                                    <div className="group relative flex">
                                    <button
                                      onClick={() => (bloqueado ? onRequestUpgrade?.(item.tab) : irA(item.tab))}
                                      aria-current={act ? 'page' : undefined}
                                      title={bloqueado ? t('dashboard.plan.upgrade') : (estado === false ? t('dashboard.nav.moduleOff') : (estado === true ? t('dashboard.nav.moduleOn') : undefined))}
                                      className={cn(
                                        'sk-foco flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-[7px] pl-2.5 pr-8 text-[13.5px] transition-colors',
                                        act ? 'sk-nav-activo font-semibold' : 'text-muted hover:bg-elevated hover:text-fg',
                                      )}
                                    >
                                      <item.icon size={15} className="shrink-0" />
                                      <span className="flex-1 truncate text-left">{t(`dashboard.nav.items.${item.tab}`)}</span>
                                      {estado !== undefined && (
                                        <span
                                          aria-label={estado ? t('dashboard.nav.moduleOn') : t('dashboard.nav.moduleOff')}
                                          className={cn('h-2 w-2 shrink-0 rounded-full', estado
                                            ? (act ? 'bg-on-brand' : 'bg-success shadow-[0_0_8px_var(--success)]')
                                            : (act ? 'bg-on-brand/40' : 'bg-transparent ring-1 ring-muted/60'))}
                                        />
                                      )}
                                      {bloqueado && <Crown size={13} className="shrink-0 text-amber-400" />}
                                    </button>
                                    {/* Estrella: fijar arriba del menú (se ve al pasar por encima o si ya es favorita). */}
                                    <button
                                      onClick={() => alternarFavorito(item.tab)}
                                      aria-pressed={favorito}
                                      aria-label={favorito ? t('dashboard.nav.quitarFavorito') : t('dashboard.nav.anadirFavorito')}
                                      title={favorito ? t('dashboard.nav.quitarFavorito') : t('dashboard.nav.anadirFavorito')}
                                      className={cn('sk-foco absolute right-1 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md transition-opacity hover:bg-elevated',
                                        favorito ? 'text-amber-400 opacity-100' : 'text-muted opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-60',
                                        act && !favorito && 'text-on-brand')}
                                    >
                                      <Star size={13} className={favorito ? 'fill-current' : ''} />
                                    </button>
                                    </div>
                                    </Fragment>
                                  );
                                })}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Modo sencillo / todas las secciones */}
          {/* Con un objetivo elegido, este botón quita el filtro (cambiar el modo sencillo no haría nada). */}
          {!plegado && objetivo && (
            <button onClick={() => fijarObjetivo(null)} className="sk-foco mt-4 flex w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-left text-xs font-semibold text-muted transition-colors hover:border-brand/50 hover:text-fg">
              <Eye size={14} className="shrink-0" />
              <span className="flex-1">{t('dashboard.objetivos.quitar')} ({ocultas})</span>
            </button>
          )}
          {!plegado && !objetivo && (ocultas > 0 || !sencillo) && (
            <button onClick={cambiarModo} className="sk-foco mt-4 flex w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-left text-xs font-semibold text-muted transition-colors hover:border-brand/50 hover:text-fg">
              {sencillo ? <Eye size={14} className="shrink-0" /> : <EyeOff size={14} className="shrink-0" />}
              <span className="flex-1">{sencillo ? t('dashboard.nav.verTodas', { n: ocultas }) : t('dashboard.nav.verBasicas')}</span>
            </button>
          )}
        </nav>

        {/* Subir a Pro (servidores Free, si puede ver la facturación; mientras carga el plan, nada) */}
        {!esOwner && esPremium === false && (!permisos || permisos.cuenta !== false) && (
          <button
            onClick={() => irA('cuenta-plan')}
            className={cn('sk-foco sk-nav-activo mt-2 flex items-center gap-2.5 rounded-2xl px-3 py-2.5 transition-transform hover:scale-[1.02]', plegado ? 'lg:justify-center lg:px-0' : 'w-full')}
            title={plegado ? t('dashboard.plan.upgrade') : undefined}
          >
            <Crown size={plegado ? 18 : 16} className="shrink-0" />
            {!plegado && (
              <span className="min-w-0 text-left">
                <span className="block text-sm font-bold leading-tight">{t('dashboard.plan.upgrade')}</span>
                <span className="block text-[11px] font-medium opacity-90">{t('dashboard.plan.upgradeSub')}</span>
              </span>
            )}
          </button>
        )}

        {/* Pie: quién ha entrado, volver a la web y salir */}
        <div className={cn('mt-2 flex items-center gap-1 border-t border-line pt-2', plegado && 'lg:flex-col')}>
          {sesion?.username && (
            <MenuPerfil
              sesion={sesion} plegado={plegado} variosServidores={variosServidores}
              onCambiarServidor={onCambiarServidor} onExitToLanding={onExitToLanding} onLogout={onLogout}
            />
          )}
          {/* Acceso directo a la app móvil (dentro de la app ya no hace falta). */}
          {!enApp && (
            <button
              onClick={() => irA('config-app')}
              className={cn('sk-foco grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors hover:bg-elevated hover:text-fg', activeTab === 'config-app' ? 'text-brand' : 'text-muted', !sesion?.username && !plegado && 'ml-auto')}
              title={t('dashboard.sidebar.getApp')} aria-label={t('dashboard.sidebar.getApp')}
            >
              <Smartphone size={17} />
            </button>
          )}
          <button
            onClick={onExitToLanding}
            className={cn('sk-foco grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-elevated hover:text-fg', enApp && !sesion?.username && !plegado && 'ml-auto')}
            title={t('dashboard.back')} aria-label={t('dashboard.back')}
          >
            <Home size={17} />
          </button>
          {onLogout && (
            <button
              onClick={onLogout}
              className="sk-foco grid h-9 w-9 shrink-0 place-items-center rounded-xl text-danger transition-colors hover:bg-danger/10"
              title={t('dashboard.auth.logout')} aria-label={t('dashboard.auth.logout')}
            >
              <LogOut size={17} />
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
