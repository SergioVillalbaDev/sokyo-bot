// «Presentación de Sokyo»: un mensaje fijo que explica qué es el bot y por dónde empezar (utils/presentacionSokyo.js).
// Se mantiene al día solo; aquí solo se elige el canal, se publica y se avisa si lo han borrado.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Send, Loader2, Check, ExternalLink, AlertTriangle } from 'lucide-react';
import { tarjeta, Campo, SelectCanal } from './crecimientoShared';
import Plegable from '../Plegable';

export default function PresentacionSokyo({ dash }) {
  const { t } = useTranslation();
  const { canales = [], guildId, cargarPresentacionSokyo, publicarPresentacionSokyo } = dash;
  const [info, setInfo] = useState(undefined); // undefined: cargando · null: no se ha podido mirar · { publicado, canalId, mensajeId, existe }
  const [elegido, setElegido] = useState('');
  const [estado, setEstado] = useState(null); // null | 'publicando' | { ok, texto, url }

  useEffect(() => {
    let vivo = true;
    cargarPresentacionSokyo?.().then((d) => { if (vivo) setInfo(d); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  const k = (clave, datos) => t(`dashboard.presentacionSokyo.${clave}`, datos);
  const nombreCanal = (id) => canales.find((c) => c.id === id)?.nombre || '';
  const borrado = !!info?.publicado && info.existe === false;
  const visible = !!info?.publicado && !borrado;
  const canalId = elegido || (info?.canalId && nombreCanal(info.canalId) ? info.canalId : '');
  const mismoCanal = visible && canalId === info.canalId;

  const publicar = async () => {
    if (!canalId) { setEstado({ ok: false, texto: k('errCanal') }); return; }
    setEstado('publicando');
    const r = await publicarPresentacionSokyo(canalId);
    if (r.ok) {
      setInfo({ publicado: true, existe: true, canalId: r.canalId, mensajeId: r.mensajeId });
      setEstado({ ok: true, texto: k(r.actualizado ? 'okActualizado' : 'okNuevo', { canal: nombreCanal(r.canalId) }), url: r.url });
    } else {
      const clave = { canal: 'errCanal', sin_permiso: 'errPermiso', acceso: 'errAcceso', red: 'errRed' }[r.codigo] || 'err';
      setEstado({ ok: false, texto: k(clave) });
    }
  };

  return (
    <Plegable id="micuenta-presentacion" emoji="👋" abierto titulo={k('titulo')} sub={k('sub')}
      resumen={info === undefined ? k('resumenCargando') : info === null ? k('resumenError') : borrado ? k('resumenBorrado') : visible ? k('resumenPublicado', { canal: nombreCanal(info.canalId) || '…' }) : k('resumenSin')}
      estado={borrado || info === null ? 'aviso' : visible ? 'on' : 'off'}>
      <div className={tarjeta}>
        <p className="text-sm leading-relaxed text-muted">{k('desc')}</p>
        {info === null && (
          <p className="mt-3 flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm font-semibold text-warning">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {k('errMirar')}
          </p>
        )}
        {borrado && (
          <p className="mt-3 flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm font-semibold text-warning">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {k('borrado')}
          </p>
        )}
        {visible && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm">
            <Check size={16} className="shrink-0 text-success" />
            <span className="min-w-0 flex-1 font-semibold text-fg">{k('resumenPublicado', { canal: nombreCanal(info.canalId) || '…' })}</span>
            <a href={`https://discord.com/channels/${guildId}/${info.canalId}/${info.mensajeId}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs font-bold text-brand hover:underline">
              {k('ver')} <ExternalLink size={12} />
            </a>
          </div>
        )}
        <div className="mt-4 space-y-4">
          <Campo etiqueta={k('canal')} ayuda={k('canalAyuda')}>
            <SelectCanal canales={canales} value={canalId} onChange={(v) => { setElegido(v); setEstado(null); }} />
          </Campo>
          <button type="button" onClick={publicar} disabled={estado === 'publicando' || info === undefined}
            className="sk-nav-activo sk-foco flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold transition-opacity disabled:opacity-60 sm:w-auto">
            {estado === 'publicando' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            {estado === 'publicando' ? k('publicando') : k(mismoCanal ? 'actualizar' : borrado ? 'volver' : 'publicar')}
          </button>
          {estado && estado !== 'publicando' && (
            <p role="status" className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${estado.ok ? 'border-success/30 bg-success/10 text-success' : 'border-danger/40 bg-danger/10 text-danger'}`}>
              {estado.ok ? <Check size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
              <span className="min-w-0 flex-1">{estado.texto}</span>
              {estado.url && <a href={estado.url} target="_blank" rel="noreferrer" className="shrink-0 underline">{k('ver')}</a>}
            </p>
          )}
          <p className="text-xs text-muted">{k('comando')} <code className="rounded-md bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-fg">{k('comandoTexto')}</code></p>
        </div>
      </div>
    </Plegable>
  );
}
