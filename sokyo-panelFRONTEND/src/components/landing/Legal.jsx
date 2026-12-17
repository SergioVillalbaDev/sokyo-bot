// Páginas legales (Privacidad y Términos). Contenido vía i18n (legal.<page>).
// Necesarias para cobrar con Stripe y cumplir RGPD. Mismo papel y tinta que la
// landing (src/landing.css). `page` = 'privacidad' | 'terminos'.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import '../../landing.css';

export default function Legal({ page = 'privacidad', onBack }) {
  const { t } = useTranslation();
  const data = t(`legal.${page}`, { returnObjects: true }) || {};
  const sections = Array.isArray(data.sections) ? data.sections : [];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'lima');
  }, []);

  return (
    <div className="sl">
      <header className="sl-cabecera sl-con-filete">
        <div className="sl-caja flex h-16 items-center justify-between gap-4">
          <a href="#top" onClick={onBack} className="flex items-center gap-2.5">
            <img src="/assets/logo-96.webp" alt="" width="30" height="30" className="h-[30px] w-[30px] rounded-full object-cover" />
            <span className="sl-titular text-[21px]">Sokyo</span>
          </a>
          <button type="button" onClick={onBack} className="sl-nav-enlace inline-flex items-center gap-1.5">
            <ArrowLeft size={15} /> {t('legal.back')}
          </button>
        </div>
      </header>

      <main className="sl-caja max-w-[52rem] py-16 sm:py-24">
        <p className="sl-mono sl-gris">{data.updated}</p>
        <h1 className="sl-titular mt-4 text-[clamp(2.2rem,5vw,3.4rem)]">{data.title}</h1>
        <p className="sl-texto mt-6 text-[17px]">{data.intro}</p>
        <div className="mt-12">
          {sections.map((s) => (
            <section key={s.h} className="sl-filete py-6">
              <h2 className="text-[17px] font-semibold">{s.h}</h2>
              <p className="sl-texto mt-2 text-[15px]">{s.p}</p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
