// Seguridad · Verificación de entrada — puerta de entrada al servidor. Tres modos:
//  - Un clic: botón que concede el rol.
//  - Captcha: el usuario resuelve un código de imagen.
//  - Doble bienvenida (Pro): reparte a cada nuevo entre dos versiones de
//    bienvenida y mide cuál retiene mejor (motor embudoAB del backend).
// El mensaje del panel es totalmente personalizable en los tres modos: embed
// (color, imagen, GIF, campos…) y el botón (texto y color); en la doble
// bienvenida, además, un texto encima (`embudoAB.panel`). «#canal» sale como enlace.
import {useState, useRef } from 'react';
import Plegable from '../Plegable';
import { useTranslation } from 'react-i18next';
import { Toggle } from '../../ui/primitives';
import { ShieldCheck, Save, Check, Info, Send, MousePointerClick, Puzzle, Users, Crown, Lock, FileText, LayoutTemplate, BarChart3, AlertTriangle } from 'lucide-react';
import EmbedBuilder from './EmbedBuilder';
import EditorBoton from '../EditorBoton';
import TextareaCanales from '../TextareaCanales';
import { EMBED_VACIO } from './embedDefaults';
import { useAutoguardado } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { useDesdeServidor } from '../../../hooks/useDesdeServidor';
import PreguntasEntrada from './PreguntasEntrada';
import CierreServidor from './CierreServidor';
import AprobacionEntrada from './AprobacionEntrada';
import OpcionesEntrada from './OpcionesEntrada';
import RegistroVerificaciones from './RegistroVerificaciones';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none';

const VERIF_DEF = {
  activo: false, canalId: null, rolVerificadoId: null, modo: 'boton',
  titulo: '🔒 Verification', descripcion: 'Click the button to verify and access the server.',
  textoBoton: '✅ Verify me', estiloBoton: 'verde', embed: null,
};
const AB_DEF = {
  activo: false, entrega: 'panel', canalId: null, rolVerificadoId: null,
  varianteA: { titulo: '📋 Welcome — Read the rules', reglas: '', captcha: true, textoBoton: '✅ Accept and enter' },
  varianteB: { titulo: '👋 Welcome!', descripcion: '', color: '#5865F2', reglas: '', textoBoton: '🎉 Join' },
  // Mensaje del panel público (texto, embed y botón «Empezar»). Embed vacío = el de siempre.
  panel: { contenido: '', embed: null, textoBoton: '', estiloBoton: 'verde' },
};

function Select({ items, value, onChange, placeholder }) {
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value || null)} className={input + ' max-w-xs'}>
      <option value="">{placeholder}</option>
      {items.map((it) => <option key={it.id} value={it.id}>{it.nombre}</option>)}
    </select>
  );
}

// Tarjeta de un modo (Un clic / Captcha / Doble bienvenida).
function ModoCard({ activo, onClick, icon: Icon, titulo, desc, premium, bloqueado }) {
  return (
    <button type="button" onClick={onClick}
      className={`relative flex items-start gap-2 rounded-2xl border p-3 text-left transition-colors ${activo ? 'border-brand bg-brand/10' : 'border-line bg-bg hover:border-brand/50'}`}>
      <Icon size={18} className="mt-0.5 text-brand" />
      <span><span className="block font-semibold text-fg">{titulo}</span><span className="text-xs text-muted">{desc}</span></span>
      {premium && <Crown size={14} className={`absolute right-2 top-2 ${bloqueado ? 'text-amber-400' : 'text-amber-400/70'}`} />}
    </button>
  );
}

// Tarjeta de entrega del A/B (panel / MD / ambos).
function OpcionEntrega({ activo, onClick, icon: Icon, titulo, desc }) {
  return (
    <button type="button" onClick={onClick}
      className={`flex items-start gap-2 rounded-2xl border p-3 text-left transition-colors ${activo ? 'border-brand bg-brand/10' : 'border-line bg-bg hover:border-brand/50'}`}>
      <Icon size={18} className="mt-0.5 text-brand" />
      <span><span className="block font-semibold text-fg">{titulo}</span><span className="text-xs text-muted">{desc}</span></span>
    </button>
  );
}

