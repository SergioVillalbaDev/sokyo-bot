// Tutorial rápido del perfil (la primera vez y con el «?» de la portada): ilumina cada parte y dice
// qué es en una frase. Se salta con «Saltar» o Esc; las flechas pasan de paso.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ESTADOS_ACTIVOS } from './perfilDatos';

const PASOS = ['foto', 'estado', 'editar', 'etiquetas', 'diario', 'servidores', 'widgets'].filter((p) => ESTADOS_ACTIVOS || p !== 'estado');

export default function TutorialPerfil({ raiz, onTerminar }) {
  const { t } = useTranslation();
  const [paso, setPaso] = useState(0);
  const [caja, setCaja] = useState(null);
  const siguiente = useRef(null);

  const id = PASOS[paso];

  // Al cambiar de paso: se lleva la parte a la vista y se mide (también al girar el móvil o hacer scroll).
  useEffect(() => {
    const buscar = () => raiz.current?.querySelector(`[data-tuto="${id}"]`);
    const medir = () => {
      const el = buscar();
      if (!el) { setCaja(null); return; }
      const r = el.getBoundingClientRect();
      setCaja({ x: r.left - 6, y: r.top - 6, ancho: r.width + 12, alto: r.height + 12 });
    };
    buscar()?.scrollIntoView?.({ block: 'center', behavior: 'instant' });
    const marco = requestAnimationFrame(medir);
    // Otra vez cuando acaben las animaciones de entrada (la ventanita del panel crece al abrirse).
    const tiempos = [200, 450, 900].map((ms) => setTimeout(medir, ms));
    window.addEventListener('resize', medir);
    window.addEventListener('scroll', medir, true);
    return () => { cancelAnimationFrame(marco); tiempos.forEach(clearTimeout); window.removeEventListener('resize', medir); window.removeEventListener('scroll', medir, true); };
  }, [raiz, id]);
  useEffect(() => { siguiente.current?.focus(); }, [paso]);

  const ultimo = paso === PASOS.length - 1;
  const avanzar = useCallback(() => { if (ultimo) onTerminar(); else setPaso((p) => p + 1); }, [ultimo, onTerminar]);
  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onTerminar(); } else if (e.key === 'ArrowRight') avanzar(); else if (e.key === 'ArrowLeft') setPaso((p) => Math.max(0, p - 1));
    };
    document.addEventListener('keydown', tecla, true);
    return () => document.removeEventListener('keydown', tecla, true);
  }, [avanzar, onTerminar]);

  // El bocadillo va debajo de la parte iluminada si cabe; si no, encima.
  const alto = typeof window !== 'undefined' ? window.innerHeight : 800;
  const anchoVentana = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const debajo = !caja || caja.y + caja.alto + 190 < alto;
  const bx = caja ? Math.min(Math.max(12, caja.x + caja.ancho / 2 - 150), anchoVentana - Math.min(300, anchoVentana - 24) - 12) : 12;
  const by = caja ? (debajo ? caja.y + caja.alto + 12 : Math.max(12, caja.y - 182)) : alto / 2 - 80;

  return (
    <div className="pf" data-pf-capa role="dialog" aria-modal="true" aria-labelledby="pf-tuto-titulo">
      <div className="fixed inset-0 z-80" onMouseDown={(e) => e.preventDefault()} />
      {caja && <div className="pf-foco-tuto" style={{ width: caja.ancho, height: caja.alto, transform: `translate(${caja.x}px, ${caja.y}px)` }} />}
      <div className="pf-bocadillo" style={{ left: 0, top: 0, transform: `translate(${bx}px, ${by}px)` }}>
        <div className="rounded-[22px] bg-white p-4 shadow-2xl ring-2 ring-[#9b87e0]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9b87e0]">{t('perfil.tutorial.paso', { n: paso + 1, total: PASOS.length })}</p>
          <h3 id="pf-tuto-titulo" className="pf-titulo mt-0.5 text-[17px] font-semibold text-[#3d355e]">{t(`perfil.tutorial.${PASOS[paso]}.titulo`)}</h3>
          <p className="mt-1 text-[13px] leading-snug text-[#4b4470]">{t(`perfil.tutorial.${PASOS[paso]}.texto`)}</p>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={onTerminar} className="pf-foco mr-auto min-h-[44px] rounded-full px-2 text-sm font-semibold text-[#6b6390]">{t('perfil.tutorial.saltar')}</button>
            {paso > 0 && <button type="button" onClick={() => setPaso((p) => p - 1)} className="pf-boton pf-boton-suave pf-foco !px-4">{t('perfil.tutorial.atras')}</button>}
            <button ref={siguiente} type="button" onClick={avanzar} className="pf-boton pf-foco !px-4">{ultimo ? t('perfil.tutorial.fin') : t('perfil.tutorial.siguiente')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
