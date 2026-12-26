// Vista de Niveles / XP — configuración completa + ranking.
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { costeNivel } from '../../../lib/nivelesXp';
import { TrendingUp, Trophy, Save, Check, Plus, X, Mic, Gauge, Megaphone, Ban, Image, Zap, Palette, Eye, EyeOff, Info, Sparkles, Layers } from 'lucide-react';
import { Avatar, Toggle } from '../../ui/primitives';
import EnVistazo from '../EnVistazo';
import { PRESETS_TARJETA } from '../../../presetsTarjeta';
import { useAutoguardado, seGuardaSolo } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { OpcionCrear } from '../CrearAlVuelo';
import FondoDiseno from '../FondoDiseno';
import { getStaffSession } from '../../../lib/api';
import { useDesdeServidor } from '../../../hooks/useDesdeServidor';
import VistaDiscord from '../VistaDiscord';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const inputCls = 'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand';
const numCls = 'w-24 rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-brand';
const ANUNCIOS = ['canal', 'dm', 'off'];

// Selector de varios elementos (canales/roles) como chips.
function Chips({ items, seleccion, onToggle, prefijo = '' }) {
  const { t } = useTranslation();
  if (items.length === 0) return <p className="text-sm italic text-muted">{t('dashboard.niveles_v.nada')}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((it) => {
        const activo = seleccion.includes(it.id);
        return (
          <button key={it.id} onClick={() => onToggle(it.id)} className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${activo ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}>
            {prefijo}{it.nombre}
          </button>
        );
      })}
    </div>
  );
}

