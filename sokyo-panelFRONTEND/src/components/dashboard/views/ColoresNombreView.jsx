// Roles · Colores de nombre (2.5.8): un mensaje con un botón por color; al pulsarlo, el nombre de esa persona sale de
// ese color en el servidor. Sokyo crea los roles de color solo (sin permisos) y los pone debajo del staff.
// Lógica en utils/coloresNombre.js; rutas en api/routes/modulos.js (colores). Guardar no toca Discord (autoguardado);
// «Publicar» crea/ordena los roles y publica o actualiza el mensaje.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Palette, Plus, Trash2, ArrowUp, ArrowDown, Send, ExternalLink, Users } from 'lucide-react';
import { tarjeta, campo, CabeceraTarjeta, Campo, SelectCanal, SelectRol, Aviso, BotonGuardar } from './crecimientoShared';
import { Vacio } from './modulosShared';
import { irA } from '../../../lib/irA';
import { useModulo } from '../../../hooks/useModulo';
import VistaDiscord from '../VistaDiscord';

const HEX = /^#[0-9a-f]{6}$/i;
const nuevoId = () => Math.random().toString(36).slice(2, 8);
// Al guardar solo se mandan los colores completos (nombre + color): una fila recién añadida y aún sin
// nombre se queda en pantalla con su aviso, sin que el servidor la rechace (informe del probador, 2.6.9).
const soloCompletos = (f) => (f ? { ...f, colores: (f.colores || []).filter((c) => c.nombre?.trim() && HEX.test(c.hex || '')) } : f);
// El estilo de los campos sin su ancho completo (aquí van varios en la misma línea).
const campoLinea = campo.replace('w-full ', '');
// El círculo de color de Discord más parecido: el que lleva cada botón (igual que utils/coloresNombre.js → circuloDe).
const CIRCULOS = [['🔴', 239, 68, 68], ['🟠', 249, 115, 22], ['🟡', 250, 204, 21], ['🟢', 34, 197, 94], ['🔵', 59, 130, 246],
  ['🟣', 168, 85, 247], ['🟤', 146, 64, 14], ['⚫', 40, 40, 40], ['⚪', 235, 235, 235]];
function circuloDe(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return CIRCULOS.reduce((m, c) => ((c[1] - r) ** 2 + (c[2] - g) ** 2 + (c[3] - b) ** 2 < m.d ? { e: c[0], d: (c[1] - r) ** 2 + (c[2] - g) ** 2 + (c[3] - b) ** 2 } : m), { e: '⚪', d: Infinity }).e;
}

