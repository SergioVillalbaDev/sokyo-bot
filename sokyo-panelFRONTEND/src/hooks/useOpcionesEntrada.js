// Estado y guardado (se guarda solo) de las opciones de la entrada (`opcionesEntrada`, 1.9.15), con
// el resumen de cada parte para su bloque. Lo usa VerificacionView y lo pinta OpcionesEntrada.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAutoguardado } from './useAutoguardado';
import { useDesdeServidor } from './useDesdeServidor';

// Lo de fábrica: lo mismo que DEF en utils/puertaEntrada.js.
const DEF = {
  edadMinDias: 0, exigirAvatar: false, esperaMinutos: 0,
  normasActivo: false, normasTexto: '', normasBoton: '',
  captchaLongitud: 5, captchaIntentos: 3, captchaMinutos: 5, captchaFallo: 'esperar',
  rolesExtra: [], rolNoVerificadoId: '',
  mensajeExito: '', dmActivo: false, mensajeDM: '',
  expulsarHoras: 0, recordatorio: true, mensajeExpulsion: '',
  canalRegistroId: '',
};
const formDesde = (o = {}) => ({
  ...DEF, ...o,
  rolesExtra: Array.isArray(o.rolesExtra) ? o.rolesExtra : [], rolNoVerificadoId: o.rolNoVerificadoId || '', canalRegistroId: o.canalRegistroId || '',
});
// Para guardar: sin lo que lleva el bot (desde cuándo cuenta la expulsión).
const paraGuardar = (f) => { const c = { ...f }; delete c.expulsarDesde; return c; };

// Estado y guardado de TODAS las opciones (uno solo por página: cada parte va en su bloque).
export default function useOpcionesEntrada(dash, modo, rolAccesoId = null) {
  const { t } = useTranslation();
  const { configServidor, roles = [], canales = [], servidorInfo, guardarOpcionesEntrada } = dash;
  const [form, setForm] = useState(() => formDesde());
  const [error, setError] = useState('');

  useDesdeServidor(configServidor, () => { if (configServidor) setForm(formDesde(configServidor.opcionesEntrada || {})); });
  const guardar = async () => {
    const r = await guardarOpcionesEntrada(paraGuardar(form));
    if (r === true) { setError(''); return true; }
    setError(r?.codigo === 'mismo-rol' ? t('dashboard.verif_v.op.errSameRole') : (r?.error || t('dashboard.verif_v.op.saveErr')));
    return false;
  };
  const autoguardado = useAutoguardado(form, guardar, { listo: !!configServidor, borrador: 'opciones-entrada', restaurar: (v) => setForm(formDesde(v || {})) });
  const cambiar = (parche) => setForm((f) => ({ ...f, ...parche }));

  const nombreRol = (id) => roles.find((r) => r.id === id)?.nombre || '?';
  const servidor = servidorInfo?.nombre || 'Nébula';
  const variables = { user: '@Alex', usuario: '@Alex', mention: '@Alex', server: servidor, servidor, horas: form.expulsarHoras, hours: form.expulsarHoras };
  const on = t('dashboard.verif_v.op.on');
  const off = t('dashboard.verif_v.op.off');
  const dias = (n) => (n ? t('dashboard.verif_v.op.ageDays', { n }) : t('dashboard.verif_v.op.ageNone'));
  const horas = (n) => (!n ? t('dashboard.verif_v.op.kickNever') : n % 24 === 0 && n >= 48 ? t('dashboard.verif_v.op.kickDays', { n: n / 24 }) : t('dashboard.verif_v.op.kickHours', { n }));
  const requisitos = [form.edadMinDias > 0 && dias(form.edadMinDias), form.exigirAvatar && '🖼️', form.esperaMinutos > 0 && t('dashboard.verif_v.op.waitMin', { n: form.esperaMinutos })].filter(Boolean);
  // El rol de acceso (se elige arriba, en el modo) se da SIEMPRE al verificarse: aquí sale el
  // primero y fijo, y los de esta lista son solo los de más (sin repetir el de acceso).
  const extras = form.rolesExtra.filter((id) => id !== rolAccesoId);
  const rolesQueDa = (rolAccesoId ? 1 : 0) + extras.length;
  const resumenAl = [rolesQueDa ? t('dashboard.verif_v.op.rolesN', { count: rolesQueDa }) : t('dashboard.verif_v.op.noRole'), form.dmActivo && '✉️'].filter(Boolean).join(' · ');
  const sel = (v) => (ev) => cambiar({ [v]: Number(ev.target.value) });

  // Resumen y estado de cada parte, para la cabecera de su bloque y «De un vistazo».
  const canalReg = form.canalRegistroId ? `#${canales.find((c) => c.id === form.canalRegistroId)?.nombre || '?'}` : '';
  const resumen = {
    requisitos: { resumen: requisitos.length ? requisitos.join(' · ') : off, estado: requisitos.length ? 'on' : 'off' },
    normas: { resumen: form.normasActivo ? on : off, estado: form.normasActivo ? 'on' : 'off' },
    captcha: { resumen: `${form.captchaLongitud} · ×${form.captchaIntentos}`, estado: 'on' },
    al: { resumen: resumenAl, estado: rolAccesoId ? 'on' : 'aviso' },
    tarde: { resumen: horas(form.expulsarHoras), estado: form.expulsarHoras > 0 ? 'on' : 'off' },
    registro: { resumen: canalReg || t('dashboard.verif_v.b.soloPanel'), estado: null },
  };
  return { t, form, cambiar, error, autoguardado, configServidor, roles, canales, variables, dias, horas, extras, nombreRol, sel, modo, rolAccesoId, resumen };
}

