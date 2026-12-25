// Aviso «Borrado · Deshacer» de lib/borrarConDeshacer.js: abajo, unos segundos. Si el borrado
// falla, el mismo aviso sale en rojo y lo borrado vuelve a la lista.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, Undo2, AlertTriangle, X } from 'lucide-react';
import { registrarAvisoBorrado, ESPERA_BORRADO } from '../../lib/borrarConDeshacer';

export default function AvisoBorrado() {
  const { t } = useTranslation();
  const [aviso, setAviso] = useState(null);
  const temporizador = useRef(null);

  useEffect(() => {
    const quitar = registrarAvisoBorrado((nuevo) => {
      clearTimeout(temporizador.current);
      // Varios borrados seguidos: un solo aviso y su «Deshacer» los recupera todos (si no, el primero se perdía).
      setAviso((previo) => (nuevo.estado === 'borrado' && previo?.estado === 'borrado'
        ? { ...nuevo, n: (previo.n || 1) + 1, deshacer: async () => { const a = await previo.deshacer?.(); const b = await nuevo.deshacer?.(); return a || b; } }
        : nuevo));
      temporizador.current = setTimeout(() => setAviso(null), nuevo.estado === 'error' ? 9000 : ESPERA_BORRADO);
    });
    return () => { quitar(); clearTimeout(temporizador.current); };
  }, []);

  if (!aviso) return null;
  const error = aviso.estado === 'error';
  const cerrar = () => { clearTimeout(temporizador.current); setAviso(null); };
  const deshacer = async () => {
    const ok = await aviso.deshacer?.();
    clearTimeout(temporizador.current);
    if (ok) {
      setAviso({ id: aviso.id, estado: 'deshecho', texto: aviso.texto, n: aviso.n });
      temporizador.current = setTimeout(() => setAviso(null), 3000);
    } else setAviso(null);
  };

  const texto = error
    ? t('dashboard.borrado.error', { que: aviso.texto })
    : aviso.n > 1 ? t(aviso.estado === 'deshecho' ? 'dashboard.borrado.deshechoVarios' : 'dashboard.borrado.hechoVarios', { count: aviso.n })
      : aviso.estado === 'deshecho' ? t('dashboard.borrado.deshecho', { que: aviso.texto }) : t('dashboard.borrado.hecho', { que: aviso.texto });

  return (
    <div role={error ? 'alert' : 'status'} aria-live={error ? 'assertive' : 'polite'} data-aviso-borrado={aviso.estado}
      className={`sk-flotante sk-aparece fixed bottom-[4.5rem] left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-xl lg:bottom-5 lg:left-auto lg:right-24 lg:translate-x-0 ${error ? 'border-danger/50' : 'border-line'}`}>
      {error ? <AlertTriangle size={18} className="shrink-0 text-danger" /> : <Trash2 size={18} className="shrink-0 text-muted" />}
      <span className={`min-w-0 flex-1 text-sm font-semibold ${error ? 'text-danger' : 'text-fg'}`}>{texto}</span>
      {aviso.estado === 'borrado' && (
        <button type="button" onClick={deshacer} className="sk-foco flex shrink-0 items-center gap-1.5 rounded-xl bg-elevated px-3 py-1.5 text-sm font-semibold text-fg ring-1 ring-line hover:text-brand">
          <Undo2 size={15} /> {t('dashboard.deshacer.boton')}
        </button>
      )}
      <button type="button" onClick={cerrar} aria-label={t('dashboard.deshacer.cerrar')} className="sk-foco shrink-0 rounded-lg p-1 text-muted hover:text-fg"><X size={15} /></button>
    </div>
  );
}