export default function ColoresNombreView({ dash }) {
  const { t } = useTranslation();
  const { canales, roles, accionModulo } = dash;
  const { datos, setDatos, form, set, guardar, estado, autoguardado } = useModulo(dash, 'colores', { limpiar: soloCompletos });
  const [publicando, setPublicando] = useState(null); // null | 'enviando' | { tipo, texto, url, avisos }

  if (!datos) return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;
  if (datos.error) return <Aviso tipo="alerta">{datos.error}</Aviso>;
  if (!form) return null;

  const colores = form.colores || [];
  const maximo = datos.maximo || 20;
  const cambiar = (i, k, v) => set('colores')(colores.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const mover = (i, d) => { const l = [...colores]; const [x] = l.splice(i, 1); l.splice(i + d, 0, x); set('colores')(l); };
  const quitar = (i) => set('colores')(colores.filter((_, j) => j !== i));
  const anadir = (hex, nombre = '') => { if (colores.length < maximo) set('colores')([...colores, { id: nuevoId(), nombre, hex }]); };
  const usados = new Set(colores.map((c) => String(c.hex).toLowerCase()));
  const libres = (datos.paleta || []).filter((p) => !usados.has(p.hex.toLowerCase()));
  const validos = colores.filter((c) => c.nombre?.trim() && HEX.test(c.hex || ''));
  const incompleto = validos.length !== colores.length;

  const publicar = async () => {
    setPublicando('enviando');
    // Primero se guarda lo que hay (el autoguardado puede estar esperando).
    if (!(await guardar())) { setPublicando({ tipo: 'alerta', texto: t('dashboard.colores_v.saveFirst') }); return; }
    const r = await accionModulo('colores/publicar', 'POST', {});
    if (r.error) { setPublicando({ tipo: 'alerta', texto: r.error }); return; }
    setDatos((d) => ({ ...d, ...r }));
    setPublicando({ tipo: 'info', texto: t('dashboard.colores_v.published'), url: r.mensajeUrl, avisos: r.avisos || [] });
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.colores_v.intro')}</p>

      <div data-help="colores-config" className={tarjeta}>
        <CabeceraTarjeta icono={Palette} titulo={t('dashboard.colores_v.title')} activo={form.activo} onActivo={set('activo')} />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Campo etiqueta={t('dashboard.colores_v.channel')} ayuda={t('dashboard.colores_v.channelHint')}>
            <SelectCanal canales={canales} value={form.canalId} onChange={set('canalId')} />
          </Campo>
          <Campo etiqueta={t('dashboard.colores_v.onlyRole')} ayuda={t('dashboard.colores_v.onlyRoleHint')}>
            <SelectRol roles={(roles || []).filter((r) => !r.managed)} value={form.rolRequeridoId} onChange={set('rolRequeridoId')} vacio={t('dashboard.colores_v.everyone')} />
          </Campo>
        </div>
        {!datos.puedeRoles && <div className="mt-3"><Aviso tipo="alerta">{t('dashboard.colores_v.noPerms')}</Aviso></div>}
        <div className="mt-3">
          <Aviso tipo="info">
            {datos.debajoDe && !datos.debajoDe.esSokyo
              ? t('dashboard.colores_v.placeBelow', { rol: datos.debajoDe.nombre })
              : t('dashboard.colores_v.placeBelowBot')}
          </Aviso>
        </div>
      </div>

      <div data-help="colores-lista" className={tarjeta}>
        <CabeceraTarjeta icono={Palette} titulo={t('dashboard.colores_v.colors', { n: colores.length, max: maximo })} extra={
          <button type="button" onClick={() => anadir('#ffffff')} disabled={colores.length >= maximo} className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand disabled:opacity-50"><Plus size={15} /> {t('dashboard.colores_v.custom')}</button>
        } />
        {libres.length > 0 && colores.length < maximo && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.colores_v.quickAdd')}</p>
            <div className="flex flex-wrap gap-2">
              {libres.map((p) => (
                <button key={p.hex} type="button" onClick={() => anadir(p.hex, p.nombre)} className="inline-flex items-center gap-2 rounded-full border border-line bg-bg px-3 py-1.5 text-sm text-fg hover:border-brand">
                  <span className="h-3.5 w-3.5 rounded-full" style={{ background: p.hex }} /> {p.nombre}
                </button>
              ))}
              {colores.length === 0 && (
                <button type="button" onClick={() => set('colores')((datos.paleta || []).slice(0, maximo).map((p) => ({ id: nuevoId(), nombre: p.nombre, hex: p.hex })))} className="inline-flex items-center gap-2 rounded-full bg-gradient-brand px-3 py-1.5 text-sm font-bold text-on-brand">
                  ✨ {t('dashboard.colores_v.addAll')}
                </button>
              )}
            </div>
          </div>
        )}
        {colores.length === 0 ? (
          <Vacio icono={Palette} titulo={t('dashboard.colores_v.emptyTitle')} sub={t('dashboard.colores_v.emptySub')} accion={{ texto: t('dashboard.colores_v.emptyBtn'), onClick: () => irA('colores-config') }} />
        ) : (
          <ul className="mt-4 space-y-2">
            {colores.map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-bg p-2.5">
                <input type="color" aria-label={t('dashboard.colores_v.pick')} value={HEX.test(c.hex || '') ? c.hex : '#ffffff'} onChange={(e) => cambiar(i, 'hex', e.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line bg-transparent" />
                <input value={c.nombre || ''} maxLength={40} onChange={(e) => cambiar(i, 'nombre', e.target.value)} placeholder={t('dashboard.colores_v.namePh')} aria-label={t('dashboard.colores_v.name')} className={`${campoLinea} min-w-0 flex-1 basis-28`} />
                <input value={c.hex || ''} maxLength={7} onChange={(e) => cambiar(i, 'hex', e.target.value.trim())} aria-label={t('dashboard.colores_v.hex')} className={`${campoLinea} w-[6.5rem] shrink-0 font-mono`} />
                {datos.usos?.[c.id] > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-1 text-xs text-muted" title={t('dashboard.colores_v.usesHint')}><Users size={12} /> {datos.usos[c.id]}</span>
                )}
                <div className="flex gap-0.5">
                  <button type="button" aria-label={t('dashboard.colores_v.up')} disabled={i === 0} onClick={() => mover(i, -1)} className="rounded-lg p-1.5 text-muted hover:bg-card disabled:opacity-30"><ArrowUp size={15} /></button>
                  <button type="button" aria-label={t('dashboard.colores_v.down')} disabled={i === colores.length - 1} onClick={() => mover(i, 1)} className="rounded-lg p-1.5 text-muted hover:bg-card disabled:opacity-30"><ArrowDown size={15} /></button>
                  <button type="button" aria-label={t('dashboard.colores_v.remove')} onClick={() => quitar(i)} className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/10"><Trash2 size={15} /></button>
                </div>
                {(!c.nombre?.trim() || !HEX.test(c.hex || '')) && <p className="w-full text-xs text-amber-400">{t('dashboard.colores_v.incomplete')}</p>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">{t('dashboard.colores_v.removeHint')}</p>
      </div>

      <div data-help="colores-mensaje" className={tarjeta}>
        <CabeceraTarjeta icono={Send} titulo={t('dashboard.colores_v.message')} />
        <div className="mt-4 grid gap-3">
          <Campo etiqueta={t('dashboard.colores_v.msgTitle')}>
            <input value={form.titulo || ''} maxLength={256} onChange={(e) => set('titulo')(e.target.value)} placeholder={t('dashboard.colores_v.defTitle')} className={campo} />
          </Campo>
          <Campo etiqueta={t('dashboard.colores_v.msgDesc')}>
            <textarea value={form.descripcion || ''} maxLength={1000} rows={3} onChange={(e) => set('descripcion')(e.target.value)} placeholder={t('dashboard.colores_v.defDesc')} className={campo} />
          </Campo>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.colores_v.preview')}</p>
            <VistaDiscord
              embed={{
                titulo: form.titulo || t('dashboard.colores_v.defTitle'),
                descripcion: (form.descripcion || t('dashboard.colores_v.defDesc')) + (form.rolRequeridoId ? `\n\n${t('dashboard.colores_v.onlyFor')}` : ''),
                color: validos[0]?.hex || '#a855f7',
              }}
              botones={[...validos.map((c) => ({ texto: `${circuloDe(c.hex)} ${c.nombre}`, estilo: 'gris' })), ...(validos.length ? [{ texto: `🚫 ${t('dashboard.colores_v.removeBtn')}`, estilo: 'rojo' }] : [])]}
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.colores_v.looks')}</p>
            <div className="rounded-2xl border border-line bg-[#313338] p-3.5">
              {validos.length === 0 ? <p className="text-sm text-[#b5bac1]">{t('dashboard.colores_v.looksEmpty')}</p> : (
                <ul className="space-y-2.5">
                  {validos.slice(0, 8).map((c) => (
                    <li key={c.id} className="flex items-start gap-2.5">
                      <span className="mt-0.5 h-8 w-8 shrink-0 rounded-full" style={{ background: `${c.hex}33` }} />
                      <span className="min-w-0 text-sm">
                        <b style={{ color: c.hex }}>{c.nombre}</b> <span className="text-[11px] text-[#949ba4]">{t('dashboard.colores_v.today')}</span>
                        <span className="block text-[#dbdee1]">{t('dashboard.colores_v.sample')}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      <div data-help="colores-publicar" className={tarjeta}>
        <CabeceraTarjeta icono={Send} titulo={t('dashboard.colores_v.publishTitle')} />
        {datos.publicado ? (
          <p className="mt-2 text-sm text-muted">
            {t('dashboard.colores_v.isPublished')}{' '}
            <a href={datos.publicado.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">{t('dashboard.colores_v.open')} <ExternalLink size={13} /></a>
          </p>
        ) : <p className="mt-2 text-sm text-muted">{t('dashboard.colores_v.notPublished')}</p>}
        {datos.sinPublicar && <div className="mt-3"><Aviso tipo="alerta">{t('dashboard.colores_v.pending')}</Aviso></div>}
        {!form.activo && <div className="mt-3"><Aviso tipo="info">{t('dashboard.colores_v.offHint')}</Aviso></div>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={publicar} disabled={publicando === 'enviando' || !form.canalId || !validos.length || incompleto}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-bold text-on-brand disabled:opacity-50">
            <Send size={15} /> {publicando === 'enviando' ? t('dashboard.colores_v.publishing') : datos.publicado ? t('dashboard.colores_v.update') : t('dashboard.colores_v.publish')}
          </button>
          <BotonGuardar estado={estado} onClick={guardar} autoguardado={autoguardado} />
        </div>
        {(!form.canalId || !validos.length || incompleto) && <p className="mt-2 text-xs text-muted">{t('dashboard.colores_v.needs')}</p>}
        {publicando && publicando !== 'enviando' && (
          <div className="mt-3 space-y-2">
            <Aviso tipo={publicando.tipo}>
              {publicando.texto}{' '}
              {publicando.url && <a href={publicando.url} target="_blank" rel="noreferrer" className="font-semibold underline">{t('dashboard.colores_v.open')}</a>}
            </Aviso>
            {(publicando.avisos || []).map((a, i) => <Aviso key={i} tipo="alerta">{a}</Aviso>)}
          </div>
        )}
      </div>
    </div>
  );
}