export default function NivelesView({ dash }) {
  const { t, i18n } = useTranslation();
  const cifraPanel = (n, idioma) => Number(n || 0).toLocaleString(idioma?.startsWith('es') ? 'es-ES' : 'en-US');
  const tiempoLegible = (min) => (min < 60 ? t('dashboard.niveles_v.coste.min', { count: Math.max(1, min) })
    : min < 60 * 24 ? t('dashboard.niveles_v.coste.horas', { count: Math.round(min / 60) }) : t('dashboard.niveles_v.coste.dias', { count: Math.round(min / 1440) }));
  const { configServidor, canales, roles, ranking, guardarNiveles, catalogoPresets, guardarCatalogoPresets, subirImagen } = dash;
  // El catálogo de diseños es global (todos los servidores): solo lo tocan los propietarios del bot.
  const esPropietario = !!getStaffSession()?.owner;

  const [f, setF] = useState(null); // formulario
  // 2.9.9: en el móvil, 5 del ranking a la vista (antes 10: la ficha medía más de 4.000 px)
  const [verRanking, setVerRanking] = useState(() => (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 639px)').matches ? 5 : 10));
  const [verExclusiones, setVerExclusiones] = useState(false);
  const [lote, setLote] = useState(null); // null | { cada, desde, roles: [] }
  const [recompensas, setRecompensas] = useState([]);
  const [multiplicadores, setMultiplicadores] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);

  // Catálogo de presets (global): ocultos de fábrica + personalizados.
  const [ocultos, setOcultos] = useState([]);
  const [custom, setCustom] = useState([]);
  const [guardandoCat, setGuardandoCat] = useState(false);
  const [guardadoCat, setGuardadoCat] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setOcultos(catalogoPresets?.ocultos || []);
    setCustom((catalogoPresets?.personalizados || []).map((p) => ({ ...p })));
  }, [catalogoPresets]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useDesdeServidor(configServidor, () => {
    if (configServidor) {
      const c = configServidor;
      setF({
        nivelesActivo: !!c.nivelesActivo,
        xpMin: c.xpMin ?? 15, xpMax: c.xpMax ?? 25, xpCooldownSeg: c.xpCooldownSeg ?? 60,
        xpVozActivo: !!c.xpVozActivo, xpVozPorMin: c.xpVozPorMin ?? 5,
        dificultad: c.dificultad ?? 1,
        anuncioTipo: c.anuncioTipo || 'canal', canalNivelesId: c.canalNivelesId || '',
        mensajeSubida: c.mensajeSubida || '{mention} reached **level {level}**!',
        recompensaAcumulativa: c.recompensaAcumulativa !== false,
        canalesSinXp: c.canalesSinXp || [], rolesSinXp: c.rolesSinXp || [],
        tarjetaActiva: c.tarjetaActiva !== false,
      });
      setRecompensas((c.recompensasNivel || []).map((r) => ({ ...r })));
      setMultiplicadores((c.multiplicadoresRol || []).map((m) => ({ ...m })));
    }
  });

  const guardar = async () => {
    setGuardando(true);
    const ok = await guardarNiveles({
      ...f, canalNivelesId: f.canalNivelesId || null,
      recompensasNivel: recompensas.filter((r) => r.rolId).map((r) => ({ nivel: Number(r.nivel) || 1, rolId: r.rolId })),
      multiplicadoresRol: multiplicadores.filter((m) => m.rolId).map((m) => ({ rolId: m.rolId, multiplicador: Number(m.multiplicador) || 1 })),
    });
    setGuardando(false);
    setGuardado(ok);
    return ok;
  };
  // Se guarda solo al dejar de tocar algo (hooks/useAutoguardado.js).
  const autoguardado = useAutoguardado([f, recompensas, multiplicadores], guardar, {
    listo: !!f, borrador: 'niveles',
    restaurar: ([f2, r, m]) => { setF(f2); setRecompensas(r); setMultiplicadores(m); },
  });

  if (!f) return null;
  const set = (campo, valor) => { setGuardado(false); setF((p) => ({ ...p, [campo]: valor })); };
  const toggleEnLista = (campo, id) => set(campo, f[campo].includes(id) ? f[campo].filter((x) => x !== id) : [...f[campo], id]);

  const setRecompensa = (i, c, v) => { setGuardado(false); setRecompensas(recompensas.map((r, j) => (j === i ? { ...r, [c]: v } : r))); };
  const addRecompensa = () => { setGuardado(false); setRecompensas([...recompensas, { nivel: 5, rolId: '' }]); };
  // 2.8.5: varias recompensas de una vez: «cada N niveles, empezando en M, estos roles por orden».
  const aplicarLote = () => {
    if (!lote?.roles.length) return;
    const cada = Math.max(1, Number(lote.cada) || 1);
    const desde = Math.max(1, Number(lote.desde) || 1);
    const nuevas = lote.roles.map((rolId, k) => ({ nivel: desde + k * cada, rolId }));
    // Un rol que ya estaba se mueve a su nivel nuevo (sin repetirlo).
    const resto = recompensas.filter((r) => !lote.roles.includes(r.rolId));
    setGuardado(false);
    setRecompensas([...resto, ...nuevas].sort((a, b) => Number(a.nivel) - Number(b.nivel)));
    setLote(null);
  };
  const removeRecompensa = (i) => { setGuardado(false); setRecompensas(recompensas.filter((_, j) => j !== i)); };

  const setMulti = (i, c, v) => { setGuardado(false); setMultiplicadores(multiplicadores.map((m, j) => (j === i ? { ...m, [c]: v } : m))); };
  const addMulti = () => { setGuardado(false); setMultiplicadores([...multiplicadores, { rolId: '', multiplicador: 2 }]); };
  const removeMulti = (i) => { setGuardado(false); setMultiplicadores(multiplicadores.filter((_, j) => j !== i)); };

  // --- Catálogo de presets ---
  const toggleOculto = (id) => { setGuardadoCat(false); setOcultos((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id])); };
  const setCustomCampo = (i, c, v) => { setGuardadoCat(false); setCustom(custom.map((p, j) => (j === i ? { ...p, [c]: v } : p))); };
  const setCustomVarios = (i, cambios) => { setGuardadoCat(false); setCustom((lista) => lista.map((p, j) => (j === i ? { ...p, ...cambios } : p))); };
  const addCustom = () => { setGuardadoCat(false); setCustom([...custom, { id: `custom-${Date.now()}`, nombre: t('dashboard.niveles_v.catNewName'), colorAcento: '#5865F2', fondoColor: '#1e2030', colorSecundario: '#9b59b6', fondoTipo: 'degradado', fondoImagen: null, encuadre: null, premium: false, animado: false }]); };
  const removeCustom = (i) => { setGuardadoCat(false); setCustom(custom.filter((_, j) => j !== i)); };
  const guardarCatalogo = async () => {
    setGuardandoCat(true);
    const ok = await guardarCatalogoPresets({ ocultos, personalizados: custom });
    setGuardandoCat(false);
    setGuardadoCat(ok);
  };

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        {/* Orden (2.6.0): encender → cómo se gana XP (texto, voz, multiplicadores, exclusiones) →
            qué da subir (roles) → cómo se anuncia → cómo se ve la tarjeta → catálogo (propietarios). */}
        {/* Activar */}
        <div data-help="niveles-enable" className={card}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <EnVistazo titulo={t('dashboard.niveles_v.enable')} icono={TrendingUp} estado={f.nivelesActivo ? 'on' : 'off'} nivel={3} />
