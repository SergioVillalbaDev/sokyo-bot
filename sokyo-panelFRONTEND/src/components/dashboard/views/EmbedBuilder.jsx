// Constructor de embeds reutilizable: formulario + vista previa en vivo (estilo
// Discord). Controlado por el padre vía { value, onChange }. Permite tipografías
// "de fantasía" (Unicode), barra de formato Markdown, paletas de color, imagen/
// miniatura/iconos por URL o subida desde el PC (el bot los adjunta con
// attachment://). Lo usan EmbedsView y AnunciosView.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Upload, X, Crop, Bold, Italic, Underline, Strikethrough, Code, Quote, Heading1, Heading2, Heading3, List, Link2, Minus, LayoutTemplate, Save, Check } from 'lucide-react';
import { API_URL } from '../../../lib/api';
import { ESTILOS_FUENTE_EMBED, estilizar } from '../../../lib/fancyText';
import { EMBED_VACIO, PALETAS_COLOR } from './embedDefaults';
import RecortarImagen from '../RecortarImagen';
import EstadoSubida from '../EstadoSubida';
import { useSubidaImagen, resolverEnlaceImagen, ACEPTA_IMAGEN } from '../../../hooks/useSubidaImagen';
import TextareaCanales from '../TextareaCanales';
import MarkdownDiscord from '../MarkdownDiscord';
import { CabeceraBot, BotonesDiscord } from '../VistaDiscord';
import { rellenarEjemplo } from '../../../lib/rellenarEjemplo';
import { pieConMarca, textoConMarca } from '../../../lib/pieMarca';

const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none';
const label = 'mb-1.5 block text-sm font-semibold text-fg';

// URL mostrable de una imagen: archivo subido (vía API) o URL externa http(s).
function urlImagen(archivo, url) {
  if (archivo) return `${API_URL}/uploads/${archivo}`;
  if (url && /^https?:\/\//.test(url)) return url;
  return '';
}

// Selector de tipografía: cada opción se muestra ya con su propio estilo.
// Si recibe `value` es controlado (modo "fuente activa"); si no, es de acción
// puntual (se aplica y vuelve al placeholder).
function SelectorFuente({ value, onPick, t }) {
  const controlado = value !== undefined;
  return (
    <select
      value={controlado ? value : ''}
      onChange={(e) => { const v = e.target.value; if (controlado || v) onPick(v); if (!controlado) e.target.value = ''; }}
      className={input + ' max-w-[10rem] shrink-0'}
      title={t('dashboard.embed_b.font')}
    >
      {!controlado && <option value="">🅰 {t('dashboard.embed_b.font')}</option>}
      <option value="normal">🅰 {t('dashboard.embed_b.fontNormal')}</option>
      {ESTILOS_FUENTE_EMBED.filter((id) => id !== 'normal').map((id) => (
        <option key={id} value={id}>{estilizar('Abcd 123', id)}</option>
      ))}
    </select>
  );
}

// Barra de formato Markdown (envuelve la selección o inserta texto).
function BarraFormato({ onWrap, onInsert, t }) {
  const btn = 'rounded-lg border border-line bg-bg p-1.5 text-muted transition-colors hover:border-brand hover:text-fg';
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.bold')} onClick={() => onWrap('**', '**')}><Bold size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.italic')} onClick={() => onWrap('*', '*')}><Italic size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.underline')} onClick={() => onWrap('__', '__')}><Underline size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.strike')} onClick={() => onWrap('~~', '~~')}><Strikethrough size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.code')} onClick={() => onWrap('`', '`')}><Code size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.quote')} onClick={() => onInsert('\n> ')}><Quote size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.h1')} onClick={() => onInsert('\n# ')}><Heading1 size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.h2')} onClick={() => onInsert('\n## ')}><Heading2 size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.h3')} onClick={() => onInsert('\n### ')}><Heading3 size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.list')} onClick={() => onInsert('\n- ')}><List size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.link')} onClick={() => onWrap('[', '](https://)')}><Link2 size={14} /></button>
      <button type="button" className={btn} title={t('dashboard.embed_b.fmt.divider')} onClick={() => onInsert('\n▬▬▬▬▬▬▬▬▬▬▬\n')}><Minus size={14} /></button>
    </div>
  );
}

