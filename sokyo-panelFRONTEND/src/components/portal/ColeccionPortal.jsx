// Widgets «Mis cartas» y «Mis mascotas» (2.9.24): lo que tienes en cada servidor, solo para mirar.
// Las cartas salen de los sobres (/jugar carta); las mascotas solo las ven los propietarios del bot.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, PawPrint, Loader2 } from 'lucide-react';
import { Tarjeta, TituloVista, Vacio } from './glass';
import { useCompacto } from './compacto';

export default function ColeccionPortal({ portalFetch, tipo = 'cartas' }) {
  const { t } = useTranslation();
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(false);
  const cartas = tipo === 'cartas';
  // Dentro del visor del perfil: tarjetas más pequeñas, tantas por fila como quepan en el cuadro.
  const compacto = useCompacto();

  useEffect(() => {
    let vivo = true;
    portalFetch(`/api/portal/${cartas ? 'cartas' : 'mascotas'}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (vivo) setLista(Array.isArray(d) ? d : []); })
      .catch(() => { if (vivo) setError(true); });
    return () => { vivo = false; };
  }, [portalFetch, cartas]);

  const Icono = cartas ? Layers : PawPrint;
  return (
    <>
      <TituloVista icono={Icono} color={cartas ? '#9b87e0' : '#f472b6'} titulo={t(cartas ? 'perfil.coleccion.cartas' : 'perfil.coleccion.mascotas')} subtitulo={t(cartas ? 'perfil.coleccion.cartasSub' : 'perfil.coleccion.mascotasSub')} />
      {error ? <Vacio icono={Icono} titulo={t('perfil.coleccion.error')} /> : !lista ? (
        <div className="grid place-items-center py-16"><Loader2 size={26} className="animate-spin text-brand" /></div>
      ) : lista.length === 0 ? (
        <Vacio icono={Icono} titulo={t(cartas ? 'perfil.coleccion.sinCartas' : 'perfil.coleccion.sinMascotas')} texto={t(cartas ? 'perfil.coleccion.sinCartasTexto' : 'perfil.coleccion.sinMascotasTexto')} />
      ) : (
        <div className={compacto ? 'flex flex-col gap-3' : 'flex flex-col gap-5'}>
          {lista.map((s) => (
            <Tarjeta key={s.id} className={compacto ? 'gx-sube p-3' : 'gx-sube p-4 sm:p-5'}>
              <h2 className="flex min-w-0 items-center gap-2 text-base font-bold text-fg">
                {s.icono ? <img src={s.icono} alt="" className="h-7 w-7 shrink-0 rounded-lg object-cover" /> : null}
                <span className="min-w-0 truncate">{s.nombre}</span>
                <span className="gx-chip shrink-0">{s.lista.length}</span>
              </h2>
              <ul className={compacto ? 'mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2' : 'mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5'}>
                {s.lista.map((c) => (
                  <li key={c.id} className="min-w-0 overflow-hidden rounded-2xl border border-line bg-[rgb(var(--gx-tinta)/.04)]" style={{ boxShadow: `inset 0 0 0 2px ${c.color}55` }}>
                    {c.imagen
                      ? <img src={c.imagen} alt="" loading="lazy" className="aspect-[3/4] w-full object-cover" />
                      : <span className="grid aspect-[3/4] w-full place-items-center text-4xl">{c.emoji || '❔'}</span>}
                    <div className={compacto ? 'p-1.5' : 'p-2'}>
                      <p className={`truncate font-semibold text-fg ${compacto ? 'text-xs' : 'text-sm'}`}>{c.nombre}</p>
                      <p className="truncate text-[11px] text-muted">{c.serie ? `${c.serie} · ` : ''}<span style={{ color: c.color }}>{c.rareza}</span> · {'★'.repeat(Math.min(5, c.estrellas || 1))}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          ))}
        </div>
      )}
    </>
  );
}