<h3 className="flex items-center gap-2 font-bold text-fg"><TrendingUp size={18} className="text-brand" /> {t('dashboard.niveles_v.enable')}</h3>
              <p className="mt-0.5 text-xs text-muted">{t('dashboard.niveles_v.enableDesc')}</p>
            </div>
            <Toggle checked={f.nivelesActivo} onChange={(v) => set('nivelesActivo', v)} />
          </div>
        </div>

        {/* Ganancia de XP */}
        <div data-help="niveles-xp" className={card}>
          <EnVistazo titulo={t('dashboard.niveles_v.gain')} icono={Gauge} resumen={`${f.xpMin}-${f.xpMax} XP · ${f.xpCooldownSeg} s`} />
<h3 className="mb-3 flex items-center gap-2 font-bold text-fg"><Gauge size={18} className="text-brand" /> {t('dashboard.niveles_v.gain')}</h3>
          <div className="flex flex-wrap items-end gap-4">
            <label className="text-xs font-semibold text-muted">{t('dashboard.niveles_v.xpMin')}<input type="number" min={0} value={f.xpMin} onChange={(e) => set('xpMin', Math.max(0, parseInt(e.target.value, 10) || 0))} className={`${numCls} mt-1 block`} /></label>
            <label className="text-xs font-semibold text-muted">{t('dashboard.niveles_v.xpMax')}<input type="number" min={0} value={f.xpMax} onChange={(e) => set('xpMax', Math.max(0, parseInt(e.target.value, 10) || 0))} className={`${numCls} mt-1 block`} /></label>
            <label className="text-xs font-semibold text-muted">{t('dashboard.niveles_v.cooldown')}<input type="number" min={0} value={f.xpCooldownSeg} onChange={(e) => set('xpCooldownSeg', Math.max(0, parseInt(e.target.value, 10) || 0))} className={`${numCls} mt-1 block`} /></label>
            <label className="text-xs font-semibold text-muted">{t('dashboard.niveles_v.difficulty')}<input type="number" min={0.1} max={5} step={0.1} value={f.dificultad} onChange={(e) => set('dificultad', parseFloat(e.target.value) || 1)} className={`${numCls} mt-1 block`} /></label>
          </div>
          <p className="mt-2 text-xs text-muted">{t('dashboard.niveles_v.difficultyHint')}</p>
          {/* 2.8.5: cuánto se tarda en subir con estos ajustes */}
          <div className="mt-3 rounded-2xl border border-line bg-bg p-3">
            <p className="text-xs font-bold text-fg">{t('dashboard.niveles_v.coste.titulo')}</p>
            {costeNivel(5, f) ? (
              <ul className="mt-1.5 grid gap-1 text-xs text-muted sm:grid-cols-2">
                {[5, 10, 20, 50].map((nv) => {
                  const c = costeNivel(nv, f);
                  return <li key={nv} className={nv === 5 || nv === 20 ? 'hidden sm:list-item' : undefined}>{t('dashboard.niveles_v.coste.linea', { nivel: nv, mensajes: cifraPanel(c.mensajes, i18n.language), tiempo: tiempoLegible(c.minutos) })}</li>;
                })}
              </ul>
            ) : <p className="mt-1 text-xs text-warning">{t('dashboard.niveles_v.coste.sinXp')}</p>}
            <p className="mt-1.5 text-[11px] text-muted">{t('dashboard.niveles_v.coste.nota')}</p>
          </div>
        </div>

        {/* XP por voz */}
        <div className={card}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <EnVistazo titulo={t('dashboard.niveles_v.voice')} icono={Mic} estado={f.xpVozActivo ? 'on' : 'off'} nivel={3} />
