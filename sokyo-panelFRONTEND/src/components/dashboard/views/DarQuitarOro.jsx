// Juegos y economía → «Dar o quitar oro» (2.9.11): el staff busca a un miembro, ve su saldo, escribe la cantidad
// (hasta 10.000 cada vez) y pulsa «Dar» o «Quitar». Antes de confirmar se ve cómo quedará el saldo. Quitar nunca baja de 0.
// Cada cambio queda en Registros (y en el canal de logs) y, si la casilla está marcada, se avisa al miembro por privado.
// API: GET/POST /api/config/:guildId/economia/oro (api/routes/experiencia.js, utils/oroStaff.js).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Plus, Minus } from 'lucide-react';
import { apiFetch, procesarRespuesta } from '../../../lib/api';
import { preguntar } from '../../../lib/preguntar';
import CajaBusqueda from '../../ui/CajaBusqueda';
import { Avatar } from '../../ui/primitives';
import Plegable from '../Plegable';

const MAX_VEZ = 10000; // como utils/oroStaff.js (MAX_VEZ)

export default function DarQuitarOro({ guildId }) {
  const { t, i18n } = useTranslation();
  const k = (c, o) => t(`dashboard.economia_v.darOro.${c}`, o);
  const fmt = (v) => Number(v || 0).toLocaleString(i18n.language?.startsWith('es') ? 'es-ES' : 'en-US');
  const oro = (v) => k('oro', { count: Number(v), n: fmt(v) });

  const [q, setQ] = useState('');
  const [resultados, setResultados] = useState({ q: '', lista: [] });
  const [persona, setPersona] = useState(null);
  const [saldo, setSaldo] = useState(null); // null = cargando
  const [cantidad, setCantidad] = useState('');
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState(null); // { tipo: 'ok' | 'error', texto }

  // Buscador de miembros (los 10 primeros que coinciden), con una pequeña espera entre teclas.
  useEffect(() => {
    const texto = q.trim();
    if (!texto || persona || !guildId) return undefined;
    const id = setTimeout(() => {
      apiFetch(`/api/servidor/miembros?guildId=${encodeURIComponent(guildId)}&q=${encodeURIComponent(texto)}`)
        .then(procesarRespuesta).then((d) => setResultados({ q: texto, lista: Array.isArray(d) ? d : [] }))
        .catch(() => setResultados({ q: texto, lista: [] }));
    }, 250);
    return () => clearTimeout(id);
  }, [q, guildId, persona]);
  const lista = q.trim() && resultados.q === q.trim() ? resultados.lista : [];

  const leerSaldo = (m) => apiFetch(`/api/config/${guildId}/economia/oro?userId=${encodeURIComponent(m.id)}`).then(procesarRespuesta);
  const elegir = async (m) => {
    setPersona(m); setSaldo(null); setMensaje(null); setCantidad(''); setMotivo('');
    try { const d = await leerSaldo(m); setSaldo(d.balance || 0); } catch (e) { setSaldo(0); setMensaje({ tipo: 'error', texto: e.message || k('errorSaldo') }); }
  };
  const cambiarPersona = () => { setPersona(null); setSaldo(null); setQ(''); setMensaje(null); };

  const n = Number(cantidad);
  const valida = Number.isInteger(n) && n >= 1 && n <= MAX_VEZ;
  const base = saldo ?? 0;
  const trasDar = base + (valida ? n : 0);
  const trasQuitar = Math.max(0, base - (valida ? n : 0));

  const hacer = async (tipo) => {
    if (!valida) { setMensaje({ tipo: 'error', texto: k('cantidadMal', { n: fmt(MAX_VEZ) }) }); return; }
    const b = tipo === 'dar' ? trasDar : trasQuitar;
    const real = tipo === 'dar' ? n : base - trasQuitar;
    const texto = k(tipo === 'dar' ? 'confirmarDar' : 'confirmarQuitar', { oro: oro(real || n), nombre: persona.displayName, a: fmt(base), b: fmt(b) });
    if (!(await preguntar(texto, { peligro: tipo === 'quitar', si: k(tipo) }))) return;
    setOcupado(true); setMensaje(null);
    try {
      const res = await apiFetch(`/api/config/${guildId}/economia/oro`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: persona.id, tipo, cantidad: n, motivo: motivo.trim(), aviso }),
      });
      const d = await procesarRespuesta(res);
      setSaldo(d.despues);
      const partes = [k(tipo === 'dar' ? 'hechoDar' : 'hechoQuitar', { oro: oro(d.cambio), nombre: persona.displayName, b: oro(d.despues) })];
      if (aviso && d.cambio > 0) partes.push(k(d.avisado ? 'avisado' : 'noAvisado'));
      partes.push(k('quedan', { count: d.quedan }));
      setMensaje({ tipo: 'ok', texto: partes.join(' ') });
      setCantidad(''); setMotivo('');
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e.message || k('error') });
    } finally { setOcupado(false); }
  };

  const boton = 'sk-foco inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold disabled:opacity-50';
  return (
    <Plegable id="economia-dar-oro" emoji="🪙" titulo={k('titulo')} sub={k('sub')} resumen={k('resumen', { n: fmt(MAX_VEZ) })} estado="on">
      <div data-help="economia-dar-oro" className="rounded-3xl border border-line bg-card p-5 shadow-soft">
        {!persona ? (
          <>
            <CajaBusqueda valor={q} onCambio={setQ} texto={k('buscar')} />
            {lista.length > 0 && (
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {lista.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => elegir(m)} className="sk-foco flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-bg px-3 py-2 text-left hover:border-brand/50">
                      <Avatar src={m.avatar} name={m.displayName} size={28} />
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold text-fg">{m.displayName}</span><span className="block truncate text-[11px] text-muted">@{m.username}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {q.trim() && resultados.q === q.trim() && !lista.length && <p className="mt-2 text-sm text-muted">{k('sinResultados')}</p>}
          </>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar src={persona.avatar} name={persona.displayName} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-fg">{persona.displayName}</p>
                <p className="text-sm text-muted">{k('saldo')}: <span className="font-mono font-bold text-fg">{saldo === null ? <Loader2 size={14} className="inline animate-spin" /> : `🪙 ${fmt(saldo)}`}</span></p>
              </div>
              <button type="button" onClick={cambiarPersona} className={`${boton} border border-line bg-elevated/50 text-fg hover:border-brand/50`}>{k('cambiar')}</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">{k('cantidad')}</span>
                <input type="number" inputMode="numeric" min={1} max={MAX_VEZ} step={1} value={cantidad} onChange={(e) => { setCantidad(e.target.value); if (mensaje?.tipo === 'error') setMensaje(null); }}
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-bg px-3 text-sm text-fg outline-none focus:border-brand" />
                <span className="mt-1 block text-xs text-muted">{k('max', { n: fmt(MAX_VEZ) })}</span>
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">{k('motivo')}</span>
                <input type="text" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={k('motivoHint')}
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-bg px-3 text-sm text-fg outline-none focus:border-brand" />
              </label>
            </div>
            {valida && saldo !== null && (
              <div className="rounded-2xl bg-elevated/50 px-4 py-3 text-sm text-fg" aria-live="polite">
                <p>{k('quedaDar', { a: fmt(base), b: fmt(trasDar) })}</p>
                <p>{k('quedaQuitar', { a: fmt(base), b: fmt(trasQuitar) })}</p>
                {n > base && <p className="mt-1 text-xs text-warn">{k('soloTiene', { n: fmt(base) })}</p>}
              </div>
            )}
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-fg">
              <input type="checkbox" checked={aviso} onChange={(e) => setAviso(e.target.checked)} className="h-5 w-5 accent-[var(--color-brand,#6366f1)]" />
              {k('avisar')}
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={ocupado || saldo === null} onClick={() => hacer('dar')} className={`${boton} flex-1 bg-success/15 text-success hover:bg-success/25 sm:flex-none`}>
                {ocupado ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} {k('dar')}
              </button>
              <button type="button" disabled={ocupado || saldo === null || saldo === 0} onClick={() => hacer('quitar')} className={`${boton} flex-1 bg-danger/10 text-danger hover:bg-danger/20 sm:flex-none`}>
                {ocupado ? <Loader2 size={15} className="animate-spin" /> : <Minus size={15} />} {k('quitar')}
              </button>
            </div>
          </div>
        )}
        {mensaje && <p role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={`mt-3 text-sm ${mensaje.tipo === 'error' ? 'text-danger' : 'text-success'}`}>{mensaje.texto}</p>}
      </div>
    </Plegable>
  );
}
