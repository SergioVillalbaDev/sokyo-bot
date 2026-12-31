// Propietario → «Bots ayudantes de voz» (2.9.22, solo propietarios del bot). Cada ayudante es otra aplicación de
// Discord que deja a «Bot que habla» estar en varias llamadas del mismo servidor a la vez (Discord solo deja una
// conexión de voz por bot y servidor). La guía de 4 pasos: crear la aplicación en Discord (eso no se puede hacer solo),
// copiar su token, pegarlo (el bot lo comprueba, le pone nombre y foto y lo guarda cifrado) e invitarlo. El token
// nunca se vuelve a ver aquí (solo sus 4 últimos caracteres). API: /api/owner/voces (api/routes/voz.js).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, Plus, Trash2, Loader2, KeyRound, ExternalLink } from 'lucide-react';
import { Avatar } from '../../ui/primitives';
import { tarjeta, campo, CabeceraTarjeta, Aviso } from './crecimientoShared';
import { apiFetch } from '../../../lib/api';
import { borrarConDeshacer, sinPendientes } from '../../../lib/borrarConDeshacer';

async function llamar(ruta, opciones) {
  try {
    const r = await apiFetch(ruta, opciones);
    const datos = await r.json().catch(() => ({}));
    return { ok: r.ok, datos };
  } catch { return { ok: false, datos: {} }; }
}

const PORTAL = 'https://discord.com/developers/applications';
const ENLACE = 'mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-3.5 py-2 text-xs font-bold text-fg hover:border-brand';

function Paso({ n, texto, children }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-brand text-xs font-bold text-on-brand">{n}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg/90">{texto}</p>
        {children}
      </div>
    </li>
  );
}

// El botón de invitar al servidor elegido en el panel y, plegados, los de los demás.
function Invitar({ a, guildId, t }) {
  const aqui = (a.invitaciones || []).find((i) => i.guildId === guildId);
  const otros = (a.invitaciones || []).filter((i) => i.guildId !== guildId && !i.dentro);
  return (
    <div className="w-full">
      {aqui && (aqui.dentro
        ? <p className="mt-2 text-xs font-semibold text-success">{t('dashboard.ownerVoces.yaDentro')}</p>
        : <a href={aqui.url} target="_blank" rel="noopener noreferrer" className={ENLACE}><Plus size={14} /> {t('dashboard.ownerVoces.invitarAqui')}</a>)}
      {otros.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer py-2 text-xs font-bold text-brand">{t('dashboard.ownerVoces.otros', { count: otros.length })}</summary>
          <div className="flex flex-wrap gap-x-2">
            {otros.map((i) => <a key={i.guildId} href={i.url} target="_blank" rel="noopener noreferrer" className={ENLACE}>{t('dashboard.ownerVoces.invitarEn', { servidor: i.nombre })}</a>)}
          </div>
        </details>
      )}
    </div>
  );
}

const COLOR = { conectado: 'bg-success/10 text-success', conectando: 'bg-elevated text-muted', error: 'bg-danger/10 text-danger', sinClave: 'bg-warn/10 text-warn', apagado: 'bg-elevated text-muted' };

