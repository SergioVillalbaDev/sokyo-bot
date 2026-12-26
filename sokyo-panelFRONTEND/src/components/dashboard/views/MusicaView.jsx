// Vista de Música (panel admin): reproductor en vivo · config · playlists propias · Spotify OAuth.
import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Music, Save, Check, Play, Pause, SkipForward, Square, Volume2, Shuffle,
  Plus, Trash2, Search, X, ChevronRight, ChevronDown, Crown,
} from 'lucide-react';
import { Card, Toggle } from '../../ui/primitives';
import { apiFetch, getStaffSession } from '../../../lib/api';
import { useAutoguardado, seGuardaSolo } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { OpcionCrear } from '../CrearAlVuelo';
import { useDesdeServidor } from '../../../hooks/useDesdeServidor';
import VistaDiscord from '../VistaDiscord';
import CuentaYoutube from '../CuentaYoutube';
import Plegable from '../Plegable';
import EnVistazo from '../EnVistazo';
import { preguntar } from '../../../lib/preguntar';
import CajaBusqueda from '../../ui/CajaBusqueda';
import { coincide } from '../../../lib/busqueda';

const VERDE = '#1db954';
const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';

const fmt = (ms) => {
  if (!ms || ms <= 0) return '0:00';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
};

function Ajuste({ titulo, desc, children }) {
  return (
    // CAL-0133: en el móvil, si no cabe al lado, el control baja debajo del texto (antes se aplastaba).
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 border-b border-line/60 last:border-0">
      <div className="min-w-[12rem] flex-1">
        <div className="font-semibold text-fg">{titulo}</div>
        {desc && <div className="text-sm text-muted">{desc}</div>}
      </div>
      <div className="shrink-0 max-w-full [&>select]:max-w-full">{children}</div>
    </div>
  );
}

function BotonCtrl({ children, onClick, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-bg text-fg transition-colors hover:bg-elevated disabled:opacity-40">
      {children}
    </button>
  );
}

