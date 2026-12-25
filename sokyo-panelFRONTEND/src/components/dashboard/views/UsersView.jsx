// Usuarios y valoraciones: quién abre tickets, cuántos tiene abiertos y qué nota da al equipo.
// 2.8.2: buscador, ordenar, tarjetas en el móvil (la tabla se cortaba) y «Ver sus tickets».
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Users, ShieldAlert, Ticket } from 'lucide-react';
import { Avatar, Stars, Card } from '../../ui/primitives';
import CajaBusqueda from '../../ui/CajaBusqueda';
import { coincide } from '../../../lib/busqueda';
import i18nPanel from '../../../i18n';

const ORDENES = ['reciente', 'tickets', 'abiertos', 'nota'];
const valorOrden = {
  reciente: (u) => new Date(u.ultimoTicket || 0).getTime() || 0,
  tickets: (u) => u.totalTickets || 0,
  abiertos: (u) => u.ticketsAbiertos || 0,
  nota: (u) => u.ratingMedio || 0,
};

export default function UsersView({ dash }) {
  const { t } = useTranslation();
  const { usuariosStats = [], setObjetivoMod, setActiveTab, setQuery } = dash;
  const [q, setQ] = useState('');
  const [orden, setOrden] = useState('reciente');

  // Salta a la ficha del Centro de Mando con el usuario preseleccionado.
  const verEnModeracion = (userId) => { setObjetivoMod(userId); setActiveTab('mod-centro'); };
  // A la bandeja de tickets, ya filtrada por su nombre.
  const verTickets = (u) => { setQuery?.(u.nombre || ''); setActiveTab('tickets-gestion'); };

  const lista = useMemo(() => usuariosStats
    .filter((u) => coincide(q, u.nombre, u._id))
    .sort((a, b) => valorOrden[orden](b) - valorOrden[orden](a)), [usuariosStats, q, orden]);

  if (usuariosStats.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line py-24 text-center">
        <Users size={48} className="text-muted/50" />
        <p className="mt-4 text-lg font-semibold text-fg">{t('dashboard.users_v.empty')}</p>
        <p className="mt-1 text-sm text-muted">{t('dashboard.users_v.emptyDesc')}</p>
      </div>
    );
  }

  const fecha = (u) => (u.ultimoTicket ? new Date(u.ultimoTicket).toLocaleDateString(i18nPanel.language) : t('dashboard.users_v.unknown'));
  const abiertos = (u) => (u.ticketsAbiertos > 0
    ? <span className="font-semibold text-danger">{t('dashboard.users_v.openCount', { count: u.ticketsAbiertos })}</span>
    : <span className="text-ok">{t('dashboard.users_v.allClosed')}</span>);
  const nota = (u) => (
    <div className="flex items-center gap-2">
      <Stars value={Math.round(u.ratingMedio || 0)} size={14} />
      <span className={`text-sm font-bold ${u.ratingMedio ? 'text-amber-400' : 'text-muted'}`}>
        {u.ratingMedio ? u.ratingMedio.toLocaleString(i18nPanel.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—'}
      </span>
    </div>
  );
  const botones = (u) => (
    <>
      <button type="button" onClick={() => verTickets(u)} className="sk-foco inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-brand/40 hover:text-fg">
        <Ticket size={13} /> {t('dashboard.users_v.verTickets')}
      </button>
      {u._id && (
        <button type="button" onClick={() => verEnModeracion(u._id)} className="sk-foco inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-brand/40 hover:text-fg">
          <ShieldAlert size={13} /> {t('dashboard.users_v.viewInMod')}
        </button>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <CajaBusqueda valor={q} onCambio={setQ} texto={t('dashboard.users_v.buscar')} className="flex-1" />
        <select value={orden} onChange={(e) => setOrden(e.target.value)} aria-label={t('dashboard.users_v.ordenar')} className="rounded-xl border border-line bg-bg px-3 py-2.5 text-sm text-fg outline-none focus:border-brand sm:w-52">
          {ORDENES.map((o) => <option key={o} value={o}>{t(`dashboard.users_v.ordenes.${o}`)}</option>)}
        </select>
      </div>

      {lista.length === 0 && <p className="rounded-2xl border border-dashed border-line py-10 text-center text-sm text-muted">{t('dashboard.users_v.sinResultados')}</p>}

      <div data-help="users-tabla">
      {/* Móvil: tarjetas (la tabla no cabía) */}
      <div className="space-y-3 md:hidden">
        {lista.map((u, i) => (
          <Card key={u._id || i} className="p-4">
            <div className="flex items-center gap-3">
              <Avatar src={u.avatar} name={u.nombre} size={38} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-fg">{u.nombre}</p>
                <p className="text-xs text-muted">{t('dashboard.users_v.lastActivity')}: {fecha(u)}</p>
              </div>
              <span className="shrink-0 rounded-full border border-line bg-bg px-2.5 py-1 text-xs font-semibold text-fg" title={t('dashboard.users_v.total')}>{u.totalTickets} 🎫</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              {abiertos(u)}
              {nota(u)}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">{botones(u)}</div>
          </Card>
        ))}
      </div>

      {/* Tablet y escritorio: tabla */}
      {lista.length > 0 && (
        <Card className="hidden overflow-hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-bg text-xs uppercase tracking-wide text-muted">
                  <th className="px-5 py-4 font-semibold">{t('dashboard.users_v.user')}</th>
                  <th className="px-5 py-4 font-semibold">{t('dashboard.users_v.total')}</th>
                  <th className="px-5 py-4 font-semibold">{t('dashboard.users_v.open')}</th>
                  <th className="px-5 py-4 font-semibold">{t('dashboard.users_v.rating')}</th>
                  <th className="px-5 py-4 font-semibold">{t('dashboard.users_v.lastActivity')}</th>
                  <th className="px-5 py-4 font-semibold"><span className="sr-only">{t('dashboard.users_v.acciones')}</span></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((u, i) => (
                  <tr key={u._id || i} className="border-b border-line transition-colors last:border-0 hover:bg-elevated/50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <Avatar src={u.avatar} name={u.nombre} size={34} />
                        <strong className="text-fg">{u.nombre}</strong>
                      </div>
                    </td>
                    <td className="px-5 py-4"><span className="rounded-full border border-line bg-bg px-2.5 py-1 text-xs font-semibold text-fg">{u.totalTickets}</span></td>
                    <td className="px-5 py-4">{abiertos(u)}</td>
                    <td className="px-5 py-4">{nota(u)}</td>
                    <td className="px-5 py-4 text-muted">{fecha(u)}</td>
                    <td className="px-5 py-4"><div className="flex flex-wrap justify-end gap-2">{botones(u)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      </div>
    </div>
  );
}
