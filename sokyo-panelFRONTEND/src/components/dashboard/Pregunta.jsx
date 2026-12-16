// Ventana «¿Seguro?» dentro de la página (lib/preguntar.js). Una a la vez; Escape o pulsar
// fuera = «Cancelar». Con `aviso: true` (lib/preguntar.js → avisar) solo lleva «Entendido». Va en Dashboard.jsx junto a ConfirmacionAccion.
import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { registrarPregunta } from '../../lib/preguntar';

// El «Sí» de algo peligroso va en rojo; el de lo demás, del color de marca (con text-on-brand).
const BOTON_PELIGRO = 'bg-danger text-white';
const BOTON_NORMAL = 'bg-brand text-on-brand';

export default function Pregunta() {
  const { t } = useTranslation();
  const [pedido, setPedido] = useState(null); // { texto, peligro, si, resolver }
  const boton = useRef(null);

  useEffect(() => registrarPregunta((datos) => new Promise((resolver) => {
    setPedido((anterior) => { anterior?.resolver(false); return { ...datos, resolver }; });
  })), []);
  useEffect(() => {
    if (!pedido) return undefined;
    const foco = setTimeout(() => boton.current?.focus(), 30);
    const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); pedido.resolver(false); setPedido(null); } };
    window.addEventListener('keydown', tecla, true);
    return () => { clearTimeout(foco); window.removeEventListener('keydown', tecla, true); };
  }, [pedido]);

  if (!pedido) return null;
  const cerrar = (v) => { pedido.resolver(v); setPedido(null); };
  const Icono = pedido.peligro || pedido.aviso ? AlertTriangle : HelpCircle;

  return (
    <div className="sk-velo flex items-center justify-center p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) cerrar(false); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="pregunta-texto"
        className="sk-glass sk-aparece w-full max-w-md rounded-3xl border border-line bg-card p-5 shadow-xl sm:p-6">
        <div className="flex items-start gap-3">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${pedido.aviso ? 'bg-warning/15 text-warning' : pedido.peligro ? 'bg-danger/15 text-danger' : 'bg-brand/15 text-brand'}`}><Icono size={20} /></span>
          <p id="pregunta-texto" className="min-w-0 flex-1 self-center whitespace-pre-line text-sm font-semibold text-fg">{pedido.texto}</p>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {!pedido.aviso && <button type="button" onClick={() => cerrar(false)} className="sk-foco rounded-xl border border-line px-4 py-2 text-sm font-semibold text-fg hover:bg-elevated">{pedido.no || t('dashboard.pregunta.no')}</button>}
          <button ref={boton} type="button" onClick={() => cerrar(true)}
            className={`sk-foco rounded-xl px-4 py-2 text-sm font-bold ${pedido.peligro && !pedido.aviso ? BOTON_PELIGRO : BOTON_NORMAL} hover:opacity-90`}>
            {pedido.si || t(pedido.aviso ? 'dashboard.pregunta.entendido' : 'dashboard.pregunta.si')}
          </button>
        </div>
      </div>
    </div>
  );
}