export default function VerificacionView({ dash }) {
  const { t } = useTranslation();
  const {
    roles, canales, configServidor, esPremium, setActiveTab, subirImagen,
    guardarVerificacion, publicarVerificacion, guardarEmbudo, publicarEmbudo,
    presetsAnuncio, guardarPresetAnuncio,
  } = dash;

  const [modo, setModo] = useState('boton'); // 'boton' | 'captcha' | 'ab'
  const [v, setV] = useState(VERIF_DEF);
  const [e, setE] = useState(AB_DEF);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [pub, setPub] = useState('');
  // ¿Se ha tocado el mensaje del panel desde la última vez que se publicó? Los
  // cambios no se ven en Discord hasta pulsar «Publicar panel».
  const [sinPublicar, setSinPublicar] = useState(false);
  const modoInit = useRef(false); // el modo se elige una vez; guardar no debe cambiarlo

  useDesdeServidor(configServidor, () => {
    if (!configServidor) return;
    const vv = { ...VERIF_DEF, ...(configServidor.verificacion || {}) };
    setV(vv);
    const ab = configServidor.embudoAB || {};
    setE({
      ...AB_DEF, ...ab,
      varianteA: { ...AB_DEF.varianteA, ...(ab.varianteA || {}) },
      varianteB: { ...AB_DEF.varianteB, ...(ab.varianteB || {}) },
      panel: { ...AB_DEF.panel, ...(ab.panel || {}), textoBoton: (ab.panel && ab.panel.textoBoton) || '' },
    });
    // Modo inicial SOLO la primera vez: si la Doble bienvenida está activa,
    // arrancamos ahí. Después lo controla el usuario (guardar no lo cambia).
    if (!modoInit.current) {
      modoInit.current = true;
      setModo(ab.activo ? 'ab' : (vv.modo === 'captcha' ? 'captcha' : 'boton'));
    }
  });

  // Solo un modo encendido a la vez (el servidor apaga el otro al guardar): aquí también,
  // al momento, porque la respuesta del guardado no se copia (hooks/useDesdeServidor.js).
  const setVerif = (k, val) => { setGuardado(false); setV((prev) => ({ ...prev, [k]: val })); };
  const setAB = (k, val) => { setGuardado(false); setE((prev) => ({ ...prev, [k]: val })); };
  const setA = (k, val) => { setGuardado(false); setE((prev) => ({ ...prev, varianteA: { ...prev.varianteA, [k]: val } })); };
  const setB = (k, val) => { setGuardado(false); setE((prev) => ({ ...prev, varianteB: { ...prev.varianteB, [k]: val } })); };
  // Lo que se ve en el mensaje publicado (hay que volver a publicarlo).
  const setVerifPanel = (k, val) => { setSinPublicar(true); setVerif(k, val); };
  const setPanel = (k, val) => { setGuardado(false); setSinPublicar(true); setE((prev) => ({ ...prev, panel: { ...prev.panel, [k]: val } })); };

  // Elegir modo. Un clic / Captcha guardan también el `modo` de verificación.
  const elegirModo = (m) => {
    setGuardado(false); setPub(''); setSinPublicar(false); setModo(m);
    if (m === 'boton' || m === 'captcha') setV((prev) => ({ ...prev, modo: m }));
  };

  const esAB = modo === 'ab';

  const guardar = async () => {
    setGuardando(true);
    const ok = esAB ? await guardarEmbudo(e) : await guardarVerificacion(v);
    setGuardando(false);
    setGuardado(ok);
    return ok;
  };
  // Se guarda solo al dejar de tocar algo (hooks/useAutoguardado.js).
  const autoguardado = useAutoguardado([v, e], guardar, { listo: !!configServidor, borrador: 'verificacion', restaurar: ([v2, e2]) => { setV(v2); setE(e2); } });
  // Antes de publicar se guarda lo que se ve (si no, saldría la versión anterior).
  const publicar = async () => {
    setPub('...');
    if (!(await guardar())) { setPub(`error:${t('dashboard.verif_v.saveFail')}`); return; }
    const r = esAB ? await publicarEmbudo() : await publicarVerificacion();
    setPub(r.error ? `error:${r.error}` : 'ok');
    if (!r.error) setSinPublicar(false);
  };

  const entregaConPanel = e.entrega === 'panel' || e.entrega === 'ambos';
  const abBloqueado = esAB && !esPremium;
  // El panel de la doble bienvenida sin embed propio: se enseña el de siempre para editarlo.
  const embedPanel = e.panel.embed || { ...EMBED_VACIO, titulo: t('dashboard.dobleBienv.panelDefTitle'), descripcion: t('dashboard.dobleBienv.panelDefDesc'), color: e.varianteB.color || '#5865F2' };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.verif_v.intro')}</p>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{esAB ? t('dashboard.dobleBienv.note') : t('dashboard.verif_v.note')}</p>
      </div>

      {/* Selector de modo */}
      <div data-help="verif-modo" className={card}>
        <p className="mb-2 text-sm font-semibold text-fg">{t('dashboard.verif_v.mode')}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <ModoCard activo={modo === 'boton'} onClick={() => elegirModo('boton')} icon={MousePointerClick}
            titulo={t('dashboard.verif_v.modeButton')} desc={t('dashboard.verif_v.modeButtonDesc')} />
          <ModoCard activo={modo === 'captcha'} onClick={() => elegirModo('captcha')} icon={Puzzle}
            titulo={t('dashboard.verif_v.modeCaptcha')} desc={t('dashboard.verif_v.modeCaptchaDesc')} />
          <ModoCard activo={modo === 'ab'} onClick={() => elegirModo('ab')} icon={Users}
            titulo={t('dashboard.verif_v.modeAb')} desc={t('dashboard.verif_v.modeAbDesc')} premium bloqueado={abBloqueado} />
        </div>
        <p className="mt-2 text-xs text-muted">{t('dashboard.verif_v.modeExclusive')}</p>
      </div>

      {/* ─────────── DOBLE BIENVENIDA bloqueada (Free) ─────────── */}
      {abBloqueado && (
        <div className="relative">
          <div className="pointer-events-none select-none opacity-40 blur-[3px]">
            <div className={card}><div className="h-20" /></div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">{[1, 2].map((i) => <div key={i} className={card}><div className="h-44" /></div>)}</div>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-brand text-on-brand"><Lock size={26} /></span>
            <h3 className="text-lg font-bold text-fg">{t('dashboard.dobleBienv.lockTitle')}</h3>
            <p className="max-w-md text-sm text-muted">{t('dashboard.dobleBienv.lockDesc')}</p>
            <button type="button" onClick={() => setActiveTab('cuenta-plan')}
              className="mt-1 flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-transform hover:scale-[1.02]">
              <Crown size={16} /> {t('dashboard.dobleBienv.lockCta')}
            </button>
          </div>
        </div>
      )}

      {/* ─────────── MODOS UN CLIC / CAPTCHA ─────────── */}
      {!esAB && (
        <>
          <div className={card}>
            <div data-help="verif-enable" className="flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 font-bold text-fg"><ShieldCheck size={18} className="text-brand" /> {t('dashboard.verif_v.enable')}</h3>
              <Toggle checked={v.activo} onChange={(val) => { setVerif('activo', val); if (val) setE((prev) => ({ ...prev, activo: false })); }} />
            </div>

            <div data-help="verif-campos" className="mt-4 space-y-4 border-t border-line pt-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.verif_v.role')}</span>
                <Select items={roles} value={v.rolVerificadoId} onChange={(val) => setVerif('rolVerificadoId', val)} placeholder={t('dashboard.verif_v.rolePh')} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.verif_v.channel')}</span>
                <Select items={canales} value={v.canalId} onChange={(val) => setVerif('canalId', val)} placeholder={t('dashboard.verif_v.channelPh')} />
              </label>
            </div>
          </div>

          {/* Mensaje del panel: embed personalizable */}
          <div className={card}>
            <h3 className="flex items-center gap-2 font-bold text-fg"><LayoutTemplate size={18} className="text-brand" /> {t('dashboard.verif_v.embedTitle')}</h3>
            <p className="mt-1 text-xs text-muted">{t('dashboard.verif_v.embedDesc')}</p>
            <div className="mt-4 border-t border-line pt-4">
              <EmbedBuilder value={v.embed || EMBED_VACIO} onChange={(emb) => setVerifPanel('embed', emb)} subirImagen={subirImagen} presets={presetsAnuncio} onGuardarPreset={(p) => guardarPresetAnuncio({ ...p, contenido: '' })}
                canales={canales} botones={[{ texto: v.textoBoton || t('dashboard.verif_v.defButton'), estilo: v.estiloBoton }]} />
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <EditorBoton texto={v.textoBoton} estilo={v.estiloBoton} onTexto={(val) => setVerifPanel('textoBoton', val)} onEstilo={(val) => setVerifPanel('estiloBoton', val)} placeholder={t('dashboard.verif_v.defButton')} />
            </div>
          </div>
        </>
      )}

      {/* ─────────── MODO DOBLE BIENVENIDA (Pro, desbloqueado) ─────────── */}
      {esAB && !abBloqueado && (
        <>
          <div className={card}>
            <div className="flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 font-bold text-fg"><Users size={18} className="text-brand" /> {t('dashboard.dobleBienv.enable')}</h3>
              <Toggle checked={e.activo} onChange={(val) => { setAB('activo', val); if (val) setV((prev) => ({ ...prev, activo: false })); }} />
            </div>

            <div className="mt-4 space-y-4 border-t border-line pt-4">
              <div>
                <p className="mb-2 text-sm font-semibold text-fg">{t('dashboard.dobleBienv.delivery')}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <OpcionEntrega activo={e.entrega === 'panel'} onClick={() => setAB('entrega', 'panel')} icon={MousePointerClick} titulo={t('dashboard.dobleBienv.deliveryPanel')} desc={t('dashboard.dobleBienv.deliveryPanelDesc')} />
                  <OpcionEntrega activo={e.entrega === 'md'} onClick={() => setAB('entrega', 'md')} icon={Send} titulo={t('dashboard.dobleBienv.deliveryMd')} desc={t('dashboard.dobleBienv.deliveryMdDesc')} />
                  <OpcionEntrega activo={e.entrega === 'ambos'} onClick={() => setAB('entrega', 'ambos')} icon={LayoutTemplate} titulo={t('dashboard.dobleBienv.deliveryBoth')} desc={t('dashboard.dobleBienv.deliveryBothDesc')} />
                </div>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.role')}</span>
                <Select items={roles} value={e.rolVerificadoId} onChange={(val) => setAB('rolVerificadoId', val)} placeholder={t('dashboard.dobleBienv.rolePh')} />
              </label>
              {entregaConPanel && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.channel')}</span>
                  <Select items={canales} value={e.canalId} onChange={(val) => setAB('canalId', val)} placeholder={t('dashboard.dobleBienv.channelPh')} />
                </label>
              )}
            </div>
          </div>

          {/* Mensaje del panel público (texto, embed con imágenes/GIF y botón) */}
          {entregaConPanel && (
            <div data-help="ab-panel" className={card}>
              <h3 className="flex items-center gap-2 font-bold text-fg"><LayoutTemplate size={18} className="text-brand" /> {t('dashboard.dobleBienv.panelTitle')}</h3>
              <p className="mt-1 text-xs text-muted">{t('dashboard.dobleBienv.panelDesc')}</p>
              <div className="mt-4 space-y-4 border-t border-line pt-4">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.panelText')}</span>
                  <TextareaCanales canales={canales} value={e.panel.contenido} onChange={(ev) => setPanel('contenido', ev.target.value)} onValor={(val) => setPanel('contenido', val)}
                    rows={2} className={input} maxLength={2000} placeholder={t('dashboard.dobleBienv.panelTextPh')} />
                </label>
                <EmbedBuilder value={embedPanel} onChange={(emb) => setPanel('embed', emb)} subirImagen={subirImagen} presets={presetsAnuncio} onGuardarPreset={(p) => guardarPresetAnuncio({ ...p, contenido: '' })}
                  canales={canales} texto={e.panel.contenido} botones={[{ texto: e.panel.textoBoton || t('dashboard.dobleBienv.panelDefButton'), estilo: e.panel.estiloBoton }]} />
                <div className="border-t border-line pt-4">
                  <EditorBoton texto={e.panel.textoBoton} estilo={e.panel.estiloBoton} onTexto={(val) => setPanel('textoBoton', val)} onEstilo={(val) => setPanel('estiloBoton', val)} placeholder={t('dashboard.dobleBienv.panelDefButton')} />
                </div>
              </div>
            </div>
          )}

          {/* Las dos versiones */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Versión A */}
            <div className={card}>
              <h3 className="flex items-center gap-2 font-bold text-fg">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-brand text-sm font-extrabold text-on-brand">A</span>
                <FileText size={16} className="text-brand" /> {t('dashboard.dobleBienv.variantA')}
              </h3>
              <p className="mt-1 text-xs text-muted">{t('dashboard.dobleBienv.variantADesc')}</p>
              <div className="mt-4 space-y-4 border-t border-line pt-4">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.title')}</span>
                  <input value={e.varianteA.titulo} onChange={(ev) => setA('titulo', ev.target.value)} className={input} maxLength={256} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.rules')}</span>
                  <textarea value={e.varianteA.reglas} onChange={(ev) => setA('reglas', ev.target.value)} rows={5} className={input} maxLength={2000} />
                </label>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-fg">{t('dashboard.dobleBienv.captcha')}<span className="block text-xs font-normal text-muted">{t('dashboard.dobleBienv.captchaDesc')}</span></span>
                  <Toggle checked={e.varianteA.captcha} onChange={(val) => setA('captcha', val)} />
                </div>
                {!e.varianteA.captcha && (
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.buttonText')}</span>
                    <input value={e.varianteA.textoBoton} onChange={(ev) => setA('textoBoton', ev.target.value)} className={input + ' max-w-xs'} maxLength={80} />
                  </label>
                )}
              </div>
            </div>

            {/* Versión B */}
            <div className={card}>
              <h3 className="flex items-center gap-2 font-bold text-fg">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-brand text-sm font-extrabold text-on-brand">B</span>
                <LayoutTemplate size={16} className="text-brand" /> {t('dashboard.dobleBienv.variantB')}
              </h3>
              <p className="mt-1 text-xs text-muted">{t('dashboard.dobleBienv.variantBDesc')}</p>
              <div className="mt-4 space-y-4 border-t border-line pt-4">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.title')}</span>
                  <input value={e.varianteB.titulo} onChange={(ev) => setB('titulo', ev.target.value)} className={input} maxLength={256} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.desc')}</span>
                  <textarea value={e.varianteB.descripcion} onChange={(ev) => setB('descripcion', ev.target.value)} rows={2} className={input} maxLength={2000} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.rules')}</span>
                  <textarea value={e.varianteB.reglas} onChange={(ev) => setB('reglas', ev.target.value)} rows={3} className={input} maxLength={2000} />
                </label>
                <label className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-fg">{t('dashboard.dobleBienv.color')}</span>
                  <input type="color" value={e.varianteB.color} onChange={(ev) => setB('color', ev.target.value)} className="h-9 w-14 cursor-pointer rounded-lg border border-line bg-bg" />
                  <span className="text-xs text-muted">{e.varianteB.color}</span>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.dobleBienv.buttonText')}</span>
                  <input value={e.varianteB.textoBoton} onChange={(ev) => setB('textoBoton', ev.target.value)} className={input + ' max-w-xs'} maxLength={80} />
                </label>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Una sola verificación: preguntas que dan roles y servidor cerrado sin el rol de acceso (1.9.12) */}
      {!abBloqueado && (
        <Plegable id="verif-mas" emoji="🧩" titulo={t('dashboard.plegable.verifTit')} sub={t('dashboard.plegable.verifSub')}>
          <PreguntasEntrada dash={dash} rolAccesoId={esAB ? e.rolVerificadoId : v.rolVerificadoId} />
          <AprobacionEntrada dash={dash} rolAccesoId={esAB ? e.rolVerificadoId : v.rolVerificadoId} />
          {/* Requisitos, normas, captcha, al verificarse, quien no se verifica y canal del registro (1.9.15) */}
          <OpcionesEntrada dash={dash} modo={modo} rolAccesoId={esAB ? e.rolVerificadoId : v.rolVerificadoId} />
          <CierreServidor dash={dash} />
          <RegistroVerificaciones dash={dash} />
        </Plegable>
      )}

      {/* Cambios en el mensaje del panel que aún no están en Discord */}
      {!abBloqueado && sinPublicar && (!esAB || entregaConPanel) && (
        <div role="status" className="flex items-start gap-2.5 rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
          <p className="text-sm text-fg">{t('dashboard.verif_v.unpublished')}</p>
        </div>
      )}

      {/* ─────────── ACCIONES ─────────── */}
      {!abBloqueado && (
        <div data-help="verif-acciones" className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={guardar} disabled={guardando || !configServidor}
            className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-white shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
            <Save size={16} /> {guardando ? t('dashboard.verif_v.saving') : t('dashboard.verif_v.save')}
          </button>
          <EstadoAutoguardado estado={autoguardado} />
          <button type="button" onClick={publicar}
            disabled={!configServidor || (esAB ? (entregaConPanel && !e.canalId) : !v.canalId)}
            className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-5 py-2.5 text-sm font-bold text-fg transition-colors hover:border-brand disabled:cursor-not-allowed disabled:opacity-50">
            <Send size={16} /> {t('dashboard.verif_v.publish')}
          </button>
          {esAB && (
            <button type="button" onClick={() => setActiveTab('datos-analitica')}
              className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-5 py-2.5 text-sm font-bold text-fg transition-colors hover:border-brand">
              <BarChart3 size={16} /> {t('dashboard.dobleBienv.seeResults')}
            </button>
          )}
          {guardado && <span className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.verif_v.saved')}</span>}
          {pub === 'ok' && <span className="text-sm font-semibold text-success">{t('dashboard.verif_v.published')}</span>}
          {pub.startsWith('error:') && <span className="text-sm font-semibold text-danger">{pub.slice(6)}</span>}
        </div>
      )}
    </div>
  );
}
