// El perfil dentro del panel de control, en PC: el perfil minimizado (la maqueta estrecha de la 2.9.24).
// 2.9.28: más pequeña (336 px, como el panel de usuario de Discord) para que no tape el contenido.
// 2.9.25: lo abre «Mi perfil» del menú de usuario (abajo de la barra lateral) y sale abajo a la
// izquierda, pegado a ese menú, como el panel de usuario de Discord (ya no hay botón flotante). Los
// widgets se abren en un visor dentro de la ventanita; la foto lleva a la página entera /cuenta.
// En el móvil no sale: allí «Mi perfil» lleva a /cuenta. Usa la sesión que da /api/staff/mi-cuenta.
// 2.9.33: siempre entera, sin bajar: en pantallas bajas se aprietan los espacios (perfil.css) y, si aun
// así no cabe, se reduce entera con zoom (no con transform: dentro hay cosas que miden su sitio).
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, ExternalLink, Loader2, ArrowLeft } from 'lucide-react';
import { apiFetch, getStaffSession } from '../../lib/api';
import { EVENTO_VENTANA_PERFIL } from '../../lib/miCuenta';
import { leerVistos, respuestasNuevas } from '../portal/portalUtils';
import usePerfil from './usePerfil';
import usePc from './usePc';
import useNochePerfil from './nochePerfil';
import { WIDGETS, cabeEnVisor } from './perfilDatos';
import './perfil.css';

const PerfilCompleto = lazy(() => import('./PerfilCompleto'));
const VisorWidget = lazy(() => import('./VisorWidget'));
const API_URL = import.meta.env.VITE_API_URL || '';
// Lo más que se reduce la ventanita para que quepa (más pequeño ya no se leería bien).
const ZOOM_MINIMO = 0.86;

// Dónde va la ventanita: encima del menú de usuario, alineada con él (o abajo a la izquierda si no hay).
function medir(ancla) {
  const r = ancla?.isConnected ? ancla.getBoundingClientRect() : null;
  const alto = window.innerHeight;
  if (!r) return { left: 12, bottom: 12, alto: alto - 24 };
  const bottom = Math.max(12, alto - r.top + 8);
  return { left: Math.max(12, Math.round(r.left)), bottom: Math.round(bottom), alto: Math.max(280, Math.round(alto - bottom - 12)) };
}