<h3 className="flex items-center gap-2 font-bold text-fg"><Mic size={18} className="text-brand" /> {t('dashboard.niveles_v.voice')}</h3>
              <p className="mt-0.5 text-xs text-muted">{t('dashboard.niveles_v.voiceDesc')}</p>
            </div>
            <Toggle checked={f.xpVozActivo} onChange={(v) => set('xpVozActivo', v)} />
          </div>
          {f.xpVozActivo && (
            <label className="mt-3 block text-xs font-semibold text-muted">{t('dashboard.niveles_v.voicePerMin')}
              <input type="number" min={0} value={f.xpVozPorMin} onChange={(e) => set('xpVozPorMin', Math.max(0, parseInt(e.target.value, 10) || 0))} className={`${numCls} mt-1 block`} />
            </label>
          )}
        </div>

        {/* Multiplicadores por rol */}
        <div className={card}>
          <div className="mb-1 flex items-center justify-between">
            <EnVistazo titulo={t('dashboard.niveles_v.multipliers')} icono={Zap} resumen={multiplicadores.length ? String(multiplicadores.length) : t('dashboard.vistazo.ninguno')} estado={multiplicadores.length ? 'on' : 'off'} nivel={2} />
<h3 className="flex items-center gap-2 font-bold text-fg"><Zap size={18} className="text-brand" /> {t('dashboard.niveles_v.multipliers')}</h3>
            <button onClick={addMulti} className="flex items-center gap-1 text-xs font-semibold text-brand hover:opacity-80"><Plus size={13} /> {t('dashboard.niveles_v.addMulti')}</button>
          </div>
          <p className="mb-3 text-xs text-muted">{t('dashboard.niveles_v.multipliersDesc')}</p>
          {multiplicadores.length === 0 ? (
            <p className="text-sm italic text-muted">{t('dashboard.niveles_v.noMulti')}</p>
          ) : (
            <div className="space-y-2">
              {multiplicadores.map((m, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select value={m.rolId} onChange={(e) => setMulti(i, 'rolId', e.target.value)} className={`${inputCls} flex-1`}>
                    <option value="">{t('dashboard.niveles_v.pickRole')}</option>
                    {roles.map((rol) => <option key={rol.id} value={rol.id}>{rol.nombre}</option>)}
                  </select>
                  <span className="text-sm font-bold text-muted">×</span>
                  <input type="number" min={0} step={0.5} value={m.multiplicador} onChange={(e) => setMulti(i, 'multiplicador', parseFloat(e.target.value) || 1)} className="w-20 rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-brand" />
                  <button onClick={() => removeMulti(i)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line text-muted hover:border-danger/40 hover:text-danger"><X size={14} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Exclusiones */}
        <div className={card}>
          <EnVistazo titulo={t('dashboard.niveles_v.exclusions')} icono={Ban} />
<h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><Ban size={18} className="text-brand" /> {t('dashboard.niveles_v.exclusions')}</h3>
          <p className="mb-3 text-xs text-muted">{t('dashboard.niveles_v.exclusionsDesc')}</p>
          {/* 2.9.9: en el móvil, todos los canales y roles en chips ocupaban media pantalla: van tras un botón */}
          <button type="button" onClick={() => setVerExclusiones((v) => !v)} aria-expanded={verExclusiones}
            className="sk-foco mb-3 flex w-full items-center justify-between gap-2 rounded-2xl border border-line bg-bg px-3 py-2.5 text-left text-sm sm:hidden">
            <span className="min-w-0 text-fg">{t('dashboard.niveles_v.exclResumen', { canales: f.canalesSinXp.length, roles: f.rolesSinXp.length })}</span>
            <span className="shrink-0 font-semibold text-brand">{verExclusiones ? t('dashboard.niveles_v.exclOcultar') : t('dashboard.niveles_v.exclCambiar')}</span>
          </button>
          <div className={verExclusiones ? '' : 'hidden sm:block'}>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{t('dashboard.niveles_v.noXpChannels')}</p>
          <Chips items={canales} seleccion={f.canalesSinXp} onToggle={(id) => toggleEnLista('canalesSinXp', id)} prefijo="#" />
          <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-muted">{t('dashboard.niveles_v.noXpRoles')}</p>
          <Chips items={roles} seleccion={f.rolesSinXp} onToggle={(id) => toggleEnLista('rolesSinXp', id)} />
          </div>
        </div>

        {/* Recompensas */}
        <div data-help="niveles-recompensas" className={card}>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <EnVistazo titulo={t('dashboard.niveles_v.rewards')} icono={Trophy} resumen={recompensas.length ? String(recompensas.length) : t('dashboard.vistazo.ninguno')} estado={recompensas.length ? 'on' : 'off'} nivel={2} />
<h3 className="flex items-center gap-2 font-bold text-fg"><Trophy size={18} className="text-brand" /> {t('dashboard.niveles_v.rewards')}</h3>
            <div className="flex flex-wrap items-center gap-3 whitespace-nowrap">
              <button type="button" onClick={() => setLote(lote ? null : { cada: 5, desde: 5, roles: [] })} aria-expanded={!!lote} className="flex items-center gap-1 text-xs font-semibold text-muted hover:text-fg"><Layers size={13} /> {t('dashboard.niveles_v.lote.boton')}</button>
              <button onClick={addRecompensa} className="flex items-center gap-1 text-xs font-semibold text-brand hover:opacity-80"><Plus size={13} /> {t('dashboard.niveles_v.addReward')}</button>
            </div>
          </div>
          {lote && (
            <div className="mb-3 space-y-3 rounded-2xl border border-brand/40 bg-bg p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm text-fg">
                {t('dashboard.niveles_v.lote.cada')}
                <input type="number" min={1} max={100} value={lote.cada} onChange={(e) => setLote({ ...lote, cada: e.target.value })} aria-label={t('dashboard.niveles_v.lote.cadaAria')} className="w-16 rounded-xl border border-line bg-card px-2 py-1.5 text-sm text-fg outline-none focus:border-brand" />
                {t('dashboard.niveles_v.lote.desde')}
                <input type="number" min={1} max={1000} value={lote.desde} onChange={(e) => setLote({ ...lote, desde: e.target.value })} aria-label={t('dashboard.niveles_v.lote.desdeAria')} className="w-16 rounded-xl border border-line bg-card px-2 py-1.5 text-sm text-fg outline-none focus:border-brand" />
              </div>
              <p className="text-xs text-muted">{t('dashboard.niveles_v.lote.elige')}</p>
              <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                {roles.map((rol) => {
                  const k = lote.roles.indexOf(rol.id);
                  return (
                    <button key={rol.id} type="button" aria-pressed={k >= 0} onClick={() => setLote({ ...lote, roles: k >= 0 ? lote.roles.filter((x) => x !== rol.id) : [...lote.roles, rol.id] })}
                      className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${k >= 0 ? 'sk-chip-activo' : 'border-line bg-card text-muted hover:text-fg'}`}>
                      {k >= 0 && <span className="mr-1 text-xs">{t('dashboard.niveles_v.lote.nivelN', { n: Math.max(1, Number(lote.desde) || 1) + k * Math.max(1, Number(lote.cada) || 1) })}</span>}{rol.nombre}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={aplicarLote} disabled={!lote.roles.length} className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-bold text-on-brand disabled:opacity-50">{t('dashboard.niveles_v.lote.aplicar', { count: lote.roles.length })}</button>
                <button type="button" onClick={() => setLote(null)} className="rounded-xl px-3 py-2 text-sm text-muted hover:text-fg">{t('dashboard.editar.cancel')}</button>
              </div>
            </div>
          )}
          <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-line bg-bg p-3">
            <div><p className="text-sm font-semibold text-fg">{t('dashboard.niveles_v.cumulative')}</p><p className="text-xs text-muted">{t('dashboard.niveles_v.cumulativeDesc')}</p></div>
            <Toggle checked={f.recompensaAcumulativa} onChange={(v) => set('recompensaAcumulativa', v)} />
          </div>
          {recompensas.length === 0 ? (
            <p className="text-sm italic text-muted">{t('dashboard.niveles_v.noRewards')}</p>
          ) : (
            <div className="space-y-2">
              {recompensas.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-xs text-muted">{t('dashboard.niveles_v.level')}</span>
                  <input type="number" min={1} value={r.nivel} onChange={(e) => setRecompensa(i, 'nivel', Math.max(1, parseInt(e.target.value, 10) || 1))} className="w-20 rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-brand" />
                  <span className="text-xs text-muted">→</span>
                  <select value={r.rolId} onChange={(e) => setRecompensa(i, 'rolId', e.target.value)} className={`${inputCls} flex-1`}>
                    <option value="">{t('dashboard.niveles_v.pickRole')}</option>
                    {roles.map((rol) => <option key={rol.id} value={rol.id}>{rol.nombre}</option>)}
                  </select>
                  <button onClick={() => removeRecompensa(i)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line text-muted hover:border-danger/40 hover:text-danger"><X size={14} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Anuncios */}
        <div data-help="niveles-anuncios" className={card}>
          <EnVistazo titulo={t('dashboard.niveles_v.announce')} icono={Megaphone} resumen={t(`dashboard.niveles_v.announce_${f.anuncioTipo}`)} estado={f.anuncioTipo === 'off' ? 'off' : 'on'} />
<h3 className="mb-3 flex items-center gap-2 font-bold text-fg"><Megaphone size={18} className="text-brand" /> {t('dashboard.niveles_v.announce')}</h3>
          <div className="mb-3 grid grid-cols-3 gap-2">
            {ANUNCIOS.map((a) => (
              <button key={a} onClick={() => set('anuncioTipo', a)} className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${f.anuncioTipo === a ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}>{t(`dashboard.niveles_v.announce_${a}`)}</button>
            ))}
          </div>
          {f.anuncioTipo === 'canal' && (
            <select value={f.canalNivelesId} onChange={(e) => set('canalNivelesId', e.target.value)} className={`${inputCls} mb-3`}>
              <option value="">{t('dashboard.niveles_v.sameChannel')}</option>
              {canales.map((c) => <option key={c.id} value={c.id}>#{c.nombre}</option>)}
              <OpcionCrear tipo="canal" />
            </select>
          )}
          {f.anuncioTipo !== 'off' && (
            <>
              <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.niveles_v.message')}</label>
              <input value={f.mensajeSubida} onChange={(e) => set('mensajeSubida', e.target.value)} className={inputCls} />
              <p className="mt-1.5 text-xs text-muted">{t('dashboard.niveles_v.placeholders')}</p>
              <VistaDiscord className="mt-3" texto={f.mensajeSubida || t('dashboard.niveles_v.defaultMessage')} variables={{ mention: '@Alex', user: 'Alex', level: 5 }} />
            </>
          )}
        </div>

        {/* Tarjeta de rango */}
        <div className={card}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <EnVistazo titulo={t('dashboard.niveles_v.cardTitle')} icono={Image} estado={f.tarjetaActiva ? 'on' : 'off'} nivel={3} />
<h3 className="flex items-center gap-2 font-bold text-fg"><Image size={18} className="text-brand" /> {t('dashboard.niveles_v.cardTitle')}</h3>
              <p className="mt-0.5 text-xs text-muted">{t('dashboard.niveles_v.cardDesc')}</p>
            </div>
            <Toggle checked={f.tarjetaActiva} onChange={(v) => set('tarjetaActiva', v)} />
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!seGuardaSolo(autoguardado) && (
            <button onClick={guardar} disabled={guardando} className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:opacity-50">
              <Save size={16} /> {guardando ? t('dashboard.niveles_v.saving') : t('dashboard.niveles_v.save')}
            </button>
          )}
          <EstadoAutoguardado estado={autoguardado} />
          {guardado && <span className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.niveles_v.saved')}</span>}
        </div>

        {/* Catálogo de diseños (presets): global, solo para los propietarios del bot */}
        {esPropietario && <div className={card}>
          <div className="mb-1 flex items-center justify-between">
            <EnVistazo titulo={t('dashboard.niveles_v.catTitle')} icono={Palette} nivel={2} />
<h3 className="flex items-center gap-2 font-bold text-fg"><Palette size={18} className="text-brand" /> {t('dashboard.niveles_v.catTitle')}</h3>
            <button onClick={addCustom} className="flex items-center gap-1 text-xs font-semibold text-brand hover:opacity-80"><Plus size={13} /> {t('dashboard.niveles_v.catAdd')}</button>
          </div>
          <p className="mb-3 text-xs text-muted">{t('dashboard.niveles_v.catDesc')}</p>

          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{t('dashboard.niveles_v.catFactory')}</p>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {PRESETS_TARJETA.map((p) => {
              const oculto = ocultos.includes(p.id);
              return (
                <div key={p.id} className={`overflow-hidden rounded-xl border bg-bg ${oculto ? 'border-line opacity-50' : 'border-brand/40'}`}>
                  <div className="relative h-12" style={{ background: p.swatch || `linear-gradient(135deg, ${p.fondoColor}, ${p.colorSecundario})` }}>
                    {p.animado && <span className="absolute right-1 top-1 rounded bg-black/55 px-1 text-[9px] font-bold text-white">✨ GIF</span>}
                  </div>
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                    <span className="truncate text-xs font-semibold text-fg">{p.nombre}</span>
                    <button onClick={() => toggleOculto(p.id)} title={oculto ? t('dashboard.niveles_v.catShow') : t('dashboard.niveles_v.catHide')} className="shrink-0 text-muted hover:text-fg">
                      {oculto ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{t('dashboard.niveles_v.catCustom')}</p>
          {custom.length === 0 ? (
            <p className="text-sm italic text-muted">{t('dashboard.niveles_v.catNone')}</p>
          ) : (
            <div className="space-y-3">
              {custom.map((p, i) => (
                <div key={p.id || i} className="rounded-2xl border border-line bg-bg p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <input value={p.nombre} onChange={(e) => setCustomCampo(i, 'nombre', e.target.value)} placeholder={t('dashboard.niveles_v.catName')} className={`${inputCls} flex-1`} />
                    <button onClick={() => removeCustom(i)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line text-muted hover:border-danger/40 hover:text-danger"><X size={14} /></button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">{t('dashboard.niveles_v.catAccent')} <input type="color" value={p.colorAcento} onChange={(e) => setCustomCampo(i, 'colorAcento', e.target.value)} className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent" /></label>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">{t('dashboard.niveles_v.catBg')} <input type="color" value={p.fondoColor} onChange={(e) => setCustomCampo(i, 'fondoColor', e.target.value)} className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent" /></label>
                    {p.fondoTipo === 'degradado' && <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">{t('dashboard.niveles_v.catSecondary')} <input type="color" value={p.colorSecundario} onChange={(e) => setCustomCampo(i, 'colorSecundario', e.target.value)} className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent" /></label>}
                    <select value={p.fondoTipo} onChange={(e) => setCustomCampo(i, 'fondoTipo', e.target.value)} className="rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-brand" style={{ width: '150px' }}>
                      <option value="degradado">{t('dashboard.niveles_v.catGradient')}</option>
                      <option value="color">{t('dashboard.niveles_v.catSolid')}</option>
                      <option value="imagen">{t('dashboard.niveles_v.catImage')}</option>
                    </select>
                    <label className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-muted" title={t('dashboard.niveles_v.catAnimatedHelp')}>
                      <Sparkles size={13} className="text-brand" /> {t('dashboard.niveles_v.catAnimated')} <Toggle checked={!!p.animado} onChange={(v) => setCustomCampo(i, 'animado', v)} />
                    </label>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-muted" title={t('dashboard.niveles_v.catPremiumHelp')}>
                      <Info size={13} className="text-brand" /> {t('dashboard.niveles_v.catPremium')} <Toggle checked={!!p.premium} onChange={(v) => setCustomCampo(i, 'premium', v)} />
                    </label>
                  </div>
                  <FondoDiseno p={p} onCambiar={(cambios) => setCustomVarios(i, cambios)} subirImagen={subirImagen} />
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 flex items-center gap-3">
            <button onClick={guardarCatalogo} disabled={guardandoCat} className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:opacity-50">
              <Save size={16} /> {guardandoCat ? t('dashboard.niveles_v.catSaving') : t('dashboard.niveles_v.catSave')}
            </button>
            {guardadoCat && <span className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.niveles_v.catSaved')}</span>}
          </div>
        </div>}
      </div>

      {/* Ranking */}
      <div data-help="niveles-ranking" className={`${card} h-fit`}>
        <EnVistazo titulo={t('dashboard.niveles_v.ranking')} icono={Trophy} />
<h3 className="mb-3 flex items-center gap-2 font-bold text-fg"><Trophy size={18} className="text-amber-400" /> {t('dashboard.niveles_v.ranking')}</h3>
        {ranking.length === 0 ? (
          <p className="py-4 text-center text-sm italic text-muted">{t('dashboard.niveles_v.noRanking')}</p>
        ) : (
          <div className="space-y-2">
            {/* 2.9.5: los 10 primeros y «Ver más» (con 34 personas eran 1.900 px en el móvil). */}
            {ranking.slice(0, verRanking).map((u) => (
              <motion.div key={u.userId} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2">
                <span className={`w-6 text-center text-sm font-extrabold ${u.posicion <= 3 ? 'text-amber-400' : 'text-muted'}`}>{u.posicion}</span>
                <Avatar src={u.avatar} name={u.nombre} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-fg">{u.nombre}</p>
                  <p className="text-[11px] text-muted">{Number(u.xp || 0).toLocaleString(i18n.language)} XP</p>
                </div>
                <span className="rounded-full border border-line bg-card px-2.5 py-0.5 text-xs font-bold text-brand">{t('dashboard.niveles_v.lvl', { n: u.nivel })}</span>
              </motion.div>
            ))}
            {ranking.length > verRanking && (
              <button type="button" onClick={() => setVerRanking((n) => n + 10)}
                className="sk-foco w-full rounded-xl border border-line bg-bg px-3 py-2.5 text-sm font-semibold text-fg hover:border-brand">
                {t('dashboard.niveles_v.verMasRanking', { n: Math.min(10, ranking.length - verRanking) })}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
