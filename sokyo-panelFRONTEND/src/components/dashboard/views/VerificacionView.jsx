// Seguridad · Verificación de entrada — puerta de entrada al servidor. Tres modos:
//  - Un clic: botón que concede el rol.
//  - Captcha: el usuario resuelve un código de imagen.
//  - Doble bienvenida (Pro): reparte a cada nuevo entre dos versiones de
//    bienvenida y mide cuál retiene mejor (motor embudoAB del backend).
// El mensaje del panel es totalmente personalizable en los tres modos: embed
// (color, imagen, GIF, campos…) y el botón (texto y color); en la doble
// bienvenida, además, un texto encima (`embudoAB.panel`). «#canal» sale como enlace.
import QueFalta from '../QueFalta';
import {useState, useRef } from 'react';
import Plegable from '../Plegable';
import { useTranslation } from 'react-i18next';
import { Toggle } from '../../ui/primitives';
import { ShieldCheck, Save, Check, Info, Send, MousePointerClick, Puzzle, Users, Crown, Lock, FileText, LayoutTemplate, BarChart3, AlertTriangle } from 'lucide-react';
import EmbedBuilder from './EmbedBuilder';
import EditorBoton from '../EditorBoton';
import TextareaCanales from '../TextareaCanales';
import { EMBED_VACIO } from './embedDefaults';
import { useAutoguardado, seGuardaSolo } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { useDesdeServidor } from '../../../hooks/useDesdeServidor';
import PreguntasEntrada from './PreguntasEntrada';
import CierreServidor from './CierreServidor';
import AprobacionEntrada from './AprobacionEntrada';
import OpcionesEntrada from './OpcionesEntrada';
import useOpcionesEntrada from '../../../hooks/useOpcionesEntrada';
import RegistroVerificaciones from './RegistroVerificaciones';
import VistaDiscord from '../VistaDiscord';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none';

