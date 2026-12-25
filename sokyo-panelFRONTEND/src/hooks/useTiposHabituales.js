// Los 4 tipos de sanción que casi todos los servidores usan, para crearlos de un clic (2.8.2).
// Lo usan «Tipos de sanción» y, desde 2.8.5, el Centro de mando cuando aún no hay ninguno.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { accionMeta } from '../lib/sanciones';
import { avisar } from '../lib/preguntar';

export const HABITUALES = [
  { clave: 'aviso', accion: 'aviso', duracionMin: 0, emoji: '⚠️' },
  { clave: 'aislar', accion: 'timeout', duracionMin: 60, emoji: '🔇' },
  { clave: 'expulsar', accion: 'expulsion', duracionMin: 0, emoji: '👢' },
  { clave: 'banear', accion: 'ban', duracionMin: 0, emoji: '🔨' },
];

export function useTiposHabituales({ tiposSancion = [], crearTipoSancion }) {
  const { t } = useTranslation();
  const [creando, setCreando] = useState(false);
  const nombres = new Set(tiposSancion.map((x) => x.nombre.trim().toLowerCase()));
  const faltan = HABITUALES.filter((h) => !nombres.has(t(`dashboard.mod_v.habituales.${h.clave}.nombre`).toLowerCase()));
  const crear = async () => {
    setCreando(true);
    let fallos = 0;
    for (const h of faltan) {
      const ok = await crearTipoSancion({
        nombre: t(`dashboard.mod_v.habituales.${h.clave}.nombre`), accion: h.accion, duracionMin: h.duracionMin,
        borrarMensajesHoras: 0, color: accionMeta(h.accion).color, emoji: h.emoji, descripcion: t(`dashboard.mod_v.habituales.${h.clave}.desc`),
      });
      if (!ok) fallos++;
    }
    setCreando(false);
    if (fallos) avisar(t('dashboard.mod_v.habituales.error', { n: fallos }));
  };
  return { faltan, crear, creando };
}