export default function VentanaPerfil() {
  const { t, i18n } = useTranslation();
  const pc = usePc();
  const sesion = getStaffSession();
  const [token, setToken] = useState('');
  const [sinSesion, setSinSesion] = useState(false); // no se pudo pedir la sesión de «Mi cuenta»
  const [intento, setIntento] = useState(0);
  const [pos, setPos] = useState(null); // null: cerrada; si no, dónde va
  const [widget, setWidget] = useState(null); // widget abierto en el visor de la ventanita
  const [usuario, setUsuario] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [servidorOro, setServidorOro] = useState(() => { try { return localStorage.getItem('sokyoPortalServidor') || ''; } catch { return ''; } });
  const [aviso, setAviso] = useState(null);
  const ancla = useRef(null);
  const ventana = useRef(null);
  const cuerpo = useRef(null);
  const abierta = !!pos;
  const [noche] = useNochePerfil();

  // «Mi perfil» del menú de usuario la abre. Si aquí no se puede (móvil, sin sesión), no la atiende
  // y el menú lleva a /cuenta.
  const puede = pc && !!sesion?.id;
  useEffect(() => {
    if (!puede) return undefined;
    const alAbrir = (e) => {
      if (e.detail) e.detail.atendido = true;
      ancla.current = e.detail?.ancla || null;
      setWidget(null);
      setPos(medir(ancla.current));
    };
    window.addEventListener(EVENTO_VENTANA_PERFIL, alAbrir);
    return () => window.removeEventListener(EVENTO_VENTANA_PERFIL, alAbrir);
  }, [puede]);
  useEffect(() => {
    if (!abierta) return undefined;
    const recolocar = () => setPos(medir(ancla.current));
    window.addEventListener('resize', recolocar);
    return () => window.removeEventListener('resize', recolocar);
  }, [abierta]);

  // La sesión de «Mi cuenta» con tu usuario (se guarda también para que /cuenta entre sin pedir login).
  useEffect(() => {
    if (!pc || !sesion?.id || token) return undefined;
    let vivo = true;
    apiFetch('/api/staff/mi-cuenta', { method: 'POST' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
      if (!vivo) return;
      if (!d?.token) { setSinSesion(true); return; }
      try { localStorage.setItem('portalToken', d.token); } catch { /* sin almacenamiento */ }
      setSinSesion(false);
      setToken(d.token);
    });
    return () => { vivo = false; };
  }, [pc, sesion?.id, token, intento]);

  const portalFetch = useCallback((ruta, opciones = {}) => fetch(`${API_URL}${ruta}`, {
    cache: 'no-store', ...opciones,
    headers: { ...(opciones.headers || {}), Authorization: `Bearer ${token}`, 'X-Sokyo-Lang': i18n.language === 'en' ? 'en' : 'es' },
  }), [token, i18n.language]);
  const api = usePerfil(token ? portalFetch : null);

  // Quién eres en «Mi cuenta» (la tarjeta y los tickets del visor lo necesitan; el visor espera a tenerlo).
  // Si falla, se reintenta a los pocos segundos mientras la ventanita siga abierta.
  const [vueltaYo, setVueltaYo] = useState(0);
  useEffect(() => {
    if (!token || !abierta || usuario) return undefined;
    let vivo = true;
    let reintento = 0;
    portalFetch('/api/portal/yo').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
      if (!vivo) return;
      if (d) setUsuario(d); else reintento = setTimeout(() => setVueltaYo((n) => n + 1), 4000);
    });
    return () => { vivo = false; clearTimeout(reintento); };
  }, [token, abierta, usuario, portalFetch, vueltaYo]);
  // Respuestas nuevas en tus tickets (la bolita del widget y las marcas de la lista), como en /cuenta.
  const [vistos, setVistos] = useState(leerVistos);
  const nuevas = respuestasNuevas(resumen, vistos);
  const releerVistos = useCallback(() => setVistos(leerVistos()), []);

  const cargarResumen = useCallback(() => {
    const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })();
    return portalFetch(`/api/portal/resumen?tz=${encodeURIComponent(tz)}${servidorOro ? `&guildId=${encodeURIComponent(servidorOro)}` : ''}`)
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setResumen(d); }).catch(() => {});
  }, [portalFetch, servidorOro]);
  useEffect(() => { if (abierta && token) cargarResumen(); }, [abierta, token, cargarResumen]);

  const avisar = useCallback((texto, tipo = 'ok') => {
    setAviso({ texto, tipo, id: Date.now() });
  }, []);
  useEffect(() => { if (!aviso) return undefined; const id = setTimeout(() => setAviso(null), 4000); return () => clearTimeout(id); }, [aviso]);

  const reclamar = useCallback(async () => {
    const r = await portalFetch('/api/portal/daily', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId: resumen?.servidorOro || undefined }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) avisar(t('portal.home.dailyClaimed', { total: d.total, count: d.racha }));
    else avisar(r?.status === 409 ? t('portal.home.dailyWait') : t('portal.login.errConexion'), 'error');
    cargarResumen();
  }, [portalFetch, resumen, avisar, t, cargarResumen]);

  const elegirServidor = useCallback((id) => {
    setServidorOro(id);
    try { localStorage.setItem('sokyoPortalServidor', id); } catch { /* sin almacenamiento */ }
  }, []);
  const alCambiarOro = useCallback((balance) => setResumen((r) => (r ? { ...r, oro: balance } : r)), []);

  const ctx = { portalFetch, usuario, avisar, resumen, servidorOro, onCambiarServidor: elegirServidor, onOro: alCambiarOro, nuevas, onLeido: releerVistos };
  // Un widget se abre en el visor de la ventanita; lo que no cabe (Ajustes), en «Mi cuenta» en otra pestaña.
  const abrirGrande = (id) => window.open(`/cuenta#${WIDGETS[id]?.vista || id}`, '_blank', 'noopener');
  const abrirWidget = (id) => (cabeEnVisor(id, ctx) ? setWidget(id) : abrirGrande(id));
  const irACuenta = () => { window.location.href = '/cuenta'; };

  // Esc cierra (o vuelve del visor al perfil); un clic fuera también (salvo en el editor o el tutorial).
  const cerrar = useCallback(() => {
    setPos(null);
    setWidget(null);
    requestAnimationFrame(() => ancla.current?.focus?.());
  }, []);
  useEffect(() => {
    if (!abierta) return undefined;
    ventana.current?.focus();
    const tecla = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[data-pf-capa]')) return; // el editor o el tutorial se cierran solos
      if (widget) setWidget(null); else cerrar();
    };
    const fuera = (e) => { if (ventana.current && !ventana.current.contains(e.target) && !e.target.closest?.('[data-pf-capa]')) cerrar(); };
    document.addEventListener('keydown', tecla);
    document.addEventListener('pointerdown', fuera);
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', fuera); };
  }, [abierta, widget, cerrar]);

  // Si lo de dentro no cabe en el alto que hay (ni apretado), se reduce entero con zoom hasta que quepa.
  // Se mide de nuevo cuando cambia lo de dentro (llegan los datos, se abre el visor) o el alto.
  const alto = pos?.alto || 0;
  useLayoutEffect(() => {
    const caja = cuerpo.current; // sin zoom: su alto es el de lo de dentro ya reducido
    const el = caja?.firstElementChild; // lleva el zoom
    if (!el || !alto) return undefined;
    const ajustar = () => {
      const actual = parseFloat(el.style.zoom) || 1;
      // offsetHeight y no getBoundingClientRect: la animación de entrada encoge la ventanita con transform.
      const natural = caja.offsetHeight / actual;
      const zoom = natural > alto ? Math.max(ZOOM_MINIMO, Math.floor((alto / natural) * 1000) / 1000) : 1;
      if (Math.abs(zoom - actual) <= 0.004) return;
      el.style.zoom = zoom === 1 ? '' : String(zoom);
      // La ventanita se estrecha a la par (si no, quedaría un hueco a la derecha).
      if (ventana.current) ventana.current.style.width = zoom === 1 ? '' : `${Math.round(ventana.current.offsetWidth / actual * zoom)}px`;
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(caja);
    return () => obs.disconnect();
  }, [alto, abierta]);

  if (!puede || !abierta) return null;
  const cargando = <div className="pf-hoja grid h-[320px] place-items-center"><Loader2 className="animate-spin text-[#9b87e0]" aria-label={t('perfil.cargando')} /></div>;

  return (
    <div
      ref={ventana} tabIndex={-1} role="dialog" aria-label={t('perfil.ventana.titulo')} data-sin-gesto
      className={`pf pf-ventana outline-none ${widget ? 'pf-ventana-visor' : ''}`}
      style={{ left: pos.left, bottom: pos.bottom, maxHeight: pos.alto }}
    >
      <div ref={cuerpo}><div>
        <div className="mb-1.5 flex items-center gap-1.5">
          {widget && (
            <button type="button" onClick={() => setWidget(null)} className="pf-boton-oscuro pf-foco !inline-flex !h-8 items-center gap-1.5 text-xs font-semibold">
              <ArrowLeft size={14} /> {t('perfil.ventana.volver')}
            </button>
          )}
          <a href="/cuenta" target="_blank" rel="noopener" className="pf-boton-oscuro pf-foco ml-auto !inline-flex !h-8 items-center gap-1.5 text-xs font-semibold" title={t('perfil.ventana.paginaEntera')}>
            <ExternalLink size={14} /> {t('perfil.ventana.miCuenta')}
          </a>
          <button type="button" onClick={cerrar} className="pf-boton-oscuro pf-foco !h-8" aria-label={t('perfil.cerrar')}><X size={15} /></button>
        </div>
        {!token ? (
          <div className="pf-hoja grid h-[320px] place-items-center p-6 text-center">
            {sinSesion ? (
              <div className="flex flex-col items-center gap-3 text-[#3d355e]">
                <p className="text-sm">{t('perfil.errorCargar')}</p>
                <button type="button" onClick={() => { setSinSesion(false); setIntento((n) => n + 1); }} className="pf-boton pf-foco">{t('portal.login.retry')}</button>
              </div>
            ) : <Loader2 className="animate-spin text-[#9b87e0]" aria-label={t('perfil.cargando')} />}
          </div>
        ) : (
          <Suspense fallback={cargando}>
            {widget ? (
              <div className={`pf pf-hoja p-2.5 ${noche ? 'pf-noche' : ''}`}>
                {usuario
                  ? <VisorWidget widget={widget} ctx={ctx} onGrande={abrirGrande} style={{ height: Math.min(640, pos.alto - 70) }} />
                  : <div className="pf-visor grid place-items-center" style={{ height: Math.min(640, pos.alto - 70) }}><Loader2 className="animate-spin text-[#9b87e0]" aria-label={t('perfil.cargando')} /></div>}
              </div>
            ) : (
              <PerfilCompleto api={api} portalFetch={portalFetch} resumen={resumen} compacto avisos={{ tickets: nuevas.length }} onWidget={abrirWidget} onDaily={reclamar} onElegirServidor={elegirServidor} avisar={avisar} onFoto={irACuenta} />
            )}
          </Suspense>
        )}
      </div></div>
      {aviso && (
        <p role="status" className={`pf-sube absolute inset-x-2 bottom-2 z-10 rounded-2xl px-3 py-2 text-sm font-semibold shadow-lg ${aviso.tipo === 'error' ? 'bg-rose-100 text-rose-700' : 'bg-[#e6dfff] text-[#3d355e]'}`}>{aviso.texto}</p>
      )}
    </div>
  );
}