// Campo de imagen/icono: input de URL + botón "Subir del PC" + estado del archivo.
// Al elegir una imagen (o con «Ajustar» sobre la que ya hay) se abre RecortarImagen
// para dejarla bien en la forma en que la enseña Discord: `forma` = 'circulo'
// (iconos del autor y del pie), 'cuadrado' (miniatura) o 'ancho' (imagen grande).
// 1.9.10: lo que se elige pasa antes por useSubidaImagen (lib/imagenes.js): se mira
// qué es de verdad, lo animado (GIF, WebP animado, vídeo → GIF) se sube sin recortar
// para que se mueva, y lo que pasa de 8 MB se encoge. Un enlace de la página de Tenor
// o Giphy se cambia por el del GIF, y si un enlace no es una imagen se avisa.
const MINIATURA_FORMA = { circulo: 'h-8 w-8 rounded-full', cuadrado: 'h-8 w-8 rounded-md', ancho: 'h-8 w-14 rounded-md' };

function CampoImagen({ titulo, url, archivo, forma = 'ancho', onChange, subirImagen, t }) {
  const sub = useSubidaImagen();
  const [recortando, setRecortando] = useState(null); // File que se está ajustando
  const [yaPuesta, setYaPuesta] = useState(false);     // ¿viene de «Ajustar» (ya está subida/enlazada)?
  const [abriendo, setAbriendo] = useState(false);
  const [avisoEnlace, setAvisoEnlace] = useState('');  // qué se ha hecho con el enlace pegado
  const actual = urlImagen(archivo, url);
  // El enlace que no carga como imagen (ligado a ese enlace: si cambia, el aviso se va).
  const [rotaDe, setRotaDe] = useState(null);
  const rota = !!actual && rotaDe === actual;
  // Una respuesta de Tenor que llega tarde no pisa lo que se haya hecho después
  // (subir un archivo, escribir otro enlace); y el mismo enlace no se pide dos veces.
  const turno = useRef(0);
  const ultimoEnlace = useRef('');
  // Tras esperar al servidor (Tenor), se usa el onChange de ese momento: el del render
  // anterior llevaría el embed de antes y desharía lo que se haya tocado mientras.
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; });

  const onFile = async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    turno.current++;
    setYaPuesta(false);
    setAvisoEnlace('');
    const r = await sub.preparar(file);
    if (!r) return;
    if (r.animada) { // recortarlo en un lienzo lo dejaría quieto: tal cual
      const res = await sub.subir(subirImagen, r.archivo);
      if (res) onChangeRef.current({ archivo: res.archivo, url: '' });
      return;
    }
    setRecortando(r.archivo);
  };

  // dataUrl = recorte hecho; null = subir el archivo tal cual.
  const subir = async (dataUrl) => {
    const file = recortando;
    setRecortando(null);
    if (!dataUrl && yaPuesta) return; // sin recortar la que ya estaba: nada que subir
    const res = await sub.subir(subirImagen, dataUrl || file);
    if (res) onChangeRef.current({ archivo: res.archivo, url: '' });
  };

  // Enlace pegado: si es la página de un GIF de Tenor o Giphy, se pone el GIF de verdad.
  const revisarEnlace = async (valor) => {
    const limpio = String(valor || '').trim();
    if (!/^https?:\/\//i.test(limpio) || limpio === ultimoEnlace.current) return;
    ultimoEnlace.current = limpio;
    const mio = ++turno.current;
    const r = await resolverEnlaceImagen(limpio);
    if (mio !== turno.current) return; // mientras tanto se ha hecho otra cosa
    if (r.error) { setAvisoEnlace(`error:${t('dashboard.imagen.enlace.tenorFallo')}`); return; }
    if (r.origen && r.url !== limpio) {
      onChangeRef.current({ archivo: '', url: r.url });
      setAvisoEnlace(t(`dashboard.imagen.enlace.${r.origen}`));
    }
  };
  // Abre en el recortador la imagen que ya está puesta (subida o por enlace).
  const ajustar = async () => {
    setAbriendo(true);
    sub.setEstado('');
    try {
      const res = await fetch(actual);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) throw new Error('tipo');
      setYaPuesta(true);
      setRecortando(new File([blob], 'imagen', { type: blob.type }));
    } catch { sub.setEstado(`error:${t('dashboard.recorte.noAjustable')}`); }
    setAbriendo(false);
  };

  const botonAjustar = actual && !rota && (
    <button type="button" onClick={ajustar} disabled={abriendo || sub.ocupado}
      className="flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-semibold text-fg transition-colors hover:border-brand disabled:opacity-50"
      title={t('dashboard.recorte.ajustarAyuda')}>
      <Crop size={14} /> {abriendo ? t('dashboard.recorte.cargando') : t('dashboard.recorte.ajustar')}
    </button>
  );
  const miniatura = actual && !rota && (
    <img src={actual} alt="" className={`${MINIATURA_FORMA[forma] || MINIATURA_FORMA.ancho} shrink-0 border border-line object-cover`}
      onLoad={() => setRotaDe(null)} onError={() => { if (!archivo) setRotaDe(actual); }} />
  );

  return (
    <div>
      <span className={label}>{titulo}</span>
      {archivo ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2">
          {miniatura}
          <span className="min-w-0 flex-1 truncate text-sm text-success">✓ {/\.gif$/i.test(archivo) ? t('dashboard.embed_b.uploadedGif') : t('dashboard.embed_b.uploaded')}</span>
          {botonAjustar}
          <button type="button" onClick={() => onChange({ archivo: '', url: '' })} className="text-muted transition-colors hover:text-danger" aria-label={t('dashboard.recorte.quitar')}><X size={15} /></button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {miniatura}
          <input value={url} onChange={(e) => { turno.current++; ultimoEnlace.current = ''; onChange({ archivo: '', url: e.target.value }); setAvisoEnlace(''); }}
            onBlur={(e) => revisarEnlace(e.target.value)} onPaste={(e) => { const v = e.clipboardData.getData('text'); setTimeout(() => revisarEnlace(v), 0); }}
            className={input + ' min-w-0 flex-1'} placeholder="https://…" maxLength={500} />
          {botonAjustar}
          <label className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-semibold text-fg transition-colors hover:border-brand ${sub.ocupado ? 'pointer-events-none opacity-60' : ''}`}>
            <Upload size={14} /> {sub.ocupado ? t('dashboard.embed_b.uploading') : t('dashboard.embed_b.uploadPc')}
            <input type="file" accept={ACEPTA_IMAGEN} onChange={onFile} className="hidden" disabled={sub.ocupado} />
          </label>
        </div>
      )}
      {forma === 'ancho' && !archivo && !url && <p className="mt-1 text-xs text-muted">{t('dashboard.embed_b.gifHint')}</p>}
      {rota && url && <p role="alert" className="mt-1 text-xs text-danger">{t('dashboard.imagen.enlace.noImagen')}</p>}
      {avisoEnlace && (avisoEnlace.startsWith('error:')
        ? <p role="alert" className="mt-1 text-xs text-danger">{avisoEnlace.slice(6)}</p>
        : <p className="mt-1 text-xs text-success">{avisoEnlace}</p>)}
      <EstadoSubida sub={sub} />
      {recortando && <RecortarImagen archivo={recortando} forma={forma} onCancelar={() => setRecortando(null)} onListo={subir} />}
    </div>
  );
}

// Cambia los {marcadores} de todos los textos del embed por su ejemplo (solo para verlo).
function conEjemplos(e, variables) {
  if (!variables) return e;
  const r = (v) => rellenarEjemplo(v, variables);
  // También las direcciones de imagen: {avatar} es la foto de quien entra (como en el bot).
  return { ...e, titulo: r(e.titulo), descripcion: r(e.descripcion), autorNombre: r(e.autorNombre), footer: r(e.footer),
    imagenUrl: r(e.imagenUrl), miniaturaUrl: r(e.miniaturaUrl), autorIconoUrl: r(e.autorIconoUrl), footerIconoUrl: r(e.footerIconoUrl),
    campos: e.campos.map((c) => ({ ...c, nombre: r(c.nombre), valor: r(c.valor) })) };
}

// ¿El embed lleva algo que se vea? (si no, el bot manda solo el texto)
const embedConAlgo = (e) => !!(e && (e.titulo || e.descripcion || e.autorNombre || e.imagenUrl || e.imagenArchivo || e.miniaturaUrl || e.miniaturaArchivo || e.footer || (e.campos || []).some((c) => c.nombre && c.valor)));

// --- Vista previa estilo Discord ---
// `texto` (opcional): el mensaje que va encima del embed. `botones` (opcional):
// [{ texto, estilo }] que van debajo, como en Discord (paneles con botón).
function Preview({ e: original, t, texto: textoOriginal, botones, marca }) {
  // CAL-0108: `marca` = esPremium; en Free la vista previa lleva «Powered by Sokyo» como el mensaje de verdad.
  const conEmbed = embedConAlgo(original);
  const e = marca === false && conEmbed ? { ...original, footer: pieConMarca(original.footer, marca) } : original;
  const texto = marca === false && !conEmbed ? textoConMarca(textoOriginal, marca) : textoOriginal;
  const imgSrc = urlImagen(e.imagenArchivo, e.imagenUrl);
  const thumbSrc = urlImagen(e.miniaturaArchivo, e.miniaturaUrl);
  const autorIcono = urlImagen(e.autorIconoArchivo, e.autorIconoUrl);
  const footerIcono = urlImagen(e.footerIconoArchivo, e.footerIconoUrl);
  const vacio = !e.titulo && !e.descripcion && !e.autorNombre && !imgSrc && !thumbSrc && !e.footer && e.campos.length === 0;
  const hayTexto = !!(texto && texto.trim());
  return (
    <div className="rounded-xl bg-[#313338] p-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/40">{t('dashboard.embed_b.preview')}</p>
      <CabeceraBot>
        {hayTexto && <div className="mb-1.5 break-words text-sm text-[#dbdee1]"><MarkdownDiscord text={texto} /></div>}
        {vacio ? (
          !hayTexto && <p className="py-3 text-sm italic text-white/40">{t('dashboard.embed_b.previewEmpty')}</p>
        ) : (
          <div className="flex gap-3 rounded-md bg-[#2b2d31] p-3" style={{ borderLeft: `4px solid ${/^#[0-9a-fA-F]{6}$/.test(e.color) ? e.color : '#5865F2'}` }}>
            <div className="min-w-0 flex-1">
              {e.autorNombre && (
                <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-white">
                  {autorIcono && <img src={autorIcono} alt="" className="h-5 w-5 rounded-full object-cover" onError={(ev) => { ev.currentTarget.style.display = 'none'; }} />}
                  {e.autorNombre}
                </p>
              )}
              {e.titulo && <p className={`mb-1 font-bold ${e.tituloUrl ? 'text-[#00a8fc]' : 'text-white'}`}>{e.titulo}</p>}
              {e.descripcion && <div className="text-sm text-[#dbdee1]"><MarkdownDiscord text={e.descripcion} /></div>}
              {e.campos.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                  {/* "En línea" = comparten fila (hasta 3); si no, ocupa la fila entera. */}
                  {e.campos.map((c, i) => (
                    <div key={i} className={c.inline ? 'min-w-[30%] flex-1' : 'w-full'}>
                      <p className="text-xs font-bold text-white">{c.nombre || '—'}</p>
                      <div className="text-xs text-[#dbdee1]">{c.valor ? <MarkdownDiscord text={c.valor} /> : '—'}</div>
                    </div>
                  ))}
                </div>
              )}
              {imgSrc && <img src={imgSrc} alt="" className="mt-2 max-h-48 rounded-md object-cover" onError={(ev) => { ev.currentTarget.style.display = 'none'; }} />}
              {(e.footer || footerIcono) && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-white/50">
                  {footerIcono && <img src={footerIcono} alt="" className="h-4 w-4 rounded-full object-cover" onError={(ev) => { ev.currentTarget.style.display = 'none'; }} />}
                  {e.footer}{e.fecha ? ' • hoy' : ''}
                </p>
              )}
            </div>
            {thumbSrc && <img src={thumbSrc} alt="" className="h-16 w-16 shrink-0 rounded-md object-cover" onError={(ev) => { ev.currentTarget.style.display = 'none'; }} />}
          </div>
        )}
        <BotonesDiscord botones={botones} marca={marca} />
      </CabeceraBot>
    </div>
  );
}