export default function OwnerVocesView({ dash }) {
  const { t } = useTranslation();
  const [datos, setDatos] = useState(null);
  const [token, setToken] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'error', texto }
  const [nuevoId, setNuevoId] = useState(null); // el recién añadido: sus botones de invitar salen en el paso 4

  const cargar = async () => {
    const { ok, datos: d } = await llamar('/api/owner/voces');
    // Una recarga que falla (p. ej. al volver a la pestaña sin conexión) no borra lo que ya se veía.
    setDatos((antes) => (ok ? { ...d, ayudantes: sinPendientes(d.ayudantes || []) }
      : antes && !antes.error ? antes : { error: d.error || t('dashboard.ownerVoces.loadErr') }));
  };
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Al volver de invitarlo en otra pestaña, se ve que ya está dentro.
  useEffect(() => {
    window.addEventListener('focus', cargar);
    return () => window.removeEventListener('focus', cargar);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!datos) return <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={16} className="animate-spin" /> {t('dashboard.loading')}</p>;
  if (datos.error) return <Aviso tipo="alerta">{datos.error}</Aviso>;

  const lleno = datos.ayudantes.length >= (datos.max || 5);
  const nuevo = datos.ayudantes.find((a) => a.id === nuevoId);
  const anadir = async (e) => {
    e.preventDefault();
    if (!token.trim() || ocupado) return;
    setOcupado(true); setAviso(null);
    const { ok, datos: d } = await llamar('/api/owner/voces', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token.trim() }) });
    setOcupado(false);
    if (!ok) { setAviso({ tipo: 'error', texto: d.error || t('dashboard.ownerVoces.addErr') }); return; }
    setToken('');
    const pegas = (d.avisos || []).map((x) => t(x === 'nombre' ? 'dashboard.ownerVoces.sinNombre' : 'dashboard.ownerVoces.sinFoto'));
    setAviso({ tipo: 'ok', texto: [t('dashboard.ownerVoces.added', { nombre: d.ayudante?.nombre || '' }), ...pegas].join(' ') });
    setNuevoId(d.ayudante?.id || null);
    cargar();
  };
  const quitar = (a) => borrarConDeshacer({
    clave: a.id,
    texto: t('dashboard.ownerVoces.removed', { nombre: a.nombre }),
    ocultar: () => setDatos((x) => ({ ...x, ayudantes: x.ayudantes.filter((y) => y.id !== a.id) })),
    restaurar: cargar,
    borrar: async ({ keepalive } = {}) => (await llamar(`/api/owner/voces/${a.id}`, { method: 'DELETE', keepalive })).ok,
  });

  return (
    <div className="space-y-5">
      <Aviso>{t('dashboard.ownerVoces.intro')}</Aviso>

      <div className={tarjeta} data-help="voces-anadir">
        <CabeceraTarjeta icono={Plus} titulo={t('dashboard.ownerVoces.addTitle')} />
        <ol className="mt-3 space-y-4">
          <Paso n={1} texto={t('dashboard.ownerVoces.paso1')}>
            <a href={`${PORTAL}?new_application=true`} target="_blank" rel="noopener noreferrer" className={ENLACE}>
              <ExternalLink size={14} /> {t('dashboard.ownerVoces.crear')}
            </a>
          </Paso>
          <Paso n={2} texto={t('dashboard.ownerVoces.paso2')}>
            <a href={`${PORTAL}/select/bot`} target="_blank" rel="noopener noreferrer" className={ENLACE}>
              <ExternalLink size={14} /> {t('dashboard.ownerVoces.abrirBot')}
            </a>
          </Paso>
          <Paso n={3} texto={t('dashboard.ownerVoces.paso3')}>
            <form onSubmit={anadir} className="mt-2 flex flex-col gap-2 sm:flex-row">
              <label className="min-w-0 flex-1">
                <span className="sr-only">{t('dashboard.ownerVoces.tokenLabel')}</span>
                <input type="password" autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} disabled={lleno || ocupado}
                  placeholder={t('dashboard.ownerVoces.tokenPlaceholder')} className={campo} />
              </label>
              <button type="submit" disabled={lleno || ocupado || !token.trim()}
                className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft disabled:cursor-not-allowed disabled:opacity-50">
                {ocupado ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
                {ocupado ? t('dashboard.ownerVoces.checking') : t('dashboard.ownerVoces.add')}
              </button>
            </form>
            <p className="mt-2 text-xs text-muted">{lleno ? t('dashboard.ownerVoces.full', { max: datos.max }) : t('dashboard.ownerVoces.tokenHint')}</p>
            {aviso && <p role="status" className={`mt-2 text-sm font-semibold ${aviso.tipo === 'ok' ? 'text-success' : 'text-danger'}`}>{aviso.texto}</p>}
          </Paso>
          <Paso n={4} texto={t('dashboard.ownerVoces.paso4')}>
            {nuevo ? <Invitar a={nuevo} guildId={dash?.guildId} t={t} /> : <p className="mt-1 text-xs text-muted">{t('dashboard.ownerVoces.paso4antes')}</p>}
            <p className="mt-2 text-xs text-muted">{t('dashboard.ownerVoces.privado')}</p>
          </Paso>
        </ol>
      </div>

      <div className={tarjeta} data-help="voces-lista">
        <CabeceraTarjeta icono={Bot} titulo={t('dashboard.ownerVoces.listTitle', { count: datos.ayudantes.length, max: datos.max })} />
        {datos.ayudantes.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t('dashboard.ownerVoces.empty')}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {datos.ayudantes.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-bg px-3 py-2.5">
                <Avatar src={a.avatar} name={a.nombre} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-fg">{a.nombre}</span>
                  <span className="block text-xs text-muted">
                    {t('dashboard.ownerVoces.tokenEnds', { fin: a.ultimos4 })}
                    {a.servidores !== null && a.servidores !== undefined ? ` · ${t('dashboard.ownerVoces.servers', { count: a.servidores })}` : ''}
                  </span>
                  {a.error && <span className="block text-xs text-danger">{a.estado === 'sinClave' ? t('dashboard.ownerVoces.sinClave') : a.error}</span>}
                </span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${COLOR[a.estado] || COLOR.apagado}`}>{t(`dashboard.ownerVoces.estado.${a.estado}`, { defaultValue: a.estado })}</span>
                <a href={`${PORTAL}/${a.id}/bot`} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-xl border border-line p-2 text-muted hover:text-fg"
                  aria-label={t('dashboard.ownerVoces.privadoAbrir', { nombre: a.nombre })} title={t('dashboard.ownerVoces.privadoAbrir', { nombre: a.nombre })}>
                  <ExternalLink size={16} />
                </a>
                <button type="button" onClick={() => quitar(a)} className="shrink-0 rounded-xl border border-line p-2 text-muted hover:text-danger"
                  aria-label={t('dashboard.ownerVoces.remove', { nombre: a.nombre })} title={t('dashboard.ownerVoces.remove', { nombre: a.nombre })}>
                  <Trash2 size={16} />
                </button>
                {a.id !== nuevoId && <Invitar a={a} guildId={dash?.guildId} t={t} />}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">{t('dashboard.ownerVoces.inviteHint')}</p>
      </div>
    </div>
  );
}