function MsgBanner({ msg }) {
  if (!msg) return null;
  const ok = msg.tipo === 'ok';
  return (
    <div className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${ok ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
      {msg.texto}
    </div>
  );
}

export default function MusicaView({ dash }) {
  const { t } = useTranslation();
  const { configServidor, roles, canales, guildId, guardarMusica, esPremium } = dash;

  // ── Config form ──
  const [f, setF] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);

  // ── Reproductor en vivo ──
  const [estado, setEstado] = useState(null);
  const gid = guildId || configServidor?.guildId;

  // ── Tab activa ──
  const [tab, setTab] = useState('config');

  // El tab de Spotify (conexión OAuth) solo es para los dueños del bot (OWNER_IDS),
  // porque la app de Spotify está en modo desarrollo y solo admite 5 cuentas.
  const esOwner = !!getStaffSession()?.owner;

  // ── Playlists propias ──
  const [playlists, setPlaylists] = useState(null);       // null = sin cargar todavía
  const [buscaPlaylist, setBuscaPlaylist] = useState(''); // 2.8.3
  const [playlistActiva, setPlaylistActiva] = useState(null); // { _id, nombre, canciones }
  const [nuevaNombre, setNuevaNombre] = useState('');
  const [busquedaCancion, setBusquedaCancion] = useState('');
  const [resultadosBusqueda, setResultadosBusqueda] = useState([]);
  const [buscandoCancion, setBuscandoCancion] = useState(false);
  const [plMsg, setPlMsg] = useState(null);
  const debounceRef = useRef(null);

  // ── Spotify ──
  const [spotifyStatus, setSpotifyStatus] = useState(null); // null = sin comprobar
  const [spotifyPlaylists, setSpotifyPlaylists] = useState(null);
  const [cargandoSpotify, setCargandoSpotify] = useState(false);
  const [importando, setImportando] = useState(new Set());
  const [spMsg, setSpMsg] = useState(null);
  // Canciones que te gustan (Liked Songs)
  const [liked, setLiked] = useState(null);            // { total, canciones }
  const [cargandoLiked, setCargandoLiked] = useState(false);
  const [importandoLiked, setImportandoLiked] = useState(false);

  // Auto-clear de mensajes
  useEffect(() => {
    if (!plMsg) return;
    const id = setTimeout(() => setPlMsg(null), 3500);
    return () => clearTimeout(id);
  }, [plMsg]);

  useEffect(() => {
    if (!spMsg) return;
    const id = setTimeout(() => setSpMsg(null), 3500);
    return () => clearTimeout(id);
  }, [spMsg]);

  // Limpiar debounce al desmontar
  useEffect(() => () => clearTimeout(debounceRef.current), []);

  // Inicializar formulario de configuración
  useDesdeServidor(configServidor, () => {
    const m = configServidor?.musica || {};
    setF({
      activo: m.activo ?? true,
      canalMusicaId: m.canalMusicaId || '',
      djRolId: m.djRolId || '',
      soloMismoCanal: m.soloMismoCanal ?? true,
      volumenDefecto: m.volumenDefecto ?? 60,
      volumenMax: m.volumenMax ?? 150,
      maxCola: m.maxCola ?? 100,
      permitirPlaylists: m.permitirPlaylists ?? true,
      anunciarAhora: m.anunciarAhora ?? true,
      autoSalir: m.autoSalir ?? true,
      modo247: m.modo247 ?? false,
      autoplay: m.autoplay ?? 'off',
      fuentes: {
        youtube: m.fuentes?.youtube ?? true,
        spotify: m.fuentes?.spotify ?? true,
        soundcloud: m.fuentes?.soundcloud ?? true,
      },
    });
  });

  // Sondeo del reproductor en vivo (cada 3 s)
  const cargarEstado = useCallback(() => {
    if (!gid) return;
    apiFetch(`/api/config/${gid}/musica/estado`)
      .then((r) => r.json())
      .then(setEstado)
      .catch(() => {});
  }, [gid]);

  useEffect(() => {
    cargarEstado();
    const id = setInterval(cargarEstado, 3000);
    return () => clearInterval(id);
  }, [cargarEstado]);

  const set = (campo, valor) => { setGuardado(false); setF((s) => ({ ...s, [campo]: valor })); };
  const setFuente = (k, v) => { setGuardado(false); setF((s) => ({ ...s, fuentes: { ...s.fuentes, [k]: v } })); };

  const guardar = async () => {
    setGuardando(true);
    const ok = await guardarMusica(f);
    setGuardando(false);
    setGuardado(ok);
    return ok;
  };
  // Se guarda solo al dejar de tocar algo (hooks/useAutoguardado.js).
  const autoguardado = useAutoguardado(f, guardar, { listo: !!f, borrador: 'musica', restaurar: setF });

  // CAL-0103: si Discord o el reproductor fallan, se dice (antes no pasaba nada y no se sabía por qué).
  const [ctrlError, setCtrlError] = useState(null);
  const control = async (accion, valor) => {
    if (!gid) return;
    setCtrlError(null);
    try {
      const r = await apiFetch(`/api/config/${gid}/musica/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion, valor }),
      });
      if (r?.error) setCtrlError(r.error);
    } catch (e) {
      // apiFetch no trae el texto de la API en los fallos: 409 = ya no suena nada.
      setCtrlError(e?.status === 409 ? t('dashboard.music_v.ctrlNada') : t('dashboard.music_v.ctrlFallo'));
    }
    cargarEstado();
  };

  // ══════════════════════════════════════════════
  // PLAYLISTS PROPIAS
  // ══════════════════════════════════════════════

  const cargarPlaylists = useCallback(async () => {
    try {
      const r = await apiFetch('/api/portal/playlists');
      const data = await r.json();
      setPlaylists(Array.isArray(data) ? data : []);
    } catch { setPlaylists([]); }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (tab === 'playlists' && playlists === null) cargarPlaylists();
  }, [tab, playlists, cargarPlaylists]);

  const crearPlaylist = async (e) => {
    e.preventDefault();
    const nombre = nuevaNombre.trim();
    if (!nombre) return;
    try {
      const r = await apiFetch('/api/portal/playlists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre }),
      });
      const data = await r.json();
      if (data.error) { setPlMsg({ tipo: 'err', texto: data.error }); return; }
      setNuevaNombre('');
      setPlaylists((prev) => [data, ...(prev || [])]);
    } catch { setPlMsg({ tipo: 'err', texto: t('dashboard.music_v.errCreate') }); }
  };

  const borrarPlaylist = async (id) => {
    if (!await preguntar(t('dashboard.music_v.confirmDeletePlaylist'))) return;
    try {
      await apiFetch(`/api/portal/playlists/${id}`, { method: 'DELETE' });
      setPlaylists((prev) => prev?.filter((p) => p._id !== id) ?? []);
      if (playlistActiva?._id === id) setPlaylistActiva(null);
    } catch { setPlMsg({ tipo: 'err', texto: t('dashboard.music_v.errDelete') }); }
  };

  const togglePlaylist = async (id) => {
    if (playlistActiva?._id === id) {
      setPlaylistActiva(null);
      setBusquedaCancion('');
      setResultadosBusqueda([]);
      return;
    }
    try {
      const r = await apiFetch(`/api/portal/playlists/${id}`);
      const data = await r.json();
      if (data.error) { setPlMsg({ tipo: 'err', texto: data.error }); return; }
      setPlaylistActiva(data);
      setBusquedaCancion('');
      setResultadosBusqueda([]);
    } catch { setPlMsg({ tipo: 'err', texto: t('dashboard.music_v.errLoadPl') }); }
  };

  const reproducirPlaylist = async (id) => {
    try {
      const r = await apiFetch(`/api/portal/playlists/${id}/reproducir`, { method: 'POST' });
      const data = await r.json();
      setPlMsg(data.error
        ? { tipo: 'err', texto: data.error }
        : { tipo: 'ok', texto: t('dashboard.music_v.playMsg', { name: data.nombre, count: data.anadidas }) });
    } catch { setPlMsg({ tipo: 'err', texto: t('dashboard.music_v.errPlay') }); }
  };

  const quitarCancion = async (idx) => {
    if (!playlistActiva) return;
    try {
      const r = await apiFetch(`/api/portal/playlists/${playlistActiva._id}/canciones/${idx}`, { method: 'DELETE' });
      const data = await r.json();
      if (data.error) { setPlMsg({ tipo: 'err', texto: data.error }); return; }
      const nuevas = playlistActiva.canciones.filter((_, i) => i !== idx);
      setPlaylistActiva((prev) => ({ ...prev, canciones: nuevas }));
      setPlaylists((prev) => prev?.map((p) => p._id === playlistActiva._id ? { ...p, total: nuevas.length } : p) ?? prev);
    } catch { setPlMsg({ tipo: 'err', texto: t('dashboard.music_v.errRemoveSong') }); }
  };

  const buscarCancion = useCallback((q) => {
    setBusquedaCancion(q);
    clearTimeout(debounceRef.current);
    if (!q.trim()) { setResultadosBusqueda([]); return; }
    debounceRef.current = setTimeout(async () => {
      setBuscandoCancion(true);
      try {
        const r = await apiFetch(`/api/portal/musica/buscar?q=${encodeURIComponent(q)}`);
        const data = await r.json();
        setResultadosBusqueda(data.resultados || []);
      } catch { setResultadosBusqueda([]); }
      setBuscandoCancion(false);
    }, 500);
  }, []);

  const añadirCancion = async (track) => {
    if (!playlistActiva) return;
    try {
      const r = await apiFetch(`/api/portal/playlists/${playlistActiva._id}/canciones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: track.title,
          author: track.author,
          uri: track.uri,
          artwork: track.artwork,
          duration: track.duration,
        }),
      });
      const data = await r.json();
      if (data.error) { setPlMsg({ tipo: 'err', texto: data.error }); return; }
      setPlaylistActiva((prev) => ({ ...prev, canciones: [...prev.canciones, track] }));
      setPlaylists((prev) => prev?.map((p) => p._id === playlistActiva._id ? { ...p, total: p.total + 1 } : p) ?? prev);
      setBusquedaCancion('');
      setResultadosBusqueda([]);
      setPlMsg({ tipo: 'ok', texto: t('dashboard.music_v.songAdded', { title: track.title }) });
    } catch { setPlMsg({ tipo: 'err', texto: t('dashboard.music_v.errAddSong') }); }
  };

  // ══════════════════════════════════════════════
  // SPOTIFY
  // ══════════════════════════════════════════════

  const cargarSpotifyStatus = useCallback(async () => {
    try {
      const r = await apiFetch('/api/portal/spotify/status');
      const data = await r.json();
      setSpotifyStatus(data);
    } catch { setSpotifyStatus({ disponible: false }); }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (tab === 'spotify' && spotifyStatus === null) cargarSpotifyStatus();
  }, [tab, spotifyStatus, cargarSpotifyStatus]);

  const conectarSpotify = async () => {
    try {
      const r = await apiFetch('/api/portal/spotify/auth-url');
      const data = await r.json();
      if (data.error) { setSpMsg({ tipo: 'err', texto: data.error }); return; }
      const popup = window.open(data.url, 'spotify-auth', 'width=500,height=700,popup=yes');
      // Detectar cierre del popup y actualizar estado
      const timer = setInterval(() => {
        if (!popup || popup.closed) { clearInterval(timer); cargarSpotifyStatus(); }
      }, 1000);
    } catch { setSpMsg({ tipo: 'err', texto: t('dashboard.music_v.errSpotifyUrl') }); }
  };

  const desconectarSpotify = async () => {
    if (!await preguntar(t('dashboard.music_v.confirmDisconnect'))) return;
    try {
      await apiFetch('/api/portal/spotify/disconnect', { method: 'DELETE' });
      setSpotifyStatus((s) => ({ ...s, conectado: false, spotifyUsername: null }));
      setSpotifyPlaylists(null);
      setSpMsg({ tipo: 'ok', texto: t('dashboard.music_v.msgSpotifyDisconnected') });
    } catch { setSpMsg({ tipo: 'err', texto: t('dashboard.music_v.errDisconnect') }); }
  };

  const cargarSpotifyPlaylists = async () => {
    setCargandoSpotify(true);
    try {
      const r = await apiFetch('/api/portal/spotify/playlists');
      const data = await r.json();
      if (data.error) { setSpMsg({ tipo: 'err', texto: data.error }); }
      else setSpotifyPlaylists(Array.isArray(data) ? data : []);
    } catch { setSpMsg({ tipo: 'err', texto: t('dashboard.music_v.errLoadPlaylists') }); }
    setCargandoSpotify(false);
  };

  const importarSpotify = async (pl) => {
    if (importando.has(pl.id)) return;
    setImportando((s) => new Set([...s, pl.id]));
    try {
      const r = await apiFetch(`/api/portal/spotify/playlists/${pl.id}/importar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: pl.nombre }),
      });
      const data = await r.json();
      if (data.error) { setSpMsg({ tipo: 'err', texto: data.error }); }
      else {
        setSpMsg({ tipo: 'ok', texto: t('dashboard.music_v.importedMsg', { name: data.nombre, total: data.total }) });
        setPlaylists(null); // forzar recarga de playlists propias al cambiar de tab
      }
    } catch { setSpMsg({ tipo: 'err', texto: t('dashboard.music_v.errImport') }); }
    setImportando((s) => { const n = new Set(s); n.delete(pl.id); return n; });
  };

  const reproducirSpotify = async (uri, etiqueta = 'Playlist') => {
    try {
      const r = await apiFetch('/api/portal/musica/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: uri }),
      });
      const data = await r.json();
      setSpMsg(data.error
        ? { tipo: 'err', texto: data.error }
        : { tipo: 'ok', texto: t('dashboard.music_v.spotifyAddedQueue', { label: etiqueta }) });
    } catch { setSpMsg({ tipo: 'err', texto: 'No se pudo reproducir.' }); }
  };

  const cargarLiked = async () => {
    setCargandoLiked(true);
    try {
      const r = await apiFetch('/api/portal/spotify/liked');
      const data = await r.json();
      if (data.error) setSpMsg({ tipo: 'err', texto: data.error });
      else setLiked(data);
    } catch { setSpMsg({ tipo: 'err', texto: t('dashboard.music_v.errLoadLiked') }); }
    setCargandoLiked(false);
  };

  const importarLiked = async () => {
    if (importandoLiked) return;
    setImportandoLiked(true);
    try {
      const r = await apiFetch('/api/portal/spotify/liked/importar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: t('dashboard.music_v.likedName') }),
      });
      const data = await r.json();
      if (data.error) setSpMsg({ tipo: 'err', texto: data.error });
      else {
        setSpMsg({ tipo: 'ok', texto: t('dashboard.music_v.importedMsg', { name: data.nombre, total: data.total }) });
        setPlaylists(null); // recargar playlists propias al volver a esa pestaña
      }
    } catch { setSpMsg({ tipo: 'err', texto: t('dashboard.music_v.errImportLiked') }); }
    setImportandoLiked(false);
  };

  // ══════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════

  if (!f) return <p className="text-muted">{t('dashboard.music_v.loading')}</p>;

  const actual = estado?.actual;
  // ¿Puede sonar? (servidor de música apagado, desactualizado, voz rechazada por
  // Discord o YouTube pidiendo iniciar sesión sin cuenta conectada)
  const servidor = estado?.servidor;
  const youtubePide = !!servidor?.youtubeBloqueado && servidor?.cuentaYoutube !== 'conectada';
  const avisoServidor = !servidor ? null
    : !servidor.conectado ? t('dashboard.music_v.serverOff')
      : servidor.desactualizado ? t('dashboard.music_v.serverOld', { v: servidor.version || '?' })
        : servidor.vozRechazada ? t('dashboard.music_v.voiceRejected')
          : youtubePide ? t(esOwner ? 'dashboard.music_v.youtubeBlockedOwner' : 'dashboard.music_v.youtubeBlocked')
            : null;
  const irACuenta = () => document.getElementById('cuenta-youtube')?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  return (
    <div className="space-y-6">
      {avisoServidor && (
        <div role="alert" className="flex flex-wrap items-start gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-fg">
          <span aria-hidden="true">🔇</span><p className="min-w-0 flex-1">{avisoServidor}</p>
          {youtubePide && esOwner && servidor.conectado && (
            <button type="button" onClick={irACuenta} className="sk-foco shrink-0 rounded-xl bg-elevated px-3 py-1.5 text-sm font-semibold text-fg ring-1 ring-line hover:text-brand">
              {t('dashboard.music_v.youtubeBlockedBtn')}
            </button>
          )}
        </div>
      )}

      {/* ── PANEL EN VIVO ── */}
      <Card data-help="musica-player" className={card}>
        <EnVistazo titulo={t('dashboard.music_v.nowPlaying')} icono={Music} estado={estado?.actual ? 'on' : null} resumen={estado?.actual ? null : t('dashboard.music_v.bloques.nada')} />
        <div className="mb-4 flex items-center gap-2">
          <Music size={18} style={{ color: VERDE }} />
          <h3 className="text-lg font-bold text-fg">{t('dashboard.music_v.nowPlaying')}</h3>
          {estado?.canalVoz && <span className="text-sm text-muted">· 🔊 {estado.canalVoz.nombre}</span>}
          {esPremium && f.autoplay === 'repetir' && (
            <span className="rounded-full bg-brand/15 px-2 py-0.5 text-xs font-semibold text-brand">🔁 {t('dashboard.music_v.repeat')}</span>
          )}
          {esPremium && f.autoplay === 'aleatorio' && (
            <span className="rounded-full bg-brand/15 px-2 py-0.5 text-xs font-semibold text-brand">🎲 Autoplay</span>
          )}
        </div>

        {actual ? (
          <>
            <div className="flex items-center gap-4">
              {actual.artwork
                ? <img src={actual.artwork} alt="" className="h-20 w-20 rounded-2xl object-cover" />
                : <div className="flex h-20 w-20 items-center justify-center rounded-2xl text-3xl"
                    style={{ background: `linear-gradient(135deg, ${VERDE}, #128a3e)` }}>🎵</div>}
              <div className="min-w-0 flex-1">
                <div className="truncate text-lg font-bold text-fg">{actual.title}</div>
                <div className="truncate text-muted">{actual.author}</div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                  <div className="h-full" style={{
                    width: `${actual.duration ? Math.min(100, (estado.posicion / actual.duration) * 100) : 0}%`,
                    background: VERDE,
                  }} />
                </div>
                <div className="mt-1 flex justify-between text-xs text-muted">
                  <span>{actual.isStream ? t('dashboard.music_v.live') : fmt(estado.posicion)}</span>
                  <span>{actual.isStream ? '🔴' : fmt(actual.duration)}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <BotonCtrl onClick={() => control(estado.pausado ? 'resume' : 'pause')}>
                {estado.pausado ? <Play size={18} /> : <Pause size={18} />}
              </BotonCtrl>
              <BotonCtrl onClick={() => control('skip')}><SkipForward size={18} /></BotonCtrl>
              <BotonCtrl onClick={() => control('stop')}><Square size={18} /></BotonCtrl>
              <BotonCtrl onClick={() => control('shuffle')} disabled={!estado.cola?.length}>
                <Shuffle size={18} />
              </BotonCtrl>
              <div className="ml-auto flex items-center gap-2">
                <Volume2 size={18} className="text-muted" />
                <input type="range" min="0" max={f.volumenMax} defaultValue={estado.volumen ?? 60}
                  onPointerUp={(e) => control('volume', Number(e.target.value))}
                  onKeyUp={(e) => control('volume', Number(e.target.value))}
                  aria-label={t('dashboard.music_v.volumen')}
                  style={{ accentColor: VERDE }} className="w-32" />
              </div>
            </div>
            {ctrlError && <p role="alert" className="mt-2 text-xs font-semibold text-danger">{ctrlError}</p>}

            {estado.cola?.length > 0 && (
              <div className="mt-4 space-y-1.5">
                <div className="text-sm font-bold text-muted">{t('dashboard.music_v.queue')} ({estado.cola.length})</div>
                {estado.cola.slice(0, 8).map((c, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 py-1.5 text-sm">
                    <span className="w-5 text-center font-bold text-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-fg">{c.title}</span>
                    <span className="text-muted">{fmt(c.duration)}</span>
                    <button onClick={() => control('remove', i)} className="text-danger hover:opacity-70">✕</button>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="py-6 text-center text-muted">{t('dashboard.music_v.nothingPlaying')}</p>
        )}
      </Card>

      {/* ── CUENTA DE YOUTUBE (solo el propietario del bot) ── */}
      {esOwner && <CuentaYoutube destacar={youtubePide} />}

      {/* ── TABS ── */}
      <div data-help="musica-tabs" className="flex border-b border-line">
        {[
          ['config', t('dashboard.music_v.tabConfig')],
          ['playlists', t('dashboard.music_v.tabPlaylists')],
          ...(esOwner ? [['spotify', t('dashboard.music_v.tabSpotify')]] : []),
        ].map(([tabKey, tabLabel]) => (
          <button key={tabKey} onClick={() => setTab(tabKey)}
            className={`px-5 py-3 text-sm font-semibold border-b-2 -mb-px transition-colors ${tab === tabKey ? 'text-fg' : 'border-transparent text-muted hover:text-fg'}`}
            style={tab === tabKey ? { borderColor: VERDE } : {}}>
            {tabLabel}
          </button>
        ))}
      </div>

      {/* ══ TAB CONFIGURACIÓN ══ */}
      {/* CAL-0056: la configuración en bloques, en el orden en que se usa: lo básico (abierto) → qué se puede poner →
          el mensaje de la canción → al acabar y funciones Pro → volumen. Todo sigue en el mismo formulario (autoguardado). */}
      {tab === 'config' && (
        <div className="space-y-4">
        <Card data-help="musica-config" className={card}>
          <EnVistazo titulo={t('dashboard.music_v.configTitle')} icono={Music} estado={f.activo ? 'on' : 'off'} />
          <h3 className="mb-2 text-lg font-bold text-fg">{t('dashboard.music_v.configTitle')}</h3>

          <Ajuste titulo={t('dashboard.music_v.musicOn')} desc={t('dashboard.music_v.musicOnDesc')}>
            <Toggle checked={f.activo} onChange={(v) => set('activo', v)} />
          </Ajuste>

          <Ajuste titulo={t('dashboard.music_v.channel')}
            desc={t('dashboard.music_v.channelDesc')}>
            <select value={f.canalMusicaId} onChange={(e) => set('canalMusicaId', e.target.value)}
              className="rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg">
              <option value="">{t('dashboard.music_v.auto')}</option>
              {(canales || []).map((c) => <option key={c.id} value={c.id}>#{c.nombre}</option>)}
              <OpcionCrear tipo="canal" />
            </select>
          </Ajuste>

          <Ajuste titulo={t('dashboard.music_v.djRole')} desc={t('dashboard.music_v.djRoleDesc')}>
            <select value={f.djRolId} onChange={(e) => set('djRolId', e.target.value)}
              className="rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg">
              <option value="">{t('dashboard.music_v.anyone')}</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              <OpcionCrear tipo="rol" />
            </select>
          </Ajuste>
          <div className="mt-5 flex items-center gap-3">
            {!seGuardaSolo(autoguardado) && (
              <button onClick={guardar} disabled={guardando}
                className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:opacity-50">
                <Save size={16} /> {guardando ? t('dashboard.music_v.saving') : t('dashboard.music_v.saveChanges')}
              </button>
            )}
            <EstadoAutoguardado estado={autoguardado} />
            {guardado && (
              <span className="flex items-center gap-1 font-semibold" style={{ color: VERDE }}>
                <Check size={16} /> {t('dashboard.music_v.saved')}
              </span>
            )}
          </div>
        </Card>

        <Plegable id="musica-reglas" emoji="🎚️" titulo={t('dashboard.music_v.bloques.reglas')} sub={t('dashboard.music_v.bloques.reglasSub')}
          resumen={t('dashboard.music_v.bloques.reglasRes', { n: Object.values(f.fuentes || {}).filter(Boolean).length })} estado={Object.values(f.fuentes || {}).some(Boolean) ? 'on' : 'aviso'}>
          <div className={card}>
            <Ajuste titulo={t('dashboard.music_v.sameChannel')} desc={t('dashboard.music_v.sameChannelDesc')}>
              <Toggle checked={f.soloMismoCanal} onChange={(v) => set('soloMismoCanal', v)} />
            </Ajuste>

            <Ajuste titulo={t('dashboard.music_v.allowPlaylists')} desc={t('dashboard.music_v.allowPlaylistsDesc')}>
              <Toggle checked={f.permitirPlaylists} onChange={(v) => set('permitirPlaylists', v)} />
            </Ajuste>
            <Ajuste titulo={t('dashboard.music_v.maxQueue')} desc={t('dashboard.music_v.maxQueueDesc')}>
              <input type="number" min="0" max="1000" value={f.maxCola}
                onChange={(e) => set('maxCola', Number(e.target.value))}
                className="w-24 rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg" />
            </Ajuste>
            <div className="pt-4">
              <div className="mb-2 font-semibold text-fg">{t('dashboard.music_v.sources')}</div>
              <div className="flex flex-wrap gap-2">
                {[['youtube', 'YouTube'], ['spotify', 'Spotify'], ['soundcloud', 'SoundCloud']].map(([k, label]) => (
                  <button key={k} onClick={() => setFuente(k, !f.fuentes[k])}
                    className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${f.fuentes[k] ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}>
                    {f.fuentes[k] && <Check size={14} style={{ color: VERDE }} />} {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Plegable>

        <Plegable id="musica-anuncio" emoji="💬" titulo={t('dashboard.music_v.bloques.anuncio')} sub={t('dashboard.music_v.bloques.anuncioSub')}
          resumen={f.anunciarAhora ? t('dashboard.vistazo.on') : t('dashboard.vistazo.off')} estado={f.anunciarAhora ? 'on' : 'off'}>
          <div className={card}>
            <Ajuste titulo={t('dashboard.music_v.announce')} desc={t('dashboard.music_v.announceDesc')}>
              <Toggle checked={f.anunciarAhora} onChange={(v) => set('anunciarAhora', v)} />
            </Ajuste>
            {/* Cómo sale el panel de la canción (utils/musica.js: construirPanel) */}
            {f.anunciarAhora && (
              <div className="py-3">
                <p className="mb-1.5 text-xs font-semibold text-muted">{t('dashboard.music_v.prevTitle')}</p>
                <VistaDiscord
                  embed={{
                    autor: t('dashboard.music_v.prevPlaying'), titulo: t('dashboard.music_v.prevSong'), color: '#1db954',
                    descripcion: `**Lofi Girl**\n\n\`1:12\`  ${'▬'.repeat(4)}🔘${'▬'.repeat(12)}  \`3:45\``,
                    campos: [
                      { nombre: t('dashboard.music_v.prevVolume'), valor: `${f.volumenDefecto ?? 60}%`, inline: true },
                      { nombre: t('dashboard.music_v.prevQueue'), valor: t('dashboard.music_v.prevQueueVal'), inline: true },
                      { nombre: t('dashboard.music_v.prevSource'), valor: '▶️ YouTube', inline: true },
                    ],
                    pie: t('dashboard.music_v.prevBy'),
                  }}
                  botones={[{ texto: '⏸️', estilo: 'verde' }, { texto: '⏭️', estilo: 'gris' }, { texto: '⏹️', estilo: 'rojo' }, { texto: '🔀', estilo: 'gris' },
                    { texto: '🔉', estilo: 'gris' }, { texto: '🔊', estilo: 'gris' }, { texto: '🎲 Autoplay', estilo: 'gris' }, { texto: t('dashboard.music_v.prevLyrics'), estilo: 'gris' }, { texto: t('dashboard.music_v.prevSave'), estilo: 'gris' }]} />
              </div>
            )}
          </div>
        </Plegable>

        <Plegable id="musica-acabar" emoji="⏱️" titulo={t('dashboard.music_v.bloques.acabar')} sub={t('dashboard.music_v.bloques.acabarSub')}
          resumen={f.modo247 ? t('dashboard.music_v.mode247') : f.autoSalir ? t('dashboard.music_v.autoLeave') : null} estado={f.modo247 || f.autoSalir ? 'on' : 'off'}>
          <div className={card}>
            <Ajuste titulo={t('dashboard.music_v.autoLeave')} desc={t('dashboard.music_v.autoLeaveDesc')}>
              <Toggle checked={f.autoSalir} onChange={(v) => set('autoSalir', v)} />
            </Ajuste>

            <Ajuste
              titulo={(
                <span className="flex items-center gap-1.5">
                  {t('dashboard.music_v.mode247')}
                  <span className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-2 py-0.5 text-[10px] font-bold text-on-brand">
                    <Crown size={10} /> Pro
                  </span>
                </span>
              )}
              desc={esPremium
                ? t('dashboard.music_v.mode247DescPremium')
                : t('dashboard.music_v.mode247DescFree')}>
              <Toggle checked={f.modo247} onChange={(v) => set('modo247', v)} />
            </Ajuste>

            <Ajuste
              titulo={(
                <span className="flex items-center gap-1.5">
                  {t('dashboard.music_v.autoplayLabel')}
                  <span className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-2 py-0.5 text-[10px] font-bold text-on-brand">
                    <Crown size={10} /> Pro
                  </span>
                </span>
              )}
              desc={t('dashboard.music_v.autoplayDesc')}>
              <select value={f.autoplay} onChange={(e) => set('autoplay', e.target.value)}
                className="rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg">
                <option value="off">{t('dashboard.music_v.autoplayOff')}</option>
                <option value="aleatorio">{t('dashboard.music_v.autoplayRandom')}</option>
                <option value="repetir">{t('dashboard.music_v.autoplayRepeat')}</option>
              </select>
            </Ajuste>
          </div>
        </Plegable>

        <Plegable id="musica-volumen" emoji="🔊" titulo={t('dashboard.music_v.bloques.volumen')} sub={t('dashboard.music_v.bloques.volumenSub')}
          resumen={`${f.volumenDefecto ?? 60}% · ${t('dashboard.music_v.bloques.max')} ${f.volumenMax ?? 100}%`}>
          <div className={card}>
            <Ajuste titulo={t('dashboard.music_v.defaultVolume')} desc={t('dashboard.music_v.defaultVolumeDesc', { v: f.volumenDefecto })}>
              <input type="range" min="0" max={f.volumenMax} value={f.volumenDefecto}
                onChange={(e) => set('volumenDefecto', Number(e.target.value))}
                style={{ accentColor: VERDE }} className="w-40" />
            </Ajuste>

            <Ajuste titulo={t('dashboard.music_v.maxVolume')} desc={t('dashboard.music_v.maxVolumeDesc', { v: f.volumenMax })}>
              <input type="range" min="50" max="300" value={f.volumenMax}
                onChange={(e) => set('volumenMax', Number(e.target.value))}
                style={{ accentColor: VERDE }} className="w-40" />
            </Ajuste>
          </div>
        </Plegable>
        </div>
      )}

      {/* ══ TAB MIS PLAYLISTS ══ */}
      {tab === 'playlists' && (
        <div className="space-y-4">
          <p className="text-sm text-muted">{t('dashboard.music_v.playlistsIntro')}</p>

          <MsgBanner msg={plMsg} />

          {/* Crear nueva playlist */}
          <form onSubmit={crearPlaylist} className="flex gap-2">
            <input value={nuevaNombre} onChange={(e) => setNuevaNombre(e.target.value)}
              placeholder={t('dashboard.music_v.newPlaceholder')}
              className="flex-1 rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand/50" />
            <button type="submit" disabled={!nuevaNombre.trim()}
              className="flex items-center gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-elevated disabled:opacity-40">
              <Plus size={16} /> {t('dashboard.music_v.create')}
            </button>
          </form>

          {/* Lista */}
          {playlists === null ? (
            <p className="py-8 text-center text-muted">{t('dashboard.music_v.loadingPlaylists')}</p>
          ) : playlists.length === 0 ? (
            <p className="py-8 text-center text-muted">{t('dashboard.music_v.noPlaylists')}</p>
          ) : (
            <div className="space-y-3">
              {playlists.length > 4 && <CajaBusqueda valor={buscaPlaylist} onCambio={setBuscaPlaylist} texto={t('dashboard.music_v.buscarPlaylist')} />}
              {buscaPlaylist && !playlists.some((pl) => coincide(buscaPlaylist, pl.nombre)) && <p className="py-4 text-center text-sm text-muted">{t('dashboard.music_v.sinPlaylists')}</p>}
              {playlists.filter((pl) => coincide(buscaPlaylist, pl.nombre)).map((pl) => (
                <div key={pl._id} className={card}>
                  {/* Cabecera */}
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl"
                      style={{ background: '#1db95420' }}>
                      🎵
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold text-fg">{pl.nombre}</div>
                      <div className="text-xs text-muted">
                        {pl.total} {pl.total === 1 ? t('dashboard.music_v.song') : t('dashboard.music_v.songs')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => reproducirPlaylist(pl._id)} title={t('dashboard.music_v.playInBot')}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-bg text-fg hover:bg-elevated transition-colors">
                        <Play size={16} style={{ color: VERDE }} />
                      </button>
                      <button onClick={() => togglePlaylist(pl._id)}
                        title={playlistActiva?._id === pl._id ? t('dashboard.music_v.close') : t('dashboard.music_v.viewEdit')}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-bg text-fg hover:bg-elevated transition-colors">
                        {playlistActiva?._id === pl._id
                          ? <ChevronDown size={16} />
                          : <ChevronRight size={16} />}
                      </button>
                      <button onClick={() => borrarPlaylist(pl._id)} title={t('dashboard.music_v.deletePlaylist')}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-bg text-danger hover:bg-elevated transition-colors">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Detalle expandido */}
                  {playlistActiva?._id === pl._id && (
                    <div className="mt-4 space-y-3 border-t border-line/60 pt-4">
                      {/* Lista de canciones */}
                      {playlistActiva.canciones.length === 0 ? (
                        <p className="py-2 text-center text-sm text-muted">{t('dashboard.music_v.emptyPlaylist')}</p>
                      ) : (
                        <div className="max-h-64 space-y-1.5 overflow-y-auto">
                          {playlistActiva.canciones.map((c, i) => (
                            <div key={i} className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-sm">
                              <span className="w-5 shrink-0 text-center font-bold text-muted">{i + 1}</span>
                              {c.artwork && (
                                <img src={c.artwork} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-semibold text-fg">{c.title}</div>
                                {c.author && <div className="truncate text-xs text-muted">{c.author}</div>}
                              </div>
                              <span className="shrink-0 text-muted">{fmt(c.duration)}</span>
                              <button onClick={() => quitarCancion(i)}
                                className="shrink-0 text-danger hover:opacity-70 transition-opacity">
                                <X size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Buscador para añadir canciones */}
                      <div className="relative">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                        <input value={busquedaCancion}
                          onChange={(e) => buscarCancion(e.target.value)}
                          placeholder={t('dashboard.music_v.searchSong')}
                          className="w-full rounded-xl border border-line bg-bg py-2.5 pl-9 pr-4 text-sm text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand/50" />
                        {buscandoCancion && (
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{t('dashboard.music_v.searching')}</span>
                        )}
                      </div>

                      {resultadosBusqueda.length > 0 && (
                        <div className="space-y-1.5">
                          {resultadosBusqueda.map((r, i) => (
                            <button key={i} onClick={() => añadirCancion(r)}
                              className="flex w-full items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2.5 text-left transition-colors hover:bg-elevated">
                              {r.artwork && (
                                <img src={r.artwork} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-semibold text-fg">{r.title}</div>
                                <div className="truncate text-xs text-muted">{r.author}</div>
                              </div>
                              <span className="shrink-0 text-xs text-muted">{fmt(r.duration)}</span>
                              <Plus size={14} className="shrink-0" style={{ color: VERDE }} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ══ TAB SPOTIFY (solo dueños) ══ */}
      {tab === 'spotify' && esOwner && (
        <Card className={card}>
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full text-base font-bold text-black"
              style={{ background: VERDE }}>
              S
            </div>
            <h3 className="text-lg font-bold text-fg">{t('dashboard.music_v.spotifyConnect')}</h3>
          </div>

          <MsgBanner msg={spMsg} />

          {spotifyStatus === null ? (
            <p className="text-muted">{t('dashboard.music_v.checkingStatus')}</p>

          ) : !spotifyStatus.disponible ? (
            /* Spotify no configurado */
            <div className="rounded-2xl border border-line bg-bg p-5 text-sm">
              <p className="mb-2 font-semibold text-fg">{t('dashboard.music_v.notConfiguredTitle')}</p>
              <p className="text-muted mb-3">{t('dashboard.music_v.notConfiguredDesc')}</p>
              <pre className="overflow-x-auto rounded-xl bg-elevated p-4 text-xs font-mono leading-relaxed text-fg">
{`SPOTIFY_CLIENT_ID=tu_client_id
SPOTIFY_CLIENT_SECRET=tu_client_secret
SPOTIFY_REDIRECT_URI=http://localhost:3000/api/spotify/callback`}
              </pre>
              <p className="mt-3 text-muted">
                {t('dashboard.music_v.notConfiguredNote')}{' '}
                <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer"
                  className="underline" style={{ color: VERDE }}>
                  developer.spotify.com
                </a>{' '}
                {t('dashboard.music_v.notConfiguredNote2')}
              </p>
            </div>

          ) : !spotifyStatus.conectado ? (
            /* No conectado */
            <div className="space-y-4">
              <p className="text-sm text-muted">{t('dashboard.music_v.connectDesc')}</p>
              <button onClick={conectarSpotify}
                className="flex items-center gap-3 rounded-2xl px-6 py-3 font-bold text-black transition-opacity hover:opacity-90"
                style={{ background: VERDE }}>
                <span className="text-xl">🎵</span> {t('dashboard.music_v.connectBtn')}
              </button>
            </div>

          ) : (
            /* Conectado */
            <div className="space-y-5">
              {/* Info usuario */}
              <div className="flex items-center gap-3">
                {spotifyStatus.spotifyAvatar
                  ? <img src={spotifyStatus.spotifyAvatar} alt="" className="h-10 w-10 rounded-full object-cover" />
                  : <div className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-black"
                      style={{ background: VERDE }}>S</div>}
                <div className="flex-1">
                  <div className="font-bold text-fg">{spotifyStatus.spotifyUsername}</div>
                  <div className="text-xs text-muted">{t('dashboard.music_v.accountConnected')}</div>
                </div>
                <button onClick={desconectarSpotify}
                  className="rounded-xl border border-line px-3 py-1.5 text-sm text-muted transition-colors hover:text-fg">
                  {t('dashboard.music_v.disconnect')}
                </button>
              </div>

              <p className="text-sm text-muted">{t('dashboard.music_v.playInfo')}<br />{t('dashboard.music_v.playInfo2')}</p>

              {/* ── Canciones que te gustan (Liked Songs) ── */}
              <div className="rounded-2xl border border-line bg-bg p-4">
                <div className="mb-3 flex items-center gap-2">
                  <span style={{ color: VERDE }}>❤</span>
                  <span className="font-semibold text-fg">{t('dashboard.music_v.likedSongs')}</span>
                  {liked && <span className="text-sm text-muted">({liked.total})</span>}
                </div>

                {liked === null ? (
                  <button onClick={cargarLiked} disabled={cargandoLiked}
                    className="flex items-center gap-2 rounded-xl border border-line bg-elevated px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:opacity-80 disabled:opacity-50">
                    {cargandoLiked ? t('dashboard.music_v.loading') : t('dashboard.music_v.viewLiked')}
                  </button>
                ) : (
                  <div className="space-y-3">
                    <button onClick={importarLiked} disabled={importandoLiked}
                      className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
                      style={{ background: VERDE }}>
                      {importandoLiked ? t('dashboard.music_v.importing') : t('dashboard.music_v.importAllAs', { count: Math.min(liked.total, 200) })}
                    </button>

                    {liked.canciones.length === 0 ? (
                      <p className="text-sm text-muted">{t('dashboard.music_v.noLiked')}</p>
                    ) : (
                      <>
                        <div className="max-h-72 space-y-1.5 overflow-y-auto">
                          {liked.canciones.map((c, i) => (
                            <div key={i} className="flex items-center gap-2 rounded-xl border border-line bg-elevated px-3 py-2 text-sm">
                              <span className="w-5 shrink-0 text-center font-bold text-muted">{i + 1}</span>
                              {c.artwork && <img src={c.artwork} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />}
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-semibold text-fg">{c.title}</div>
                                {c.author && <div className="truncate text-xs text-muted">{c.author}</div>}
                              </div>
                              <span className="shrink-0 text-muted">{fmt(c.duration)}</span>
                              <button onClick={() => reproducirSpotify(c.uri, c.title)}
                                title={t('dashboard.music_v.playSong')}
                                className="shrink-0 transition-opacity hover:opacity-70">
                                <Play size={15} style={{ color: VERDE }} />
                              </button>
                            </div>
                          ))}
                        </div>
                        {liked.total > liked.canciones.length && (
                          <p className="text-xs text-muted">{t('dashboard.music_v.showingFirst', { count: liked.canciones.length })}</p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Cargar playlists de Spotify */}
              {spotifyPlaylists === null ? (
                <button onClick={cargarSpotifyPlaylists} disabled={cargandoSpotify}
                  className="flex items-center gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-elevated disabled:opacity-50">
                  {cargandoSpotify ? t('dashboard.music_v.loading') : t('dashboard.music_v.viewSpotifyPlaylists')}
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-fg">
                      {t('dashboard.music_v.myPlaylists', { count: spotifyPlaylists.length })}
                    </div>
                    <button onClick={cargarSpotifyPlaylists} disabled={cargandoSpotify}
                      className="text-xs text-muted hover:text-fg transition-colors disabled:opacity-50">
                      {t('dashboard.music_v.refresh')}
                    </button>
                  </div>

                  {spotifyPlaylists.length === 0 ? (
                    <p className="text-sm text-muted">{t('dashboard.music_v.noSpotifyPlaylists')}</p>
                  ) : (
                    <div className="max-h-[480px] space-y-2 overflow-y-auto">
                      {spotifyPlaylists.map((pl) => (
                        <div key={pl.id} className="flex items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2.5">
                          {pl.imagen
                            ? <img src={pl.imagen} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                            : <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl"
                                style={{ background: '#1db95420' }}>🎵</div>}
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-fg">{pl.nombre}</div>
                            <div className="text-xs text-muted">
                              {t('dashboard.music_v.spotifyCount', { owner: pl.owner, count: pl.total })}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button onClick={() => reproducirSpotify(pl.uri, pl.nombre)}
                              title={t('dashboard.music_v.playInBotVoice')}
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-elevated text-fg hover:opacity-80 transition-opacity">
                              <Play size={15} style={{ color: VERDE }} />
                            </button>
                            <button onClick={() => importarSpotify(pl)} disabled={importando.has(pl.id)}
                              title={t('dashboard.music_v.importAsOwn')}
                              className="flex items-center gap-1.5 rounded-xl border border-line bg-elevated px-3 py-2 text-xs font-semibold text-fg transition-opacity hover:opacity-80 disabled:opacity-50">
                              {importando.has(pl.id) ? t('dashboard.music_v.importing') : t('dashboard.music_v.import')}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