// `canales` (opcional): al escribir «#» en la descripción o en el valor de un campo sale
// la lista de canales (solo donde el bot convierte «#nombre» en enlace: bienvenidas y
// paneles de verificación/doble bienvenida). `texto` y `botones` (opcionales) salen en
// la vista previa encima y debajo del embed; `variables` ({ mention: '@Alex', … }) cambia
// los {marcadores} por ejemplos en la vista previa (lo que rellena el bot al enviar).
export default function EmbedBuilder({ value, onChange, subirImagen, presets, onGuardarPreset, canales, texto, botones, variables, marca }) {
  const { t } = useTranslation();
  const e = { ...EMBED_VACIO, ...value, campos: value?.campos || [] };
  const set = (k, v) => onChange({ ...e, [k]: v });
  const descRef = useRef(null);
  const [fuenteActiva, setFuenteActiva] = useState('normal'); // modo type-through de la descripción

  // Plantillas (presets) reutilizables — solo si el padre habilita la función.
  const [nombrePreset, setNombrePreset] = useState('');
  const [msgPreset, setMsgPreset] = useState(''); // '', 'ok', 'error:<x>'
  const conPlantillas = typeof onGuardarPreset === 'function';
  const plantillasConEmbed = (presets || []).filter((p) => p.embed);
  const cargarPlantilla = (id) => {
    const p = plantillasConEmbed.find((x) => x._id === id);
    if (p) onChange({ ...EMBED_VACIO, ...(p.embed || {}), campos: (p.embed && p.embed.campos) || [] });
  };
  const guardarPlantilla = async () => {
    const nombre = nombrePreset.trim();
    if (!nombre) return;
    setMsgPreset('');
    const r = await onGuardarPreset({ nombre, embed: e });
    if (r && r.error) setMsgPreset(`error:${r.error}`);
    else { setMsgPreset('ok'); setNombrePreset(''); }
  };

  const setCampo = (i, k, v) => onChange({ ...e, campos: e.campos.map((c, idx) => (idx === i ? { ...c, [k]: v } : c)) });
  const addCampo = () => onChange({ ...e, campos: [...e.campos, { nombre: '', valor: '', inline: false }] });
  const delCampo = (i) => onChange({ ...e, campos: e.campos.filter((_, idx) => idx !== i) });

  // Barra de formato sobre la descripción (envolver selección / insertar texto).
  const editarDesc = (fn) => {
    const ta = descRef.current;
    const val = e.descripcion || '';
    const s = ta ? (ta.selectionStart ?? val.length) : val.length;
    const en = ta ? (ta.selectionEnd ?? val.length) : val.length;
    const { texto, cursor } = fn(val, s, en);
    set('descripcion', texto);
    requestAnimationFrame(() => { if (ta) { ta.focus(); ta.selectionStart = ta.selectionEnd = cursor; } });
  };
  const envolver = (pre, post) => editarDesc((val, s, en) => {
    const sel = val.slice(s, en);
    const texto = val.slice(0, s) + pre + sel + post + val.slice(en);
    // Sin selección: deja el cursor ENTRE los marcadores para escribir ya estilizado.
    const cursor = sel ? s + pre.length + sel.length + post.length : s + pre.length;
    return { texto, cursor };
  });
  const insertar = (txt) => editarDesc((val, s) => ({ texto: val.slice(0, s) + txt + val.slice(s), cursor: s + txt.length }));

  // Aplica una fuente a la selección de la descripción (o a todo si no hay selección).
  const fuenteDesc = (id) => editarDesc((val, s, en) => {
    const hay = s !== en;
    const ini = hay ? s : 0;
    const fin = hay ? en : val.length;
    const trozo = estilizar(val.slice(ini, fin), id);
    return { texto: val.slice(0, ini) + trozo + val.slice(fin), cursor: ini + trozo.length };
  });

  // Elige la "fuente activa": lo que se escriba a partir de ahora saldrá en ella.
  // Si hay texto seleccionado al elegirla, también lo convierte al momento.
  const elegirFuenteDesc = (id) => {
    setFuenteActiva(id);
    const ta = descRef.current;
    if (ta && ta.selectionStart !== ta.selectionEnd) fuenteDesc(id);
  };

  // onChange de la descripción: si hay fuente activa, estiliza solo lo recién tecleado.
  const onDescChange = (nuevo) => {
    const viejo = e.descripcion || '';
    if (fuenteActiva === 'normal' || nuevo.length <= viejo.length) { set('descripcion', nuevo); return; }
    // Localiza el tramo insertado (prefijo + sufijo común) y lo estiliza.
    let ini = 0;
    const min = Math.min(viejo.length, nuevo.length);
    while (ini < min && viejo[ini] === nuevo[ini]) ini++;
    let finV = viejo.length, finN = nuevo.length;
    while (finV > ini && finN > ini && viejo[finV - 1] === nuevo[finN - 1]) { finV--; finN--; }
    const estilizado = estilizar(nuevo.slice(ini, finN), fuenteActiva);
    const texto = nuevo.slice(0, ini) + estilizado + nuevo.slice(finN);
    set('descripcion', texto);
    const cursor = ini + estilizado.length;
    requestAnimationFrame(() => { const ta = descRef.current; if (ta) { ta.focus(); ta.selectionStart = ta.selectionEnd = cursor; } });
  };

  return (
    <div className="space-y-4">
      {/* Barra de PLANTILLAS: cargar una guardada o guardar la actual. */}
      {conPlantillas && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-elevated px-3 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-bold text-fg"><LayoutTemplate size={15} className="text-brand" /> {t('dashboard.embed_b.presetsTitle')}</span>
          <select
            value=""
            onChange={(ev) => { cargarPlantilla(ev.target.value); ev.target.value = ''; }}
            className={input + ' max-w-[12rem]'}
            disabled={plantillasConEmbed.length === 0}
          >
            <option value="">{plantillasConEmbed.length ? t('dashboard.embed_b.presetLoad') : t('dashboard.embed_b.presetNone')}</option>
            {plantillasConEmbed.map((p) => <option key={p._id} value={p._id}>{p.nombre}</option>)}
          </select>
          <span className="mx-1 h-5 w-px bg-line" />
          <input
            value={nombrePreset}
            onChange={(ev) => { setNombrePreset(ev.target.value); setMsgPreset(''); }}
            placeholder={t('dashboard.embed_b.presetName')}
            maxLength={80}
            className={input + ' max-w-[11rem]'}
          />
          <button
            type="button"
            onClick={guardarPlantilla}
            disabled={!nombrePreset.trim()}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-brand px-3 py-2 text-xs font-bold text-on-brand transition-transform hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save size={14} /> {t('dashboard.embed_b.presetSave')}
          </button>
          {msgPreset === 'ok' && <span className="flex items-center gap-1 text-xs font-semibold text-success"><Check size={14} /> {t('dashboard.embed_b.presetSaved')}</span>}
          {msgPreset.startsWith('error:') && <span className="text-xs font-semibold text-danger">{msgPreset.slice(6)}</span>}
        </div>
      )}

    <div className="grid gap-5 lg:grid-cols-2">
      {/* Formulario */}
      <div className="space-y-4">
        {/* Autor */}
        <div>
          <span className={label}>{t('dashboard.embed_b.author')}</span>
          <div className="flex gap-2">
            <input value={e.autorNombre} onChange={(ev) => set('autorNombre', ev.target.value)} className={input} maxLength={256} placeholder={t('dashboard.embed_b.authorPh')} />
            <SelectorFuente onPick={(id) => set('autorNombre', estilizar(e.autorNombre, id))} t={t} />
          </div>
        </div>
        <label className="block">
          <span className={label}>{t('dashboard.embed_b.authorUrl')}</span>
          <input value={e.autorUrl} onChange={(ev) => set('autorUrl', ev.target.value)} className={input} placeholder="https://…" maxLength={500} />
        </label>
        <CampoImagen titulo={t('dashboard.embed_b.authorIcon')} forma="circulo" url={e.autorIconoUrl} archivo={e.autorIconoArchivo}
          onChange={({ archivo, url }) => onChange({ ...e, autorIconoArchivo: archivo, autorIconoUrl: url })} subirImagen={subirImagen} t={t} />

        {/* Título */}
        <div>
          <span className={label}>{t('dashboard.embed_b.title')}</span>
          <div className="flex gap-2">
            <input value={e.titulo} onChange={(ev) => set('titulo', ev.target.value)} className={input} maxLength={256} />
            <SelectorFuente onPick={(id) => set('titulo', estilizar(e.titulo, id))} t={t} />
          </div>
        </div>
        <label className="block">
          <span className={label}>{t('dashboard.embed_b.titleUrl')}</span>
          <input value={e.tituloUrl} onChange={(ev) => set('tituloUrl', ev.target.value)} className={input} placeholder={t('dashboard.embed_b.titleUrlPh')} maxLength={500} />
        </label>

        {/* Descripción + barra de formato + fuente (sobre la selección) */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-fg">{t('dashboard.embed_b.desc')}</span>
            <SelectorFuente value={fuenteActiva} onPick={elegirFuenteDesc} t={t} />
          </div>
          <BarraFormato onWrap={envolver} onInsert={insertar} t={t} />
          <TextareaCanales ref={descRef} canales={canales} value={e.descripcion} onChange={(ev) => onDescChange(ev.target.value)} onValor={(v) => set('descripcion', v)} rows={5} className={input} maxLength={4096} />
          <p className="mt-1 text-xs text-muted">{t('dashboard.embed_b.descHint')}</p>
        </div>

        {/* Color + paletas + fecha */}
        <div>
          <span className={label}>{t('dashboard.embed_b.color')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(e.color) ? e.color : '#5865F2'} onChange={(ev) => set('color', ev.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-bg" />
            <div className="flex flex-wrap gap-1.5">
              {PALETAS_COLOR.map((c) => (
                <button key={c} type="button" onClick={() => set('color', c)} title={c} style={{ backgroundColor: c }} className={`h-6 w-6 rounded-full border ${e.color?.toLowerCase() === c ? 'border-fg ring-2 ring-brand' : 'border-line'}`} />
              ))}
            </div>
            <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-fg">
              <input type="checkbox" checked={e.fecha} onChange={(ev) => set('fecha', ev.target.checked)} className="h-4 w-4 cursor-pointer" />
              {t('dashboard.embed_b.timestamp')}
            </label>
          </div>
        </div>

        <CampoImagen titulo={t('dashboard.embed_b.image')} forma="ancho" url={e.imagenUrl} archivo={e.imagenArchivo}
          onChange={({ archivo, url }) => onChange({ ...e, imagenArchivo: archivo, imagenUrl: url })} subirImagen={subirImagen} t={t} />
        <CampoImagen titulo={t('dashboard.embed_b.thumb')} forma="cuadrado" url={e.miniaturaUrl} archivo={e.miniaturaArchivo}
          onChange={({ archivo, url }) => onChange({ ...e, miniaturaArchivo: archivo, miniaturaUrl: url })} subirImagen={subirImagen} t={t} />

        {/* Pie + icono */}
        <label className="block">
          <span className={label}>{t('dashboard.embed_b.footer')}</span>
          <input value={e.footer} onChange={(ev) => set('footer', ev.target.value)} className={input} maxLength={2048} />
        </label>
        <CampoImagen titulo={t('dashboard.embed_b.footerIcon')} forma="circulo" url={e.footerIconoUrl} archivo={e.footerIconoArchivo}
          onChange={({ archivo, url }) => onChange({ ...e, footerIconoArchivo: archivo, footerIconoUrl: url })} subirImagen={subirImagen} t={t} />

        {/* Campos */}
        <div className="border-t border-line pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold text-fg">{t('dashboard.embed_b.fields')}</span>
            <button type="button" onClick={addCampo} className="flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-brand">
              <Plus size={14} /> {t('dashboard.embed_b.addField')}
            </button>
          </div>
          <div className="space-y-3">
            {e.campos.map((c, i) => (
              <div key={i} className="rounded-2xl border border-line bg-bg p-3">
                <div className="flex gap-2">
                  <input value={c.nombre} onChange={(ev) => setCampo(i, 'nombre', ev.target.value)} className={input} placeholder={t('dashboard.embed_b.fieldName')} maxLength={256} />
                  <button type="button" onClick={() => delCampo(i)} className="shrink-0 rounded-xl border border-line px-2 text-muted transition-colors hover:text-danger"><Trash2 size={15} /></button>
                </div>
                <div className="mt-2"><TextareaCanales canales={canales} value={c.valor} onChange={(ev) => setCampo(i, 'valor', ev.target.value)} onValor={(v) => setCampo(i, 'valor', v)} rows={2} className={input} placeholder={t('dashboard.embed_b.fieldValue')} maxLength={1024} /></div>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-muted">
                  <input type="checkbox" checked={!!c.inline} onChange={(ev) => setCampo(i, 'inline', ev.target.checked)} className="h-3.5 w-3.5 cursor-pointer" />
                  {t('dashboard.embed_b.inline')}
                </label>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Vista previa */}
      <div className="lg:sticky lg:top-4 lg:self-start">
        <Preview e={conEjemplos(e, variables)} t={t} texto={variables ? rellenarEjemplo(texto, variables) : texto} botones={botones} marca={marca} />
      </div>
    </div>
    </div>
  );
}
