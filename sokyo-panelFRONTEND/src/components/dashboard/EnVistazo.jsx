// Apunta la tarjeta donde va (su elemento padre) en «En esta sección» (2.6.0, lib/bloques.js).
// Para las tarjetas que no son <Plegable> ni usan CabeceraTarjeta: se pone dentro, sin ocupar sitio.
// Uso: <div className={card}><EnVistazo titulo="XP por voz" icono={Mic} estado={voz ? 'on' : 'off'} />…</div>
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { apuntarBloque, quitarBloque } from '../../lib/bloques';

// `nivel`: cuántos padres subir hasta la tarjeta (1 = el que lo contiene).
export default function EnVistazo({ titulo, icono = null, emoji = '⚙️', estado = null, resumen, nivel = 1, abrir = null }) {
  const { t } = useTranslation();
  const id = useId();
  const ref = useRef(null);
  // Sin resumen propio, el del estado (Activo / Apagado / Falta algo).
  const texto = resumen !== undefined ? resumen : (estado ? t(`dashboard.vistazo.${estado}`) : null);
  useEffect(() => {
    let el = ref.current;
    for (let i = 0; i < nivel && el; i += 1) el = el.parentElement;
    if (!el) return undefined;
    apuntarBloque({ id, titulo, Icono: icono, emoji, resumen: texto, estado, el, tarjeta: true, ...(abrir ? { abrir } : {}) });
    return () => quitarBloque(id, el);
  }, [id, titulo, icono, emoji, texto, estado, nivel, abrir]);
  return <span ref={ref} hidden />;
}
