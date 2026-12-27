// Preguntas: título a la izquierda y acordeón con filetes a la derecha.
// Textos vía i18n (landing.faq).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';

export default function Faq() {
  const { t } = useTranslation();
  const items = t('landing.faq.items', { returnObjects: true });
  const lista = Array.isArray(items) ? items : [];
  const [abierto, setAbierto] = useState(0);

  return (
    <section id="faq" className="sl-diferido sl-seccion sl-banda-2">
      <div className="sl-caja grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="sl-indice sl-mono"><i className="sl-rombo text-[10px]" /><b>05</b> {t('landing.faq.eyebrow')}</p>
          <h2 className="sl-titular mt-5 text-[clamp(2rem,4vw,3.1rem)]">{t('landing.faq.title')}</h2>
          <p className="sl-texto mt-5 max-w-sm">
            {t('landing.faq.subtitle')} <a href="mailto:soporte@sokyo.studio" className="sl-enlace text-[var(--texto)]">soporte@sokyo.studio</a>
          </p>
        </div>
        <ul className="sl-lista lg:col-span-7 lg:col-start-6">
          {lista.map((item, i) => {
            const open = abierto === i;
            return (
              <li key={item.q}>
                <button type="button" onClick={() => setAbierto(open ? -1 : i)} aria-expanded={open} className="sl-pregunta">
                  <span>{item.q}</span>
                  <Plus size={20} strokeWidth={1.75} className="sl-mas" />
                </button>
                <div className={`sk-plegable ${open ? 'sk-abierto' : ''}`} inert={!open}>
                  <div>
                    <p className="sl-texto max-w-2xl pb-6 text-[15px]">{item.a}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
