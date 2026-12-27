// Banda de hielo que corre de lado bajo la portada: lo que hace el bot, con
// los compis de verdad del juego entre palabra y palabra (public/landing/compis,
// reducidos de public/sprites). Es adorno: los lectores de pantalla la saltan.
// Va dos veces seguida para que el bucle no tenga costura (se mueve el 50 %).
import { useTranslation } from 'react-i18next';

const COMPIS = ['hikari', 'zorro', 'yuki', 'dragon', 'lumi', 'pinguino', 'kuro', 'fenix', 'nova', 'panda'];

function Trozo() {
  const { t } = useTranslation();
  const palabras = t('landing.strip', { returnObjects: true });
  return (
    <div className="sl-cinta-trozo">
      {(Array.isArray(palabras) ? palabras : []).map((p, i) => (
        <span key={p} className="contents">
          <img src={`/landing/compis/${COMPIS[i % COMPIS.length]}.webp`} alt="" width="120" height="120" loading="lazy" decoding="async" />
          <span className="sl-titular">{p}</span>
          <i />
        </span>
      ))}
    </div>
  );
}

export default function Cinta() {
  return (
    <div className="sl-cinta" aria-hidden="true">
      <div className="sl-cinta-pista"><Trozo /><Trozo /></div>
    </div>
  );
}
