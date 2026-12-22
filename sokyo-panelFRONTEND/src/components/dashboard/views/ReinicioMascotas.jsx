// 🔄 Empezar de cero con las mascotas (2.7.26): a un miembro (confirmando con su nombre) o a todo el servidor
// («temporada nueva», escribiendo el nombre del servidor). Todo se puede deshacer durante 7 días.
// API: /modulos/compis/reinicio (api/routes/modulos.js → utils/reinicioMascotas.js).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw, Search, Undo2, Users } from 'lucide-react';
import { Avatar } from '../../ui/primitives';
import { tarjeta, campo, CabeceraTarjeta, Aviso } from './crecimientoShared';

const igual = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase() && String(a || '').trim() !== '';

export default function ReinicioMascotas({ dash, onCambio }) {
  const { t, i18n } = useTranslation();
  const { cargarModulo, accionModulo } = dash;
  const [datos, setDatos] = useState(null);
  const [q, setQ] = useState('');
  const [elegido, setElegido] = useState(null);   // miembro a reiniciar
  const [nombre, setNombre] = useState('');       // lo que escribe para confirmar (miembro)
  const [nombreSrv, setNombreSrv] = useState(''); // lo que escribe para confirmar (servidor)
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);       // { tipo: 'ok' | 'alerta', texto }
  const pedida = useRef(0);

  const cargar = useCallback(async (texto = '') => {
    const n = ++pedida.current;
    const r = await cargarModulo(`compis/reinicio${texto ? `?q=${encodeURIComponent(texto)}` : ''}`);
    if (n === pedida.current) setDatos(r);
  }, [cargarModulo]);
  useEffect(() => { cargar(''); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const buscar = (v) => { setQ(v); cargar(v.trim()); };
  const fecha = (d) => new Date(d).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
  const hecho = async (r, textoOk) => {
    setOcupado(false);
    if (r.error) { setAviso({ tipo: 'alerta', texto: r.error }); return false; }
    setAviso({ tipo: 'ok', texto: textoOk });
    await cargar(q.trim());
    onCambio?.();
    return true;
  };

  const reiniciarMiembro = async () => {
    setOcupado(true);
    const r = await accionModulo('compis/reinicio/miembro', 'POST', { userId: elegido.id, confirmar: nombre });
    if (await hecho(r, t('dashboard.compis_v.reinicio.okMiembro', { n: elegido.nombre, m: r.mascotas }))) { setElegido(null); setNombre(''); }
  };
  const reiniciarServidor = async () => {
    setOcupado(true);
    const r = await accionModulo('compis/reinicio/servidor', 'POST', { confirmar: nombreSrv });
    if (await hecho(r, t('dashboard.compis_v.reinicio.okServidor', { p: r.personas, m: r.mascotas }))) setNombreSrv('');
  };
  const deshacer = async (cuerpo) => {
    setOcupado(true);
    const r = await accionModulo('compis/reinicio/deshacer', 'POST', cuerpo);
    await hecho(r, t('dashboard.compis_v.reinicio.okDeshacer'));
  };

  if (!datos) return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;
  if (datos.error) return <Aviso tipo="alerta">{datos.error}</Aviso>;
  const copias = datos.copias || [];

  return (
    <div className="space-y-4">
      <Aviso>{t('dashboard.compis_v.reinicio.que')}</Aviso>
      {aviso && (
        <div role="status" className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${aviso.tipo === 'ok' ? 'border-success/40 bg-success/10 text-success' : 'border-warning/40 bg-warning/10 text-warning'}`}>{aviso.texto}</div>
      )}

      {/* A un miembro */}
      <div className={tarjeta}>
        <CabeceraTarjeta icono={Users} titulo={t('dashboard.compis_v.reinicio.miembroTit')} />
        <p className="mt-1 text-xs text-muted">{t('dashboard.compis_v.reinicio.miembroSub')}</p>
        <div className="relative mt-3">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className={`${campo} pl-9`} value={q} onChange={(e) => buscar(e.target.value)} placeholder={t('dashboard.compis_v.reinicio.buscar')} aria-label={t('dashboard.compis_v.reinicio.buscar')} />
        </div>
        {(datos.miembros || []).length === 0 ? (
          <p className="mt-3 text-sm italic text-muted">{q ? t('dashboard.compis_v.reinicio.nadieAsi') : t('dashboard.compis_v.reinicio.nadie')}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {datos.miembros.map((m) => (
              <li key={m.id} className="rounded-2xl border border-line bg-bg px-3 py-2">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar src={m.avatar} name={m.nombre} size={28} />
                  <span className="min-w-0 flex-1 truncate text-sm text-fg"><b>{m.nombre}</b> <span className="text-muted">· {t('dashboard.compis_v.reinicio.tiene', { count: m.mascotas })}</span></span>
                  {elegido?.id !== m.id && (
                    <button type="button" disabled={ocupado} onClick={() => { setElegido(m); setNombre(''); setAviso(null); }}
                      className="sk-foco inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-xs font-bold text-fg hover:border-danger hover:text-danger disabled:opacity-50">
                      <RotateCcw size={14} /> {t('dashboard.compis_v.reinicio.reiniciar')}
                    </button>
                  )}
                </div>
                {elegido?.id === m.id && (
                  <div className="mt-3 rounded-xl border border-danger/40 bg-danger/5 p-3">
                    <p className="text-xs text-fg">{t('dashboard.compis_v.reinicio.confirmaMiembro', { n: m.nombre })}</p>
                    <input className={`${campo} mt-2`} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={m.nombre} aria-label={t('dashboard.compis_v.reinicio.escribeNombre')} autoComplete="off" />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" disabled={ocupado || !igual(nombre, m.nombre)} onClick={reiniciarMiembro}
                        className="sk-foco min-h-[40px] rounded-xl bg-danger px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{t('dashboard.compis_v.reinicio.siMiembro', { n: m.nombre })}</button>
                      <button type="button" onClick={() => setElegido(null)} className="sk-foco min-h-[40px] rounded-xl border border-line px-4 py-2 text-sm font-bold text-fg">{t('dashboard.compis_v.reinicio.cancelar')}</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Lo que se puede deshacer */}
      {(copias.length > 0 || datos.lote) && (
        <div className={tarjeta}>
          <CabeceraTarjeta icono={Undo2} titulo={t('dashboard.compis_v.reinicio.deshacerTit')} />
          <p className="mt-1 text-xs text-muted">{t('dashboard.compis_v.reinicio.deshacerSub')}</p>
          <ul className="mt-3 space-y-2">
            {datos.lote && (
              <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-bg px-3 py-2">
                <span className="min-w-0 flex-1 text-sm text-fg"><b>{t('dashboard.compis_v.reinicio.todoServidor')}</b> <span className="text-muted">· {t('dashboard.compis_v.reinicio.loteInfo', { p: datos.lote.personas, m: datos.lote.mascotas, f: fecha(datos.lote.caduca) })}</span></span>
                <button type="button" disabled={ocupado} onClick={() => deshacer({ lote: datos.lote.lote })}
                  className="sk-foco inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-success/15 px-3 py-1.5 text-xs font-bold text-success disabled:opacity-50"><Undo2 size={14} /> {t('dashboard.compis_v.reinicio.deshacer')}</button>
              </li>
            )}
            {copias.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-bg px-3 py-2">
                <Avatar src={c.usuario?.avatar} name={c.usuario?.nombre} size={28} />
                <span className="min-w-0 flex-1 text-sm text-fg"><b>{c.usuario?.nombre}</b> <span className="text-muted">· {t(c.tipo === 'propio' ? 'dashboard.compis_v.reinicio.copiaPropia' : 'dashboard.compis_v.reinicio.copiaAdmin', { m: c.mascotas, por: c.por, f: fecha(c.caduca) })}</span></span>
                <button type="button" disabled={ocupado} onClick={() => deshacer({ id: c.id })}
                  className="sk-foco inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-success/15 px-3 py-1.5 text-xs font-bold text-success disabled:opacity-50"><Undo2 size={14} /> {t('dashboard.compis_v.reinicio.deshacer')}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Todo el servidor */}
      <div className={`${tarjeta} border-danger/30`}>
        <CabeceraTarjeta icono={RotateCcw} titulo={t('dashboard.compis_v.reinicio.servidorTit')} />
        <p className="mt-1 text-xs text-muted">{t('dashboard.compis_v.reinicio.servidorSub', { p: datos.personas, m: datos.mascotas })}</p>
        {datos.lote ? (
          <p className="mt-3 text-sm text-muted">{t('dashboard.compis_v.reinicio.yaHay', { f: fecha(datos.lote.caduca) })}</p>
        ) : datos.personas === 0 ? (
          <p className="mt-3 text-sm italic text-muted">{t('dashboard.compis_v.reinicio.nadie')}</p>
        ) : (
          <div className="mt-3">
            <p className="text-xs text-fg">{t('dashboard.compis_v.reinicio.confirmaServidor', { n: datos.servidor })}</p>
            <input className={`${campo} mt-2`} value={nombreSrv} onChange={(e) => setNombreSrv(e.target.value)} placeholder={datos.servidor} aria-label={t('dashboard.compis_v.reinicio.escribeServidor')} autoComplete="off" />
            <button type="button" disabled={ocupado || !igual(nombreSrv, datos.servidor)} onClick={reiniciarServidor}
              className="sk-foco mt-2 min-h-[40px] rounded-xl bg-danger px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{ocupado ? t('dashboard.compis_v.reinicio.trabajando') : t('dashboard.compis_v.reinicio.siServidor')}</button>
          </div>
        )}
      </div>
      <p className="text-xs text-muted">{t('dashboard.compis_v.reinicio.discord')}</p>
    </div>
  );
}