const VERIF_DEF = {
  activo: false, canalId: null, rolVerificadoId: null, modo: 'boton',
  titulo: '🔒 Verification', descripcion: 'Click the button to verify and access the server.',
  textoBoton: '✅ Verify me', estiloBoton: 'verde', embed: null,
};
const AB_DEF = {
  activo: false, entrega: 'panel', canalId: null, rolVerificadoId: null,
  varianteA: { titulo: '📋 Welcome: read the rules', reglas: '', captcha: true, textoBoton: '✅ Accept and enter' },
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

// Plantillas del mensaje de verificación (2.7.7): textos en dashboard.verif_v.pl.<id>.
const PLANTILLAS_VERIF = [
  { id: 'sencillo', emoji: '🔒', color: '#5865F2' },
  { id: 'normas', emoji: '📜', color: '#57F287' },
  { id: 'gaming', emoji: '🎮', color: '#EB459E' },
];

// Tarjeta de un modo (Un clic / Captcha / Doble bienvenida).
function ModoCard({ activo, onClick, icon: Icon, titulo, desc, premium, bloqueado }) {
  return (
    <button type="button" onClick={onClick}
      aria-pressed={activo}
      className={`relative flex min-w-0 flex-col items-start gap-1 rounded-2xl border p-2.5 text-left transition-colors sm:flex-row sm:gap-2 sm:p-3 ${activo ? 'border-brand bg-brand/10' : 'border-line bg-bg hover:border-brand/50'}`}>
      <Icon size={18} className="mt-0.5 shrink-0 text-brand" />
      {/* 2.9.9: en el móvil, los tres modos en una fila y solo con el nombre (la explicación del elegido va debajo) */}
      <span className="min-w-0"><span className="block text-sm font-semibold leading-tight text-fg sm:text-base">{titulo}</span><span className="hidden text-xs text-muted sm:inline">{desc}</span></span>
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
  const rolAcceso = esAB ? e.rolVerificadoId : v.rolVerificadoId;
  // Opciones de la entrada (requisitos, normas, captcha, al verificarse…): un solo estado y guardado.
  const op = useOpcionesEntrada(dash, modo, rolAcceso);
  const abBloqueado = esAB && esPremium === false;
  // El panel de la doble bienvenida sin embed propio: se enseña el de siempre para editarlo.
  const embedPanel = e.panel.embed || { ...EMBED_VACIO, titulo: t('dashboard.dobleBienv.panelDefTitle'), descripcion: t('dashboard.dobleBienv.panelDefDesc'), color: e.varianteB.color || '#5865F2' };

  // Resúmenes de cada bloque (cabecera y «De un vistazo», 2.6.0).
  const nombreDe = (lista, id) => lista.find((x) => x.id === id)?.nombre;
  const conPanel = !esAB || entregaConPanel;
  const canalPanel = conPanel ? (esAB ? e.canalId : v.canalId) : null;
  const encendida = esAB ? e.activo : v.activo;
  // Un rol borrado en Discord cuenta como sin elegir (el desplegable ya sale vacío).
  const sinRol = !rolAcceso || (roles.length > 0 && !nombreDe(roles, rolAcceso));
  const faltaBasico = sinRol || (conPanel && !canalPanel);
  const resumenBasico = [encendida ? t('dashboard.verif_v.op.on') : t('dashboard.verif_v.op.off'),
    !sinRol ? `@${nombreDe(roles, rolAcceso) || '?'}` : t('dashboard.verif_v.b.sinRol'),
    conPanel && (canalPanel ? `#${nombreDe(canales, canalPanel) || '?'}` : t('dashboard.verif_v.b.sinCanal'))].filter(Boolean).join(' · ');
  const pe = configServidor?.preguntasEntrada || {};
  const nPreguntas = (pe.preguntas || []).length;
  const modoAprob = ['nunca', 'siempre', 'sospechosos'].includes(pe.aprobacionModo) ? pe.aprobacionModo : (pe.aprobacion ? 'siempre' : 'nunca');
  const tarjeta = (hijos) => <div className={card}>{hijos}</div>;
  const r = op.resumen;
  const etq = 'mb-1.5 block text-sm font-semibold text-fg';

  // Orden = el camino de quien entra: lo básico → lo que ve en el canal → lo que se le pide antes
  // (requisitos, normas, captcha) → preguntas → aprobación → al verificarse → quien no se
  // verifica → cerrar el servidor → registro. Solo salen los bloques que valen en el modo elegido.
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t('dashboard.verif_v.intro')}</p>

      {/* Modo */}
      <div data-help="verif-modo" className={card}>
        <p className="mb-2 text-sm font-semibold text-fg">{t('dashboard.verif_v.mode')}</p>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <ModoCard activo={modo === 'boton'} onClick={() => elegirModo('boton')} icon={MousePointerClick}
            titulo={t('dashboard.verif_v.modeButton')} desc={t('dashboard.verif_v.modeButtonDesc')} />
          <ModoCard activo={modo === 'captcha'} onClick={() => elegirModo('captcha')} icon={Puzzle}
            titulo={t('dashboard.verif_v.modeCaptcha')} desc={t('dashboard.verif_v.modeCaptchaDesc')} />
          <ModoCard activo={modo === 'ab'} onClick={() => elegirModo('ab')} icon={Users}
            titulo={t('dashboard.verif_v.modeAb')} desc={t('dashboard.verif_v.modeAbDesc')} premium bloqueado={abBloqueado} />
        </div>
        <p className="mt-2 text-xs text-muted sm:hidden">{t(modo === 'ab' ? 'dashboard.verif_v.modeAbDesc' : modo === 'captcha' ? 'dashboard.verif_v.modeCaptchaDesc' : 'dashboard.verif_v.modeButtonDesc')}</p>
        <p className="mt-3 flex items-start gap-2 text-xs text-muted"><Info size={14} className="mt-0.5 shrink-0 text-brand" /> <span>{esAB ? t('dashboard.dobleBienv.note') : t('dashboard.verif_v.note')} {t('dashboard.verif_v.modeExclusive')}</span></p>

        {/* 2.7.7: lo que verá quien entre, sin abrir nada, y plantillas del mensaje de un clic */}
        {!esAB && (
          <div className="mt-4 grid gap-4 border-t border-line pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div className="min-w-0">
              <p className="mb-1.5 text-sm font-semibold text-fg">{t('dashboard.verif_v.pl.titulo')}</p>
              <div className="flex flex-wrap gap-2">
                {PLANTILLAS_VERIF.map((p) => (
                  <button key={p.id} type="button" onClick={() => { setVerifPanel('embed', { ...EMBED_VACIO, color: p.color, titulo: t(`dashboard.verif_v.pl.${p.id}.titulo`), descripcion: t(`dashboard.verif_v.pl.${p.id}.desc`) }); setVerifPanel('textoBoton', t(`dashboard.verif_v.pl.${p.id}.boton`)); }}
                    className="sk-foco rounded-xl border border-line px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:border-brand/60">
                    {p.emoji} {t(`dashboard.verif_v.pl.${p.id}.nombre`)}
                  </button>
                ))}
              </div>
              <div className="hidden sm:block">
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-muted">{t('dashboard.verif_v.pl.despues')}</p>
              <ol className="mt-1.5 space-y-1 text-sm text-fg">
                <li>1. {t('dashboard.verif_v.pl.paso1')}</li>
                {modo === 'captcha' && <li>2. {t('dashboard.verif_v.pl.pasoCaptcha')}</li>}
                <li>{modo === 'captcha' ? 3 : 2}. {t('dashboard.verif_v.pl.pasoFin')}</li>
              </ol>
              <p className="mt-2 text-xs text-muted">{t('dashboard.verif_v.pl.ayuda')}</p>
              </div>
            </div>
            <div className="min-w-0">
              <p className="mb-1.5 text-sm font-semibold text-fg">👀 {t('dashboard.verif_v.pl.previa')}</p>
              <VistaDiscord
                embed={(() => {
                  const em = v.embed && (v.embed.titulo || v.embed.descripcion) ? v.embed : null;
                  return {
                    titulo: em ? em.titulo : t('dashboard.verif_v.pl.defTitulo'),
                    descripcion: em ? em.descripcion : t('dashboard.verif_v.pl.defDesc'),
                    color: em?.color || '#5865F2',
                    campos: (em?.campos || []).map((c) => ({ nombre: c.nombre, valor: c.valor, inline: c.inline })),
                    pie: em?.footer || '',
                  };
                })()}
                botones={[{ texto: v.textoBoton || t('dashboard.verif_v.defButton'), estilo: v.estiloBoton }]} />
            </div>
          </div>
        )}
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

      {!abBloqueado && (
        <>
          {/* 1. Lo básico: encender, rol de acceso y canal */}
          <Plegable id="verif-basico" emoji="🚪" abierto titulo={t('dashboard.verif_v.b.basico')} sub={t('dashboard.verif_v.b.basicoSub')}
            resumen={resumenBasico} estado={!encendida ? 'off' : faltaBasico ? 'aviso' : 'on'}>
            <div className={card}>
              <div data-help="verif-enable" className="flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 font-bold text-fg">{esAB ? <Users size={18} className="text-brand" /> : <ShieldCheck size={18} className="text-brand" />} {esAB ? t('dashboard.dobleBienv.enable') : t('dashboard.verif_v.enable')}</h3>
                {esAB
                  ? <Toggle checked={e.activo} onChange={(val) => { setAB('activo', val); if (val) setV((prev) => ({ ...prev, activo: false })); }} />
                  : <Toggle checked={v.activo} onChange={(val) => { setVerif('activo', val); if (val) setE((prev) => ({ ...prev, activo: false })); }} />}
              </div>
              <div data-help="verif-campos" className="mt-4 space-y-4 border-t border-line pt-4">
                {esAB && (
                  <div>
                    <p className="mb-2 text-sm font-semibold text-fg">{t('dashboard.dobleBienv.delivery')}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <OpcionEntrega activo={e.entrega === 'panel'} onClick={() => setAB('entrega', 'panel')} icon={MousePointerClick} titulo={t('dashboard.dobleBienv.deliveryPanel')} desc={t('dashboard.dobleBienv.deliveryPanelDesc')} />
                      <OpcionEntrega activo={e.entrega === 'md'} onClick={() => setAB('entrega', 'md')} icon={Send} titulo={t('dashboard.dobleBienv.deliveryMd')} desc={t('dashboard.dobleBienv.deliveryMdDesc')} />
                      <OpcionEntrega activo={e.entrega === 'ambos'} onClick={() => setAB('entrega', 'ambos')} icon={LayoutTemplate} titulo={t('dashboard.dobleBienv.deliveryBoth')} desc={t('dashboard.dobleBienv.deliveryBothDesc')} />
                    </div>
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className={etq}>{t('dashboard.verif_v.role')}</span>
                    <Select items={roles} value={rolAcceso} onChange={(val) => (esAB ? setAB('rolVerificadoId', val) : setVerif('rolVerificadoId', val))} placeholder={t('dashboard.verif_v.rolePh')} />
                    <span className="mt-1 block text-xs text-muted">{t('dashboard.verif_v.b.rolAyuda')}</span>
                  </label>
                  {conPanel && (
                    <label className="block">
                      <span className={etq}>{t('dashboard.verif_v.channel')}</span>
                      <Select items={canales} value={canalPanel} onChange={(val) => (esAB ? setAB('canalId', val) : setVerif('canalId', val))} placeholder={t('dashboard.verif_v.channelPh')} />
                      <span className="mt-1 block text-xs text-muted">{t('dashboard.verif_v.b.canalAyuda')}</span>
                    </label>
                  )}
                </div>
              </div>
            </div>
          </Plegable>

          {/* 2. Lo que se ve en el canal (el mensaje con el botón) */}
          {conPanel && (
            <Plegable id="verif-mensaje" emoji="💬" titulo={t('dashboard.verif_v.embedTitle')} sub={esAB ? t('dashboard.dobleBienv.panelDesc') : t('dashboard.verif_v.embedDesc')}
              resumen={sinPublicar ? t('dashboard.verif_v.b.sinPublicar') : null} estado={sinPublicar ? 'aviso' : null}>
              <div data-help="ab-panel" className={card}>
                {esAB ? (
                  <div className="space-y-4">
                    <label className="block">
                      <span className={etq}>{t('dashboard.dobleBienv.panelText')}</span>
                      <TextareaCanales canales={canales} value={e.panel.contenido} onChange={(ev) => setPanel('contenido', ev.target.value)} onValor={(val) => setPanel('contenido', val)}
                        rows={2} className={input} maxLength={2000} placeholder={t('dashboard.dobleBienv.panelTextPh')} />
                    </label>
                    <EmbedBuilder value={embedPanel} onChange={(emb) => setPanel('embed', emb)} subirImagen={subirImagen} presets={presetsAnuncio} onGuardarPreset={(p) => guardarPresetAnuncio({ ...p, contenido: '' })}
                      canales={canales} texto={e.panel.contenido} botones={[{ texto: e.panel.textoBoton || t('dashboard.dobleBienv.panelDefButton'), estilo: e.panel.estiloBoton }]} />
                    <div className="border-t border-line pt-4">
                      <EditorBoton texto={e.panel.textoBoton} estilo={e.panel.estiloBoton} onTexto={(val) => setPanel('textoBoton', val)} onEstilo={(val) => setPanel('estiloBoton', val)} placeholder={t('dashboard.dobleBienv.panelDefButton')} />
                    </div>
                  </div>
                ) : (
                  <>
                    <EmbedBuilder value={v.embed || EMBED_VACIO} onChange={(emb) => setVerifPanel('embed', emb)} subirImagen={subirImagen} presets={presetsAnuncio} onGuardarPreset={(p) => guardarPresetAnuncio({ ...p, contenido: '' })}
                      canales={canales} botones={[{ texto: v.textoBoton || t('dashboard.verif_v.defButton'), estilo: v.estiloBoton }]} />
                    <div className="mt-4 border-t border-line pt-4">
                      <EditorBoton texto={v.textoBoton} estilo={v.estiloBoton} onTexto={(val) => setVerifPanel('textoBoton', val)} onEstilo={(val) => setVerifPanel('estiloBoton', val)} placeholder={t('dashboard.verif_v.defButton')} />
                    </div>
                  </>
                )}
              </div>
            </Plegable>
          )}

          {/* 2b. Doble bienvenida: las dos versiones */}
          {esAB && (
            <Plegable id="verif-versiones" emoji="🅰️" titulo={t('dashboard.verif_v.b.versiones')} sub={t('dashboard.verif_v.b.versionesSub')}>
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
            </Plegable>
          )}

          {/* 3. Lo que se le pide antes de verificarse */}
          <Plegable id="verif-requisitos" emoji="🛡️" titulo={t('dashboard.verif_v.op.reqTitle')} sub={t('dashboard.verif_v.op.reqDesc')} {...r.requisitos}>
            {tarjeta(<OpcionesEntrada op={op} parte="requisitos" />)}
          </Plegable>
          {!esAB && (
            <Plegable id="verif-normas" emoji="📜" titulo={t('dashboard.verif_v.op.rulesTitle')} sub={t('dashboard.verif_v.op.rulesDesc')} {...r.normas}>
              {tarjeta(<OpcionesEntrada op={op} parte="normas" />)}
            </Plegable>
          )}
          {modo === 'captcha' && (
            <Plegable id="verif-captcha" emoji="🧩" titulo={t('dashboard.verif_v.op.capTitle')} sub={t('dashboard.verif_v.op.capDesc')} {...r.captcha}>
              {tarjeta(<OpcionesEntrada op={op} parte="captcha" />)}
            </Plegable>
          )}

          {/* 4. Preguntas y aprobación del staff */}
          <Plegable id="verif-preguntas" emoji="❓" titulo={t('dashboard.verif_v.q.title')} sub={t('dashboard.verif_v.q.sub')}
            resumen={pe.activo ? t('dashboard.verif_v.b.preguntasN', { count: nPreguntas }) : t('dashboard.verif_v.op.off')} estado={pe.activo ? 'on' : 'off'}>
            <p className="mb-3 px-1 text-xs leading-snug text-muted">{t('dashboard.verif_v.q.desc')}</p>
            <PreguntasEntrada dash={dash} rolAccesoId={rolAcceso} sinTitulo />
          </Plegable>
          <Plegable id="verif-aprobacion" emoji="🕵️" titulo={t('dashboard.verif_v.ap.title')} sub={t('dashboard.verif_v.ap.sub')}
            resumen={t(`dashboard.verif_v.ap.mode${modoAprob[0].toUpperCase()}${modoAprob.slice(1)}`)} estado={modoAprob === 'nunca' ? 'off' : 'on'}>
            <p className="mb-3 px-1 text-xs leading-snug text-muted">{t('dashboard.verif_v.ap.desc')}</p>
            <AprobacionEntrada dash={dash} rolAccesoId={rolAcceso} sinTitulo />
          </Plegable>

          {/* 5. Al verificarse y quien no lo hace */}
          <Plegable id="verif-al" emoji="🎉" titulo={t('dashboard.verif_v.op.doneTitle')} sub={t('dashboard.verif_v.op.doneDesc')} {...r.al}>
            {tarjeta(<OpcionesEntrada op={op} parte="al" />)}
          </Plegable>
          <Plegable id="verif-tarde" emoji="⏳" titulo={t('dashboard.verif_v.op.lateTitle')} sub={t('dashboard.verif_v.op.lateDesc')} {...r.tarde}>
            {tarjeta(<OpcionesEntrada op={op} parte="tarde" />)}
          </Plegable>

          {/* 6. Cerrar el servidor y registro */}
          <Plegable id="verif-cierre" emoji="🔒" titulo={t('dashboard.verif_v.lock.title')} sub={t('dashboard.verif_v.lock.sub')}>
            <p className="mb-3 px-1 text-xs leading-snug text-muted">{t('dashboard.verif_v.lock.desc')}</p>
            <CierreServidor dash={dash} sinTitulo />
          </Plegable>
          <Plegable id="verif-registro" emoji="📒" titulo={t('dashboard.verif_v.reg.title')} sub={t('dashboard.verif_v.reg.sub')} {...r.registro}>
            {tarjeta(<>
              <p className="text-sm font-semibold text-fg">{t('dashboard.verif_v.op.logTitle')}</p>
              <p className="mb-3 mt-0.5 text-xs text-muted">{t('dashboard.verif_v.op.logDesc')}</p>
              <OpcionesEntrada op={op} parte="registro" />
            </>)}
            <RegistroVerificaciones dash={dash} sinTitulo />
          </Plegable>

          {op.error && <p className="px-1 text-xs font-semibold text-danger">{op.error}</p>}
        </>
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
          {!seGuardaSolo(autoguardado) && (
            <button type="button" onClick={guardar} disabled={guardando || !configServidor}
              className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
              <Save size={16} /> {guardando ? t('dashboard.verif_v.saving') : t('dashboard.verif_v.save')}
            </button>
          )}
          <EstadoAutoguardado estado={autoguardado} />
          {conPanel && <button type="button" onClick={publicar}
            disabled={!configServidor || !encendida || sinRol || !canalPanel}
            className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-5 py-2.5 text-sm font-bold text-fg transition-colors hover:border-brand disabled:cursor-not-allowed disabled:opacity-50">
            <Send size={16} /> {t('dashboard.verif_v.publish')}
          </button>}
          {/* 2.9.9: el botón gris dice qué falta (antes no decía nada) */}
          {configServidor && conPanel && <QueFalta campos={[[!encendida, t('dashboard.verif_v.faltaEncender')], [sinRol, t('dashboard.verif_v.faltaRol')], [!canalPanel, t('dashboard.verif_v.faltaCanal')]]} />}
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
