// Preguntas frecuentes: acordeón de tarjetas redondeadas, con Sokyo al lado
// diciendo «¿Dudas?». Textos en landing.faq.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Adorno, Bocadillo, Imagen } from './piezas';

export default function Preguntas() {
  const { t } = useTranslation();
  const items = t('landing.faq.items', { returnObjects: true });
  const lista = Array.isArray(items) ? items : [];
  const [abierta, setAbierta] = useState(0);

  return (
    <section id="faq" className="lp-diferido mx-auto max-w-6xl px-3 py-12 sm:px-5 sm:py-16">
      <div className="grid gap-8 lg:grid-cols-[300px_1fr] lg:gap-12">
        <div className="flex flex-col items-center text-center lg:sticky lg:top-28 lg:self-start lg:text-left">
          <h2 className="lp-h2">{t('landing.faq.title')}</h2>
          <div className="relative mt-6 flex items-center gap-3">
            <span className="lp-aro w-24 shrink-0"><Imagen nombre="sokyo" sizes="96px" /></span>
            <Bocadillo pico="izq" className="text-left">{t('landing.faq.bubble')}</Bocadillo>
            <Adorno tam={16} color="#f5a6d4" style={{ top: -6, left: -6, '--d': '.3s' }} />
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {lista.map((item, i) => {
            const abierto = abierta === i;
            const id = `lp-faq-${i}`;
            return (
              <div key={item.q} className={`lp-pregunta ${abierto ? 'lp-pregunta-abierta' : ''}`}>
                <h3>
                  <button
                    type="button" onClick={() => setAbierta(abierto ? -1 : i)} aria-expanded={abierto} aria-controls={id}
                    className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-3 text-left font-semibold"
                  >
                    {item.q}
                    <span className="lp-mas" aria-hidden="true"><Plus size={18} strokeWidth={2.6} /></span>
                  </button>
                </h3>
                <div id={id} className={`sk-plegable ${abierto ? 'sk-abierto' : ''}`} inert={!abierto}>
                  <div><p className="lp-suave px-5 pb-5 text-[15px] leading-relaxed">{item.a}</p></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
