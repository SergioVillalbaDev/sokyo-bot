// Páginas legales (Privacidad y Términos). Contenido vía i18n (legal.<page>).
// Necesarias para cobrar con Stripe y cumplir RGPD. Mismo estilo pastel que la
// landing (src/landing.css), con su modo noche. `page` = 'privacidad' | 'terminos'.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { Imagen } from './piezas';
import { leerNoche, pintarFondo } from './modoNoche';
import '../../landing.css';

export default function Legal({ page = 'privacidad', onBack }) {
  const { t } = useTranslation();
  const data = t(`legal.${page}`, { returnObjects: true }) || {};
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const [noche] = useState(leerNoche);
  useEffect(() => pintarFondo(noche), [noche]);

  return (
    <div className={`lp ${noche ? 'lp-noche' : ''}`}>
      <header className="sticky top-0 z-50 px-2.5 pt-2.5 sm:px-5 sm:pt-4">
        <div className="lp-barra mx-auto max-w-3xl pl-2">
          <a href="#top" onClick={onBack} className="flex min-h-[44px] items-center gap-2.5">
            <span className="lp-aro w-9 p-[2px]"><Imagen nombre="sokyo" sizes="36px" alt="" cargar="eager" /></span>
            <span className="lp-titulo text-lg">{t('landing.nav.brand')}</span>
          </a>
          <button type="button" onClick={onBack} className="lp-btn lp-btn-oscuro">
            <ArrowLeft size={16} /> {t('legal.back')}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-3 py-10 sm:px-5 sm:py-14">
        <div className="lp-tarjeta lp-legal p-6 sm:p-10">
          <h1 className="lp-h2">{data.title}</h1>
          <p className="lp-suave mt-2 text-sm">{data.updated}</p>
          <p className="mt-6 leading-relaxed">{data.intro}</p>
          {sections.map((s) => (
            <section key={s.h}>
              <h2>{s.h}</h2>
              <p className="mt-2">{s.p}</p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
