// El perfil dentro del panel de control, en PC (2.9.24): minimizado abajo a la derecha (tu foto, como
// el panel de usuario de Discord) y, al pulsarlo, en una ventanita flotante. En el móvil no sale: allí
// «Mi cuenta» es su propia página (/cuenta). Usa la sesión de «Mi cuenta» que da /api/staff/mi-cuenta.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, ExternalLink, Loader2 } from 'lucide-react';
import { apiFetch, getStaffSession } from '../../lib/api';
import usePerfil from './usePerfil';
import { WIDGETS, estiloFoto, fondoAvatar } from './perfilDatos';
import './perfil.css';

const PerfilCompleto = lazy(() => import('./PerfilCompleto'));
const ES_PC = '(min-width: 1024px)';
const API_URL = import.meta.env.VITE_API_URL || '';

function usePc() {
  const [pc, setPc] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(ES_PC).matches);
  useEffect(() => {
    const m = window.matchMedia?.(ES_PC);
    if (!m) return undefined;
    const cambio = () => setPc(m.matches);
    m.addEventListener('change', cambio);
    return () => m.removeEventListener('change', cambio);
  }, []);
  return pc;
}

// ¿Hay una barra pegajosa de «Guardar» abajo? Entonces el botón del perfil sube para no taparla.
function useBarraAbajo(activo) {
  const [hay, setHay] = useState(false);
  useEffect(() => {
    if (!activo) return undefined;
    let marco = 0;
    const mirar = () => {
      cancelAnimationFrame(marco);
      marco = requestAnimationFrame(() => {
        const alto = window.innerHeight;
        const ancho = window.innerWidth;
        setHay([...document.querySelectorAll('.sk-flotante.sticky, [data-pegado-movil].sticky')].some((el) => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.bottom > alto - 96 && r.top < alto && r.right > ancho - 110;
        }));
      });
    };
    mirar();
    const id = setInterval(mirar, 1500);
    document.addEventListener('scroll', mirar, true);
    window.addEventListener('resize', mirar);
    return () => { clearInterval(id); cancelAnimationFrame(marco); document.removeEventListener('scroll', mirar, true); window.removeEventListener('resize', mirar); };
  }, [activo]);
  return hay;
}

export default function VentanaPerfil() {
  const { t, i18n } = useTranslation();
  const pc = usePc();
  const sesion = getStaffSession();
  const [token, setToken] = useState('');
  const [sinSesion, setSinSesion] = useState(false); // no se pudo pedir la sesión de «Mi cuenta»
  const [intento, setIntento] = useState(0);
  const [abierta, setAbierta] = useState(false);
  const [resumen, setResumen] = useState(null);
  const [servidorOro, setServidorOro] = useState(() => { try { return localStorage.getItem('sokyoPortalServidor') || ''; } catch { return ''; } });
  const [aviso, setAviso] = useState(null);
  const boton = useRef(null);
  const ventana = useRef(null);
  const subir = useBarraAbajo(pc && !abierta);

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

  // Los widgets llevan a su pantalla de «Mi cuenta» en otra pestaña (el panel sigue abierto).
  const abrirWidget = (id) => window.open(`/cuenta#${WIDGETS[id]?.vista || id}`, '_blank', 'noopener');

  // Esc cierra; un clic fuera también (salvo en el editor o el tutorial, que van dentro).
  const cerrar = useCallback(() => { setAbierta(false); requestAnimationFrame(() => boton.current?.focus()); }, []);
  useEffect(() => {
    if (!abierta) return undefined;
    ventana.current?.focus();
    const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
    const fuera = (e) => { if (ventana.current && !ventana.current.contains(e.target) && !boton.current?.contains(e.target) && !e.target.closest?.('[data-pf-capa]')) cerrar(); };
    document.addEventListener('keydown', tecla);
    document.addEventListener('pointerdown', fuera);
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', fuera); };
  }, [abierta, cerrar]);

  if (!pc || !sesion?.id) return null;
  const perfil = api.datos?.perfil;
  const discord = api.datos?.discord;
  const foto = perfil?.avatar?.url ? perfil.avatar : { url: discord?.avatar || sesion.avatar || '/assets/logo-96.webp', x: 50, y: 50, zoom: 1 };
  const nombre = perfil?.nombre?.texto || discord?.nombre || sesion.username;
  const estado = perfil?.estado;

  return (
    <>
      {!abierta && (
        <button
          ref={boton} type="button" onClick={() => setAbierta(true)} data-sin-gesto
          className="pf pf-pastilla pf-foco group !max-w-none !p-1"
          style={{ translate: subir ? '0 -64px' : '0 0' }}
          aria-label={t('perfil.ventana.abrir', { nombre })} aria-haspopup="dialog" title={nombre}
        >
          <span className="pf-avatar block h-11 w-11 !animate-none" style={{ ...fondoAvatar(perfil?.fondoAvatar), boxShadow: '0 0 0 2px #fff' }}>
            <img src={foto.url} alt="" className="pf-img" style={estiloFoto(foto)} />
          </span>
          {(estado?.emoji || estado?.imagen) && (
            <span className="absolute -left-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-white shadow">
              {estado.imagen ? <img src={estado.imagen} alt="" className="h-4 w-4 object-contain" /> : <span className="text-[13px] leading-none">{estado.emoji}</span>}
            </span>
          )}
        </button>
      )}

      {abierta && (
        <div ref={ventana} tabIndex={-1} role="dialog" aria-label={t('perfil.ventana.titulo')} className="pf pf-ventana outline-none" data-sin-gesto>
          <div className="mb-1.5 flex items-center justify-end gap-1.5">
            <a href="/cuenta" target="_blank" rel="noopener" className="pf-boton-oscuro pf-foco !inline-flex !h-9 items-center gap-1.5 text-xs font-semibold" title={t('perfil.ventana.paginaEntera')}>
              <ExternalLink size={14} /> {t('perfil.ventana.miCuenta')}
            </a>
            <button type="button" onClick={cerrar} className="pf-boton-oscuro pf-foco !h-9" aria-label={t('perfil.cerrar')}><X size={16} /></button>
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
            <Suspense fallback={<div className="pf-hoja grid h-[480px] place-items-center"><Loader2 className="animate-spin text-[#9b87e0]" /></div>}>
              <PerfilCompleto api={api} portalFetch={portalFetch} resumen={resumen} compacto onWidget={abrirWidget} onDaily={reclamar} onElegirServidor={elegirServidor} avisar={avisar} />
            </Suspense>
          )}
          {aviso && (
            <p role="status" className={`pf-sube mt-2 rounded-2xl px-3 py-2 text-sm font-semibold ${aviso.tipo === 'error' ? 'bg-rose-100 text-rose-700' : 'bg-[#e6dfff] text-[#3d355e]'}`}>{aviso.texto}</p>
          )}
        </div>
      )}
    </>
  );
}
